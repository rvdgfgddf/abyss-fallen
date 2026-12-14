// =====================================================
//  墜淵者 — 場景：寫實的泥土地、蕨類草叢、雜草、墓碑
//  全部在遊戲開始時用程式畫好一次，之後每幀直接貼圖
// =====================================================

const WORLD = {
  seed: 20261214,     // 地圖種子：同一個數字每次都會長出一樣的地圖
  graves: 28,         // 墓碑數量
  fernClusters: 45,   // 蕨類草叢群數
  grassTufts: 280,    // 雜草數量
  decals: 90,         // 地上的濕泥、青苔斑塊數量
  clearRadius: 170,   // 出生點附近留一塊空地
};

// 可重現的亂數（同一個種子，結果一樣）
function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 開一張畫布；res = 2 代表用兩倍解析度畫，在高解析度手機上比較清楚
function makeCanvas(w, h, res) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * res);
  c.height = Math.ceil(h * res);
  const g = c.getContext('2d');
  g.scale(res, res);
  return { c, g, w, h };
}

// ---------- 泥土地面材質（可以無縫重複） ----------
// 材質 1024 像素 = 世界 512 單位
const GROUND_TEX_PX = 1024;
const GROUND_TEX_WORLD = 512;

function makeGroundTexture(rng) {
  const S = GROUND_TEX_PX;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');

  // 可無縫重複的雜訊：每一層的格點在邊界會接回來
  const octaves = [4, 8, 16, 32, 64, 128, 256].map(cells => {
    const grid = new Float32Array(cells * cells);
    for (let i = 0; i < grid.length; i++) grid[i] = rng();
    return { cells, grid };
  });
  function sample(o, u, v) {
    const x = u * o.cells, y = v * o.cells;
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const n = o.cells;
    const i0 = ((x0 % n) + n) % n, i1 = (i0 + 1) % n;
    const j0 = ((y0 % n) + n) % n, j1 = (j0 + 1) % n;
    const a = o.grid[j0 * n + i0], b = o.grid[j0 * n + i1];
    const cc = o.grid[j1 * n + i0], d = o.grid[j1 * n + i1];
    return (a + (b - a) * sx) + ((cc + (d - cc) * sx) - (a + (b - a) * sx)) * sy;
  }

  const img = g.createImageData(S, S);
  const px = img.data;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S;
      // 中等大小的起伏：決定泥土深淺
      let n = 0, amp = 0.5, tot = 0;
      for (let k = 1; k < 6; k++) { n += sample(octaves[k], u, v) * amp; tot += amp; amp *= 0.55; }
      n /= tot;
      // 大塊的濕泥區
      const big = sample(octaves[0], u, v);
      // 細顆粒
      const fine = sample(octaves[6], u, v);

      let t = Math.max(0, Math.min(1, (n - 0.3) / 0.4));
      let r = 54 + t * 60, gg = 42 + t * 47, b = 32 + t * 34;
      const damp = Math.max(0, Math.min(1, (big - 0.55) / 0.2));
      const dk = 1 - 0.38 * damp;
      r *= dk; gg *= dk; b *= dk * 1.03;
      const grain = (fine - 0.5) * 22 + (Math.random() - 0.5) * 12;
      r += grain; gg += grain * 0.9; b += grain * 0.8;

      const i = (y * S + x) * 4;
      px[i] = r; px[i + 1] = gg; px[i + 2] = b; px[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);

  // 之後用「世界單位」畫小東西，並且在邊界複製一份，保持無縫
  const k = S / GROUND_TEX_WORLD;
  const T = GROUND_TEX_WORLD;
  function wrapDraw(x, y, margin, fn) {
    for (const ox of [-T, 0, T]) {
      for (const oy of [-T, 0, T]) {
        const xx = x + ox, yy = y + oy;
        if (xx < -margin || yy < -margin || xx > T + margin || yy > T + margin) continue;
        g.save(); g.scale(k, k); g.translate(xx, yy); fn(); g.restore();
      }
    }
  }

  // 落葉
  const leafColors = ['rgba(112,62,30,0.75)', 'rgba(84,52,30,0.75)', 'rgba(132,92,50,0.65)', 'rgba(70,44,26,0.8)', 'rgba(120,48,24,0.6)'];
  for (let i = 0; i < 1300; i++) {
    const x = rng() * T, y = rng() * T, rot = rng() * Math.PI, rx = 1.2 + rng() * 2.2, ry = 0.6 + rng() * 1.0;
    const col = leafColors[Math.floor(rng() * leafColors.length)];
    wrapDraw(x, y, 6, () => {
      g.rotate(rot);
      g.fillStyle = col;
      g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); g.fill();
    });
  }
  // 小石頭：上面亮、下面有陰影
  for (let i = 0; i < 520; i++) {
    const x = rng() * T, y = rng() * T, r = 0.8 + rng() * 2.6;
    const shade = 70 + rng() * 45;
    wrapDraw(x, y, 6, () => {
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.beginPath(); g.ellipse(0.6, 0.6, r, r * 0.8, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = `rgb(${shade},${shade * 0.94},${shade * 0.86})`;
      g.beginPath(); g.ellipse(0, 0, r, r * 0.8, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,240,220,0.18)';
      g.beginPath(); g.ellipse(-r * 0.3, -r * 0.3, r * 0.45, r * 0.35, 0, 0, Math.PI * 2); g.fill();
    });
  }
  // 枯枝
  for (let i = 0; i < 70; i++) {
    const x = rng() * T, y = rng() * T, len = 8 + rng() * 22, rot = rng() * Math.PI * 2, bend = (rng() - 0.5) * 8;
    const w = 0.5 + rng() * 0.8;
    wrapDraw(x, y, 30, () => {
      g.rotate(rot);
      g.strokeStyle = 'rgba(40,28,18,0.85)';
      g.lineWidth = w;
      g.lineCap = 'round';
      g.beginPath(); g.moveTo(-len / 2, 0); g.quadraticCurveTo(0, bend, len / 2, 0); g.stroke();
      if (len > 18) { g.beginPath(); g.moveTo(0, bend / 2); g.lineTo(len * 0.25, bend / 2 - 5); g.stroke(); }
    });
  }
  return c;
}

// 軟邊不規則的斑塊（濕泥、青苔）
function makeBlob(rng, color, count) {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  for (let i = 0; i < count; i++) {
    // 集中在中間，越外面越少
    const a = rng() * Math.PI * 2, d = Math.pow(rng(), 1.6) * S * 0.36;
    const x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d;
    const r = 10 + rng() * 34;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, color);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  return c;
}

// ---------- 蕨類草叢 ----------
function makeFern(rng, res) {
  const W = 180, H = 125, bx = 90, by = 105;
  const { c, g } = makeCanvas(W, H, res);
  // 根部陰影
  const sh = g.createRadialGradient(bx, by, 0, bx, by, 34);
  sh.addColorStop(0, 'rgba(0,0,0,0.55)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sh;
  g.beginPath(); g.ellipse(bx, by, 40, 15, 0, 0, Math.PI * 2); g.fill();

  const n = 8 + Math.floor(rng() * 6);
  const deadRatio = rng() < 0.45 ? 0.15 + rng() * 0.5 : 0.05; // 有些草叢偏枯黃
  const fronds = [];
  for (let i = 0; i < n; i++) {
    fronds.push({ theta: rng() * Math.PI * 2, L: 40 + rng() * 38, dead: rng() < deadRatio, curl: (rng() - 0.5) * 0.5 });
  }
  // 後面（畫面上方）的葉子先畫
  fronds.sort((a, b) => Math.sin(a.theta) - Math.sin(b.theta));

  for (const f of fronds) {
    const back = Math.sin(f.theta) < 0;
    const ex = bx + Math.cos(f.theta + f.curl) * f.L;
    const ey = by + Math.sin(f.theta + f.curl) * f.L * 0.42 - f.L * 0.18;
    const cx = bx + Math.cos(f.theta) * f.L * 0.4;
    const cy = by + Math.sin(f.theta) * f.L * 0.18 - f.L * 0.72;
    const P = t => ({
      x: (1 - t) * (1 - t) * bx + 2 * (1 - t) * t * cx + t * t * ex,
      y: (1 - t) * (1 - t) * by + 2 * (1 - t) * t * cy + t * t * ey,
    });
    const D = t => ({
      x: 2 * (1 - t) * (cx - bx) + 2 * t * (ex - cx),
      y: 2 * (1 - t) * (cy - by) + 2 * t * (ey - cy),
    });
    let hue, sat, lig;
    if (f.dead) { hue = 22 + rng() * 14; sat = 40 + rng() * 15; lig = 22 + rng() * 10; }
    else { hue = 82 + rng() * 26; sat = 32 + rng() * 18; lig = 17 + rng() * 10; }
    if (back) lig *= 0.8;

    // 葉柄
    g.strokeStyle = `hsl(${hue},${sat}%,${lig * 0.7}%)`;
    g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(cx, cy, ex, ey); g.stroke();

    // 小葉：越靠近末端越短
    for (let t = 0.1; t < 0.98; t += 0.05) {
      const p = P(t), d = D(t);
      const dl = Math.hypot(d.x, d.y) || 1;
      const tx = d.x / dl, ty = d.y / dl;
      const nx = -ty, ny = tx;
      const len = Math.pow(1 - t, 0.75) * f.L * 0.26 + 1.5;
      const l = lig + t * 8 + (rng() - 0.5) * 4;
      g.fillStyle = `hsl(${hue + (rng() - 0.5) * 8},${sat}%,${l}%)`;
      for (const side of [-1, 1]) {
        const tipx = p.x + nx * side * len + tx * len * 0.45;
        const tipy = p.y + (ny * side * len + ty * len * 0.45) * 0.75;
        g.beginPath();
        g.moveTo(p.x - tx * 1.4, p.y - ty * 1.4);
        g.quadraticCurveTo(p.x + nx * side * len * 0.5 - tx * 0.5, p.y + ny * side * len * 0.4, tipx, tipy);
        g.lineTo(p.x + tx * 1.4, p.y + ty * 1.4);
        g.closePath();
        g.fill();
      }
    }
  }
  return { c, w: W, h: H, ax: bx, ay: by };
}

// ---------- 雜草 ----------
function makeGrass(rng, res) {
  const W = 70, H = 55, bx = 35, by = 48;
  const { c, g } = makeCanvas(W, H, res);
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.beginPath(); g.ellipse(bx, by, 14, 5, 0, 0, Math.PI * 2); g.fill();
  const n = 16 + Math.floor(rng() * 18);
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x0 = bx + (rng() - 0.5) * 18;
    const h = 12 + rng() * 26;
    const lean = (rng() - 0.5) * 22;
    const hue = 40 + rng() * 40, sat = 22 + rng() * 20, lig = 16 + rng() * 20;
    g.strokeStyle = `hsl(${hue},${sat}%,${lig}%)`;
    g.lineWidth = 0.8 + rng() * 0.9;
    g.beginPath();
    g.moveTo(x0, by);
    g.quadraticCurveTo(x0 + lean * 0.2, by - h * 0.6, x0 + lean, by - h);
    g.stroke();
  }
  return { c, w: W, h: H, ax: bx, ay: by };
}

// ---------- 墓碑 ----------
function makeGrave(rng, res, kind) {
  const W = 100, H = 125, bx = 50, by = 110;
  const { c, g } = makeCanvas(W, H, res);

  // 土堆
  g.fillStyle = 'rgba(0,0,0,0.45)';
  g.beginPath(); g.ellipse(bx + 4, by + 1, 34, 11, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgb(48,37,28)';
  g.beginPath(); g.ellipse(bx, by - 1, 27, 8, 0, 0, Math.PI * 2); g.fill();

  const w = 30 + rng() * 12, h = 48 + rng() * 24;
  // 墓碑的輪廓（以底部中心為原點）
  function shape() {
    g.beginPath();
    if (kind === 'round') {
      g.moveTo(-w / 2, 0); g.lineTo(-w / 2, -h + w / 2);
      g.arc(0, -h + w / 2, w / 2, Math.PI, 0); g.lineTo(w / 2, 0);
    } else if (kind === 'square') {
      const ch = 7;
      g.moveTo(-w / 2, 0); g.lineTo(-w / 2, -h + ch); g.lineTo(-w / 2 + ch, -h);
      g.lineTo(w / 2 - ch, -h); g.lineTo(w / 2, -h + ch); g.lineTo(w / 2, 0);
    } else if (kind === 'cross') {
      const bw = 11, aw = w * 1.05, ay = -h * 0.72, ah = 10;
      g.moveTo(-bw / 2, 0); g.lineTo(-bw / 2, ay + ah / 2); g.lineTo(-aw / 2, ay + ah / 2);
      g.lineTo(-aw / 2, ay - ah / 2); g.lineTo(-bw / 2, ay - ah / 2); g.lineTo(-bw / 2, -h);
      g.lineTo(bw / 2, -h); g.lineTo(bw / 2, ay - ah / 2); g.lineTo(aw / 2, ay - ah / 2);
      g.lineTo(aw / 2, ay + ah / 2); g.lineTo(bw / 2, ay + ah / 2); g.lineTo(bw / 2, 0);
    } else { // broken：上半部斷掉、邊緣不規則
      const hh = h * 0.65;
      g.moveTo(-w / 2, 0); g.lineTo(-w / 2, -hh);
      const steps = 6;
      for (let i = 1; i <= steps; i++) {
        g.lineTo(-w / 2 + (w * i) / steps, -hh - (rng() * 12) + (i === steps ? 8 : 0));
      }
      g.lineTo(w / 2, 0);
    }
    g.closePath();
  }

  const tilt = (rng() - 0.5) * 0.22;
  const tone = 96 + rng() * 26;
  g.save();
  g.translate(bx, by - 2);
  g.rotate(tilt);

  // 厚度：往右後方畫一層較暗的
  g.save(); g.translate(6, -4);
  shape(); g.fillStyle = `rgb(${tone * 0.48},${tone * 0.46},${tone * 0.44})`; g.fill();
  g.restore();

  // 正面：左上亮、右下暗
  shape();
  const gr = g.createLinearGradient(-w / 2, -h, w / 2, 0);
  gr.addColorStop(0, `rgb(${tone * 1.12},${tone * 1.08},${tone})`);
  gr.addColorStop(1, `rgb(${tone * 0.62},${tone * 0.6},${tone * 0.57})`);
  g.fillStyle = gr;
  g.fill();

  // 石頭表面的斑點、青苔、裂痕、刻字
  g.save();
  shape(); g.clip();
  for (let i = 0; i < 260; i++) {
    g.fillStyle = rng() < 0.6 ? 'rgba(0,0,0,0.16)' : 'rgba(255,250,235,0.09)';
    g.fillRect((rng() - 0.5) * w * 1.2, -rng() * h, 1 + rng() * 1.5, 1 + rng() * 1.5);
  }
  const moss = 8 + Math.floor(rng() * 12);
  for (let i = 0; i < moss; i++) {
    const my = rng() < 0.6 ? -rng() * h * 0.3 : -h + rng() * h * 0.25; // 多長在底部和頂部
    const mx = (rng() - 0.5) * w;
    const mr = 2 + rng() * 6;
    const mg = g.createRadialGradient(mx, my, 0, mx, my, mr);
    mg.addColorStop(0, 'rgba(70,92,38,0.65)'); mg.addColorStop(1, 'rgba(50,70,28,0)');
    g.fillStyle = mg;
    g.beginPath(); g.arc(mx, my, mr, 0, Math.PI * 2); g.fill();
  }
  if (kind !== 'cross') {
    g.strokeStyle = 'rgba(0,0,0,0.32)';
    g.lineWidth = 1.4;
    const lines = 2 + Math.floor(rng() * 3);
    for (let i = 0; i < lines; i++) {
      const ly = -h * 0.72 + i * 7, lw = w * (0.5 - i * 0.06);
      g.beginPath(); g.moveTo(-lw / 2, ly); g.lineTo(lw / 2, ly); g.stroke();
    }
  }
  g.strokeStyle = 'rgba(15,12,10,0.6)';
  g.lineWidth = 0.9;
  for (let k = 0; k < 1 + Math.floor(rng() * 2); k++) {
    let x = (rng() - 0.5) * w * 0.8, y = -h * (0.4 + rng() * 0.5);
    g.beginPath(); g.moveTo(x, y);
    for (let i = 0; i < 5; i++) { x += (rng() - 0.5) * 8; y += 3 + rng() * 5; g.lineTo(x, y); }
    g.stroke();
  }
  // 底部被土弄髒
  const dirt = g.createLinearGradient(0, -14, 0, 0);
  dirt.addColorStop(0, 'rgba(40,30,20,0)'); dirt.addColorStop(1, 'rgba(40,30,20,0.7)');
  g.fillStyle = dirt;
  g.fillRect(-w, -14, w * 2, 14);
  g.restore();

  shape();
  g.strokeStyle = 'rgba(0,0,0,0.55)';
  g.lineWidth = 1;
  g.stroke();
  g.restore();

  // 墓碑前面長一點雜草
  g.lineCap = 'round';
  for (let i = 0; i < 14; i++) {
    const x0 = bx + (rng() - 0.5) * 44, hh = 5 + rng() * 12, lean = (rng() - 0.5) * 10;
    g.strokeStyle = `hsl(${45 + rng() * 40},${25 + rng() * 15}%,${15 + rng() * 15}%)`;
    g.lineWidth = 0.8 + rng() * 0.6;
    g.beginPath(); g.moveTo(x0, by + 2); g.quadraticCurveTo(x0, by - hh * 0.6, x0 + lean, by - hh); g.stroke();
  }
  return { c, w: W, h: H, ax: bx, ay: by };
}

// ---------- 建立整個世界 ----------
function buildWorld(mapSize) {
  const rng = makeRng(WORLD.seed);
  const res = Math.min(window.devicePixelRatio || 1, 2);

  const groundTex = makeGroundTexture(rng);
  const mudBlob = makeBlob(rng, 'rgba(18,12,8,0.16)', 70);
  const mossBlob = makeBlob(rng, 'rgba(38,52,22,0.14)', 60);

  const fernSprites = [];
  for (let i = 0; i < 10; i++) fernSprites.push(makeFern(rng, res));
  const grassSprites = [];
  for (let i = 0; i < 8; i++) grassSprites.push(makeGrass(rng, res));
  const graveSprites = [];
  const kinds = ['round', 'square', 'cross', 'broken', 'round', 'square', 'broken', 'round'];
  for (const k of kinds) graveSprites.push(makeGrave(rng, res, k));

  const cx = mapSize / 2, cy = mapSize / 2;
  const nearCenter = (x, y, r) => Math.hypot(x - cx, y - cy) < r;
  const pick = arr => arr[Math.floor(rng() * arr.length)];
  const props = [];

  // 墓碑
  const graves = [];
  let tries = 0;
  while (graves.length < WORLD.graves && tries++ < 3000) {
    const x = 80 + rng() * (mapSize - 160), y = 80 + rng() * (mapSize - 160);
    if (nearCenter(x, y, WORLD.clearRadius + 40)) continue;
    if (graves.some(gv => Math.hypot(gv.x - x, gv.y - y) < 130)) continue;
    const scale = 0.85 + rng() * 0.3;
    const gv = { type: 'grave', x, y, spr: pick(graveSprites), scale, r: 15 * scale };
    graves.push(gv);
    props.push(gv);
    // 墓碑旁邊長幾叢蕨類
    const ferns = Math.floor(rng() * 3);
    for (let i = 0; i < ferns; i++) {
      const a = rng() * Math.PI * 2, d = 30 + rng() * 30;
      props.push({ type: 'fern', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, spr: pick(fernSprites), scale: 0.7 + rng() * 0.4 });
    }
  }

  // 一群一群的蕨類
  for (let i = 0; i < WORLD.fernClusters; i++) {
    const x = rng() * mapSize, y = rng() * mapSize;
    if (nearCenter(x, y, WORLD.clearRadius)) continue;
    const n = 2 + Math.floor(rng() * 5);
    for (let k = 0; k < n; k++) {
      const a = rng() * Math.PI * 2, d = rng() * 70;
      const fx = x + Math.cos(a) * d, fy = y + Math.sin(a) * d;
      if (fx < 0 || fy < 0 || fx > mapSize || fy > mapSize || nearCenter(fx, fy, WORLD.clearRadius)) continue;
      props.push({ type: 'fern', x: fx, y: fy, spr: pick(fernSprites), scale: 0.8 + rng() * 0.6 });
    }
  }

  // 地圖邊緣長滿蕨類，當作自然的邊界
  for (let t = 0; t < mapSize; t += 38) {
    for (const [x, y] of [[t, 0], [t, mapSize], [0, t], [mapSize, t]]) {
      for (let k = 0; k < 2; k++) {
        const inx = x === 0 ? 1 : x === mapSize ? -1 : 0;
        const iny = y === 0 ? 1 : y === mapSize ? -1 : 0;
        const depth = rng() * 70 - 15;
        props.push({
          type: 'fern',
          x: x + inx * depth + (inx === 0 ? (rng() - 0.5) * 30 : 0),
          y: y + iny * depth + (iny === 0 ? (rng() - 0.5) * 30 : 0),
          spr: pick(fernSprites), scale: 1.0 + rng() * 0.6,
        });
      }
    }
  }

  // 雜草
  for (let i = 0; i < WORLD.grassTufts; i++) {
    const x = rng() * mapSize, y = rng() * mapSize;
    if (nearCenter(x, y, 70)) continue;
    props.push({ type: 'grass', x, y, spr: pick(grassSprites), scale: 0.7 + rng() * 0.6 });
  }

  // 地上的濕泥和青苔斑塊
  const decals = [];
  for (let i = 0; i < WORLD.decals; i++) {
    const moss = rng() < 0.35;
    decals.push({
      img: moss ? mossBlob : mudBlob,
      x: rng() * mapSize, y: rng() * mapSize,
      size: 140 + rng() * 260, rot: rng() * Math.PI * 2, a: 0.7 + rng() * 0.3,
    });
  }

  return { groundTex, decals, props, graves };
}
