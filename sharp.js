// =====================================================
//  讓圖片在 iPhone 上保持清楚
//  iPhone 的瀏覽器縮小圖片時，會改用一半細緻度的圖，草和石碑就糊了
//  所以先準備好各種大小的圖，畫的時候挑「差一點點就剛好」的那張，永遠只放大一點點，不縮小
// =====================================================
const SHARP = {
  on: typeof CSS !== 'undefined' && CSS.supports('-webkit-touch-callout: none'), // 只有 iPhone、iPad 需要
  steps: 6,       // 大小每減半，中間分成幾種
  perFrame: 6,    // 每格畫面最多做幾張，避免頓一下
  left: 0,
};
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
  SHARP.left--;
  return (made[n] = shrink(spr.c, Math.pow(2, -n / SHARP.steps)));
}

// 縮小成 f 倍，不失去細節：先放大到目標的兩倍，再剛好縮一半
function shrink(src, f) {
  while (f <= 0.5) { src = half(src, Math.ceil(src.width / 2), Math.ceil(src.height / 2)); f *= 2; }
  if (f > 0.999) return src;
  const w = Math.ceil(src.width * f), h = Math.ceil(src.height * f), g = sharpTemp.getContext('2d');
  sharpTemp.width = w * 2; sharpTemp.height = h * 2;
  g.drawImage(src, 0, 0, w * 2, h * 2);
  return half(sharpTemp, w, h);
}
function half(src, w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(src, 0, 0, w, h);
  return c;
}
