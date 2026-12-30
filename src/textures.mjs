// MOONSKAI RACER v2.3 — PBR Texture Synthesis (Moonstone pixel_intelligence + surface_authoring)
import {
  proceduralSurface,
  pixelNormalMap
} from '../engine/pixel_intelligence/index.mjs';
import { encodeSurfacePNG } from '../engine/surface_authoring/index.mjs';

export function makeTinySurfacePng() {
  const px = new Uint8Array([255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255]);
  return encodeSurfacePNG(2, 2, px);
}

function canvasToRgba(canvas) {
  const ctx = canvas.getContext('2d');
  return new Uint8Array(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
}

/**
 * Generates PBR highway asphalt textures using Moonstone pixel_intelligence
 * (proceduralSurface + height/normal maps) with realistic tire polish and rain puddles.
 */
export function buildRoadTextures(wet = false) {
  const W = 512, H = 512;

  const { field: heightField, normal: normalMap } = proceduralSurface({
    width: 128, height: 128, seed: wet ? 709 : 419, wavelength: 16, amplitude: 0.045, grain: 0.11, strength: wet ? 1.25 : 2.35
  });

  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');

  ctx.fillStyle = wet ? '#1a1e24' : '#262a31';
  ctx.fillRect(0, 0, W, H);

  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  const surf = new Uint8Array(W * H * 4);
  const pbr = new Uint8Array(W * H * 4);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const gx = (x >> 2) & 127;
      const gy = (y >> 2) & 127;
      const gi = (gy * 128 + gx) * 4;
      const fVal = heightField.values[gy * 128 + gx];
      const nVal = Math.max(0, Math.min(1, 0.5 + fVal * 8.0));
      const hVal = Math.round(nVal * 255);
      const nx = normalMap.pixels[gi];
      const ny = normalMap.pixels[gi + 1];

      const u = x / (W - 1);
      const v = y / (H - 1);
      const puddle = wet
        ? Math.max(0, Math.min(1,
            (Math.sin(u * Math.PI * 2) * Math.cos(v * Math.PI * 2) * 0.5 + 0.5) * 0.55 +
            (Math.sin((u + v) * Math.PI * 4) * 0.5 + 0.5) * 0.35))
        : 0;
      const trackWear = 0.28 * (Math.sin(u * Math.PI * 2) * 0.5 + 0.5);
      const base = wet ? 22 + nVal * 18 : 34 + nVal * 23;

      const idx = (y * W + x) * 4;
      d[idx] = Math.max(0, Math.min(255, base * 0.97));
      d[idx + 1] = Math.max(0, Math.min(255, base * 0.99));
      d[idx + 2] = Math.max(0, Math.min(255, base * 1.04));
      d[idx + 3] = 255;

      const rough = wet
        ? Math.round((0.10 + (1 - puddle) * 0.30) * 255)
        : Math.round((0.66 - trackWear * 0.14 + nVal * 0.12) * 255);
      const ao = Math.round((0.76 + nVal * 0.24) * 255);
      surf[idx] = hVal;
      surf[idx + 1] = Math.max(16, Math.min(255, rough));
      surf[idx + 2] = ao;
      surf[idx + 3] = 255;

      pbr[idx] = wet ? Math.round(128 + (nx - 128) * (1 - puddle * 0.72)) : nx;
      pbr[idx + 1] = wet ? Math.round(128 + (ny - 128) * (1 - puddle * 0.72)) : ny;
      pbr[idx + 2] = wet ? Math.round(puddle * 48) : 8;
      pbr[idx + 3] = ao;
    }
  }
  ctx.putImageData(img, 0, 0);

  return {
    width: W,
    height: H,
    pixels: canvasToRgba(c),
    surface: surf,
    pbr,
    mode: 'ground',
    tile: 0.16,
    relief: wet ? 0.008 : 0.018
  };
}

/**
 * Generates Moonstone pixel_intelligence Forged Carbon Fiber weave PBR texture
 * (world-projected micro-weave with normal & roughness detail for aero/wing parts).
 */
export function buildForgedCarbonTexture() {
  const W = 256, H = 256;
  const { field: hf, normal: nm } = proceduralSurface({
    width: 128, height: 128, seed: 913, wavelength: 10, amplitude: 0.03, grain: 0.14, strength: 1.8
  });

  const pixels = new Uint8Array(W * H * 4);
  const surf = new Uint8Array(W * H * 4);
  const pbr = new Uint8Array(W * H * 4);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const gx = (x >> 1) & 127;
      const gy = (y >> 1) & 127;
      const gi = (gy * 128 + gx) * 4;
      const fVal = hf.values[gy * 128 + gx];
      const weave = (((x >> 2) + (y >> 2)) & 1) ? 1.0 : 0.72;
      const diag = (((x + y) >> 1) & 3) === 0 ? 1.12 : 0.94;
      const shade = Math.max(12, Math.min(58, Math.round((22 + fVal * 70) * weave * diag)));
      const idx = (y * W + x) * 4;
      pixels[idx] = shade;
      pixels[idx + 1] = Math.round(shade * 1.08);
      pixels[idx + 2] = Math.round(shade * 1.24);
      pixels[idx + 3] = 255;

      const hVal = Math.max(0, Math.min(255, Math.round((0.5 + fVal * 6) * 255)));
      surf[idx] = hVal;
      surf[idx + 1] = Math.round((weave > 0.8 ? 0.22 : 0.34) * 255);
      surf[idx + 2] = 235;
      surf[idx + 3] = 255;

      pbr[idx] = nm.pixels[gi];
      pbr[idx + 1] = nm.pixels[gi + 1];
      pbr[idx + 2] = 92;
      pbr[idx + 3] = 235;
    }
  }

  return {
    width: W,
    height: H,
    pixels,
    surface: surf,
    pbr,
    mode: 'world',
    tile: 2.8,
    relief: 0.004
  };
}
