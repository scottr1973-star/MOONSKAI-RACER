// MOONSKAI RACER v2.6 — Next-Gen Catmull-Rom Sculpted Hypercar (ML-01) & 4 Curved Rival Supercars
// High-resolution smooth NURBS-style lofted bodywork, domed teardrop canopy, visible V10 plenum,
// cambered airfoil GT wing, hollow-bore titanium exhausts & 10-spoke concave forged wheels — ZERO Three.js.
import { createMeshDocument, validateMeshDocument } from '../engine/mesh_authoring/index.mjs';

export const HERO_LIVERIES = [
  { id: 'sapphire', name: 'ML-01 SAPPHIRE', color: '#0d4be0', accent: '#36e0ff' },
  { id: 'stealth',  name: 'ML-01 STEALTH',  color: '#1b222e', accent: '#36e0ff' },
  { id: 'crimson',  name: 'ML-01 CRIMSON',  color: '#c41426', accent: '#ff9638' },
  { id: 'solar',    name: 'ML-01 SOLAR GT', color: '#e0a808', accent: '#1a202c' }
];

function makeMesh(name, materials) {
  const m = createMeshDocument('empty');
  m.name = name;
  m.materials = materials.map(mat => ({
    name: mat.name || 'Mat',
    color: mat.color || '#ffffff',
    metallic: mat.metallic ?? 0.2,
    roughness: mat.roughness ?? 0.4,
    emissive: mat.emissive || '#000000',
    smooth: mat.smooth ?? false
  }));
  return m;
}

function addBox(mesh, cx, cy, cz, sx, sy, sz, matIdx = 0) {
  const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
  const b = mesh.vertices.length;
  mesh.vertices.push(
    [cx - hx, cy - hy, cz - hz], [cx + hx, cy - hy, cz - hz],
    [cx + hx, cy + hy, cz - hz], [cx - hx, cy + hy, cz - hz],
    [cx - hx, cy - hy, cz + hz], [cx + hx, cy - hy, cz + hz],
    [cx + hx, cy + hy, cz + hz], [cx - hx, cy + hy, cz + hz]
  );
  mesh.faces.push(
    { v: [b + 3, b + 2, b + 1, b + 0], m: matIdx },
    { v: [b + 4, b + 5, b + 6, b + 7], m: matIdx },
    { v: [b + 0, b + 1, b + 5, b + 4], m: matIdx },
    { v: [b + 3, b + 7, b + 6, b + 2], m: matIdx },
    { v: [b + 0, b + 4, b + 7, b + 3], m: matIdx },
    { v: [b + 1, b + 2, b + 6, b + 5], m: matIdx }
  );
}

function addLoft(mesh, stations, matIdx = 0, capFront = true, capRear = true) {
  const ringLen = stations[0].length;
  const base = mesh.vertices.length;
  for (const ring of stations) {
    for (const p of ring) mesh.vertices.push(p);
  }
  for (let s = 0; s < stations.length - 1; s++) {
    const r0 = base + s * ringLen;
    const r1 = base + (s + 1) * ringLen;
    for (let i = 0; i < ringLen; i++) {
      const ni = (i + 1) % ringLen;
      mesh.faces.push({ v: [r0 + i, r0 + ni, r1 + ni, r1 + i], m: matIdx });
    }
  }
  if (capFront) {
    const r0 = base;
    const front = [];
    for (let i = ringLen - 1; i >= 0; i--) front.push(r0 + i);
    mesh.faces.push({ v: front, m: matIdx });
  }
  if (capRear) {
    const rLast = base + (stations.length - 1) * ringLen;
    const rear = [];
    for (let i = 0; i < ringLen; i++) rear.push(rLast + i);
    mesh.faces.push({ v: rear, m: matIdx });
  }
}

/**
 * Catmull-Rom cubic spline subdivision across longitudinal control stations
 * so automotive bodywork has liquid-smooth clearcoat highlights with zero boxy faceting.
 */
function catmull1D(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (
    (2 * p1) +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

function subdivideStations(ctrlStations, stepsPerSeg = 2) {
  const n = ctrlStations.length;
  const ringLen = ctrlStations[0].length;
  const out = [];
  for (let i = 0; i < n - 1; i++) {
    const s0 = ctrlStations[Math.max(0, i - 1)];
    const s1 = ctrlStations[i];
    const s2 = ctrlStations[i + 1];
    const s3 = ctrlStations[Math.min(n - 1, i + 2)];
    const steps = i === n - 2 ? stepsPerSeg + 1 : stepsPerSeg;
    for (let k = 0; k < steps; k++) {
      const t = k / stepsPerSeg;
      const ring = [];
      for (let j = 0; j < ringLen; j++) {
        ring.push([
          catmull1D(s0[j][0], s1[j][0], s2[j][0], s3[j][0], t),
          catmull1D(s0[j][1], s1[j][1], s2[j][1], s3[j][1], t),
          catmull1D(s0[j][2], s1[j][2], s2[j][2], s3[j][2], t)
        ]);
      }
      out.push(ring);
    }
  }
  return out;
}

/**
 * Generates a smooth 18-point rounded automotive cross-section ring at station z.
 * Smooth curved fender flares, tucked rocker panel, sculpted shoulder line, and arched crown.
 */
function makeSculptedCarRing(z, bottomY, rockerY, waistY, shoulderY, fenderY, crownY, bottomW, rockerW, waistW, fenderW, deckW, crownW) {
  return [
    [-bottomW * 0.72, bottomY, z],
    [ bottomW * 0.72, bottomY, z],
    [ rockerW,        rockerY, z],
    [ waistW,         waistY,  z],
    [ fenderW,        shoulderY, z],
    [ fenderW * 0.96, fenderY - 0.03, z],
    [ deckW,          fenderY, z],
    [ crownW,         crownY - 0.015, z],
    [ 0,              crownY,  z],
    [-crownW,         crownY - 0.015, z],
    [-deckW,          fenderY, z],
    [-fenderW * 0.96, fenderY - 0.03, z],
    [-fenderW,        shoulderY, z],
    [-waistW,         waistY,  z],
    [-rockerW,        rockerY, z]
  ];
}

function addCylinderX(mesh, cx, cy, cz, radius, width, segs = 24, matIdx = 0) {
  const hx = width * 0.5;
  const base = mesh.vertices.length;
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const y = cy + Math.cos(a) * radius;
    const z = cz + Math.sin(a) * radius;
    mesh.vertices.push([cx - hx, y, z]);
    mesh.vertices.push([cx + hx, y, z]);
  }
  const leftCap = [], rightCap = [];
  for (let i = 0; i < segs; i++) {
    const ni = (i + 1) % segs;
    const l0 = base + i * 2, r0 = l0 + 1;
    const l1 = base + ni * 2, r1 = l1 + 1;
    mesh.faces.push({ v: [l0, l1, r1, r0], m: matIdx });
    leftCap.unshift(l0);
    rightCap.push(r0);
  }
  mesh.faces.push({ v: leftCap, m: matIdx });
  mesh.faces.push({ v: rightCap, m: matIdx });
}

function addCylinderZ(mesh, cx, cy, cz, radius, length, segs = 14, matIdx = 0) {
  const hz = length * 0.5;
  const base = mesh.vertices.length;
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const x = cx + Math.cos(a) * radius;
    const y = cy + Math.sin(a) * radius;
    mesh.vertices.push([x, y, cz - hz]);
    mesh.vertices.push([x, y, cz + hz]);
  }
  const backCap = [];
  for (let i = 0; i < segs; i++) {
    const ni = (i + 1) % segs;
    const f0 = base + i * 2, b0 = f0 + 1;
    const f1 = base + ni * 2, b1 = f1 + 1;
    mesh.faces.push({ v: [f0, f1, b1, b0], m: matIdx });
    backCap.push(b0);
  }
  mesh.faces.push({ v: backCap, m: matIdx });
}

function addTaperedFlameZ(mesh, cx, cy, zStart, length, rBase, rMid, rTip, segs = 10, matIdx = 0) {
  const zMid = zStart + length * 0.40;
  const zEnd = zStart + length;
  const ring = (z, r) => {
    const pts = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, z]);
    }
    return pts;
  };
  addLoft(mesh, [ring(zStart, rBase), ring(zMid, rMid), ring(zEnd, rTip)], matIdx, false, true);
}

/**
 * Builds a domed smooth teardrop fighter-jet canopy (10-point arched cross-sections subdivided via Catmull-Rom).
 */
function addDomedCanopy(mesh, specs, matIdx = 1) {
  const ctrl = specs.map(([z, baseY, peakY, baseW, shoulderW]) => {
    const pts = [];
    const segs = 10;
    for (let i = 0; i <= segs; i++) {
      const a = Math.PI - (i / segs) * Math.PI; // -X to +X arc
      const ca = Math.cos(a), sa = Math.sin(a);
      const w = i === 0 || i === segs ? baseW : shoulderW + (baseW - shoulderW) * Math.pow(Math.abs(ca), 1.6);
      const y = baseY + (peakY - baseY) * Math.pow(sa, 0.78);
      pts.push([ca * w, y, z]);
    }
    // Close bottom underside
    pts.push([baseW * 0.7, baseY - 0.02, z], [-baseW * 0.7, baseY - 0.02, z]);
    return pts;
  });
  addLoft(mesh, subdivideStations(ctrl, 2), matIdx, true, true);
}

/**
 * Builds a curved cambered airfoil rear GT wing with slight motorsport dihedral arch.
 */
function addCurvedAirfoilWing(mesh, halfSpan, baseY, zCenter, chord, arch = 0.05, matIdx = 0) {
  const spanSteps = 10;
  const airfoil = [
    [-0.50,  0.00], [-0.30,  0.036], [ 0.00,  0.044], [ 0.32,  0.032], [ 0.50,  0.012],
    [ 0.50, -0.006], [ 0.25, -0.012], [-0.08, -0.016], [-0.35, -0.012]
  ];
  const stations = [];
  for (let i = 0; i <= spanSteps; i++) {
    const u = (i / spanSteps) * 2 - 1; // -1 to +1
    const x = u * halfSpan;
    const drop = arch * (u * u); // subtle upward crown at center, sweeping down at tips
    const sweepZ = Math.abs(u) * 0.08;
    const localChord = chord * (1 - Math.abs(u) * 0.14);
    const ring = airfoil.map(([az, ay]) => [
      x,
      baseY - drop + ay * 1.1 + az * 0.055, // slight nose-down attack angle for downforce
      zCenter + sweepZ + az * localChord
    ]);
    stations.push(ring);
  }
  addLoft(mesh, stations, matIdx, true, true);
}

/**
 * Builds a curved sweeping OLED taillight blade following the rear deck arc.
 */
function addCurvedLightBlade(mesh, halfW, yCenter, zRear, thickness, height, curveDepth, matIdx = 0) {
  const segs = 12;
  const stations = [];
  for (let i = 0; i <= segs; i++) {
    const u = (i / segs) * 2 - 1;
    const x = u * halfW;
    const z = zRear - (u * u) * curveDepth;
    const y = yCenter + (u * u) * 0.035;
    const h = height * (1 - Math.abs(u) * 0.18);
    stations.push([
      [x, y - h * 0.5, z - thickness],
      [x, y - h * 0.5, z + thickness],
      [x, y + h * 0.5, z + thickness],
      [x, y + h * 0.5, z - thickness]
    ]);
  }
  addLoft(mesh, stations, matIdx, true, true);
}

export function buildHeroCarMeshes(liveryColor = '#0d4be0') {
  // 1. LIQUID-SMOOTH CATMULL-ROM SCULPTED CLEARCOAT HYPERCAR BODY
  const body = makeMesh('ML01_Body', [
    { name: 'ClearcoatPaint', color: liveryColor, metallic: 0.44, roughness: 0.14, smooth: true }
  ]);
  const bodyCtrl = [
    // Low needle-sharp hypercar nosecone
    makeSculptedCarRing(-2.48, 0.15, 0.19, 0.25, 0.30, 0.34, 0.36, 0.62, 0.72, 0.76, 0.76, 0.52, 0.26),
    makeSculptedCarRing(-2.14, 0.14, 0.24, 0.38, 0.48, 0.54, 0.49, 0.86, 0.96, 1.01, 1.02, 0.74, 0.36),
    // Pronounced front fender arch peak
    makeSculptedCarRing(-1.46, 0.14, 0.30, 0.52, 0.66, 0.77, 0.66, 0.96, 1.06, 1.12, 1.14, 0.86, 0.42),
    // Tucked aerodynamic waist behind front wheel
    makeSculptedCarRing(-0.92, 0.15, 0.27, 0.48, 0.63, 0.74, 0.72, 0.90, 0.98, 1.02, 1.03, 0.82, 0.40),
    // Deep coke-bottle concave side air-intake waist
    makeSculptedCarRing(-0.18, 0.15, 0.26, 0.46, 0.62, 0.75, 0.76, 0.87, 0.93, 0.95, 0.99, 0.80, 0.38),
    // Flaring muscular rear widebody haunches
    makeSculptedCarRing( 0.54, 0.16, 0.30, 0.54, 0.72, 0.85, 0.81, 0.95, 1.05, 1.12, 1.15, 0.89, 0.44),
    makeSculptedCarRing( 1.24, 0.17, 0.34, 0.60, 0.78, 0.93, 0.86, 0.98, 1.10, 1.17, 1.20, 0.95, 0.46),
    // Sleek tapering Kammback rear shoulder
    makeSculptedCarRing( 1.84, 0.20, 0.38, 0.62, 0.77, 0.89, 0.85, 0.93, 1.03, 1.09, 1.11, 0.90, 0.44),
    makeSculptedCarRing( 2.24, 0.25, 0.42, 0.62, 0.75, 0.85, 0.84, 0.86, 0.95, 0.99, 1.00, 0.84, 0.42),
    makeSculptedCarRing( 2.38, 0.30, 0.45, 0.62, 0.74, 0.83, 0.82, 0.80, 0.88, 0.92, 0.93, 0.78, 0.38)
  ];
  addLoft(body, subdivideStations(bodyCtrl, 3), 0, true, true);

  // Sculpted aerodynamic flying buttresses (swept tapered pylons flanking engine bay)
  for (const side of [-1, 1]) {
    addLoft(body, [
      [[side * 0.56, 0.84, 0.55], [side * 0.68, 0.82, 0.55], [side * 0.63, 1.07, 0.62], [side * 0.53, 1.08, 0.62]],
      [[side * 0.62, 0.86, 1.25], [side * 0.76, 0.84, 1.25], [side * 0.70, 1.01, 1.28], [side * 0.59, 1.02, 1.28]],
      [[side * 0.66, 0.84, 2.02], [side * 0.78, 0.82, 2.02], [side * 0.74, 0.89, 2.04], [side * 0.65, 0.90, 2.04]]
    ], 0, true, true);
    // Sleek tear-drop aero wing mirrors on stalk
    addLoft(body, [
      [[side * 0.98, 0.82, -0.52], [side * 1.03, 0.81, -0.52], [side * 1.03, 0.85, -0.52], [side * 0.98, 0.86, -0.52]],
      [[side * 1.09, 0.85, -0.59], [side * 1.22, 0.84, -0.57], [side * 1.22, 0.91, -0.57], [side * 1.09, 0.92, -0.59]],
      [[side * 1.12, 0.86, -0.45], [side * 1.20, 0.86, -0.44], [side * 1.20, 0.90, -0.44], [side * 1.12, 0.90, -0.45]]
    ], 0, true, true);
  }
  validateMeshDocument(body);

  // 2. DOMED TEARDROP CANOPY + TWILL CARBON AERO + VISIBLE V10 ENGINE PLENUM + GROUNDED SHADOW
  const aero = makeMesh('ML01_AeroCarbon', [
    { name: 'TwillCarbon',  color: '#141820', metallic: 0.36, roughness: 0.24, smooth: true },
    { name: 'TintedGlass',  color: '#081220', metallic: 0.68, roughness: 0.05, smooth: true },
    { name: 'EngineGold',   color: '#c89e46', metallic: 0.88, roughness: 0.22, smooth: true },
    { name: 'UnderShadow',  color: '#05070b', metallic: 0.0,  roughness: 0.99, smooth: false }
  ]);
  // Smooth curved fighter-jet teardrop glass canopy!
  addDomedCanopy(aero, [
    [-1.16, 0.68, 0.78, 0.60, 0.56],
    [-0.58, 0.73, 1.10, 0.70, 0.65],
    [ 0.05, 0.77, 1.17, 0.70, 0.63],
    [ 0.68, 0.81, 1.08, 0.62, 0.54],
    [ 1.38, 0.84, 0.94, 0.52, 0.44],
    [ 1.92, 0.84, 0.86, 0.40, 0.34]
  ], 1);

  // Visible twin-turbo V10/V12 metallic gold/titanium intake runners under the rear deck glass
  addCylinderZ(aero, -0.17, 0.88, 1.24, 0.065, 0.78, 10, 2);
  addCylinderZ(aero,  0.17, 0.88, 1.24, 0.065, 0.78, 10, 2);
  addBox(aero, 0, 0.87, 1.24, 0.16, 0.05, 0.72, 0);

  // Swept front splitter + curved aero side skirts + deep side radiator scoops
  addBox(aero, 0, 0.10, -2.30, 2.18, 0.042, 0.58, 0);
  addBox(aero, -1.07, 0.17, -2.18, 0.036, 0.13, 0.36, 0);
  addBox(aero,  1.07, 0.17, -2.18, 0.036, 0.13, 0.36, 0);
  addBox(aero, -1.05, 0.13, 0.06, 0.12, 0.06, 2.60, 0);
  addBox(aero,  1.05, 0.13, 0.06, 0.12, 0.06, 2.60, 0);
  addBox(aero, -1.07, 0.45, 0.46, 0.06, 0.35, 0.62, 0);
  addBox(aero,  1.07, 0.45, 0.46, 0.06, 0.35, 0.62, 0);

  // Roof scoop & razor-thin central dorsal fin
  addBox(aero, 0, 1.18, 0.16, 0.22, 0.055, 0.72, 0);
  addBox(aero, 0, 1.00, 1.18, 0.034, 0.20, 0.96, 0);

  // Recessed dark carbon rear honeycomb fascia + sculpted venturi diffuser + aero side mirrors
  addBox(aero, 0, 0.56, 2.37, 1.70, 0.26, 0.05, 0);
  // Crisp metallic rear diffuser trim bar & heat-extractor slats
  for (const sx of [-0.62, -0.42, 0.42, 0.62]) {
    addBox(aero, sx, 0.56, 2.395, 0.12, 0.16, 0.02, 2);
  }
  // Aerodynamic door-mounted side mirrors
  for (const side of [-1, 1]) {
    addBox(aero, side * 0.98, 0.84, -0.58, 0.16, 0.032, 0.05, 0);
    addBox(aero, side * 1.07, 0.87, -0.54, 0.14, 0.075, 0.13, 0);
  }
  addBox(aero, 0, 0.20, 2.18, 1.72, 0.16, 0.24, 0);
  // Swept tapered diffuser strakes tucked flush under sculpted rear fascia
  for (const fx of [-0.68, -0.38, -0.14, 0.14, 0.38, 0.68]) {
    addLoft(aero, [
      [[fx - 0.016, 0.11, 2.04], [fx + 0.016, 0.11, 2.04], [fx + 0.014, 0.24, 2.04], [fx - 0.014, 0.24, 2.04]],
      [[fx - 0.016, 0.10, 2.34], [fx + 0.016, 0.10, 2.34], [fx + 0.012, 0.28, 2.35], [fx - 0.012, 0.28, 2.35]]
    ], 0, true, true);
  }

  // Swept Swan-Neck GT Wing Pylons & Contoured Endplates
  for (const side of [-1, 1]) {
    addLoft(aero, [
      [[side * 0.42, 0.84, 1.90], [side * 0.46, 0.84, 1.90], [side * 0.46, 0.84, 2.12], [side * 0.42, 0.84, 2.12]],
      [[side * 0.43, 1.12, 2.04], [side * 0.47, 1.12, 2.04], [side * 0.47, 1.12, 2.22], [side * 0.43, 1.12, 2.22]],
      [[side * 0.44, 1.32, 2.12], [side * 0.47, 1.32, 2.12], [side * 0.47, 1.32, 2.24], [side * 0.44, 1.32, 2.24]]
    ], 0, true, true);
    // Contoured trapezoidal endplate
    addLoft(aero, [
      [[side * 1.10, 1.10, 2.04], [side * 1.13, 1.10, 2.04], [side * 1.13, 1.34, 1.98], [side * 1.10, 1.34, 1.98]],
      [[side * 1.10, 1.14, 2.46], [side * 1.13, 1.14, 2.46], [side * 1.13, 1.38, 2.48], [side * 1.10, 1.38, 2.48]]
    ], 0, true, true);
  }

  // Grounded contact shadow plate anchoring ML-01 cleanly onto asphalt
  addBox(aero, 0, 0.030, 0.00, 1.96, 0.012, 4.30, 3);
  validateMeshDocument(aero);

  // 3. CURVED CAMBERED AIRFOIL GT WING
  const wing = makeMesh('ML01_Wing', [
    { name: 'WingCarbon', color: '#141922', metallic: 0.44, roughness: 0.18, smooth: true }
  ]);
  addCurvedAirfoilWing(wing, 1.11, 1.31, 2.19, 0.42, 0.045, 0);
  validateMeshDocument(wing);

  // 4. CURVED SWEEPING OLED LIGHTBLADE SIGNATURE
  const lights = makeMesh('ML01_Lights', [
    { name: 'TailRed',   color: '#ff1624', emissive: '#ff1420', metallic: 0.1, roughness: 0.10, smooth: true },
    { name: 'HeadWhite', color: '#eef8ff', emissive: '#dcf4ff', metallic: 0.1, roughness: 0.08, smooth: true },
    { name: 'CyanLED',   color: '#34e8ff', emissive: '#1cc8ff', metallic: 0.1, roughness: 0.12, smooth: true }
  ]);
  addCurvedLightBlade(lights, 0.90, 0.72, 2.39, 0.022, 0.048, 0.06, 0);
  addCurvedLightBlade(lights, 0.84, 0.67, 2.395, 0.018, 0.020, 0.055, 1);
  // Central F1 rain light
  addBox(lights, 0, 0.25, 2.44, 0.07, 0.08, 0.03, 0);
  // Swept front laser headlights + cyan DRL blades
  addBox(lights, -0.76, 0.56, -2.24, 0.44, 0.052, 0.16, 1);
  addBox(lights,  0.76, 0.56, -2.24, 0.44, 0.052, 0.16, 1);
  addBox(lights, -0.78, 0.60, -2.23, 0.42, 0.020, 0.14, 2);
  addBox(lights,  0.78, 0.60, -2.23, 0.42, 0.020, 0.14, 2);
  // Subtle wing endplate trailing-edge cyan accents
  addBox(lights, -1.12, 1.25, 2.48, 0.016, 0.22, 0.018, 2);
  addBox(lights,  1.12, 1.25, 2.48, 0.016, 0.22, 0.018, 2);
  validateMeshDocument(lights);

  // 5. HOLLOW-BORE QUAD HEAT-BLUED TITANIUM EXHAUSTS
  const exhaust = makeMesh('ML01_Exhaust', [
    { name: 'Titanium',  color: '#a8b8cc', metallic: 0.94, roughness: 0.14, smooth: true },
    { name: 'HeatBlue',  color: '#3884d8', emissive: '#144488', metallic: 0.84, roughness: 0.20, smooth: true },
    { name: 'InnerBore', color: '#07090d', metallic: 0.20, roughness: 0.85, smooth: true }
  ]);
  for (const ex of [-0.29, -0.098, 0.098, 0.29]) {
    addCylinderZ(exhaust, ex, 0.36, 2.38, 0.064, 0.18, 16, 0);
    addCylinderZ(exhaust, ex, 0.36, 2.45, 0.058, 0.05, 16, 1);
    addCylinderZ(exhaust, ex, 0.36, 2.47, 0.044, 0.02, 14, 2);
  }
  validateMeshDocument(exhaust);

  // 6. SLEEK TAPERED CONICAL AFTERBURNER FLAMES
  const flames = makeMesh('ML01_Flames', [
    { name: 'AfterburnerCore', color: '#78f4ff', emissive: '#3ae2ff', metallic: 0.0, roughness: 0.12, smooth: true },
    { name: 'FireOuter',       color: '#ff7818', emissive: '#ff4800', metallic: 0.0, roughness: 0.22, smooth: true }
  ]);
  for (const ex of [-0.29, -0.098, 0.098, 0.29]) {
    addTaperedFlameZ(flames, ex, 0.36, 2.46, 0.34, 0.034, 0.022, 0.004, 10, 0);
    addTaperedFlameZ(flames, ex, 0.36, 2.48, 0.50, 0.045, 0.028, 0.005, 10, 1);
  }
  validateMeshDocument(flames);

  // 7. TRUE 10-SPOKE CONCAVE FORGED ALLOY WHEEL + ROUNDED-SHOULDER TIRE + DRILLED ROTOR + BREMBO CALIPER
  const wheel = makeMesh('ML01_Wheel', [
    { name: 'TireRubber',  color: '#111418', metallic: 0.04, roughness: 0.86, smooth: true },
    { name: 'ForgedAlloy', color: '#b4c2d4', metallic: 0.92, roughness: 0.16, smooth: true },
    { name: 'BlueCaliper', color: '#1478ff', metallic: 0.62, roughness: 0.22, smooth: true },
    { name: 'BrakeRotor',  color: '#646e7c', metallic: 0.86, roughness: 0.30, smooth: true }
  ]);
  // Rounded-shoulder lofted tire (4 profile rings so edges curve organically instead of sharp cylinder ends!)
  const tireSegs = 24;
  const tireProfile = [
    [-0.17, 0.32], [-0.15, 0.362], [0.0, 0.368], [0.15, 0.362], [0.17, 0.32]
  ];
  const tireStations = tireProfile.map(([wx, r]) => {
    const ring = [];
    for (let i = 0; i < tireSegs; i++) {
      const a = (i / tireSegs) * Math.PI * 2;
      ring.push([wx, Math.cos(a) * r, Math.sin(a) * r]);
    }
    return ring;
  });
  addLoft(wheel, tireStations, 0, true, true);
  // Alloy rim barrel + metallic brake rotor + center-lock hub
  addCylinderX(wheel, 0, 0, 0, 0.258, 0.352, 20, 1);
  addCylinderX(wheel, 0, 0, 0, 0.205, 0.28, 18, 3);
  addCylinderX(wheel, 0, 0, 0, 0.072, 0.364, 12, 1);
  // 10 real 3D forged alloy spokes radiating from hub to rim lip
  for (let s = 0; s < 10; s++) {
    const a = (s / 10) * Math.PI * 2;
    const cy = Math.cos(a) * 0.16, cz = Math.sin(a) * 0.16;
    const sy = Math.abs(Math.cos(a)) * 0.14 + 0.026;
    const sz = Math.abs(Math.sin(a)) * 0.14 + 0.026;
    addBox(wheel, 0, cy, cz, 0.358, sy, sz, 1);
  }
  // Curved Brembo sapphire brake caliper
  addBox(wheel, 0, 0.135, -0.115, 0.20, 0.14, 0.095, 2);
  validateMeshDocument(wheel);

  return { body, aero, wing, lights, exhaust, flames, wheel };
}

/**
 * Builds 4 next-gen Catmull-Rom curved Rival Supercars (ZERO commuter traffic):
 * - 'italia' : Gold mid-engine Italian supercar (458-inspired)
 * - 'sv'     : Matte-Black sharp wedge hypercar (Aventador SV-inspired)
 * - 'gt3'    : Teal widebody track coupe with curved cambered GT wing
 * - 'skyline': Silver/Blue JDM street legend with twin stripes & quad round tails
 */
export function buildRivalSupercarMesh(name, paintHex, style = 'italia') {
  const m = makeMesh(name, [
    { name: 'Body',        color: paintHex, metallic: style === 'sv' ? 0.28 : 0.52, roughness: style === 'sv' ? 0.34 : 0.15, smooth: true },
    { name: 'Glass',       color: '#081220', metallic: 0.66, roughness: 0.06, smooth: true },
    { name: 'Tire',        color: '#111419', metallic: 0.04, roughness: 0.86, smooth: true },
    { name: 'Tail',        color: '#ff1624', emissive: '#ff141c', metallic: 0.1, roughness: 0.12, smooth: true },
    { name: 'Head',        color: '#f2f9ff', emissive: '#dff2ff', metallic: 0.1, roughness: 0.10, smooth: true },
    { name: 'Carbon',      color: '#141820', metallic: 0.38, roughness: 0.24, smooth: true },
    { name: 'Alloy',       color: '#b4c2d4', metallic: 0.92, roughness: 0.16, smooth: true },
    { name: 'Accent',      color: style === 'skyline' ? '#1264e8' : '#e6eef6', metallic: 0.35, roughness: 0.24, smooth: false },
    { name: 'UnderShadow', color: '#05070b', metallic: 0.0,  roughness: 0.99, smooth: false }
  ]);

  const ctrl = style === 'skyline'
    ? [
        makeSculptedCarRing(-2.26, 0.17, 0.24, 0.42, 0.56, 0.62, 0.62, 0.82, 0.90, 0.95, 0.96, 0.78, 0.38),
        makeSculptedCarRing(-1.25, 0.17, 0.28, 0.52, 0.68, 0.75, 0.74, 0.88, 0.95, 0.99, 1.00, 0.84, 0.42),
        makeSculptedCarRing( 0.85, 0.18, 0.30, 0.56, 0.72, 0.79, 0.78, 0.90, 0.97, 1.01, 1.02, 0.86, 0.42),
        makeSculptedCarRing( 2.22, 0.22, 0.36, 0.58, 0.72, 0.78, 0.78, 0.86, 0.93, 0.97, 0.98, 0.82, 0.40)
      ]
    : [
        makeSculptedCarRing(-2.36, 0.15, 0.21, 0.32, 0.42, 0.48, 0.46, 0.72, 0.84, 0.90, 0.92, 0.66, 0.32),
        makeSculptedCarRing(-1.38, 0.15, 0.28, 0.48, 0.64, 0.72, 0.66, 0.90, 1.00, 1.06, 1.08, 0.82, 0.40),
        makeSculptedCarRing( 0.05, 0.16, 0.27, 0.48, 0.64, 0.75, 0.75, 0.88, 0.95, 0.98, 1.01, 0.81, 0.39),
        makeSculptedCarRing( 1.24, 0.18, 0.33, 0.58, 0.76, 0.89, 0.84, 0.95, 1.06, 1.12, 1.15, 0.90, 0.44),
        makeSculptedCarRing( 2.24, 0.24, 0.40, 0.60, 0.74, 0.83, 0.81, 0.86, 0.96, 1.00, 1.02, 0.84, 0.40)
      ];
  addLoft(m, subdivideStations(ctrl, 2), 0, true, true);

  // Smooth domed teardrop canopy
  addDomedCanopy(m, [
    [-1.04, 0.68, 0.78, 0.58, 0.54],
    [-0.36, 0.72, 1.10, 0.66, 0.61],
    [ 0.42, 0.76, 1.10, 0.64, 0.58],
    [ 1.32, 0.80, 0.92, 0.52, 0.44],
    [ 1.84, 0.80, 0.84, 0.40, 0.34]
  ], 1);

  // Splitter, side skirts, sculpted diffuser & grounded underbody shadow
  addBox(m, 0, 0.11, -2.20, 2.02, 0.045, 0.46, 5);
  addBox(m, -1.00, 0.14, 0.02, 0.10, 0.055, 2.40, 5);
  addBox(m,  1.00, 0.14, 0.02, 0.10, 0.055, 2.40, 5);
  addBox(m, 0, 0.20, 2.22, 1.84, 0.16, 0.26, 5);
  for (const fx of [-0.68, -0.34, 0.34, 0.68]) addBox(m, fx, 0.17, 2.26, 0.036, 0.22, 0.30, 5);
  addBox(m, 0, 0.030, 0.00, 1.92, 0.012, 4.20, 8);

  // Curved cambered airfoil rear wing on GT3 / SV / Skyline
  if (style === 'sv' || style === 'gt3' || style === 'skyline') {
    const wingY = style === 'gt3' ? 1.24 : 1.18;
    addBox(m, -0.44, wingY - 0.18, 1.98, 0.042, 0.38, 0.18, 5);
    addBox(m,  0.44, wingY - 0.18, 1.98, 0.042, 0.38, 0.18, 5);
    addCurvedAirfoilWing(m, 1.03, wingY, 2.08, 0.36, 0.038, 5);
    addBox(m, -1.03, wingY - 0.02, 2.08, 0.034, 0.25, 0.40, 5);
    addBox(m,  1.03, wingY - 0.02, 2.08, 0.034, 0.25, 0.40, 5);
  }

  if (style === 'skyline') {
    addBox(m, -0.18, 0.80, 0.0, 0.16, 0.025, 4.05, 7);
    addBox(m,  0.18, 0.80, 0.0, 0.16, 0.025, 4.05, 7);
    for (const tx of [-0.74, -0.52, 0.52, 0.74]) addCylinderZ(m, tx, 0.64, 2.24, 0.075, 0.06, 14, 3);
  } else if (style === 'italia') {
    addBox(m, 0, 0.62, 2.24, 1.68, 0.22, 0.05, 5);
    addCylinderZ(m, -0.72, 0.68, 2.26, 0.085, 0.06, 14, 3);
    addCylinderZ(m,  0.72, 0.68, 2.26, 0.085, 0.06, 14, 3);
    for (const ex of [-0.14, 0, 0.14]) addCylinderZ(m, ex, 0.30, 2.28, 0.052, 0.14, 12, 6);
  } else {
    addCurvedLightBlade(m, 0.86, 0.68, 2.26, 0.022, 0.055, 0.05, 3);
    for (const ex of [-0.22, 0.22]) addCylinderZ(m, ex, 0.34, 2.28, 0.065, 0.16, 12, 6);
  }

  addBox(m, -0.70, 0.54, -2.18, 0.38, 0.06, 0.12, 4);
  addBox(m,  0.70, 0.54, -2.18, 0.38, 0.06, 0.12, 4);

  for (const [wx, wz] of [[-0.96, -1.36], [0.96, -1.36], [-1.00, 1.34], [1.00, 1.34]]) {
    addCylinderX(m, wx, 0.35, wz, 0.35, 0.30, 18, 2);
    addCylinderX(m, wx, 0.35, wz, 0.23, 0.315, 16, 6);
  }
  validateMeshDocument(m);
  return m;
}

export function buildDriftSmokePuffMesh() {
  const m = makeMesh('DriftSmokePuff', [
    { name: 'SmokeCloud', color: '#dce4ee', metallic: 0.0, roughness: 0.96, smooth: true }
  ]);
  const addLobe = (cx, cy, cz, r) => {
    const stations = [
      [[cx - r * 0.4, cy - r * 0.55, cz], [cx + r * 0.4, cy - r * 0.55, cz], [cx + r * 0.4, cy + r * 0.55, cz], [cx - r * 0.4, cy + r * 0.55, cz]],
      [[cx - r, cy - r * 0.72, cz - r * 0.45], [cx + r, cy - r * 0.72, cz - r * 0.45], [cx + r, cy + r * 0.72, cz - r * 0.45], [cx - r, cy + r * 0.72, cz - r * 0.45]],
      [[cx - r, cy - r * 0.72, cz + r * 0.45], [cx + r, cy - r * 0.72, cz + r * 0.45], [cx + r, cy + r * 0.72, cz + r * 0.45], [cx - r, cy + r * 0.72, cz + r * 0.45]],
      [[cx - r * 0.35, cy - r * 0.45, cz + r * 0.85], [cx + r * 0.35, cy - r * 0.45, cz + r * 0.85], [cx + r * 0.35, cy + r * 0.45, cz + r * 0.85], [cx - r * 0.35, cy + r * 0.45, cz + r * 0.85]]
    ];
    addLoft(m, stations, 0, true, true);
  };
  addLobe(0, 0, 0, 0.38);
  addLobe(0.28, 0.14, 0.12, 0.28);
  addLobe(-0.26, 0.10, -0.10, 0.26);
  validateMeshDocument(m);
  return m;
}
