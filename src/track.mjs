// Moonskai Apex: Alpine Pass — Eroded Alpine Mountain Circuit, Swept Highway, Pull Copy Dressing & Multiplane Horizon
import { createErosionField } from '../engine/native_scene_renderer/erosion.mjs';
import { createConifer } from '../engine/native_scene_renderer/cinematic.mjs';
import { footprintMinimum } from '../engine/native_scene_renderer/surfaces.mjs';
import { createNativeTerrain } from '../engine/native_terrain/index.mjs';
import { createMeshDocument, validateMeshDocument } from '../engine/mesh_authoring/index.mjs';
import { nativeQuaternionFromEuler } from '../engine/native_scene/index.mjs';
import { evaluateMultiplaneLayers } from '../engine/construction_math/index.mjs';
import { makeTinySurfacePng } from './textures.mjs';

export const ROAD_HALF_WIDTH = 6.2;

// Closed Alpine Mountain Pass control points [x, y_elev, z] (~1.85 km sweeping circuit)
const CONTROL_PTS = [
  [0, 4.0, 220],
  [95, 6.5, 210],
  [185, 11.0, 155],
  [235, 16.5, 65],
  [215, 21.0, -45],
  [145, 24.5, -145],
  [45, 26.0, -210],
  [-65, 22.5, -220],
  [-165, 17.5, -175],
  [-225, 12.5, -85],
  [-205, 8.5, 20],
  [-130, 5.5, 95],
  [-155, 6.0, 175],
  [-85, 4.5, 220]
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
    0.5 * ((2 * p1[2]) + (-p0[2] + p2[2]) * t + (2 * p0[2] - 5 * p1[2] + 4 * p2[2] - p3[2]) * t2 + (-p0[2] + 3 * p1[2] - 3 * p2[2] + p3[2]) * t3)
  ];
}

export function buildTrackSpline(samples = 360) {
  const n = CONTROL_PTS.length;
  const pts = [];
  for (let i = 0; i < samples; i++) {
    const u = (i / samples) * n;
    const idx = Math.floor(u) % n;
    const t = u - Math.floor(u);
    const p0 = CONTROL_PTS[(idx - 1 + n) % n];
    const p1 = CONTROL_PTS[idx];
    const p2 = CONTROL_PTS[(idx + 1) % n];
    const p3 = CONTROL_PTS[(idx + 2) % n];
    pts.push(catmullRom(p0, p1, p2, p3, t));
  }

  // Compute cumulative arc length, tangent, right vector, and curvature
  const sArr = [0];
  const tangents = [];
  const rights = [];
  const curvatures = [];
  let totalLen = 0;

  for (let i = 0; i < samples; i++) {
    const prev = pts[(i - 1 + samples) % samples];
    const cur = pts[i];
    const next = pts[(i + 1) % samples];
    if (i > 0) {
      totalLen += Math.hypot(cur[0] - prev[0], cur[1] - prev[1], cur[2] - prev[2]);
      sArr.push(totalLen);
    }
    const tx = next[0] - prev[0], ty = next[1] - prev[1], tz = next[2] - prev[2];
    const tl = Math.hypot(tx, ty, tz) || 1;
    const T = [tx / tl, ty / tl, tz / tl];
    // Right vector = cross(T, up[0,1,0]) -> [-tz, 0, tx] normalized
    const rl = Math.hypot(T[0], T[2]) || 1;
    const R = [-T[2] / rl, 0, T[0] / rl];
    tangents.push(T);
    rights.push(R);

    // Curvature sign for chevron signs & banking
    const ax = cur[0] - prev[0], az = cur[2] - prev[2];
    const bx = next[0] - cur[0], bz = next[2] - cur[2];
    const crossY = ax * bz - az * bx;
    const al = Math.hypot(ax, az) || 1, bl = Math.hypot(bx, bz) || 1;
    curvatures.push(crossY / (al * bl));
  }
  const lastGap = Math.hypot(pts[0][0] - pts[samples - 1][0], pts[0][1] - pts[samples - 1][1], pts[0][2] - pts[samples - 1][2]);
  totalLen += lastGap;

  function sampleAtS(sRaw) {
    const s = ((sRaw % totalLen) + totalLen) % totalLen;
    let lo = 0, hi = samples - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (sArr[mid] <= s) lo = mid; else hi = mid - 1;
    }
    const i0 = lo;
    const i1 = (lo + 1) % samples;
    const segLen = i1 === 0 ? lastGap : (sArr[i1] - sArr[i0]);
    const frac = segLen > 1e-5 ? (s - sArr[i0]) / segLen : 0;
    const p0 = pts[i0], p1 = pts[i1];
    const t0 = tangents[i0], t1 = tangents[i1];
    const r0 = rights[i0], r1 = rights[i1];
    const pos = [
      p0[0] + (p1[0] - p0[0]) * frac,
      p0[1] + (p1[1] - p0[1]) * frac,
      p0[2] + (p1[2] - p0[2]) * frac
    ];
    const tx = t0[0] + (t1[0] - t0[0]) * frac;
    const ty = t0[1] + (t1[1] - t0[1]) * frac;
    const tz = t0[2] + (t1[2] - t0[2]) * frac;
    const tl = Math.hypot(tx, ty, tz) || 1;
    const rx = r0[0] + (r1[0] - r0[0]) * frac;
    const rz = r0[2] + (r1[2] - r0[2]) * frac;
    const rl = Math.hypot(rx, rz) || 1;
    const yaw = Math.atan2(-tx / tl, -tz / tl); // -Z forward convention
    return {
      s,
      pos,
      tangent: [tx / tl, ty / tl, tz / tl],
      right: [rx / rl, 0, rz / rl],
      yaw,
      pitch: Math.asin(Math.max(-0.4, Math.min(0.4, ty / tl))),
      curvature: curvatures[i0]
    };
  }

  function nearestPoint(x, z, hintIdx = -1) {
    let bestI = 0, bestD2 = Infinity;
    const start = hintIdx >= 0 ? hintIdx - 18 : 0;
    const count = hintIdx >= 0 ? 37 : samples;
    for (let k = 0; k < count; k++) {
      const i = ((start + k) % samples + samples) % samples;
      const dx = x - pts[i][0], dz = z - pts[i][2];
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) { bestD2 = d2; bestI = i; }
    }
    const p = pts[bestI];
    const R = rights[bestI];
    const T = tangents[bestI];
    const dx = x - p[0], dz = z - p[2];
    const lateral = dx * R[0] + dz * R[2];
    const along = dx * T[0] + dz * T[2];
    const s = ((sArr[bestI] + along) % totalLen + totalLen) % totalLen;
    return { idx: bestI, s, dist: Math.sqrt(bestD2), lateral, y: p[1], tangent: T, right: R };
  }

  return { pts, sArr, tangents, rights, curvatures, totalLen, samples, sampleAtS, nearestPoint };
}

function makeSimpleMesh(name, materials) {
  const m = createMeshDocument('empty');
  m.name = name;
  m.materials = materials;
  return m;
}

function pushBox(m, cx, cy, cz, sx, sy, sz, mat = 0) {
  const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5, b = m.vertices.length;
  m.vertices.push(
    [cx - hx, cy - hy, cz - hz], [cx + hx, cy - hy, cz - hz],
    [cx + hx, cy + hy, cz - hz], [cx - hx, cy + hy, cz - hz],
    [cx - hx, cy - hy, cz + hz], [cx + hx, cy - hy, cz + hz],
    [cx + hx, cy + hy, cz + hz], [cx - hx, cy + hy, cz + hz]
  );
  m.faces.push(
    { v: [b + 3, b + 2, b + 1, b + 0], m: mat }, { v: [b + 4, b + 5, b + 6, b + 7], m: mat },
    { v: [b + 0, b + 1, b + 5, b + 4], m: mat }, { v: [b + 3, b + 7, b + 6, b + 2], m: mat },
    { v: [b + 0, b + 4, b + 7, b + 3], m: mat }, { v: [b + 1, b + 2, b + 6, b + 5], m: mat }
  );
}

/**
 * Builds the swept 3D highway ribbon mesh with custom road-following UVs.
 */
function buildRoadRibbonMesh(spline) {
  const m = makeSimpleMesh('AlpineHighway', [
    { name: 'Asphalt', color: '#383d46', metallic: 0.08, roughness: 0.52, emissive: '#000000', smooth: true },
    { name: 'DoubleYellow', color: '#f5bf28', metallic: 0.04, roughness: 0.45, emissive: '#3a2b04', smooth: false },
    { name: 'WhiteLine', color: '#eef3f8', metallic: 0.04, roughness: 0.45, emissive: '#222830', smooth: false }
  ]);
  const N = spline.samples;
  const hw = ROAD_HALF_WIDTH + 0.55;

  // Main asphalt deck
  for (let i = 0; i < N; i++) {
    const p = spline.pts[i], R = spline.rights[i];
    const y = p[1] + 0.08;
    m.vertices.push(
      [p[0] - R[0] * hw, y, p[2] - R[2] * hw],
      [p[0] + R[0] * hw, y, p[2] + R[2] * hw]
    );
  }
  for (let i = 0; i < N; i++) {
    const i1 = (i + 1) % N;
    const l0 = i * 2, r0 = l0 + 1, l1 = i1 * 2, r1 = l1 + 1;
    m.faces.push({ v: [l0, r0, r1, l1], m: 0 });
  }

  // Crisp continuous road-following stripes (double-yellow center + white outer edges)
  const addStripe = (offset, halfW, matIdx) => {
    const base = m.vertices.length;
    for (let i = 0; i < N; i++) {
      const p = spline.pts[i], R = spline.rights[i];
      const y = p[1] + 0.105;
      m.vertices.push(
        [p[0] + R[0] * (offset - halfW), y, p[2] + R[2] * (offset - halfW)],
        [p[0] + R[0] * (offset + halfW), y, p[2] + R[2] * (offset + halfW)]
      );
    }
    for (let i = 0; i < N; i++) {
      const i1 = (i + 1) % N;
      const l0 = base + i * 2, r0 = l0 + 1, l1 = base + i1 * 2, r1 = l1 + 1;
      m.faces.push({ v: [l0, r0, r1, l1], m: matIdx });
    }
  };
  addStripe(-0.14, 0.075, 1);
  addStripe( 0.14, 0.075, 1);
  addStripe(-(ROAD_HALF_WIDTH - 0.32), 0.10, 2);
  addStripe( (ROAD_HALF_WIDTH - 0.32), 0.10, 2);

  validateMeshDocument(m);
  return m;
}

/**
 * Builds the continuous galvanized steel W-beam guardrail mesh along both road shoulders.
 */
function buildGuardrailMesh(spline) {
  const m = makeSimpleMesh('Guardrails', [
    { name: 'GalvanizedSteel', color: '#c4cdd6', metallic: 0.78, roughness: 0.34, emissive: '#000000', smooth: false }
  ]);
  const N = spline.samples;
  const offset = ROAD_HALF_WIDTH + 0.85;
  for (const side of [-1, 1]) {
    const base = m.vertices.length;
    for (let i = 0; i < N; i++) {
      const p = spline.pts[i], R = spline.rights[i];
      const gx = p[0] + R[0] * offset * side;
      const gz = p[2] + R[2] * offset * side;
      m.vertices.push([gx, p[1] + 0.42, gz], [gx, p[1] + 0.82, gz]);
    }
    for (let i = 0; i < N; i++) {
      const i1 = (i + 1) % N;
      const b0 = base + i * 2, t0 = b0 + 1;
      const b1 = base + i1 * 2, t1 = b1 + 1;
      if (side > 0) m.faces.push({ v: [b0, b1, t1, t0], m: 0 });
      else m.faces.push({ v: [b0, t0, t1, b1], m: 0 });
    }
  }
  validateMeshDocument(m);
  return m;
}

function buildReflectorPostMesh() {
  const m = makeSimpleMesh('ReflectorPost', [
    { name: 'PostWhite', color: '#e6edf4', metallic: 0.1, roughness: 0.45, emissive: '#000000', smooth: false },
    { name: 'ReflectorOrange', color: '#ff5220', metallic: 0.1, roughness: 0.2, emissive: '#ff3a10', smooth: false }
  ]);
  pushBox(m, 0, 0.50, 0, 0.10, 1.0, 0.10, 0);
  pushBox(m, 0, 0.82, 0, 0.12, 0.18, 0.12, 1);
  validateMeshDocument(m);
  return m;
}

function buildChevronSignMesh() {
  const m = makeSimpleMesh('ChevronSign', [
    { name: 'ChevronFace', color: '#ffffff', metallic: 0.1, roughness: 0.35, emissive: '#2a2200', smooth: false }
  ]);
  pushBox(m, 0, 1.35, 0, 0.88, 0.88, 0.06, 0);

  validateMeshDocument(m);
  return m;
}

function buildGantryMesh() {
  const m = makeSimpleMesh('HighwayGantryFrame', [
    { name: 'SteelTruss', color: '#7d8896', metallic: 0.72, roughness: 0.38, emissive: '#000000', smooth: false }
  ]);
  pushBox(m, -7.8, 3.8, 0, 0.45, 7.6, 0.45, 0);
  pushBox(m, 7.8, 3.8, 0, 0.45, 7.6, 0.45, 0);
  pushBox(m, 0, 7.35, 0, 16.0, 0.45, 0.45, 0);
  validateMeshDocument(m);

  const board = makeSimpleMesh('HighwayGantryBoard', [
    { name: 'SignBoard', color: '#ffffff', metallic: 0.12, roughness: 0.32, emissive: '#062614', smooth: false }
  ]);
  pushBox(board, 0, 6.95, 0.28, 9.6, 2.4, 0.12, 0);

  validateMeshDocument(board);
  return { frame: m, board };
}

/**
 * Builds the complete Alpine Pass environment, eroded mountain terrain, swept highway,
 * Pull Copy reflector assemblies, chevron signs, gantries, conifers, and multiplane horizon peaks.
 */
export function buildAlpineWorld(scene, compact = false) {
  const spline = buildTrackSpline(340);
  const put = (id, mesh) => scene.meshes.push({ id, mesh });
  const add = (id, meshId, position, rotation = [0, 0, 0, 1], scale = [1, 1, 1]) => {
    scene.nodes.push({ id, name: id, meshId, visible: true, parentId: null, transform: { position, rotation, scale } });
  };

  // 1. Eroded Alpine Mountain Range (createErosionField + createNativeTerrain)
  const field = createErosionField({ half: 430, seed: 1973, amplitude: 36, size: 129, iterations: 24 });
  const heightFn = (x, z) => {
    const near = spline.nearestPoint(x, z);
    const roadDist = near.dist;
    const roadY = near.y;
    // Outer ring rises into dramatic jagged snow-capped alpine peaks (30m - 68m)
    const r = Math.hypot(x, z);
    const rimLift = Math.max(0, (r - 235) / 145) ** 1.55 * 44;
    const valleyDrop = Math.max(0, (125 - r) / 125) * -10;
    const naturalY = field.heightAt(x, z) * 0.85 + rimLift + valleyDrop + 6.0;
    // Smoothly carve the road corridor so asphalt sits flush on the mountain pass
    const blend = Math.max(0, Math.min(1, (roadDist - (ROAD_HALF_WIDTH + 1.8)) / 24.0));
    const smooth = blend * blend * (3 - 2 * blend);
    return (roadY - 0.10) * (1 - smooth) + naturalY * smooth;
  };

  const terrain = createNativeTerrain({ height: heightFn, cells: compact ? 76 : 112, half: 420 });
  put('land', terrain.mesh);
  add('alpine-terrain', 'land', [0, 0, 0]);

  // 2. Swept Alpine Highway Ribbon & Continuous Guardrails
  put('road', buildRoadRibbonMesh(spline));
  add('alpine-road', 'road', [0, 0, 0]);

  put('guardrail', buildGuardrailMesh(spline));
  add('alpine-guardrail', 'guardrail', [0, 0, 0]);

  // 3. Highway Gantries (start/finish + mid-pass)
  const gantry = buildGantryMesh();
  put('gantry-frame', gantry.frame);
  put('gantry-board', gantry.board);
  for (const [idx, sFrac] of [[0, 0.015], [1, 0.48]]) {
    const sample = spline.sampleAtS(spline.totalLen * sFrac);
    const q = nativeQuaternionFromEuler(0, sample.yaw, 0);
    add('gantry-f-' + idx, 'gantry-frame', [sample.pos[0], sample.pos[1], sample.pos[2]], q);
    add('gantry-b-' + idx, 'gantry-board', [sample.pos[0], sample.pos[1], sample.pos[2]], q);
  }

  // 4. Hairpin Chevron Warning Signs (placed automatically on sharpest curves!)
  put('chevron', buildChevronSignMesh());
  let chevIdx = 0;
  for (let i = 0; i < spline.samples; i += 6) {
    if (Math.abs(spline.curvatures[i]) > 0.022) {
      const p = spline.pts[i], R = spline.rights[i], T = spline.tangents[i];
      const side = spline.curvatures[i] > 0 ? -1 : 1; // outer edge of curve
      const cx = p[0] + R[0] * (ROAD_HALF_WIDTH + 1.35) * side;
      const cz = p[2] + R[2] * (ROAD_HALF_WIDTH + 1.35) * side;
      const yaw = Math.atan2(-T[0], -T[2]);
      add('chev-' + (chevIdx++), 'chevron', [cx, p[1], cz], nativeQuaternionFromEuler(0, yaw, 0));
    }
  }

  // 5. Reflector Post seed node (expanded with genuine Moonstone `pullCopy` after graph creation!)
  put('reflector', buildReflectorPostMesh());
  const startS = spline.sampleAtS(spline.totalLen * 0.005);
  add('reflector-seed-l', 'reflector', [
    startS.pos[0] - startS.right[0] * (ROAD_HALF_WIDTH + 1.05),
    startS.pos[1],
    startS.pos[2] - startS.right[2] * (ROAD_HALF_WIDTH + 1.05)
  ]);

  // 6. Procedural Wind-Animated Alpine Conifers (createConifer + footprintMinimum)
  const pineColors = ['#18372c', '#294c34', '#39522e', '#1f3e32'];
  const foliageIds = [];
  for (let k = 0; k < 4; k++) {
    put('pine' + k, createConifer({ seed: 71 + k * 13, color: pineColors[k], layers: 9 + (k % 3) }));
    put('pine-far' + k, createConifer({ seed: 71 + k * 13, color: pineColors[k], compact: true }));
    foliageIds.push('pine' + k, 'pine-far' + k);
  }
  const rng = i => ((Math.sin(i * 127.1 + 311.7) * 43758.5453) % 1 + 1) % 1;
  const treeCount = compact ? 220 : 480;
  let placed = 0;
  for (let i = 0; i < treeCount * 2 && placed < treeCount; i++) {
    const x = (rng(i * 3 + 1) * 2 - 1) * 355;
    const z = (rng(i * 3 + 2) * 2 - 1) * 355;
    const near = spline.nearestPoint(x, z);
    if (near.dist < ROAD_HALF_WIDTH + 5.5) continue;
    const s = 0.85 + rng(i * 3 + 3) * 1.15;
    const y = terrain.heightAt(x, z);
    if (y === null || y < 1.0 || y > 31.0) continue; // stay below snowline!
    const fy = footprintMinimum(terrain.heightAt, x, z, 0.45 * s);
    const meshId = (compact || placed > 160 ? 'pine-far' : 'pine') + (placed % 4);
    add('tree-' + placed, meshId, [x, fy, z], [0, 0, 0, 1], [s, s * 1.18, s]);
    placed++;
  }

  // 7. Disney-style Multiplane Layer Evaluation (used for horizon ridge verification & telemetry)
  const multiplane = evaluateMultiplaneLayers([
    { id: 'near-pines', depth: 45, parallax: 0.85 },
    { id: 'mid-alpine-ridge', depth: 240, parallax: 0.45 },
    { id: 'far-snow-peaks', depth: 410, parallax: 0.18 }
  ], [0, 12, 220]);

  return { spline, terrain, foliageIds, treeCount: placed, chevronCount: chevIdx, multiplane };
}

/**
 * Applies genuine Moonstone `pullCopy` graph operations to lay out reflector posts along the straight.
 */
export function applyPullCopyTrackFurniture(graph, spline) {
  const s0 = spline.sampleAtS(spline.totalLen * 0.005);
  const stepDist = 14.0;
  const step = [s0.tangent[0] * stepDist, s0.tangent[1] * stepDist, s0.tangent[2] * stepDist];
  try {
    graph.apply([
      { type: 'pullCopy', id: 'reflector-seed-l', prefix: 'pc-refl-l', count: 12, step }
    ]);
    return 12;
  } catch (e) {
    console.warn('PullCopy fallback:', e.message);
    return 0;
  }
}
