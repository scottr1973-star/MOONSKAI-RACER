// MOONSKAI RACER v2.8 — Pure Moonstone Native WebGL2 Rival Supercar Racing Engine (ZERO Three.js)
// ZERO commuter/oncoming traffic: 4 competitive AI rival supercars + slipstream drafting + tire drift smoke!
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
import { evaluateMultiplaneLayers } from '../engine/construction_math/index.mjs';
import { buildRoadTextures, buildForgedCarbonTexture, loadPhotoPbrTexture } from './textures.mjs';
import {
  buildHeroCarMeshes,
  buildRivalSupercarMesh,
  buildDriftSmokePuffMesh,
  HERO_LIVERIES
} from './vehicles.mjs';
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
const elPos = document.getElementById('hud-pos');
const elTime = document.getElementById('hud-time');
const elBanner = document.getElementById('hud-banner');
const elImpactLeft = document.getElementById('impact-left');
const elImpactRight = document.getElementById('impact-right');
const elStats = document.getElementById('hud-stats');
const elTrackName = document.getElementById('hud-track-name');
const elSplash = document.getElementById('splash');
const btnStart = document.getElementById('btn-start');
const btnTrack = document.getElementById('btn-track');
const btnPaint = document.getElementById('btn-paint');
const btnCtrl = document.getElementById('btn-ctrl');
const btnWeather = document.getElementById('btn-weather');
const btnCam = document.getElementById('btn-cam');
const btnFx = document.getElementById('btn-fx');
const mpEls = {
  far: document.getElementById('mp-far'),
  mid: document.getElementById('mp-mid'),
  near: document.getElementById('mp-near'),
  glass: document.getElementById('mp-glass')
};
const btnQual = document.getElementById('btn-qual');
const btnSfx = document.getElementById('btn-sfx');
const btnFull = document.getElementById('btn-full');
const elWheel = document.getElementById('steering-wheel');
const elWheelBadge = document.getElementById('wheel-badge');
const ctrlPickerBtns = Array.from(document.querySelectorAll('#ctrl-picker .ctrl-opt'));
const trackPickerBtns = Array.from(document.querySelectorAll('#track-picker .ctrl-opt'));

// 1st-Person Cockpit HUD DOM
const elCockpitInterior = document.getElementById('cockpit-interior');
const elCockpitWheel = document.getElementById('cockpit-wheel');
const elCkSpeed = document.getElementById('ck-speed');
const elCkGear = document.getElementById('ck-gear');
const elCkRpmNum = document.getElementById('ck-rpm-num');
const elCkRpmArc = document.getElementById('ck-rpm-arc');
const elCkNitroBar = document.getElementById('ck-nitro-bar');
const elCkNitroPct = document.getElementById('ck-nitro-pct');
const elCkMode = document.getElementById('ck-mode');
const elCkGDot = document.getElementById('ck-g-dot');
const elCkTime = document.getElementById('ck-time');
const elCkLap = document.getElementById('ck-lap');
const elCkLeds = Array.from(document.querySelectorAll('#ck-leds .ck-led'));

const audio = createRacingAudio();
const TRACK_ORDER = ['norikura', 'mojave', 'redwood', 'wangan'];
const CAM_ORDER = ['chase', 'cockpit', 'low', 'hood'];
const FX_ORDER = ['real', 'depth', 'vivid', 'clean'];
const CAR_SCALE = 1.18;

let bannerTimer = 0;
function showBanner(text, color = '#3ae8ff') {
  elBanner.textContent = text;
  elBanner.style.color = color;
  elBanner.classList.add('show');
  bannerTimer = 1.65;
}

function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec % 1) * 100);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
}

async function boot() {
  let roadTexDry = buildRoadTextures(false);
  let roadTexWet = buildRoadTextures(true);
  let terrainPhotoTex = null;
  try {
    [roadTexDry, roadTexWet, terrainPhotoTex] = await Promise.all([
      loadPhotoPbrTexture('./assets/asphalt_pbr.jpg', { mode: 'ground', tile: 0.26, relief: 0.016, wet: false, darken: 0.92 }),
      loadPhotoPbrTexture('./assets/asphalt_pbr.jpg', { mode: 'ground', tile: 0.26, relief: 0.010, wet: true, darken: 0.62 }),
      loadPhotoPbrTexture('./assets/terrain_rock_pbr.jpg', { mode: 'world', tile: 0.055, relief: 0.022, wet: false, darken: 0.90 })
    ]);
  } catch (err) {
    console.warn('Photo PBR texture load fallback:', err);
  }
  const forgedCarbonTex = buildForgedCarbonTexture();

  const urlParams = new URLSearchParams(location.search);
  let activeTrackId = TRACK_ORDER.includes(urlParams.get('track')) ? urlParams.get('track') : 'norikura';
  let liveryIdx = 0;
  let playing = urlParams.has('qa');
  let camMode = CAM_ORDER.includes(urlParams.get('cam')) ? urlParams.get('cam') : 'chase';
  let fxMode = FX_ORDER.includes(urlParams.get('fx')) ? urlParams.get('fx') : 'real';
  let quality = compact ? 1 : 2;
  let wetMode = false;
  let simTime = 0;
  let frames = 0;
  let lastRenderMetrics = {};

  let graph = null;
  let renderer = null;
  let world = null;
  let spline = null;
  let pullCopyStats = { attempts: 0, duplicates: 0, fallbacks: 0, total: 0 };
  let impactLeftTimer = 0;
  let impactRightTimer = 0;
  let surfacePresets = {};
  let rivals = [];
  let smokePool = [];
  let smokeSpawnCooldown = 0;
  const wheelNodeIds = ['ml01-w-fl', 'ml01-w-fr', 'ml01-w-rl', 'ml01-w-rr'];

  const car = {
    x: 0, y: 5, z: 0,
    yaw: 0, pitch: 0, roll: 0,
    speed: 0, steerAngle: 0, steerSmoothed: 0, wheelSpin: 0, driftAngle: 0,
    nitro: 1.0, flameTimer: 0, gear: 1,
    splineIdx: 0, lap: 1, lapTime: 0, lastS: 12, progress: 12,
    position: 5, score: 0, slipstream: false
  };
  let camYawSmooth = 0;
  let prevThrottle = 0;

  function syncCameraUI() {
    document.body.classList.toggle('cockpit-view', camMode === 'cockpit');
    document.body.classList.toggle('cockpit-wet', wetMode);
    btnCam.textContent = 'CAM: ' + camMode.toUpperCase();
    btnCam.classList.toggle('highlight', camMode === 'cockpit' || camMode === 'chase');
  }

  function syncFxUI() {
    document.body.classList.toggle('depth-fx', fxMode === 'depth');
    if (btnFx) {
      btnFx.textContent = 'FX: ' + fxMode.toUpperCase();
      btnFx.classList.toggle('highlight', fxMode !== 'clean');
    }
  }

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

    const baseHero = buildHeroCarMeshes(HERO_LIVERIES[0].color);
    scene.meshes.push(
      { id: 'ml01-aero',    mesh: baseHero.aero },
      { id: 'ml01-wing',    mesh: baseHero.wing },
      { id: 'ml01-lights',  mesh: baseHero.lights },
      { id: 'ml01-exhaust', mesh: baseHero.exhaust },
      { id: 'ml01-flames',  mesh: baseHero.flames },
      { id: 'ml01-wheel',   mesh: baseHero.wheel },
      { id: 'drift-smoke',  mesh: buildDriftSmokePuffMesh() }
    );
    for (let li = 0; li < HERO_LIVERIES.length; li++) {
      const hm = li === 0 ? baseHero : buildHeroCarMeshes(HERO_LIVERIES[li].color);
      scene.meshes.push({ id: `ml01-body-${li}`, mesh: hm.body });
    }

    const startSample = spline.sampleAtS(12);
    const laneOffset = cfg.roadHalfWidth * 0.40;
    car.x = startSample.pos[0] - startSample.right[0] * laneOffset;
    car.y = startSample.pos[1] + 0.08;
    car.z = startSample.pos[2] - startSample.right[2] * laneOffset;
    car.yaw = startSample.yaw;
    car.pitch = 0;
    car.roll = 0;
    car.speed = 0;
    car.steerSmoothed = 0;
    car.driftAngle = 0;
    car.splineIdx = 0;
    car.lastS = 12;
    car.progress = 12;
    car.lap = 1;
    car.lapTime = 0;
    car.position = 5;
    car.slipstream = false;
    camYawSmooth = car.yaw;

    const addNode = (id, meshId, parentId, pos, rot = [0, 0, 0, 1], scale = [1, 1, 1], visible = true) => {
      scene.nodes.push({ id, name: id, meshId, visible, parentId, transform: { position: pos, rotation: rot, scale } });
    };

    const carRot = nativeQuaternionFromEuler(0, car.yaw, 0);
    addNode('ml01-root', null, null, [car.x, car.y, car.z], carRot, [CAR_SCALE, CAR_SCALE, CAR_SCALE]);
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

    // 8 pooled volumetric 3D tire drift smoke puffs
    smokePool = [];
    for (let si = 0; si < 8; si++) {
      const sid = `smoke-n-${si}`;
      addNode(sid, 'drift-smoke', null, [0, -50, 0], [0, 0, 0, 1], [0.001, 0.001, 0.001], false);
      smokePool.push({ id: sid, life: 0, maxLife: 0.55, x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0 });
    }

    // 4 Competitive Rival Supercars racing in the SAME direction (ZERO oncoming or commuter traffic!)
    const laneR = cfg.roadHalfWidth * 0.40;
    const rivalSpecs = [
      { name: 'TEAL GT3',    color: '#0e8c8e', style: 'gt3',     s: 36,  lane:  laneR,        baseSpeed: 54 },
      { name: 'SOLAR 458',   color: '#d49a12', style: 'italia',  s: 66,  lane: -laneR * 0.75, baseSpeed: 58 },
      { name: 'SHADOW SV',   color: '#1b2029', style: 'sv',      s: 102, lane:  laneR * 0.80, baseSpeed: 62 },
      { name: 'SILVER R34',  color: '#c8d2de', style: 'skyline', s: 142, lane: -laneR * 0.85, baseSpeed: 65 }
    ];

    rivals = [];
    for (let i = 0; i < rivalSpecs.length; i++) {
      const r = rivalSpecs[i];
      const mid = `rival-m-${i}`;
      const nid = `rival-n-${i}`;
      scene.meshes.push({ id: mid, mesh: buildRivalSupercarMesh(`Rival_${r.style}`, r.color, r.style) });
      const sp = spline.sampleAtS(r.s);
      addNode(
        nid, mid, null,
        [sp.pos[0] + sp.right[0] * r.lane, sp.pos[1] + 0.08, sp.pos[2] + sp.right[2] * r.lane],
        nativeQuaternionFromEuler(0, sp.yaw, 0),
        [CAR_SCALE, CAR_SCALE, CAR_SCALE]
      );
      rivals.push({
        ...r,
        id: nid,
        progress: r.s,
        speed: r.baseSpeed * 0.65,
        targetLane: r.lane,
        laneTimer: 1.5 + i * 0.9,
        wasAhead: true
      });
    }

    graph = createNativeSceneGraph(scene);
    pullCopyStats = applyPullCopyTrackFurniture(graph, spline, cfg);

    graph.apply([
      { type: 'updateNode', id: 'alpine-road',     patch: { visible: !wetMode } },
      { type: 'updateNode', id: 'alpine-road-wet', patch: { visible: wetMode } }
    ]);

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
    for (let i = 0; i < rivalSpecs.length; i++) surfacePresets[`rival-m-${i}`] = 'paint';

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const projectedTextures = {
      road: roadTexDry,
      'road-wet': roadTexWet,
      'ml01-aero': forgedCarbonTex,
      'ml01-wing': forgedCarbonTex
    };
    if (terrainPhotoTex) projectedTextures.land = terrainPhotoTex;
    renderer = createCinematicRenderer(canvas, {
      pixelRatio: dpr,
      foliage: world.foliageIds,
      shadowSize: compact ? 1024 : 2048,
      antialias: true,
      preserveDrawingBuffer: location.search.includes('qa'),
      sun,
      exposure: activeTrackId === 'wangan' ? 0.98 : activeTrackId === 'mojave' ? 0.96 : activeTrackId === 'redwood' ? 0.96 : 0.92,
      probe: terrainProbe || undefined,
      projectedTextures
    });

    elTrackName.textContent = cfg.name;
    btnTrack.textContent = `TRACK: ${cfg.shortName}`;
    btnWeather.textContent = wetMode ? 'WET DUSK' : 'CLEAR SUN';
    syncCameraUI();
    syncFxUI();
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

  loadTrack(activeTrackId);
  if (playing) elSplash.classList.add('hidden');

  // =========================================================================
  // PRECISION STEERING: Horizontal-Slide Wheel + Low-Pass Tilt + PC Gamepad
  // =========================================================================
  const keys = { up: false, down: false, left: false, right: false, drift: false, nitro: false };
  const isTouchDevice = window.matchMedia('(pointer: coarse)').matches || ('ontouchstart' in window && window.innerWidth < 1024);
  let controlMode = localStorage.getItem('moonskai_racer_ctrl_mode') || (isTouchDevice ? 'wheel' : 'off');
  if (!['wheel', 'tilt', 'off'].includes(controlMode)) controlMode = isTouchDevice ? 'wheel' : 'off';

  let wheelSteer = 0;
  let wheelDragging = false;
  let wheelPointerId = null;
  let wheelStartX = 0;
  let wheelStartSteer = 0;
  let tiltTarget = 0;
  let tiltSteer = 0;
  let tiltZero = null;
  let tiltListenerBound = false;
  let lastGamepadCamBtn = false;

  function applyResponseCurve(v, deadzone, power) {
    const abs = Math.abs(v);
    if (abs < deadzone) return 0;
    const norm = Math.min(1, (abs - deadzone) / (1 - deadzone));
    return Math.sign(v) * Math.pow(norm, power);
  }

  function updateControlModeUI() {
    document.body.classList.toggle('controls-visible', controlMode !== 'off');
    const labels = { wheel: 'CTRL: WHEEL', tilt: 'CTRL: TILT', off: 'CTRL: OFF' };
    btnCtrl.textContent = labels[controlMode];
    btnCtrl.classList.toggle('highlight', controlMode !== 'off');
    if (elWheelBadge) elWheelBadge.textContent = controlMode === 'tilt' ? 'TILT • TAP CENTER' : 'SLIDE WHEEL';
    for (const b of ctrlPickerBtns) b.classList.toggle('selected', b.dataset.ctrl === controlMode);
  }

  function onDeviceOrientation(e) {
    if (controlMode !== 'tilt') return;
    const angle = window.screen?.orientation?.angle ?? window.orientation ?? 0;
    const isLandscape = window.innerWidth > window.innerHeight;
    let raw = isLandscape ? (e.beta ?? 0) : (e.gamma ?? 0);
    if (isLandscape && (angle === 270 || angle === -90)) raw = -raw;
    if (!isLandscape && angle === 180) raw = -raw;
    if (tiltZero === null) tiltZero = raw;
    const delta = raw - tiltZero;
    const deadzone = 3.0;
    const maxAngle = 24.0;
    if (Math.abs(delta) < deadzone) {
      tiltTarget = 0;
    } else {
      const mag = Math.min(1, (Math.abs(delta) - deadzone) / (maxAngle - deadzone));
      tiltTarget = -Math.sign(delta) * Math.pow(mag, 1.15);
    }
  }

  async function enableTiltIfNeeded() {
    tiltZero = null;
    tiltTarget = 0;
    tiltSteer = 0;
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
    tiltTarget = 0;
    tiltSteer = 0;
    tiltZero = null;
    localStorage.setItem('moonskai_racer_ctrl_mode', mode);
    updateControlModeUI();
    if (mode === 'tilt') enableTiltIfNeeded();
    if (!silent) {
      const msg = mode === 'wheel'
        ? 'PRECISION SLIDE WHEEL ACTIVE'
        : mode === 'tilt'
          ? 'TILT STEERING ACTIVE • TAP WHEEL TO RECENTER'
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

  elWheel.addEventListener('pointerdown', e => {
    e.preventDefault();
    audio.start();
    if (controlMode === 'tilt') {
      tiltZero = null;
      showBanner('TILT CENTER CALIBRATED', '#5effb0');
      return;
    }
    if (controlMode !== 'wheel') return;
    wheelDragging = true;
    wheelPointerId = e.pointerId;
    elWheel.setPointerCapture(e.pointerId);
    wheelStartX = e.clientX;
    wheelStartSteer = wheelSteer;
  });
  elWheel.addEventListener('pointermove', e => {
    if (!wheelDragging || e.pointerId !== wheelPointerId) return;
    e.preventDefault();
    const dx = e.clientX - wheelStartX;
    const travelPx = Math.max(46, Math.min(72, elWheel.clientWidth * 0.52));
    const linear = Math.max(-1, Math.min(1, wheelStartSteer - dx / travelPx));
    wheelSteer = applyResponseCurve(linear, 0.07, 1.65);
  });
  const releaseWheel = e => {
    if (wheelPointerId !== null && e.pointerId !== wheelPointerId) return;
    wheelDragging = false;
    wheelPointerId = null;
  };
  elWheel.addEventListener('pointerup', releaseWheel);
  elWheel.addEventListener('pointercancel', releaseWheel);
  if (elWheelBadge) {
    elWheelBadge.addEventListener('pointerdown', e => {
      if (controlMode === 'tilt') {
        e.preventDefault();
        tiltZero = null;
        showBanner('TILT CENTER CALIBRATED', '#5effb0');
      }
    });
  }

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
    if (e.code === 'KeyF') cycleFx();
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

  
  // Chapter 14 Input Recovery: never leave throttle/steer stuck on tab switch or orientation change
  function clearAllActiveInputs() {
    for (const k of Object.keys(keys)) keys[k] = false;
    wheelDragging = false;
    wheelPointerId = null;
    wheelSteer = 0;
    tiltTarget = 0;
    for (const b of document.querySelectorAll('[data-key]')) b.classList.remove('active');
  }
  window.addEventListener('blur', clearAllActiveInputs);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearAllActiveInputs(); });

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
    const laneOffset = world.cfg.roadHalfWidth * 0.40;
    car.x = sp.pos[0] - sp.right[0] * laneOffset;
    car.y = sp.pos[1] + 0.08;
    car.z = sp.pos[2] - sp.right[2] * laneOffset;
    car.yaw = sp.yaw;
    car.speed = Math.min(car.speed, 18);
    car.driftAngle = 0;
    car.steerSmoothed = 0;
  }

  function toggleWeather() {
    wetMode = !wetMode;
    graph.apply([
      { type: 'updateNode', id: 'alpine-road',     patch: { visible: !wetMode } },
      { type: 'updateNode', id: 'alpine-road-wet', patch: { visible: wetMode } }
    ]);
    btnWeather.textContent = wetMode ? 'WET DUSK' : 'CLEAR SUN';
    syncCameraUI();
    showBanner(wetMode ? 'WET DUSK • RAIN-SLICKED TARMAC' : 'CLEAR SUN • DRY TARMAC', wetMode ? '#ffb454' : '#64e8ff');
  }

  function cycleCamera() {
    const nextIdx = (CAM_ORDER.indexOf(camMode) + 1) % CAM_ORDER.length;
    camMode = CAM_ORDER[nextIdx];
    syncCameraUI();
    showBanner(camMode === 'cockpit' ? '1ST-PERSON ML-01 COCKPIT VIEW' : `CAMERA: ${camMode.toUpperCase()}`, '#4ee8ff');
  }

  function isFullscreen() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  }
  function syncFullscreenUI() {
    if (!btnFull) return;
    const fs = isFullscreen();
    btnFull.textContent = fs ? 'EXIT FULL' : 'FULL';
    btnFull.classList.toggle('highlight', !fs);
  }
  function enterFullscreen() {
    const el = document.documentElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (req && !isFullscreen()) {
      try {
        const p = req.call(el);
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch {}
    }
    try {
      const lock = window.screen?.orientation?.lock;
      if (typeof lock === 'function') lock.call(window.screen.orientation, 'landscape').catch(() => {});
    } catch {}
  }
  function toggleFullscreen() {
    if (isFullscreen()) {
      const ex = document.exitFullscreen || document.webkitExitFullscreen;
      if (ex) {
        try {
          const p = ex.call(document);
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch {}
      }
    } else {
      enterFullscreen();
    }
  }
  document.addEventListener('fullscreenchange', syncFullscreenUI);
  document.addEventListener('webkitfullscreenchange', syncFullscreenUI);
  if (btnFull) btnFull.onclick = toggleFullscreen;
  syncFullscreenUI();

  btnStart.onclick = () => {
    playing = true;
    tiltZero = null;
    elSplash.classList.add('hidden');
    audio.start();
    enterFullscreen();
    showBanner(`${world.cfg.name} • 5-CAR SUPERCAR GRID`, '#4ee8ff');
  };
  btnWeather.onclick = toggleWeather;
  function cycleFx() {
    const nextIdx = (FX_ORDER.indexOf(fxMode) + 1) % FX_ORDER.length;
    fxMode = FX_ORDER[nextIdx];
    syncFxUI();
    const desc = {
      real: 'MOONSTONE CINEMA • CONTACT BOUNCE + ANAMORPHIC FLARE + DOF',
      depth: 'MOONSTONE MULTIPLANE PARALLAX • 4-DEPTH OPTICAL LAYERS',
      vivid: 'MOONSTONE VIVID • HIGH-CONTRAST MOTORSPORT GRADE',
      clean: 'MOONSTONE REFERENCE • ZERO-DOF TELEMETRY SHARP'
    };
    showBanner(desc[fxMode], fxMode === 'depth' ? '#ffb86c' : '#4ee8ff');
    renderFrame();
  }
  btnCam.onclick = cycleCamera;
  if (btnFx) btnFx.onclick = cycleFx;
  btnQual.onclick = () => {
    quality = (quality + 1) % 3;
    btnQual.textContent = 'QUAL: ' + ['ECO', 'BAL', 'HIGH'][quality];
  };
  btnSfx.onclick = () => {
    audio.start();
    audio.setMuted(!audio.isMuted());
    btnSfx.textContent = audio.isMuted() ? 'SFX: OFF' : 'SFX: ON';
  };

  function spawnDriftSmoke(fx, fz) {
    const rx = -fz, rz = fx; // right vector of car
    for (const side of [-1.02, 1.02]) {
      const slot = smokePool.find(p => p.life <= 0);
      if (!slot) break;
      slot.life = slot.maxLife;
      slot.x = car.x - fx * 1.48 + rx * side + (Math.random() - 0.5) * 0.25;
      slot.y = car.y + 0.34;
      slot.z = car.z - fz * 1.48 + rz * side + (Math.random() - 0.5) * 0.25;
      slot.vx = -fx * 3.5 + (Math.random() - 0.5) * 1.8;
      slot.vy = 1.65 + Math.random() * 0.85;
      slot.vz = -fz * 3.5 + (Math.random() - 0.5) * 1.8;
      slot.yaw = Math.random() * Math.PI * 2;
    }
  }

  function updateCockpitHUD(kmh, rpmNorm, nitroOn, driftActive) {
    if (camMode !== 'cockpit') return;
    if (elCockpitWheel) {
      elCockpitWheel.style.transform = `rotate(${(-car.steerSmoothed * 110).toFixed(1)}deg)`;
    }
    if (elCockpitInterior) {
      const speedVib = Math.min(1, kmh / 260);
      const vibY = Math.sin(simTime * 34) * 1.4 * speedVib;
      const gShiftX = (car.steerSmoothed * 8.5 * speedVib).toFixed(1);
      const gRoll = (-car.steerSmoothed * 1.35 * speedVib).toFixed(2);
      elCockpitInterior.style.transform = `translate3d(${gShiftX}px, ${vibY.toFixed(1)}px, 0) rotate(${gRoll}deg)`;
    }
    if (elCkSpeed) elCkSpeed.textContent = String(Math.round(kmh));
    if (elCkGear) elCkGear.textContent = car.speed < -0.5 ? 'R' : String(car.gear);
    const rpmVal = Math.round(1100 + rpmNorm * 7900);
    if (elCkRpmNum) elCkRpmNum.textContent = `${rpmVal} RPM`;
    if (elCkRpmArc) {
      const dashLen = 170;
      elCkRpmArc.style.strokeDashoffset = String((dashLen * (1 - rpmNorm)).toFixed(1));
      elCkRpmArc.style.stroke = rpmNorm > 0.88 ? '#ff3b4e' : rpmNorm > 0.72 ? '#ffbe2e' : '#3ae8ff';
    }
    if (elCkNitroBar) elCkNitroBar.style.width = `${Math.round(car.nitro * 100)}%`;
    if (elCkNitroPct) elCkNitroPct.textContent = `${Math.round(car.nitro * 100)}%`;
    if (elCkMode) {
      elCkMode.textContent = nitroOn ? 'AFTERBURNER' : car.slipstream ? 'SLIPSTREAM' : driftActive ? 'DRIFT SLIP' : (wetMode ? 'WET • TRACK' : 'DRY • SPORT');
      elCkMode.style.color = nitroOn ? '#44f0ff' : car.slipstream ? '#5effb0' : driftActive ? '#ffbe2e' : '#3ae8ff';
    }
    if (elCkGDot) {
      const gPct = 50 - Math.max(-44, Math.min(44, car.steerSmoothed * Math.min(1, kmh / 120) * 44));
      elCkGDot.style.left = `${gPct.toFixed(1)}%`;
    }
    if (elCkTime) elCkTime.textContent = fmtTime(car.lapTime);
    if (elCkLap) elCkLap.textContent = `P${car.position}/5 • LAP ${car.lap}`;

    const ledThreshold = Math.max(0, (rpmNorm - 0.45) / 0.53);
    const litCount = Math.round(ledThreshold * elCkLeds.length);
    const blinkOff = rpmNorm > 0.94 && Math.floor(simTime * 16) % 2 === 0;
    for (let i = 0; i < elCkLeds.length; i++) {
      const lit = !blinkOff && i < litCount;
      const color = i < 4 ? '#2eff9b' : i < 7 ? '#ffbe2e' : '#ff334b';
      elCkLeds[i].setAttribute('fill', lit ? color : '#182232');
    }
  }

  function stepPhysics(dt) {
    if (!wheelDragging && Math.abs(wheelSteer) > 0.001) {
      wheelSteer *= Math.exp(-11.0 * dt);
      if (Math.abs(wheelSteer) < 0.004) wheelSteer = 0;
    }
    tiltSteer += (tiltTarget - tiltSteer) * Math.min(1, dt * 9.5);

    const gp = pollHardwareWheelAndGamepad();
    const keySteer = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
    let rawSteerIn = keySteer;
    if (controlMode === 'wheel' && Math.abs(wheelSteer) > 0.005) rawSteerIn = wheelSteer;
    else if (controlMode === 'tilt' && Math.abs(tiltSteer) > 0.005) rawSteerIn = tiltSteer;
    if (gp && Math.abs(gp.steer) > 0.01) rawSteerIn = gp.steer;
    rawSteerIn = Math.max(-1, Math.min(1, rawSteerIn));

    const steerLerp = Math.abs(rawSteerIn) > Math.abs(car.steerSmoothed) ? 9.5 : 13.0;
    car.steerSmoothed += (rawSteerIn - car.steerSmoothed) * Math.min(1, dt * steerLerp);
    if (Math.abs(car.steerSmoothed) < 0.004 && rawSteerIn === 0) car.steerSmoothed = 0;
    const steerIn = car.steerSmoothed;

    if (elWheel && controlMode !== 'off') {
      elWheel.style.transform = `rotate(${(-steerIn * 115).toFixed(1)}deg)`;
    }

    const rawThrottle = Math.max(keys.up ? 1 : 0, gp ? gp.gas : 0);
    const brake = Math.max(keys.down ? 1 : 0, gp ? gp.brk : 0);
    const driftKey = keys.drift || (gp ? gp.drift : false);
    // NOS button works standalone on mobile (no need to hold GAS simultaneously!)
    const nitroOn = (keys.nitro || (gp ? gp.nitro : false)) && car.nitro > 0.02 && !brake;
    const throttle = nitroOn ? 1 : rawThrottle;

    if (prevThrottle > 0.5 && throttle < 0.1 && car.speed > 38) {
      car.flameTimer = Math.max(car.flameTimer, 0.24);
      audio.popExhaust();
    }
    prevThrottle = throttle;

    const draftMult = car.slipstream ? 1.14 : 1.0;
    const topSpeed = (nitroOn ? 108 : 78) * (car.slipstream ? 1.06 : 1.0);
    const accel = (nitroOn ? 56 : 26) * draftMult;
    if (throttle) {
      const curve = Math.max(0.28, 1 - (car.speed / topSpeed) * 0.68);
      car.speed += accel * curve * dt;
    } else {
      car.speed *= Math.exp(-0.42 * dt);
    }
    if (brake) car.speed -= 45 * dt;
    car.speed = Math.max(-12, Math.min(topSpeed, car.speed));

    if (nitroOn) {
      car.nitro = Math.max(0, car.nitro - 0.24 * dt);
      car.flameTimer = 0.20;
    } else {
      const draftCharge = car.slipstream ? 0.16 : 0;
      car.nitro = Math.min(1, car.nitro + (0.045 + Math.abs(car.driftAngle) * 0.36 + draftCharge) * dt);
    }
    car.flameTimer = Math.max(0, car.flameTimer - dt);

    const speedFactor = Math.min(1, Math.abs(car.speed) / 14);
    const highSpeedDamp = 1 - Math.min(0.55, Math.abs(car.speed) / 135);
    car.steerAngle += (steerIn * 0.38 - car.steerAngle) * Math.min(1, dt * 10);

    const driftActive = (driftKey || (Math.abs(steerIn) > 0.62 && car.speed > 38 && wetMode)) && car.speed > 18;
    const turnRate = steerIn * (driftActive ? 1.88 : 1.32) * speedFactor * highSpeedDamp * (car.speed >= 0 ? 1 : -1);
    car.yaw += turnRate * dt;

    const targetDrift = driftActive ? steerIn * 0.29 : steerIn * 0.04 * speedFactor;
    car.driftAngle += (targetDrift - car.driftAngle) * Math.min(1, dt * (driftActive ? 6.5 : 9.0));
    if (driftActive && Math.abs(car.driftAngle) > 0.10) {
      car.score += Math.round(car.speed * Math.abs(car.driftAngle) * dt * 16);
    }

    const fx = -Math.sin(car.yaw);
    const fz = -Math.cos(car.yaw);
    car.x += fx * car.speed * dt;
    car.z += fz * car.speed * dt;
    car.wheelSpin -= (car.speed / 0.355) * dt;

    // Spawn billowing tire drift smoke during drifts
    smokeSpawnCooldown = Math.max(0, smokeSpawnCooldown - dt);
    if (driftActive && Math.abs(car.driftAngle) > 0.08 && smokeSpawnCooldown <= 0) {
      spawnDriftSmoke(fx, fz);
      smokeSpawnCooldown = 0.075;
    }

    const near = spline.nearestPoint(car.x, car.z, car.splineIdx);
    car.splineIdx = near.idx;
    // Exact solid guardrail inner face minus 1.18x car half-width (1.36m) — NEVER pass through rail, ZERO shoulder drag!
    const railInner = world.cfg.roadHalfWidth + (world.cfg.barrierStyle === 'jersey' ? 0.82 : 0.96);
    const maxLat = railInner - 1.36;
    if (Math.abs(near.lateral) > maxLat) {
      const sign = Math.sign(near.lateral);
      const push = Math.abs(near.lateral) - maxLat;
      car.x -= near.right[0] * sign * push;
      car.z -= near.right[2] * sign * push;
      // Align nose smoothly along the guardrail tangent so you glide at 100% speed with ZERO drag!
      let yawErr = near.sample.yaw - car.yaw;
      while (yawErr > Math.PI) yawErr -= Math.PI * 2;
      while (yawErr < -Math.PI) yawErr += Math.PI * 2;
      car.yaw += yawErr * Math.min(1, dt * 10);
      car.driftAngle *= 0.85;
    }

    const targetY = near.y + 0.08;
    car.y += (targetY - car.y) * Math.min(1, dt * 18);
    const slopePitch = Math.asin(Math.max(-0.25, Math.min(0.25, near.tangent[1])));
    const accelPitch = (throttle ? 0.022 : 0) + (nitroOn ? 0.028 : 0) - (brake ? 0.042 : 0);
    car.pitch += (slopePitch + accelPitch - car.pitch) * Math.min(1, dt * 10);
    car.roll += (-steerIn * Math.min(1, car.speed / 45) * 0.068 - car.roll) * Math.min(1, dt * 10);

    const kmh = Math.abs(car.speed) * 3.6;
    const newGear = Math.min(6, Math.max(1, Math.floor(kmh / 54) + 1));
    if (newGear !== car.gear && (throttle || kmh > 95)) {
      car.flameTimer = Math.max(car.flameTimer, 0.25);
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
      car.progress = (car.lap - 1) * spline.totalLen + near.sample.s;
    }

    const flameShow = car.flameTimer > 0.01;
    const flameStretch = flameShow ? (0.72 + Math.random() * 0.42) : 0.001;
    const ops = [
      {
        type: 'updateNode',
        id: 'ml01-root',
        patch: {
          transform: {
            position: [car.x, car.y, car.z],
            rotation: nativeQuaternionFromEuler(car.pitch, car.yaw + car.driftAngle, car.roll),
            scale: [CAR_SCALE, CAR_SCALE, CAR_SCALE]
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

    // Update volumetric 3D drift smoke pool
    for (const p of smokePool) {
      if (p.life > 0) {
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const frac = 1 - Math.max(0, p.life / p.maxLife);
        const s = p.life > 0 ? (0.45 + frac * 1.95) * (1 - frac * 0.35) : 0.001;
        ops.push({
          type: 'updateNode',
          id: p.id,
          patch: {
            visible: p.life > 0,
            transform: {
              position: [p.x, p.y, p.z],
              rotation: nativeQuaternionFromEuler(0, p.yaw + frac * 1.2, 0),
              scale: [s, s * 0.72, s]
            }
          }
        });
      }
    }

    // Update 4 Competitive Rival Supercars (same-direction racing, dynamic lanes, rubber-banding, slipstream)
    let aheadCount = 0;
    let inSlipstream = false;
    const maxRivalLane = world.cfg.roadHalfWidth * 0.48;
    for (const r of rivals) {
      const gap = r.progress - car.progress; // positive = rival ahead of player
      // Competitive pace: stays door-to-door without unfair teleporting
      let targetSpd = r.baseSpeed;
      if (gap > 95) targetSpd *= 0.84;
      else if (gap < -75) targetSpd = Math.min(78, r.baseSpeed * 1.22);
      else if (Math.abs(gap) < 28) targetSpd = Math.max(r.baseSpeed, Math.min(74, car.speed * 0.96 + 3));
      r.speed += (targetSpd - r.speed) * Math.min(1, dt * 1.8);

      r.progress += r.speed * dt;
      r.s = ((r.progress % spline.totalLen) + spline.totalLen) % spline.totalLen;

      // Dynamic racing line / defending inside line
      r.laneTimer -= dt;
      if (r.laneTimer <= 0) {
        r.laneTimer = 2.6 + Math.random() * 2.8;
        r.targetLane = (Math.random() * 2 - 1) * maxRivalLane;
      }
      r.lane += (r.targetLane - r.lane) * Math.min(1, dt * 1.4);

      const sp = spline.sampleAtS(r.s);
      const rx = sp.pos[0] + sp.right[0] * r.lane;
      const ry = sp.pos[1] + 0.08;
      const rz = sp.pos[2] + sp.right[2] * r.lane;
      ops.push({
        type: 'updateNode',
        id: r.id,
        patch: {
          transform: {
            position: [rx, ry, rz],
            rotation: nativeQuaternionFromEuler(sp.pitch, sp.yaw, 0),
            scale: [CAR_SCALE, CAR_SCALE, CAR_SCALE]
          }
        }
      });

      if (r.progress > car.progress) aheadCount++;

      // Overtake bonus detection
      const isNowAhead = r.progress > car.progress;
      if (playing && r.wasAhead && !isNowAhead && Math.abs(gap) < 35) {
        car.score += 500;
        car.nitro = Math.min(1, car.nitro + 0.18);
        showBanner(`OVERTAKE ${r.name} • +500`, '#5effb0');
      }
      r.wasAhead = isNowAhead;

      // Slipstream drafting check (behind rival within 22m and within 2.4m laterally)
      const d = Math.hypot(car.x - rx, car.z - rz);
      if (gap > 3.5 && gap < 22 && d < 23 && Math.abs(near.lateral - r.lane) < 2.6 && car.speed > 30) {
        inSlipstream = true;
      }

      // Chapter 23 Directional door-to-door impact feedback + recovery guidance
      if (d < 2.85) {
        const nx = (car.x - rx) / (d || 1), nz = (car.z - rz) / (d || 1);
        car.x += nx * (2.90 - d);
        car.z += nz * (2.90 - d);
        car.speed *= 0.92;
        const rightDot = (-fz) * (rx - car.x) + (fx) * (rz - car.z);
        if (rightDot >= 0) {
          impactRightTimer = 0.45;
          showBanner('DOOR CONTACT RIGHT — STEER LEFT', '#ff9e38');
        } else {
          impactLeftTimer = 0.45;
          showBanner('DOOR CONTACT LEFT — STEER RIGHT', '#ff9e38');
        }
      }
    }

    car.position = aheadCount + 1;
    if (inSlipstream && !car.slipstream && playing) {
      showBanner('SLIPSTREAM DRAFTING • +BOOST', '#5effb0');
    }
    car.slipstream = inSlipstream;

    graph.apply(ops);

    audio.update(rpmNorm, throttle, nitroOn, driftActive ? Math.abs(car.driftAngle) * 3.2 : 0);
    elSpeed.textContent = String(Math.round(kmh));
    elGear.textContent = car.speed < -0.5 ? 'R' : String(car.gear);
    elRpmBar.style.width = `${Math.round(rpmNorm * 100)}%`;
    elNitroBar.style.width = `${Math.round(car.nitro * 100)}%`;
    elScore.textContent = car.score.toLocaleString();
    elLap.textContent = `LAP ${car.lap}`;
    if (elPos) elPos.textContent = `POS ${car.position}/5`;
    elTime.textContent = fmtTime(car.lapTime);
    updateCockpitHUD(kmh, rpmNorm, nitroOn, driftActive);

    if (impactLeftTimer > 0) impactLeftTimer = Math.max(0, impactLeftTimer - dt);
    if (impactRightTimer > 0) impactRightTimer = Math.max(0, impactRightTimer - dt);
    if (elImpactLeft) elImpactLeft.classList.toggle('hit', impactLeftTimer > 0.01);
    if (elImpactRight) elImpactRight.classList.toggle('hit', impactRightTimer > 0.01);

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

    const yawCam = camMode === 'cockpit'
      ? car.yaw + car.steerSmoothed * 0.065
      : camMode === 'hood'
        ? car.yaw
        : camYawSmooth;

    const fx = -Math.sin(yawCam), fz = -Math.cos(yawCam);
    const speedRatio = Math.min(1, Math.abs(car.speed) / 82);

    let eye, target, fov;
    if (camMode === 'cockpit') {
      eye = [car.x + fx * 0.84, car.y + 1.34, car.z + fz * 0.84];
      target = [car.x + fx * 28, car.y + 1.12 + car.pitch * 8.5, car.z + fz * 28];
      fov = 64 + speedRatio * 10;
    } else if (camMode === 'hood') {
      eye = [car.x + fx * 0.42, car.y + 1.38, car.z + fz * 0.42];
      target = [car.x + fx * 26, car.y + 1.08 + car.pitch * 8, car.z + fz * 26];
      fov = 62 + speedRatio * 11;
    } else if (camMode === 'low') {
      // Assetto Corsa / LaFerrari low-slung telephoto pursuit camera (full rear diffuser & tires in frame!)
      eye = [car.x - fx * (5.85 + speedRatio * 0.45), car.y + 1.52, car.z - fz * (5.85 + speedRatio * 0.45)];
      target = [car.x + fx * 16, car.y + 1.05, car.z + fz * 16];
      fov = 53 + speedRatio * 7;
    } else {
      // Planted true-scale supercar chase framing (full 1.18x car framed cleanly, zero clipping!)
      eye = [car.x - fx * (6.65 + speedRatio * 0.65), car.y + 2.22, car.z - fz * (6.65 + speedRatio * 0.65)];
      target = [car.x + fx * 15, car.y + 1.08, car.z + fz * 15];
      fov = 52 + speedRatio * 8;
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
      carLights.push([car.x - fx * 3.0, car.y + 0.55, car.z - fz * 3.0, 11]);
      carLightColors.push([1.0, 0.52, 0.16, 30]);
    }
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

    // Moonstone Native Post-Processing & Film Profiles (unlocking Contact Bounce, Anamorphic Flare & Thin-Lens DOF!)
    const fxConfig = fxMode === 'depth'
      ? { finish: { profile: 'vivid', strength: 0.48, threshold: 0.70 }, focus: 0 }
      : fxMode === 'vivid'
        ? { finish: { profile: 'vivid', strength: 0.62, threshold: 0.66 }, focus: 6.6 }
        : fxMode === 'clean'
          ? { finish: { profile: 'reference', strength: 0.25, threshold: 0.80 }, focus: 0 }
          : { finish: { profile: 'cinema', strength: 0.44, threshold: 0.72 }, focus: 0 };

    lastRenderMetrics = renderer.render(graph, cam, {
      finish: fxConfig.finish,
      focus: camMode === 'cockpit' ? 0 : fxConfig.focus,
      temporal: false,
      realm,
      quality,
      airDensity: wetMode ? Math.max(cfg.airDensity, 0.0072) : cfg.airDensity,
      wind: 0.95,
      seconds: simTime,
      clouds: wetMode ? [28, 18, 0.74] : cfg.clouds,
      surfacePresets,
      shadows: quality > 0,
      shadowCenter: [car.x, car.y, car.z],
      shadowRadius: 60,
      sun,
      lights: carLights,
      lightColors: carLightColors,
      speed: Math.abs(car.speed) * 0.12
    });

    // Live Moonstone Multiplane Parallax Layer evaluation (evaluateMultiplaneLayers)
    if (fxMode === 'depth') {
      const mpCamX = Math.sin(yawCam * 1.4) * 52 + car.steerSmoothed * 28;
      const mpCamY = car.pitch * 90 + Math.sin(simTime * 0.6) * 4;
      const evaluated = evaluateMultiplaneLayers([
        { id: 'far',   depth: 36, x: 0, y: 0, scale: 1.04 },
        { id: 'mid',   depth: 16, x: (simTime * 4) % 90 - 45, y: 0, scale: 1.02 },
        { id: 'near',  depth: 7,  x: 0, y: 0, scale: 1.01 },
        { id: 'glass', depth: 2,  x: 0, y: 0, scale: 1.00 }
      ], { camera: [mpCamX, mpCamY], focalDistance: 10 });
      for (const layer of evaluated) {
        const el = mpEls[layer.id];
        if (el) {
          el.style.transform = `translate3d(${layer.x.toFixed(1)}px, ${layer.y.toFixed(1)}px, 0) scale(${(1 + (layer.scale - 0.5) * 0.08).toFixed(3)})`;
        }
      }
    }

    elStats.textContent = `MOONSTONE NATIVE WebGL2 • ${cfg.shortName} • FX:${fxMode.toUpperCase()} • ${lastRenderMetrics.triangles || 0} tris • ZERO Three.js`;
    frames++;
  }

  window.moonskaiRacerQA = window.moonskaiApexQA = {
    setTrack(id) { loadTrack(id); renderFrame(); },
    setLivery(idx) { applyLivery(idx); renderFrame(); },
    setWeather(wet) { if (wetMode !== !!wet) toggleWeather(); renderFrame(); },
    setCamera(mode) { if (CAM_ORDER.includes(mode)) { camMode = mode; syncCameraUI(); renderFrame(); } },
    setQuality(q) { quality = q; renderFrame(); },
    setControlMode(m) { setControlMode(m, true); renderFrame(); },
    setFxMode(m) { if (FX_ORDER.includes(m)) { fxMode = m; syncFxUI(); renderFrame(); } },
    testNitroStandalone() { playing = true; elSplash.classList.add('hidden'); car.speed = 20; car.nitro = 1.0; keys.up = false; keys.nitro = true; for (let i = 0; i < 30; i++) { simTime += 0.033; stepPhysics(0.033); } keys.nitro = false; return { speedKmh: Math.round(car.speed * 3.6), nitroLeft: +car.nitro.toFixed(2), flameTimer: +car.flameTimer.toFixed(2) }; },
    testGuardrailNoDrag() { playing = true; elSplash.classList.add('hidden'); car.speed = 65; keys.up = true; keys.right = true; for (let i = 0; i < 40; i++) { simTime += 0.033; stepPhysics(0.033); } keys.right = false; const near = spline.nearestPoint(car.x, car.z, car.splineIdx); const railInner = world.cfg.roadHalfWidth + (world.cfg.barrierStyle === 'jersey' ? 0.82 : 0.96); return { speedKmh: Math.round(car.speed * 3.6), lateral: +near.lateral.toFixed(2), maxLat: +(railInner - 1.36).toFixed(2), railInner: +railInner.toFixed(2), clippedThrough: Math.abs(near.lateral) + 1.36 > railInner + 0.05 }; },
    triggerImpactDemo(side = 'left') { if (side === 'right') { impactRightTimer = 0.6; if (elImpactRight) elImpactRight.classList.add('hit'); showBanner('DOOR CONTACT RIGHT — STEER LEFT', '#ff9e38'); } else { impactLeftTimer = 0.6; if (elImpactLeft) elImpactLeft.classList.add('hit'); showBanner('DOOR CONTACT LEFT — STEER RIGHT', '#ff9e38'); } },
    driveDemo(speedMps = 56, nitro = true, steerVal = 0, drift = false) {
      playing = true;
      elSplash.classList.add('hidden');
      car.speed = speedMps;
      car.flameTimer = nitro ? 1.5 : 0;
      wheelSteer = steerVal;
      keys.up = true;
      keys.nitro = nitro;
      keys.drift = drift;
      for (let i = 0; i < 20; i++) { simTime += 0.05; stepPhysics(0.05); }
      renderFrame();
    },
    telemetry: () => ({
      frames,
      track: activeTrackId,
      livery: HERO_LIVERIES[liveryIdx].id,
      wetMode,
      camMode,
      fxMode,
      quality,
      controlMode,
      position: car.position,
      rivalCount: rivals.length,
      speedKmh: Math.round(Math.abs(car.speed) * 3.6),
      triangles: lastRenderMetrics.triangles || 0,
      trees: world.treeCount,
      chevrons: world.chevronCount,
      pullCopyCount: pullCopyStats.total,
      pullCopyStats,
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
      const substeps = dt > 0.018 ? Math.min(3, Math.ceil(dt / 0.016)) : 1;
      const subDt = dt / substeps;
      for (let s = 0; s < substeps; s++) stepPhysics(subDt);
    } else {
      const sp = spline.sampleAtS(12);
      const laneOffset = world.cfg.roadHalfWidth * 0.40;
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
