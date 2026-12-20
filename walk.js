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
  arrive: 50,      // 離目的地這麼近時，不再慢慢轉彎，直接轉向走過去（免得繞著目的地轉圈）
  pivot: 1.2,      // 要轉的角度大於這個（弧度，約 70 度）就停下來原地轉身，不邊走邊繞
  pivotDone: 0.15, // 原地轉到只差這麼多（弧度，約 9 度）才開始走
  pivotRate: 16,   // 原地轉身一秒轉幾弧度（16 ≈ 掉頭 0.2 秒，跟圖的轉身速度一樣）
  turnRate: 3.2,   // 法師走路時一秒最多轉幾弧度（3.2 ≈ 180 度要 1 秒；越小轉彎越圓、越慢）
  lockDir: 0.6,    // 要走的方向跟法師的圖差不到這麼多（弧度，約 34 度）就照圖的方向走，不會斜著飄
  clear: null,     // clear[格] = 離最近的蕨類幾格
  n: 0, open: null, // open[格] = 1 走得到
  fields: [],      // 算好的「離目的地幾步」，最近用過的留幾張
  tidy: true,      // 整理地圖：封掉要鑽的小縫和死路小口袋（必經的窄路改成拓寬）
  island: 160,     // 擋路的一小塊（格數，1 格 16×16）小於這個、四周都走得到，就是路中間的孤立小叢
  gap: 3,          // 小縫：寬度不到 gap 格半徑的圓（約 5 格 = 80）走得過去的地方
  pocket: 300,     // 封起小縫後，隔開的地方小於幾格才算小口袋（補滿蕨類）；更大就改成拓寬那條路
};

// 哪幾格被蕨類、石板墓佔住
function walkBlocked() {
  const C = WALK.cell, n = WALK.n = Math.ceil(MAP_SIZE / C);
  const blocked = new Uint8Array(n * n);
  if (world.tidyBlock) for (let k = 0; k < n * n; k++) if (world.tidyBlock[k]) blocked[k] = 1; // 整理地圖時封起來的小縫和小口袋
  for (const f of world.props) {
    if (f.type !== 'fern' || f.fill || f.deco) continue; // 補上去的蕨類、墓碑邊的小蕨類只是畫面，擋路的範圍照 tidyBlock（才不會擠到旁邊的路）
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
  return blocked;
}

// 從某一格往外，連在一起、走得到的格子（4 個方向）
function walkFlood(blocked, start) {
  const n = WALK.n, N = n * n, open = new Uint8Array(N), queue = new Int32Array(N);
  let head = 0, tail = 0;
  if (!blocked[start]) { open[start] = 1; queue[tail++] = start; }
  while (head < tail) {
    const k = queue[head++], i = k % n;
    if (i > 0 && !blocked[k - 1] && !open[k - 1]) { open[k - 1] = 1; queue[tail++] = k - 1; }
    if (i < n - 1 && !blocked[k + 1] && !open[k + 1]) { open[k + 1] = 1; queue[tail++] = k + 1; }
    if (k >= n && !blocked[k - n] && !open[k - n]) { open[k - n] = 1; queue[tail++] = k - n; }
    if (k < N - n && !blocked[k + n] && !open[k + n]) { open[k + n] = 1; queue[tail++] = k + n; }
  }
  return open;
}

// 每一格離走不到的地方（蕨類、地圖邊）有幾格
function walkClearOf(open) {
  const n = WALK.n, N = n * n, clear = new Uint8Array(N).fill(255), queue = new Int32Array(N);
  let head = 0, tail = 0;
  for (let k = 0; k < N; k++) {
    const i = k % n, j = (k - i) / n;
    if (!open[k]) { clear[k] = 0; queue[tail++] = k; } else if (i === 0 || j === 0 || i === n - 1 || j === n - 1) { clear[k] = 1; queue[tail++] = k; }
  }
  while (head < tail) {
    const k = queue[head++], i = k % n, d = clear[k] + 1;
    if (d > 20) continue;
    if (i > 0 && clear[k - 1] > d) { clear[k - 1] = d; queue[tail++] = k - 1; }
    if (i < n - 1 && clear[k + 1] > d) { clear[k + 1] = d; queue[tail++] = k + 1; }
    if (k >= n && clear[k - n] > d) { clear[k - n] = d; queue[tail++] = k - n; }
    if (k < N - n && clear[k + n] > d) { clear[k + n] = d; queue[tail++] = k + n; }
  }
  return clear;
}

// ---------- 地圖整理：不要有要鑽的小縫、死路小口袋（地圖簡單乾淨，路很明確） ----------
// 小縫 = 窄到一個 WALK.gap 格寬的圓走不過去的地方。
// 一般的小縫：補上蕨類封起來；封起來後被隔開的小口袋，也整個補滿蕨類。
// 但如果封起來會隔開一大塊地方（或墜落點），那條就是必經的路：把兩邊的蕨類拿掉，拓寬成正常的路。
function tidyMap(blocked) {
  const n = WALK.n, N = n * n, C = WALK.cell, start = walkCell(MAP_SIZE / 2, MAP_SIZE / 2);
  const pit = world.pit, pitCells = [[50, 0], [-50, 0], [0, 50], [0, -50]].map(([dx, dy]) => walkCell(pit.x + dx, pit.y + dy));
  let open = walkFlood(blocked, start);
  const clear = walkClearOf(open), R = WALK.gap;
  // 寬度夠的地方，往外擴 R-1 格：一個 R 格半徑的圓走得到的範圍；剩下走得到的格子就是小縫
  const cover = new Uint8Array(N), d = new Int8Array(N).fill(-1), q = [];
  for (let k = 0; k < N; k++) if (open[k] && clear[k] >= R) { cover[k] = 1; d[k] = 0; q.push(k); }
  for (let h = 0; h < q.length; h++) {
    const k = q[h], i = k % n;
    if (d[k] >= R - 1) continue;
    for (const nk of [i > 0 ? k - 1 : -1, i < n - 1 ? k + 1 : -1, k - n, k + n])
      if (nk >= 0 && nk < N && open[nk] && d[nk] < 0) { d[nk] = d[k] + 1; cover[nk] = 1; q.push(nk); }
  }
  const crev = new Uint8Array(N);
  for (let k = 0; k < N; k++) if (open[k] && !cover[k]) crev[k] = 1;
  // 小縫連在一起的算一條
  const groups = [], seen = new Uint8Array(N);
  for (let k = 0; k < N; k++) {
    if (!crev[k] || seen[k]) continue;
    const g = [k]; seen[k] = 1;
    for (let h = 0; h < g.length; h++) {
      const x = g[h], i = x % n;
      for (const nk of [i > 0 ? x - 1 : -1, i < n - 1 ? x + 1 : -1, x - n, x + n, i > 0 ? x - n - 1 : -1, i < n - 1 ? x - n + 1 : -1, i > 0 ? x + n - 1 : -1, i < n - 1 ? x + n + 1 : -1])
        if (nk >= 0 && nk < N && crev[nk] && !seen[nk]) { seen[nk] = 1; g.push(nk); }
    }
    groups.push(g);
  }
  const count = o => { let c = 0; for (let k = 0; k < N; k++) c += o[k]; return c; };
  const open0 = open;
  let openN = count(open);
  const widen = [];
  for (const g of groups) {
    for (const k of g) blocked[k] = 1;
    const o2 = walkFlood(blocked, start), c2 = count(o2);
    if (openN - c2 - g.length <= WALK.pocket && pitCells.some(k => o2[k])) { open = o2; openN = c2; } // 封起來，只隔開一個小口袋
    else { for (const k of g) blocked[k] = 0; widen.push(g); } // 必經的路：不封，拓寬
  }
  // 要補蕨類的地方：封起來的小縫，加上被隔開的小口袋。擋路直接記在 tidyBlock，剛好就是這些格子
  const block = new Uint8Array(N), depth = new Int16Array(N).fill(-1), dq = [];
  for (let k = 0; k < N; k++) if (open0[k] && !open[k]) block[k] = 1;
  world.tidyBlock = block;
  // 每一格離還走得到的地方幾格：越裡面，蕨類可以長越大
  for (let k = 0; k < N; k++) if (open[k]) { depth[k] = 0; dq.push(k); }
  for (let h = 0; h < dq.length; h++) {
    const k = dq[h], i = k % n;
    for (const nk of [i > 0 ? k - 1 : -1, i < n - 1 ? k + 1 : -1, k - n, k + n])
      if (nk >= 0 && nk < N && block[nk] && depth[nk] < 0) { depth[nk] = depth[k] + 1; dq.push(nk); }
  }
  const fill = [];
  for (let k = 0; k < N; k++) if (block[k]) fill.push(k);
  fill.sort((a, b) => depth[b] - depth[a]); // 先放裡面大的，邊上再補小的
  const rng = makeRng(world.seed + 31), ferns = worldArt.fernSprites, added = [];
  for (const k of fill) {
    const x = (k % n) * C + C / 2, y = Math.floor(k / n) * C + C / 2;
    // 已經被蕨類蓋住了（看起來的葉子範圍）就不用補
    if (world.propGrid.near(x, y, 80, f => f.type === 'fern' && Math.hypot(f.x - x, f.y - y) < WALK.fernReach * f.scale * 0.75)) continue;
    const scale = clamp(depth[k] * C / WALK.fernReach, 0.5, 1.1) * (0.9 + rng() * 0.2);
    const f = { type: 'fern', fill: true, alpha: 1, x: x + (rng() - 0.5) * 6, y: y + (rng() - 0.5) * 6, spr: ferns[rng() < 0.75 ? Math.floor(rng() * 5) : 5 + Math.floor(rng() * 4)], scale };
    added.push(f); world.props.push(f); world.propGrid.add(f);
  }
  // 必經的窄路：把旁邊的蕨類拿掉，拓寬成正常的路
  let removed = 0;
  if (widen.length) {
    const cells = widen.flat().map(k => [(k % n) * C + C / 2, Math.floor(k / n) * C + C / 2]);
    world.props = world.props.filter(f => {
      if (f.type !== 'fern' || f.fill) return true;
      const reach = WALK.fernReach * f.scale + WALK.body + C * 1.5;
      const hit = cells.some(([x, y]) => Math.abs(x - f.x) < reach && Math.abs(y - f.y) < reach && Math.hypot(x - f.x, y - f.y) < reach);
      if (hit) removed++;
      return !hit;
    });
    const grid = makeGrid(MAP_SIZE, 200);
    for (const p of world.props) grid.add(p);
    world.propGrid = grid;
  }
  world.tidy = { gaps: groups.length, sealed: groups.length - widen.length, widened: widen.length, ferns: added.length, removed };
}

// 路中間單獨一叢的小蕨類（擋路的一小塊，四周都走得到）：拿掉，路才乾淨、走起來直覺。
// 貼著墓碑的那幾叢留著當裝飾，但不擋路（墓碑本身已經會擋）
function clearIslands(blocked) {
  const n = WALK.n, N = n * n, comp = new Int32Array(N).fill(-1), small = [];
  let id = 0;
  for (let k = 0; k < N; k++) {
    if (!blocked[k] || comp[k] >= 0) continue;
    const q = [k]; comp[k] = id; let edge = false;
    for (let h = 0; h < q.length; h++) {
      const x = q[h], i = x % n, j = (x - i) / n;
      if (i === 0 || j === 0 || i === n - 1 || j === n - 1) edge = true;
      for (const nk of [i > 0 ? x - 1 : -1, i < n - 1 ? x + 1 : -1, x - n, x + n])
        if (nk >= 0 && nk < N && blocked[nk] && comp[nk] < 0) { comp[nk] = id; q.push(nk); }
    }
    small[id++] = !edge && q.length <= WALK.island;
  }
  let removed = 0, deco = 0;
  world.props = world.props.filter(f => {
    if (f.type !== 'fern' || f.fill) return true;
    const c = comp[walkCell(f.x, f.y)];
    if (c < 0 || !small[c]) return true;
    if (world.graves.some(g => Math.abs(g.x - f.x) < 70 && Math.abs(g.y - f.y) < 70 && Math.hypot(g.x - f.x, g.y - f.y) < 70)) { f.deco = true; deco++; return true; }
    removed++;
    return false;
  });
  const grid = makeGrid(MAP_SIZE, 200);
  for (const p of world.props) grid.add(p);
  world.propGrid = grid;
  world.islands = { removed, deco };
}

function buildWalk() {
  let blocked = walkBlocked();
  if (WALK.tidy && !world.tidy) { clearIslands(blocked); blocked = walkBlocked(); tidyMap(blocked); blocked = walkBlocked(); }
  // 只留下跟出生點連在一起的地方：被蕨類圍死的小空地當作走不到
  const open = walkFlood(blocked, walkCell(MAP_SIZE / 2, MAP_SIZE / 2));
  WALK.open = open;
  WALK.fields = [];
  WALK.clear = walkClearOf(open);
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
