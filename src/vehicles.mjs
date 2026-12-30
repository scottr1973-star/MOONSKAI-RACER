// MOONSKAI RACER v2.3 — Sculpted 14-Station Moonskai Labs ML-01 Hypercar, 4 Rival Supercars & Drift Smoke
// Pure moonskai.mesh.v1 geometry — ZERO Three.js.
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

function addCylinderX(mesh, cx, cy, cz, radius, width, segs = 20, matIdx = 0) {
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

function addCylinderZ(mesh, cx, cy, cz, radius, length, segs = 12, matIdx = 0) {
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

/**
 * Tapered conical flame plume along +Z (compact realistic afterburner cone, never a chunky yellow tube).
 */
function addTaperedFlameZ(mesh, cx, cy, zStart, length, rBase, rMid, rTip, segs = 10, matIdx = 0) {
  const zMid = zStart + length * 0.42;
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

function makeHypercarRing(z, bottomY, rockerY, waistY, fenderY, deckY, bottomW, waistW, fenderW, deckW) {
  return [
    [-bottomW, bottomY, z],
    [ bottomW, bottomY, z],
    [ waistW,  rockerY, z],
    [ fenderW, waistY,  z],
    [ deckW,   fenderY, z],
    [ 0,       deckY,   z],
    [-deckW,   fenderY, z],
    [-fenderW, waistY,  z],
    [-waistW,  rockerY, z]
  ];
}

export function buildHeroCarMeshes(liveryColor = '#0d4be0') {
  const body = makeMesh('ML01_Body', [
    { name: 'ClearcoatPaint', color: liveryColor, metallic: 0.42, roughness: 0.16, smooth: true }
  ]);
  // 14 high-resolution sculpted aerodynamic stations for genuine hypercar haunches & pinched waist
  const stations = [
    makeHypercarRing(-2.44, 0.15, 0.21, 0.29, 0.36, 0.38, 0.64, 0.78, 0.82, 0.54),
    makeHypercarRing(-2.18, 0.14, 0.25, 0.42, 0.54, 0.50, 0.84, 0.96, 1.00, 0.74),
    makeHypercarRing(-1.84, 0.14, 0.29, 0.52, 0.68, 0.61, 0.93, 1.04, 1.09, 0.84),
    makeHypercarRing(-1.42, 0.14, 0.32, 0.59, 0.76, 0.67, 0.96, 1.07, 1.12, 0.87),
    makeHypercarRing(-1.02, 0.15, 0.30, 0.57, 0.75, 0.72, 0.93, 1.02, 1.06, 0.83),
    makeHypercarRing(-0.56, 0.15, 0.28, 0.54, 0.75, 0.75, 0.89, 0.96, 1.00, 0.80),
    makeHypercarRing(-0.04, 0.15, 0.28, 0.55, 0.77, 0.77, 0.89, 0.96, 1.01, 0.81),
    makeHypercarRing( 0.48, 0.16, 0.31, 0.62, 0.84, 0.81, 0.96, 1.06, 1.12, 0.89),
    makeHypercarRing( 0.96, 0.16, 0.34, 0.68, 0.92, 0.85, 1.00, 1.12, 1.17, 0.94),
    makeHypercarRing( 1.38, 0.17, 0.36, 0.70, 0.92, 0.86, 0.99, 1.11, 1.16, 0.94),
    makeHypercarRing( 1.76, 0.19, 0.38, 0.69, 0.90, 0.86, 0.96, 1.06, 1.11, 0.91),
    makeHypercarRing( 2.08, 0.22, 0.41, 0.67, 0.87, 0.85, 0.90, 1.00, 1.04, 0.86),
    makeHypercarRing( 2.28, 0.26, 0.44, 0.66, 0.85, 0.84, 0.85, 0.95, 0.98, 0.81),
    makeHypercarRing( 2.38, 0.30, 0.46, 0.65, 0.83, 0.83, 0.80, 0.90, 0.93, 0.77)
  ];
  addLoft(body, stations, 0, true, true);
  // Sculpted aero wing mirrors
  addBox(body, -1.11, 0.87, -0.58, 0.20, 0.075, 0.22, 0);
  addBox(body,  1.11, 0.87, -0.58, 0.20, 0.075, 0.22, 0);
  // Flying buttresses flanking the recessed glass engine bay
  addBox(body, -0.62, 0.97, 1.24, 0.13, 0.19, 1.04, 0);
  addBox(body,  0.62, 0.97, 1.24, 0.13, 0.19, 1.04, 0);
  // Rear ducktail lip
  addBox(body, 0, 0.87, 2.30, 1.66, 0.05, 0.16, 0);
  validateMeshDocument(body);

  const aero = makeMesh('ML01_AeroCarbon', [
    { name: 'ForgedCarbon', color: '#141820', metallic: 0.34, roughness: 0.26, smooth: false },
    { name: 'TintedGlass',  color: '#09121e', metallic: 0.62, roughness: 0.06, smooth: true },
    { name: 'PlateTrim',    color: '#e8eef5', metallic: 0.12, roughness: 0.35, smooth: false },
    { name: 'UnderShadow',  color: '#05070b', metallic: 0.0,  roughness: 0.99, smooth: false }
  ]);
  // Wrap-around fighter-jet teardrop canopy + glass engine cover
  const canopy = [
    [[-0.63, 0.71, -1.10], [0.63, 0.71, -1.10], [0.54, 0.89, -0.92], [-0.54, 0.89, -0.92]],
    [[-0.72, 0.75, -0.28], [0.72, 0.75, -0.28], [0.55, 1.15, -0.28], [-0.55, 1.15, -0.28]],
    [[-0.68, 0.80,  0.54], [0.68, 0.80,  0.54], [0.47, 1.12,  0.54], [-0.47, 1.12,  0.54]],
    [[-0.52, 0.84,  1.66], [0.52, 0.84,  1.66], [0.34, 0.92,  1.66], [-0.34, 0.92,  1.66]]
  ];
  addLoft(aero, canopy, 1, true, true);
  // Front splitter + dive canards + side skirts + deep side radiator intakes
  addBox(aero, 0, 0.10, -2.28, 2.16, 0.048, 0.60, 0);
  addBox(aero, -1.08, 0.18, -2.16, 0.042, 0.14, 0.38, 0);
  addBox(aero,  1.08, 0.18, -2.16, 0.042, 0.14, 0.38, 0);
  addBox(aero, -1.04, 0.13, 0.05, 0.13, 0.065, 2.58, 0);
  addBox(aero,  1.04, 0.13, 0.05, 0.13, 0.065, 2.58, 0);
  addBox(aero, -1.06, 0.45, 0.46, 0.065, 0.36, 0.58, 0);
  addBox(aero,  1.06, 0.45, 0.46, 0.065, 0.36, 0.58, 0);
  // Roof snorkel scoop & central dorsal shark-fin stabilizer
  addBox(aero, 0, 1.15, 0.10, 0.25, 0.065, 0.90, 0);
  addBox(aero, 0, 1.01, 1.14, 0.048, 0.23, 1.06, 0);
  // Rear engine-bay carbon louvers
  for (let i = 0; i < 5; i++) addBox(aero, 0, 0.90 - i * 0.014, 0.88 + i * 0.22, 0.88, 0.026, 0.11, 0);
  // Deep F1-style rear carbon diffuser & 6 vertical venturi strakes
  addBox(aero, 0, 0.21, 2.31, 1.94, 0.20, 0.32, 0);
  for (const fx of [-0.82, -0.50, -0.18, 0.18, 0.50, 0.82]) addBox(aero, fx, 0.17, 2.35, 0.042, 0.27, 0.40, 0);
  // Swan-neck wing pylons & endplates
  addBox(aero, -0.48, 1.10, 2.08, 0.052, 0.47, 0.24, 0);
  addBox(aero,  0.48, 1.10, 2.08, 0.052, 0.47, 0.24, 0);
  addBox(aero, -1.11, 1.25, 2.18, 0.044, 0.33, 0.50, 0);
  addBox(aero,  1.11, 1.25, 2.18, 0.044, 0.33, 0.50, 0);
  // Rear mesh fascia + license plate backing
  addBox(aero, 0, 0.56, 2.38, 1.72, 0.27, 0.05, 0);
  addBox(aero, 0, 0.52, 2.41, 0.44, 0.13, 0.02, 2);
  // Grounded contact shadow plate anchoring ML-01 cleanly onto the asphalt
  addBox(aero, 0, 0.032, 0.02, 2.22, 0.014, 4.78, 3);
  validateMeshDocument(aero);

  // Active Forged-Carbon Rear GT Wing
  const wing = makeMesh('ML01_Wing', [
    { name: 'WingCarbon', color: '#161b24', metallic: 0.40, roughness: 0.20, smooth: false }
  ]);
  const wx = 1.10, wy = 1.32, wz = 2.18, wd = 0.23, wt = 0.032;
  wing.vertices.push(
    [-wx, wy - wt, wz - wd], [wx, wy - wt, wz - wd],
    [wx, wy + wt, wz - wd], [-wx, wy + wt, wz - wd],
    [-wx, wy - wt, wz + wd], [wx, wy - wt, wz + wd],
    [wx, wy + wt + 0.038, wz + wd], [-wx, wy + wt + 0.038, wz + wd]
  );
  wing.faces.push(
    { v: [3, 2, 1, 0], m: 0 }, { v: [4, 5, 6, 7], m: 0 },
    { v: [0, 1, 5, 4], m: 0 }, { v: [3, 7, 6, 2], m: 0 },
    { v: [0, 4, 7, 3], m: 0 }, { v: [1, 2, 6, 5], m: 0 }
  );
  validateMeshDocument(wing);

  // Razor-sharp LED Lighting Signature (rear full-width bar + F1 rain light + DRLs + endplate accents)
  const lights = makeMesh('ML01_Lights', [
    { name: 'TailRed',   color: '#ff1824', emissive: '#ff1620', metallic: 0.1, roughness: 0.12 },
    { name: 'HeadWhite', color: '#eef8ff', emissive: '#dcf4ff', metallic: 0.1, roughness: 0.08 },
    { name: 'CyanLED',   color: '#34e8ff', emissive: '#1cc8ff', metallic: 0.1, roughness: 0.14 }
  ]);
  addBox(lights, 0, 0.73, 2.39, 1.88, 0.062, 0.04, 0);
  addBox(lights, 0, 0.27, 2.42, 0.075, 0.085, 0.04, 0);
  addBox(lights, -0.62, 0.68, 2.395, 0.44, 0.024, 0.04, 1);
  addBox(lights,  0.62, 0.68, 2.395, 0.44, 0.024, 0.04, 1);
  addBox(lights, -0.76, 0.56, -2.24, 0.44, 0.062, 0.16, 1);
  addBox(lights,  0.76, 0.56, -2.24, 0.44, 0.062, 0.16, 1);
  addBox(lights, -0.78, 0.61, -2.23, 0.42, 0.022, 0.14, 2);
  addBox(lights,  0.78, 0.61, -2.23, 0.42, 0.022, 0.14, 2);
  addBox(lights, -1.12, 1.25, 2.42, 0.02, 0.25, 0.02, 2);
  addBox(lights,  1.12, 1.25, 2.42, 0.02, 0.25, 0.02, 2);
  validateMeshDocument(lights);

  // Quad Heat-Blued Titanium Exhaust Tips
  const exhaust = makeMesh('ML01_Exhaust', [
    { name: 'Titanium', color: '#9aaac0', metallic: 0.92, roughness: 0.16, smooth: true },
    { name: 'HeatBlue', color: '#3884d8', emissive: '#144488', metallic: 0.82, roughness: 0.22, smooth: true }
  ]);
  for (const ex of [-0.30, -0.10, 0.10, 0.30]) {
    addCylinderZ(exhaust, ex, 0.36, 2.38, 0.066, 0.18, 12, 0);
    addCylinderZ(exhaust, ex, 0.36, 2.43, 0.050, 0.06, 10, 1);
  }
  validateMeshDocument(exhaust);

  // Sleek Tapered Conical Flame Plumes (realistic short blue-core + tapered amber tip — NO bulky yellow cylinders!)
  const flames = makeMesh('ML01_Flames', [
    { name: 'AfterburnerCore', color: '#78f4ff', emissive: '#3ae2ff', metallic: 0.0, roughness: 0.12, smooth: true },
    { name: 'FireOuter',       color: '#ff7818', emissive: '#ff4800', metallic: 0.0, roughness: 0.22, smooth: true }
  ]);
  for (const ex of [-0.30, -0.10, 0.10, 0.30]) {
    addTaperedFlameZ(flames, ex, 0.36, 2.44, 0.36, 0.036, 0.024, 0.005, 10, 0);
    addTaperedFlameZ(flames, ex, 0.36, 2.46, 0.54, 0.048, 0.032, 0.006, 10, 1);
  }
  validateMeshDocument(flames);

  // Forged Multi-Spoke Alloy Wheel + Perforated Rotor + Sapphire Brake Caliper
  const wheel = makeMesh('ML01_Wheel', [
    { name: 'TireRubber',  color: '#111418', metallic: 0.04, roughness: 0.86, smooth: true },
    { name: 'ForgedAlloy', color: '#a8b6c8', metallic: 0.90, roughness: 0.18, smooth: true },
    { name: 'BlueCaliper', color: '#1478ff', metallic: 0.58, roughness: 0.24, smooth: false },
    { name: 'BrakeRotor',  color: '#5a6370', metallic: 0.84, roughness: 0.32, smooth: true }
  ]);
  addCylinderX(wheel, 0, 0, 0, 0.36, 0.32, 20, 0);
  addCylinderX(wheel, 0, 0, 0, 0.25, 0.332, 18, 1);
  addCylinderX(wheel, 0, 0, 0, 0.19, 0.31, 14, 3);
  addCylinderX(wheel, 0, 0, 0, 0.085, 0.348, 10, 1);
  addBox(wheel, 0, 0.13, -0.11, 0.19, 0.13, 0.09, 2);
  validateMeshDocument(wheel);

  return { body, aero, wing, lights, exhaust, flames, wheel };
}

/**
 * Builds 4 distinct exotic Rival Supercars (ZERO commuter traffic / vans / SUVs).
 */
export function buildRivalSupercarMesh(name, paintHex, style = 'italia') {
  const m = makeMesh(name, [
    { name: 'Body',     color: paintHex, metallic: style === 'sv' ? 0.26 : 0.50, roughness: style === 'sv' ? 0.36 : 0.16, smooth: true },
    { name: 'Glass',    color: '#0a1422', metallic: 0.60, roughness: 0.07, smooth: true },
    { name: 'Tire',     color: '#111419', metallic: 0.04, roughness: 0.86, smooth: true },
    { name: 'Tail',     color: '#ff1822', emissive: '#ff141c', metallic: 0.1, roughness: 0.14 },
    { name: 'Head',     color: '#f2f9ff', emissive: '#dff2ff', metallic: 0.1, roughness: 0.10 },
    { name: 'Carbon',   color: '#141820', metallic: 0.36, roughness: 0.26, smooth: false },
    { name: 'Alloy',    color: '#b0bed0', metallic: 0.90, roughness: 0.18, smooth: true },
    { name: 'Accent',   color: style === 'skyline' ? '#1264e8' : '#e6eef6', metallic: 0.35, roughness: 0.24, smooth: false },
    { name: 'UnderShadow', color: '#05070b', metallic: 0.0, roughness: 0.99, smooth: false }
  ]);

  const stations = style === 'skyline'
    ? [
        makeHypercarRing(-2.22, 0.18, 0.28, 0.48, 0.62, 0.62, 0.84, 0.92, 0.95, 0.78),
        makeHypercarRing(-1.15, 0.18, 0.32, 0.58, 0.74, 0.74, 0.90, 0.96, 0.99, 0.84),
        makeHypercarRing( 0.95, 0.19, 0.34, 0.62, 0.78, 0.78, 0.92, 0.98, 1.00, 0.86),
        makeHypercarRing( 2.18, 0.22, 0.38, 0.62, 0.78, 0.78, 0.88, 0.95, 0.97, 0.82)
      ]
    : [
        makeHypercarRing(-2.30, 0.15, 0.24, 0.38, 0.50, 0.48, 0.76, 0.88, 0.92, 0.68),
        makeHypercarRing(-1.35, 0.15, 0.30, 0.54, 0.70, 0.66, 0.92, 1.00, 1.04, 0.82),
        makeHypercarRing( 0.15, 0.16, 0.29, 0.56, 0.75, 0.74, 0.90, 0.97, 1.02, 0.82),
        makeHypercarRing( 1.25, 0.18, 0.34, 0.64, 0.86, 0.82, 0.96, 1.06, 1.10, 0.88),
        makeHypercarRing( 2.22, 0.24, 0.40, 0.64, 0.82, 0.80, 0.88, 0.98, 1.00, 0.84)
      ];
  addLoft(m, stations, 0, true, true);

  const canopy = [
    [[-0.60, 0.70, -0.96], [0.60, 0.70, -0.96], [0.50, 0.90, -0.78], [-0.50, 0.90, -0.78]],
    [[-0.66, 0.74, -0.15], [0.66, 0.74, -0.15], [0.52, 1.12, -0.15], [-0.52, 1.12, -0.15]],
    [[-0.62, 0.78,  0.72], [0.62, 0.78,  0.72], [0.44, 1.08,  0.72], [-0.44, 1.08,  0.72]],
    [[-0.48, 0.80,  1.62], [0.48, 0.80,  1.62], [0.30, 0.88,  1.62], [-0.30, 0.88,  1.62]]
  ];
  addLoft(m, canopy, 1, true, true);

  addBox(m, 0, 0.12, -2.18, 1.98, 0.05, 0.44, 5);
  addBox(m, -0.98, 0.15, 0.02, 0.10, 0.06, 2.38, 5);
  addBox(m,  0.98, 0.15, 0.02, 0.10, 0.06, 2.38, 5);
  addBox(m, 0, 0.22, 2.20, 1.84, 0.18, 0.26, 5);
  for (const fx of [-0.68, -0.34, 0.34, 0.68]) addBox(m, fx, 0.18, 2.24, 0.04, 0.22, 0.30, 5);
  addBox(m, 0, 0.50, 2.24, 0.42, 0.12, 0.02, 7);
  addBox(m, 0, 0.032, 0.02, 2.12, 0.014, 4.52, 8);

  if (style === 'sv' || style === 'gt3' || style === 'skyline') {
    const wingY = style === 'gt3' ? 1.24 : 1.18;
    addBox(m, -0.44, wingY - 0.18, 1.98, 0.05, 0.38, 0.20, 5);
    addBox(m,  0.44, wingY - 0.18, 1.98, 0.05, 0.38, 0.20, 5);
    addBox(m, 0, wingY, 2.06, 2.02, 0.05, 0.36, 5);
    addBox(m, -1.01, wingY - 0.02, 2.06, 0.04, 0.26, 0.42, 5);
    addBox(m,  1.01, wingY - 0.02, 2.06, 0.04, 0.26, 0.42, 5);
  }
  if (style === 'skyline') {
    addBox(m, -0.18, 0.82, 0.0, 0.18, 0.03, 4.10, 7);
    addBox(m,  0.18, 0.82, 0.0, 0.18, 0.03, 4.10, 7);
    for (const tx of [-0.74, -0.52, 0.52, 0.74]) addCylinderZ(m, tx, 0.64, 2.20, 0.075, 0.06, 12, 3);
  } else if (style === 'italia') {
    addBox(m, 0, 0.62, 2.22, 1.68, 0.22, 0.05, 5);
    addCylinderZ(m, -0.72, 0.68, 2.24, 0.085, 0.06, 12, 3);
    addCylinderZ(m,  0.72, 0.68, 2.24, 0.085, 0.06, 12, 3);
    for (const ex of [-0.14, 0, 0.14]) addCylinderZ(m, ex, 0.30, 2.26, 0.052, 0.14, 10, 6);
  } else {
    addBox(m, 0, 0.68, 2.24, 1.78, 0.07, 0.05, 3);
    for (const ex of [-0.22, 0.22]) addCylinderZ(m, ex, 0.34, 2.26, 0.065, 0.16, 10, 6);
  }

  addBox(m, -0.70, 0.54, -2.14, 0.38, 0.07, 0.12, 4);
  addBox(m,  0.70, 0.54, -2.14, 0.38, 0.07, 0.12, 4);

  for (const [wx, wz] of [[-0.95, -1.36], [0.95, -1.36], [-0.98, 1.34], [0.98, 1.34]]) {
    addCylinderX(m, wx, 0.34, wz, 0.34, 0.28, 16, 2);
    addCylinderX(m, wx, 0.34, wz, 0.22, 0.30, 14, 6);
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
