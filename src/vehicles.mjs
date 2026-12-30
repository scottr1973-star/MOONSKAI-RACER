// MOONSKAI RACER v2.2 — Sculpted 11-Station Moonskai Labs ML-01 Hypercar, 4 Rival Supercars & Drift Smoke
// Pure moonskai.mesh.v1 geometry — ZERO Three.js.
import { createMeshDocument, validateMeshDocument } from '../engine/mesh_authoring/index.mjs';

export const HERO_LIVERIES = [
  { id: 'sapphire', name: 'ML-01 SAPPHIRE', color: '#0c46c9', accent: '#36e0ff' },
  { id: 'stealth',  name: 'ML-01 STEALTH',  color: '#1b222e', accent: '#36e0ff' },
  { id: 'crimson',  name: 'ML-01 CRIMSON',  color: '#b81424', accent: '#ff9638' },
  { id: 'solar',    name: 'ML-01 SOLAR GT', color: '#d9a408', accent: '#1a202c' }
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

function addCylinderX(mesh, cx, cy, cz, radius, width, segs = 18, matIdx = 0) {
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

export function buildHeroCarMeshes(liveryColor = '#0c46c9') {
  const body = makeMesh('ML01_Body', [
    { name: 'ClearcoatPaint', color: liveryColor, metallic: 0.36, roughness: 0.20, smooth: true }
  ]);
  const stations = [
    makeHypercarRing(-2.38, 0.16, 0.22, 0.32, 0.40, 0.42, 0.68, 0.80, 0.84, 0.56),
    makeHypercarRing(-2.02, 0.15, 0.28, 0.48, 0.62, 0.58, 0.88, 0.98, 1.02, 0.78),
    makeHypercarRing(-1.48, 0.15, 0.32, 0.58, 0.74, 0.68, 0.94, 1.04, 1.08, 0.84),
    makeHypercarRing(-0.98, 0.16, 0.30, 0.56, 0.74, 0.73, 0.92, 1.00, 1.03, 0.82),
    makeHypercarRing(-0.28, 0.16, 0.28, 0.54, 0.76, 0.76, 0.90, 0.95, 0.99, 0.80),
    makeHypercarRing( 0.42, 0.16, 0.30, 0.60, 0.82, 0.80, 0.95, 1.03, 1.09, 0.88),
    makeHypercarRing( 1.05, 0.17, 0.34, 0.66, 0.90, 0.84, 0.98, 1.08, 1.13, 0.92),
    makeHypercarRing( 1.62, 0.19, 0.36, 0.68, 0.89, 0.85, 0.96, 1.05, 1.10, 0.90),
    makeHypercarRing( 2.08, 0.23, 0.40, 0.66, 0.86, 0.84, 0.88, 0.98, 1.02, 0.84),
    makeHypercarRing( 2.30, 0.28, 0.44, 0.65, 0.84, 0.84, 0.82, 0.92, 0.95, 0.78)
  ];
  addLoft(body, stations, 0, true, true);
  addBox(body, -1.07, 0.86, -0.58, 0.19, 0.08, 0.22, 0);
  addBox(body,  1.07, 0.86, -0.58, 0.19, 0.08, 0.22, 0);
  addBox(body, -0.58, 0.96, 1.24, 0.12, 0.18, 0.92, 0);
  addBox(body,  0.58, 0.96, 1.24, 0.12, 0.18, 0.92, 0);
  validateMeshDocument(body);

  const aero = makeMesh('ML01_AeroCarbon', [
    { name: 'ForgedCarbon', color: '#151921', metallic: 0.30, roughness: 0.30, smooth: false },
    { name: 'TintedGlass',  color: '#0b1420', metallic: 0.52, roughness: 0.08, smooth: true },
    { name: 'PlateTrim',    color: '#e8eef5', metallic: 0.10, roughness: 0.38, smooth: false }
  ]);
  const canopy = [
    [[-0.62, 0.72, -1.06], [0.62, 0.72, -1.06], [0.54, 0.90, -0.90], [-0.54, 0.90, -0.90]],
    [[-0.70, 0.76, -0.28], [0.70, 0.76, -0.28], [0.54, 1.15, -0.28], [-0.54, 1.15, -0.28]],
    [[-0.66, 0.80,  0.52], [0.66, 0.80,  0.52], [0.46, 1.12,  0.52], [-0.46, 1.12,  0.52]],
    [[-0.50, 0.83,  1.58], [0.50, 0.83,  1.58], [0.32, 0.92,  1.58], [-0.32, 0.92,  1.58]]
  ];
  addLoft(aero, canopy, 1, true, true);
  addBox(aero, 0, 0.11, -2.24, 2.08, 0.05, 0.58, 0);
  addBox(aero, -1.04, 0.18, -2.14, 0.04, 0.14, 0.36, 0);
  addBox(aero,  1.04, 0.18, -2.14, 0.04, 0.14, 0.36, 0);
  addBox(aero, -1.02, 0.14, 0.05, 0.12, 0.07, 2.52, 0);
  addBox(aero,  1.02, 0.14, 0.05, 0.12, 0.07, 2.52, 0);
  addBox(aero, -1.04, 0.44, 0.48, 0.06, 0.34, 0.54, 0);
  addBox(aero,  1.04, 0.44, 0.48, 0.06, 0.34, 0.54, 0);
  addBox(aero, 0, 1.14, 0.10, 0.24, 0.06, 0.88, 0);
  addBox(aero, 0, 1.00, 1.12, 0.05, 0.22, 1.02, 0);
  for (let i = 0; i < 4; i++) addBox(aero, 0, 0.88 - i * 0.015, 0.92 + i * 0.24, 0.86, 0.03, 0.12, 0);
  addBox(aero, 0, 0.22, 2.24, 1.88, 0.19, 0.30, 0);
  for (const fx of [-0.78, -0.46, -0.16, 0.16, 0.46, 0.78]) addBox(aero, fx, 0.18, 2.28, 0.045, 0.26, 0.38, 0);
  addBox(aero, -0.46, 1.09, 2.04, 0.055, 0.46, 0.24, 0);
  addBox(aero,  0.46, 1.09, 2.04, 0.055, 0.46, 0.24, 0);
  addBox(aero, -1.07, 1.24, 2.14, 0.045, 0.32, 0.48, 0);
  addBox(aero,  1.07, 1.24, 2.14, 0.045, 0.32, 0.48, 0);
  addBox(aero, 0, 0.56, 2.31, 1.64, 0.26, 0.05, 0);
  addBox(aero, 0, 0.52, 2.34, 0.44, 0.13, 0.02, 2);
  validateMeshDocument(aero);

  const wing = makeMesh('ML01_Wing', [
    { name: 'WingCarbon', color: '#161b24', metallic: 0.38, roughness: 0.22, smooth: false }
  ]);
  const wx = 1.06, wy = 1.31, wz = 2.14, wd = 0.22, wt = 0.032;
  wing.vertices.push(
    [-wx, wy - wt, wz - wd], [wx, wy - wt, wz - wd],
    [wx, wy + wt, wz - wd], [-wx, wy + wt, wz - wd],
    [-wx, wy - wt, wz + wd], [wx, wy - wt, wz + wd],
    [wx, wy + wt + 0.035, wz + wd], [-wx, wy + wt + 0.035, wz + wd]
  );
  wing.faces.push(
    { v: [3, 2, 1, 0], m: 0 }, { v: [4, 5, 6, 7], m: 0 },
    { v: [0, 1, 5, 4], m: 0 }, { v: [3, 7, 6, 2], m: 0 },
    { v: [0, 4, 7, 3], m: 0 }, { v: [1, 2, 6, 5], m: 0 }
  );
  validateMeshDocument(wing);

  const lights = makeMesh('ML01_Lights', [
    { name: 'TailRed',   color: '#ff1a24', emissive: '#ff1820', metallic: 0.1, roughness: 0.15 },
    { name: 'HeadWhite', color: '#eef8ff', emissive: '#d8f2ff', metallic: 0.1, roughness: 0.10 },
    { name: 'CyanLED',   color: '#34e8ff', emissive: '#1cc8ff', metallic: 0.1, roughness: 0.15 }
  ]);
  addBox(lights, 0, 0.72, 2.32, 1.82, 0.068, 0.04, 0);
  addBox(lights, 0, 0.28, 2.34, 0.08, 0.09, 0.04, 0);
  addBox(lights, -0.60, 0.67, 2.325, 0.44, 0.028, 0.04, 1);
  addBox(lights,  0.60, 0.67, 2.325, 0.44, 0.028, 0.04, 1);
  addBox(lights, -0.74, 0.56, -2.18, 0.42, 0.065, 0.16, 1);
  addBox(lights,  0.74, 0.56, -2.18, 0.42, 0.065, 0.16, 1);
  addBox(lights, -0.76, 0.61, -2.17, 0.40, 0.022, 0.14, 2);
  addBox(lights,  0.76, 0.61, -2.17, 0.40, 0.022, 0.14, 2);
  addBox(lights, -1.08, 1.24, 2.37, 0.02, 0.24, 0.02, 2);
  addBox(lights,  1.08, 1.24, 2.37, 0.02, 0.24, 0.02, 2);
  validateMeshDocument(lights);

  const exhaust = makeMesh('ML01_Exhaust', [
    { name: 'Titanium', color: '#8f9eb2', metallic: 0.90, roughness: 0.18, smooth: true },
    { name: 'HeatBlue', color: '#3884d8', emissive: '#144488', metallic: 0.80, roughness: 0.24, smooth: true }
  ]);
  for (const ex of [-0.30, -0.10, 0.10, 0.30]) {
    addCylinderZ(exhaust, ex, 0.36, 2.31, 0.068, 0.18, 12, 0);
    addCylinderZ(exhaust, ex, 0.36, 2.36, 0.052, 0.06, 10, 1);
  }
  validateMeshDocument(exhaust);

  // Dual-stage Orange-Gold outer flame + Electric Cyan-Blue afterburner core!
  const flames = makeMesh('ML01_Flames', [
    { name: 'AfterburnerCore', color: '#66f2ff', emissive: '#38dcff', metallic: 0.0, roughness: 0.15, smooth: true },
    { name: 'FireOuter',       color: '#ff8a18', emissive: '#ff5a00', metallic: 0.0, roughness: 0.25, smooth: true }
  ]);
  for (const ex of [-0.30, -0.10, 0.10, 0.30]) {
    addCylinderZ(flames, ex, 0.36, 2.74, 0.044, 0.72, 10, 0);
    addCylinderZ(flames, ex, 0.36, 2.90, 0.066, 0.56, 10, 1);
  }
  validateMeshDocument(flames);

  const wheel = makeMesh('ML01_Wheel', [
    { name: 'TireRubber',  color: '#121519', metallic: 0.05, roughness: 0.84, smooth: true },
    { name: 'ForgedAlloy', color: '#9aa8ba', metallic: 0.88, roughness: 0.20, smooth: true },
    { name: 'BlueCaliper', color: '#1472ff', metallic: 0.55, roughness: 0.26, smooth: false }
  ]);
  addCylinderX(wheel, 0, 0, 0, 0.355, 0.31, 18, 0);
  addCylinderX(wheel, 0, 0, 0, 0.245, 0.325, 16, 1);
  addCylinderX(wheel, 0, 0, 0, 0.085, 0.34, 10, 1);
  addBox(wheel, 0, 0.12, -0.10, 0.18, 0.13, 0.09, 2);
  validateMeshDocument(wheel);

  return { body, aero, wing, lights, exhaust, flames, wheel };
}

/**
 * Builds 4 distinct exotic Rival Supercars (ZERO commuter traffic / vans / SUVs):
 * - 'italia' : Gold mid-engine Italian supercar (458-inspired)
 * - 'sv'     : Matte-Black sharp wedge hypercar (Aventador SV-inspired)
 * - 'gt3'    : Teal widebody track coupe with swan-neck GT wing
 * - 'skyline': Silver/Blue JDM street legend with twin stripes & quad round tails
 */
export function buildRivalSupercarMesh(name, paintHex, style = 'italia') {
  const m = makeMesh(name, [
    { name: 'Body',     color: paintHex, metallic: style === 'sv' ? 0.24 : 0.48, roughness: style === 'sv' ? 0.38 : 0.18, smooth: true },
    { name: 'Glass',    color: '#0c1522', metallic: 0.52, roughness: 0.09, smooth: true },
    { name: 'Tire',     color: '#12151a', metallic: 0.05, roughness: 0.85, smooth: true },
    { name: 'Tail',     color: '#ff1822', emissive: '#ff141c', metallic: 0.1, roughness: 0.15 },
    { name: 'Head',     color: '#f2f9ff', emissive: '#dff2ff', metallic: 0.1, roughness: 0.12 },
    { name: 'Carbon',   color: '#151922', metallic: 0.34, roughness: 0.28, smooth: false },
    { name: 'Alloy',    color: '#a8b6c8', metallic: 0.88, roughness: 0.20, smooth: true },
    { name: 'Accent',   color: style === 'skyline' ? '#1264e8' : '#e6eef6', metallic: 0.35, roughness: 0.26, smooth: false }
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

  // Teardrop canopy
  const canopy = [
    [[-0.60, 0.70, -0.96], [0.60, 0.70, -0.96], [0.50, 0.90, -0.78], [-0.50, 0.90, -0.78]],
    [[-0.66, 0.74, -0.15], [0.66, 0.74, -0.15], [0.52, 1.12, -0.15], [-0.52, 1.12, -0.15]],
    [[-0.62, 0.78,  0.72], [0.62, 0.78,  0.72], [0.44, 1.08,  0.72], [-0.44, 1.08,  0.72]],
    [[-0.48, 0.80,  1.62], [0.48, 0.80,  1.62], [0.30, 0.88,  1.62], [-0.30, 0.88,  1.62]]
  ];
  addLoft(m, canopy, 1, true, true);

  // Front splitter, side skirts, aggressive rear diffuser & license plate
  addBox(m, 0, 0.12, -2.18, 1.98, 0.05, 0.44, 5);
  addBox(m, -0.98, 0.15, 0.02, 0.10, 0.06, 2.38, 5);
  addBox(m,  0.98, 0.15, 0.02, 0.10, 0.06, 2.38, 5);
  addBox(m, 0, 0.22, 2.20, 1.84, 0.18, 0.26, 5);
  for (const fx of [-0.68, -0.34, 0.34, 0.68]) addBox(m, fx, 0.18, 2.24, 0.04, 0.22, 0.30, 5);
  addBox(m, 0, 0.50, 2.24, 0.42, 0.12, 0.02, 7);

  // Style-specific signature rear wing, stripes & taillights
  if (style === 'sv' || style === 'gt3' || style === 'skyline') {
    const wingY = style === 'gt3' ? 1.24 : 1.18;
    addBox(m, -0.44, wingY - 0.18, 1.98, 0.05, 0.38, 0.20, 5);
    addBox(m,  0.44, wingY - 0.18, 1.98, 0.05, 0.38, 0.20, 5);
    addBox(m, 0, wingY, 2.06, 2.02, 0.05, 0.36, 5);
    addBox(m, -1.01, wingY - 0.02, 2.06, 0.04, 0.26, 0.42, 5);
    addBox(m,  1.01, wingY - 0.02, 2.06, 0.04, 0.26, 0.42, 5);
  }
  if (style === 'skyline') {
    // Classic twin blue hood/roof/deck racing stripes + quad round tails
    addBox(m, -0.18, 0.82, 0.0, 0.18, 0.03, 4.10, 7);
    addBox(m,  0.18, 0.82, 0.0, 0.18, 0.03, 4.10, 7);
    for (const tx of [-0.74, -0.52, 0.52, 0.74]) addCylinderZ(m, tx, 0.64, 2.20, 0.075, 0.06, 12, 3);
  } else if (style === 'italia') {
    // Black rear grille + iconic twin round crimson taillights + triple center exhausts
    addBox(m, 0, 0.62, 2.22, 1.68, 0.22, 0.05, 5);
    addCylinderZ(m, -0.72, 0.68, 2.24, 0.085, 0.06, 12, 3);
    addCylinderZ(m,  0.72, 0.68, 2.24, 0.085, 0.06, 12, 3);
    for (const ex of [-0.14, 0, 0.14]) addCylinderZ(m, ex, 0.30, 2.26, 0.052, 0.14, 10, 6);
  } else {
    // Full-width razor crimson LED lightbar (SV / GT3)
    addBox(m, 0, 0.68, 2.24, 1.78, 0.07, 0.05, 3);
    for (const ex of [-0.22, 0.22]) addCylinderZ(m, ex, 0.34, 2.26, 0.065, 0.16, 10, 6);
  }

  // Headlights
  addBox(m, -0.70, 0.54, -2.14, 0.38, 0.07, 0.12, 4);
  addBox(m,  0.70, 0.54, -2.14, 0.38, 0.07, 0.12, 4);

  // Forged alloy wheels
  for (const [wx, wz] of [[-0.95, -1.36], [0.95, -1.36], [-0.98, 1.34], [0.98, 1.34]]) {
    addCylinderX(m, wx, 0.34, wz, 0.34, 0.28, 14, 2);
    addCylinderX(m, wx, 0.34, wz, 0.22, 0.30, 12, 6);
  }
  validateMeshDocument(m);
  return m;
}

/**
 * Soft multi-lobe volumetric 3D tire drift smoke cloud mesh (pooled behind rear tires).
 */
export function buildDriftSmokePuffMesh() {
  const m = makeMesh('DriftSmokePuff', [
    { name: 'TireSmoke', color: '#e6ecf4', emissive: '#586270', metallic: 0.0, roughness: 0.96, smooth: true }
  ]);
  // Sculpted 3-lobe rounded cloud puff using overlapping octagonal lofts
  const lobes = [
    [0, 0, 0, 0.55],
    [0.34, 0.14, 0.18, 0.42],
    [-0.32, 0.10, -0.14, 0.40]
  ];
  for (const [cx, cy, cz, r] of lobes) {
    const segs = 8;
    const rings = [];
    for (const [yr, rr] of [[-0.75, 0.35], [-0.25, 0.92], [0.25, 0.96], [0.75, 0.38]]) {
      const ring = [];
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        ring.push([cx + Math.cos(a) * r * rr, cy + yr * r, cz + Math.sin(a) * r * rr]);
      }
      rings.push(ring);
    }
    addLoft(m, rings, 0, true, true);
  }
  validateMeshDocument(m);
  return m;
}
