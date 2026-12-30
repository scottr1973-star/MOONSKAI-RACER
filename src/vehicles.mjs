// MOONSKAI RACER — Sculpted 11-Station Moonskai Labs ML-01 Hypercar & Multi-Class Traffic Meshes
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

/**
 * Lofts a closed multi-station aerodynamic fuselage along Z (forward = -Z, rear = +Z).
 * Each station is ordered CCW when viewed from +Z; outward manifold winding verified.
 */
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

// 9-point sculpted cross-section with fender haunch crown & lower rocker tuck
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

/**
 * Builds the sculpted Moonskai Labs ML-01 Hypercar meshes (11-station lofted fuselage).
 * Forward = -Z, Rear = +Z, Ground = Y=0.
 */
export function buildHeroCarMeshes(liveryColor = '#0c46c9') {
  // 1. Sculpted Clearcoat Body (assigned 'paint' preset in cinematic renderer)
  const body = makeMesh('ML01_Body', [
    { name: 'ClearcoatPaint', color: liveryColor, metallic: 0.36, roughness: 0.20, smooth: true }
  ]);
  const stations = [
    makeHypercarRing(-2.38, 0.16, 0.22, 0.32, 0.40, 0.42, 0.68, 0.80, 0.84, 0.56), // Razor splitter nose
    makeHypercarRing(-2.02, 0.15, 0.28, 0.48, 0.62, 0.58, 0.88, 0.98, 1.02, 0.78), // Front bumper & headlights
    makeHypercarRing(-1.48, 0.15, 0.32, 0.58, 0.74, 0.68, 0.94, 1.04, 1.08, 0.84), // Front wheel arch crest
    makeHypercarRing(-0.98, 0.16, 0.30, 0.56, 0.74, 0.73, 0.92, 1.00, 1.03, 0.82), // A-pillar cowl tuck
    makeHypercarRing(-0.28, 0.16, 0.28, 0.54, 0.76, 0.76, 0.90, 0.95, 0.99, 0.80), // Sculpted door aero channel
    makeHypercarRing( 0.42, 0.16, 0.30, 0.60, 0.82, 0.80, 0.95, 1.03, 1.09, 0.88), // Wide rear intake flare
    makeHypercarRing( 1.05, 0.17, 0.34, 0.66, 0.90, 0.84, 0.98, 1.08, 1.13, 0.92), // Rear haunch arch peak
    makeHypercarRing( 1.62, 0.19, 0.36, 0.68, 0.89, 0.85, 0.96, 1.05, 1.10, 0.90), // Rear quarter shoulder
    makeHypercarRing( 2.08, 0.23, 0.40, 0.66, 0.86, 0.84, 0.88, 0.98, 1.02, 0.84), // Tapered rear deck
    makeHypercarRing( 2.30, 0.28, 0.44, 0.65, 0.84, 0.84, 0.82, 0.92, 0.95, 0.78)  // Rear fascia + ducktail
  ];
  addLoft(body, stations, 0, true, true);
  // Aero side mirrors on sculpted stalks
  addBox(body, -1.07, 0.86, -0.58, 0.19, 0.08, 0.22, 0);
  addBox(body,  1.07, 0.86, -0.58, 0.19, 0.08, 0.22, 0);
  // Twin C-pillar flying buttresses framing the rear engine deck
  addBox(body, -0.58, 0.96, 1.24, 0.12, 0.18, 0.92, 0);
  addBox(body,  0.58, 0.96, 1.24, 0.12, 0.18, 0.92, 0);
  validateMeshDocument(body);

  // 2. Teardrop Tinted Glass Canopy + Forged Carbon Roof, Engine Louvers, Splitter, Skirts & 6-Strake Diffuser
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
  // Front carbon splitter + side winglets
  addBox(aero, 0, 0.11, -2.24, 2.08, 0.05, 0.58, 0);
  addBox(aero, -1.04, 0.18, -2.14, 0.04, 0.14, 0.36, 0);
  addBox(aero,  1.04, 0.18, -2.14, 0.04, 0.14, 0.36, 0);
  // Forged carbon side aero skirts + deep side intake blades
  addBox(aero, -1.02, 0.14, 0.05, 0.12, 0.07, 2.52, 0);
  addBox(aero,  1.02, 0.14, 0.05, 0.12, 0.07, 2.52, 0);
  addBox(aero, -1.04, 0.44, 0.48, 0.06, 0.34, 0.54, 0);
  addBox(aero,  1.04, 0.44, 0.48, 0.06, 0.34, 0.54, 0);
  // Central carbon roof scoop & shark-fin spine + rear engine bay louvers
  addBox(aero, 0, 1.14, 0.10, 0.24, 0.06, 0.88, 0);
  addBox(aero, 0, 1.00, 1.12, 0.05, 0.22, 1.02, 0);
  for (let i = 0; i < 4; i++) {
    addBox(aero, 0, 0.88 - i * 0.015, 0.92 + i * 0.24, 0.86, 0.03, 0.12, 0);
  }
  // Aggressive 6-strake carbon rear diffuser
  addBox(aero, 0, 0.22, 2.24, 1.88, 0.19, 0.30, 0);
  for (const fx of [-0.78, -0.46, -0.16, 0.16, 0.46, 0.78]) {
    addBox(aero, fx, 0.18, 2.28, 0.045, 0.26, 0.38, 0);
  }
  // Swan-neck rear wing pylons + sculpted endplates
  addBox(aero, -0.46, 1.09, 2.04, 0.055, 0.46, 0.24, 0);
  addBox(aero,  0.46, 1.09, 2.04, 0.055, 0.46, 0.24, 0);
  addBox(aero, -1.07, 1.24, 2.14, 0.045, 0.32, 0.48, 0);
  addBox(aero,  1.07, 1.24, 2.14, 0.045, 0.32, 0.48, 0);
  // Rear mesh grille recess + crisp Japanese/Euro-style rear license plate block
  addBox(aero, 0, 0.56, 2.31, 1.64, 0.26, 0.05, 0);
  addBox(aero, 0, 0.52, 2.34, 0.44, 0.13, 0.02, 2);
  validateMeshDocument(aero);

  // 3. Forged-Carbon Swan-Neck Rear Wing Blade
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
    { v: [3, 2, 1, 0], m: 0 },
    { v: [4, 5, 6, 7], m: 0 },
    { v: [0, 1, 5, 4], m: 0 },
    { v: [3, 7, 6, 2], m: 0 },
    { v: [0, 4, 7, 3], m: 0 },
    { v: [1, 2, 6, 5], m: 0 }
  );
  validateMeshDocument(wing);

  // 4. Emissive Full-Width Crimson LED Taillight Bar + Brake Accents + Laser Headlights + Cyan Trim
  const lights = makeMesh('ML01_Lights', [
    { name: 'TailRed',   color: '#ff1a24', emissive: '#ff1820', metallic: 0.1, roughness: 0.15 },
    { name: 'HeadWhite', color: '#eef8ff', emissive: '#d8f2ff', metallic: 0.1, roughness: 0.10 },
    { name: 'CyanLED',   color: '#34e8ff', emissive: '#1cc8ff', metallic: 0.1, roughness: 0.15 }
  ]);
  // Full-width sculpted crimson LED bar + upper center F1 rain light
  addBox(lights, 0, 0.72, 2.32, 1.82, 0.068, 0.04, 0);
  addBox(lights, 0, 0.28, 2.34, 0.08, 0.09, 0.04, 0);
  // Crisp inner white/cyan signature accents
  addBox(lights, -0.60, 0.67, 2.325, 0.44, 0.028, 0.04, 1);
  addBox(lights,  0.60, 0.67, 2.325, 0.44, 0.028, 0.04, 1);
  // Dual razor-blade laser headlights + cyan DRL eyebrows
  addBox(lights, -0.74, 0.56, -2.18, 0.42, 0.065, 0.16, 1);
  addBox(lights,  0.74, 0.56, -2.18, 0.42, 0.065, 0.16, 1);
  addBox(lights, -0.76, 0.61, -2.17, 0.40, 0.022, 0.14, 2);
  addBox(lights,  0.76, 0.61, -2.17, 0.40, 0.022, 0.14, 2);
  // Subtle cyan Moonskai accent strips on rear wing endplate edges
  addBox(lights, -1.08, 1.24, 2.37, 0.02, 0.24, 0.02, 2);
  addBox(lights,  1.08, 1.24, 2.37, 0.02, 0.24, 0.02, 2);
  validateMeshDocument(lights);

  // 5. Quad Titanium Exhaust Tips
  const exhaust = makeMesh('ML01_Exhaust', [
    { name: 'Titanium', color: '#8f9eb2', metallic: 0.90, roughness: 0.18, smooth: true },
    { name: 'HeatBlue', color: '#3884d8', emissive: '#144488', metallic: 0.80, roughness: 0.24, smooth: true }
  ]);
  for (const ex of [-0.30, -0.10, 0.10, 0.30]) {
    addCylinderZ(exhaust, ex, 0.36, 2.31, 0.068, 0.18, 12, 0);
    addCylinderZ(exhaust, ex, 0.36, 2.36, 0.052, 0.06, 10, 1);
  }
  validateMeshDocument(exhaust);

  // 6. Animated Blue Nitro / Backfire Afterburner Cones
  const flames = makeMesh('ML01_Flames', [
    { name: 'Afterburner', color: '#44eeff', emissive: '#22ccff', metallic: 0.0, roughness: 0.2, smooth: true }
  ]);
  for (const ex of [-0.30, -0.10, 0.10, 0.30]) {
    addCylinderZ(flames, ex, 0.36, 2.74, 0.054, 0.68, 10, 0);
  }
  validateMeshDocument(flames);

  // 7. Deep-Dish Forged Motorsport Wheel (Wide Tire + Alloy Rim + 5-Spoke + Blue Caliper)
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
 * Builds sculpted multi-class highway traffic vehicles matching the reference reels:
 * - 'coupe': sleek sports car (GT3 / GTR / supercar)
 * - 'suv': boxy alpine 4x4 (G-Wagen / Land Cruiser style from Norikura reel)
 * - 'van': highway box delivery truck/van (from Tokyo Wangan R34 reel)
 */
export function buildTrafficCarMesh(name, paintHex, kind = 'coupe') {
  const m = makeMesh(name, [
    { name: 'Body',     color: paintHex, metallic: kind === 'van' ? 0.15 : 0.42, roughness: kind === 'van' ? 0.45 : 0.22, smooth: kind === 'coupe' },
    { name: 'Glass',    color: '#101824', metallic: 0.45, roughness: 0.12, smooth: true },
    { name: 'Tire',     color: '#14171c', metallic: 0.05, roughness: 0.85, smooth: true },
    { name: 'Tail',     color: '#ff1a20', emissive: '#ff141a', metallic: 0.1, roughness: 0.18 },
    { name: 'Head',     color: '#fff6de', emissive: '#ffeeb8', metallic: 0.1, roughness: 0.15 },
    { name: 'Trim',     color: '#222832', metallic: 0.30, roughness: 0.45, smooth: false }
  ]);

  if (kind === 'suv') {
    // Boxy alpine 4x4 SUV
    addBox(m, 0, 0.68, 0.0, 1.98, 0.72, 4.45, 0);
    addBox(m, 0, 1.32, 0.18, 1.84, 0.62, 2.95, 1);
    addBox(m, 0, 1.64, 0.18, 1.82, 0.08, 2.92, 0);
    // Rear spare tire mounted on tailgate (just like the Norikura G-Wagen!)
    addCylinderZ(m, 0, 0.88, 2.30, 0.36, 0.22, 14, 2);
    addBox(m, 0, 0.28, 2.24, 1.96, 0.18, 0.14, 5);
    addBox(m, -0.74, 0.66, 2.24, 0.36, 0.12, 0.06, 3);
    addBox(m,  0.74, 0.66, 2.24, 0.36, 0.12, 0.06, 3);
    addBox(m, -0.72, 0.72, -2.24, 0.34, 0.14, 0.06, 4);
    addBox(m,  0.72, 0.72, -2.24, 0.34, 0.14, 0.06, 4);
    for (const [wx, wz] of [[-0.96, -1.42], [0.96, -1.42], [-0.96, 1.42], [0.96, 1.42]]) {
      addCylinderX(m, wx, 0.38, wz, 0.38, 0.28, 12, 2);
    }
  } else if (kind === 'van') {
    // Highway box truck / van (white cargo box + cab)
    addBox(m, 0, 1.36, 0.52, 2.16, 1.72, 4.10, 0);
    addBox(m, 0, 0.94, -2.02, 2.02, 1.08, 1.38, 5);
    addBox(m, 0, 1.18, -2.42, 1.88, 0.52, 0.64, 1);
    addBox(m, 0, 0.36, 2.58, 2.12, 0.22, 0.14, 5);
    addBox(m, -0.82, 0.56, 2.59, 0.36, 0.14, 0.06, 3);
    addBox(m,  0.82, 0.56, 2.59, 0.36, 0.14, 0.06, 3);
    addBox(m, -0.76, 0.64, -2.72, 0.34, 0.14, 0.06, 4);
    addBox(m,  0.76, 0.64, -2.72, 0.34, 0.14, 0.06, 4);
    for (const [wx, wz] of [[-1.02, -1.75], [1.02, -1.75], [-1.02, 1.45], [1.02, 1.45]]) {
      addCylinderX(m, wx, 0.40, wz, 0.40, 0.30, 12, 2);
    }
  } else {
    // Sleek sculpted rival sports coupe
    const stations = [
      makeHypercarRing(-2.15, 0.18, 0.28, 0.46, 0.58, 0.56, 0.80, 0.90, 0.92, 0.72),
      makeHypercarRing(-1.10, 0.18, 0.32, 0.58, 0.74, 0.72, 0.90, 0.96, 0.98, 0.82),
      makeHypercarRing( 0.85, 0.19, 0.34, 0.62, 0.80, 0.78, 0.92, 0.98, 1.00, 0.84),
      makeHypercarRing( 2.12, 0.24, 0.40, 0.62, 0.76, 0.76, 0.84, 0.92, 0.94, 0.78)
    ];
    addLoft(m, stations, 0, true, true);
    addBox(m, 0, 1.00, 0.04, 1.38, 0.38, 1.88, 1);
    addBox(m, 0, 0.24, 2.14, 1.72, 0.16, 0.12, 5);
    addBox(m, -0.64, 0.62, 2.15, 0.46, 0.09, 0.05, 3);
    addBox(m,  0.64, 0.62, 2.15, 0.46, 0.09, 0.05, 3);
    addBox(m, -0.64, 0.54, -2.16, 0.36, 0.09, 0.05, 4);
    addBox(m,  0.64, 0.54, -2.16, 0.36, 0.09, 0.05, 4);
    for (const [wx, wz] of [[-0.93, -1.32], [0.93, -1.32], [-0.93, 1.32], [0.93, 1.32]]) {
      addCylinderX(m, wx, 0.33, wz, 0.33, 0.26, 12, 2);
    }
  }
  validateMeshDocument(m);
  return m;
}
