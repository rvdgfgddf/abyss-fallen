// =====================================================
//  墜淵者 — 場景：寫實的泥土地、蕨類草叢、雜草、墓碑
//  圖片在 assets/map/，是用 tools/render_moon.py 在 Blender 算好的（低角度的月光）
//  圖片下載失敗時，才用這裡的程式畫簡單版代替
// =====================================================

const WORLD = {
  graves: 112,        // 墓碑數量
  ferns: 1600,        // 適合長蕨類的地方有幾處
  fernKeep: 0.32,     // 其中多少真的長出蕨類（墓園比較荒涼）
  fernGap: 50,        // 蕨類之間的最小距離
  grassTufts: 3620,   // 雜草數量
  leafPiles: 1500,    // 落葉數量
  sticks: 184,        // 枯枝數量
  pathWidth: 85,      // 泥土小徑的寬度（中心到路邊）
  puddles: 120,       // 水窪數量
  decals: 360,        // 地上的濕泥、青苔斑塊數量
  pitRadius: 42,      // 墜落點洞口的大小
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

// 把東西依位置分格放好，之後只要看附近幾格，地圖再大也不會變慢
function makeGrid(mapSize, cell) {
  const n = Math.ceil(mapSize / cell);
  const cells = Array.from({ length: n * n }, () => []);
  const at = v => Math.max(0, Math.min(n - 1, Math.floor(v / cell)));
  return {
    add(o) { cells[at(o.y) * n + at(o.x)].push(o); },
    // 這個範圍碰到的格子裡，有沒有東西符合 test（找到就停）
    some(x0, y0, x1, y1, test) {
      const i1 = at(x1), j1 = at(y1);
      for (let j = at(y0); j <= j1; j++) {
        for (let i = at(x0); i <= i1; i++) {
          for (const o of cells[j * n + i]) if (test(o)) return true;
        }
      }
      return false;
    },
    // (x, y) 附近 r 以內的格子
    near(x, y, r, test) { return this.some(x - r, y - r, x + r, y + r, test); },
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
const GROUND_ART_WORLD = 1024; // 算好的地面圖：一張 = 世界 1024 單位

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

// ---------- 算好的圖片：[寬, 高, 根部 x, 根部 y]，單位是遊戲像素 ----------
// 名字最後是 s 的是月光下的影子，先畫在地上（shadow.js）
// 蕨類和雜草拆成幾層：b l r c f = 後、左、右、中心、前的葉子、g = 草
const MAP_ART_VERSION = '?v=4'; // 圖有重算就加一，瀏覽器才不會拿到舊圖
const MAP_ART = {
  fern0b: [60, 65, 15, 63],
  fern0c: [33, 35, 0, 34],
  fern0f: [70, 22, 45, 9],
  fern0l: [64, 54, 63, 52],
  fern0r: [61, 31, 1, 28],
  fern0s: [173, 65, 57, 31],
  fern1b: [48, 52, 18, 50],
  fern1c: [35, 41, 0, 39],
  fern1f: [46, 47, 21, 22],
  fern1l: [51, 36, 50, 29],
  fern1r: [54, 27, 1, 25],
  fern1s: [158, 54, 49, 23],
  fern2b: [51, 46, 30, 45],
  fern2c: [30, 59, 15, 58],
  fern2f: [56, 32, 39, 12],
  fern2l: [49, 35, 48, 34],
  fern2r: [59, 38, 1, 37],
  fern2s: [145, 56, 37, 23],
  fern3b: [68, 50, 47, 49],
  fern3c: [28, 18, 11, 17],
  fern3f: [57, 32, 32, 13],
  fern3l: [59, 40, 57, 38],
  fern3r: [54, 48, 7, 39],
  fern3s: [154, 56, 54, 26],
  fern4b: [50, 44, 49, 43],
  fern4c: [24, 48, 11, 47],
  fern4f: [50, 24, 49, 16],
  fern4l: [66, 20, 64, 19],
  fern4r: [45, 42, 43, 41],
  fern4s: [112, 52, 63, 28],
  fern5b: [130, 52, 62, 58],
  fern5c: [39, 36, 26, 9],
  fern5f: [111, 42, 56, 8],
  fern5l: [45, 38, 79, 25],
  fern5r: [86, 59, -12, 40],
  fern5s: [184, 67, 75, 26],
  fern6b: [101, 53, 55, 58],
  fern6c: [38, 31, 12, 36],
  fern6f: [59, 62, 28, 22],
  fern6l: [60, 73, 60, 52],
  fern6r: [67, 65, -15, 40],
  fern6s: [185, 69, 53, 27],
  fern7b: [69, 45, 32, 44],
  fern7c: [18, 48, 10, 47],
  fern7f: [79, 42, 33, 18],
  fern7l: [55, 34, 54, 23],
  fern7r: [57, 20, 1, 19],
  fern7s: [133, 56, 53, 27],
  grass0g: [54, 42, 25, 35],
  grass0s: [83, 28, 17, 9],
  grass1g: [53, 43, 26, 33],
  grass1s: [77, 31, 22, 12],
  grass2g: [58, 50, 25, 45],
  grass2s: [83, 28, 16, 10],
  grass3g: [58, 37, 29, 26],
  grass3s: [72, 26, 22, 12],
  grave0: [78, 98, 41, 78],
  grave0s: [203, 45, 41, 17],
  grave1: [78, 92, 39, 72],
  grave1s: [182, 41, 34, 17],
  grave2: [78, 95, 37, 74],
  grave2s: [187, 41, 36, 17],
  grave3: [82, 85, 40, 65],
  grave3s: [154, 40, 41, 19],
  grave4: [77, 98, 38, 77],
  grave4s: [190, 46, 34, 18],
  grave5: [77, 90, 41, 67],
  grave5s: [182, 43, 41, 17],
  grave6: [77, 79, 37, 56],
  grave6s: [150, 43, 36, 16],
  grave7: [78, 105, 41, 82],
  grave7s: [216, 48, 41, 19],
  stick0: [105, 44, 54, 32],
  stick1: [86, 30, 38, 23],
  stick2: [164, 62, 67, 20],
  stick3: [98, 25, 47, 11],
  leaf0: [169, 80, 82, 40],
  leaf1: [148, 79, 71, 40],
  leaf2: [116, 59, 58, 30],
  leaf3: [191, 98, 96, 48],
  pit: [260, 131, 124, 67],
};

// 網路偶爾會斷一下：沒載到就隔一會兒再試，試 4 次都不行才改用程式畫的
function loadArt(name, onLoad, onFail, dir = 'map', version = dir === 'map' ? MAP_ART_VERSION : '', tries = 4) {
  if (typeof Image === 'undefined') return; // 測試程式裡沒有圖片功能
  const img = new Image();
  img.src = `assets/${dir}/${name}.webp${version}`;
  // 載入時就解壓縮、存進畫布；直接畫圖片的話，瀏覽器會每一幀重新解壓，非常慢
  img.decode().then(() => {
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    c.getContext('2d').drawImage(img, 0, 0);
    onLoad(c);
  }).catch(() => {
    if (tries <= 1) { onFail(); return; }
    setTimeout(() => loadArt(name, onLoad, onFail, dir, version, tries - 1), (5 - tries) * 800);
  });
}

// 影子本來就柔和，縮成一半大小就夠了（省記憶體，手機上也比較不會閃）
function halfSize(c) {
  const h = document.createElement('canvas');
  h.width = Math.ceil(c.width / 2); h.height = Math.ceil(c.height / 2);
  h.getContext('2d').drawImage(c, 0, 0, h.width, h.height);
  c.width = c.height = 0;
  return h;
}

// 一種圖片的所有款式；載好之前 c 是 null（先不畫）
// cast = 有另外一張影子
function artSprites(kind, count, fallback, cast) {
  return Array.from({ length: count }, (_, i) => {
    const name = kind + i, [w, h, ax, ay] = MAP_ART[name];
    const spr = { c: null, w, h, ax, ay };
    loadArt(name, img => { spr.c = img; }, () => Object.assign(spr, fallback(makeRng(i + 1), i)));
    if (cast) loadArt(name + 's', c => { const [sw, sh, sx, sy] = MAP_ART[name + 's']; spr.cast = { c: halfSize(c), w: sw, h: sh, ax: sx, ay: sy }; }, () => {});
    return spr;
  });
}

// 會隨風搖的植物：影子一張，每層葉子各一張。全部載好才一起出現
function plantSprites(kind, count, parts, fallback) {
  return Array.from({ length: count }, (_, i) => {
    const spr = { cast: null, layers: null, x0: 0, y0: 0, x1: 0, y1: 0 };
    let left = parts.length + 1;
    const loaded = {};
    const use = layers => {
      spr.layers = layers;
      // 整叢的範圍（以根部為原點）
      spr.x0 = Math.min(...layers.map(l => -l.ax)); spr.x1 = Math.max(...layers.map(l => l.w - l.ax));
      spr.y0 = Math.min(...layers.map(l => -l.ay)); spr.y1 = Math.max(...layers.map(l => l.h - l.ay));
    };
    let failed = false;
    for (const part of ['s', ...parts]) {
      const name = kind + i + part, [w, h, ax, ay] = MAP_ART[name];
      loadArt(name, c => {
        loaded[part] = { c, w, h, ax, ay, part };
        if (--left || failed) return;
        if (loaded.s) { spr.cast = loaded.s; spr.cast.c = halfSize(spr.cast.c); }
        use([...parts].map(k => loaded[k]));
      }, () => {
        if (failed) return;
        failed = true;
        use([{ ...fallback(makeRng(i + 1)), part: 'g' }]);
      });
    }
    return spr;
  });
}

// 小徑：幾條彎彎的路，直的和橫的互相交叉，每張地圖都不一樣
// 每條路：離地圖中央多遠、彎的幅度、彎的長短、從哪裡開始彎
function makePaths(rng, mapSize) {
  const lanes = () => {
    // 每個方向有一條路經過中央（出生點），兩側再各加一兩條
    const out = [];
    const add = off => {
      const amp = 130 + rng() * 130, len = 290 + rng() * 110, ph = rng() * 6.28;
      out.push({ off: off === 0 ? -amp * Math.sin(ph) : off, amp, len, ph });
    };
    add(0);
    for (const side of [-1, 1]) {
      const n = rng() < 0.3 ? 2 : 1;
      for (let i = 0; i < n; i++) add(side * mapSize * (n === 1 ? 0.2 + rng() * 0.16 : 0.17 + i * 0.19 + rng() * 0.05));
    }
    return out;
  };
  return { across: lanes(), down: lanes() };
}

// 離最近的小徑中心有多遠
function pathDistance(x, y, mapSize, paths) {
  const u = x - mapSize / 2, v = y - mapSize / 2;
  let best = Infinity;
  for (const p of paths.across) best = Math.min(best, Math.abs(v - p.off - p.amp * Math.sin(u / p.len + p.ph)) / 1.27);
  for (const p of paths.down) best = Math.min(best, Math.abs(u - p.off - p.amp * Math.sin(v / p.len + p.ph)) / 1.27);
  return best;
}

// 圖片只載入一次，換地圖時重複使用
let worldArt = null;
function loadWorldArt() {
  const res = Math.min(window.devicePixelRatio || 1, 2);
  const ground = { tex: null, scale: 1 };
  loadArt('ground',
    img => { ground.tex = img; ground.scale = GROUND_ART_WORLD / img.width; },
    () => { ground.tex = makeGroundTexture(makeRng(1)); ground.scale = GROUND_TEX_WORLD / GROUND_TEX_PX; });
  const kinds = ['round', 'square', 'cross', 'broken', 'square', 'round', 'broken', 'round'];
  const fernSprites = plantSprites('fern', 8, 'blrcf', r => makeFern(r, res));
  const grassSprites = plantSprites('grass', 4, 'g', r => makeGrass(r, res));
  const graveSprites = artSprites('grave', 8, (r, i) => makeGrave(r, res, kinds[i]), true);
  const stickSprites = artSprites('stick', 4, () => ({})); // 沒載到枯枝就不畫
  const leafSprites = artSprites('leaf', 4, () => ({}));   // 落葉也一樣

  // 墜落點（圖片載不到時，用簡單的黑洞代替）
  const [w, h, ax, ay] = MAP_ART.pit;
  const pitSprite = { c: null, w, h, ax, ay };
  loadArt('pit', img => { pitSprite.c = img; }, () => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    for (const [k, col] of [[1.25, 'rgba(40,28,18,0.7)'], [1, '#0a0504'], [0.6, '#2a0a04']]) {
      g.fillStyle = col;
      g.beginPath(); g.ellipse(ax, ay, 55 * k, 28 * k, 0, 0, Math.PI * 2); g.fill();
    }
    pitSprite.c = c;
  });

  // 積水：w = 水，g = 水邊的反光點（tools/make_puddles.py 產生；載不到就不畫）
  const puddleSprites = Array.from({ length: 6 }, (_, i) => {
    const spr = { water: null, glint: null };
    loadArt('puddle' + i + 'w', c => { spr.water = c; }, () => {});
    loadArt('puddle' + i + 'g', c => { spr.glint = c; }, () => {});
    return spr;
  });

  const rng = makeRng(7);
  const mudBlob = makeBlob(rng, 'rgba(18,12,8,0.16)', 70);
  const mossBlob = makeBlob(rng, 'rgba(16,20,10,0.2)', 60);
  return { ground, fernSprites, grassSprites, graveSprites, stickSprites, leafSprites, pitSprite, puddleSprites, mudBlob, mossBlob };
}

// ---------- 建立整個世界 ----------
// seed：地圖種子，不同的數字長出不同的地圖（同一個數字每次都一樣）
function buildWorld(mapSize, seed) {
  const rng = makeRng(seed);
  worldArt = worldArt || loadWorldArt();
  const { ground, fernSprites, grassSprites, graveSprites, stickSprites, leafSprites, pitSprite, puddleSprites, mudBlob, mossBlob } = worldArt;
  const paths = makePaths(rng, mapSize);
  const lushPhase = [rng() * 6.28, rng() * 6.28, rng() * 6.28]; // 哪裡茂密、哪裡是空地

  const cx = mapSize / 2, cy = mapSize / 2;
  const nearCenter = (x, y, r) => Math.hypot(x - cx, y - cy) < r;
  const pick = arr => arr[Math.floor(rng() * arr.length)];
  // 大部分是枯萎的蕨類（2～7），少數還有一點灰綠（0、1）
  const pickFern = () => { const k = rng(); return fernSprites[k < 0.14 ? 0 : k < 0.26 ? 1 : 2 + Math.floor(rng() * 6)]; };
  const props = [];
  const graveGrid = makeGrid(mapSize, 160), fernGrid = makeGrid(mapSize, 100);

  // 墜落點：每張地圖只有一個，離出生點有一段距離，要探索才找得到
  const pit = { type: 'pit', x: cx, y: cy, r: WORLD.pitRadius, spr: pitSprite, scale: 1 };
  while (nearCenter(pit.x, pit.y, mapSize * 0.25)) {
    pit.x = 260 + rng() * (mapSize - 520);
    pit.y = 260 + rng() * (mapSize - 520);
  }
  const nearPit = (x, y, r) => Math.hypot(x - pit.x, y - pit.y) < r;

  // 墓碑：不放在路中間
  const graves = [];
  let tries = 0;
  while (graves.length < WORLD.graves && tries++ < 20000) {
    const x = 80 + rng() * (mapSize - 160), y = 80 + rng() * (mapSize - 160);
    if (nearCenter(x, y, WORLD.clearRadius + 40) || pathDistance(x, y, mapSize, paths) < WORLD.pathWidth + 10 || nearPit(x, y, 200)) continue;
    if (graveGrid.near(x, y, 130, gv => Math.hypot(gv.x - x, gv.y - y) < 130)) continue;
    const scale = 0.85 + rng() * 0.3;
    const gv = { type: 'grave', x, y, spr: pick(graveSprites), scale, r: 15 * scale };
    graves.push(gv);
    graveGrid.add(gv);
    props.push(gv);
  }

  // 水窪：大多積在小徑上，離墓碑和墜落點遠一點；出生點附近一定有一個
  const puddles = [], puddleGrid = makeGrid(mapSize, 200), prng = makeRng(seed + 77);
  const onPuddle = (x, y, gap) => puddleGrid.near(x, y, 100 + gap, p => Math.hypot(p.x - x, p.y - y) < p.r * 0.5 + gap);
  tries = 0;
  while (puddles.length < WORLD.puddles && tries++ < 20000) {
    const first = puddles.length === 0, a = prng() * 6.28;
    const x = first ? cx + Math.cos(a) * 120 : 140 + prng() * (mapSize - 280);
    const y = first ? cy + Math.sin(a) * 120 : 140 + prng() * (mapSize - 280);
    const r = first ? 120 : 85 + prng() * 65; // 整片積水的範圍（裡面大部分還是泥土）
    if (!first) {
      if (nearCenter(x, y, 230) || nearPit(x, y, 190)) continue;
      if (pathDistance(x, y, mapSize, paths) > WORLD.pathWidth * 0.8 && prng() < 0.85) continue;
      if (puddleGrid.near(x, y, 190, p => Math.hypot(p.x - x, p.y - y) < 190)) continue;
    }
    if (graveGrid.near(x, y, r + 110, gv => {
      if (Math.hypot(gv.x - x, gv.y - y) < r * 0.45 + 22) return true;
      // 水窪正前方的墓碑會擋住水面
      const down = (gv.x + gv.y - x - y) / 2, side = gv.x - gv.y - x + y;
      return down > 0 && down < r * 0.35 + 55 && Math.abs(side) < r * 0.7;
    })) continue;
    const p = { x, y, r, spr: puddleSprites[Math.floor(prng() * 6)], flip: prng() < 0.5 ? -1 : 1, mirror: [] };
    puddles.push(p);
    puddleGrid.add(p);
  }

  // 蕨類：長在小徑兩旁，一片一片的，彼此不要擠在一起
  const decals = [];
  const ferns = [];
  tries = 0;
  while (ferns.length < WORLD.ferns && tries++ < WORLD.ferns * 12) {
    const x = rng() * mapSize, y = rng() * mapSize;
    const d = pathDistance(x, y, mapSize, paths);
    if (d < WORLD.pathWidth || nearCenter(x, y, WORLD.clearRadius) || nearPit(x, y, 135) || onPuddle(x, y, 22)) continue;
    // 用緩慢起伏的數值決定哪裡茂密、哪裡是空地
    const lush = Math.sin(x / 97 + lushPhase[0]) + Math.sin(y / 113 + lushPhase[1]) + Math.sin((x + y) / 151 + lushPhase[2]);
    if (lush < 0 && rng() < 0.93) continue;
    if (fernGrid.near(x, y, WORLD.fernGap, f => Math.hypot(f.x - x, f.y - y) < WORLD.fernGap)) continue;
    // 墓碑正前方不要被蓋住
    if (graveGrid.near(x, y, 100, gv => { const k = x + y - gv.x - gv.y, s = x - y - gv.x + gv.y; return k > -15 && k < 110 && Math.abs(s) < 70; })) continue;
    const f = { type: 'fern', alpha: 1, x, y, spr: pickFern(), scale: 0.65 + rng() * 0.5 };
    ferns.push(f);
    fernGrid.add(f);
    if (rng() < WORLD.fernKeep) props.push(f);
    // 這些地方的泥土比較暗，像是長過植物
    if (rng() < 0.4) decals.push({ img: mossBlob, x, y, size: 190 + rng() * 120, rot: rng() * 6.28, a: 0.9 });
  }

  // 墓碑旁邊沒人整理，多長一兩叢（在墓碑側後方，不會蓋住碑面）
  for (const g of graves) {
    const n = rng(), count = n < 0.2 ? 0 : n < 0.68 ? 1 : 2;
    let side = rng() < 0.5 ? 1 : -1;
    for (let i = 0; i < count; i++, side = -side) {
      const s = side * (34 + rng() * 22), k = -(4 + rng() * 26); // s = 畫面左右，k = 畫面前後
      const x = g.x + (2 * k + s) / 2, y = g.y + (2 * k - s) / 2;
      if (onPuddle(x, y, 10)) continue;
      props.push({ type: 'fern', alpha: 1, x, y, spr: pickFern(), scale: 0.6 + rng() * 0.35 });
    }
  }

  // 地圖邊緣長滿蕨類，當作自然的邊界
  for (let t = 0; t < mapSize; t += 46) {
    for (const [x, y] of [[t, 0], [t, mapSize], [0, t], [mapSize, t]]) {
      const inx = x === 0 ? 1 : x === mapSize ? -1 : 0;
      const iny = y === 0 ? 1 : y === mapSize ? -1 : 0;
      const depth = rng() * 60 - 15;
      props.push({
        type: 'fern', alpha: 1,
        x: x + inx * depth + (inx === 0 ? (rng() - 0.5) * 30 : 0),
        y: y + iny * depth + (iny === 0 ? (rng() - 0.5) * 30 : 0),
        spr: pickFern(), scale: 0.9 + rng() * 0.5,
      });
    }
  }

  // 雜草：路邊比較多，路中間很少
  for (let i = 0; i < WORLD.grassTufts; i++) {
    const x = rng() * mapSize, y = rng() * mapSize;
    if (nearCenter(x, y, 70) || nearPit(x, y, 85) || onPuddle(x, y, 4) || (pathDistance(x, y, mapSize, paths) < WORLD.pathWidth * 0.75 && rng() < 0.85)) continue;
    props.push({ type: 'grass', alpha: 1, x, y, spr: pick(grassSprites), scale: 0.6 + rng() * 0.5 });
  }

  // 落葉和枯枝：平躺在地上，所以當作地面的一部分，先畫
  const sticks = [];
  for (let i = 0; i < WORLD.leafPiles; i++) {
    const x = rng() * mapSize, y = rng() * mapSize;
    if (nearPit(x, y, 85) || onPuddle(x, y, 20) || (pathDistance(x, y, mapSize, paths) < WORLD.pathWidth && rng() < 0.6)) continue; // 路上被踩過，比較少
    sticks.push({ type: 'stick', x, y, spr: pick(leafSprites), scale: 0.6 + rng() * 0.45 });
  }
  for (let i = 0; i < WORLD.sticks; i++) {
    sticks.push({ type: 'stick', x: rng() * mapSize, y: rng() * mapSize, spr: pick(stickSprites), scale: 0.7 + rng() * 0.45 });
  }

  // 地上的濕泥斑塊（讓重複的地面看不出來）
  for (let i = 0; i < WORLD.decals; i++) {
    decals.push({
      img: mudBlob,
      x: rng() * mapSize, y: rng() * mapSize,
      size: 140 + rng() * 260, rot: rng() * Math.PI * 2, a: 0.3 + rng() * 0.3,
    });
  }

  const propGrid = makeGrid(mapSize, 200);
  for (const p of props) propGrid.add(p);
  // 每個水窪後面有哪些墓碑和草，倒影會映在水裡
  for (const p of puddles) {
    propGrid.near(p.x, p.y, p.r + 110, o => {
      const side = (o.x - o.y) - (p.x - p.y), up = (p.x + p.y - o.x - o.y) / 2;
      if (Math.abs(side) < p.r * 1.5 + 50 && up > -p.r * 0.5 && up < p.r * 0.75 + 75) p.mirror.push(o);
    });
    p.mirror.sort((a, b) => a.x + a.y - b.x - b.y);
  }
  return { seed, paths, pit, puddles, ground, decals, props, propGrid, graves, graveGrid, sticks };
}
