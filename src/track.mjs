// MOONSKAI RACER v2.2 — 4-Track Photorealistic Circuit Builder
// Norikura Alpine Pass • Mojave Canyon Touge • Redwood Rain Canyon • Tokyo Wangan Expressway
// Deep-carved roadbed + paved shoulder aprons + embankment skirts + apex kerbs + overhead utility lines.
import { createErosionField } from '../engine/native_scene_renderer/erosion.mjs';
import { createConifer } from '../engine/native_scene_renderer/cinematic.mjs';
import { footprintMinimum } from '../engine/native_scene_renderer/surfaces.mjs';
import { createNativeTerrain } from '../engine/native_terrain/index.mjs';
import { createMeshDocument, validateMeshDocument } from '../engine/mesh_authoring/index.mjs';
import { nativeQuaternionFromEuler } from '../engine/native_scene/index.mjs';
import { evaluateMultiplaneLayers } from '../engine/construction_math/index.mjs';

export const TRACK_CONFIGS = {
  norikura: {
    id: 'norikura',
    name: 'NORIKURA ALPINE PASS',
    shortName: 'NORIKURA',
    roadHalfWidth: 7.4,
    defaultWet: false,
    realm: 'alpine',
    sunEl: 36,
    sunAz: -28,
    airDensity: 0.0038,
    clouds: [38, 22, 0.52],
    barrierStyle: 'guardrail',
    laneStyle: 'double-yellow',
    treeCount: 240,
    treeScale: [1.0, 1.85],
    treeColor: '#254230',
    hasLightPoles: false,
    hasUtilityPoles: false,
    hasApexKerbs: true,
    gantryCount: 2,
    terrainAmp: 38,
    rimLift: 46,
    seed: 1973,
    controlPts: [
      [0, 5.0, 225], [96, 7.2, 214], [188, 12.0, 158], [234, 17.5, 68],
      [224, 21.0, -34], [168, 23.0, -134], [84, 20.0, -196], [-18, 16.5, -214],
      [-126, 13.5, -184], [-208, 11.5, -110], [-234, 9.5, -14], [-206, 8.0, 96],
      [-148, 6.8, 178], [-74, 5.6, 218]
    ]
  },
  mojave: {
    id: 'mojave',
    name: 'MOJAVE CANYON TOUGE',
    shortName: 'MOJAVE',
    roadHalfWidth: 7.3,
    defaultWet: false,
    realm: 'dusk',
    sunEl: 34,
    sunAz: -42,
    airDensity: 0.0029,
    clouds: [44, 26, 0.34],
    barrierStyle: 'guardrail',
    laneStyle: 'double-yellow',
    treeCount: 44,
    treeScale: [0.65, 1.15],
    treeColor: '#565c3a',
    hasLightPoles: false,
    hasUtilityPoles: true,
    hasApexKerbs: true,
    gantryCount: 1,
    terrainAmp: 46,
    rimLift: 58,
    seed: 4580,
    controlPts: [
      [0, 6.0, 232], [92, 8.0, 216], [178, 13.5, 164], [228, 18.0, 82],
      [216, 22.0, -18], [156, 25.0, -96], [142, 24.0, -182], [58, 21.0, -222],
      [-48, 17.5, -202], [-152, 15.0, -172], [-226, 12.0, -94], [-218, 10.0, 18],
      [-168, 8.2, 136], [-86, 6.8, 212]
    ]
  },
  redwood: {
    id: 'redwood',
    name: 'REDWOOD RAIN CANYON',
    shortName: 'REDWOOD',
    roadHalfWidth: 7.2,
    defaultWet: true,
    realm: 'dusk',
    sunEl: 12,
    sunAz: -48,
    airDensity: 0.0072,
    clouds: [30, 18, 0.72],
    barrierStyle: 'guardrail',
    laneStyle: 'double-yellow',
    treeCount: 300,
    treeScale: [1.65, 2.95],
    treeColor: '#1b3526',
    hasLightPoles: false,
    hasUtilityPoles: false,
    hasApexKerbs: true,
    gantryCount: 2,
    terrainAmp: 34,
    rimLift: 52,
    seed: 2026,
    controlPts: [
      [0, 4.0, 230], [105, 5.5, 205], [198, 9.5, 132], [228, 13.0, 32],
      [204, 14.5, -58], [148, 13.0, -124], [134, 15.0, -194], [54, 14.0, -224],
      [-54, 11.0, -206], [-164, 9.5, -162], [-224, 8.0, -76], [-212, 7.0, 42],
      [-162, 5.8, 148], [-82, 4.6, 214]
    ]
  },
  wangan: {
    id: 'wangan',
    name: 'TOKYO WANGAN EXPRESSWAY',
    shortName: 'WANGAN',
    roadHalfWidth: 8.6,
    defaultWet: true,
    realm: 'dusk',
    sunEl: 5,
    sunAz: -62,
    airDensity: 0.0085,
    clouds: [26, 16, 0.78],
    barrierStyle: 'jersey',
    laneStyle: 'dashed-3lane',
    treeCount: 100,
    treeScale: [1.1, 1.75],
    treeColor: '#1f3628',
    hasLightPoles: true,
    hasUtilityPoles: false,
    hasApexKerbs: false,
    gantryCount: 4,
    terrainAmp: 14,
    rimLift: 24,
    seed: 3434,
    controlPts: [
      [0, 8.0, 236], [112, 8.4, 224], [210, 9.5, 162], [244, 11.0, 56],
      [234, 11.5, -60], [186, 10.5, -162], [96, 9.2, -218], [-22, 8.5, -228],
      [-138, 8.8, -196], [-220, 9.8, -112], [-242, 10.2, 6], [-214, 9.4, 116],
      [-150, 8.6, 192], [-76, 8.1, 228]
    ]
  }
};

export const ROAD_HALF_WIDTH = 7.4;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [0, 1, 2].map(i =>
    0.5 * (
      (2 * p1[i]) +
      (-p0[i] + p2[i]) * t +
      (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 +
      (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3
    )
  );
}

export function buildTrackSpline(controlPts, sampleCount = 360) {
  const n = controlPts.length;
  const pts = [];
  for (let i = 0; i < sampleCount; i++) {
    const u = (i / sampleCount) * n;
    const idx = Math.floor(u) % n;
    const t = u - Math.floor(u);
    const p0 = controlPts[(idx - 1 + n) % n];
    const p1 = controlPts[idx];
    const p2 = controlPts[(idx + 1) % n];
    const p3 = controlPts[(idx + 2) % n];
    pts.push(catmullRom(p0, p1, p2, p3, t));
  }

  const samples = [];
  let totalLen = 0;
  for (let i = 0; i < sampleCount; i++) {
    const prev = pts[(i - 1 + sampleCount) % sampleCount];
    const cur = pts[i];
    const next = pts[(i + 1) % sampleCount];
    if (i > 0) totalLen += Math.hypot(cur[0] - prev[0], cur[1] - prev[1], cur[2] - prev[2]);
    let tx = next[0] - prev[0], ty = next[1] - prev[1], tz = next[2] - prev[2];
    const tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl; ty /= tl; tz /= tl;
    let rx = -tz, rz = tx;
    const rl = Math.hypot(rx, rz) || 1;
    rx /= rl; rz /= rl;
    const yaw = Math.atan2(-tx, -tz);
    const pitch = Math.asin(Math.max(-0.4, Math.min(0.4, ty)));
    samples.push({ pos: cur, tangent: [tx, ty, tz], right: [rx, 0, rz], yaw, pitch, s: totalLen });
  }
  const lastSeg = Math.hypot(
    pts[0][0] - pts[sampleCount - 1][0],
    pts[0][1] - pts[sampleCount - 1][1],
    pts[0][2] - pts[sampleCount - 1][2]
  );
  totalLen += lastSeg;

  function sampleAtS(sVal) {
    const s = ((sVal % totalLen) + totalLen) % totalLen;
    let lo = 0, hi = sampleCount - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (samples[mid].s <= s) lo = mid; else hi = mid - 1;
    }
    const a = samples[lo];
    const b = samples[(lo + 1) % sampleCount];
    const segLen = lo === sampleCount - 1 ? lastSeg : (b.s - a.s);
    const f = segLen > 1e-4 ? (s - a.s) / segLen : 0;
    const pos = [
      a.pos[0] + (b.pos[0] - a.pos[0]) * f,
      a.pos[1] + (b.pos[1] - a.pos[1]) * f,
      a.pos[2] + (b.pos[2] - a.pos[2]) * f
    ];
    let tx = a.tangent[0] + (b.tangent[0] - a.tangent[0]) * f;
    let ty = a.tangent[1] + (b.tangent[1] - a.tangent[1]) * f;
    let tz = a.tangent[2] + (b.tangent[2] - a.tangent[2]) * f;
    const tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl; ty /= tl; tz /= tl;
    let rx = -tz, rz = tx;
    const rl = Math.hypot(rx, rz) || 1;
    rx /= rl; rz /= rl;
    return {
      pos,
      tangent: [tx, ty, tz],
      right: [rx, 0, rz],
      yaw: Math.atan2(-tx, -tz),
      pitch: Math.asin(Math.max(-0.4, Math.min(0.4, ty))),
      s
    };
  }

  function nearestPoint(x, z, hintIdx = -1) {
    let bestIdx = 0, bestD2 = Infinity;
    if (hintIdx >= 0) {
      for (let d = -26; d <= 26; d++) {
        const i = (hintIdx + d + sampleCount) % sampleCount;
        const p = samples[i].pos;
        const d2 = (x - p[0]) ** 2 + (z - p[2]) ** 2;
        if (d2 < bestD2) { bestD2 = d2; bestIdx = i; }
      }
    }
    if (bestD2 > 420 || hintIdx < 0) {
      for (let i = 0; i < sampleCount; i++) {
        const p = samples[i].pos;
        const d2 = (x - p[0]) ** 2 + (z - p[2]) ** 2;
        if (d2 < bestD2) { bestD2 = d2; bestIdx = i; }
      }
    }
    const sp = samples[bestIdx];
    const dx = x - sp.pos[0], dz = z - sp.pos[2];
    const lateral = dx * sp.right[0] + dz * sp.right[2];
    return { idx: bestIdx, sample: sp, dist: Math.sqrt(bestD2), lateral, y: sp.pos[1], right: sp.right, tangent: sp.tangent };
  }

  return { samples, totalLen, sampleAtS, nearestPoint };
}

function makeEmptyMesh(name, materials) {
  const m = createMeshDocument('empty');
  m.name = name;
  m.materials = materials.map(mat => ({
    name: mat.name || 'Mat',
    color: mat.color || '#ffffff',
    metallic: mat.metallic ?? 0.1,
    roughness: mat.roughness ?? 0.6,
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

function buildRoadAsphaltMesh(spline, roadHW) {
  const m = makeEmptyMesh('HighwayAsphalt', [
    { name: 'Asphalt', color: '#ffffff', metallic: 0.05, roughness: 0.62, smooth: true }
  ]);
  const N = spline.samples.length;
  for (let i = 0; i < N; i++) {
    const sp = spline.samples[i];
    const [px, py, pz] = sp.pos;
    const [rx, , rz] = sp.right;
    m.vertices.push(
      [px - rx * roadHW, py + 0.02, pz - rz * roadHW],
      [px + rx * roadHW, py + 0.02, pz + rz * roadHW]
    );
  }
  for (let i = 0; i < N; i++) {
    const ni = (i + 1) % N;
    const i0 = i * 2, i1 = i0 + 1;
    const n0 = ni * 2, n1 = n0 + 1;
    m.faces.push({ v: [i0, i1, n1, n0], m: 0 });
  }
  validateMeshDocument(m);
  return m;
}

function buildRoadApronAndMarkingsMesh(spline, cfg) {
  const isMojave = cfg.id === 'mojave';
  const m = makeEmptyMesh('RoadApronAndMarkings', [
    { name: 'ShoulderConcrete', color: isMojave ? '#6f6254' : '#454a52', metallic: 0.04, roughness: 0.86, smooth: true },
    { name: 'EmbankmentGravel', color: isMojave ? '#8a7054' : '#3b3c3a', metallic: 0.02, roughness: 0.94, smooth: true },
    { name: 'YellowLine',       color: '#f5be2e', emissive: '#4a3606', metallic: 0.02, roughness: 0.58, smooth: false },
    { name: 'WhiteLine',        color: '#eff4fa', emissive: '#2c3440', metallic: 0.02, roughness: 0.58, smooth: false },
    { name: 'KerbRed',          color: '#de2a2a', emissive: '#380a0a', metallic: 0.04, roughness: 0.56, smooth: false }
  ]);
  const N = spline.samples.length;
  const hw = cfg.roadHalfWidth;

  function addRibbon(latA, latB, yOffA, yOffB, matIdx, dashed = false) {
    if (!dashed) {
      const base = m.vertices.length;
      for (let i = 0; i < N; i++) {
        const sp = spline.samples[i];
        const [px, py, pz] = sp.pos;
        const [rx, , rz] = sp.right;
        m.vertices.push(
          [px + rx * latA, py + yOffA, pz + rz * latA],
          [px + rx * latB, py + yOffB, pz + rz * latB]
        );
      }
      for (let i = 0; i < N; i++) {
        const ni = (i + 1) % N;
        const a0 = base + i * 2, b0 = a0 + 1;
        const a1 = base + ni * 2, b1 = a1 + 1;
        m.faces.push({ v: [a0, b0, b1, a1], m: matIdx });
      }
    } else {
      for (let i = 0; i < N; i++) {
        if ((i % 5) >= 2) continue;
        const ni = (i + 1) % N;
        const s0 = spline.samples[i], s1 = spline.samples[ni];
        const b = m.vertices.length;
        m.vertices.push(
          [s0.pos[0] + s0.right[0] * latA, s0.pos[1] + yOffA, s0.pos[2] + s0.right[2] * latA],
          [s0.pos[0] + s0.right[0] * latB, s0.pos[1] + yOffB, s0.pos[2] + s0.right[2] * latB],
          [s1.pos[0] + s1.right[0] * latB, s1.pos[1] + yOffB, s1.pos[2] + s1.right[2] * latB],
          [s1.pos[0] + s1.right[0] * latA, s1.pos[1] + yOffA, s1.pos[2] + s1.right[2] * latA]
        );
        m.faces.push({ v: [b, b + 1, b + 2, b + 3], m: matIdx });
      }
    }
  }

  addRibbon(-(hw + 2.4), -hw, 0.01, 0.01, 0);
  addRibbon(hw, hw + 2.4, 0.01, 0.01, 0);
  addRibbon(-(hw + 5.2), -(hw + 2.4), -2.85, 0.01, 1);
  addRibbon(hw + 2.4, hw + 5.2, 0.01, -2.85, 1);

  if (cfg.laneStyle === 'dashed-3lane') {
    const laneOff = hw * 0.34;
    addRibbon(-laneOff - 0.11, -laneOff + 0.11, 0.048, 0.048, 3, true);
    addRibbon( laneOff - 0.11,  laneOff + 0.11, 0.048, 0.048, 3, true);
  } else {
    addRibbon(-0.22, -0.07, 0.048, 0.048, 2, false);
    addRibbon( 0.07,  0.22, 0.048, 0.048, 2, false);
  }
  addRibbon(-(hw - 0.38), -(hw - 0.16), 0.048, 0.048, 3, false);
  addRibbon( (hw - 0.16),  (hw - 0.38), 0.048, 0.048, 3, false);

  // Red & white painted racing apex kerbs on tight curves (inspired by LaFerrari / Carrera GT clips!)
  if (cfg.hasApexKerbs) {
    for (let i = 0; i < N; i++) {
      const prev = spline.samples[(i - 4 + N) % N];
      const cur = spline.samples[i];
      const next = spline.samples[(i + 4) % N];
      const cross = (cur.tangent[0] - prev.tangent[0]) * (next.tangent[2] - cur.tangent[2]) -
                    (cur.tangent[2] - prev.tangent[2]) * (next.tangent[0] - cur.tangent[0]);
      if (Math.abs(cross) > 0.00055) {
        const s1 = spline.samples[(i + 1) % N];
        const innerSide = cross > 0 ? -1 : 1;
        const latA = innerSide * (hw - 0.12);
        const latB = innerSide * (hw + 0.62);
        const b = m.vertices.length;
        const matIdx = i % 2 === 0 ? 4 : 3;
        m.vertices.push(
          [cur.pos[0] + cur.right[0] * latA, cur.pos[1] + 0.055, cur.pos[2] + cur.right[2] * latA],
          [cur.pos[0] + cur.right[0] * latB, cur.pos[1] + 0.095, cur.pos[2] + cur.right[2] * latB],
          [s1.pos[0]  + s1.right[0]  * latB, s1.pos[1]  + 0.095, s1.pos[2]  + s1.right[2]  * latB],
          [s1.pos[0]  + s1.right[0]  * latA, s1.pos[1]  + 0.055, s1.pos[2]  + s1.right[2]  * latA]
        );
        m.faces.push({ v: innerSide > 0 ? [b, b + 1, b + 2, b + 3] : [b, b + 3, b + 2, b + 1], m: matIdx });
      }
    }
  }

  validateMeshDocument(m);
  return m;
}

function buildBarrierMesh(spline, cfg) {
  const isJersey = cfg.barrierStyle === 'jersey';
  const m = makeEmptyMesh('HighwayBarriers', isJersey
    ? [
        { name: 'JerseyConcrete', color: '#8a9199', metallic: 0.05, roughness: 0.80, smooth: false },
        { name: 'ReflectStrip',   color: '#ff9624', emissive: '#e87410', metallic: 0.1, roughness: 0.25 }
      ]
    : [
        { name: 'SteelWBeam', color: '#c4cdd8', metallic: 0.72, roughness: 0.30, smooth: false },
        { name: 'SteelPost',  color: '#6b7582', metallic: 0.65, roughness: 0.42, smooth: false }
      ]
  );

  const N = spline.samples.length;
  const off = cfg.roadHalfWidth + 1.05;
  const railH = isJersey ? 1.08 : 0.78;
  const railBot = isJersey ? -0.15 : 0.36;
  const railW = isJersey ? 0.46 : 0.18;

  for (const side of [-1, 1]) {
    const base = m.vertices.length;
    for (let i = 0; i < N; i++) {
      const sp = spline.samples[i];
      const cx = sp.pos[0] + sp.right[0] * side * off;
      const cy = sp.pos[1];
      const cz = sp.pos[2] + sp.right[2] * side * off;
      const ix = -sp.right[0] * side * (railW * 0.5);
      const iz = -sp.right[2] * side * (railW * 0.5);
      m.vertices.push(
        [cx + ix, cy + railBot, cz + iz],
        [cx - ix, cy + railBot, cz - iz],
        [cx - ix, cy + railH,   cz - iz],
        [cx + ix, cy + railH,   cz + iz]
      );
    }
    for (let i = 0; i < N; i++) {
      const ni = (i + 1) % N;
      const r0 = base + i * 4, r1 = base + ni * 4;
      for (let k = 0; k < 4; k++) {
        const nk = (k + 1) % 4;
        if (side > 0) m.faces.push({ v: [r0 + k, r0 + nk, r1 + nk, r1 + k], m: 0 });
        else m.faces.push({ v: [r0 + k, r1 + k, r1 + nk, r0 + nk], m: 0 });
      }
    }
  }
  validateMeshDocument(m);
  return m;
}

function buildGantryMesh(roadHW) {
  const span = roadHW * 2 + 4.4;
  const half = span * 0.5;
  const truss = makeEmptyMesh('GantryTruss', [
    { name: 'Steel', color: '#8d99a8', metallic: 0.78, roughness: 0.34 },
    { name: 'SignGreen', color: '#0d6840', metallic: 0.12, roughness: 0.42 },
    { name: 'SignBorder', color: '#e6eff8', emissive: '#88b4cc', metallic: 0.15, roughness: 0.3 }
  ]);
  addBox(truss, -half, 3.8, 0, 0.48, 7.8, 0.48, 0);
  addBox(truss,  half, 3.8, 0, 0.48, 7.8, 0.48, 0);
  addBox(truss, 0, 7.2, 0, span + 0.6, 0.44, 0.44, 0);
  addBox(truss, 0, 6.2, 0, span + 0.6, 0.28, 0.28, 0);
  addBox(truss, 0, 6.65, 0.28, Math.min(11.5, span * 0.68), 1.95, 0.12, 1);
  addBox(truss, 0, 7.56, 0.35, Math.min(11.5, span * 0.68), 0.10, 0.05, 2);
  addBox(truss, 0, 5.74, 0.35, Math.min(11.5, span * 0.68), 0.10, 0.05, 2);
  validateMeshDocument(truss);
  return truss;
}

function buildLightPoleMesh() {
  const m = makeEmptyMesh('ExpresswayLightPole', [
    { name: 'PoleSteel', color: '#788494', metallic: 0.78, roughness: 0.34 },
    { name: 'WarmLamp',  color: '#ffdd99', emissive: '#ffcc66', metallic: 0.1, roughness: 0.15 }
  ]);
  addBox(m, 0, 4.4, 0, 0.24, 9.0, 0.24, 0);
  addBox(m, -1.6, 8.7, 0, 3.4, 0.18, 0.18, 0);
  addBox(m, -2.9, 8.54, 0, 0.85, 0.14, 0.38, 1);
  validateMeshDocument(m);
  return m;
}

/**
 * Wooden Mojave Canyon T-Crossarm Utility Pole + Ceramic Insulators (from 458 & LaFerrari canyon clips).
 */
function buildUtilityPoleMesh() {
  const m = makeEmptyMesh('CanyonUtilityPole', [
    { name: 'CedarWood', color: '#584434', metallic: 0.04, roughness: 0.88 },
    { name: 'Insulator', color: '#c4d4de', metallic: 0.25, roughness: 0.30 }
  ]);
  addBox(m, 0, 4.8, 0, 0.28, 10.2, 0.28, 0);
  addBox(m, 0, 9.2, 0, 2.75, 0.18, 0.18, 0);
  addBox(m, 0, 8.3, 0, 1.80, 0.14, 0.14, 0);
  for (const ix of [-1.15, 0, 1.15]) addBox(m, ix, 9.38, 0, 0.12, 0.22, 0.12, 1);
  validateMeshDocument(m);
  return m;
}

/**
 * Sweeps sagging dark overhead power cables between Mojave Canyon utility poles.
 */
function buildPowerLinesMesh(spline, cfg, poleCount) {
  const m = makeEmptyMesh('CanyonPowerLines', [
    { name: 'CableBlack', color: '#14171c', metallic: 0.15, roughness: 0.5 }
  ]);
  const off = cfg.roadHalfWidth + 2.45;
  const side = -1;
  const wireOffsets = [-1.15, 1.15];
  for (const wOff of wireOffsets) {
    for (let i = 0; i < poleCount; i++) {
      const s0 = (i / poleCount) * spline.totalLen;
      const s1 = ((i + 1) / poleCount) * spline.totalLen;
      const segs = 5;
      for (let k = 0; k < segs; k++) {
        const f0 = k / segs, f1 = (k + 1) / segs;
        const p0 = spline.sampleAtS(s0 + (s1 - s0) * f0);
        const p1 = spline.sampleAtS(s0 + (s1 - s0) * f1);
        const sag0 = Math.sin(f0 * Math.PI) * 0.72;
        const sag1 = Math.sin(f1 * Math.PI) * 0.72;
        const lat = side * off + wOff;
        const x0 = p0.pos[0] + p0.right[0] * lat, y0 = p0.pos[1] + 9.42 - sag0, z0 = p0.pos[2] + p0.right[2] * lat;
        const x1 = p1.pos[0] + p1.right[0] * lat, y1 = p1.pos[1] + 9.42 - sag1, z1 = p1.pos[2] + p1.right[2] * lat;
        const b = m.vertices.length;
        const w = 0.045;
        m.vertices.push(
          [x0, y0 - w, z0], [x0, y0 + w, z0],
          [x1, y1 + w, z1], [x1, y1 - w, z1]
        );
        m.faces.push({ v: [b, b + 1, b + 2, b + 3], m: 0 });
        m.faces.push({ v: [b + 3, b + 2, b + 1, b], m: 0 });
      }
    }
  }
  validateMeshDocument(m);
  return m;
}

function buildChevronMesh() {
  const m = makeEmptyMesh('ChevronSign', [
    { name: 'Post',   color: '#6e7884', metallic: 0.65, roughness: 0.4 },
    { name: 'Yellow', color: '#f5c418', emissive: '#382a02', metallic: 0.05, roughness: 0.38 },
    { name: 'Black',  color: '#14171c', metallic: 0.1, roughness: 0.5 }
  ]);
  addBox(m, 0, 0.95, 0, 0.10, 1.9, 0.10, 0);
  addBox(m, 0, 1.68, 0.06, 0.98, 0.98, 0.06, 1);
  addBox(m, 0.10, 1.84, 0.10, 0.52, 0.14, 0.04, 2);
  addBox(m, 0.10, 1.52, 0.10, 0.52, 0.14, 0.04, 2);
  validateMeshDocument(m);
  return m;
}

function buildReflectorPostMesh() {
  const m = makeEmptyMesh('ReflectorPost', [
    { name: 'WhitePost', color: '#e6edf4', metallic: 0.1, roughness: 0.4 },
    { name: 'AmberRefl', color: '#ff9618', emissive: '#ff7a00', metallic: 0.2, roughness: 0.18 }
  ]);
  addBox(m, 0, 0.48, 0, 0.13, 0.96, 0.13, 0);
  addBox(m, 0, 0.78, 0, 0.15, 0.18, 0.15, 1);
  validateMeshDocument(m);
  return m;
}

export function applyPullCopyTrackFurniture(graph, spline, cfg) {
  const stats = { attempts: 0, duplicates: 0, fallbacks: 0, total: 0 };
  const off = cfg.roadHalfWidth + 1.55;
  const count = 14;
  for (let i = 1; i < count; i++) {
    stats.attempts++;
    const s = (i / count) * spline.totalLen;
    const sp = spline.sampleAtS(s);
    const side = i % 2 === 0 ? 1 : -1;
    const px = sp.pos[0] + sp.right[0] * side * off;
    const py = sp.pos[1];
    const pz = sp.pos[2] + sp.right[2] * side * off;
    try {
      graph.apply([{
        type: 'duplicateNode',
        sourceId: 'reflector-seed',
        id: `reflector-pc-${i}`,
        name: `Reflector PullCopy ${i}`,
        transform: {
          position: [px, py, pz],
          rotation: nativeQuaternionFromEuler(0, sp.yaw, 0),
          scale: [1, 1, 1]
        }
      }]);
      stats.duplicates++;
      stats.total++;
    } catch {
      graph.apply([{
        type: 'addNode',
        node: {
          id: `reflector-pc-${i}`,
          name: `Reflector ${i}`,
          meshId: 'reflector',
          visible: true,
          parentId: null,
          transform: { position: [px, py, pz], rotation: nativeQuaternionFromEuler(0, sp.yaw, 0), scale: [1, 1, 1] }
        }
      }]);
      stats.fallbacks++;
      stats.total++;
    }
  }
  return stats;
}

export function buildTrackWorld(scene, trackId = 'norikura', compact = false) {
  const cfg = TRACK_CONFIGS[trackId] || TRACK_CONFIGS.norikura;
  const spline = buildTrackSpline(cfg.controlPts, 360);
  const put = (id, mesh) => scene.meshes.push({ id, mesh });
  const add = (id, meshId, position, rotation = [0, 0, 0, 1], scale = [1, 1, 1]) => {
    scene.nodes.push({ id, name: id, meshId, visible: true, parentId: null, transform: { position, rotation, scale } });
  };

  const field = createErosionField({ half: 430, seed: cfg.seed, amplitude: cfg.terrainAmp, size: 129, iterations: 22 });
  const corridorClear = cfg.roadHalfWidth + 7.5;
  const heightFn = (x, z) => {
    const near = spline.nearestPoint(x, z);
    const roadDist = near.dist;
    const roadY = near.y;
    const r = Math.hypot(x, z);
    const rimLift = Math.max(0, (r - 245) / 145) ** 1.55 * cfg.rimLift;
    const valleyDrop = Math.max(0, (120 - r) / 120) * -10;
    const naturalY = field.heightAt(x, z) * 0.85 + rimLift + valleyDrop + 5.0;
    if (roadDist <= corridorClear) return roadY - 2.6;
    const blend = Math.max(0, Math.min(1, (roadDist - corridorClear) / 26.0));
    const smooth = blend * blend * (3 - 2 * blend);
    return (roadY - 2.6) * (1 - smooth) + naturalY * smooth;
  };

  const terrain = createNativeTerrain({ height: heightFn, cells: compact ? 80 : 120, half: 425 });
  put('land', terrain.mesh);
  add('alpine-terrain', 'land', [0, 0, 0]);

  const roadMesh = buildRoadAsphaltMesh(spline, cfg.roadHalfWidth);
  put('road', roadMesh);
  put('road-wet', roadMesh);
  add('alpine-road', 'road', [0, 0, 0]);
  scene.nodes.push({
    id: 'alpine-road-wet', name: 'alpine-road-wet', meshId: 'road-wet', visible: false, parentId: null,
    transform: { position: [0, 0, 0], rotation: [0, 0, 0, 1], scale: [1, 1, 1] }
  });

  put('apron', buildRoadApronAndMarkingsMesh(spline, cfg));
  add('highway-apron', 'apron', [0, 0, 0]);

  put('guardrail', buildBarrierMesh(spline, cfg));
  add('alpine-guardrail', 'guardrail', [0, 0, 0]);

  put('gantry', buildGantryMesh(cfg.roadHalfWidth));
  for (let gi = 0; gi < cfg.gantryCount; gi++) {
    const sp = spline.sampleAtS((gi / cfg.gantryCount) * spline.totalLen + 8);
    add(`gantry-${gi}`, 'gantry', [sp.pos[0], sp.pos[1], sp.pos[2]], nativeQuaternionFromEuler(0, sp.yaw, 0));
  }

  const streetLightPositions = [];
  if (cfg.hasLightPoles) {
    put('lightpole', buildLightPoleMesh());
    const poleCount = compact ? 20 : 32;
    const poleOff = cfg.roadHalfWidth + 1.55;
    for (let i = 0; i < poleCount; i++) {
      const sp = spline.sampleAtS((i / poleCount) * spline.totalLen);
      const px = sp.pos[0] + sp.right[0] * poleOff;
      const py = sp.pos[1];
      const pz = sp.pos[2] + sp.right[2] * poleOff;
      add(`pole-${i}`, 'lightpole', [px, py, pz], nativeQuaternionFromEuler(0, sp.yaw, 0));
      streetLightPositions.push([
        sp.pos[0] + sp.right[0] * (poleOff - 2.9),
        py + 8.3,
        sp.pos[2] + sp.right[2] * (poleOff - 2.9),
        22
      ]);
    }
  }

  // Mojave Canyon Wooden Utility Poles + Overhead Power Lines
  if (cfg.hasUtilityPoles) {
    const poleCount = compact ? 22 : 34;
    const poleOff = -(cfg.roadHalfWidth + 2.45);
    put('upole', buildUtilityPoleMesh());
    for (let i = 0; i < poleCount; i++) {
      const sp = spline.sampleAtS((i / poleCount) * spline.totalLen);
      add(`upole-${i}`, 'upole',
        [sp.pos[0] + sp.right[0] * poleOff, sp.pos[1] - 0.5, sp.pos[2] + sp.right[2] * poleOff],
        nativeQuaternionFromEuler(0, sp.yaw, 0));
    }
    put('powerlines', buildPowerLinesMesh(spline, cfg, poleCount));
    add('canyon-powerlines', 'powerlines', [0, 0, 0]);
  }

  put('chevron', buildChevronMesh());
  let chevronCount = 0;
  for (let i = 0; i < spline.samples.length; i += 8) {
    const prev = spline.samples[(i - 4 + spline.samples.length) % spline.samples.length];
    const cur = spline.samples[i];
    const next = spline.samples[(i + 4) % spline.samples.length];
    const cross = (cur.tangent[0] - prev.tangent[0]) * (next.tangent[2] - cur.tangent[2]) -
                  (cur.tangent[2] - prev.tangent[2]) * (next.tangent[0] - cur.tangent[0]);
    if (Math.abs(cross) > 0.0007) {
      const side = cross > 0 ? 1 : -1;
      const off = cfg.roadHalfWidth + 1.95;
      add(
        `chevron-${chevronCount++}`,
        'chevron',
        [cur.pos[0] + cur.right[0] * side * off, cur.pos[1], cur.pos[2] + cur.right[2] * side * off],
        nativeQuaternionFromEuler(0, cur.yaw + (side > 0 ? -0.45 : 0.45), 0)
      );
    }
  }

  put('reflector', buildReflectorPostMesh());
  const sp0 = spline.sampleAtS(16);
  add(
    'reflector-seed',
    'reflector',
    [sp0.pos[0] + sp0.right[0] * (cfg.roadHalfWidth + 1.55), sp0.pos[1], sp0.pos[2] + sp0.right[2] * (cfg.roadHalfWidth + 1.55)],
    nativeQuaternionFromEuler(0, sp0.yaw, 0)
  );

  const foliageIds = [];
  for (let v = 0; v < 3; v++) {
    const id = `pine-${v}`;
    put(id, createConifer({ seed: cfg.seed + v * 17, layers: compact ? 7 : 9, color: cfg.treeColor, trunk: '#3a291e', compact }));
    foliageIds.push(id);
  }

  let rng = cfg.seed * 7919;
  const rand = () => { rng = (rng * 16807) % 2147483647; return (rng - 1) / 2147483646; };
  const targetTrees = compact ? Math.round(cfg.treeCount * 0.65) : cfg.treeCount;
  const minClear = cfg.roadHalfWidth + 10.5;
  let treeCount = 0;
  for (let attempt = 0; attempt < 2600 && treeCount < targetTrees; attempt++) {
    const x = (rand() - 0.5) * 740;
    const z = (rand() - 0.5) * 740;
    const near = spline.nearestPoint(x, z);
    if (near.dist < minClear || near.dist > 155) continue;
    const baseY = footprintMinimum(heightFn, x, z, 2.2, 0.25);
    if (baseY > 36) continue;
    const s = cfg.treeScale[0] + rand() * (cfg.treeScale[1] - cfg.treeScale[0]);
    add(
      `tree-${treeCount}`,
      foliageIds[treeCount % foliageIds.length],
      [x, baseY, z],
      nativeQuaternionFromEuler(0, rand() * Math.PI * 2, 0),
      [s * (0.85 + rand() * 0.25), s * (1.05 + rand() * 0.45), s * (0.85 + rand() * 0.25)]
    );
    treeCount++;
  }

  const multiplane = evaluateMultiplaneLayers([
    { id: 'foreground-forest', depth: 1.0, offset: [0, 0] },
    { id: 'mid-alpine-ridge',  depth: 0.45, offset: [0, 4] },
    { id: 'distant-peaks',     depth: 0.16, offset: [0, 14] }
  ], { camera: [0, 0], focus: 1 });

  return {
    cfg,
    spline,
    heightFn,
    foliageIds,
    treeCount,
    chevronCount,
    streetLightPositions,
    multiplaneLayers: multiplane.length
  };
}
