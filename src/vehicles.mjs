// Moonskai Apex: Alpine Pass — Sculpted Native Hypercar (Moonskai Labs ML-01) & Traffic Meshes
// Pure moonskai.mesh.v1 geometry — ZERO Three.js.
import { createMeshDocument, validateMeshDocument } from '../engine/mesh_authoring/index.mjs';
import { makeTinySurfacePng } from './textures.mjs';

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
 * Each station is an array of [x, y, z] points ordered CCW when viewed from +Z.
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

function addCylinderX(mesh, cx, cy, cz, radius, width, segs = 16, matIdx = 0) {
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

function makeProfileRing(z, bottomY, waistY, deckY, bottomW, waistW, deckW) {
  return [
    [-bottomW, bottomY, z],
    [bottomW, bottomY, z],
    [waistW, waistY, z],
    [deckW, deckY, z],
    [0, deckY + 0.04, z],
    [-deckW, deckY, z],
    [-waistW, waistY, z]
  ];
}

/**
 * Builds the custom electric-sapphire blue Moonskai Labs ML-01 Hypercar meshes.
 * Forward = -Z, Rear = +Z, Ground = Y=0.
 */
export function buildHeroCarMeshes() {
  // 1. Sculpted Electric-Sapphire Blue Metallic Clearcoat Body (assigned 'paint' preset!)
  const body = makeMesh('ML01_Body', [
    { name: 'SapphireClearcoat', color: '#0c46c9', metallic: 0.38, roughness: 0.22, smooth: true }
  ]);
  const stations = [
    makeProfileRing(-2.32, 0.16, 0.34, 0.42, 0.72, 0.86, 0.62), // Razor aero nose
    makeProfileRing(-1.75, 0.15, 0.56, 0.68, 0.94, 1.04, 0.86), // Front fender arches
    makeProfileRing(-1.05, 0.16, 0.64, 0.78, 0.96, 1.02, 0.88), // A-pillar cowl
    makeProfileRing(-0.20, 0.16, 0.66, 0.80, 0.93, 0.98, 0.84), // Sculpted doors + waist
    makeProfileRing(0.75, 0.17, 0.74, 0.88, 0.98, 1.08, 0.92),  // Wide rear haunches
    makeProfileRing(1.68, 0.20, 0.76, 0.90, 0.96, 1.06, 0.90),  // Rear quarters
    makeProfileRing(2.26, 0.26, 0.68, 0.84, 0.86, 0.96, 0.82)   // Rear fascia
  ];
  addLoft(body, stations, 0, true, true);
  // Sculpted side mirror housings
  addBox(body, -1.06, 0.84, -0.55, 0.18, 0.09, 0.20, 0);
  addBox(body, 1.06, 0.84, -0.55, 0.18, 0.09, 0.20, 0);
  validateMeshDocument(body);

  // 2. Teardrop Tinted Glass Canopy + Forged Carbon Roof/Splitter/Diffuser/Pylons
  const aero = makeMesh('ML01_AeroCarbon', [
    { name: 'ForgedCarbon', color: '#181c22', metallic: 0.28, roughness: 0.34, smooth: false },
    { name: 'TintedGlass', color: '#0d1826', metallic: 0.45, roughness: 0.10, smooth: true }
  ]);
  // Teardrop canopy loft (mat 1 = glass)
  const canopy = [
    [[-0.64, 0.74, -1.08], [0.64, 0.74, -1.08], [0.56, 0.92, -0.92], [-0.56, 0.92, -0.92]],
    [[-0.72, 0.78, -0.25], [0.72, 0.78, -0.25], [0.54, 1.16, -0.25], [-0.54, 1.16, -0.25]],
    [[-0.68, 0.82, 0.58], [0.68, 0.82, 0.58], [0.46, 1.13, 0.58], [-0.46, 1.13, 0.58]],
    [[-0.56, 0.84, 1.65], [0.56, 0.84, 1.65], [0.34, 0.93, 1.65], [-0.34, 0.93, 1.65]]
  ];
  addLoft(aero, canopy, 1, true, true);
  // Forged carbon front splitter & side aero skirts
  addBox(aero, 0, 0.12, -2.18, 2.02, 0.05, 0.56, 0);
  addBox(aero, -1.01, 0.14, 0.0, 0.14, 0.08, 2.80, 0);
  addBox(aero, 1.01, 0.14, 0.0, 0.14, 0.08, 2.80, 0);
  // Carbon rear engine deck + shark fin spine
  addBox(aero, 0, 0.90, 1.42, 0.96, 0.06, 1.18, 0);
  addBox(aero, 0, 1.08, 1.12, 0.06, 0.28, 1.12, 0);
  // Aggressive 5-strake rear carbon diffuser
  addBox(aero, 0, 0.22, 2.24, 1.72, 0.18, 0.28, 0);
  for (const dx of [-0.66, -0.33, 0, 0.33, 0.66]) {
    addBox(aero, dx, 0.19, 2.34, 0.04, 0.20, 0.24, 0);
  }
  // Twin swan-neck rear wing pylons + endplates
  addBox(aero, -0.44, 1.10, 2.02, 0.06, 0.44, 0.22, 0);
  addBox(aero, 0.44, 1.10, 2.02, 0.06, 0.44, 0.22, 0);
  addBox(aero, -1.05, 1.24, 2.12, 0.05, 0.30, 0.46, 0);
  addBox(aero, 1.05, 1.24, 2.12, 0.05, 0.30, 0.46, 0);
  // Rear grille recess
  addBox(aero, 0, 0.56, 2.26, 1.56, 0.26, 0.06, 0);
  validateMeshDocument(aero);

  // 3. Textured Carbon Rear Wing Blade with Official Moonskai Labs Crest & Lettering
  const wing = makeMesh('ML01_Wing', [
    { name: 'WingCarbon', color: '#181d27', metallic: 0.38, roughness: 0.24, smooth: false }
  ]);
  const wx = 1.04, wy = 1.30, wz = 2.12, wd = 0.20, wt = 0.032;
  wing.vertices.push(
    [-wx, wy - wt, wz - wd], [wx, wy - wt, wz - wd],
    [wx, wy + wt, wz - wd], [-wx, wy + wt, wz - wd],
    [-wx, wy - wt, wz + wd], [wx, wy - wt, wz + wd],
    [wx, wy + wt + 0.03, wz + wd], [-wx, wy + wt + 0.03, wz + wd]
  );
  wing.faces.push(
    { v: [3, 2, 1, 0], m: 0 }, // front
    { v: [4, 5, 6, 7], m: 0 }, // rear edge (faces chase camera!)
    { v: [0, 1, 5, 4], m: 0 }, // underside
    { v: [3, 7, 6, 2], m: 0 }, // top face (MOONSKAI LABS + crests!)
    { v: [0, 4, 7, 3], m: 0 },
    { v: [1, 2, 6, 5], m: 0 }
  );
  validateMeshDocument(wing);

  // 4. Emissive LED Light Signatures (Full-width crimson taillight + cyan-white accent + laser headlights)
  const lights = makeMesh('ML01_Lights', [
    { name: 'CrimsonLED', color: '#ff1e24', metallic: 0.1, roughness: 0.12, emissive: '#ff1a22', smooth: false },
    { name: 'CyanAccentLED', color: '#5cf2ff', metallic: 0.1, roughness: 0.12, emissive: '#38e8ff', smooth: false },
    { name: 'LaserHeadlight', color: '#e6f6ff', metallic: 0.1, roughness: 0.10, emissive: '#d6f2ff', smooth: false }
  ]);
  // Full-width crimson LED tailbar
  addBox(lights, 0, 0.66, 2.29, 1.72, 0.065, 0.05, 0);
  addBox(lights, -0.78, 0.60, 2.28, 0.24, 0.05, 0.05, 0);
  addBox(lights, 0.78, 0.60, 2.28, 0.24, 0.05, 0.05, 0);
  // Signature cyan inner tail strips
  addBox(lights, -0.60, 0.62, 2.295, 0.36, 0.025, 0.04, 1);
  addBox(lights, 0.60, 0.62, 2.295, 0.36, 0.025, 0.04, 1);
  // Laser front headlights
  addBox(lights, -0.68, 0.44, -2.26, 0.38, 0.07, 0.08, 2);
  addBox(lights, 0.68, 0.44, -2.26, 0.38, 0.07, 0.08, 2);
  validateMeshDocument(lights);

  // 5. Quad Titanium Center Exhaust Tips ('alloy' preset)
  const exhaust = makeMesh('ML01_Exhaust', [
    { name: 'Titanium', color: '#aeb8c6', metallic: 0.88, roughness: 0.22, smooth: true }
  ]);
  for (const ex of [-0.24, -0.08, 0.08, 0.24]) {
    addCylinderZ(exhaust, ex, 0.38, 2.31, 0.062, 0.18, 12, 0);
  }
  validateMeshDocument(exhaust);

  // 6. Animated Blue Afterburner Exhaust Flames (emissive cyan-blue cones)
  const flames = makeMesh('ML01_Flames', [
    { name: 'AfterburnerFlame', color: '#4ce8ff', metallic: 0.0, roughness: 0.2, emissive: '#22c8ff', smooth: true }
  ]);
  for (const ex of [-0.24, -0.08, 0.08, 0.24]) {
    addCylinderZ(flames, ex, 0.38, 2.55, 0.055, 0.46, 10, 0);
  }
  validateMeshDocument(flames);

  // 7. Forged Gunmetal Wheel + Pirelli Tire + Anodized Blue Brake Caliper
  const wheel = makeMesh('ML01_Wheel', [
    { name: 'TireRubber', color: '#16181c', metallic: 0.04, roughness: 0.82, smooth: true },
    { name: 'ForgedRim', color: '#586272', metallic: 0.85, roughness: 0.26, smooth: true },
    { name: 'BlueCaliper', color: '#1276ff', metallic: 0.55, roughness: 0.24, emissive: '#082866', smooth: false }
  ]);
  addCylinderX(wheel, 0, 0, 0, 0.35, 0.28, 18, 0);
  addCylinderX(wheel, 0, 0, 0, 0.24, 0.295, 16, 1);
  // 5 spoke bars across wheel face so spin is visibly crisp!
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI;
    addBox(wheel, 0, Math.cos(a) * 0.0, Math.sin(a) * 0.0, 0.305, 0.036, 0.44, 1);
  }
  addBox(wheel, 0, 0.04, -0.14, 0.298, 0.14, 0.10, 2);
  validateMeshDocument(wheel);

  return { body, aero, wing, lights, exhaust, flames, wheel };
}

/**
 * Builds sleek sculpted traffic/rival car mesh (reused via shared mesh resources with different colors).
 */
export function buildTrafficCarMesh(name, paintHex) {
  const m = makeMesh(name, [
    { name: 'Paint', color: paintHex, metallic: 0.34, roughness: 0.24, smooth: true },
    { name: 'Glass', color: '#101822', metallic: 0.4, roughness: 0.12, smooth: true },
    { name: 'Trim', color: '#181a1f', metallic: 0.12, roughness: 0.72, smooth: false },
    { name: 'Taillight', color: '#ff2020', metallic: 0.1, roughness: 0.15, emissive: '#ff1818', smooth: false },
    { name: 'Headlight', color: '#fff4d8', metallic: 0.1, roughness: 0.15, emissive: '#fff0cc', smooth: false }
  ]);
  const stations = [
    makeProfileRing(-2.15, 0.20, 0.42, 0.56, 0.78, 0.88, 0.72),
    makeProfileRing(-1.45, 0.19, 0.62, 0.76, 0.88, 0.94, 0.82),
    makeProfileRing(1.45, 0.20, 0.66, 0.80, 0.88, 0.94, 0.82),
    makeProfileRing(2.15, 0.24, 0.60, 0.74, 0.80, 0.88, 0.74)
  ];
  addLoft(m, stations, 0, true, true);
  // Cabin greenhouse
  const cabin = [
    [[-0.68, 0.76, -0.88], [0.68, 0.76, -0.88], [0.58, 1.24, -0.52], [-0.58, 1.24, -0.52]],
    [[-0.68, 0.78, 0.78], [0.68, 0.78, 0.78], [0.56, 1.22, 0.52], [-0.56, 1.22, 0.52]]
  ];
  addLoft(m, cabin, 1, true, true);
  // 4 tires
  for (const [wx, wz] of [[-0.86, -1.32], [0.86, -1.32], [-0.86, 1.32], [0.86, 1.32]]) {
    addCylinderX(m, wx, 0.34, wz, 0.34, 0.24, 14, 2);
  }
  // Taillights & headlights
  addBox(m, -0.60, 0.56, 2.17, 0.36, 0.10, 0.05, 3);
  addBox(m, 0.60, 0.56, 2.17, 0.36, 0.10, 0.05, 3);
  addBox(m, -0.60, 0.48, -2.17, 0.34, 0.10, 0.05, 4);
  addBox(m, 0.60, 0.48, -2.17, 0.34, 0.10, 0.05, 4);
  validateMeshDocument(m);
  return m;
}
