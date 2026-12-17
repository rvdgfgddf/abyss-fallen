// =====================================================
//  讓圖片在 iPhone 上保持清楚
//  一般的圖每格只有 2 個像素，iPhone 螢幕很細、又常常拉近看，要 4～6 個才夠，放大就糊了
//  所以 iPhone 另外載入 4 個像素的清晰版（assets/map/hd/，tools/render_moon.py 用 hd 模式算的）
//  縮小時先準備好差不多大小的圖再畫，細草才不會閃
// =====================================================
const SHARP = {
  on: typeof CSS !== 'undefined' && CSS.supports('-webkit-touch-callout: none'), // 只有 iPhone、iPad 需要
  steps: 6,       // 大小每減半，中間分成幾種
  done: 0, total: 0, // 清晰版載好幾張、總共幾張
  budget: 4,      // 每格畫面最多花幾毫秒準備，避免頓一下
  left: 0, zoom: 0, still: 0,
};

// 清晰版的尺寸：[寬, 高, 根部 x, 根部 y]（跟 MAP_ART 差不到一格）
const HD_VERSION = '?v=7';
const MAP_ART_HD = {
  tomb0: [145.5, 79.5, 72.5, 42], tomb1: [147.5, 72, 74, 35.5], tomb2: [146.5, 80, 73.5, 42.5], tomb3: [148, 74, 74.5, 36.5],
  gold0: [13.5, 8, 7, 4], gold1: [17.5, 8, 8, 5], gold2: [24, 12.5, 10.5, 6.5],
  grave0: [55.5, 74, 29, 60], grave1: [56, 82, 30, 69], grave2: [52.5, 86.5, 25.5, 72.5], grave3: [64, 86, 31, 70.5], grave4: [68.5, 90.5, 32.5, 75.5],
  grave5: [60.5, 88.5, 32.5, 77.5], grave6: [43.5, 81, 20.5, 70], grave7: [59, 80, 30, 65.5], grass0g: [54.5, 41.5, 25, 35],
  grass1g: [54, 43, 27, 33], grass2g: [59, 50, 26, 45], grass3g: [58, 36.5, 29, 26], stick0: [108, 43.5, 54, 32], stick1: [85.5, 30, 38, 23],
  stick2: [164.5, 62, 67, 20], stick3: [97.5, 23.5, 46.5, 10], leaf0: [168.5, 79.5, 82, 39.5], leaf1: [147, 77.5, 70.5, 39.5],
  leaf2: [115.5, 59, 57.5, 30], leaf3: [191.5, 97.5, 96, 48], fern0r: [77.5, 40, 1, 38], fern0b: [70.5, 80.5, 26.5, 78.5], fern0f: [67, 72, 31, 37],
  fern0l: [73, 54, 72.5, 45], fern0c: [53, 63.5, 0, 61.5], fern1r: [89.5, 65.5, 1, 61.5], fern1b: [88.5, 105.5, 21.5, 103],
  fern1l: [93.5, 56.5, 93, 54.5], fern1f: [102.5, 33.5, 66.5, 17.5], fern1c: [38, 90.5, 38.5, 89.5], fern2b: [100.5, 87.5, 69.5, 85.5],
  fern2l: [87, 77.5, 85, 76], fern2f: [84.5, 71.5, 47.5, 48], fern2c: [60.5, 81.5, 10, 79.5], fern2r: [72, 81.5, 1.5, 69.5],
  fern3f: [135, 90.5, 56.5, 50.5], fern3r: [97.5, 41.5, 0.5, 39], fern3b: [119, 91, 55, 88.5], fern3l: [93.5, 68, 92.5, 52],
  fern3c: [30.5, 108.5, 17.5, 107.5], fern4l: [81, 37, 80, 35], fern4b: [74, 90, 34.5, 87.5], fern4r: [80, 33, 1, 31],
  fern4c: [44, 58.5, -0.5, 56.5], fern4f: [71.5, 72.5, 42, 41.5], fern5r: [71.5, 50, 1.5, 48.5], fern5l: [59, 46.5, 58, 45],
  fern5f: [68, 39.5, 47, 17], fern5b: [61.5, 58.5, 37, 57], fern5c: [35.5, 78.5, 17.5, 77], fern6b: [57.5, 50.5, 56, 49.5],
  fern6l: [74.5, 22.5, 73, 22], fern6f: [57.5, 27, 56, 19], fern6r: [50, 50.5, 48.5, 49], fern6c: [28, 56, 12.5, 54.5], fern7b: [88, 58.5, 42.5, 57],
  fern7l: [60.5, 42, 60, 40.5], fern7f: [91.5, 44, 50, 14.5], fern7r: [66, 63.5, 1, 44.5], fern7c: [17.5, 60.5, 18, 60], fern8l: [71, 37, 69.5, 24],
  fern8f: [53.5, 41, 35, 15.5], fern8b: [55.5, 50.5, 53, 50], fern8r: [51.5, 45.5, 50, 45], fern8c: [55.5, 15.5, 54, 15],
  fern9f: [58, 33.5, 32.5, 14], fern9r: [55.5, 50, 7, 40.5], fern9b: [69.5, 52.5, 48, 51], fern9l: [60, 41.5, 58.5, 40], fern9c: [30, 19, 12, 18.5],
  bed0: [292.5, 141.5, 143, 73.5], bed1: [295.5, 131.5, 139, 70], bed2: [293.5, 141.5, 126, 74], bed3: [321.5, 137, 151.5, 73.5],
  bed4: [304, 141.5, 147, 75], bed5: [290.5, 131.5, 130, 69],
};
// 在背景載入清晰版，載好一張換一張；載不到就繼續用一般的圖
// 地板佔最大片、檔案也最大（4 張共 4 MB），先載；第一次進來在載完前會比較糊，重新整理時已經存在手機裡就很快
function loadHd() {
  if (SHARP.loading || !SHARP.on || !worldArt) return;
  SHARP.loading = true;
  const jobs = [], ground = [];
  for (let i = 0; i < 4; i++) jobs.push(['ground' + i, c => { ground[i] = c; if (ground.filter(Boolean).length === 4) GROUND.hd = ground; }]);
  for (const kind of ['grave', 'tomb', 'stick', 'leaf', 'bed', 'gold']) worldArt[kind + 'Sprites'].forEach((spr, i) => jobs.push([kind + i, c => { spr.hd = hdSprite(kind + i, c); }]));
  for (const kind of ['fern', 'grass']) worldArt[kind + 'Sprites'].forEach((spr, i) => {
    for (const part of kind === 'fern' ? 'blrcf' : 'g') jobs.push([kind + i + part, c => { (spr.hd || (spr.hd = {}))[part] = hdSprite(kind + i + part, c); }]);
  });
  SHARP.total = jobs.length;
  // 一次載 4 張，不跟聲音和怪物的圖搶
  const next = () => {
    const job = jobs.shift();
    if (job) loadArt(job[0], c => { job[1](c); SHARP.done++; next(); }, () => { SHARP.done++; next(); }, 'map/hd', HD_VERSION);
  };
  for (let i = 0; i < 4; i++) next();
}
function hdSprite(name, c) {
  const [w, h, ax, ay] = MAP_ART_HD[name];
  return { c, w, h, ax, ay };
}
// 有清晰版就用清晰版
function fine(spr) {
  return SHARP.on && !mirrored && spr.hd ? spr.hd : spr;
}
function finePlant(sp) {
  if (!SHARP.on || mirrored || !sp.hd || sp.layers.some(l => !sp.hd[l.part])) return sp.layers;
  return sp.layersHd || (sp.layersHd = sp.layers.map(l => Object.assign({ part: l.part }, sp.hd[l.part])));
}
const sharpTemp = document.createElement('canvas');

// spr = { c 圖, w 寬度（遊戲單位）, … }；k = 這個東西自己的縮放。回傳最適合現在畫面大小的圖
function sized(spr, k) {
  if (!SHARP.on || mirrored) return spr.c;
  const need = camT.s * DPR * k * 0.96 / (spr.c.width / spr.w); // 要縮成原圖的幾倍（留一點餘地給風吹的變形）
  if (need >= 1) return spr.c;
  const n = Math.min(SHARP.steps * 3, Math.ceil(-Math.log2(need) * SHARP.steps));
  const made = spr.sizes || (spr.sizes = []);
  if (made[n]) return made[n];
  if (SHARP.left <= 0) return spr.c;
  const start = performance.now();
  made[n] = shrink(spr.c, Math.pow(2, -n / SHARP.steps));
  SHARP.left -= Math.max(0.5, performance.now() - start);
  return made[n];
}
// 每格開始時呼叫：正在縮放畫面時先不準備，停下來 0.3 秒再做
function sharpFrame() {
  loadHd();
  const now = Date.now(), z = camT.s * DPR;
  if (Math.abs(z - SHARP.zoom) > 0.001) { SHARP.zoom = z; SHARP.still = now; }
  SHARP.left = now - SHARP.still > 300 ? Math.min(SHARP.budget, SHARP.left + SHARP.budget) : 0; // 上一格超時的，這一格補回來
}

// 縮小成 f 倍。自己算（Lanczos），每種瀏覽器結果都一樣清楚，不靠瀏覽器的縮圖
function shrink(src, f) {
  const sw = src.width, sh = src.height, w = Math.ceil(sw * f), h = Math.ceil(sh * f);
  sharpTemp.width = sw; sharpTemp.height = sh; // 先複製一份再讀，原圖才會留在顯示卡裡
  const g = sharpTemp.getContext('2d', { willReadFrequently: true });
  g.drawImage(src, 0, 0);
  const from = g.getImageData(0, 0, sw, sh).data, px = new Float32Array(sw * sh * 4);
  for (let i = 0; i < from.length; i += 4) { // 先乘上透明度，邊緣才不會有髒髒的顏色
    const a = from[i + 3];
    if (!a) continue;
    px[i] = from[i] * a; px[i + 1] = from[i + 1] * a; px[i + 2] = from[i + 2] * a; px[i + 3] = a;
  }
  const out = squeeze(squeeze(px, sw, sh, w), sh, w, h); // 左右縮一次、上下縮一次（每次都順便轉 90 度）
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const cg = c.getContext('2d'), img = cg.createImageData(w, h), to = img.data;
  for (let i = 0; i < to.length; i += 4) {
    const a = out[i + 3];
    if (a < 0.5) continue;
    to[i] = out[i] / a; to[i + 1] = out[i + 1] / a; to[i + 2] = out[i + 2] / a; to[i + 3] = a;
  }
  cg.putImageData(img, 0, 0);
  return c;
}
// 把每一列從 n 個點縮成 m 個點，結果轉 90 度放（m 列、每列 rows 個點）
function squeeze(px, n, rows, m) {
  const out = new Float32Array(m * rows * 4), k = n / m, R = 2;
  const sinc = x => x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
  for (let x = 0; x < m; x++) {
    const mid = (x + 0.5) * k - 0.5, a = Math.ceil(mid - R * k), b = Math.floor(mid + R * k), ws = [], at = [];
    let sum = 0;
    for (let i = a; i <= b; i++) {
      const d = (i - mid) / k, v = Math.abs(d) < R ? sinc(d) * sinc(d / R) : 0;
      if (i < 0 || i >= n) { sum += v; continue; } // 圖片外面是透明的
      ws.push(v); at.push(i); sum += v;
    }
    for (let y = 0; y < rows; y++) {
      let r = 0, g = 0, bl = 0, al = 0;
      for (let j = 0; j < ws.length; j++) {
        const q = (y * n + at[j]) * 4, v = ws[j];
        r += px[q] * v; g += px[q + 1] * v; bl += px[q + 2] * v; al += px[q + 3] * v;
      }
      const o = (x * rows + y) * 4;
      out[o] = r / sum; out[o + 1] = g / sum; out[o + 2] = bl / sum; out[o + 3] = al / sum;
    }
  }
  return out;
}
