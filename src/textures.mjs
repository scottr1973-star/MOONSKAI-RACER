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
      // High-frequency deterministic stone aggregate hash (true 2026 tarmac micro-grain)
      const h1 = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const grain = (h1 - Math.floor(h1)) - 0.5;
      const h2 = Math.sin((x >> 1) * 39.346 + (y >> 1) * 11.135) * 24634.6345;
      const pebble = (h2 - Math.floor(h2)) - 0.5;
      const puddle = wet
        ? Math.max(0, Math.min(1,
            (Math.sin(u * Math.PI * 2) * Math.cos(v * Math.PI * 2) * 0.5 + 0.5) * 0.58 +
            (Math.sin((u + v) * Math.PI * 4) * 0.5 + 0.5) * 0.34))
        : 0;
      // Dual rubber tire-wear polishing tracks
      const laneWear = Math.exp(-Math.pow((u - 0.28) * 7.5, 2)) + Math.exp(-Math.pow((u - 0.72) * 7.5, 2));
      const trackWear = Math.min(1, laneWear * 0.65);
      const base = (wet ? 18 + nVal * 15 : 28 + nVal * 20) + grain * 15 + pebble * 11 - trackWear * 7;

      const idx = (y * W + x) * 4;
      d[idx] = Math.max(0, Math.min(255, base * 0.96));
      d[idx + 1] = Math.max(0, Math.min(255, base * 0.98));
      d[idx + 2] = Math.max(0, Math.min(255, base * 1.03));
      d[idx + 3] = 255;

      const rough = wet
        ? Math.round((0.06 + (1 - puddle) * 0.26) * 255)
        : Math.round((0.62 - trackWear * 0.18 + grain * 0.09 + nVal * 0.08) * 255);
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
    tile: 0.42,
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
      // Authentic 2x2 motorsport twill carbon weave (sleek dark graphite, zero blotchiness)
      const twill = ((x + y) & 7) < 4 ? 1.0 : 0.78;
      const micro = (((x >> 1) ^ (y >> 1)) & 1) ? 1.06 : 0.95;
      const shade = Math.max(14, Math.min(34, Math.round((21 + fVal * 16) * twill * micro)));
      const idx = (y * W + x) * 4;
      pixels[idx] = shade;
      pixels[idx + 1] = Math.round(shade * 1.06);
      pixels[idx + 2] = Math.round(shade * 1.18);
      pixels[idx + 3] = 255;

      const hVal = Math.max(0, Math.min(255, Math.round((0.5 + fVal * 2.5) * 255)));
      surf[idx] = hVal;
      surf[idx + 1] = Math.round((twill > 0.85 ? 0.18 : 0.28) * 255);
      surf[idx + 2] = 240;
      surf[idx + 3] = 255;

      pbr[idx] = Math.round(128 + (nm.pixels[gi] - 128) * 0.35);
      pbr[idx + 1] = Math.round(128 + (nm.pixels[gi + 1] - 128) * 0.35);
      pbr[idx + 2] = 74;
      pbr[idx + 3] = 240;
    }
  }

  return {
    width: W,
    height: H,
    pixels,
    surface: surf,
    pbr,
    mode: 'world',
    tile: 5.5,
    relief: 0.002
  };
}

/**
 * Loads a real photographic PBR texture (JPEG/PNG) and computes matching Sobel normal,
 * roughness, height, and AO channels directly for Moonstone cinematic.mjs projectedTextures.
 */
export async function loadPhotoPbrTexture(url, { mode = 'ground', tile = 0.28, relief = 0.018, wet = false, darken = 1.0 } = {}) {
  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = url;
  });
  const W = 512, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, W, H);
  const raw = ctx.getImageData(0, 0, W, H).data;
  const pixels = new Uint8Array(W * H * 4);
  const lum = new Float32Array(W * H);
  for (let i = 0, p = 0; i < raw.length; i += 4, p++) {
    const r = Math.min(255, Math.round(raw[i] * darken));
    const g = Math.min(255, Math.round(raw[i + 1] * darken));
    const b = Math.min(255, Math.round(raw[i + 2] * darken));
    pixels[i] = r; pixels[i + 1] = g; pixels[i + 2] = b; pixels[i + 3] = 255;
    lum[p] = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
  }
  const surface = new Uint8Array(W * H * 4);
  const pbr = new Uint8Array(W * H * 4);
  const strength = wet ? 1.4 : 2.8;
  for (let y = 0; y < H; y++) {
    const ym = (y - 1 + H) & 511, yp = (y + 1) & 511;
    for (let x = 0; x < W; x++) {
      const xm = (x - 1 + W) & 511, xp = (x + 1) & 511;
      const hC = lum[y * W + x];
      const dx = (lum[y * W + xp] - lum[y * W + xm]) * strength;
      const dy = (lum[yp * W + x] - lum[ym * W + x]) * strength;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const nx = Math.max(0, Math.min(255, Math.round((-dx * inv * 0.5 + 0.5) * 255)));
      const ny = Math.max(0, Math.min(255, Math.round((-dy * inv * 0.5 + 0.5) * 255)));
      const u = x / 511, v = y / 511;
      const puddle = wet ? Math.max(0, Math.min(1, (Math.sin(u * Math.PI * 2) * Math.cos(v * Math.PI * 2) * 0.5 + 0.5) * 0.6 + 0.25)) : 0;
      const idx = (y * W + x) * 4;
      const rough = wet
        ? Math.round((0.08 + (1 - puddle) * 0.26) * 255)
        : Math.round((0.58 + (1 - hC) * 0.28) * 255);
      const ao = Math.round((0.72 + hC * 0.28) * 255);
      surface[idx] = Math.round(hC * 255);
      surface[idx + 1] = Math.max(16, Math.min(255, rough));
      surface[idx + 2] = ao;
      surface[idx + 3] = 255;
      pbr[idx] = wet ? Math.round(128 + (nx - 128) * (1 - puddle * 0.65)) : nx;
      pbr[idx + 1] = wet ? Math.round(128 + (ny - 128) * (1 - puddle * 0.65)) : ny;
      pbr[idx + 2] = wet ? Math.round(puddle * 42) : 6;
      pbr[idx + 3] = ao;
    }
  }
  return { width: W, height: H, pixels, surface, pbr, mode, tile, relief };
}
