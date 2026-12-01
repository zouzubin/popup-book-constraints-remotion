// scene.ts — the pop-up book set for the Remotion recreation.
// Every object is built once, then posed as a pure function of held (12 fps
// stop-motion) time. Timing follows the reference project's timeline:
// five pull-tab constraints rise one by one, grey "average" pages flood the
// desk, and only the book stands back up under a spotlight.
// Original project: nolangz/popup-book-constraints (HyperFrames + Three.js).
import * as THREE from 'three';
import { paperTexture, woodTexture, textTex, labelTexture, backdropTexture, rng, makeCanvas, toTex } from './paper';

const HP = Math.PI / 2;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const seg = (t: number, t0: number, d: number) => clamp((t - t0) / d, 0, 1);
const E = {
  out: (u: number) => 1 - Math.pow(1 - u, 3),
  inOut: (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2),
  sine: (u: number) => -(Math.cos(Math.PI * u) - 1) / 2,
  back: (u: number) => 1 + 2.7 * Math.pow(u - 1, 3) + 1.7 * Math.pow(u - 1, 2),
};
// rise → fold down (B10) → poke back up (B11): composed layer progress
const layerP = (t: number, riseT: number, pokeT: number, foldT = 31.08) => {
  const r = E.out(seg(t, riseT, 0.55));
  const f = seg(t, foldT, 0.5);
  const p = E.back(seg(t, pokeT, 0.5));
  return r * (1 - f) + p * f;
};
function srnd(n: number) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

// ------------------------------------------------------------------ textures
const FONT = '"Noto Sans CJK SC","PingFang SC",sans-serif';
function alphaTex(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const { c, g } = makeCanvas(w, h);
  g.clearRect(0, 0, w, h); draw(g, w, h);
  return toTex(c);
}
const waveTex = (color: string) => alphaTex(1024, 300, (g, w, h) => {
  g.fillStyle = color; g.beginPath(); g.moveTo(0, h);
  for (let x = 0; x <= w; x += 16) g.lineTo(x, h * 0.45 + Math.sin(x * 0.012) * 34 + Math.sin(x * 0.031) * 12);
  g.lineTo(w, h); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.5)';
  for (let x = 8; x < w; x += 16) { const y = h * 0.45 + Math.sin(x * 0.012) * 34 + Math.sin(x * 0.031) * 12; g.fillRect(x, y - 4, 22, 5); }
});
const girlTex = () => alphaTex(300, 460, (g) => {
  g.fillStyle = '#f0c8a0'; g.beginPath(); g.arc(150, 66, 38, 0, 7); g.fill(); // face
  g.fillStyle = '#20242a'; g.beginPath(); g.arc(150, 58, 41, Math.PI, 0); g.fill(); g.fillRect(109, 58, 82, 74); // hair
  g.fillStyle = '#e8b83a'; // yellow raincoat
  g.beginPath(); g.moveTo(150, 118); g.lineTo(98, 308); g.lineTo(202, 308); g.closePath(); g.fill();
  g.fillStyle = '#c8982c'; g.fillRect(98, 268, 104, 14); // coat hem band
  g.fillStyle = '#2a2e35'; g.fillRect(120, 308, 17, 96); g.fillRect(163, 308, 17, 96); // legs
  g.fillStyle = '#b0402f'; g.fillRect(114, 404, 28, 16); g.fillRect(158, 404, 28, 16); // boots
  g.fillStyle = '#e8b83a'; g.save(); g.translate(150, 180); g.rotate(0.45); g.fillRect(-7, 0, 14, 92); g.restore(); // arm
});
const checkTex = () => alphaTex(200, 200, (g) => {
  g.strokeStyle = '#c22e24'; g.lineWidth = 34; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(38, 108); g.lineTo(84, 152); g.lineTo(164, 52); g.stroke();
});
const neqTex = () => alphaTex(360, 360, (g) => {
  g.strokeStyle = '#c22e24'; g.lineWidth = 40; g.lineCap = 'round';
  g.beginPath(); g.moveTo(70, 110); g.lineTo(290, 110); g.moveTo(70, 250); g.lineTo(290, 250); g.stroke();
  g.beginPath(); g.moveTo(250, 40); g.lineTo(110, 320); g.stroke();
});
const spotTex = () => alphaTex(512, 512, (g, w, h) => {
  const gr = g.createRadialGradient(256, 256, 10, 256, 256, 250);
  gr.addColorStop(0, 'rgba(255,240,200,0.85)'); gr.addColorStop(1, 'rgba(255,240,200,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});
function pageTexFn(grey: boolean, seed: number) {
  return textTex(512, 360, grey ? '#b9b9bb' : '#f1e8d2', (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = grey ? 'rgba(40,40,44,0.55)' : 'rgba(60,50,35,0.6)';
    for (let y = 52; y < h - 30; y += 30) {
      const len = w * (0.55 + r() * 0.38);
      g.fillRect(36, y, len, 7);
    }
    g.fillStyle = grey ? 'rgba(40,40,44,0.8)' : 'rgba(60,50,35,0.85)';
    g.font = `700 30px ${FONT}`; g.fillText(grey ? '视频生成提示词' : '一套提示词', 36, 38);
  }, seed);
}

// ------------------------------------------------------------------ world
export interface World { scene: THREE.Scene; update: (t: number) => void; camPose: (t: number) => { pos: THREE.Vector3; look: THREE.Vector3 } }

const SHOTS: Array<{ t: number; tgt: number[]; dist: number; elev: number; azim: number }> = [
  { t: 0.0, tgt: [-8.05, 0.95, 2.05], dist: 8.8, elev: 25, azim: 16 },
  { t: 3.45, tgt: [-8.05, 0.95, 2.05], dist: 8.8, elev: 25, azim: 16 },
  { t: 4.3, tgt: [0, 0.95, 1.35], dist: 14.2, elev: 27, azim: 0 },
  { t: 8.2, tgt: [0, 0.95, 1.35], dist: 14.2, elev: 27, azim: 0 },
  { t: 9.4, tgt: [0, 1.0, 1.65], dist: 12.0, elev: 24.5, azim: -14 },
  { t: 11.2, tgt: [0, 1.0, 1.65], dist: 12.0, elev: 24.5, azim: 4 },
  { t: 16.15, tgt: [0, 1.0, 1.65], dist: 12.0, elev: 24.5, azim: 4 },
  { t: 17.1, tgt: [0, 0.72, 2.05], dist: 9.1, elev: 21, azim: 2 },
  { t: 22.2, tgt: [0, 0.72, 2.05], dist: 9.1, elev: 21, azim: 2 },
  { t: 23.0, tgt: [0, 0.92, 1.8], dist: 10.6, elev: 23, azim: 2 },
  { t: 25.9, tgt: [0, 0.92, 1.8], dist: 10.6, elev: 23, azim: 2 },
  { t: 27.35, tgt: [-3.6, 0.8, 1.9], dist: 18.4, elev: 27, azim: 3 },
  { t: 28.25, tgt: [-3.6, 0.8, 1.9], dist: 18.4, elev: 27, azim: 3 },
  { t: 29.0, tgt: [-4.7, 0.62, 2.45], dist: 13.6, elev: 25, azim: 4 },
  { t: 30.75, tgt: [-4.7, 0.62, 2.45], dist: 13.6, elev: 25, azim: 4 },
  { t: 31.7, tgt: [-3.3, 0.6, 1.8], dist: 19.2, elev: 32, azim: 2 },
  { t: 32.85, tgt: [-3.3, 0.6, 1.8], dist: 19.2, elev: 32, azim: 2 },
  { t: 34.0, tgt: [0.1, 0.45, 1.9], dist: 12.6, elev: 30, azim: 2 },
  { t: 35.9, tgt: [0.1, 0.45, 1.9], dist: 12.6, elev: 30, azim: 2 },
  { t: 37.9, tgt: [0, 1.02, 1.7], dist: 10.9, elev: 22.5, azim: 2 },
];

export function createWorld(): World {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x17100b);
  scene.fog = new THREE.Fog(0x17100b, 26, 52);
  const root = new THREE.Group(); scene.add(root);

  const hemi = new THREE.HemisphereLight(0xffe9c4, 0x2a1a10, 0.85); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffe2b0, 1.7);
  key.position.set(7, 12, 8); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -17; key.shadow.camera.right = 17; key.shadow.camera.top = 17; key.shadow.camera.bottom = -17;
  key.shadow.bias = -0.0004;
  scene.add(key);
  const spot = new THREE.SpotLight(0xffeec4, 0, 30, 0.42, 0.5, 0.6);
  spot.position.set(0, 11, 2.2); spot.target.position.set(0, 0, 0.9); scene.add(spot, spot.target);

  const std = (tex: THREE.Texture, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0, ...extra });
  const cream = paperTexture(512, 512, '#efe3c2', 11);
  const teal = paperTexture(512, 512, '#17524e', 12);

  // desk
  const desk = new THREE.Mesh(new THREE.BoxGeometry(46, 0.6, 30), std(woodTexture()));
  desk.position.y = -0.3; desk.receiveShadow = true; root.add(desk);

  // ------------------------------------------------ OMNI box (the "direct prompt" machine)
  const omni = new THREE.Group(); omni.position.set(-8.3, 0, 1.7); omni.rotation.y = 0.38; root.add(omni);
  const omniFront = textTex(640, 440, '#ddd8ce', (g, w, h) => {
    g.fillStyle = '#23252a'; g.font = `700 150px ${FONT}`; g.textAlign = 'center';
    g.fillText('OMNI', w / 2, 190);
    g.font = `500 44px ${FONT}`; g.fillStyle = '#5a5c60';
    g.fillText('AI VIDEO MODEL', w / 2, 262);
    g.fillStyle = '#17181c'; g.fillRect(90, 320, w - 180, 34); // output slot
  }, 21);
  const omniSide = paperTexture(512, 512, '#d5d0c6', 22);
  const omniMats = [std(omniSide), std(omniSide), std(omniSide), std(omniSide), std(omniFront), std(omniSide)];
  const omniBox = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.1, 3.4), omniMats);
  omniBox.position.y = 1.55; omniBox.castShadow = true; omniBox.receiveShadow = true; omni.add(omniBox);
  const slot = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.1, 0.5), new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.6 }));
  slot.position.set(0, 3.12, 0.3); omni.add(slot);

  // prompt sheet that flies to the box
  const sheetTex = textTex(512, 340, '#f3ead2', (g, w, h) => {
    g.fillStyle = '#8a7a5c'; g.font = `500 26px ${FONT}`; g.fillText('一句话提示词', 30, 44);
    g.fillStyle = '#33302a'; g.font = `700 47px ${FONT}`;
    g.fillText('海边，女孩，电影感', 30, 128);
    g.strokeStyle = '#b0402f'; g.lineWidth = 4; g.beginPath(); g.moveTo(30, 152); g.lineTo(430, 152); g.stroke();
    g.fillStyle = 'rgba(60,50,35,0.5)';
    for (let y = 200; y < 300; y += 30) g.fillRect(30, y, 300 + ((y * 7) % 120), 6);
  }, 23);
  const sheet = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.05, 2.2), std(sheetTex));
  sheet.castShadow = true; root.add(sheet);
  // page the box spits back out
  const flop = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.05, 2.1), std(pageTexFn(false, 31)));
  flop.castShadow = true; flop.visible = false; root.add(flop);
  const stamp = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5),
    new THREE.MeshBasicMaterial({ map: alphaTex(240, 240, (g) => {
      g.strokeStyle = '#c22e24'; g.lineWidth = 20; g.beginPath(); g.arc(120, 120, 92, 0, 7); g.stroke();
      g.lineWidth = 24; g.lineCap = 'round';
      g.beginPath(); g.moveTo(66, 66); g.lineTo(174, 174); g.moveTo(174, 66); g.lineTo(66, 174); g.stroke();
    }), transparent: true }));
  stamp.visible = false; root.add(stamp);

  // ------------------------------------------------ dialogue cards + bubbles (B2)
  const cardGeo = new THREE.BoxGeometry(2.5, 1.7, 0.07);
  const mkCard = (tex: THREE.Texture, x: number) => {
    const pivot = new THREE.Group(); pivot.position.set(x, 0.06, 3.1);
    const m = new THREE.Mesh(cardGeo, std(tex)); m.position.y = 0.85; m.castShadow = true;
    pivot.add(m); pivot.rotation.x = -HP; root.add(pivot); return pivot;
  };
  const cardMe = mkCard(labelTexture('我', { bg: '#e9dfc8', fontPx: 92 }), -3.6);
  const cardGem = mkCard(textTex(512, 340, '#dce8f2', (g, w, h) => {
    g.fillStyle = '#1d4e79'; g.font = `700 92px ${FONT}`; g.textAlign = 'center';
    g.fillText('✦ Gemini', w / 2, h / 2 + 10);
    g.font = `500 34px ${FONT}`; g.fillStyle = '#5a7186'; g.fillText('反复对话 · 一轮一页', w / 2, h / 2 + 74);
  }, 25), 3.6);
  const bubbleIcons = ['💬', '🌐', '✎', '◷', '▦'];
  const bubbles: THREE.Mesh[] = bubbleIcons.map((ic, i) => {
    const tex = textTex(220, 160, '#fbf6e6', (g, w, h) => {
      g.font = `90px ${FONT}`; g.textAlign = 'center'; g.fillText(ic, w / 2, h / 2 + 34);
    }, 30 + i);
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.85, 0.06), std(tex));
    m.castShadow = true; m.visible = false; root.add(m); return m;
  });

  // ------------------------------------------------ the book
  const book = new THREE.Group(); book.position.set(0, 0, 0.9); root.add(book);
  const coverB = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.18, 6.0), std(teal));
  coverB.position.y = 0.09; coverB.castShadow = true; coverB.receiveShadow = true; book.add(coverB);
  const pageBlock = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.34, 5.7), std(cream));
  pageBlock.position.y = 0.35; pageBlock.receiveShadow = true; book.add(pageBlock);
  // opening top cover, hinged at the spine (left edge)
  const spine = new THREE.Group(); spine.position.set(-5.4, 0.55, 0); book.add(spine);
  const coverTop = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.14, 6.0), std(teal));
  coverTop.position.x = 5.4; coverTop.castShadow = true; spine.add(coverTop);
  const coverTitle = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.1),
    new THREE.MeshBasicMaterial({ map: labelTexture('视频生成提示词', { bg: '#17524e', fg: '#f3e7c8', fontPx: 66 }), transparent: false }));
  coverTitle.rotation.x = -HP; coverTitle.position.set(5.4, 0.09, 0); spine.add(coverTitle);
  // fan leaves
  const leaves = [0, 1, 2].map((i) => {
    const p = new THREE.Group(); p.position.set(-5.2, 0.5 + i * 0.05, 0); book.add(p);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(10.3, 0.05, 5.15), std(cream));
    leaf.position.x = 5.15; p.add(leaf); return p;
  });
  // backdrop page, hinged at the back edge
  const bdPivot = new THREE.Group(); bdPivot.position.set(0, 0.5, -2.9); book.add(bdPivot);
  const bd = new THREE.Mesh(new THREE.BoxGeometry(10.5, 5.7, 0.09), std(backdropTexture()));
  bd.position.y = 2.85; bd.castShadow = true; bdPivot.add(bd);
  // five pull-tabs at the front edge
  const tabCols = ['#2e7d74', '#d98a3a', '#b0503c', '#4a6fa5', '#7a5a9e'];
  const tabs = tabCols.map((col, i) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 0.9), std(paperTexture(256, 128, col, 40 + i)));
    m.position.set(-4 + i * 2, 0.3, 3.1); book.add(m); return m;
  });
  // five constraint tags along the front
  const tagNames = ['世界观 · 故事', '时间跨度', '时代背景', '画面风格', '节奏 · 声音'];
  const tags = tagNames.map((name, i) => {
    const pivot = new THREE.Group(); pivot.position.set(-4 + i * 2, 0.5, 2.78); book.add(pivot);
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.92, 0.06),
      std(textTex(512, 250, '#f3ead2', (g, w, h) => {
        g.fillStyle = tabCols[i]; g.fillRect(30, 65, 120, 120);
        g.fillStyle = '#fdf6e0'; g.font = `700 74px ${FONT}`; g.textAlign = 'center'; g.fillText('✓', 90, 152);
        g.fillStyle = '#33302a'; g.font = `700 62px ${FONT}`; g.textAlign = 'left'; g.fillText(name, 176, h / 2 + 22);
      }, 44 + i)));
    m.position.y = 0.46; m.castShadow = true; pivot.add(m);
    const chk = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62),
      new THREE.MeshBasicMaterial({ map: checkTex(), transparent: true }));
    chk.position.set(0.62, 1.06, 0.06); chk.visible = false; pivot.add(chk);
    (pivot as any).chk = chk;
    pivot.rotation.x = -HP; return pivot;
  });

  // ---- layer 1 · seascape (世界观)
  const sea = new THREE.Group(); sea.position.set(0, 0.5, -1.5); book.add(sea);
  const mkWave = (tex: THREE.Texture, y: number, z: number, w = 9.6, h = 1.9) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9 }));
    m.position.set(0, y, z); m.castShadow = true; sea.add(m); return m;
  };
  const wave1 = mkWave(waveTex('#1d6f7d'), 0.95, 0);
  const wave2 = mkWave(waveTex('#2b8a94'), 0.8, 0.55);
  const dune = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.28, 1.6), std(paperTexture(512, 128, '#d9b878', 51)));
  dune.position.set(0, 0.14, 0.9); sea.add(dune);
  const girl = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.45),
    new THREE.MeshStandardMaterial({ map: girlTex(), transparent: true, alphaTest: 0.45, side: THREE.DoubleSide }));
  girl.position.set(2.7, 0.95, 1.0); sea.add(girl);
  // lighthouse beam (painted on the backdrop at right)
  const beam = new THREE.Mesh(new THREE.ConeGeometry(1.5, 7.5, 20, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  beam.position.set(3.9, 4.6, -2.75); beam.rotation.z = HP; book.add(beam);

  // ---- layer 2 · accordion time strip (时间跨度)
  const acc = new THREE.Group(); acc.position.set(0, 0.55, -0.35); book.add(acc);
  const accTex = textTex(512, 300, '#e8dcc0', (g, w, h) => {
    g.strokeStyle = '#8a6f45'; g.lineWidth = 5; g.beginPath(); g.moveTo(30, h * 0.62); g.lineTo(w - 30, h * 0.62); g.stroke();
    const r = rng(7);
    for (let i = 0; i < 6; i++) {
      const x = 50 + i * 82;
      g.fillStyle = '#b0503c'; g.beginPath(); g.arc(x, h * 0.62, 10, 0, 7); g.fill();
      g.fillStyle = 'rgba(60,50,35,0.65)'; g.fillRect(x - 22, 40 + (i % 2) * 26, 44 + r() * 20, 8);
    }
    g.fillStyle = '#5a4a30'; g.font = `700 40px ${FONT}`; g.textAlign = 'center'; g.fillText('一条时间线', w / 2, h - 34);
  }, 52);
  const accPanels: THREE.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const parent = i === 0 ? acc : accPanels[i - 1];
    const pivot = new THREE.Group(); if (i > 0) pivot.position.x = 2.3; parent.add(pivot);
    const m = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.5, 0.05), std(accTex));
    m.position.x = 1.15; m.castShadow = true; pivot.add(m); accPanels.push(pivot);
  }
  acc.position.x = -4.6;

  // ---- layer 3 · era cards (时代背景)
  const eraDraw = (year: string, kind: number) => textTex(440, 500, '#e9dfc8', (g, w, h) => {
    g.fillStyle = '#3a2c1c'; g.font = `700 74px ${FONT}`; g.textAlign = 'center'; g.fillText(year, w / 2, 92);
    g.strokeStyle = '#3a2c1c'; g.fillStyle = '#3a2c1c'; g.lineWidth = 9;
    const cy = 300;
    if (kind === 0) { g.strokeRect(90, cy - 60, 260, 90); g.beginPath(); g.arc(140, cy + 52, 26, 0, 7); g.arc(300, cy + 52, 26, 0, 7); g.stroke(); g.fillRect(180, cy - 118, 60, 58); }
    if (kind === 1) { g.beginPath(); g.moveTo(220, cy - 130); g.lineTo(268, cy + 40); g.lineTo(172, cy + 40); g.closePath(); g.stroke(); g.beginPath(); g.arc(220, cy - 30, 20, 0, 7); g.stroke(); g.beginPath(); g.moveTo(190, cy + 40); g.lineTo(168, cy + 92); g.lineTo(272, cy + 92); g.lineTo(250, cy + 40); g.stroke(); }
    if (kind === 2) { g.strokeRect(110, cy - 90, 220, 140); g.fillRect(196, cy + 50, 48, 40); g.strokeRect(150, cy + 90, 140, 14); }
    if (kind === 3) { g.beginPath(); g.arc(220, cy, 78, 0, 7); g.stroke(); g.beginPath(); g.arc(220, cy, 116, 0, 7); g.stroke(); g.beginPath(); g.moveTo(104, cy); g.lineTo(336, cy); g.stroke(); }
  }, 60 + kind);
  const eras = ['1925', '1965', '1995', '2035'].map((y, i) => {
    const pivot = new THREE.Group(); pivot.position.set(-3.9 + i * 2.6, 0.52, -0.9); book.add(pivot);
    const m = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.6, 0.06), std(eraDraw(y, i)));
    m.position.y = 1.3; m.castShadow = true; pivot.add(m); pivot.rotation.x = -HP; return pivot;
  });

  // ---- layer 4 · style slats (画面风格)
  const slatDraw = (kind: number) => textTex(440, 420, '#f2ecd9', (g, w, h) => {
    const names = ['剪影', '网点', '像素', '霓虹'];
    if (kind === 0) { g.fillStyle = '#14161a'; g.beginPath(); g.arc(w / 2, 104, 36, 0, 7); g.fill(); g.beginPath(); g.moveTo(w / 2 - 52, 292); g.lineTo(w / 2 - 34, 168); g.quadraticCurveTo(w / 2, 146, w / 2 + 34, 168); g.lineTo(w / 2 + 52, 292); g.closePath(); g.fill(); }
    if (kind === 1) { const r = rng(3); for (let y = 40; y < 290; y += 26) for (let x = 40; x < w - 30; x += 26) { g.fillStyle = '#28418c'; g.beginPath(); g.arc(x, y, 4 + ((x + y) % 13) + r() * 2, 0, 7); g.fill(); } }
    if (kind === 2) { const cols = ['#c0453a', '#e8a33a', '#3a7d5c', '#28418c', '#7a5a9e']; const r = rng(4); for (let y = 30; y < 290; y += 26) for (let x = 30; x < w - 20; x += 26) { g.fillStyle = cols[Math.floor(r() * 5)]; g.fillRect(x, y, 24, 24); } }
    if (kind === 3) { g.fillStyle = '#101018'; g.fillRect(0, 0, w, h - 110); g.shadowColor = '#ff5c8a'; g.shadowBlur = 34; g.fillStyle = '#ffd7e6'; g.font = `700 110px ${FONT}`; g.textAlign = 'center'; g.fillText('霓', w / 2, 190); g.shadowBlur = 0; }
    g.fillStyle = '#3a2c1c'; g.font = `700 62px ${FONT}`; g.textAlign = 'center'; g.fillText(names[kind], w / 2, h - 36);
  }, 70 + kind);
  const slats = [0, 1, 2, 3].map((i) => {
    const pivot = new THREE.Group(); pivot.position.set(-3.9 + i * 2.6, 0.52, 0.75); book.add(pivot);
    const m = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.2, 0.06), std(slatDraw(i)));
    m.position.y = 1.1; m.castShadow = true; pivot.add(m); pivot.rotation.x = -HP; return pivot;
  });

  // ---- layer 5 · rhythm & sound (节奏·声音)
  const horn = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.9, 4),
    std(paperTexture(256, 256, '#c8b088', 81)));
  horn.position.set(-4.4, 0.5, 1.3); horn.castShadow = true; book.add(horn);
  const waveBars: THREE.Mesh[] = [];
  const barMat = std(paperTexture(64, 64, '#7a5a9e', 82));
  for (let i = 0; i < 22; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1, 0.3), barMat);
    b.position.set(-4.3 + i * 0.41, 0.5, 1.75); book.add(b); waveBars.push(b);
  }
  const playhead = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 3.6),
    new THREE.MeshBasicMaterial({ color: 0xc22e24, transparent: true, opacity: 0 }));
  playhead.position.set(0, 2.2, 1.15); book.add(playhead);

  // ------------------------------------------------ average card + ≠ (B9)
  const avgPivot = new THREE.Group(); avgPivot.position.set(-6.9, 0.05, 1.6); avgPivot.rotation.y = 0.3; root.add(avgPivot);
  const avgCard = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 0.07),
    std(textTex(560, 380, '#a9a9ad', (g, w, h) => {
      g.fillStyle = '#3c3c40'; g.font = `700 96px ${FONT}`; g.textAlign = 'center'; g.fillText('平均水平', w / 2, h / 2 + 12);
      g.font = `500 36px ${FONT}`; g.fillStyle = '#63636a'; g.fillText('产出不同于平均水平的内容', w / 2, h / 2 + 78);
    }, 91)));
  avgCard.position.y = 0.95; avgCard.scale.set(0.85, 0.85, 0.85); avgCard.castShadow = true; avgPivot.add(avgCard); avgPivot.rotation.x = -HP;
  const neq = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9),
    new THREE.MeshBasicMaterial({ map: neqTex(), transparent: true }));
  neq.position.set(-3.1, 2.3, 2.2); neq.visible = false; root.add(neq);

  // ------------------------------------------------ grey pages flood (B10)
  const greyTexA = pageTexFn(true, 95), greyTexB = pageTexFn(true, 96);
  const greyPages: Array<{ m: THREE.Mesh; from: THREE.Vector3; to: THREE.Vector3; rot: number; delay: number }> = [];
  const gr = rng(1234);
  for (let i = 0; i < 34; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.045, 1.95), std(i % 2 ? greyTexA : greyTexB));
    m.castShadow = true; m.visible = false; root.add(m);
    const to = new THREE.Vector3(-9 + gr() * 19, 0.06 + (i % 5) * 0.05, -2.5 + gr() * 8.5);
    greyPages.push({ m, from: new THREE.Vector3(-8.3, 2.2, 1.7), to, rot: (gr() - 0.5) * 2.4, delay: 30.85 + i * 0.05 });
  }

  // ------------------------------------------------ spotlight dressing (B12)
  const spotCone = new THREE.Mesh(new THREE.ConeGeometry(4.6, 10.5, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffeec4, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  spotCone.position.set(0, 5.6, 1.1); root.add(spotCone);
  const spotDisc = new THREE.Mesh(new THREE.PlaneGeometry(11, 11),
    new THREE.MeshBasicMaterial({ map: spotTex(), transparent: true, opacity: 0, depthWrite: false }));
  spotDisc.rotation.x = -HP; spotDisc.position.set(0, 0.62, 0.9); root.add(spotDisc);

  // ------------------------------------------------ camera
  function camPose(t: number) {
    let a = SHOTS[0], b = SHOTS[SHOTS.length - 1];
    for (let i = 1; i < SHOTS.length; i++) {
      if (t < SHOTS[i].t) { a = SHOTS[i - 1]; b = SHOTS[i]; break; }
      a = SHOTS[i]; b = SHOTS[i];
    }
    const u = b.t > a.t ? E.sine(clamp((t - a.t) / (b.t - a.t), 0, 1)) : 0;
    const tgt = a.tgt.map((v, k) => lerp(v, b.tgt[k], u));
    const dist = lerp(a.dist, b.dist, u) * 1.45, elev = lerp(a.elev, b.elev, u) * Math.PI / 180, azim = lerp(a.azim, b.azim, u) * Math.PI / 180;
    const pos = new THREE.Vector3(
      tgt[0] + dist * Math.cos(elev) * Math.sin(azim),
      tgt[1] + dist * Math.sin(elev),
      tgt[2] + dist * Math.cos(elev) * Math.cos(azim));
    return { pos, look: new THREE.Vector3(tgt[0], tgt[1], tgt[2]) };
  }

  // ------------------------------------------------ pose
  function update(rawT: number) {
    const hf = Math.floor(rawT * 12);
    const t = hf / 12;
    root.rotation.z = (srnd(hf) - 0.5) * 0.0022;
    root.position.x = (srnd(hf + 77) - 0.5) * 0.03;
    key.intensity = 1.7 * (1 + (srnd(hf + 5) - 0.5) * 0.06);

    // B1 · sheet → box, rumble, page flops out, stamp
    const sheetP = E.inOut(seg(t, 0.42, 1.1));
    sheet.position.set(lerp(11.5, -7.6, sheetP), lerp(2.6, 3.35, sheetP) - Math.sin(sheetP * Math.PI) * -0.4, lerp(3.2, 1.9, sheetP));
    sheet.rotation.set(-0.4 * (1 - sheetP), 0.3 * (1 - sheetP), 0.12 * Math.sin(sheetP * 9));
    sheet.visible = t < 1.62;
    const rumble = t > 1.48 && t < 2.32 ? (srnd(hf * 3) - 0.5) * 0.05 : 0;
    omni.rotation.z = rumble; omni.position.y = Math.abs(rumble) * 0.4;
    const flopP = seg(t, 1.86, 0.52);
    flop.visible = flopP > 0;
    if (flopP > 0) {
      const u = E.out(flopP);
      flop.position.set(lerp(-7.2, -5.4, u), lerp(1.9, 0.1, u) + Math.sin(u * Math.PI) * 0.8, lerp(2.6, 3.6, u));
      flop.rotation.set(-HP + u * 0.12, 0.5 * u, u * 2.2);
    }
    const stampP = seg(t, 2.4, 0.26);
    stamp.visible = stampP > 0 && t < 3.45;
    if (stamp.visible) {
      const s = 0.6 + E.back(stampP) * 0.55;
      stamp.scale.set(s, s, 1);
      stamp.position.set(-5.4, 0.16, 3.6); stamp.rotation.set(-HP, 0, -0.4);
      stamp.material.opacity = 1 - seg(t, 2.92, 0.4);
    }

    // B2 · cards up, bubbles, fly into book, tabs out, cards down
    const cardUpMe = E.back(seg(t, 3.95, 0.5)), cardUpGem = E.back(seg(t, 4.1, 0.5));
    const cardDown = seg(t, 8.25, 0.5);
    cardMe.rotation.x = -HP * (1 - cardUpMe) + (-HP) * cardDown * 0 + -HP * 0 ; // computed below
    cardMe.rotation.x = -HP + HP * cardUpMe * (1 - cardDown) + 0;
    cardMe.rotation.x = -HP * (1 - cardUpMe * (1 - cardDown));
    cardGem.rotation.x = -HP * (1 - cardUpGem * (1 - cardDown));
    bubbles.forEach((b, i) => {
      const popT = 4.4 + i * 0.42;
      const pop = E.back(seg(t, popT, 0.3));
      const fly = seg(t, 6.42 + i * 0.12, 0.3);
      const fromMe = i % 2 === 0;
      const bx = fromMe ? -3.4 + (i * 0.3) : 3.4 - (i * 0.3);
      const by = 2.3 + (i % 3) * 0.55;
      b.visible = pop > 0 && fly < 1;
      const u = E.inOut(fly);
      b.position.set(lerp(bx, 0, u), lerp(by, 0.8, u), lerp(3.0, 1.2, u));
      const s = pop * (1 - u * 0.8); b.scale.set(s, s, s);
    });
    tabs.forEach((tab, i) => {
      const out = seg(t, 7.98 + i * 0.07, 0.3);
      const back = seg(t, 31.22, 0.3);
      tab.position.z = 3.1 + 0.55 * E.out(out) * (1 - back);
    });

    // B3 · book opens, fan, tags up
    const open = E.inOut(seg(t, 9.3, 0.9));
    const close = seg(t, 31.38, 0.6);
    const reopen = E.back(seg(t, 33.1, 0.6));
    const openP = open * (1 - close) + reopen * close;
    spine.rotation.z = openP * 2.92;
    leaves.forEach((leaf, i) => {
      const fan = seg(t, 9.85 + i * 0.08, 0.45) * (1 - seg(t, 10.95 + i * 0.08, 0.6));
      leaf.rotation.z = openP * (0.06 + fan * (0.55 + i * 0.3));
    });
    bdPivot.rotation.x = -HP * (1 - openP) - 0.05 * openP;
    tags.forEach((tag, i) => {
      const p = layerP(t, 10.02 + i * 0.1, 33.1 + (4 - i) * 0.42 + 0.84, 30.78);
      tag.rotation.x = -HP * (1 - p);
      (tag as any).chk.visible = seg(t, 24.75 + i * 0.14, 0.18) > 0.4 && t < 30.7;
      const cs = E.back(seg(t, 24.75 + i * 0.14, 0.25));
      (tag as any).chk.scale.set(cs, cs, 1);
    });

    // P1 · seascape rises
    const seaP = layerP(t, 11.85, 33.52);
    sea.position.y = 0.5 - (1 - clamp(seaP, 0, 1)) * 1.6;
    sea.visible = seaP > -0.2;
    girl.position.y = 0.95 + Math.max(0, Math.sin(seg(t, 14.5, 1.0) * Math.PI * 3)) * 0.22 * seg(t, 14.5, 0.2) * (1 - seg(t, 15.6, 0.3));
    girl.position.x = 2.7 - seg(t, 14.5, 1.0) * 1.4;
    (beam.material as THREE.MeshBasicMaterial).opacity = 0.3 * seg(t, 13.3, 0.4) * (1 - seg(t, 30.9, 0.4)) + 0.3 * seg(t, 35.8, 0.4);
    beam.rotation.y = Math.sin(t * 0.7) * 0.5 * seg(t, 13.3, 0.5);

    // P2 · accordion unfolds
    const accP = layerP(t, 14.38, 33.94);
    accPanels.forEach((p, i) => { if (i > 0) p.rotation.y = (i % 2 === 0 ? -1 : 1) * (1 - clamp(accP, 0, 1)) * 2.6; });
    acc.position.y = 0.55 - (1 - clamp(accP, 0, 1)) * 1.2;
    acc.visible = accP > -0.2;

    // P3 · era cards
    eras.forEach((pivot, i) => {
      const p = layerP(t, 16.5 + i * 0.55, 34.36 + i * 0.1);
      pivot.rotation.x = -HP * (1 - p);
    });
    // P4 · style slats
    slats.forEach((pivot, i) => {
      const p = layerP(t, 19.55 + i * 0.5, 34.78 + i * 0.1);
      pivot.rotation.x = -HP * (1 - p);
    });
    // P5 · horn + waveform + playhead
    const hornP = layerP(t, 22.65, 35.2);
    horn.position.y = 0.5 - (1 - clamp(hornP, 0, 1)) * 1.6;
    horn.rotation.z = HP * 0.8; horn.rotation.x = 0.4;
    const waveOn = seg(t, 22.9, 0.4) * (1 - seg(t, 31.0, 0.4)) + seg(t, 35.8, 0.4);
    waveBars.forEach((b, i) => {
      const hh = (0.35 + Math.abs(Math.sin(t * 2.4 + i * 0.55)) * 1.05) * waveOn;
      b.scale.y = Math.max(hh, 0.001); b.position.y = 0.5 + hh / 2;
      b.visible = waveOn > 0.02;
    });
    const ph1 = seg(t, 23.2, 2.3), ph2 = seg(t, 26.35, 2.25);
    const ph = ph2 > 0 ? ph2 : ph1;
    playhead.position.x = lerp(-5, 5, ph);
    (playhead.material as THREE.MeshBasicMaterial).opacity = (ph > 0 && ph < 1 && t < 29) ? 0.85 : 0;

    // B9 · average card + ≠
    const avgP = E.back(seg(t, 28.6, 0.5));
    avgPivot.rotation.x = -HP * (1 - avgP);
    neq.visible = seg(t, 29.25, 0.3) > 0 && t < 31.2;
    if (neq.visible) { const s = E.back(seg(t, 29.25, 0.35)); neq.scale.set(s, s, 1); }

    // B10 · grey pages flood
    greyPages.forEach(({ m, from, to, rot, delay }) => {
      const u = seg(t, delay, 0.55);
      m.visible = u > 0;
      if (u > 0) {
        const e = E.out(u);
        m.position.set(lerp(from.x, to.x, e), lerp(from.y, to.y, e) + Math.sin(e * Math.PI) * 1.6, lerp(from.z, to.z, e));
        m.rotation.set(-HP + Math.sin(e * 6 + delay) * 0.4 * (1 - e), rot * e, 0);
      }
    });

    // B11 · tremble, B12 · spotlight
    const tremble = t > 34.85 && t < 35.74 ? (srnd(hf * 7) - 0.5) * 0.02 : 0;
    book.rotation.z = tremble;
    const spotP = seg(t, 36.05, 0.8);
    spot.intensity = spotP * 260;
    (spotCone.material as THREE.MeshBasicMaterial).opacity = spotP * 0.13;
    (spotDisc.material as THREE.MeshBasicMaterial).opacity = spotP * 0.5;
  }

  return { scene, update, camPose };
}
