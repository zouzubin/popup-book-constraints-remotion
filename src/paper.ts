// paper.ts — canvas-painted paper textures for the pop-up book recreation.
// Techniques (paper fibre, mottle, irregular cut edges, print wear) follow the
// reference project nolangz/popup-book-constraints (src/paper.js), re-implemented
// here for the Remotion recreation.
import * as THREE from 'three';

// deterministic rng (mulberry32)
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return { c, g: c.getContext('2d')! };
}

export function toTex(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// fill a canvas with handmade paper: base colour, fibre strokes, mottle, speckle
export function paperFill(
  g: CanvasRenderingContext2D, w: number, h: number, color: string,
  seed = 1, fibres = 900, mottle = 0.05,
) {
  const r = rng(seed);
  g.fillStyle = color; g.fillRect(0, 0, w, h);
  // mottle: soft blotches
  for (let i = 0; i < 46; i++) {
    const x = r() * w, y = r() * h, rad = 20 + r() * 90;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    const dark = r() > 0.5;
    gr.addColorStop(0, dark ? `rgba(90,70,40,${mottle})` : `rgba(255,252,240,${mottle})`);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
  }
  // fibres
  g.lineWidth = 1;
  for (let i = 0; i < fibres; i++) {
    const x = r() * w, y = r() * h, a = r() * Math.PI, l = 3 + r() * 7;
    g.strokeStyle = r() > 0.5 ? 'rgba(120,100,60,0.05)' : 'rgba(255,255,250,0.06)';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  // speckle
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(80,60,30,${0.03 + r() * 0.05})`;
    g.fillRect(r() * w, r() * h, 1.4, 1.4);
  }
}

export function paperTexture(w: number, h: number, color: string, seed = 1) {
  const { c, g } = makeCanvas(w, h);
  paperFill(g, w, h, color, seed);
  return toTex(c);
}

export function woodTexture() {
  const { c, g } = makeCanvas(1024, 1024);
  const r = rng(42);
  g.fillStyle = '#6d4a2f'; g.fillRect(0, 0, 1024, 1024);
  const rows = 6;
  for (let i = 0; i < rows; i++) {
    const y = (i * 1024) / rows;
    g.fillStyle = `rgba(${40 + r() * 30},${24 + r() * 18},10,${0.12 + r() * 0.12})`;
    g.fillRect(0, y, 1024, 1024 / rows);
    // grain lines
    for (let k = 0; k < 42; k++) {
      const gy = y + r() * (1024 / rows);
      g.strokeStyle = `rgba(30,18,8,${0.05 + r() * 0.1})`;
      g.lineWidth = 1 + r() * 1.6;
      g.beginPath(); g.moveTo(0, gy);
      for (let x = 0; x <= 1024; x += 64) g.lineTo(x, gy + Math.sin(x * 0.01 + k) * 3);
      g.stroke();
    }
    g.fillStyle = 'rgba(15,8,3,0.55)'; g.fillRect(0, y, 1024, 3);
  }
  const t = toTex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2);
  return t;
}

const FONT = '"Noto Sans CJK SC","PingFang SC",sans-serif';
export function textTex(
  w: number, h: number, bg: string,
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
  seed = 5, paper = true,
) {
  const { c, g } = makeCanvas(w, h);
  if (paper) paperFill(g, w, h, bg, seed); else { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  draw(g, w, h);
  return toTex(c);
}

export function labelTexture(text: string, opts: { bg?: string; fg?: string; w?: number; h?: number; fontPx?: number; bold?: boolean } = {}) {
  const w = opts.w ?? 512, h = opts.h ?? 160;
  return textTex(w, h, opts.bg ?? '#f3e7c8', (g) => {
    g.fillStyle = opts.fg ?? '#3a2c1c';
    g.font = `${opts.bold === false ? 500 : 700} ${opts.fontPx ?? 74}px ${FONT}`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 4);
  });
}

// the big seascape backdrop painting: night sea, moon, stars, shore houses, lighthouse
export function backdropTexture() {
  return textTex(1600, 860, '#0d2b3a', (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#0b2436'); grad.addColorStop(0.55, '#12455a'); grad.addColorStop(0.56, '#0e3247'); grad.addColorStop(1, '#082233');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    const r = rng(9);
    // stars
    for (let i = 0; i < 170; i++) {
      g.fillStyle = `rgba(255,246,220,${0.3 + r() * 0.6})`;
      g.beginPath(); g.arc(r() * w, r() * h * 0.5, r() < 0.08 ? 2.6 : 1.4, 0, 7); g.fill();
    }
    // moon
    g.fillStyle = '#f6ecd2'; g.beginPath(); g.arc(w * 0.36, h * 0.2, 62, 0, 7); g.fill();
    g.fillStyle = 'rgba(246,236,210,0.25)'; g.beginPath(); g.arc(w * 0.36, h * 0.2, 92, 0, 7); g.fill();
    // distant mountains
    g.fillStyle = '#0a2e3d';
    g.beginPath(); g.moveTo(0, h * 0.56);
    for (let x = 0; x <= w; x += 80) g.lineTo(x, h * 0.56 - Math.sin(x * 0.004 + 2) * 46 - r() * 14);
    g.lineTo(w, h * 0.62); g.lineTo(0, h * 0.62); g.fill();
    // sea sparkle band
    for (let i = 0; i < 240; i++) {
      g.fillStyle = `rgba(190,225,235,${0.05 + r() * 0.16})`;
      g.fillRect(r() * w, h * 0.62 + r() * h * 0.34, 6 + r() * 22, 2.4);
    }
    // shore houses (left)
    const houses: Array<[number, number, string]> = [[0.06, 0.5, '#e8b4a0'], [0.13, 0.47, '#a8c8b8'], [0.2, 0.5, '#e8d8a8'], [0.27, 0.48, '#c8a8c0']];
    for (const [fx, fy, col] of houses) {
      const x = w * fx, y = h * fy, s = 54;
      g.fillStyle = '#e9dfc8'; g.fillRect(x, y, s, s * 0.8);
      g.fillStyle = col; g.beginPath(); g.moveTo(x - 6, y); g.lineTo(x + s / 2, y - 30); g.lineTo(x + s + 6, y); g.fill();
      g.fillStyle = '#ffca7a'; g.fillRect(x + 12, y + 16, 12, 14); g.fillRect(x + 32, y + 16, 12, 14);
    }
    // lighthouse (right) on a cliff
    g.fillStyle = '#071c28';
    g.beginPath(); g.moveTo(w * 0.8, h * 0.62); g.lineTo(w * 0.86, h * 0.34); g.lineTo(w * 0.97, h * 0.34); g.lineTo(w, h * 0.62); g.fill();
    const lx = w * 0.885, ly = h * 0.16;
    g.fillStyle = '#e8e0cc'; g.fillRect(lx - 20, ly, 40, 150);
    g.fillStyle = '#c0453a'; g.fillRect(lx - 20, ly + 28, 40, 22); g.fillRect(lx - 20, ly + 78, 40, 22);
    g.fillStyle = '#2a2a33'; g.fillRect(lx - 26, ly - 18, 52, 20);
    g.fillStyle = '#ffe9a8'; g.fillRect(lx - 12, ly - 12, 24, 12);
  }, 3, false);
}
