// MOONSKAI RACER — Pure Moonstone Native WebGL2 Racing Engine (ZERO Three.js)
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
import {
  buildRoadTextures,
  buildWingLiveryTexture,
  buildGantrySignTexture,
  buildChevronSignTexture,
  loadImage
} from './textures.mjs';
import { buildHeroCarMeshes, buildTrafficCarMesh } from './vehicles.mjs';
import { buildAlpineWorld, applyPullCopyTrackFurniture, ROAD_HALF_WIDTH } from './track.mjs';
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
const elSplash = document.getElementById('splash');
const btnStart = document.getElementById('btn-start');
const btnWeather = document.getElementById('btn-weather');
const btnCam = document.getElementById('btn-cam');
const btnQual = document.getElementById('btn-qual');
const btnSfx = document.getElementById('btn-sfx');
const btnCtrl = document.getElementById('btn-ctrl');
const elWheel = document.getElementById('steering-wheel');
const elWheelBadge = document.getElementById('wheel-badge');
const ctrlPickerBtns = Array.from(document.querySelectorAll('#ctrl-picker .ctrl-opt'));

const audio = createRacingAudio();

function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec * 100) % 100);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
}

let bannerTimer = 0;
function showBanner(text, color = '#4ee8ff') {
  elBanner.textContent = text;
  elBanner.style.color = color;
  elBanner.classList.add('show');
  bannerTimer = 1.65;
}

async function boot() {
  const logoImg = await loadImage('./assets/moonskai_logo.jpg');
  const roadTexDry = buildRoadTextures(false);
  const roadTexWet = buildRoadTextures(true);
  const wingTex = buildWingLiveryTexture(logoImg);
  const gantryTex = buildGantrySignTexture(logoImg);
  const chevronTex = buildChevronSignTexture();

  // Build native scene document
  const scene = structuredClone(createNativeScenePreset('empty'));
  scene.name = 'Moonskai Apex — Alpine Pass';

  // Build Alpine Mountain Pass world (erosion terrain, swept highway, guardrails, gantries, chevrons, conifers)
  const world = buildAlpineWorld(scene, compact);
  const { spline, terrain, foliageIds } = world;

  // Add second road mesh resource for instant 0ms Wet Dusk tarmac switching
  const roadMeshRes = scene.meshes.find(m => m.id === 'road');
  scene.meshes.push({ id: 'road-wet', mesh: structuredClone(roadMeshRes.mesh) });
  scene.nodes.push({
    id: 'alpine-road-wet',
    name: 'alpine-road-wet',
    meshId: 'road-wet',
    visible: false,
    parentId: null,
    transform: { position: [0, 0, 0], rotation: [0, 0, 0, 1], scale: [1, 1, 1] }
  });

  // Build Custom Blue Moonskai Labs ML-01 Hypercar meshes
  const hero = buildHeroCarMeshes();
  scene.meshes.push(
    { id: 'ml01-body', mesh: hero.body },
    { id: 'ml01-aero', mesh: hero.aero },
    { id: 'ml01-wing', mesh: hero.wing },
    { id: 'ml01-lights', mesh: hero.lights },
    { id: 'ml01-exhaust', mesh: hero.exhaust },
    { id: 'ml01-flames', mesh: hero.flames },
    { id: 'ml01-wheel', mesh: hero.wheel }
  );

  // Hero car hierarchy
  const startSample = spline.sampleAtS(12);
  scene.nodes.push(
    { id: 'ml01-root', name: 'ML-01 Hypercar', meshId: null, visible: true, parentId: null, transform: { position: [startSample.pos[0], startSample.pos[1] + 0.08, startSample.pos[2]], rotation: nativeQuaternionFromEuler(0, startSample.yaw, 0), scale: [1, 1, 1] } },
    { id: 'ml01-body-n', name: 'Body', meshId: 'ml01-body', visible: true, parentId: 'ml01-root', transform: { position: [0, 0, 0], rotation: [0, 0, 0, 1], scale: [1, 1, 1] } },
    { id: 'ml01-aero-n', name: 'Aero', meshId: 'ml01-aero', visible: true, parentId: 'ml01-root', transform: { position: [0, 0, 0], rotation: [0, 0, 0, 1], scale: [1, 1, 1] } },
    { id: 'ml01-wing-n', name: 'Wing', meshId: 'ml01-wing', visible: true, parentId: 'ml01-root', transform: { position: [0, 0, 0], rotation: [0, 0, 0, 1], scale: [1, 1, 1] } },
    { id: 'ml01-lights-n', name: 'Lights', meshId: 'ml01-lights', visible: true, parentId: 'ml01-root', transform: { position: [0, 0, 0], rotation: [0, 0, 0, 1], scale: [1, 1, 1] } },
    { id: 'ml01-exhaust-n', name: 'Exhaust', meshId: 'ml01-exhaust', visible: true, parentId: 'ml01-root', transform: { position: [0, 0, 0], rotation: [0, 0, 0, 1], scale: [1, 1, 1] } },
    { id: 'ml01-flames-n', name: 'Flames', meshId: 'ml01-flames', visible: false, parentId: 'ml01-root', transform: { position: [0, 0, 0], rotation: [0, 0, 0, 1], scale: [1, 1, 1] } }
  );

  const wheelDefs = [
    ['ml01-w-fl', [-0.94, 0.35, -1.42]],
    ['ml01-w-fr', [0.94, 0.35, -1.42]],
    ['ml01-w-rl', [-0.98, 0.35, 1.38]],
    ['ml01-w-rr', [0.98, 0.35, 1.38]]
  ];
  for (const [id, pos] of wheelDefs) {
    scene.nodes.push({
      id, name: id, meshId: 'ml01-wheel', visible: true, parentId: 'ml01-root',
      transform: { position: pos, rotation: [0, 0, 0, 1], scale: [1, 1, 1] }
    });
  }

  // Sculpted Traffic & Rival Cars (6 weaving cars around the mountain pass)
  const trafficSpecs = [
    { id: 'traf-0', color: '#d9dfe8', s: 95, lane: -2.8, speed: 26, dir: 1 },
    { id: 'traf-1', color: '#b81e2a', s: 240, lane: 2.9, speed: 22, dir: -1 },
    { id: 'traf-2', color: '#2b323d', s: 460, lane: -2.7, speed: 30, dir: 1 },
    { id: 'traf-3', color: '#e2a822', s: 720, lane: 2.8, speed: 24, dir: -1 },
    { id: 'traf-4', color: '#456a52', s: 1050, lane: -2.8, speed: 25, dir: 1 },
    { id: 'traf-5', color: '#f0f4f8', s: 1420, lane: 2.9, speed: 27, dir: -1 }
  ];
  for (let i = 0; i < trafficSpecs.length; i++) {
    const t = trafficSpecs[i];
    const mId = 'traffic-m-' + i;
    scene.meshes.push({ id: mId, mesh: buildTrafficCarMesh('Traffic_' + i, t.color) });
    const sp = spline.sampleAtS(t.s);
    const yaw = t.dir > 0 ? sp.yaw : sp.yaw + Math.PI;
    scene.nodes.push({
      id: t.id, name: t.id, meshId: mId, visible: true, parentId: null,
      transform: {
        position: [sp.pos[0] + sp.right[0] * t.lane, sp.pos[1] + 0.08, sp.pos[2] + sp.right[2] * t.lane],
        rotation: nativeQuaternionFromEuler(0, yaw, 0),
        scale: [1, 1, 1]
      }
    });
    t.passedCooldown = 0;
  }

  // Create immutable-transaction Moonstone native scene graph + apply Pull Copy track furniture!
  const graph = createNativeSceneGraph(scene);
  const pullCopyCount = applyPullCopyTrackFurniture(graph, spline);

  // Bake local terrain IBL reflection probe for glossy clearcoat car reflections!
  let terrainProbe = null;
  try {
    terrainProbe = captureTerrainProbe({
      heightAt: terrain.heightAt,
      center: [0, 18, 0],
      sun: sunPosition(32, -28),
      airDensity: 0.0042
    });
  } catch (e) {
    console.warn('Terrain probe fallback:', e.message);
  }

  // Create Pure Moonstone 6-Stage Cinematic WebGL2 Renderer (ZERO Three.js!)
  const surfacePresets = {
    land: 'terrain',
    guardrail: 'alloy',
    'ml01-body': 'paint',
    'ml01-exhaust': 'alloy',
    'ml01-wheel': 'alloy'
  };
  for (let i = 0; i < trafficSpecs.length; i++) surfacePresets['traffic-m-' + i] = 'paint';

  const renderer = createCinematicRenderer(canvas, {
    foliage: foliageIds,
    shadowSize: compact ? 512 : 1024,
    antialias: false,
    preserveDrawingBuffer: location.search.includes('qa'),
    probe: terrainProbe || undefined,
    projectedTextures: {
      road: roadTexDry,
      'road-wet': roadTexWet,
      'gantry-board': gantryTex,
      chevron: chevronTex
    }
  });

  // Game & Physics State
  const car = {
    x: startSample.pos[0] - startSample.right[0] * 2.4,
    y: startSample.pos[1] + 0.08,
    z: startSample.pos[2] - startSample.right[2] * 2.4,
    yaw: startSample.yaw,
    pitch: startSample.pitch,
    roll: 0,
    speed: 0,          // m/s (top ~84 m/s = 302 km/h)
    steerAngle: 0,
    driftAngle: 0,
    wheelSpin: 0,
    nitro: 1.0,
    flameTimer: 0,
    gear: 1,
    lastS: startSample.s,
    splineIdx: 0,
    lap: 1,
    lapTime: 0,
    bestLap: null,
    score: 0
  };

  let wetMode = false;
  let camMode = 'chase'; // 'chase' | 'hood' | 'low'
  let quality = compact ? 1 : 2;
  let playing = location.search.includes('qa');
  let simTime = 0;
  let frames = 0;
  let lastRenderMetrics = {};

  if (playing) elSplash.classList.add('hidden');

  // Input Handling: Keyboard + Apex-Style On-Screen Steering Wheel + Tilt Gyro + Hardware Wheel/Gamepad
  const keys = { up: false, down: false, left: false, right: false, drift: false, nitro: false };
  const isTouchDevice = window.matchMedia('(pointer: coarse)').matches || ('ontouchstart' in window && window.innerWidth < 1024);
  let controlMode = localStorage.getItem('moonskai_racer_ctrl_mode') || (isTouchDevice ? 'wheel' : 'off');
  if (!['wheel', 'tilt', 'off'].includes(controlMode)) controlMode = isTouchDevice ? 'wheel' : 'off';

  let wheelSteer = 0;        // Analog [-1 (right), +1 (left)] from on-screen wheel
  let wheelDragging = false;
  let wheelPointerId = null;
  let wheelStartAngle = 0;
  let wheelStartSteer = 0;

  let tiltSteer = 0;         // Analog [-1, +1] from DeviceOrientation gyroscope
  let tiltZero = null;
  let tiltListenerBound = false;

  let prevThrottle = 0;
  let camYawSmooth = car.yaw;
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
    // In landscape, beta tilts left/right; in portrait, gamma tilts left/right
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
      // Positive steerIn turns left (+yaw)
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
  for (const b of ctrlPickerBtns) {
    b.onclick = () => setControlMode(b.dataset.ctrl, true);
  }
  btnCtrl.onclick = () => {
    const next = controlMode === 'wheel' ? 'tilt' : controlMode === 'tilt' ? 'off' : 'wheel';
    setControlMode(next);
  };

  // Interactive Apex-Style Steering Wheel Drag
  function pointerAngleOnWheel(e) {
    const r = elWheel.getBoundingClientRect();
    const cx = r.left + r.width * 0.5;
    const cy = r.top + r.height * 0.5;
    return Math.atan2(e.clientY - cy, e.clientX - cx);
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
    // Clockwise (+da) steers right (negative steerIn); counter-clockwise (-da) steers left (positive steerIn)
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

  // Bind right-side pedal touch buttons (prevent long-press copy/context menu)
  for (const btn of document.querySelectorAll('[data-key]')) {
    const k = btn.dataset.key;
    const set = v => e => { e.preventDefault(); keys[k] = v; btn.classList.toggle('active', v); audio.start(); };
    btn.addEventListener('contextmenu', e => e.preventDefault());
    btn.addEventListener('pointerdown', set(true));
    btn.addEventListener('pointerup', set(false));
    btn.addEventListener('pointerleave', set(false));
    btn.addEventListener('pointercancel', set(false));
  }

  // Native PC Steering Wheel / Gamepad Notification
  window.addEventListener('gamepadconnected', e => {
    showBanner(`WHEEL / GAMEPAD CONNECTED`, '#5effb0');
    if (controlMode === 'wheel' && !isTouchDevice) setControlMode('off', true);
  });

  function pollHardwareWheelAndGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of pads) {
      if (!gp || !gp.connected) continue;
      const rawSteer = gp.axes[0] ?? 0;
      const steer = Math.abs(rawSteer) < 0.04 ? 0 : -Math.max(-1, Math.min(1, rawSteer));
      // Standard Gamepad triggers (buttons[7]=RT gas, buttons[6]=LT brake) or wheel pedal axes
      const gas = Math.max(gp.buttons[7]?.value ?? 0, gp.buttons[0]?.pressed ? 1 : 0);
      const brk = Math.max(gp.buttons[6]?.value ?? 0, gp.buttons[1]?.pressed ? 1 : 0);
      const drift = Boolean(gp.buttons[2]?.pressed || gp.buttons[4]?.pressed);
      const nitro = Boolean(gp.buttons[5]?.pressed || gp.buttons[0]?.pressed && gas > 0.5 && gp.buttons[7]?.value > 0.5);
      const camBtn = Boolean(gp.buttons[3]?.pressed);
      if (camBtn && !lastGamepadCamBtn) cycleCamera();
      lastGamepadCamBtn = camBtn;
      return { steer, gas, brk, drift, nitro };
    }
    return null;
  }

  function resetCarOnTrack() {
    const sp = spline.sampleAtS(car.lastS);
    car.x = sp.pos[0] - sp.right[0] * 2.4;
    car.y = sp.pos[1] + 0.08;
    car.z = sp.pos[2] - sp.right[2] * 2.4;
    car.yaw = sp.yaw;
    car.speed = Math.min(car.speed, 18);
    car.driftAngle = 0;
  }

  function toggleWeather() {
    wetMode = !wetMode;
    graph.apply([
      { type: 'updateNode', id: 'alpine-road', patch: { visible: !wetMode } },
      { type: 'updateNode', id: 'alpine-road-wet', patch: { visible: wetMode } }
    ]);
    btnWeather.textContent = wetMode ? 'WET DUSK' : 'ALPINE SUN';
    showBanner(wetMode ? 'WET DUSK • RAIN-SLICKED TARMAC' : 'ALPINE SUN • NORIKURA PASS', wetMode ? '#ffb454' : '#64e8ff');
  }

  function cycleCamera() {
    camMode = camMode === 'chase' ? 'low' : camMode === 'low' ? 'hood' : 'chase';
    btnCam.textContent = 'CAM: ' + camMode.toUpperCase();
  }

  btnStart.onclick = () => {
    playing = true;
    elSplash.classList.add('hidden');
    audio.start();
    showBanner('MOONSKAI RACER • FULL THROTTLE', '#4ee8ff');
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
    // Smooth self-centering spring for the on-screen steering wheel when released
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

    // Rotate on-screen steering wheel visual to mirror live steering input (±125 deg)
    if (elWheel && controlMode !== 'off') {
      elWheel.style.transform = `rotate(${(-steerIn * 125).toFixed(1)}deg)`;
    }

    const throttle = Math.max(keys.up ? 1 : 0, gp ? gp.gas : 0);
    const brake = Math.max(keys.down ? 1 : 0, gp ? gp.brk : 0);
    const driftKey = keys.drift || (gp ? gp.drift : false);
    const nitroOn = (keys.nitro || (gp ? gp.nitro : false)) && car.nitro > 0.04 && throttle > 0;

    // High-RPM lift-off exhaust backfire pop (inspired by R34 & supercar canyon reels)
    if (prevThrottle > 0.5 && throttle < 0.1 && car.speed > 38) {
      car.flameTimer = Math.max(car.flameTimer, 0.22);
      audio.popExhaust();
    }
    prevThrottle = throttle;

    // Acceleration, aerodynamic drag, braking & nitro surge
    const topSpeed = nitroOn ? 89 : 71; // up to ~320 km/h with nitro!
    const accel = nitroOn ? 38 : 23;
    if (throttle) {
      const curve = Math.max(0.22, 1 - (car.speed / topSpeed) * 0.72);
      car.speed += accel * curve * dt;
    } else {
      car.speed *= Math.exp(-0.42 * dt);
    }
    if (brake) {
      car.speed -= 42 * dt;
    }
    car.speed = Math.max(-12, Math.min(topSpeed, car.speed));

    // Nitro consumption & drift recharge
    if (nitroOn) {
      car.nitro = Math.max(0, car.nitro - 0.24 * dt);
      car.flameTimer = 0.18;
    } else {
      car.nitro = Math.min(1, car.nitro + (0.045 + Math.abs(car.driftAngle) * 0.32) * dt);
    }
    car.flameTimer = Math.max(0, car.flameTimer - dt);

    // Steering + arcade-sim drift physics
    const speedFactor = Math.min(1, Math.abs(car.speed) / 14);
    const highSpeedDamp = 1 - Math.min(0.45, Math.abs(car.speed) / 160);
    const targetSteer = steerIn * 0.42;
    car.steerAngle += (targetSteer - car.steerAngle) * Math.min(1, dt * 11);

    const driftActive = (driftKey || (Math.abs(steerIn) > 0.5 && car.speed > 36 && wetMode)) && car.speed > 18;
    const turnRate = steerIn * (driftActive ? 2.15 : 1.55) * speedFactor * highSpeedDamp * (car.speed >= 0 ? 1 : -1);
    car.yaw += turnRate * dt;

    const targetDrift = driftActive ? steerIn * 0.28 : steerIn * 0.045 * speedFactor;
    car.driftAngle += (targetDrift - car.driftAngle) * Math.min(1, dt * (driftActive ? 6.5 : 8.5));
    if (driftActive && Math.abs(car.driftAngle) > 0.12) {
      car.score += Math.round(car.speed * Math.abs(car.driftAngle) * dt * 14);
    }

    // Move along heading (forward = -Z at yaw=0)
    const fx = -Math.sin(car.yaw);
    const fz = -Math.cos(car.yaw);
    car.x += fx * car.speed * dt;
    car.z += fz * car.speed * dt;
    car.wheelSpin -= (car.speed / 0.35) * dt;

    // Ground & guardrail boundary constraint along the alpine pass spline
    const near = spline.nearestPoint(car.x, car.z, car.splineIdx);
    car.splineIdx = near.idx;
    const maxLat = ROAD_HALF_WIDTH - 0.85;
    if (Math.abs(near.lateral) > maxLat) {
      const sign = Math.sign(near.lateral);
      const push = Math.abs(near.lateral) - maxLat;
      car.x -= near.right[0] * sign * push;
      car.z -= near.right[2] * sign * push;
      car.speed *= 0.94;
      car.driftAngle *= 0.6;
    }

    // Smooth elevation, pitch & body roll
    const targetY = near.y + 0.08;
    car.y += (targetY - car.y) * Math.min(1, dt * 18);
    const slopePitch = Math.asin(Math.max(-0.25, Math.min(0.25, near.tangent[1])));
    const accelPitch = (throttle ? 0.022 : 0) + (nitroOn ? 0.028 : 0) - (brake ? 0.042 : 0);
    car.pitch += (slopePitch + accelPitch - car.pitch) * Math.min(1, dt * 10);
    const targetRoll = -steerIn * Math.min(1, car.speed / 45) * 0.065;
    car.roll += (targetRoll - car.roll) * Math.min(1, dt * 10);

    // Gear & RPM calculation + upshift exhaust flame pop
    const kmh = Math.abs(car.speed) * 3.6;
    const newGear = Math.min(6, Math.max(1, Math.floor(kmh / 52) + 1));
    if (newGear > car.gear && throttle) {
      car.flameTimer = 0.24;
      audio.popExhaust();
    }
    car.gear = newGear;
    const rpmNorm = Math.min(1, ((kmh % 52) / 52) * 0.72 + 0.25 + (nitroOn ? 0.08 : 0));

    // Lap detection
    if (car.lastS > spline.totalLen * 0.85 && near.s < spline.totalLen * 0.15) {
      if (car.lapTime > 12) {
        if (car.bestLap === null || car.lapTime < car.bestLap) car.bestLap = car.lapTime;
        car.lap++;
        car.score += 1500;
        showBanner(`LAP ${car.lap} • BEST ${fmtTime(car.bestLap)}`, '#ffe156');
        car.lapTime = 0;
      }
    }
    car.lastS = near.s;
    car.lapTime += dt;

    // Update traffic cars & check Clean Pass / Near Miss / Collision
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
        patch: {
          visible: car.flameTimer > 0.01,
          transform: {
            position: [0, 0, 0],
            rotation: [0, 0, 0, 1],
            scale: [1, 1, 0.75 + Math.sin(simTime * 55) * 0.35 + (nitroOn ? 0.45 : 0)]
          }
        }
      },
      { type: 'updateNode', id: 'ml01-w-fl', patch: { transform: { position: [-0.94, 0.35, -1.42], rotation: nativeQuaternionFromEuler(car.wheelSpin, car.steerAngle, 0), scale: [1, 1, 1] } } },
      { type: 'updateNode', id: 'ml01-w-fr', patch: { transform: { position: [0.94, 0.35, -1.42], rotation: nativeQuaternionFromEuler(car.wheelSpin, car.steerAngle, 0), scale: [1, 1, 1] } } },
      { type: 'updateNode', id: 'ml01-w-rl', patch: { transform: { position: [-0.98, 0.35, 1.38], rotation: nativeQuaternionFromEuler(car.wheelSpin, 0, 0), scale: [1, 1, 1] } } },
      { type: 'updateNode', id: 'ml01-w-rr', patch: { transform: { position: [0.98, 0.35, 1.38], rotation: nativeQuaternionFromEuler(car.wheelSpin, 0, 0), scale: [1, 1, 1] } } }
    ];

    for (const t of trafficSpecs) {
      t.s = ((t.s + t.speed * t.dir * dt) % spline.totalLen + spline.totalLen) % spline.totalLen;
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
      if (d < 2.65) {
        // Elastic bumper deflection
        const nx = (car.x - tx) / (d || 1), nz = (car.z - tz) / (d || 1);
        car.x += nx * (2.7 - d);
        car.z += nz * (2.7 - d);
        car.speed *= 0.62;
        showBanner('IMPACT!', '#ff4d4d');
      } else if (d < 5.2 && car.speed > 34 && t.passedCooldown <= 0) {
        t.passedCooldown = 3.5;
        car.score += 350;
        car.nitro = Math.min(1, car.nitro + 0.16);
        showBanner('NEAR MISS  +350', '#5effb0');
      }
    }

    graph.apply(ops);

    // Update audio & HUD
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
    const speedRatio = Math.min(1, Math.abs(car.speed) / 80);

    let eye, target, fov;
    if (camMode === 'hood') {
      eye = [car.x + fx * 0.35, car.y + 1.18, car.z + fz * 0.35];
      target = [car.x + fx * 26, car.y + 0.92 + car.pitch * 8, car.z + fz * 26];
      fov = 66 + speedRatio * 14;
    } else if (camMode === 'low') {
      eye = [car.x - fx * 4.9, car.y + 1.48, car.z - fz * 4.9];
      target = [car.x + fx * 12, car.y + 0.92, car.z + fz * 12];
      fov = 62 + speedRatio * 15;
    } else {
      // Classic Forza / NFS rear chase camera framing the sculpted blue ML-01 & MOONSKAI LABS wing
      eye = [car.x - fx * (5.9 + speedRatio * 0.8), car.y + 2.25, car.z - fz * (5.9 + speedRatio * 0.8)];
      target = [car.x + fx * 11, car.y + 1.05, car.z + fz * 11];
      fov = 60 + speedRatio * 14;
    }

    const cam = nativeCamera({ eye, target, up: [0, 1, 0], type: 'perspective', fov, near: 0.2, far: 1200 });

    // Dynamic vehicle lights (headlight beam + crimson taillights + blue afterburner flash)
    const carLights = [
      [car.x + fx * 3.8, car.y + 0.85, car.z + fz * 3.8, 16],
      [car.x - fx * 2.6, car.y + 0.82, car.z - fz * 2.6, 8]
    ];
    const carLightColors = [
      [0.85, 0.95, 1.0, wetMode ? 24 : 12],
      [1.0, 0.14, 0.14, keys.down ? 24 : 11]
    ];
    if (car.flameTimer > 0.01) {
      carLights.push([car.x - fx * 3.0, car.y + 0.55, car.z - fz * 3.0, 10]);
      carLightColors.push([0.18, 0.82, 1.0, 28]);
    }

    const realm = wetMode ? 'dusk' : 'alpine';
    const sun = sunPosition(wetMode ? 8 : 34, wetMode ? -52 : -26);

    lastRenderMetrics = renderer.render(graph, cam, {
      width: window.innerWidth,
      height: window.innerHeight,
      quality,
      controlMode,
      finish: true,
      realm,
      resolutionScale: Math.min(1, (quality === 2 ? 1440 : quality === 1 ? 960 : 640) / Math.max(1, window.innerWidth)),
      temporal: quality === 2 && !location.search.includes('qa'),
      airDensity: wetMode ? 0.0074 : 0.0042,
      wind: 0.9,
      seconds: simTime,
      clouds: wetMode ? [30, 18, 0.74] : [38, 22, 0.54],
      surfacePresets,
      shadows: quality > 0,
      shadowRadius: 115,
      sun,
      lights: carLights,
      lightColors: carLightColors,
      speed: Math.abs(car.speed) * 0.45
    });

    elStats.textContent = `MOONSTONE NATIVE WebGL2 • ${lastRenderMetrics.triangles || 0} tris • ${world.treeCount} conifers • ${pullCopyCount} PullCopy • ZERO Three.js`;
    frames++;
  }

  // QA Automation Hook for Headless Chromium Visual Verification
  window.moonskaiRacerQA = window.moonskaiApexQA = {
    setWeather(wet) { if (wetMode !== !!wet) toggleWeather(); renderFrame(); },
    setCamera(mode) { camMode = mode; btnCam.textContent = 'CAM: ' + mode.toUpperCase(); renderFrame(); },
    setQuality(q) { quality = q; renderFrame(); },
    setControlMode(m) { setControlMode(m, true); renderFrame(); },
    driveDemo(speedMps = 58, nitro = true) {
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
      wetMode,
      camMode,
      quality,
      controlMode,
      speedKmh: Math.round(car.speed * 3.6),
      triangles: lastRenderMetrics.triangles,
      trees: world.treeCount,
      chevrons: world.chevronCount,
      pullCopyCount,
      multiplaneLayers: world.multiplane.length,
      webglError: canvas.getContext('webgl2')?.getError() ?? -1
    })
  };

  // Main Loop
  let last = performance.now();
  function tick(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    simTime += dt;
    if (playing) {
      stepPhysics(dt);
    } else {
      // Gentle showcase idle orbit before pressing Drive
      const sp = spline.sampleAtS(12);
      car.x = sp.pos[0] - sp.right[0] * 2.4;
      car.y = sp.pos[1] + 0.08;
      car.z = sp.pos[2] - sp.right[2] * 2.4;
      car.yaw = sp.yaw;
    }
    renderFrame();
    requestAnimationFrame(tick);
  }

  window.addEventListener('resize', renderFrame);
  stepPhysics(0.016);
  const qaParam = new URLSearchParams(location.search).get('qa');
  if (qaParam !== null) {
    if (qaParam === 'wet') {
      toggleWeather();
      camMode = 'low';
    } else if (qaParam === 'nitro') {
      window.moonskaiApexQA.driveDemo(64, true);
    }
    renderFrame();
    console.log('MOONSKAI_QA_OK', JSON.stringify(window.moonskaiApexQA.telemetry()));
  } else {
    renderFrame();
    requestAnimationFrame(tick);
  }
}

boot().catch(err => {
  console.error('Moonskai Racer boot error:', err);
  elStats.textContent = 'BOOT ERROR: ' + err.message;
});
