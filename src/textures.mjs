// Moonskai Apex: Alpine Pass — PBR Texture Synthesis (Pixel Intelligence + Official Moonskai Labs Crest)
import {
  proceduralSurface,
  pixelHeightField,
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
 * (proceduralSurface + pixelHeightField + pixelNormalMap) composited with crisp
 * painted alpine road markings (double-yellow center, white shoulder lines, tire wear).
 */
export function buildRoadTextures(wet = false) {
  const W = 512, H = 512;

  // 1. Use Moonstone pixel_intelligence for micro-aggregate asphalt grain & normal/height maps
  const { field: heightField, normal: normalMap } = proceduralSurface({
    width: 128, height: 128, seed: wet ? 709 : 419, wavelength: 18, amplitude: 0.04, grain: 0.09, strength: wet ? 1.15 : 2.1
  });

  // 2. Paint high-res 512x512 road albedo with realistic markings & wear tracks
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');

  ctx.fillStyle = wet ? '#1c2026' : '#2a2e34';
  ctx.fillRect(0, 0, W, H);

  // Subtle aggregate noise & longitudinal tire-polish tracks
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
      // Seamless world-tiled aggregate + organic puddle sheen patches in wet mode
      const puddle = wet
        ? Math.max(0, Math.min(1,
            (Math.sin(u * Math.PI * 2) * Math.cos(v * Math.PI * 2) * 0.5 + 0.5) * 0.55 +
            (Math.sin((u + v) * Math.PI * 4) * 0.5 + 0.5) * 0.35))
        : 0;
      const trackWear = 0.25 * (Math.sin(u * Math.PI * 2) * 0.5 + 0.5);
      let base = wet ? 24 + nVal * 18 : 38 + nVal * 22;

      const idx = (y * W + x) * 4;
      d[idx] = Math.max(0, Math.min(255, base * 0.97));
      d[idx + 1] = Math.max(0, Math.min(255, base * 0.99));
      d[idx + 2] = Math.max(0, Math.min(255, base * 1.04));
      d[idx + 3] = 255;

      // surface RGBA: [height, roughness, ao, depth]
      const rough = wet
        ? Math.round((0.12 + (1 - puddle) * 0.32) * 255)
        : Math.round((0.68 - trackWear * 0.14 + nVal * 0.12) * 255);
      const ao = Math.round((0.78 + nVal * 0.22) * 255);
      surf[idx] = hVal;
      surf[idx + 1] = Math.max(18, Math.min(255, rough));
      surf[idx + 2] = ao;
      surf[idx + 3] = 255;

      // pbr RGBA: [normalX, normalY, metalness, ao]
      pbr[idx] = wet ? Math.round(128 + (nx - 128) * (1 - puddle * 0.7)) : nx;
      pbr[idx + 1] = wet ? Math.round(128 + (ny - 128) * (1 - puddle * 0.7)) : ny;
      pbr[idx + 2] = wet ? Math.round(puddle * 42) : 6;
      pbr[idx + 3] = ao;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Seamless dark asphalt aggregate (continuous 3D lane lines are rendered in track.mjs)

  return {
    width: W,
    height: H,
    pixels: canvasToRgba(c),
    surface: surf,
    pbr,
    mode: 'ground',
    tile: 0.16,
    relief: wet ? 0.008 : 0.016
  };
}

/**
 * Loads the official Moonskai Labs octagonal crest image (assets/moonskai_logo.jpg)
 * and composites it onto the forged carbon rear wing + livery + highway gantry textures.
 */
export async function loadImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export function buildWingLiveryTexture(logoImg) {
  const W = 512, H = 256;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');

  // Forged carbon fiber dark woven base
  ctx.fillStyle = '#14171c';
  ctx.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 8) {
    for (let x = 0; x < W; x += 8) {
      ctx.fillStyle = ((x + y) & 8) ? '#1c2128' : '#0f1217';
      ctx.fillRect(x, y, 7, 7);
    }
  }

  // Sleek cyan racing accent trim along wing leading/trailing edge
  ctx.fillStyle = '#2de2ff';
  ctx.fillRect(0, 10, W, 5);
  ctx.fillRect(0, H - 15, W, 5);

  // Official Moonskai Labs octagonal crest on left & right of wing
  if (logoImg) {
    // Crop the octagonal crest from the upper-center of the official logo image
    const sx = logoImg.width * 0.27;
    const sy = logoImg.height * 0.19;
    const sw = logoImg.width * 0.46;
    const sh = logoImg.height * 0.42;
    ctx.drawImage(logoImg, sx, sy, sw, sh, 20, 68, 92, 92);
    ctx.drawImage(logoImg, sx, sy, sw, sh, W - 112, 68, 92, 92);
  }

  // Bold crisp white "MOONSKAI LABS" across the carbon rear wing
  ctx.fillStyle = '#f2f7ff';
  ctx.font = '900 36px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MOONSKAI LABS', W * 0.5, H * 0.48);

  ctx.fillStyle = '#4ee8ff';
  ctx.font = '700 16px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('ML-01  •  MOONSTONE NATIVE', W * 0.5, H * 0.68);

  const surf = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H * 4; i += 4) {
    surf[i] = 128; surf[i + 1] = 48; surf[i + 2] = 240; surf[i + 3] = 255;
  }
  return { width: W, height: H, pixels: canvasToRgba(c), surface: surf, mode: 'uv', tile: 1, relief: 0 };
}

export function buildGantrySignTexture(logoImg) {
  const W = 512, H = 192;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');

  // Authentic reflective highway green sign board
  ctx.fillStyle = '#0e5b38';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#eef5f0';
  ctx.lineWidth = 7;
  ctx.strokeRect(10, 10, W - 20, H - 20);

  if (logoImg) {
    const sx = logoImg.width * 0.27;
    const sy = logoImg.height * 0.19;
    const sw = logoImg.width * 0.46;
    const sh = logoImg.height * 0.42;
    ctx.drawImage(logoImg, sx, sy, sw, sh, 26, 44, 98, 98);
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('NORIKURA ALPINE PASS', 142, 72);

  ctx.fillStyle = '#d4f7e4';
  ctx.font = '700 22px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('MOONSKAI LABS PROVING GROUND  •  2.1 KM', 142, 114);

  ctx.fillStyle = '#ffda44';
  ctx.font = '800 18px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('▼  FAST LANE                         HAIRPIN AHEAD  ▼', 142, 154);

  return { width: W, height: H, pixels: canvasToRgba(c), mode: 'uv', tile: 1, relief: 0 };
}

export function buildChevronSignTexture() {
  const W = 128, H = 128;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f2c318';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#141619';
  ctx.beginPath();
  ctx.moveTo(26, 12); ctx.lineTo(66, 12); ctx.lineTo(108, 64); ctx.lineTo(66, 116); ctx.lineTo(26, 116); ctx.lineTo(68, 64);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#141619';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, W - 8, H - 8);
  return { width: W, height: H, pixels: canvasToRgba(c), mode: 'uv', tile: 1, relief: 0 };
}
