// ---------- 走路：蕨類叢走不進去，法師和怪物要沿著小路、空地繞過去 ----------
// 進新地圖時把地圖切成小格，先標好哪幾格被蕨類佔住（只算一次）。
// 要去某個地方時，從目的地往外一格一格算「還要走幾步」，大家順著數字變小的方向走。
const WALK = {
  cell: 16,        // 一格多大（世界單位）
  fernReach: 40,   // 蕨類佔多大（× 蕨類本身的大小），差不多是看起來葉子蓋住的地方
  body: 8,         // 人和怪的半徑：離蕨類這麼近也算走不進去
  keep: 3,         // 走路時盡量離蕨類、石板墓幾格遠（太貼著邊走會一直被擋、抖來抖去）
  hug: 2,          // 貼著邊走的代價：每少一格距離，多算幾步（越大越會繞開）
  smooth: 28,      // 法師轉彎要走多遠才轉完（越大越平順，不會左右抖）
  turnRate: 3.2,   // 法師走路時一秒最多轉幾弧度（3.2 ≈ 180 度要 1 秒；越小轉彎越圓、越慢）
  lockDir: 0.6,    // 要走的方向跟法師的圖差不到這麼多（弧度，約 34 度）就照圖的方向走，不會斜著飄
  clear: null,     // clear[格] = 離最近的蕨類幾格
  n: 0, open: null, // open[格] = 1 走得到
  fields: [],      // 算好的「離目的地幾步」，最近用過的留幾張
};

function buildWalk() {
  const C = WALK.cell, n = WALK.n = Math.ceil(MAP_SIZE / C);
  const blocked = new Uint8Array(n * n);
  for (const f of world.props) {
    if (f.type !== 'fern') continue;
    const r = WALK.fernReach * f.scale + WALK.body;
    const i0 = Math.max(0, Math.floor((f.x - r) / C)), i1 = Math.min(n - 1, Math.floor((f.x + r) / C));
    const j0 = Math.max(0, Math.floor((f.y - r) / C)), j1 = Math.min(n - 1, Math.floor((f.y + r) / C));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (Math.hypot(i * C + C / 2 - f.x, j * C + C / 2 - f.y) < r) blocked[j * n + i] = 1;
    }
  }
  // 平躺的石板墓：整塊長方形都走不過去
  for (const g of world.props) {
    if (!g.slab) continue;
    const a = g.slab.along === 'x', hx = (a ? g.slab.len : g.slab.wid) + WALK.body, hy = (a ? g.slab.wid : g.slab.len) + WALK.body;
    for (let j = Math.max(0, Math.floor((g.y - hy) / C)); j <= Math.min(n - 1, Math.floor((g.y + hy) / C)); j++)
      for (let i = Math.max(0, Math.floor((g.x - hx) / C)); i <= Math.min(n - 1, Math.floor((g.x + hx) / C)); i++) {
        if (Math.abs(i * C + C / 2 - g.x) < hx && Math.abs(j * C + C / 2 - g.y) < hy) blocked[j * n + i] = 1;
      }
  }
  // 只留下跟出生點連在一起的地方：被蕨類圍死的小空地當作走不到
  const open = new Uint8Array(n * n), start = walkCell(MAP_SIZE / 2, MAP_SIZE / 2);
  const queue = new Int32Array(n * n);
  let head = 0, tail = 0;
  if (!blocked[start]) { open[start] = 1; queue[tail++] = start; }
  while (head < tail) {
    const k = queue[head++], i = k % n, j = (k - i) / n;
    if (i > 0 && !blocked[k - 1] && !open[k - 1]) { open[k - 1] = 1; queue[tail++] = k - 1; }
    if (i < n - 1 && !blocked[k + 1] && !open[k + 1]) { open[k + 1] = 1; queue[tail++] = k + 1; }
    if (j > 0 && !blocked[k - n] && !open[k - n]) { open[k - n] = 1; queue[tail++] = k - n; }
    if (j < n - 1 && !blocked[k + n] && !open[k + n]) { open[k + n] = 1; queue[tail++] = k + n; }
  }
  WALK.open = open;
  WALK.fields = [];
  // 每一格離走不到的地方（蕨類、地圖邊）有幾格
  const clear = new Uint8Array(n * n).fill(255);
  head = tail = 0;
  for (let k = 0; k < n * n; k++) {
    const i = k % n, j = (k - i) / n;
    if (!open[k]) { clear[k] = 0; queue[tail++] = k; } else if (i === 0 || j === 0 || i === n - 1 || j === n - 1) { clear[k] = 1; queue[tail++] = k; }
  }
  while (head < tail) {
    const k = queue[head++], i = k % n, d = clear[k] + 1;
    if (d > 20) continue;
    if (i > 0 && clear[k - 1] > d) { clear[k - 1] = d; queue[tail++] = k - 1; }
    if (i < n - 1 && clear[k + 1] > d) { clear[k + 1] = d; queue[tail++] = k + 1; }
    if (k >= n && clear[k - n] > d) { clear[k - n] = d; queue[tail++] = k - n; }
    if (k < n * n - n && clear[k + n] > d) { clear[k + n] = d; queue[tail++] = k + n; }
  }
  WALK.clear = clear;
}
// 這格離蕨類幾格
function walkClear(x, y) { return WALK.clear ? WALK.clear[walkCell(x, y)] : 255; }
// 走進這格要算幾步：離蕨類太近的格子算比較多步，路線自然會走在空地中間
function walkCost(k) { const c = WALK.clear[k]; return c >= WALK.keep ? 1 : 1 + (WALK.keep - c) * WALK.hug; }

function walkCell(x, y) {
  const n = WALK.n, C = WALK.cell;
  return clamp(Math.floor(y / C), 0, n - 1) * n + clamp(Math.floor(x / C), 0, n - 1);
}
// 這裡走不走得到
function walkable(x, y) { return !WALK.open || WALK.open[walkCell(x, y)] === 1; }

// 兩點之間可以直直走過去（中間沒有蕨類）。roomy = 而且一路都離蕨類夠遠（起點、終點本來就很近的話，照它們的距離算）
function walkLine(ax, ay, bx, by, roomy) {
  const d = Math.hypot(bx - ax, by - ay), steps = Math.ceil(d / (WALK.cell * 0.5));
  const need = roomy ? Math.min(WALK.keep, walkClear(ax, ay), walkClear(bx, by)) : 1;
  for (let s = 1; s <= steps; s++) {
    const t = s / steps, x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
    if (!walkable(x, y) || (roomy && walkClear(x, y) < need)) return false;
  }
  return true;
}

// 離 (x, y) 最近、走得到的地方（找不到就回傳原地）
function nearestWalkable(x, y, maxR = 160) {
  if (walkable(x, y)) return { x, y };
  const C = WALK.cell;
  for (let r = C; r <= maxR; r += C) {
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (walkable(px, py)) return { x: px, y: py };
    }
  }
  return { x, y };
}

// 從目的地那格往外算：每一格離目的地還要走幾格（走不到 = 65535）
function walkField(target) {
  const fields = WALK.fields;
  for (const f of fields) if (f.target === target) { f.used = time; return f.dist; }
  const n = WALK.n, open = WALK.open, dist = new Uint16Array(n * n).fill(65535);
  // 步數不一樣（貼著蕨類的格子比較貴），所以照「目前最少步數」一桶一桶往外算
  const W = 1 + WALK.keep * WALK.hug + 1, buckets = Array.from({ length: W }, () => []);
  dist[target] = 0; buckets[0].push(target);
  let left = 1;
  for (let d = 0; left > 0; d++) {
    const b = buckets[d % W];
    while (b.length) {
      const k = b.pop(); left--;
      if (dist[k] !== d) continue;
      const i = k % n;
      for (const kk of [i > 0 ? k - 1 : -1, i < n - 1 ? k + 1 : -1, k >= n ? k - n : -1, k < n * n - n ? k + n : -1]) {
        if (kk < 0 || !open[kk]) continue;
        const nd = d + walkCost(kk);
        if (nd < dist[kk]) { dist[kk] = nd; buckets[nd % W].push(kk); left++; }
      }
    }
  }
  fields.push({ target, dist, used: time });
  if (fields.length > 6) { fields.sort((a, b) => b.used - a.used); fields.length = 6; } // 只留最近用過的幾張
  return dist;
}

// 要往 (tx, ty) 去，現在該朝哪個方向走（回傳單位向量）
function walkDir(e, tx, ty) {
  const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy) || 1;
  if (!WALK.open || walkLine(e.x, e.y, tx, ty, true)) return { x: dx / d, y: dy / d }; // 看得到、中間又不會擦過蕨類，就直接走過去
  const goal = nearestWalkable(tx, ty), target = walkCell(goal.x, goal.y);
  const dist = walkField(target), n = WALK.n, C = WALK.cell;
  // 順著數字變小的方向往前看幾格，挑最遠、還能直直走到的那格（路線才不會一格一格歪來歪去）
  let k = walkCell(e.x, e.y), best = null;
  if (dist[k] === 65535) { const s = nearestWalkable(e.x, e.y); k = walkCell(s.x, s.y); }
  for (let step = 0; step < 10 && dist[k] > 0; step++) {
    let next = k;
    for (const o of [-1, 1, -n, n, -n - 1, -n + 1, n - 1, n + 1]) {
      const kk = k + o;
      if (kk >= 0 && kk < n * n && Math.abs((kk % n) - (k % n)) <= 1 && dist[kk] < dist[next]) next = kk;
    }
    if (next === k) break;
    k = next;
    const cx = (k % n) * C + C / 2, cy = Math.floor(k / n) * C + C / 2;
    if (step > 0 && !walkLine(e.x, e.y, cx, cy, true)) break;
    best = { x: cx, y: cy };
  }
  if (!best) return { x: dx / d, y: dy / d };
  const bx = best.x - e.x, by = best.y - e.y, bd = Math.hypot(bx, by) || 1;
  return { x: bx / bd, y: by / bd };
}

// 被推進蕨類裡（怪物互相推擠、碰到墓碑）的話，退回走得到的地方
function stayWalkable(e, ox, oy) {
  if (walkable(e.x, e.y)) return;
  if (walkable(e.x, oy)) { e.y = oy; return; }  // 沿著邊滑過去
  if (walkable(ox, e.y)) { e.x = ox; return; }
  if (walkable(ox, oy)) { e.x = ox; e.y = oy; return; }
  const s = nearestWalkable(e.x, e.y); e.x = s.x; e.y = s.y;
}
