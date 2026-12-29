import * as THREE from 'three';

function createSeededRandom(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export interface FurTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

const furCache = new Map<string, FurTextureSet>();

export function getFurTextures(
  baseHex: string,
  darkHex: string,
  bellyHex: string,
  maxAnisotropy: number,
): FurTextureSet {
  const key = `${baseHex}_${darkHex}_${bellyHex}`;
  const cached = furCache.get(key);
  if (cached) return cached;

  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  // Base warm gradient from back (darker) to flanks/belly (warmer)
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, darkHex);
  grad.addColorStop(0.35, baseHex);
  grad.addColorStop(0.75, baseHex);
  grad.addColorStop(1, bellyHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  const rand = createSeededRandom(baseHex.charCodeAt(1) * 913 + darkHex.charCodeAt(2) * 37);

  // Coarse bristle-like capybara hair strokes (authentic wiry fur look)
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 5 + rand() * 11;
    const angle = (rand() - 0.5) * 0.24;
    const pick = rand();
    ctx.strokeStyle = pick < 0.42 ? darkHex : pick < 0.78 ? baseHex : bellyHex;
    ctx.globalAlpha = 0.25 + rand() * 0.35;
    ctx.lineWidth = 0.8 + rand() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();

    const lum = Math.floor(95 + rand() * 110);
    bctx.strokeStyle = `rgb(${lum},${lum},${lum})`;
    bctx.globalAlpha = 0.35;
    bctx.lineWidth = 1;
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    bctx.stroke();
  }

  ctx.globalAlpha = 1;
  bctx.globalAlpha = 1;

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.anisotropy = maxAnisotropy;

  const set = { map, bumpMap };
  furCache.set(key, set);
  return set;
}

export function createWetlandGroundTextures(maxAnisotropy: number) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bctx = bump.getContext('2d')!;

  ctx.fillStyle = '#4e6f3b';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#7c7c7c';
  bctx.fillRect(0, 0, size, size);

  const rand = createSeededRandom(4421);

  // Subtle organic soil & moss patches
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 10 + rand() * 34;
    const palette = ['#446433', '#5a7b41', '#3f5b30', '#697c43', '#5b563c'];
    ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine blades and earth speckles
  for (let i = 0; i < 6500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const h = 3 + rand() * 7;
    ctx.strokeStyle = rand() > 0.45 ? '#6d8e4b' : '#355028';
    ctx.globalAlpha = 0.32;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 4, y - h);
    ctx.stroke();

    const g = Math.floor(90 + rand() * 90);
    bctx.fillStyle = `rgb(${g},${g},${g})`;
    bctx.fillRect(x, y, 2, 2);
  }

  ctx.globalAlpha = 1;

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(16, 16);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(16, 16);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

export function createWoodPlankTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#8b623f';
  ctx.fillRect(0, 0, size, size);

  const rand = createSeededRandom(889);
  for (let i = 0; i < 600; i++) {
    const y = rand() * size;
    ctx.strokeStyle = rand() > 0.5 ? '#6d4a2d' : '#a17750';
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 1 + rand() * 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(size * 0.3, y + (rand() - 0.5) * 6, size * 0.7, y + (rand() - 0.5) * 6, size, y);
    ctx.stroke();
  }

  // Plank seams
  ctx.globalAlpha = 0.65;
  ctx.strokeStyle = '#3f2918';
  ctx.lineWidth = 3;
  for (let p = 1; p < 4; p++) {
    const py = (size / 4) * p;
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(size, py);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createStoneTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#70746e';
  ctx.fillRect(0, 0, size, size);

  const rand = createSeededRandom(3104);
  for (let i = 0; i < 1200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1.5 + rand() * 8;
    const tone = Math.floor(82 + rand() * 64);
    ctx.fillStyle = `rgb(${tone},${tone + 3},${tone - 2})`;
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createWatermelonTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2d7a3c';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 12; i++) {
    const x = (i / 12) * size;
    ctx.fillStyle = '#184922';
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= size; y += 16) {
      ctx.lineTo(x + Math.sin(y * 0.14 + i) * 5 + 9, y);
    }
    for (let y = size; y >= 0; y -= 16) {
      ctx.lineTo(x + Math.sin(y * 0.14 + i) * 5 - 3, y);
    }
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(12, 20, 14, 0.52)');
  grad.addColorStop(0.55, 'rgba(12, 20, 14, 0.24)');
  grad.addColorStop(1, 'rgba(12, 20, 14, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createHeartSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.translate(size / 2, size / 2 + 6);
  ctx.beginPath();
  ctx.moveTo(0, 32);
  ctx.bezierCurveTo(-52, 4, -52, -44, -18, -44);
  ctx.bezierCurveTo(-4, -44, 0, -28, 0, -22);
  ctx.bezierCurveTo(0, -28, 4, -44, 18, -44);
  ctx.bezierCurveTo(52, -44, 52, 4, 0, 32);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -44, 0, 32);
  g.addColorStop(0, '#ff8aa3');
  g.addColorStop(1, '#e64266');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#fff5f7';
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSteamSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(248, 252, 248, 0.36)');
  grad.addColorStop(0.5, 'rgba(235, 246, 244, 0.16)');
  grad.addColorStop(1, 'rgba(235, 246, 244, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
