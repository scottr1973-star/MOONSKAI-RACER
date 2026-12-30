# Moonstone Native Engine — Production Stress-Test & Engineering Handoff Log

**Test Title:** MOONSKAI RACER v1.1 (`MOONSKAI-RACER`)  
**Engine Baseline Tested:** `MOONSKAI-GAME-EDITOR` `v1.16.0-rc.4` (Build 18 Moonstone)  
**Target Architecture:** 100% Standalone Native WebGL2 PWA — **ZERO Three.js**, zero runtime npm dependencies  
**Verification Environment:** Headless Chromium WebGL2 (`ANGLE / SwiftShader`, `1280x720`) + Node.js v18 runtime checks  

---

## 1. Executive Verdict

**Moonstone Native WebGL2 can already build and ship a complete, playable 3D racing game with zero Three.js.**  
`MOONSKAI RACER` boots with **0 JavaScript exceptions**, **0 WebGL errors (`gl.getError() === 0`)**, renders **34k–42.5k triangles/frame** with volumetric clouds, atmospheric scattering, eroded snow-capped mountains, PBR `paint` clearcoat + `alloy` + `terrain` presets, dynamic vehicle lights, shadows, wind-animated conifers, Pull Copy track furniture, and instant Dry Alpine ↔ Wet Dusk tarmac switching.

Below are the exact Moonstone subsystems verified in production and the **6 real engineering gaps/friction points** discovered during integration so the engine team can harden Build 19+.

---

## 2. Moonstone Subsystems Verified Live

| Subsystem | Module Path | How Exercised in `MOONSKAI-RACER` | Status |
|---|---|---|---|
| **Cinematic WebGL2 Renderer** | `engine/native_scene_renderer/cinematic.mjs` | 6-stage pipeline: shadows, volumetric clouds, atmospheric scattering, ACES + bloom, realm LUTs (`alpine`/`dusk`), dynamic point lights, speed-reactive motion blur, baked terrain probe | **PASS** (`webglError: 0`) |
| **Native Scene Graph** | `engine/native_scene/index.mjs` | `createNativeSceneDocument`, `createNativeSceneGraph`, `nativeQuaternionFromEuler`, live per-frame node transforms (car, 4 rotating/steering wheels, 6 traffic cars, dynamic nitro flames) | **PASS** |
| **Erosion & Terrain** | `engine/native_scene_renderer/erosion.mjs`, `engine/native_terrain/index.mjs` | `createErosionField` (129×129, 24 iterations) + `createNativeTerrain` (112×112 cells, 840m alpine basin) with road-corridor carving | **PASS** |
| **Surface Presets & Grounding** | `engine/native_scene_renderer/surfaces.mjs` | `paint` clearcoat (ML-01 sapphire body + traffic), `alloy` (guardrails, wheels, exhaust), `terrain` (alpine slopes), `footprintMinimum` (conifer grounding) | **PASS** |
| **Procedural Foliage** | `engine/native_scene_renderer/cinematic.mjs` | `createConifer` instanced across 220+ alpine pines with live shader wind sway (`foliage: foliageIds`) | **PASS** |
| **Mesh Authoring & Validator** | `engine/mesh_authoring/index.mjs` | `createMeshDocument`, `validateMeshDocument` on multi-station lofted ML-01 hypercar, swept 1.85 km highway ribbon, 3D lane lines, guardrails, gantries, traffic | **PASS** (strict manifold check caught winding bugs early) |
| **Pixel Intelligence** | `engine/pixel_intelligence/index.mjs` | `proceduralSurface` generating procedural asphalt heightfield + normal maps packed into Moonstone `surface` & `pbr` Uint8Array textures | **PASS** |
| **Pull Copy Parametric Duplication** | `engine/native_scene_renderer/pull_copy.mjs` | `applyPullCopyTrackFurniture` generating 12 highway reflector post assemblies along track curvature | **PASS** (`pullCopyCount: 12`) |
| **Multiplane Horizon Math** | `engine/construction_math/index.mjs` | `evaluateMultiplaneLayers` (3 parallax depth bands driving horizon telemetry) | **PASS** (`multiplaneLayers: 3`) |

### Live Headless Chromium Telemetry (`index.html?qa=1`)
- **Initial Boot:** `triangles: 42555`, `trees: 220`, `chevrons: 25`, `pullCopyCount: 12`, `multiplaneLayers: 3`, `webglError: 0`
- **Alpine Sun Chase (177 km/h):** `triangles: 39925`, `webglError: 0`, `0` console errors
- **Alpine Sun Nitro (187 km/h):** `triangles: 33377`, `webglError: 0`, `0` console errors
- **Wet Dusk Low Cam (160 km/h):** `triangles: 34139`, `webglError: 0`, `0` console errors

---

## 3. Real Engineering Issues & Recommendations for the Moonstone Team

### Issue 1 — `validateMeshSurface` Blocks Continuous Spline & Decal UVs (High Priority)
- **Where:** `engine/surface_authoring/index.mjs` (`validateMeshSurface`)
- **Observed Behavior:** The validator enforces that every face's UV coordinates stay strictly inside its own isolated grid cell (`cell(s.size, mesh.faces.length, i)`). While ideal for per-face studio painting, it rejects any mesh with continuous UV mapping (such as a swept highway road ribbon with lane markings, or a single-sheet sponsor livery/logo decal on a rear wing, gantry sign, or chevron board).
- **Workaround Used in Game:** Removed `mesh.surface` from road/wing/sign meshes, switched road asphalt to `projectedTextures` with `mode: 'ground'`, and built continuous 3D double-yellow centerlines and white shoulder lines as flush geometry.
- **Recommended Fix:** Add an optional `uvMode: 'continuous' | 'atlas'` property to `moonskai.mesh.v1` `surface` (default `'atlas'` for backward compatibility) so continuous spline UVs and single-image decal quads pass `validateMeshDocument` and upload cleanly to `mode: 'uv'`.

### Issue 2 — `projectedTextures` Lacks a True Triplanar Mode & Undocumented Mode Enum (Medium Priority)
- **Where:** `engine/native_scene_renderer/cinematic.mjs:313`
- **Observed Behavior:** `createCinematicRenderer` validates `t.mode` against `['world', 'uv', 'sky', 'ground']` and throws a generic `Error: Invalid projected texture: <id>` without stating which field failed or which modes are valid.
- **Recommended Fix:**
  1. Include the specific failing field and allowed enum values in the error message (e.g., `Invalid projected texture "road": mode "triplanar" must be one of world|uv|sky|ground`).
  2. Add a `'triplanar'` projection mode for steep cliffs, tunnels, and vertical architecture where `'ground'` (XZ) stretches.

### Issue 3 — Node 18 Compatibility Breaks CLI & 1 Engine Test (Medium Priority)
- **Where:**
  - `tools/asset-cli.mjs:1` imports `openAsBlob` from `node:fs` (requires Node 19.8+ / 20+).
  - `engine/tests/mesh-authoring.mjs:52` uses `Array.prototype.with()` (requires Node 20+).
- **Observed Behavior:** Running engine tests on Node 18 LTS passes 39/42 suites, with failures isolated to Node 20-only APIs.
- **Recommended Fix:** Replace `arr.with(i, v)` with a shallow copy (`const copy = arr.slice(); copy[i] = v;`) and guard `openAsBlob` with a `fs.readFileSync` + `new Blob([buf])` fallback so CI/build pipelines on Node 18 LTS work out of the box.

### Issue 4 — Hidden Transitive Dependencies When Extracting Standalone Native Games (Medium Priority)
- **Where:** `engine/native_scene_renderer/cinematic.mjs`
- **Observed Behavior:** Exporting a zero-Three.js game runtime requires copying not only `native_scene`, `native_scene_renderer`, `native_terrain`, and `mesh_authoring`, but also undocumented transitive imports `engine/environment/webgl.mjs` and `engine/signals/index.mjs`.
- **Recommended Fix:** Provide a single `tools/export-native-runtime.mjs` bundler/copier (or `package.json` export map) that resolves the exact minimal runtime closure for standalone games, guaranteeing zero editor UI/gizmo leakage into shipped game repos.

### Issue 5 — `pixel_intelligence.proceduralSurface` API Signature & Return Shape (Low Priority)
- **Where:** `engine/pixel_intelligence/index.mjs`
- **Observed Behavior:** `proceduralSurface` expects a single options object `{ width, height, seed, wavelength, amplitude, grain, stamps, strength }` and returns `{ field, normal }` directly (not a `PixelImage` instance).
- **Recommended Fix:** Add JSDoc / TypeScript `.d.ts` signatures on all public `engine/*` entrypoints so game builders and AI agents do not have to inspect minified/compact source to discover parameter shapes.

### Issue 6 — Terrain Surface Preset Visual Crease Lines on Steep Alpine Slopes (Low Priority)
- **Where:** `engine/native_scene_renderer/cinematic.mjs` (`terrain` preset / erosion field shading)
- **Observed Behavior:** On steep snow-capped slopes (`amplitude: 36`, `cells: 112`), visible dark contour/voronoi-like crease lines appear across large mountain faces.
- **Recommended Fix:** Smooth normal interpolation across coarse terrain quads and add optional slope-based rock/snow triplanar micro-detail blending in the `terrain` shader preset to eliminate faceting lines on tall peaks.

---

### Issue 7 — Video-to-Image / Background Removal Tooling Gap (High Priority for Asset Pipeline)
- **Where:** `engine/engines/asset_library/capture.mjs` & `engine/docs/CAPTURE-INTEGRATION.md`
- **Observed Behavior:** Audited the Capture V3 integration in `MOONSKAI-GAME-EDITOR` v1.16.0-rc.4. `readCapture()` lazily reads binary `.mscapture` (`MSCAPBIN`) containers to extract original embedded `image`/`audio`/`video` files, and Studio's **Topology Wrap → Trace cutout** allows manual outline masking on opaque still images. However, there is **no automated video-frame extractor or video background-removal / sprite-cutout tool** in the current editor/engine codebase (Section 4 of `CAPTURE-INTEGRATION.md` also confirms automated segmentation and LiDAR/depth acquisition are not yet implemented).
- **Recommended Fix:** Add a `tools/video-frame-extract.mjs` / Capture V3 frame-grab + alpha-matting pipeline that extracts keyframes from `.mp4`/`.webm` clips and runs background matting so car skins, road textures, and roadside props can be pulled straight from reference videos into `moonskai.mesh.v1` / Asset Library.

---

## 4. Suggested Next Engine Milestones for Racing & Open-World Titles

1. **Continuous UV & Decal Quad Support** (Issue 1) — unlocks crisp sponsor logos (like the Moonskai Labs crest on car hoods, doors, wings, and overhead highway gantries) and road lane markings via textures.
2. **Screen-Space Reflections (SSR) or Planar Puddle Mirror Pass** — `cinematic.mjs` already allocates `mirrorTexture`; exposing a simple `wetRoadReflection: true` option on ground planes would push wet dusk/night tarmac to full AAA Forza/NFS levels.
3. **Skidmark / Tire-Smoke Ribbon & Particle Instancer** — lightweight instanced alpha-blended billboard/ribbon pass for drift smoke, rain spray, and glowing exhaust sparks.
4. **Native `.glb` / glTF 2.0 Mesh Importer** — allowing sculpted external Blender/asset-library car bodies to load directly into `moonskai.mesh.v1` with zero Three.js.
