// MOONSKAI RACER v2.0 — Pure Moonstone Native WebGL2 Multi-Track Racing Engine (ZERO Three.js)
import {
  createCinematicRenderer,
  captureTerrainProbe
} from '../engine/native_scene_renderer/cinematic.mjs';
import { sunPosition } from '../engine/native_scene_renderer/atmosphere.mjs';
import {
  createNativeSceneGraph,
  createNativeScenePreset,
  nativeCamera,
  nativeQuaternionFromEuler
} from '../engine/native_scene/index.mjs';
import { buildRoadTextures } from './textures.mjs';
import { buildHeroCarMeshes, buildTrafficCarMesh, HERO_LIVERIES } from './vehicles.mjs';
import { buildTrackWorld, applyPullCopyTrackFurniture, TRACK_CONFIGS } from './track.mjs';
import { createRacingAudio } from './audio.mjs';

const canvas = document.getElementById('viewport');
const compact = window.innerWidth < 860;

// HUD DOM
const elSpeed = document.getElementById('hud-speed');
const elGear = document.getElementById('hud-gear');
const elRpmBar = document.getElementById('hud-rpm-fill');
const elNitroBar = document.getElementById('hud-nitro-fill');
const elScore = document.getElementById('hud-score');
const elLap = document.getElementById('hud-lap');
const elTime = document.getElementById('hud-time');
const elBanner = document.getElementById('hud-banner');
const elStats = document.getElementById('hud-stats');
const elTrackName = document.getElementById('hud-track-name');
const elSplash = document.getElementById('splash');
const btnStart = document.getElementById('btn-start');
const btnTrack = document.getElementById('btn-track');
const btnPaint = document.getElementById('btn-paint');
const btnCtrl = document.getElementById('btn-ctrl');
const btnWeather = document.getElementById('btn-weather');
const btnCam = document.getElementById('btn-cam');
const btnQual = document.getElementById('btn-qual');
const btnSfx = document.getElementById('btn-sfx');
const elWheel = document.getElementById('steering-wheel');
const elWheelBadge = document.getElementById('wheel-badge');
const ctrlPickerBtns = Array.from(document.querySelectorAll('#ctrl-picker .ctrl-opt'));
const trackPickerBtns = Array.from(document.querySelectorAll('#track-picker .ctrl-opt'));

const audio = createRacingAudio();
const TRACK_ORDER = ['norikura', 'redwood', 'wangan'];

let bannerTimer = 0;
function showBanner(text, color = '#3ae8ff') {
  elBanner.textContent = text;
  elBanner.style.color = color;
  elBanner.classList.add('show');
  bannerTimer = 1.7;
}

function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec % 1) * 100);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
}

async function boot() {
  // Synthesize Moonstone Pixel-Intelligence PBR dry & wet asphalt textures once
  const roadTexDry = buildRoadTextures(false); const roadTexWet = buildRoadTextures(true);

  // Persistent state across track switches
  const urlParams = new URLSearchParams(location.search);
  let activeTrackId = TRACK_ORDER.includes(urlParams.get('track')) ? urlParams.get('track') : 'norikura';
  let liveryIdx = 0;
  let playing = urlParams.has('qa');
  let camMode = 'chase';
  let quality = compact ? 1 : 2;
  let wetMode = false;
  let simTime = 0;
  let frames = 0;
  let lastRenderMetrics = {};

  // Active world handles (rebuilt cleanly on track switch)
  let graph = null;
  let renderer = null;
  let world = null;
  let spline = null;
  let pullCopyCount = 0;
  let surfacePresets = {};
  let traffic = [];
  let wheelNodeIds = ['ml01-w-fl', 'ml01-w-fr', 'ml01-w-rl', 'ml01-w-rr'];

  const car = {
    x: 0, y: 5, z: 0,
    yaw: 0, pitch: 0, roll: 0,
    speed: 0, steerAngle: 0, wheelSpin: 0, driftAngle: 0,
    nitro: 1.0, flameTimer: 0, gear: 1,
    splineIdx: 0, lap: 1, lapTime: 0, lastS: 12, score: 0
  };
  let camYawSmooth = 0;
  let prevThrottle = 0;

  // Build hero car + multi-class traffic + track scene graph & Moonstone WebGL2 renderer
  function loadTrack(trackId) {
    activeTrackId = TRACK_ORDER.includes(trackId) ? trackId : 'norikura';
    const cfg = TRACK_CONFIGS[activeTrackId];
    wetMode = cfg.defaultWet;

    if (renderer && typeof renderer.dispose === 'function') {
      try { renderer.dispose(); } catch {}
    }

    const scene = structuredClone(createNativeScenePreset('empty'));
    world = buildTrackWorld(scene, activeTrackId, compact);
    spline = world.spline;

    // Add all 4 hero livery body meshes so switching paint is instant (0ms)!
    const baseHero = buildHeroCarMeshes(HERO_LIVERIES[0].color);
    scene.meshes.push(
      { id: 'ml01-aero',    mesh: baseHero.aero },
      { id: 'ml01-wing',    mesh: baseHero.wing },
      { id: 'ml01-lights',  mesh: baseHero.lights },
      { id: 'ml01-exhaust', mesh: baseHero.exhaust },
      { id: 'ml01-flames',  mesh: baseHero.flames },
      { id: 'ml01-wheel',   mesh: baseHero.wheel }
    );
    for (let li = 0; li < HERO_LIVERIES.length; li++) {
      const hm = li === 0 ? baseHero : buildHeroCarMeshes(HERO_LIVERIES[li].color);
      scene.meshes.push({ id: `ml01-body-${li}`, mesh: hm.body });
    }

    const startSample = spline.sampleAtS(12);
    const laneOffset = cfg.roadHalfWidth * 0.42;
    car.x = startSample.pos[0] - startSample.right[0] * laneOffset;
    car.y = startSample.pos[1] + 0.08;
    car.z = startSample.pos[2] - startSample.right[2] * laneOffset;
    car.yaw = startSample.yaw;
    car.pitch = 0;
    car.roll = 0;
    car.speed = 0;
    car.driftAngle = 0;
    car.splineIdx = 0;
    car.lastS = 12;
    car.lap = 1;
    car.lapTime = 0;
    camYawSmooth = car.yaw;

    const addNode = (id, meshId, parentId, pos, rot = [0, 0, 0, 1], scale = [1, 1, 1], visible = true) => {
      scene.nodes.push({ id, name: id, meshId, visible, parentId, transform: { position: pos, rotation: rot, scale } });
    };

    const carRot = nativeQuaternionFromEuler(0, car.yaw, 0);
    addNode('ml01-root', null, null, [car.x, car.y, car.z], carRot);
    for (let li = 0; li < HERO_LIVERIES.length; li++) {
      addNode(`ml01-body-n-${li}`, `ml01-body-${li}`, 'ml01-root', [0, 0, 0], [0, 0, 0, 1], [1, 1, 1], li === liveryIdx);
    }
    addNode('ml01-aero-n',    'ml01-aero',    'ml01-root', [0, 0, 0]);
    addNode('ml01-wing-n',    'ml01-wing',    'ml01-root', [0, 0, 0]);
    addNode('ml01-lights-n',  'ml01-lights',  'ml01-root', [0, 0, 0]);
    addNode('ml01-exhaust-n', 'ml01-exhaust', 'ml01-root', [0, 0, 0]);
    addNode('ml01-flames-n',  'ml01-flames',  'ml01-root', [0, 0, 0], [0, 0, 0, 1], [0.001, 0.001, 0.001], false);

    const wheelOffsets = [
      ['ml01-w-fl', -0.96, 0.355, -1.44],
      ['ml01-w-fr',  0.96, 0.355, -1.44],
      ['ml01-w-rl', -1.00, 0.355,  1.40],
      ['ml01-w-rr',  1.00, 0.355,  1.40]
    ];
    for (const [wid, wx, wy, wz] of wheelOffsets) {
      addNode(wid, 'ml01-wheel', 'ml01-root', [wx, wy, wz]);
    }

    // Multi-class highway traffic matching the reference reels (coupes, boxy alpine SUVs, Wangan box vans)
    const laneR = cfg.roadHalfWidth * 0.42;
    const trafficSpecs = activeTrackId === 'wangan'
      ? [
          { color: '#eceff4', kind: 'van',   s: 88,   lane:  laneR,  speed: 22, dir: 1 },
          { color: '#d92828', kind: 'coupe', s: 220,  lane:  0.0,    speed: 31, dir: 1 },
          { color: '#2b3340', kind: 'suv',   s: 390,  lane: -laneR,  speed: 26, dir: 1 },
          { color: '#f0f4f8', kind: 'coupe', s: 580,  lane:  laneR,  speed: 33, dir: 1 },
          { color: '#e6eaef', kind: 'van',   s: 810,  lane: -laneR,  speed: 21, dir: 1 },
          { color: '#1b64d8', kind: 'coupe', s: 1060, lane:  0.0,    speed: 34, dir: 1 },
          { color: '#c4cdd6', kind: 'suv',   s: 1280, lane:  laneR,  speed: 27, dir: 1 }
        ]
      : [
          { color: '#5b6c64', kind: 'suv',   s: 95,   lane: -laneR,  speed: 23, dir: 1 },
          { color: '#dfe4ec', kind: 'coupe', s: 250,  lane:  laneR,  speed: 25, dir: -1 },
          { color: '#c82028', kind: 'coupe', s: 440,  lane: -laneR,  speed: 29, dir: 1 },
          { color: '#242933', kind: 'suv',   s: 670,  lane:  laneR,  speed: 22, dir: -1 },
          { color: '#e6b21a', kind: 'coupe', s: 910,  lane: -laneR,  speed: 31, dir: 1 },
          { color: '#eef2f7', kind: 'van',   s: 1180, lane:  laneR,  speed: 20, dir: -1 }
        ];

    traffic = [];
    for (let i = 0; i < trafficSpecs.length; i++) {
      const t = trafficSpecs[i];
      const mid = `traffic-m-${i}`;
      const nid = `traffic-n-${i}`;
      scene.meshes.push({ id: mid, mesh: buildTrafficCarMesh(`Traffic_${i}`, t.color, t.kind) });
      const sp = spline.sampleAtS(t.s);
      addNode(
        nid, mid, null,
        [sp.pos[0] + sp.right[0] * t.lane, sp.pos[1] + 0.08, sp.pos[2] + sp.right[2] * t.lane],
        nativeQuaternionFromEuler(0, t.dir > 0 ? sp.yaw : sp.yaw + Math.PI, 0)
      );
      traffic.push({ ...t, id: nid, passedCooldown: 0 });
    }

    graph = createNativeSceneGraph(scene);
    pullCopyCount = applyPullCopyTrackFurniture(graph, spline, cfg);

    // Sync dry/wet road visibility immediately
    graph.apply([
      { type: 'updateNode', id: 'alpine-road',     patch: { visible: !wetMode } },
      { type: 'updateNode', id: 'alpine-road-wet', patch: { visible: wetMode } }
    ]);

    // Bake Moonstone terrain probe
    const sun = sunPosition(cfg.sunEl, cfg.sunAz);
    let terrainProbe = null;
    try {
      terrainProbe = captureTerrainProbe({
        height: world.heightFn,
        center: [car.x, car.y + 8, car.z],
        sun,
        realm: cfg.realm
      });
    } catch {}

    surfacePresets = {
      land: 'terrain',
      guardrail: cfg.barrierStyle === 'jersey' ? 'standard' : 'alloy',
      gantry: 'alloy',
      'ml01-exhaust': 'alloy',
      'ml01-wheel': 'alloy'
    };
    for (let li = 0; li < HERO_LIVERIES.length; li++) surfacePresets[`ml01-body-${li}`] = 'paint';
    for (let i = 0; i < trafficSpecs.length; i++) surfacePresets[`traffic-m-${i}`] = 'paint';

    renderer = createCinematicRenderer(canvas, {
      foliage: world.foliageIds,
      shadowSize: compact ? 512 : 1024,
      antialias: false,
      preserveDrawingBuffer: location.search.includes('qa'),
      sun,
      exposure: activeTrackId === 'wangan' ? 1.05 : activeTrackId === 'redwood' ? 1.12 : 1.18,
      probe: terrainProbe || undefined,
      projectedTextures: {
        road: roadTexDry,
        'road-wet': roadTexWet
      }
    });

    // Sync UI labels
    elTrackName.textContent = cfg.name;
    btnTrack.textContent = `TRACK: ${cfg.shortName}`;
    btnWeather.textContent = wetMode ? 'WET DUSK' : 'ALPINE SUN';
    for (const b of trackPickerBtns) b.classList.toggle('selected', b.dataset.track === activeTrackId);
  }

  function applyLivery(idx) {
    liveryIdx = ((idx % HERO_LIVERIES.length) + HERO_LIVERIES.length) % HERO_LIVERIES.length;
    const ops = [];
    for (let li = 0; li < HERO_LIVERIES.length; li++) {
      ops.push({ type: 'updateNode', id: `ml01-body-n-${li}`, patch: { visible: li === liveryIdx } });
    }
    graph.apply(ops);
    btnPaint.textContent = HERO_LIVERIES[liveryIdx].name;
  }

  // Initial track boot
  loadTrack(activeTrackId);
  if (playing) elSplash.classList.add('hidden');

  // Input Handling: Keyboard + Apex-Style On-Screen Steering Wheel + Tilt Gyro + Hardware Wheel/Gamepad
  const keys = { up: false, down: false, left: false, right: false, drift: false, nitro: false };
  const isTouchDevice = window.matchMedia('(pointer: coarse)').matches || ('ontouchstart' in window && window.innerWidth < 1024);
  let controlMode = localStorage.getItem('moonskai_racer_ctrl_mode') || (isTouchDevice ? 'wheel' : 'off');
  if (!['wheel', 'tilt', 'off'].includes(controlMode)) controlMode = isTouchDevice ? 'wheel' : 'off';

  let wheelSteer = 0;
  let wheelDragging = false;
  let wheelPointerId = null;
  let wheelStartAngle = 0;
  let wheelStartSteer = 0;
  let tiltSteer = 0;
  let tiltZero = null;
  let tiltListenerBound = false;
  let lastGamepadCamBtn = false;

  function updateControlModeUI() {
    document.body.classList.toggle('controls-visible', controlMode !== 'off');
    const labels = { wheel: 'CTRL: WHEEL', tilt: 'CTRL: TILT', off: 'CTRL: OFF' };
    btnCtrl.textContent = labels[controlMode];
    btnCtrl.classList.toggle('highlight', controlMode !== 'off');
    if (elWheelBadge) elWheelBadge.textContent = controlMode === 'tilt' ? 'TILT STEER' : 'DRAG WHEEL';
    for (const b of ctrlPickerBtns) b.classList.toggle('selected', b.dataset.ctrl === controlMode);
  }

  function onDeviceOrientation(e) {
    if (controlMode !== 'tilt') return;
    const isLandscape = window.innerWidth > window.innerHeight;
    let raw = isLandscape ? (e.beta ?? 0) : (e.gamma ?? 0);
    if (window.screen?.orientation?.angle === 270) raw = -raw;
    if (tiltZero === null) tiltZero = raw;
    const delta = raw - tiltZero;
    const deadzone = 3.5;
    const maxAngle = 28;
    if (Math.abs(delta) < deadzone) {
      tiltSteer = 0;
    } else {
      const mag = Math.min(1, (Math.abs(delta) - deadzone) / (maxAngle - deadzone));
      tiltSteer = -Math.sign(delta) * mag;
    }
  }

  async function enableTiltIfNeeded() {
    tiltZero = null;
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      try {
        const perm = await DeviceOrientationEvent.requestPermission();
        if (perm !== 'granted') {
          showBanner('TILT PERMISSION DENIED — USING WHEEL', '#ffb454');
          controlMode = 'wheel';
          updateControlModeUI();
          return;
        }
      } catch {
        showBanner('TILT UNAVAILABLE — USING WHEEL', '#ffb454');
        controlMode = 'wheel';
        updateControlModeUI();
        return;
      }
    }
    if (!tiltListenerBound) {
      window.addEventListener('deviceorientation', onDeviceOrientation);
      tiltListenerBound = true;
    }
  }

  function setControlMode(mode, silent = false) {
    if (!['wheel', 'tilt', 'off'].includes(mode)) return;
    controlMode = mode;
    wheelSteer = 0;
    tiltSteer = 0;
    localStorage.setItem('moonskai_racer_ctrl_mode', mode);
    updateControlModeUI();
    if (mode === 'tilt') enableTiltIfNeeded();
    if (!silent) {
      const msg = mode === 'wheel'
        ? 'ON-SCREEN STEERING WHEEL ACTIVE'
        : mode === 'tilt'
          ? 'TILT STEERING ACTIVE • HOLD DEVICE LEVEL'
          : 'ON-SCREEN CONTROLS OFF • PC WHEEL / GAMEPAD / KEYS';
      showBanner(msg, mode === 'off' ? '#9be8ff' : '#4ee8ff');
    }
  }

  updateControlModeUI();
  for (const b of ctrlPickerBtns) b.onclick = () => setControlMode(b.dataset.ctrl, true);
  for (const b of trackPickerBtns) b.onclick = () => { loadTrack(b.dataset.track); renderFrame(); };

  btnCtrl.onclick = () => {
    const next = controlMode === 'wheel' ? 'tilt' : controlMode === 'tilt' ? 'off' : 'wheel';
    setControlMode(next);
  };
  btnTrack.onclick = () => {
    const nextIdx = (TRACK_ORDER.indexOf(activeTrackId) + 1) % TRACK_ORDER.length;
    loadTrack(TRACK_ORDER[nextIdx]);
    showBanner(`TRACK: ${TRACK_CONFIGS[activeTrackId].name}`, '#4ee8ff');
    renderFrame();
  };
  btnPaint.onclick = () => {
    applyLivery(liveryIdx + 1);
    showBanner(`LIVERY: ${HERO_LIVERIES[liveryIdx].name}`, '#4ee8ff');
    renderFrame();
  };

  // Interactive Apex-Style Steering Wheel Drag
  function pointerAngleOnWheel(e) {
    const r = elWheel.getBoundingClientRect();
    return Math.atan2(e.clientY - (r.top + r.height * 0.5), e.clientX - (r.left + r.width * 0.5));
  }
  elWheel.addEventListener('pointerdown', e => {
    if (controlMode !== 'wheel') return;
    e.preventDefault();
    audio.start();
    wheelDragging = true;
    wheelPointerId = e.pointerId;
    elWheel.setPointerCapture(e.pointerId);
    wheelStartAngle = pointerAngleOnWheel(e);
    wheelStartSteer = wheelSteer;
  });
  elWheel.addEventListener('pointermove', e => {
    if (!wheelDragging || e.pointerId !== wheelPointerId) return;
    e.preventDefault();
    let da = pointerAngleOnWheel(e) - wheelStartAngle;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    const maxRad = (125 * Math.PI) / 180;
    wheelSteer = Math.max(-1, Math.min(1, wheelStartSteer - da / maxRad));
  });
  const releaseWheel = e => {
    if (wheelPointerId !== null && e.pointerId !== wheelPointerId) return;
    wheelDragging = false;
    wheelPointerId = null;
  };
  elWheel.addEventListener('pointerup', releaseWheel);
  elWheel.addEventListener('pointercancel', releaseWheel);

  // Keyboard bindings
  const keyMap = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
    Space: 'drift',
    ShiftLeft: 'nitro', ShiftRight: 'nitro'
  };
  window.addEventListener('keydown', e => {
    if (keyMap[e.code]) { keys[keyMap[e.code]] = true; e.preventDefault(); }
    if (e.code === 'KeyC') cycleCamera();
    if (e.code === 'KeyR') resetCarOnTrack();
    if (e.code === 'KeyM') toggleWeather();
  });
  window.addEventListener('keyup', e => {
    if (keyMap[e.code]) keys[keyMap[e.code]] = false;
  });

  for (const btn of document.querySelectorAll('[data-key]')) {
    const k = btn.dataset.key;
    const set = v => e => { e.preventDefault(); keys[k] = v; btn.classList.toggle('active', v); audio.start(); };
    btn.addEventListener('contextmenu', e => e.preventDefault());
    btn.addEventListener('pointerdown', set(true));
    btn.addEventListener('pointerup', set(false));
    btn.addEventListener('pointerleave', set(false));
    btn.addEventListener('pointercancel', set(false));
  }

  window.addEventListener('gamepadconnected', () => {
    showBanner('HARDWARE WHEEL / GAMEPAD CONNECTED', '#5effb0');
    if (controlMode === 'wheel' && !isTouchDevice) setControlMode('off', true);
  });

  function pollHardwareWheelAndGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of pads) {
      if (!gp || !gp.connected) continue;
      const rawSteer = gp.axes[0] ?? 0;
      const steer = Math.abs(rawSteer) < 0.04 ? 0 : -Math.max(-1, Math.min(1, rawSteer));
      const gas = Math.max(gp.buttons[7]?.value ?? 0, gp.buttons[0]?.pressed ? 1 : 0);
      const brk = Math.max(gp.buttons[6]?.value ?? 0, gp.buttons[1]?.pressed ? 1 : 0);
      const drift = Boolean(gp.buttons[2]?.pressed || gp.buttons[4]?.pressed);
      const nitro = Boolean(gp.buttons[5]?.pressed);
      const camBtn = Boolean(gp.buttons[3]?.pressed);
      if (camBtn && !lastGamepadCamBtn) cycleCamera();
      lastGamepadCamBtn = camBtn;
      return { steer, gas, brk, drift, nitro };
    }
    return null;
  }

  function resetCarOnTrack() {
    const sp = spline.sampleAtS(car.lastS);
    const laneOffset = world.cfg.roadHalfWidth * 0.42;
    car.x = sp.pos[0] - sp.right[0] * laneOffset;
    car.y = sp.pos[1] + 0.08;
    car.z = sp.pos[2] - sp.right[2] * laneOffset;
    car.yaw = sp.yaw;
    car.speed = Math.min(car.speed, 18);
    car.driftAngle = 0;
  }

  function toggleWeather() {
    wetMode = !wetMode;
    graph.apply([
      { type: 'updateNode', id: 'alpine-road',     patch: { visible: !wetMode } },
      { type: 'updateNode', id: 'alpine-road-wet', patch: { visible: wetMode } }
    ]);
    btnWeather.textContent = wetMode ? 'WET DUSK' : 'ALPINE SUN';
    showBanner(wetMode ? 'WET DUSK • RAIN-SLICKED TARMAC' : 'CLEAR SUN • DRY TARMAC', wetMode ? '#ffb454' : '#64e8ff');
  }

  function cycleCamera() {
    camMode = camMode === 'chase' ? 'low' : camMode === 'low' ? 'hood' : 'chase';
    btnCam.textContent = 'CAM: ' + camMode.toUpperCase();
  }

  btnStart.onclick = () => {
    playing = true;
    elSplash.classList.add('hidden');
    audio.start();
    showBanner(`${world.cfg.name} • FULL THROTTLE`, '#4ee8ff');
  };
  btnWeather.onclick = toggleWeather;
  btnCam.onclick = cycleCamera;
  btnQual.onclick = () => {
    quality = (quality + 1) % 3;
    btnQual.textContent = 'QUAL: ' + ['ECO', 'BAL', 'HIGH'][quality];
  };
  btnSfx.onclick = () => {
    audio.start();
    audio.setMuted(!audio.isMuted());
    btnSfx.textContent = audio.isMuted() ? 'SFX: OFF' : 'SFX: ON';
  };

  function stepPhysics(dt) {
    if (!wheelDragging && Math.abs(wheelSteer) > 0.001) {
      wheelSteer *= Math.exp(-9.5 * dt);
      if (Math.abs(wheelSteer) < 0.005) wheelSteer = 0;
    }

    const gp = pollHardwareWheelAndGamepad();
    const keySteer = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
    let steerIn = keySteer;
    if (controlMode === 'wheel' && Math.abs(wheelSteer) > 0.01) steerIn = wheelSteer;
    else if (controlMode === 'tilt' && Math.abs(tiltSteer) > 0.01) steerIn = tiltSteer;
    if (gp && Math.abs(gp.steer) > 0.01) steerIn = gp.steer;
    steerIn = Math.max(-1, Math.min(1, steerIn));

    if (elWheel && controlMode !== 'off') {
      elWheel.style.transform = `rotate(${(-steerIn * 125).toFixed(1)}deg)`;
    }

    const throttle = Math.max(keys.up ? 1 : 0, gp ? gp.gas : 0);
    const brake = Math.max(keys.down ? 1 : 0, gp ? gp.brk : 0);
    const driftKey = keys.drift || (gp ? gp.drift : false);
    const nitroOn = (keys.nitro || (gp ? gp.nitro : false)) && car.nitro > 0.04 && throttle > 0;

    // High-RPM lift-off exhaust backfire pop
    if (prevThrottle > 0.5 && throttle < 0.1 && car.speed > 38) {
      car.flameTimer = Math.max(car.flameTimer, 0.22);
      audio.popExhaust();
    }
    prevThrottle = throttle;

    const topSpeed = nitroOn ? 92 : 74; // up to ~330 km/h with nitro
    const accel = nitroOn ? 39 : 24;
    if (throttle) {
      const curve = Math.max(0.24, 1 - (car.speed / topSpeed) * 0.72);
      car.speed += accel * curve * dt;
    } else {
      car.speed *= Math.exp(-0.42 * dt);
    }
    if (brake) car.speed -= 44 * dt;
    car.speed = Math.max(-12, Math.min(topSpeed, car.speed));

    if (nitroOn) {
      car.nitro = Math.max(0, car.nitro - 0.24 * dt);
      car.flameTimer = 0.18;
    } else {
      car.nitro = Math.min(1, car.nitro + (0.045 + Math.abs(car.driftAngle) * 0.34) * dt);
    }
    car.flameTimer = Math.max(0, car.flameTimer - dt);

    const speedFactor = Math.min(1, Math.abs(car.speed) / 14);
    const highSpeedDamp = 1 - Math.min(0.45, Math.abs(car.speed) / 165);
    car.steerAngle += (steerIn * 0.42 - car.steerAngle) * Math.min(1, dt * 11);

    const driftActive = (driftKey || (Math.abs(steerIn) > 0.52 && car.speed > 38 && wetMode)) && car.speed > 18;
    const turnRate = steerIn * (driftActive ? 2.15 : 1.55) * speedFactor * highSpeedDamp * (car.speed >= 0 ? 1 : -1);
    car.yaw += turnRate * dt;

    const targetDrift = driftActive ? steerIn * 0.28 : steerIn * 0.045 * speedFactor;
    car.driftAngle += (targetDrift - car.driftAngle) * Math.min(1, dt * (driftActive ? 6.5 : 8.5));
    if (driftActive && Math.abs(car.driftAngle) > 0.12) {
      car.score += Math.round(car.speed * Math.abs(car.driftAngle) * dt * 14);
    }

    const fx = -Math.sin(car.yaw);
    const fz = -Math.cos(car.yaw);
    car.x += fx * car.speed * dt;
    car.z += fz * car.speed * dt;
    car.wheelSpin -= (car.speed / 0.355) * dt;

    const near = spline.nearestPoint(car.x, car.z, car.splineIdx);
    car.splineIdx = near.idx;
    const maxLat = world.cfg.roadHalfWidth - 0.85;
    if (Math.abs(near.lateral) > maxLat) {
      const sign = Math.sign(near.lateral);
      const push = Math.abs(near.lateral) - maxLat;
      car.x -= near.right[0] * sign * push;
      car.z -= near.right[2] * sign * push;
      car.speed *= 0.94;
      car.driftAngle *= 0.6;
    }

    const targetY = near.y + 0.08;
    car.y += (targetY - car.y) * Math.min(1, dt * 18);
    const slopePitch = Math.asin(Math.max(-0.25, Math.min(0.25, near.tangent[1])));
    const accelPitch = (throttle ? 0.022 : 0) + (nitroOn ? 0.028 : 0) - (brake ? 0.042 : 0);
    car.pitch += (slopePitch + accelPitch - car.pitch) * Math.min(1, dt * 10);
    car.roll += (-steerIn * Math.min(1, car.speed / 45) * 0.065 - car.roll) * Math.min(1, dt * 10);

    const kmh = Math.abs(car.speed) * 3.6;
    const newGear = Math.min(6, Math.max(1, Math.floor(kmh / 54) + 1));
    if (newGear > car.gear && throttle) {
      car.flameTimer = 0.24;
      audio.popExhaust();
    }
    car.gear = newGear;
    const rpmNorm = Math.min(1, 0.16 + ((kmh % 54) / 54) * 0.82);

    if (playing) {
      car.lapTime += dt;
      if (car.lastS > spline.totalLen * 0.8 && near.sample.s < spline.totalLen * 0.2) {
        car.lap++;
        car.score += 1500;
        showBanner(`LAP ${car.lap} • +1500`, '#5effa8');
      }
      car.lastS = near.sample.s;
    }

    const flameShow = car.flameTimer > 0.01;
    const flameStretch = flameShow ? (0.8 + Math.random() * 0.6) : 0.001;
    const ops = [
      {
        type: 'updateNode',
        id: 'ml01-root',
        patch: {
          transform: {
            position: [car.x, car.y, car.z],
            rotation: nativeQuaternionFromEuler(car.pitch, car.yaw + car.driftAngle, car.roll),
            scale: [1, 1, 1]
          }
        }
      },
      {
        type: 'updateNode',
        id: 'ml01-flames-n',
        patch: { visible: flameShow, transform: { position: [0, 0, 0], rotation: [0, 0, 0, 1], scale: [1, 1, flameStretch] } }
      },
      { type: 'updateNode', id: wheelNodeIds[0], patch: { transform: { position: [-0.96, 0.355, -1.44], rotation: nativeQuaternionFromEuler(car.wheelSpin, car.steerAngle, 0), scale: [1, 1, 1] } } },
      { type: 'updateNode', id: wheelNodeIds[1], patch: { transform: { position: [ 0.96, 0.355, -1.44], rotation: nativeQuaternionFromEuler(car.wheelSpin, car.steerAngle, 0), scale: [1, 1, 1] } } },
      { type: 'updateNode', id: wheelNodeIds[2], patch: { transform: { position: [-1.00, 0.355,  1.40], rotation: nativeQuaternionFromEuler(car.wheelSpin, 0, 0), scale: [1, 1, 1] } } },
      { type: 'updateNode', id: wheelNodeIds[3], patch: { transform: { position: [ 1.00, 0.355,  1.40], rotation: nativeQuaternionFromEuler(car.wheelSpin, 0, 0), scale: [1, 1, 1] } } }
    ];

    for (const t of traffic) {
      t.s = (t.s + t.speed * t.dir * dt + spline.totalLen) % spline.totalLen;
      t.passedCooldown = Math.max(0, t.passedCooldown - dt);
      const sp = spline.sampleAtS(t.s);
      const tx = sp.pos[0] + sp.right[0] * t.lane;
      const ty = sp.pos[1] + 0.08;
      const tz = sp.pos[2] + sp.right[2] * t.lane;
      const tyaw = t.dir > 0 ? sp.yaw : sp.yaw + Math.PI;
      ops.push({
        type: 'updateNode',
        id: t.id,
        patch: {
          transform: {
            position: [tx, ty, tz],
            rotation: nativeQuaternionFromEuler(t.dir > 0 ? sp.pitch : -sp.pitch, tyaw, 0),
            scale: [1, 1, 1]
          }
        }
      });

      const d = Math.hypot(car.x - tx, car.z - tz);
      if (d < 2.75) {
        const nx = (car.x - tx) / (d || 1), nz = (car.z - tz) / (d || 1);
        car.x += nx * (2.8 - d);
        car.z += nz * (2.8 - d);
        car.speed *= 0.62;
        showBanner('IMPACT!', '#ff4d4d');
      } else if (d < 5.4 && car.speed > 34 && t.passedCooldown <= 0) {
        t.passedCooldown = 3.5;
        car.score += 350;
        car.nitro = Math.min(1, car.nitro + 0.16);
        showBanner('NEAR MISS  +350', '#5effb0');
      }
    }

    graph.apply(ops);

    audio.update(rpmNorm, throttle, nitroOn, driftActive ? Math.abs(car.driftAngle) * 3.2 : 0);
    elSpeed.textContent = String(Math.round(kmh));
    elGear.textContent = car.speed < -0.5 ? 'R' : String(car.gear);
    elRpmBar.style.width = `${Math.round(rpmNorm * 100)}%`;
    elNitroBar.style.width = `${Math.round(car.nitro * 100)}%`;
    elScore.textContent = car.score.toLocaleString();
    elLap.textContent = `LAP ${car.lap}`;
    elTime.textContent = fmtTime(car.lapTime);
    if (bannerTimer > 0) {
      bannerTimer -= dt;
      if (bannerTimer <= 0) elBanner.classList.remove('show');
    }
  }

  function renderFrame() {
    let dyaw = (car.yaw - car.driftAngle * 0.35) - camYawSmooth;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    camYawSmooth += dyaw * 0.18;
    const yawCam = camMode === 'hood' ? car.yaw : camYawSmooth;

    const fx = -Math.sin(yawCam), fz = -Math.cos(yawCam);
    const speedRatio = Math.min(1, Math.abs(car.speed) / 82);

    let eye, target, fov;
    if (camMode === 'hood') {
      eye = [car.x + fx * 0.35, car.y + 1.18, car.z + fz * 0.35];
      target = [car.x + fx * 26, car.y + 0.92 + car.pitch * 8, car.z + fz * 26];
      fov = 66 + speedRatio * 14;
    } else if (camMode === 'low') {
      eye = [car.x - fx * 4.85, car.y + 1.46, car.z - fz * 4.85];
      target = [car.x + fx * 12, car.y + 0.92, car.z + fz * 12];
      fov = 62 + speedRatio * 15;
    } else {
      eye = [car.x - fx * (5.85 + speedRatio * 0.8), car.y + 2.22, car.z - fz * (5.85 + speedRatio * 0.8)];
      target = [car.x + fx * 11, car.y + 1.04, car.z + fz * 11];
      fov = 60 + speedRatio * 14;
    }

    const cam = nativeCamera({ eye, target, up: [0, 1, 0], type: 'perspective', fov, near: 0.2, far: 1200 });

    const carLights = [
      [car.x + fx * 3.8, car.y + 0.85, car.z + fz * 3.8, 18],
      [car.x - fx * 2.6, car.y + 0.82, car.z - fz * 2.6, 9]
    ];
    const carLightColors = [
      [0.85, 0.95, 1.0, wetMode ? 26 : 13],
      [1.0, 0.14, 0.14, keys.down ? 26 : 13]
    ];
    if (car.flameTimer > 0.01) {
      carLights.push([car.x - fx * 3.0, car.y + 0.55, car.z - fz * 3.0, 10]);
      carLightColors.push([0.18, 0.82, 1.0, 28]);
    }
    // Feed 2 nearest Tokyo Wangan overhead expressway streetlamps into Moonstone's point-light budget!
    if (world.streetLightPositions.length) {
      const sorted = world.streetLightPositions
        .map(p => ({ p, d2: (p[0] - car.x) ** 2 + (p[2] - car.z) ** 2 }))
        .sort((a, b) => a.d2 - b.d2)
        .slice(0, 2);
      for (const item of sorted) {
        carLights.push(item.p);
        carLightColors.push([1.0, 0.82, 0.52, 28]);
      }
    }

    const cfg = world.cfg;
    const realm = wetMode ? 'dusk' : cfg.realm;
    const sun = sunPosition(wetMode ? Math.min(cfg.sunEl, 10) : cfg.sunEl, cfg.sunAz);

    lastRenderMetrics = renderer.render(graph, cam, {
      finish: true,
      realm,
      quality,
      airDensity: wetMode ? Math.max(cfg.airDensity, 0.0072) : cfg.airDensity,
      wind: 0.95,
      seconds: simTime,
      clouds: wetMode ? [28, 18, 0.74] : cfg.clouds,
      surfacePresets,
      shadows: quality > 0,
      shadowRadius: 115,
      sun,
      lights: carLights,
      lightColors: carLightColors,
      speed: Math.abs(car.speed) * 0.48
    });

    elStats.textContent = `MOONSTONE NATIVE WebGL2 • ${cfg.shortName} • ${lastRenderMetrics.triangles || 0} tris • ${world.treeCount} trees • ${pullCopyCount} PullCopy • ZERO Three.js`;
    frames++;
  }

  window.moonskaiRacerQA = window.moonskaiApexQA = {
    setTrack(id) { loadTrack(id); renderFrame(); },
    setLivery(idx) { applyLivery(idx); renderFrame(); },
    setWeather(wet) { if (wetMode !== !!wet) toggleWeather(); renderFrame(); },
    setCamera(mode) { camMode = mode; btnCam.textContent = 'CAM: ' + mode.toUpperCase(); renderFrame(); },
    setQuality(q) { quality = q; renderFrame(); },
    setControlMode(m) { setControlMode(m, true); renderFrame(); },
    driveDemo(speedMps = 56, nitro = true) {
      playing = true;
      elSplash.classList.add('hidden');
      car.speed = speedMps;
      car.flameTimer = nitro ? 1.5 : 0;
      keys.up = true;
      keys.nitro = nitro;
      for (let i = 0; i < 20; i++) { simTime += 0.05; stepPhysics(0.05); }
      renderFrame();
    },
    telemetry: () => ({
      frames,
      track: activeTrackId,
      livery: HERO_LIVERIES[liveryIdx].id,
      wetMode,
      camMode,
      quality,
      controlMode,
      speedKmh: Math.round(Math.abs(car.speed) * 3.6),
      triangles: lastRenderMetrics.triangles || 0,
      trees: world.treeCount,
      chevrons: world.chevronCount,
      pullCopyCount,
      multiplaneLayers: world.multiplaneLayers,
      webglError: canvas.getContext('webgl2')?.getError() ?? -1
    })
  };

  let lastTs = performance.now();
  function tick(ts) {
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;
    simTime += dt;
    if (playing) {
      stepPhysics(dt);
    } else {
      const sp = spline.sampleAtS(12);
      const laneOffset = world.cfg.roadHalfWidth * 0.42;
      car.x = sp.pos[0] - sp.right[0] * laneOffset;
      car.y = sp.pos[1] + 0.08;
      car.z = sp.pos[2] - sp.right[2] * laneOffset;
      car.yaw = sp.yaw;
      camYawSmooth = car.yaw;
    }
    renderFrame();
    requestAnimationFrame(tick);
  }

  window.addEventListener('resize', renderFrame);
  stepPhysics(0.016);
  const qaParam = urlParams.get('qa');
  if (qaParam !== null) {
    renderFrame();
    console.log('MOONSKAI_QA_OK', JSON.stringify(window.moonskaiRacerQA.telemetry()));
  } else {
    renderFrame();
    requestAnimationFrame(tick);
  }
}

boot().catch(err => {
  console.error('Moonskai Racer boot error:', err);
  elStats.textContent = 'BOOT ERROR: ' + err.message;
});
