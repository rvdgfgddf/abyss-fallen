// =====================================================
//  墜淵者 — 最簡單版本
//  一張墓地地圖、怪物一群群住在各處，法師自己探索、發現怪物就放火球
// =====================================================

// ---------- 開發者模式：網址加上 ?dev=1 才會開啟 ----------
const DEV_MODE = new URLSearchParams(location.search).has('dev');
const DEV = { god: false, damageMul: 1, speed: 1, damageText: false, manual: false, outerOnly: DEV_MODE && localStorage.getItem('abyss-fallen-dev-outeronly') === '1', walkLog: null, noMonsters: DEV_MODE && localStorage.getItem('abyss-fallen-dev-nomonsters') === '1' }; // 無敵、怪物傷害倍率、遊戲速度、顯示傷害數字、不生怪（開發模式，會記住）

// ---------- 可調整的數值（想改手感就改這裡） ----------
const CONFIG = {
  mapTiles: 60,            // 地圖大小（格數，正方形）
  tile: 64,                // 每格大小（世界單位）

  playerSpeed: 70,         // 法師走路速度（配合走路動作原本的步調；太快腳步會看起來很急）
  runSpeed: 108,           // 法師慢跑速度（配合慢跑動作原本的步調：一輪 0.96 秒跑 104）
  stamina: 100,            // 體力上限：探索時用跑的，跑步會用掉體力
  staminaDrain: 6,         // 跑步時每秒用掉多少體力（100 ÷ 6 ≈ 跑 17 秒）
  staminaRegen: 4,         // 走路、站著、打怪時每秒回復多少體力
  staminaResume: 0.5,      // 體力用完後要回到幾成，才再開始跑（免得跑一步、走一步）
  playerHp: 100,
  hpRegen: 0.2,            // 每秒自動回復多少生命（0.2 = 每 5 秒回 1 點，很慢）
  playerMana: 100,         // 魔力上限
  manaRegen: 10,           // 每秒自動回復多少魔力（越大越好打）
  fireballCost: 15,        // 放一次火球要花多少魔力

  get castRange() { return this.sightRange * this.castRatio; }, // 火球施法距離：怪進到這麼近才開始打，太遠就走過去（跟著視野變大變小）
  castRatio: 0.75,         // 施法距離 = 視野的這個比例（比完全清楚的範圍 sightClear 再小一點：開打時怪一定看得很清楚）
  castKeep: 1.15,          // 已經在打的那隻，退到施法距離的這個倍數外才放手（不然怪在邊緣晃來晃去，法師會走一步停一步）
  castSee: 0.9,            // 怪站的地方，霧要淡到這麼清楚（1 = 完全沒霧）才開始丟火球；霧的邊緣是不規則的，所以不能只看距離
  castKeepSee: 0.7,        // 已經在打的那隻，霧濃到比這個還模糊才放手
  closeIn: 0.8,            // 走過去打怪時，要走到施法距離的這個比例內才停下來（不然怪一動就出範圍，變成走一步停一步）
  fogSpot: 0.1,           // 霧裡看得到怪的影子（畫出來的清楚度到這麼多）就走過去，走到看清楚、打得到再丟火球（不會假裝沒看到）
  castCooldown: 0.9,       // 每幾秒放一次火球
  stuckTime: 0.6,          // 法師想走路卻幾秒沒移動，就算卡住、重新決定要去哪
  fireballSpeed: 380,
  fireballDamage: [19, 26], // 每次傷害在這個範圍內隨機（怪物 40 血，大多兩發打死，偶爾要三發）
  fireballRadius: 50,      // 爆炸範圍

  sightRange: 280,         // 法師的視野：這個距離內的怪才看得到，外面是迷霧（一開始小一點，以後再用裝備或等級變大）
  sightClear: 0.8,         // 視野的這個比例內完全清楚，再外面到視野邊緣慢慢變淡（也是施法距離）
  seenEnough: 0.75,        // 探索的目的地進到視野的這個比例內，就算看過了（看得到沒怪、沒路），換下一個，不用真的走進去

  monsterHp: 40,
  monsterName: '骷髏',  // 怪物的名字（畫面上方顯示用）
  targetShow: 3,       // 打到怪物後，上方的名字和血條留幾秒
  targetRed: 0.12,     // 血條紅色的不透明度（1 = 不透明）
  targetWidth: 90,     // 血條多長（像素）
  targetHeight: 26,    // 血條多粗（像素）
  targetDown: 40,      // 名字和血條再往下移多少（像素）
  monsterSpeed: 45,        // 怪物追人的速度（慢）
  monsterWanderSpeed: 18,  // 怪物平常閒晃的速度
  monsterWanderRange: 90,  // 怪物平常在自己的地盤附近多遠內閒晃
  monsterDamage: 8,        // 碰到法師每次造成的傷害
  monsterHitCooldown: 1.0,
  aggroRange: 150,         // 法師靠近到這個距離，怪物才會發現他
  packAlertRange: 170,     // 一隻怪被打，附近這個距離內的同伴也會一起衝過來
  leashRange: 650,         // 追太遠（離自己地盤超過這個距離）就放棄，回去閒晃

  sleepRange: 900,         // 離法師比這更遠、沒在追人的怪先睡著，不用計算（遠大於視野，看不出來）
  maxMonsters: 105,        // 地圖上最多同時有幾隻怪（法師會走遍整張地圖，太多會來不及回血）
  packSizeMin: 2,          // 怪物一小群幾隻
  packSizeMax: 4,
  packSpread: 2,           // 每群怪彼此隔開的程度（越大越平均、越安全，1 = 完全隨機，很容易一次引來好幾群）
  respawnInterval: 1.5,     // 怪物變少時，每幾秒在遠處長出一群新的
  respawnMinDistance: 650, // 新的怪物至少離法師多遠（不會突然出現在眼前）

  // 等級（只是看著角色慢慢升等，不會改變任何能力）
  maxLevel: 99,
  monsterXp: 10,           // 打死一隻怪得到多少經驗
  xpBase: 50,              // 升級需要的經驗 = xpBase × 等級^xpGrowth
  xpGrowth: 1.5,           // 越大，後面的等級越難升

  // 墜淵層數：從墜落點往下一層，怪物會更強、經驗更多（第 1 層就是上面的數值）
  depthSpeed: 4,           // 每深一層，怪物追人快多少
  depthDamage: 2,          // 每深一層，怪物每次多多少傷害
  depthXp: 5,              // 每深一層，每隻怪多多少經驗

  // 金幣：怪物死掉時掉在地上，法師走過去撿
  goldChance: 0.25,        // 掉金幣的機率（0.25 = 大約四隻掉一堆）
  goldMin: 1,              // 骷髏一堆最少幾枚
  goldMax: 2,              // 骷髏一堆最多幾枚
  goldRare: 0.25,          // 多掉 1 枚的機會（0.25 = 掉錢時四次有一次是 2 金幣，其他都是 1 金幣）
  depthGold: 0,            // 每深一層，金額多幾成（0 = 不管幾層，骷髏都只掉 1～2）
  goldOnGround: 0,         // 地上最多留幾堆，太多時最舊的消失（0 = 不限）
  goldLife: 0,             // 金幣掉在地上幾秒後自動消失（0 = 永遠不消失）
  goldPickup: 16,          // 法師走到離金幣多近就撿起來
  goldSeek: 1,             // 還沒被怪發現時，會走去撿視野多遠以內的金幣（1 = 整個視野）
  goldPickPause: 0.2,      // 走到金幣旁邊，先停幾秒才撿起來
  goldToss: 0.55,          // 金幣從怪物身上拋出去，飛幾秒才落地（落地那一下才有聲音）
  goldScale: 0.65,         // 金幣畫多大（1 = 原本的圖）
  goldTossHeight: 34,      // 拋多高（法師大約 75 高）

  // 網頁被暫停（手機背景、鎖螢幕、電腦睡眠）後回來
  awayMaxHours: 8,         // 最多算幾小時
  awaySimulateMinutes: 10, // 前幾分鐘真的一步步補跑，其餘用打怪速度估算
  awayEfficiency: 1.0,     // 估算部分的效率（1 = 跟平常一樣快）
  awayReportSeconds: 30,   // 暫停超過幾秒，回來才顯示結算
};

// ---------- 畫布 ----------
const canvas = document.getElementById('game');
let ctx = canvas.getContext('2d'); // 畫水面倒影時會暫時換成另一張畫布
let mirrored = false;               // 正在畫倒影（倒影不用畫腳下的影子）
const hud = document.getElementById('hud');
let golds = []; // 掉在地上的金幣 { x, y, amount, flip, size, t }
let gold = 0;   // 法師身上的金幣（撿起來的，會存檔；死掉歸零）
let W = 0, H = 0, DPR = 1;
let maxDpr = 3; // 畫面最高的細緻度（3 = 跟 iPhone 的螢幕一樣細，草和石碑才不會糊）
let SAFE = { l: 0, r: 0, b: 0 }; // 手機瀏海、底部橫條佔掉的寬度

// 用一個看不見的元素量出安全範圍
const safeProbe = document.createElement('div');
safeProbe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;'
  + 'padding:0 var(--safe-r) var(--safe-b) var(--safe-l)';
document.body.appendChild(safeProbe);

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, maxDpr);
  // 用實際看得到的範圍（iPhone 轉向時 innerWidth 有時會慢一步才更新）
  const vv = window.visualViewport;
  // 在背景分頁打開時會是 0，至少當成 1，畫面才不會出錯停住
  W = Math.max(1, Math.round(vv ? vv.width : window.innerWidth));
  H = Math.max(1, Math.round(vv ? vv.height : window.innerHeight));
  canvas.width = W * DPR;
  canvas.height = H * DPR;
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  const cs = getComputedStyle(safeProbe);
  SAFE = { l: parseFloat(cs.paddingLeft) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0 };
}
window.addEventListener('resize', resize);
if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
// 手機轉向：iPhone 轉完之後尺寸才會穩定，所以隔一下再量幾次
window.addEventListener('orientationchange', () => {
  for (const ms of [100, 300, 600]) setTimeout(resize, ms);
});
resize();
// iPhone 的 Chrome 剛開啟時，網頁先在背景準備好才放上螢幕。那時 iPhone 以為螢幕只有 1 倍細，
// 替畫布準備了低解析度的顯示層，之後也不更新：切細緻度也沒用，整個畫面一直糊，重新整理才好。
// 把畫布拿下來馬上放回去，iPhone 就會照現在的螢幕重新準備（同一瞬間完成，畫面不會閃）
function refreshCanvas() {
  const parent = canvas.parentNode, next = canvas.nextSibling;
  if (!parent) return;
  parent.removeChild(canvas);
  parent.insertBefore(canvas, next);
}
for (const ms of [1000, 3000, 8000]) setTimeout(refreshCanvas, ms); // 剛開啟的幾秒內，什麼時候放上螢幕不一定
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshCanvas(); });
window.addEventListener('pageshow', refreshCanvas);
// 量到的細緻度或大小也可能是錯的，之後不會通知。每秒再量一次，不一樣就重設
setInterval(() => {
  if (document.hidden) return;
  const vv = window.visualViewport;
  const w = Math.max(1, Math.round(vv ? vv.width : window.innerWidth)), h = Math.max(1, Math.round(vv ? vv.height : window.innerHeight));
  if (Math.min(window.devicePixelRatio || 1, maxDpr) !== DPR || w !== W || h !== H) { resize(); refreshCanvas(); }
}, 1000);

// ---------- 等角（45 度俯視）座標換算 ----------
// 遊戲邏輯都在平面世界座標 (x, y)，畫的時候轉成斜 45 度
function toScreen(x, y) {
  return { sx: x - y, sy: (x + y) / 2 };
}

// ---------- 地圖 ----------
const MAP_SIZE = CONFIG.mapTiles * CONFIG.tile;
// 場景（泥土地、草叢、墓碑）在 world.js 裡產生
let world = null;         // 現在的地圖，每次 reset() 都會隨機產生一張新的
// 地面一塊一塊貼上去（用重複花紋填滿，在 iPhone 上慢很多）
const GROUND = { tile: null, edge: 4, hd: null };

// 從 (ax, ay) 到 (bx, by) 的直線上，最先擋住的墓碑（沒有就回傳 null）
// pad = 東西本身的半徑，火球約 6
function blockingGrave(ax, ay, bx, by, pad) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  let best = null, bestT = Infinity;
  const m = 20 + pad; // 墓碑最大的半徑 + 東西的半徑
  world.graveGrid.some(Math.min(ax, bx) - m, Math.min(ay, by) - m, Math.max(ax, bx) + m, Math.max(ay, by) + m, g => {
    const t = ((g.x - ax) * dx + (g.y - ay) * dy) / len2;
    if (t < 0 || t > 1) return;
    const px = ax + dx * t, py = ay + dy * t;
    if (Math.hypot(g.x - px, g.y - py) < g.r + pad && t < bestT) { best = g; bestT = t; }
  });
  return best;
}

// 朝 (ux, uy) 方向走 step 的距離；前面有墓碑的話自動往旁邊繞
function moveWithSteering(e, ux, uy, step, radius) {
  const look = 45; // 往前看多遠
  let g = blockingGrave(e.x, e.y, e.x + ux * look, e.y + uy * look, radius);
  // 墜落點是個洞，也要繞過去（除非就是要跳下去）
  const pit = world.pit;
  if (!g && !(e === player && descending) && Math.hypot(e.x + ux * look - pit.x, e.y + uy * look - pit.y) < pit.r + radius) g = pit;
  if (g) {
    // 墓碑在左邊就往右偏，在右邊就往左偏
    const side = ux * (g.y - e.y) - uy * (g.x - e.x) > 0 ? -1 : 1;
    let nx = ux + -uy * side * 1.3, ny = uy + ux * side * 1.3;
    const l = Math.hypot(nx, ny) || 1;
    ux = nx / l; uy = ny / l;
  }
  e.x += ux * step;
  e.y += uy * step;
}

// 往 (tx, ty) 走 step 的距離：蕨類叢會繞過去（walk.js），墓碑會往旁邊閃。回傳走的方向
function walkToward(e, tx, ty, step) {
  const ox = e.x, oy = e.y;
  let v = walkDir(e, tx, ty);
  if (e === player) {
    // 法師轉彎像真的人：身體一秒最多轉 WALK.turnRate（弧度），路線跟著慢慢彎過去；
    // 要轉的角度越大，腳步越慢（掉頭時幾乎停下來轉身，不會原地瞬間翻過去）
    const p = e.heading;
    // 快到目的地了：直接轉向走過去（不然轉彎太慢，會繞著目的地一直轉圈，永遠走不到）
    if (p && Math.hypot(tx - e.x, ty - e.y) > WALK.arrive) {
      const a = 1 - Math.exp(-step / WALK.smooth), x = p.x + (v.x - p.x) * a, y = p.y + (v.y - p.y) * a; // 路線的小修正先抹平
      const want = Math.hypot(x, y) > 0.2 ? Math.atan2(y, x) : Math.atan2(v.y, v.x), cur = Math.atan2(p.y, p.x);
      const gap = angleGap(want, cur), dt = step / (e.running ? CONFIG.runSpeed : CONFIG.playerSpeed); // 這一步花了幾秒（跑步時一步比較長）
      const back = angleGap(Math.atan2(v.y, v.x), cur); // 真正要去的方向（還沒抹平）跟現在差多少：抹平時往回的方向會被抵消掉，所以要另外看
      if (Math.abs(back) > WALK.pivot) e.pivoting = true;            // 開始原地轉身：轉到差不多對準才邁步
      else if (Math.abs(back) < WALK.pivotDone) e.pivoting = false;
      if (e.pivoting) {
        // 要往回走（轉很大）：停下來原地快速轉身，再直直走過去（不要繞一個小圈）
        const h = cur + clamp(back, -WALK.pivotRate * dt, WALK.pivotRate * dt);
        v = { x: Math.cos(h), y: Math.sin(h) };
        step = 0;
        if (Math.abs(back) <= WALK.pivotRate * dt) { e.heading = v = { x: Math.cos(cur + back), y: Math.sin(cur + back) }; e.pivoting = false; } // 轉好了：直接對準
      } else {
        const h = cur + clamp(gap, -WALK.turnRate * dt, WALK.turnRate * dt);
        v = { x: Math.cos(h), y: Math.sin(h) };
        step *= clamp(0.3 + 0.7 * Math.cos(Math.min(Math.PI / 2, Math.abs(gap))), 0.3, 1); // 轉越多走越慢
      }
    }
    e.heading = v;
  }
  // 法師的圖只有 8 個方向：實際走的方向跟圖的方向不一樣時，看起來像斜著飄。
  // 所以要走的方向跟現在的圖差不多時，就照圖的方向走（路線會稍微 Z 字，但腳跟身體一定對得上）
  // 靠近蕨類時不這樣做（照圖的方向走可能會撞進去卡住）；照圖的方向走不動時，也改回照路線走
  if (e === player && e.dir !== undefined && walkClear(e.x, e.y) >= WALK.keep) {
    const a = (1 - e.dir) * Math.PI / 4;
    if (Math.abs(angleGap(Math.atan2(v.y, v.x), a)) < WALK.lockDir) {
      moveWithSteering(e, Math.cos(a), Math.sin(a), step, 12);
      stayWalkable(e, ox, oy);
      if (Math.hypot(e.x - ox, e.y - oy) > step * 0.6) return Math.atan2(v.y, v.x);
      e.x = ox; e.y = oy;
    }
  }
  moveWithSteering(e, v.x, v.y, step, 12);
  stayWalkable(e, ox, oy);
  return Math.atan2(v.y, v.x);
}

// 墓碑會擋路：把角色或怪物推出墓碑外
function pushOutOfGraves(e, radius) {
  const push = g => {
    const dx = e.x - g.x, dy = e.y - g.y;
    const d = Math.hypot(dx, dy) || 0.01;
    const min = g.r + radius;
    if (d < min) { e.x = g.x + dx / d * min; e.y = g.y + dy / d * min; }
  };
  world.graveGrid.near(e.x, e.y, 20 + radius, push);
  if (!(e === player && descending)) push(world.pit); // 也不會掉進墜落點
}

// ---------- 視野與迷霧 ----------
// 沒走過 = 全黑；走過但現在看不到 = 薄霧（看得到地形，看不到怪）；視野內 = 清楚
const FOG_N = 96;                              // 把地圖切成 96 × 96 格來記錄走過的地方
const FOG_CELL = MAP_SIZE / FOG_N;
const explored = new Float32Array(FOG_N * FOG_N); // 每格 0（沒看過）～ 1（看過），邊緣是漸層
let exploredAt = null;      // 上次記錄時法師的位置
let exploredDirty = true;   // 有新的地方被看到，迷霧圖要重畫

// 離視野邊緣多近：1 = 完全看得到，0 = 看不到，邊緣有一段漸層
function sightFade(d) {
  const t = clamp((CONFIG.sightRange - d) / (CONFIG.sightRange * (1 - CONFIG.sightClear)), 0, 1);
  return t * t * (3 - 2 * t);
}
function sightAlpha(e) { return sightFade(Math.hypot(e.x - player.x, e.y - player.y)); }
// 畫面上這個位置的霧有多淡：1 = 完全清楚，0 = 整個被霧蓋住（跟 updateSight 畫的視野一樣）
function clearAt(e) {
  const d = Math.hypot(e.x - player.x, e.y - player.y);
  return fogEdge(d, fogNoise(e.x, e.y, performance.now() / 1000), 0.5, 1.1);
}

// 霧的邊緣不是正圓：用緩慢起伏的數值（-1 ~ 1）讓有些地方凹進來、有些凸出去
function fogNoise(x, y, t) {
  return (Math.sin(x / 61 + Math.sin(y / 83 + t * 0.31) * 1.4 + t * 0.23)
    + Math.sin(y / 53 + Math.sin(x / 97 - t * 0.27) * 1.4 - t * 0.19)
    + Math.sin((x + y) / 37 + t * 0.37) * 0.6 + Math.sin((x - y) / 29 - t * 0.41) * 0.4) / 3;
}
// 離法師 d 的地方有多清楚：從 from 開始變霧，到 to 完全是霧（都是視野的倍數）
function fogEdge(d, noise, from, to) {
  const t = clamp((to - d / CONFIG.sightRange - noise * FOG_WOBBLE) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
}
const FOG_WOBBLE = 0.2;   // 邊緣凹凸的程度（0 = 正圓）
const FOG_REACH = 1.35;   // 霧的邊緣最遠到視野的幾倍

// 把法師現在看得到的範圍記成「走過」
function explore(force) {
  if (!force && exploredAt && Math.hypot(player.x - exploredAt.x, player.y - exploredAt.y) < 12) return;
  exploredAt = { x: player.x, y: player.y };
  const R = CONFIG.sightRange * FOG_REACH;
  const i0 = Math.max(0, Math.floor((player.x - R) / FOG_CELL)), i1 = Math.min(FOG_N - 1, Math.floor((player.x + R) / FOG_CELL));
  const j0 = Math.max(0, Math.floor((player.y - R) / FOG_CELL)), j1 = Math.min(FOG_N - 1, Math.floor((player.y + R) / FOG_CELL));
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const x = (i + 0.5) * FOG_CELL, y = (j + 0.5) * FOG_CELL;
      const v = fogEdge(Math.hypot(x - player.x, y - player.y), fogNoise(x, y, 0), 0.7, 1.15);
      if (v > explored[j * FOG_N + i]) { explored[j * FOG_N + i] = v; exploredDirty = true; }
    }
  }
}
function exploredValue(x, y) {
  return explored[clamp(Math.floor(y / FOG_CELL), 0, FOG_N - 1) * FOG_N + clamp(Math.floor(x / FOG_CELL), 0, FOG_N - 1)];
}

// ---------- 遊戲狀態 ----------
let player, monsters, fireballs, particles, texts;
let lights, scorches, shake;
let respawnTimer, kills, time, gameOver;
let level = 1, xp = 0;  // 等級和目前的經驗
let bestLevel = 1;      // 最高紀錄（硬核模式：死了等級歸零，但紀錄會留著）
let deathInfo = null;   // 死亡時的資料（顯示在死亡畫面）

// 硬核模式：法師死亡，等級、經驗、身上的金幣全部歸零，並且馬上存檔（重新整理也救不回來）
function onDeath() {
  player.hp = 0;
  gameOver = true;
  deathInfo = { level, kills, time, best: bestLevel, depth };
  // 玩家這時候看不到畫面（切到別的分頁、或回來時正在補跑）→ 留下回放
  if (document.hidden || backlog > 0.5) captureReplay = true;
  level = 1;
  xp = 0;
  gold = 0; // 身上的金幣也歸零（硬核：死了什麼都沒有）
  if (typeof showGold === 'function') showGold();
  depth = 1; // 下一世從第 1 層開始
  saveGame();
}

// 從這一級升到下一級需要多少經驗
function xpToNext(lv) {
  return Math.round(CONFIG.xpBase * Math.pow(lv, CONFIG.xpGrowth));
}

// 得到經驗，夠了就升級；quiet = 不顯示升級特效（離開回來一次補算時用）
function gainXp(n, quiet) {
  if (level >= CONFIG.maxLevel) return;
  xp += n;
  while (level < CONFIG.maxLevel && xp >= xpToNext(level)) {
    xp -= xpToNext(level);
    level++;
    if (!quiet) levelUpEffect();
  }
  if (level >= CONFIG.maxLevel) xp = 0;
  bestLevel = Math.max(bestLevel, level);
}

// 升級特效：金色的光從法師身上亮起，加一行字
function levelUpEffect() {
  addText(player.x, player.y, `等級提升！ ${level}`, '#ffd86a', 2.2, true);
  levelUpFx(player.x, player.y);
}
function levelUpFx(x, y) {
  recordEvent(['levelup', x, y]);
  lights.push({ x, y, life: 1.2, max: 1.2, r: 260 });
  for (let i = 0; i < 30; i++) {
    addParticle('ember', x + rand(-18, 18), y + rand(-18, 18), rand(0, 20), {
      vx: rand(-15, 15), vy: rand(-15, 15), vz: rand(40, 110), size: rand(1.5, 2.6), life: rand(0.8, 1.6), drag: 0.97,
    });
  }
}

function reset() {
  world = buildWorld(MAP_SIZE, 1 + Math.floor(Math.random() * 1e9));
  buildWalk();       // 哪裡被蕨類佔住、走不進去（walk.js）
  player = {
    x: MAP_SIZE / 2, y: MAP_SIZE / 2,
    hp: CONFIG.playerHp, mana: CONFIG.playerMana, castTimer: 0, facing: 0, walking: false, hurtFlash: 0,
    stamina: CONFIG.stamina, tired: false, running: false, // 體力；tired = 體力用完了，回到 staminaResume 前只能走
    waypoint: null, waypointTimer: 0, // 探索地圖時要去的地方
    spot: null,                       // 被墓碑擋住時，決定要走過去的位置
    stuckX: 0, stuckY: 0, stuckTime: 0, // 用來發現自己卡在原地
  };
  monsters = [];
  fireballs = [];
  particles = [];
  texts = [];
  lights = [];       // 爆炸瞬間照亮地板的光
  scorches = [];     // 地上的焦痕
  clearBones();      // 地上的骨頭（bones.js）
  golds = [];        // 地上的金幣
  shake = 0;         // 畫面震動強度
  respawnTimer = CONFIG.respawnInterval;
  kills = 0;
  time = 0;
  gameOver = false;
  recFrames = [];
  pitFound = false;
  descending = false;
  // 地圖重新變成全黑，只看得到出生點四周
  explored.fill(0);
  explore(true);
  VISIT.at = new Array(VISIT.n * VISIT.n).fill(-1);
  exploredDirty = true;
  // 一開始地圖上就散布著一群一群的怪（出生點附近留空）
  let guard = 0;
  while (monsters.length < CONFIG.maxMonsters && guard++ < 100) spawnPack(WORLD.clearRadius + 150);
}

// 換一張新地圖繼續冒險：等級、生命、魔力、擊殺數、層數都留著
function enterNewMap() {
  const { hp, mana } = player, k = kills, t = time;
  reset();
  player.hp = hp; player.mana = mana;
  kills = k; time = t;
  fadeIn = 1;
}
let entering = false; // 剛打開網頁，正在補跑離開的時間；補完就換一張新地圖
let fadeIn = 1;       // 剛進入地圖，畫面從黑慢慢亮起（1 = 全黑，0 = 全亮）

// ---------- 墜淵：每張地圖有一個墜落點，可以選擇往下一層 ----------
let depth = 1;          // 現在在第幾層（存檔會記住；死了回到第 1 層）
let pitFound = false;   // 這張地圖的墜落點找到了沒
let descending = false; // 玩家選了要下去，法師正在走過去
const JUMP_TIME = 0.8;  // 跳下去的動作幾秒

function floorSpeed() { return CONFIG.monsterSpeed + CONFIG.depthSpeed * (depth - 1); }
function floorDamage() { return CONFIG.monsterDamage + CONFIG.depthDamage * (depth - 1); }
// ---------- 金幣：怪物死掉時有機會掉一堆在地上，法師走過去撿（地上的不存檔，撿起來的存檔） ----------
function dropGold(x, y, amount) {
  if (amount === undefined) {
    if (Math.random() >= CONFIG.goldChance) return;
    let n = CONFIG.goldMin; // 從最少開始，每多一枚都要再碰一次運氣：錢越多越難掉
    while (n < CONFIG.goldMax && Math.random() < CONFIG.goldRare) n++;
    amount = Math.round(n * (1 + CONFIG.depthGold * (depth - 1)));
  }
  placeGold(x, y, amount, Math.random() < 0.5); // 在怪物死掉的地方直直往上拋、再落回原地
}
// fx, fy = 從哪裡拋出來（怪物身上）；金幣先往上拋、翻幾圈，落到 x, y
function placeGold(x, y, amount, flip, fx = x, fy = y) {
  recordEvent(['gold', x, y, amount, flip, fx, fy]);
  golds.push({ x, y, fx, fy, amount, flip, size: amount < 6 ? 0 : amount < 15 ? 1 : 2, t: time, landed: false }); // 錢越多，堆得越大
  if (CONFIG.goldOnGround && golds.length > CONFIG.goldOnGround) golds.shift();
}
// 金幣在空中：u = 飛了幾成（0～1），回傳現在的位置和離地多高
function goldFlight(g) {
  const u = g.landed === false ? Math.min(1, (time - g.t) / CONFIG.goldToss) : 1;
  return { u, x: g.fx + (g.x - g.fx) * u, y: g.fy + (g.y - g.fy) * u,
    z: 10 * (1 - u) + 4 * CONFIG.goldTossHeight * u * (1 - u) }; // 從腰的高度拋出，畫一道弧線
}
let goldSweep = 0; // 每 5 秒檢查一次：掉在地上超過 goldLife 的金幣拿掉
function updateGold() {
  if (CONFIG.goldLife && (time - goldSweep > 5 || time < goldSweep)) { goldSweep = time; golds = golds.filter(g => time - g.t < CONFIG.goldLife); }
  for (const g of golds) if (g.landed === false && time - g.t >= CONFIG.goldToss) {
    g.landed = true;
    playSound('gold', g.x, g.y, SOUND.gold); // 落地那一下才出聲
  }
}
// 把一堆金幣撿起來，加到身上
function collectGold(g) {
  const i = golds.indexOf(g);
  if (i < 0) return;
  golds.splice(i, 1);
  gold += g.amount;
  recordEvent(['goldget', g.x, g.y]);
  playSound('pickup', g.x, g.y, SOUND.pickup); // 撿東西都用同一聲
  if (typeof showGold === 'function') showGold();
}
// 附近（看得到、沒被卡過）最近的一堆金幣
function nearestGold() {
  let best = null, bd = CONFIG.sightRange * CONFIG.goldSeek;
  for (const g of golds) {
    if (g.landed === false || (g.skipUntil && time < g.skipUntil)) continue;
    const d = Math.hypot(g.x - player.x, g.y - player.y);
    if (d < bd) { bd = d; best = g; }
  }
  return best;
}
function deathReplay0(frames) { return frames.length ? frames[0].t : Infinity; } // 回放從什麼時候開始
// 金幣平躺在地上：在所有人腳下，跟地面一樣被火光照亮、被霧遮住
function drawGold(cam, zoom) {
  const art = worldArt.goldSprites, hw = W / 2 / zoom + 40, hh = H / 2 / zoom + 40;
  for (const g of golds) {
    const sp = art && art[g.size];
    if (!sp || !sp.c) continue; // 圖片還沒載好
    const f = goldFlight(g), s = toScreen(f.x, f.y);
    if (Math.abs(s.sx - cam.sx) > hw || Math.abs(s.sy - cam.sy) > hh || exploredValue(g.x, g.y) === 0) continue;
    const a = fine(sp);
    if (f.u < 1) continue; // 還在空中的畫在後面（drawGoldAir）
    if (g.flip) { ctx.save(); ctx.translate(s.sx * 2, 0); ctx.scale(-1, 1); } // 左右翻面，看起來不會都一樣
    const k = CONFIG.goldScale;
    ctx.drawImage(sized(a, k), s.sx - a.ax * k, s.sy - a.ay * k, a.w * k, a.h * k);
    if (g.flip) ctx.restore();
  }
}
// 落地的金幣上面一直顯示「N 金幣」：半透明黑底、白色字（在夜色和光照之後畫，不會被壓暗）
function drawGoldLabels(cam, zoom) {
  const hw = W / 2 / zoom + 40, hh = H / 2 / zoom + 40;
  ctx.font = '600 9px "Microsoft JhengHei", "PingFang TC", sans-serif'; ctx.textBaseline = 'middle';
  for (const g of golds) {
    if (g.landed === false) continue;
    const s = toScreen(g.x, g.y);
    if (Math.abs(s.sx - cam.sx) > hw || Math.abs(s.sy - cam.sy) > hh || sightAlpha(g) < 0.3) continue;
    const txt = g.amount + ' 金幣', w = ctx.measureText(txt).width + 8, h = 13, y = s.sy - 14;
    ctx.globalAlpha = sightAlpha(g);
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(s.sx - w / 2, y - h / 2, w, h);
    ctx.fillStyle = '#ffffff'; ctx.fillText(txt, s.sx, y + 0.5);
  }
  ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic';
}
// 還在空中的金幣：畫在所有人和植物上面，也不被夜色壓暗（不然很小又很暗，幾乎看不到在飛）
function drawGoldAir(cam, zoom) {
  const art = worldArt.goldSprites, hw = W / 2 / zoom + 40, hh = H / 2 / zoom + 40;
  for (const g of golds) {
    if (g.landed !== false) continue;
    const sp = art && art[g.size];
    if (!sp || !sp.c) continue;
    const f = goldFlight(g), s = toScreen(f.x, f.y);
    if (f.u >= 1 || Math.abs(s.sx - cam.sx) > hw || Math.abs(s.sy - cam.sy) > hh || exploredValue(g.x, g.y) === 0) continue;
    const a = fine(sp), k = 1 - f.z / (CONFIG.goldTossHeight + 10);
    ctx.fillStyle = `rgba(0,0,0,${0.4 * k})`; // 地上的小影子：金幣越低越深
    ctx.beginPath(); ctx.ellipse(s.sx, s.sy, 7 * (0.6 + 0.4 * k), 3.5 * (0.6 + 0.4 * k), 0, 0, Math.PI * 2); ctx.fill();
    const big = (1 + 0.35 * (1 - f.u)) * CONFIG.goldScale; // 不翻轉，一直正面朝上；剛拋出時大一點
    ctx.save(); ctx.translate(s.sx, s.sy - f.z);
    ctx.scale((g.flip ? -1 : 1) * big, big);
    ctx.drawImage(sized(a, 1), -a.ax, -a.ay, a.w, a.h);
    ctx.restore();
  }
}

function floorXp() { return CONFIG.monsterXp + CONFIG.depthXp * (depth - 1); }

// 墜落點進入視野 → 發現了
function lookForPit() {
  if (pitFound || sightAlpha(world.pit) < 0.5) return;
  pitFound = true;
  addText(world.pit.x, world.pit.y, '發現墜落點', '#ff8a4a', 2.6, true);
}
// 跳下去的動作：法師移到洞口中央往下掉
function updateJump(dt) {
  player.jump += dt;
  player.walking = false;
  player.x += (world.pit.x - player.x) * Math.min(1, dt * 7);
  player.y += (world.pit.y - player.y) * Math.min(1, dt * 7);
}
// 到下一層
function descend() {
  depth++;
  enterNewMap();
  saveGame();
  beginFall();
}

// ---------- 墜落開場：往下一層時，先墜落，浮現地名，再慢慢亮起來 ----------
const FALL = {
  text: 0.9,   // 「正在進入墜淵」到第幾秒
  name: 2.4,   // 地名到第幾秒，然後地圖開始亮起
  end: 3.4,    // 到第幾秒完全亮
};
const PLACE_A = ['枯骨', '無名', '血霧', '沉默', '腐葉', '斷碑', '寒鴉', '灰燼', '哭嚎', '遺忘', '暗月', '鏽刃', '殘燭', '黑泥', '無歸', '殘夢'];
const PLACE_B = ['墓園', '荒塚', '葬地', '亡者林', '墳場', '幽徑', '埋骨地', '古墓群', '長眠地', '亂葬崗'];
let intro = null;       // 正在播放的墜落開場：t = 播到第幾秒，name = 地名
let pendingToast = null; // 開場時先不顯示的提示，地圖亮起來再出現

// 地名由地圖種子決定：同一張地圖永遠是同一個名字
function placeName(seed) {
  const rng = makeRng(seed ^ 0x5bd1e995);
  return PLACE_A[Math.floor(rng() * PLACE_A.length)] + PLACE_B[Math.floor(rng() * PLACE_B.length)];
}
function beginFall() {
  // 玩家看不到畫面（在背景、或正在補跑離開的時間）就不用播
  if (document.hidden || entering || awayReport) return;
  fadeIn = 0;
  intro = { t: 0, name: placeName(world.seed) };
}
function endFall() {
  intro = null;
  flushToast();
}
function flushToast() {
  if (!pendingToast) return;
  const html = pendingToast;
  pendingToast = null;
  showToast(html);
}
// 地圖還沒開始亮起來：遊戲先停著，等玩家看得到才開始
function fallPaused() { return intro !== null && intro.t < FALL.name; }

// ---------- 縮放畫面：手機兩指開合，電腦用滑鼠滾輪 ----------
const ZOOM_KEY = 'abyss-fallen-zoom';
const ZOOM_MIN = 0.5, ZOOM_MAX = 1.5; // 最大只能放到 1.5 倍
let zoomMax = ZOOM_MAX;
let userZoom = 0; // 玩家調過的縮放；0 = 還沒調過，用預設值
try { userZoom = clamp(parseFloat(localStorage.getItem(ZOOM_KEY)) || 0, 0, ZOOM_MAX); } catch (e) { /* 讀不到就用預設 */ }

function viewZoom() {
  return userZoom || (Math.min(W, H) < 600 ? 0.8 : 1);
}
function setZoom(z) {
  userZoom = clamp(z, ZOOM_MIN, zoomMax);
}
function saveZoom() {
  try { localStorage.setItem(ZOOM_KEY, userZoom); } catch (e) { /* 存不了就算了 */ }
}

const fingers = new Map(); // 正按在畫面上的手指
let pinch = null;          // 開始縮放時的兩指距離和縮放值
function fingerGap() {
  const [a, b] = [...fingers.values()];
  return Math.hypot(a.x - b.x, a.y - b.y) || 1;
}
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'touch') return;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  pinch = fingers.size === 2 ? { gap: fingerGap(), zoom: viewZoom() } : null;
});
window.addEventListener('pointermove', e => {
  if (!fingers.has(e.pointerId)) return;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch) setZoom(pinch.zoom * fingerGap() / pinch.gap);
});
for (const type of ['pointerup', 'pointercancel']) {
  window.addEventListener(type, e => {
    if (!fingers.delete(e.pointerId)) return;
    if (pinch) saveZoom();
    pinch = null;
  });
}
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  setZoom(viewZoom() * Math.exp(-e.deltaY * 0.001));
  saveZoom();
}, { passive: false });
// iPhone：不要讓 Safari 把整個網頁放大，只縮放遊戲畫面
document.addEventListener('gesturestart', e => e.preventDefault());

// 遊戲結束後點一下重來
window.addEventListener('pointerdown', () => {
  if (entering) return;         // 還在補跑離開的時間
  if (fallPaused()) { intro.t = FALL.name; return; } // 墜落開場：點一下直接亮起來
  if (replaying) endReplay();   // 回放中：跳過回放
  else if (gameOver) { reset(); fadeIn = 1; } // 死亡畫面：換一張新地圖重來
});

// ---------- 怪物：一小群一小群住在地圖各處 ----------
const MAP_EDGE = 70; // 離地圖邊緣至少多遠
// 在地圖上找一個空地（不在墓碑上、離法師至少 minDist）
function findSpot(minDist) {
  for (let i = 0; i < 60; i++) {
    const x = rand(MAP_EDGE, MAP_SIZE - MAP_EDGE), y = rand(MAP_EDGE, MAP_SIZE - MAP_EDGE);
    if (Math.hypot(x - player.x, y - player.y) < minDist || !walkable(x, y)) continue;
    if (Math.hypot(x - world.pit.x, y - world.pit.y) < world.pit.r + 50) continue;
    if (world.graveGrid.near(x, y, 60, g => Math.hypot(g.x - x, g.y - y) < g.r + 40)) continue;
    return { x, y };
  }
  return null;
}

// 記住地圖每一區上次去過（看過）的時間，法師才會走遍整張地圖，不會一直在中間打轉。視野看得到的就算去過了
const VISIT = { cell: 240, reach: 340, n: Math.ceil(MAP_SIZE / 240), at: [] }; // at：上次去過的時間，沒去過是 -1
function markVisited() {
  const V = VISIT, lo = v => Math.max(0, Math.floor((v - V.reach) / V.cell)), hi = v => Math.min(V.n - 1, Math.floor((v + V.reach) / V.cell));
  for (let j = lo(player.y); j <= hi(player.y); j++) {
    for (let i = lo(player.x); i <= hi(player.x); i++) {
      if (Math.hypot((i + 0.5) * V.cell - player.x, (j + 0.5) * V.cell - player.y) < V.reach) V.at[j * V.n + i] = time;
    }
  }
}

// 下一個要去探索的地方：還沒走過的裡面挑最近的；全部走過了，就挑很久沒去、又不會太遠的
function findUnexplored(minDist) {
  let best = null, bestD = Infinity, old = null, oldScore = -1;
  for (let i = 0; i < 40; i++) {
    const s = findSpot(minDist);
    if (!s) continue;
    const d = dist(player, s);
    if (exploredValue(s.x, s.y) < 0.5 && d < bestD) { bestD = d; best = s; }
    const at = VISIT.at[Math.floor(s.y / VISIT.cell) * VISIT.n + Math.floor(s.x / VISIT.cell)];
    const score = (at < 0 ? time + 600 : time - at) / (d + 800);
    if (score > oldScore) { oldScore = score; old = s; }
  }
  return best || old;
}

// ---------- 探索順序：先沿著外圈繞一圈，再探中間，探完再重來 ----------
// 外圈：離地圖邊 EXPLORE.inset 的一圈（不貼邊），從左邊開始往上、往右、往下、往左（順時針）一個一個點走過去。
//   繞的時候，外圈外側（靠地圖邊）這一輪還沒看過的死角，順路先走過去看一眼（遠遠已經看到的就不用去）。
// 中間：外圈繞完後，去這一輪還沒看過的中間地方。都看過了就再繞一圈。
const EXPLORE = {
  inset: 0.16,   // 「中間」從離地圖邊多遠開始算（地圖寬的比例）
  wallCell: 64,  // 貼牆繞外圈時，路線的格子大小（也就是離牆大約多遠）
  wallGap: 40,
  inward: 0.31,  // 路線上的點最多往空地中間挪多遠（視野的比例；離牆遠一點，不要太貼邊，但牆邊要在看清楚的範圍 clear 內）
  clearWant: 12, // 挪到離蕨類這麼多格（WALK.cell）就夠了   // 格子中心離蕨類至少這麼遠，才當成路線上的點
  arrive: 60,    // 走到外圈的點這麼近，就換下一個點
  skip: 320,     // 前面這麼近、直直走得到、中間都看過了的點：直接跳過去（看得到沒怪的死路不用走到底）
  look: 200,     // 最多往前看幾個點
  backtrack: 2,  // 前面看過的那段沿著圈走，比直接過去遠這麼多倍（再加 200），就直接過去
  holeMin: 4,    // 中間的蕨類叢至少這麼多格（wallCell）才繞
  holeUnseen: 0.3, // 蕨類叢旁邊的路，外圈繞完還有這個比例沒看過，才要繞
  mergeGap: 1,   // 要繞的蕨類叢之間的路，寬度在這個兩倍格數內，就合成一大塊一起繞
  recent: 90,    // 幾秒內走過的路算「剛走過」
  recentCost: 4, // 剛走過的路，規劃路線時算成幾倍遠（盡量不馬上走回頭路，除非是死路只能退出來）
  leftFirst: 0, // 探中間先探左邊：每往右 1 單位，當成多走這麼多
  planBase: 300,
  minGain: 12,    // 探中間：站過去至少看得到這麼多格（cell）沒看過的，才值得去 // 探中間挑點時，距離再加這麼多（免得一直挑腳邊只多看一點點的地方）
  turnCost: 500, // 探中間：往順時針多轉 1 弧度，當成多走這麼遠（越大越照順時針繞，越小越挑近的）
  inner: 300,    // 中間 = 比外圈再往內多少
  cell: 96,      // 記錄「這一輪看過沒」的格子大小
  clear: 0.62,   // 視野的這個比例內算「看清楚」：跟畫面上的霧一致（updateSight 的霧在這裡面清楚度 0.9 以上，再外面就看得到霧了）
  touch: 90,     // 法師經過路線點這麼近，就算走到那個點了（撿錢、打怪時經過也算）
  ringArea: 0.5, // 外圈的路線點，四周這麼遠（視野的比例）內都看清楚了，才可以跳過不走
  seen: 0.64,    // 視野的這個比例內就算看過了（要看清楚，不是霧裡模模糊糊的）
};
// 繞外圈的進度：以地圖中心看過去的角度，從左邊（0）開始順時針一圈到 2π
function ringProgress(x, y) {
  const a = Math.atan2(y - MAP_SIZE / 2, x - MAP_SIZE / 2) - Math.PI;
  return ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
}
// 探索像人一樣靠左走：
// 外圈：左手貼著地圖外圍的牆走一圈（死路會走進去再退出來）。
// 中間：繞完外圈，中間還沒看過的蕨類叢（靠得近的合成一大塊），沿外圍順時針繞一圈。
// 下一輪：走到最近的外圈，從那裡開始再繞（不用走回左邊）。
// 路線的格子大小 EXPLORE.wallCell，離蕨類夠遠的格子才算走得到
const WALL_OFF = [[-1, 0], [-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1]]; // 左、左上、上、右上、右、右下、下、左下（順時針）
function wallGrid() {
  const C = EXPLORE.wallCell, n = Math.ceil(MAP_SIZE / C), N = n * n, need = EXPLORE.wallGap / WALK.cell;
  const ok = new Uint8Array(N), pos = new Array(N);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const p = nearestWalkable((i + 0.5) * C, (j + 0.5) * C, C / 2);
    if (walkable(p.x, p.y) && WALK.open[walkCell(p.x, p.y)] && walkClear(p.x, p.y) >= need) { ok[j * n + i] = 1; pos[j * n + i] = p; }
  }
  return { n, ok, pos, used: new Uint8Array(N) }; // used = 已經繞過（和旁邊）的格子
}
// 跟 seed 連在一起、還沒繞過的格子
function wallComponent(w, seed) {
  const { n } = w, S = new Uint8Array(n * n), q = [seed]; S[seed] = 1;
  for (let h = 0; h < q.length; h++) {
    const k = q[h], i = k % n, j = (k - i) / n;
    for (const [dx, dy] of WALL_OFF) {
      const a = i + dx, b = j + dy, m = b * n + a;
      if (a >= 0 && b >= 0 && a < n && b < n && w.ok[m] && !w.used[m] && !S[m]) { S[m] = 1; q.push(m); }
    }
  }
  return S;
}
// 下一圈：從法師最近、左邊是牆的格子出發，左手貼牆繞一圈。first = 第一圈（從法師那一排最左邊出發）
function exploreLap(w, first) {
  const { n } = w, N = n * n, C = EXPLORE.wallCell;
  // 離法師最近、還沒繞過的格子 → 它所在的那一塊
  let seed = -1, bestD = Infinity;
  for (let k = 0; k < N; k++) if (w.ok[k] && !w.used[k]) { const d = dist(player, w.pos[k]); if (d < bestD) { bestD = d; seed = k; } }
  if (seed < 0) return null;
  const S = wallComponent(w, seed);
  let start = -1;
  if (first) { // 法師那一排（找不到就往上下找）最左邊的格子：左邊一定是外圍的牆
    const jp = clamp(Math.floor(player.y / C), 0, n - 1);
    for (let d = 0; d < n && start < 0; d++) for (const j of [jp - d, jp + d]) {
      if (j < 0 || j >= n || start >= 0) continue;
      for (let i = 0; i < n; i++) if (S[j * n + i]) { start = j * n + i; break; }
    }
  } else { // 這一塊裡，左邊是牆、離法師最近的格子
    bestD = Infinity;
    for (let k = 0; k < N; k++) if (S[k] && (k % n === 0 || !S[k - 1])) { const d = dist(player, w.pos[k]); if (d < bestD) { bestD = d; start = k; } }
  }
  // 沿著牆走（Moore 描邊）：從「剛剛是牆的方向」開始順時針找下一個走得到的格子
  const path = [start];
  let cur = start, back = 0; // back = 牆在現在這格的哪個方向（一開始是左邊）
  for (let step = 0; step < N * 4; step++) {
    const ci = cur % n, cj = (cur - ci) / n;
    let found = -1, prev = back;
    for (let t = 1; t <= 8; t++) {
      const d = (back + t) % 8, a = ci + WALL_OFF[d][0], b = cj + WALL_OFF[d][1];
      if (a >= 0 && b >= 0 && a < n && b < n && S[b * n + a]) { found = d; break; }
      prev = d;
    }
    if (found < 0) break; // 只有一格
    const next = (cj + WALL_OFF[found][1]) * n + ci + WALL_OFF[found][0];
    if (cur === start && path.length > 2 && next === path[1]) break; // 繞回起點，而且要往同一個方向走：一圈完成
    const wi = WALL_OFF[prev][0] - WALL_OFF[found][0], wj = WALL_OFF[prev][1] - WALL_OFF[found][1];
    back = WALL_OFF.findIndex(o => o[0] === wi && o[1] === wj);
    if (back < 0) back = (found + 4) % 8;
    cur = next;
    path.push(cur);
  }
  const pts = [];
  for (const k of path) { const p = w.pos[k]; if (!pts.length || pts[pts.length - 1] !== p) pts.push(p); }
  return pts.map(awayFromWall);
}
// 中間的蕨類叢（不連到地圖邊的那些），每一叢的格子
function holeComps(w) {
  const { n, ok } = w, N = n * n, seen = new Uint8Array(N), out = [];
  for (let k0 = 0; k0 < N; k0++) {
    if (ok[k0] || seen[k0]) continue;
    const q = [k0]; seen[k0] = 1; let edge = false;
    for (let h = 0; h < q.length; h++) {
      const k = q[h], i = k % n, j = (k - i) / n;
      if (i === 0 || j === 0 || i === n - 1 || j === n - 1) edge = true;
      for (const [dx, dy] of WALL_OFF) { const a = i + dx, b = j + dy, m = b * n + a; if (a >= 0 && b >= 0 && a < n && b < n && !ok[m] && !seen[m]) { seen[m] = 1; q.push(m); } }
    }
    if (!edge && q.length >= EXPLORE.holeMin) out.push(q);
  }
  return out;
}
// 把一組格子往外擴 r 格（8 個方向）
function growCells(M, n, r) {
  const out = new Uint8Array(n * n);
  for (let k = 0; k < n * n; k++) if (M[k]) { const i = k % n, j = (k - i) / n; for (let b = j - r; b <= j + r; b++) for (let a = i - r; a <= i + r; a++) if (a >= 0 && b >= 0 && a < n && b < n) out[b * n + a] = 1; }
  return out;
}
// 繞外圈之後要繞的中間路線：
// 1. 每一叢蕨類旁邊（外擴一格）的路，還有 holeUnseen 以上沒看過，才要繞（外圈時就看到的不繞）
// 2. 要繞的蕨類叢之間的路很窄（mergeGap 格內），就合成一大塊
// 3. 每一大塊沿著外圍（外擴一格）順時針繞一圈，蕨類在右手邊
function middleLoops(ex) {
  const w = ex.wall, { n } = w, N = n * n, C = EXPLORE.cell;
  if (!w.holeCells) w.holeCells = holeComps(w);
  const unseenAt = p => !ex.seen[Math.floor(p.y / C) * ex.n + Math.floor(p.x / C)];
  const M = new Uint8Array(N);
  for (const cells of w.holeCells) {
    const H = new Uint8Array(N); for (const k of cells) H[k] = 1;
    const ring = growCells(H, n, 1); let tot = 0, un = 0;
    for (let k = 0; k < N; k++) if (ring[k] && !H[k] && w.ok[k]) { tot++; if (unseenAt(w.pos[k])) un++; }
    if (tot && un / tot >= EXPLORE.holeUnseen) for (const k of cells) M[k] = 1;
  }
  // 窄路填起來：往外擴再縮回來（只在要繞的蕨類叢之間）
  const G = EXPLORE.mergeGap, grown = growCells(M, n, G), closed = new Uint8Array(N);
  const notGrown = new Uint8Array(N); for (let k = 0; k < N; k++) notGrown[k] = grown[k] ? 0 : 1;
  const shrink = growCells(notGrown, n, G);
  for (let k = 0; k < N; k++) closed[k] = M[k] || (grown[k] && !shrink[k]) ? 1 : 0;
  // 每一大塊
  const done = new Uint8Array(N), loops = [];
  for (let k0 = 0; k0 < N; k0++) {
    if (!closed[k0] || done[k0]) continue;
    const q = [k0]; done[k0] = 1;
    for (let h = 0; h < q.length; h++) {
      const k = q[h], i = k % n, j = (k - i) / n;
      for (const [dx, dy] of WALL_OFF) { const a = i + dx, b = j + dy, m = b * n + a; if (a >= 0 && b >= 0 && a < n && b < n && closed[m] && !done[m]) { done[m] = 1; q.push(m); } }
    }
    const B = new Uint8Array(N); for (const k of q) B[k] = 1;
    const R1 = growCells(B, n, 1);
    let start = -1; for (let k = 0; k < N && start < 0; k++) if (R1[k]) start = k;
    const pts = [];
    for (const k of mooreTrace(R1, n, start)) {
      if (B[k]) continue;
      const p = w.pos[k] || nearestWalkable((k % n + 0.5) * EXPLORE.wallCell, (Math.floor(k / n) + 0.5) * EXPLORE.wallCell, EXPLORE.wallCell);
      if (!walkable(p.x, p.y) || !WALK.open[walkCell(p.x, p.y)]) continue;
      if (!pts.length || pts[pts.length - 1] !== p) pts.push(p);
    }
    if (pts.length > 2) loops.push(pts.map(awayFromWall));
  }
  return loops;
}
// 沿著一塊格子的外框走一圈（Moore 描邊），start 的左邊要是外面
function mooreTrace(S, n, start) {
  const N = n * n, path = [start];
  let cur = start, back = 0;
  for (let step = 0; step < N * 4; step++) {
    const ci = cur % n, cj = (cur - ci) / n;
    let found = -1, prev = back;
    for (let t = 1; t <= 8; t++) {
      const d = (back + t) % 8, a = ci + WALL_OFF[d][0], b = cj + WALL_OFF[d][1];
      if (a >= 0 && b >= 0 && a < n && b < n && S[b * n + a]) { found = d; break; }
      prev = d;
    }
    if (found < 0) break;
    const next = (cj + WALL_OFF[found][1]) * n + ci + WALL_OFF[found][0];
    if (cur === start && path.length > 2 && next === path[1]) break;
    const wi = WALL_OFF[prev][0] - WALL_OFF[found][0], wj = WALL_OFF[prev][1] - WALL_OFF[found][1];
    back = WALL_OFF.findIndex(o => o[0] === wi && o[1] === wj);
    if (back < 0) back = (found + 4) % 8;
    cur = next; path.push(cur);
  }
  return path;
}
// 下一叢要繞的蕨類叢：還有沒看過的地方、離法師最近的那叢；從離法師最近的那一點開始繞
function nextHole(ex) {
  const C = EXPLORE.cell, unseenAt = p => !ex.seen[Math.floor(p.y / C) * ex.n + Math.floor(p.x / C)];
  let best = -1, bestX = Infinity, bestI = 0;
  ex.holes.forEach((loop, h) => { // 先探左邊：最左邊那塊先繞
    if (ex.holesDone.has(h) || !loop.some(unseenAt)) return;
    const x = Math.min(...loop.map(p => p.x));
    if (x < bestX) { bestX = x; best = h; }
  });
  if (best < 0) return null;
  let bd = Infinity; ex.holes[best].forEach((p, i) => { const d = dist(player, p); if (d < bd) { bd = d; bestI = i; } }); // 從離法師最近的那一點開始繞
  ex.holesDone.add(best);
  const loop = ex.holes[best];
  return loop.slice(bestI).concat(loop.slice(0, bestI), [loop[bestI]]); // 繞完一整圈回到起點
}
// 站在 p，視野裡還有幾格（EXPLORE.cell）沒看過
function middleGain(ex, p) {
  const r = CONFIG.sightRange * EXPLORE.seen;
  let g = 0;
  for (const c of ex.cells) if (!c.skip && !ex.seen[c.k] && Math.abs(c.x - p.x) < r && Math.abs(c.y - p.y) < r && dist(c, p) < r) g++;
  return g;
}
// 探中間：挑一個「站過去能看到最多沒看過的地方、又不會太遠」的點，規劃走過去的路。
// 剛走過的路（EXPLORE.recent 秒內）要多算 recentCost 倍的距離，所以會盡量繞別的路，不馬上走回頭路。
// 視野看得到、裡面沒東西的死路，站進去也看不到新東西，不會被挑到
function planMiddle(ex) {
  const w = ex.wall, { n } = w, N = n * n, C = EXPLORE.wallCell, r = CONFIG.sightRange * EXPLORE.seen;
  const U = ex.cells.filter(c => !c.skip && !ex.seen[c.k]);
  if (!U.length) return null;
  // 法師所在（附近）的格子
  let s = -1, sd = Infinity;
  const pi = Math.floor(player.x / C), pj = Math.floor(player.y / C);
  for (let b = pj - 2; b <= pj + 2; b++) for (let a = pi - 2; a <= pi + 2; a++) { if (a < 0 || b < 0 || a >= n || b >= n) continue; const k = b * n + a; if (w.ok[k]) { const d = dist(player, w.pos[k]); if (d < sd) { sd = d; s = k; } } }
  if (s < 0) return null;
  // 從法師出發，到每一格要走多遠（剛走過的格子算比較遠）
  const D = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), done = new Uint8Array(N);
  D[s] = 0;
  for (;;) { // 格子不多（約 60×60），每次挑還沒定下來、最近的那格就好
    let k = -1, d = Infinity;
    for (let m = 0; m < N; m++) if (!done[m] && D[m] < d) { d = D[m]; k = m; }
    if (k < 0) break;
    done[k] = 1;
    const i = k % n, j = (k - i) / n;
    for (const [dx, dy] of WALL_OFF) {
      const a = i + dx, b = j + dy; if (a < 0 || b < 0 || a >= n || b >= n) continue;
      const m = b * n + a; if (!w.ok[m]) continue;
      if (dx && dy && (!w.ok[j * n + a] || !w.ok[b * n + i])) continue; // 斜走不能切牆角
      const recent = time - ex.walkT[m] < EXPLORE.recent;
      const nd = d + C * (dx && dy ? 1.414 : 1) * (recent ? EXPLORE.recentCost : 1);
      if (nd < D[m]) { D[m] = nd; from[m] = k; }
    }
  }
  // 每一格的分數 = 站在那裡看得到幾格沒看過的 ÷（走過去的距離 + 一點）
  let best = -1, bestS = 0;
  for (let k = 0; k < N; k++) {
    if (!w.ok[k] || D[k] === Infinity) continue;
    const p = w.pos[k];
    let g = 0; for (const c of U) if (Math.abs(c.x - p.x) < r && Math.abs(c.y - p.y) < r && dist(c, p) < r) g++;
    if (g < EXPLORE.minGain) continue; // 只看得到一點點沒看過的角落：不特地去
    const sc = g / (D[k] + EXPLORE.planBase + p.x * EXPLORE.leftFirst); // 越右邊算越遠：先探左邊
    if (sc > bestS) { bestS = sc; best = k; }
  }
  if (best < 0) return null;
  const path = []; for (let k = best; k !== s && k >= 0; k = from[k]) path.push(w.pos[k]); path.reverse();
  const pts = path.filter((p, i) => i % 2 === 1 || i === path.length - 1).map(awayFromWall); // 每兩格一個點就夠了
  return pts.length ? { pts, goal: w.pos[best] } : null;
}
// 路線上的點往空地中間挪一點：附近 EXPLORE.inward（乘上視野）內，離蕨類比較遠（最多到 clearWant 格）的位置
function awayFromWall(p) {
  const R = EXPLORE.inward * CONFIG.sightRange, want = EXPLORE.clearWant, s = WALK.cell;
  let best = p, bestC = Math.min(want, walkClear(p.x, p.y)), bestD = 0;
  for (let dy = -R; dy <= R; dy += s) for (let dx = -R; dx <= R; dx += s) {
    const d = Math.hypot(dx, dy); if (d > R) continue;
    const x = p.x + dx, y = p.y + dy;
    if (!walkable(x, y) || !WALK.open[walkCell(x, y)]) continue;
    const c = Math.min(want, walkClear(x, y));
    if (c > bestC || (c === bestC && d < bestD)) { best = { x, y }; bestC = c; bestD = d; }
  }
  return best;
}
// 從 a 直直走到 b，中間有沒有被蕨類擋住
function straightWalk(a, b) {
  const len = dist(a, b), steps = Math.ceil(len / 12);
  for (let s = 1; s < steps; s++) { const x = a.x + (b.x - a.x) * s / steps, y = a.y + (b.y - a.y) * s / steps; if (!walkable(x, y) || walkClear(x, y) < 1) return false; }
  return true;
}
// 地圖上每一格（EXPLORE.cell）：走得到的話，記下中心點、屬於外側還是中間、繞外圈的進度
function exploreCells() {
  const C = EXPLORE.cell, n = Math.ceil(MAP_SIZE / C), lo = MAP_SIZE * EXPLORE.inset + EXPLORE.inner, hi = MAP_SIZE - lo, cells = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const p = nearestWalkable((i + 0.5) * C, (j + 0.5) * C, C / 2);
    if (!walkable(p.x, p.y) || !WALK.open[walkCell(p.x, p.y)]) continue;
    const middle = p.x > lo && p.x < hi && p.y > lo && p.y < hi;
    cells.push({ k: j * n + i, x: p.x, y: p.y, middle, prog: ringProgress(p.x, p.y) });
  }
  return { n, cells };
}
// 視野裡的格子都記成「這一輪看過了」（每一格都呼叫）
function markSeen() {
  const ex = player.explore;
  if (!ex) return;
  const C = EXPLORE.cell, n = ex.n, r = CONFIG.sightRange * EXPLORE.seen;
  const i0 = Math.max(0, Math.floor((player.x - r) / C)), i1 = Math.min(n - 1, Math.floor((player.x + r) / C));
  const j0 = Math.max(0, Math.floor((player.y - r) / C)), j1 = Math.min(n - 1, Math.floor((player.y + r) / C));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    if (Math.hypot((i + 0.5) * C - player.x, (j + 0.5) * C - player.y) < r) ex.seen[j * n + i] = 1;
  }
  // 細的「看清楚了」（走路格子 16 一格）：用來判斷某個地方四周是不是都看清楚了
  const F = WALK.cell, fn = WALK.n, fr = CONFIG.sightRange * EXPLORE.clear, fi = Math.floor(player.x / F), fj = Math.floor(player.y / F), R2 = Math.ceil(fr / F);
  for (let j = Math.max(0, fj - R2); j <= Math.min(fn - 1, fj + R2); j++) for (let i = Math.max(0, fi - R2); i <= Math.min(fn - 1, fi + R2); i++) {
    if (((i + 0.5) * F - player.x) ** 2 + ((j + 0.5) * F - player.y) ** 2 < fr * fr) ex.fine[j * fn + i] = 1;
  }
  // 走過的路記下時間（之後去別的地方時，剛走過的路要多算距離，盡量不馬上走回頭路）
  const w = ex.wall, wi = Math.floor(player.x / EXPLORE.wallCell), wj = Math.floor(player.y / EXPLORE.wallCell);
  for (let b = wj - 1; b <= wj + 1; b++) for (let a = wi - 1; a <= wi + 1; a++) if (a >= 0 && b >= 0 && a < w.n && b < w.n) ex.walkT[b * w.n + a] = time; // 旁邊一格也算走過（平行的路也算）
  // 前面要走的圈上的點：視野裡看得到的記下來（看得到就不用走過去）
  // 不管在做什麼（撿錢、打怪），經過前面路線點的旁邊就記下來；從現在要去的點開始，連續經過的點都算走過了
  // （撿完錢不會再走回去；死路的進去和出來很近，但最裡面沒走到，就不會被跳過）
  if (!ex.middle && ex.i < ex.ring.length) {
    const T = EXPLORE.touch;
    for (let j = ex.i; j < Math.min(ex.ring.length, ex.i + EXPLORE.look); j++) if (Math.abs(ex.ring[j].x - player.x) < T && dist(player, ex.ring[j]) < T) ex.touched[j] = 1;
    const i0 = ex.i;
    while (ex.i < ex.ring.length && ex.touched[ex.i]) ex.ringSeen[ex.i++] = 1;
    if (ex.i !== i0) ex.target = null;
  }
  // 路線點本身看得到還不夠：點的四周（到牆邊）都看清楚了，才算看過、可以跳過
  if (!ex.middle) for (let j = ex.i; j < ex.ring.length; j++) if (!ex.ringSeen[j] && Math.abs(ex.ring[j].x - player.x) < r && dist(player, ex.ring[j]) < r && areaClear(ex, ex.ring[j])) ex.ringSeen[j] = 1;
}
// p 四周 ringArea 內可以走的地方，是不是都看清楚了
function areaClear(ex, p) {
  const F = WALK.cell, fn = WALK.n, A = EXPLORE.ringArea * CONFIG.sightRange, R2 = Math.ceil(A / F), fi = Math.floor(p.x / F), fj = Math.floor(p.y / F);
  if (!ex.blk) ex.blk = walkBlocked();
  for (let j = Math.max(0, fj - R2); j <= Math.min(fn - 1, fj + R2); j++) for (let i = Math.max(0, fi - R2); i <= Math.min(fn - 1, fi + R2); i++) {
    const k = j * fn + i;
    if (ex.fine[k] || ex.blk[k] || !WALK.open[k]) continue;
    if (((i + 0.5) * F - p.x) ** 2 + ((j + 0.5) * F - p.y) ** 2 < A * A) return false;
  }
  return true;
}
// 換一圈要走的路線
function setRing(ex, ring) { ex.ring = ring; ex.ringSeen = new Uint8Array(ring.length); ex.touched = new Uint8Array(ring.length); ex.i = 0; }
// 往前看：前面一段路（例如一條死路，走進去再出來）在視野裡都看過了，而且終點就在旁邊、直直走得到，
// 就不用走進去，直接跳到終點（裡面有怪或掉東西，打怪、撿東西會自己處理）
function skipSeenRing(ex) {
  let k = ex.i;
  for (let j = ex.i + 1; j < Math.min(ex.ring.length, ex.i + EXPLORE.look); j++) {
    if (!ex.ringSeen[j]) break;
    if (dist(player, ex.ring[j]) < EXPLORE.skip && straightWalk(player, ex.ring[j])) k = j;
  }
  // 前面一大段剛剛都看過了（例如從死路退出來，要沿著剛走過的路繞回去）：
  // 沿著圈走比直接過去遠很多，就直接走去下一個還沒看過的點（走最短的路，通常會經過比較久以前走過的地方，怪可能重生了）
  let j0 = -1, along = 0;
  for (let j = ex.i + 1; j < Math.min(ex.ring.length, ex.i + EXPLORE.look); j++) {
    along += dist(ex.ring[j - 1], ex.ring[j]);
    if (!ex.ringSeen[j]) { j0 = j; break; } // 這一圈還沒看過
  }
  if (j0 > k && along > dist(player, ex.ring[j0]) * EXPLORE.backtrack + 200) k = j0;
  if (k === ex.i) return false;
  ex.i = k; return true;
}
// 打完怪、撿完東西回來探索：不回去原本的目標點（常常已經在身後了），
// 從現在的位置重新挑：外圈就接最近的那個點往下走，中間就重新規劃
function resumeExplore() {
  const ex = player.explore; if (!ex) return;
  ex.target = null;
  if (ex.middle) { ex.plan = null; return; }
  let bi = -1, bd = Infinity;
  for (let j = ex.i; j < Math.min(ex.ring.length, ex.i + EXPLORE.look); j++) { const d = dist(player, ex.ring[j]); if (d < bd) { bd = d; bi = j; } }
  if (bi < 0) return;
  // 從原本的點往前，到身邊最近的點為止：剛剛視野已經看到的點都跳過；還沒看到的（例如死路裡面）還是要去
  const F = WALK.cell, fn = WALK.n;
  const looked = p => ex.fine[Math.floor(p.y / F) * fn + Math.floor(p.x / F)];
  while (ex.i < bi && (looked(ex.ring[ex.i]) || ex.touched[ex.i])) ex.ringSeen[ex.i++] = 1;
}
// 現在要去哪裡探索
function exploreTarget() {
  let ex = player.explore;
  if (!ex) {
    const { n, cells } = exploreCells();
    const wall = wallGrid();
    const ring = exploreLap(wall, true) || [];
    ex = player.explore = { fine: new Uint8Array(WALK.n * WALK.n), walkT: new Float32Array(wall.n * wall.n).fill(-1e9), wall, ring, ringSeen: new Uint8Array(ring.length), touched: new Uint8Array(ring.length), ring0: ring, lap: 0, cells, n, seen: new Uint8Array(n * n), i: 0, middle: false, target: null, until: 0, round: 0 }; // round：已經探索完幾輪；lap：這一輪第幾圈
    markSeen();
  }
  // 走圈的時候每一格都往前看：死路裡面一看得到就折回來
  if (!ex.middle && ex.target && !ex.target.cell && ex.i < ex.ring.length && skipSeenRing(ex)) { ex.target = ex.ring[ex.i]; ex.until = time + 5 + dist(player, ex.target) / CONFIG.playerSpeed * 2; }
  const t = ex.target;
  // 去死角（或中間）：那一格看到了就算到了；去外圈的點：要走到很近
  const done = !t || time > ex.until || (t.cell ? ex.seen[t.cell.k] : dist(player, t) < EXPLORE.arrive);
  if (!done) return t;
  if (t && t.cell && time > ex.until) t.cell.skip = true;   // 走太久還是看不到（走不到）：這一輪不去了
  if (t && !t.cell && !ex.middle) ex.i++;                    // 外圈這個點走到了（或走太久）：下一個
  const unseen = () => ex.cells.some(c => !c.skip && !ex.seen[c.k]);
  // 外圈繞完了：把外圈和旁邊 lapGap 格當成牆，剩下的路再靠左繞一圈（中間那一圈）
  // 開發模式「只繞外圈」：外圈繞完就當成這一輪看完了，直接從最近的地方再繞一圈
  const outerDone = DEV.outerOnly && !ex.middle && ex.lap === 0 && ex.i >= ex.ring.length;
  // 外圈（或中間一塊）繞完了：還有沒看過的地方，就去繞下一塊中間的蕨類叢（最左邊的先）
  if (!outerDone && !ex.middle && ex.i >= ex.ring.length && unseen()) {
    if (ex.lap === 0) { ex.holesDone = new Set(); ex.holes = middleLoops(ex); }
    const loop = nextHole(ex);
    if (loop) { setRing(ex, loop); ex.lap = 1; }
  }
  if (!ex.middle && ex.i >= ex.ring.length) { ex.middle = true; ex.plan = null; }
  let next = null;
  if (outerDone) next = null;
  else if (!ex.middle) {
    skipSeenRing(ex);
    next = ex.ring[ex.i];
  } else {
    // 中間：照著規劃好的路一點一點走；目的地已經看不到新東西了（或走完了），就重新規劃
    const plan = ex.plan;
    if (plan && plan.pts.length && t === plan.pts[0]) plan.pts.shift();
    if (!plan || !plan.pts.length || middleGain(ex, plan.goal) < EXPLORE.minGain) ex.plan = planMiddle(ex);
    next = ex.plan && ex.plan.pts[0];
  }
  if (!next) { // 整張地圖這一輪都看過了：走到最近的外圈，從那裡開始再靠左繞一輪
    ex.middle = false; ex.round++; ex.seen.fill(0); ex.fine.fill(0); for (const c of ex.cells) c.skip = false; markSeen();
    const ring = ex.ring0;
    let bi = 0, bd = Infinity;
    for (let i = 0; i < ring.length; i++) { const d = dist(player, ring[i]); if (d < bd) { bd = d; bi = i; } }
    setRing(ex, ring.slice(bi).concat(ring.slice(0, bi))); ex.lap = 0;
    next = ex.ring[0] || { x: MAP_SIZE / 2, y: MAP_SIZE / 2 };
  }
  ex.target = next;
  ex.until = time + 5 + dist(player, next) / CONFIG.playerSpeed * 2; // 走太久（走不到）就換下一個
  return next;
}

function spawnMonsterAt(x, y, home, pack) {
  ({ x, y } = nearestWalkable(x, y)); // 不要長在蕨類叢裡
  const wobble = Math.random() * 10; // 每隻的節奏和面向都不一樣
  monsters.push({
    x, y, hp: CONFIG.monsterHp, maxHp: CONFIG.monsterHp,
    hitTimer: 0, flash: 0, wobble,
    lastX: x, lastY: y, pace: 0, walking: false, step: wobble % 1,   // 走路動作（skeleton.js）
    face: wobble, dir: faceToDir(wobble), frame: SKELETON.walkFrames,
    state: 'idle',               // idle = 閒晃，chase = 追法師
    home,                        // 自己的地盤
    pack,                        // 同一群的編號
    wander: { x, y }, pause: rand(0, 2),
  });
}

let packId = 0;
// 新的一群要住哪裡：挑幾個地方，選離其他怪最遠的，免得好幾群擠在一起，一次全部衝過來
function findPackSpot(minDist) {
  let best = null, bestGap = -1;
  for (let i = 0; i < CONFIG.packSpread; i++) {
    const s = findSpot(minDist);
    if (!s) continue;
    let gap = Infinity;
    for (const m of monsters) gap = Math.min(gap, Math.hypot(m.home.x - s.x, m.home.y - s.y));
    if (gap > bestGap) { bestGap = gap; best = s; }
  }
  return best;
}
function spawnPack(minDist) {
  if (DEV.noMonsters) return; // 開發模式把怪物關掉了：不生
  const spot = findPackSpot(minDist);
  if (!spot) return;
  const n = CONFIG.packSizeMin + Math.floor(Math.random() * (CONFIG.packSizeMax - CONFIG.packSizeMin + 1));
  packId++;
  for (let i = 0; i < n && monsters.length < CONFIG.maxMonsters; i++) {
    spawnMonsterAt(spot.x + rand(-40, 40), spot.y + rand(-40, 40), spot, packId);
  }
}

// 怪物發現法師：開始追，順便叫附近同一群的同伴
function aggro(m) {
  if (m.state === 'chase') return;
  m.state = 'chase';
  for (const o of monsters) {
    if (o !== m && o.state !== 'chase' && dist(o, m) < CONFIG.packAlertRange) {
      o.state = 'chase';
    }
  }
}

// ---------- 陣亡回放 ----------
// 遊戲一直記錄最近 8 秒的戰況。法師如果在玩家看不到的時候死掉，
// 等玩家回到畫面，就先播放陣亡前 8 秒，讓玩家知道是怎麼死的。
const REPLAY_SECONDS = 8;
let recFrames = [];        // 最近 8 秒，每一步一格
let curEvents = [];        // 這一步發生的特效（爆炸、噴血、傷害數字…）
let captureReplay = false; // 剛剛死了，要把記錄存成回放
let deathReplay = null;    // 等玩家回來要播的回放
let replaying = null;      // 正在播放的回放

function recordEvent(ev) {
  if (!replaying) curEvents.push(ev);
}

function recordFrame() {
  recFrames.push({
    t: time, lv: gameOver && deathInfo ? deathInfo.level : level,
    p: { x: player.x, y: player.y, hp: player.hp, mana: player.mana, facing: player.facing, walking: player.walking, dir: player.dir, frame: player.frame, runAnim: player.runAnim, castF: player.castF, hurtFlash: player.hurtFlash },
    m: monsters.filter(m => !m.asleep).map(m => ({ x: m.x, y: m.y, hp: m.hp, maxHp: m.maxHp, flash: m.flash, wobble: m.wobble, dir: m.dir, frame: m.frame })),
    f: fireballs.map(f => ({ x: f.x, y: f.y, z0: f.z0, aim: f.aim, vx: f.vx, vy: f.vy, seed: f.seed, traveled: f.traveled })),
    ev: curEvents,
  });
  curEvents = [];
  if (recFrames.length > REPLAY_SECONDS * 30) recFrames.shift();
}

function startReplay() {
  replaying = {
    frames: deathReplay, i: 0, acc: 0, hold: 0,
    saved: { player, monsters, fireballs, particles, texts, lights, scorches, bones, golds, time, level, gameOver },
  };
  deathReplay = null;
  golds = golds.filter(g => g.t < deathReplay0(replaying.frames)); // 回放期間掉的，回放時再掉一次
  particles = []; texts = []; lights = []; scorches = []; bones = []; if (typeof wadeRings !== 'undefined') wadeRings.length = 0;
  gameOver = false;
  applyFrame(replaying.frames[0]);
}

function applyFrame(fr) {
  player = Object.assign({}, fr.p);
  monsters = fr.m;
  fireballs = fr.f;
  time = fr.t;
  level = fr.lv;
  for (const ev of fr.ev) replayEvent(ev);
}

function replayEvent(ev) {
  const [type, x, y] = ev;
  if (type === 'cast') castFx(x, y, ev[3]);
  else if (type === 'explode') explodeFx(x, y);
  else if (type === 'chips') emitStoneChips({ x, y });
  else if (type === 'bones') dropBones(x, y, ev[3], ev[4], ev[5]);
  else if (type === 'gold') placeGold(x, y, ev[3], ev[4], ev[5], ev[6]);
  else if (type === 'goldget') { const i = golds.findIndex(g => g.x === x && g.y === y); if (i >= 0) golds.splice(i, 1); } // 回放：金幣被撿走
  else if (type === 'levelup') levelUpFx(x, y);
  else if (type === 'text') addText(x, y, ev[3], ev[4], ev[5], ev[6], ev[7]);
}

function updateReplay(dt) {
  const r = replaying;
  r.acc += dt;
  while (r.acc >= STEP && r.i < r.frames.length - 1) {
    r.acc -= STEP;
    r.i++;
    rememberSpots();
    const from = new Map([...monsters.map(m => [m.wobble, m]), ...fireballs.map(f => [f.seed, f])]), me = player;
    applyFrame(r.frames[r.i]);
    // 每一格都是新的記錄：找出上一格的同一隻，移動才接得起來
    player.ox = me.ox; player.oy = me.oy;
    for (const e of monsters) { const o = from.get(e.wobble) || e; e.ox = o.x; e.oy = o.y; }
    for (const e of fireballs) { const o = from.get(e.seed) || e; e.ox = o.x; e.oy = o.y; }
    for (const f of fireballs) emitTrail(f, STEP);
    updateEffects(STEP);
  }
  if (r.i >= r.frames.length - 1) {
    // 播到最後（倒下的那一刻）停 1.5 秒
    updateEffects(dt);
    r.hold += dt;
    if (r.hold > 1.5) endReplay();
  }
}

function endReplay() {
  const sv = replaying.saved;
  player = sv.player; monsters = sv.monsters; fireballs = sv.fireballs;
  particles = sv.particles; texts = sv.texts; lights = sv.lights; scorches = sv.scorches; bones = sv.bones; golds = sv.golds;
  time = sv.time; level = sv.level; gameOver = sv.gameOver;
  replaying = null;
  lastTick = Date.now(); // 回放的時間不算進遊戲
}

function drawReplayOverlay() {
  const r = replaying;
  // 四周一圈暗紅色
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
  g.addColorStop(0, 'rgba(80,0,0,0)');
  g.addColorStop(1, 'rgba(90,0,0,0.55)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // 上方的標題和進度
  const remain = Math.max(0, (r.frames.length - 1 - r.i) * STEP);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, 0, W, 74);
  ctx.fillStyle = '#e04030';
  ctx.font = 'bold 22px "Microsoft JhengHei", serif';
  ctx.fillText('陣亡回放', W / 2, 28);
  ctx.fillStyle = '#d9b36a';
  ctx.font = '14px "Microsoft JhengHei", sans-serif';
  ctx.fillText(remain > 0 ? `你不在的時候，法師是這樣倒下的…… 倒下前 ${remain.toFixed(1)} 秒` : '法師倒下了', W / 2, 50, W - 24);
  ctx.fillStyle = '#a08a68';
  ctx.font = '12px "Microsoft JhengHei", sans-serif';
  ctx.fillText('點一下跳過', W / 2, 67);
  // 進度條
  const k = r.i / Math.max(1, r.frames.length - 1);
  ctx.fillStyle = '#3a1010';
  ctx.fillRect(0, 72, W, 2);
  ctx.fillStyle = '#c0281c';
  ctx.fillRect(0, 72, W * k, 2);
}

// ---------- 主迴圈 ----------
// 遊戲用「固定步調」前進：每一步 1/30 秒，依照真實經過的時間決定要走幾步。
// 這樣不管畫面在不在前景，遊戲時間都跟真實時間一樣在走。
reset();
const STEP = 1 / 30;
const MAX_STEPS_PER_TICK = 300; // 每次最多跑幾步，避免一次補太多讓畫面卡住
// 用 Date.now()（真實時鐘）量時間，電腦睡眠或手機鎖螢幕期間也會照算
let lastTick = Date.now();
let backlog = 0;             // 還沒跑完的時間（秒）
let awayReport = null;       // 還沒補跑完的暫停：補完後要加上的估算時間

// 玩家離開的整段時間。手機鎖螢幕時，系統會不時把網頁叫醒一下又停掉，
// 所以要從「離開的那一刻」算到「真的回來」，不能只看最後一次暫停
let absence = null;          // { since 離開的時刻, kills, level 離開時的擊殺和等級, capped, died }
function startAbsence(since) {
  if (!absence && !gameOver && !replaying) absence = { since, kills, level, capped: false, died: false };
}
// 玩家回來了，而且時間都補跑完了：顯示整段離開期間的結算
function reportAbsence() {
  if (!absence || document.hidden || awayReport || backlog >= STEP) return;
  const a = absence, sec = (Date.now() - a.since) / 1000;
  absence = null;
  if (sec > CONFIG.awayReportSeconds) {
    if (gameOver || a.died) showAwayDeath(sec);
    else showAwayReport(sec, Math.max(0, kills - a.kills), a.capped, a.level);
  }
  saveGame(); // 已經結算過，存檔裡的離開時間也清掉
}

// 記錄法師平常的打怪速度（給離開太久時估算用）
let rateSeconds = 0, rateKills = 0;
function killRate() {
  return rateSeconds < 30 ? 0.25 : rateKills / rateSeconds; // 每秒擊殺幾隻
}

// 遊戲每秒走 30 步，畫面每秒畫 60 張：畫的時候把大家放在上一步和這一步中間，移動才會滑順
// ox, oy, oz = 上一步的位置
function movers() { return [player, ...monsters, ...fireballs, ...particles, ...texts]; }
function rememberSpots() {
  for (const e of movers()) { e.ox = e.x; e.oy = e.y; e.oz = e.z; }
}
function draw() {
  const k = clamp((replaying ? replaying.acc : backlog) / STEP, 0, 1), now = time, moved = [];
  for (const e of movers()) {
    if (e.ox === undefined || Math.abs(e.x - e.ox) + Math.abs(e.y - e.oy) > 60) continue; // 剛出現，或是瞬間移動
    moved.push(e, e.x, e.y, e.z);
    e.x = e.ox + (e.x - e.ox) * k;
    e.y = e.oy + (e.y - e.oy) * k;
    if (e.z !== undefined) e.z = e.oz + (e.z - e.oz) * k;
  }
  time -= (1 - k) * STEP;
  try { drawScene(); } finally { // 畫完放回真正的位置，不影響遊戲
    time = now;
    for (let i = 0; i < moved.length; i += 4) {
      const e = moved[i];
      e.x = moved[i + 1]; e.y = moved[i + 2];
      if (moved[i + 3] !== undefined) e.z = moved[i + 3];
    }
  }
}

function step() {
  rememberSpots();
  if (!gameOver) {
    const k0 = kills;
    update(STEP);
    rateSeconds += STEP;
    rateKills += Math.max(0, kills - k0);
    recordFrame();
    if (player.jump > JUMP_TIME && !gameOver) descend();
    if (captureReplay) { deathReplay = recFrames.slice(); captureReplay = false; }
  } else {
    curEvents = [];
  }
  updateEffects(STEP);
}

// 把真實經過的時間換成遊戲步數跑掉
function tick() {
  if (replaying) return; // 回放中：遊戲先停著
  const now = Date.now();
  const gap = Math.max(0, now - lastTick) / 1000;
  lastTick = now;

  if (gap > CONFIG.awayReportSeconds) {
    // 網頁剛剛被暫停了一段時間（手機背景、鎖螢幕、電腦睡眠）
    const counted = Math.min(gap, CONFIG.awayMaxHours * 3600);     // 最多算 8 小時
    const simulated = Math.min(counted, CONFIG.awaySimulateMinutes * 60); // 前 10 分鐘真的補跑
    const estimated = counted - simulated;                          // 其餘用打怪速度估算
    // 估算的部分等補跑完再加：如果補跑時法師死了，就不算
    startAbsence(now - gap * 1000); // 電腦睡眠時，網頁不一定會通知「離開」
    if (absence && gap > counted) absence.capped = true;
    awayReport = { estimated: (awayReport ? awayReport.estimated : 0) + estimated };
    backlog += simulated;
  } else {
    backlog += gap * DEV.speed; // 開發者模式可以加速
  }

  let n = 0;
  const began = performance.now();
  // 剛打開網頁時畫面是黑的，可以一次多算一點（每次最多算 0.08 秒），早點進入遊戲
  while (backlog >= STEP && (n < MAX_STEPS_PER_TICK || (entering && performance.now() - began < 80))) {
    step();
    backlog -= STEP;
    n++;
    if (intro) break; // 剛跳下去：先播墜落
  }
  // 補跑完了：加上估算的部分
  if (awayReport && backlog < STEP) {
    const r = awayReport;
    awayReport = null;
    if (!gameOver && r.estimated > 0) {
      const estKills = Math.floor(r.estimated * killRate() * CONFIG.awayEfficiency);
      kills += estKills;
      time += r.estimated;
      player.hp = Math.min(CONFIG.playerHp, player.hp + CONFIG.hpRegen * r.estimated); // 這段時間也會回血
      gainXp(estKills * floorXp(), true);
    }
  }
  reportAbsence();
  // 剛打開網頁：離開的時間補完了，從一張全黑的新地圖開始（補跑時死掉的話，先看死亡畫面）
  if (entering && backlog < STEP) {
    entering = false;
    if (!gameOver) enterNewMap();
    flushToast();
  }
}

function formatDuration(sec) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.floor(sec % 60);
  if (h > 0) return `${h} 小時 ${m} 分`;
  if (m > 0) return `${m} 分 ${s} 秒`;
  return `${s} 秒`;
}

let toastTimer = null;
function showToast(html) {
  if (entering || intro) { pendingToast = html; return; }
  const el = document.getElementById('toast');
  el.innerHTML = html;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 7000);
}

// 離開期間法師死掉了
function showAwayDeath(awaySec) {
  showToast(`你離開了 ${formatDuration(awaySec)}<br>法師在你不在的時候<b style="color:#e04030">陣亡了</b>`);
}
function showAwayReport(awaySec, gained, capped, levelBefore) {
  showToast(
    `你離開了 ${formatDuration(awaySec)}<br>` +
    `法師在墓地擊殺了 <b>${gained}</b> 隻怪` +
    (level > levelBefore ? `<br>等級 ${levelBefore} → <b>${level}</b>` : '') +
    (capped ? `<br><small>（最多計算 ${CONFIG.awayMaxHours} 小時）</small>` : ''));
}

// ---------- 本機存檔（存在這個瀏覽器裡） ----------
// 開發者模式用另一個存檔，測試不會動到正式的角色
const SAVE_KEY = DEV_MODE ? 'abyss-fallen-dev-save' : 'abyss-fallen-save';

function saveGame() {
  if (replaying) return; // 回放中顯示的是過去的畫面，不能存（死亡時已經存好了）
  if (entering && !gameOver) return; // 離開的時間還沒補完就關掉：保留原本的存檔，下次再補
  const data = {
    v: 1,
    level, xp, bestLevel,
    kills: gameOver ? 0 : kills,
    time: gameOver ? 0 : time,
    // 目前的生命和魔力：重新整理不會補滿（死了就是新的一世，從滿血開始）
    hp: gameOver ? CONFIG.playerHp : player.hp,
    mana: gameOver ? CONFIG.playerMana : player.mana,
    depth,                    // 在墜淵第幾層
    rateSeconds, rateKills,   // 打怪速度（離開太久時估算用）
    lastSeen: Date.now(),     // 最後一次存檔的時間
    // 玩家正在離開中：記住什麼時候離開的，網頁被手機關掉再打開也能接著算
    away: absence && { ...absence, died: absence.died || gameOver },
    gear,                     // 身上穿的和背包裡的東西
    gold,                     // 身上的金幣
  };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) { /* 存不了就算了，不影響遊戲 */ }
}

function loadGame() {
  let data = null;
  try { data = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { data = null; }
  if (!data || data.v !== 1) return;
  level = clamp(Math.floor(data.level) || 1, 1, CONFIG.maxLevel);
  bestLevel = clamp(Math.floor(data.bestLevel) || level, level, CONFIG.maxLevel);
  xp = Math.max(0, data.xp || 0);
  kills = Math.max(0, data.kills || 0);
  time = Math.max(0, data.time || 0);
  // 舊存檔沒有記生命和魔力，就當作是滿的
  if (data.hp > 0) player.hp = Math.min(CONFIG.playerHp, data.hp);
  if (data.mana >= 0) player.mana = Math.min(CONFIG.playerMana, data.mana);
  depth = Math.max(1, Math.floor(data.depth) || 1);
  gold = Math.max(0, Math.floor(data.gold) || 0);
  rateSeconds = Math.max(0, data.rateSeconds || 0);
  rateKills = Math.max(0, data.rateKills || 0);
  // 裝備：只留認得的物品（舊存檔沒有這一項，就用一開始的背包）
  if (data.gear && typeof data.gear === 'object') {
    gear.worn = {};
    for (const [slot, id] of Object.entries(data.gear.worn || {})) if (ITEMS[id] && ITEMS[id].slot === slot) gear.worn[slot] = id;
    gear.bag = (Array.isArray(data.gear.bag) ? data.gear.bag : []).filter(b => b && ITEMS[b.id] && b.at >= 0);
    for (const id of Object.values(gear.worn)) loadGearArt(id);
  }
  // 從上次存檔的時間開始算：關掉網頁這段期間，法師也在掛機（最多算 8 小時）
  if (data.lastSeen && data.lastSeen < Date.now()) {
    lastTick = data.lastSeen;
    entering = true;
    const a = data.away;
    absence = a && a.since > 0 && a.since <= data.lastSeen
      ? { since: a.since, kills: a.kills || 0, level: a.level || level, capped: !!a.capped, died: !!a.died }
      : { since: data.lastSeen, kills, level, capped: false, died: false };
  }
}

loadGame();
if (depth > 1) enterNewMap(); // 怪物要照這一層的強度重新產生
setInterval(saveGame, 5000);                    // 每 5 秒存一次
document.addEventListener('visibilitychange', () => { if (document.hidden && !entering) startAbsence(Date.now()); });
document.addEventListener('visibilitychange', saveGame); // 切走、切回來時存
window.addEventListener('pagehide', saveGame);  // 關掉網頁、重新整理時存

// 往上飄的火星：看起來像自己正在往下墜
const FALL_EMBERS = (() => {
  const rng = makeRng(31);
  return Array.from({ length: 70 }, () => {
    const near = rng(); // 越近的越大、越快、越亮
    return { x: rng(), y: rng(), near: near * near, sway: rng() * 6.28 };
  });
})();

function updateFall(dt) {
  intro.t += dt;
  if (intro.t >= FALL.end) endFall();
}

function drawFall() {
  const { t, name } = intro, now = performance.now() / 1000;
  const ramp = (a, b) => clamp((t - a) / (b - a), 0, 1);
  const open = ramp(FALL.name, FALL.end); // 0 = 全黑，1 = 地圖全亮
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1 - open * open * (3 - 2 * open);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);

  // 深淵底下透上來的暗紅色光
  const show = Math.min(1, t / 0.4) * (1 - open);
  const g = ctx.createRadialGradient(W / 2, H * 1.15, 0, W / 2, H * 1.15, H * 0.75);
  g.addColorStop(0, 'rgba(120,26,8,0.55)');
  g.addColorStop(1, 'rgba(60,8,2,0)');
  ctx.globalAlpha = show;
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // 火星
  ctx.globalCompositeOperation = 'lighter';
  for (const e of FALL_EMBERS) {
    const k = (e.y + now * (0.16 + e.near * 0.75)) % 1;
    const x = e.x * W + Math.sin(now * 1.3 + e.sway) * 12, y = H * (1.08 - k * 1.16);
    const len = 3 + e.near * 34, r = 3 + e.near * 9;
    const a = show * (0.25 + e.near * 0.75) * Math.min(1, (1 - k) * 2);
    ctx.globalAlpha = a * 0.6;
    ctx.drawImage(SPRITE.red, x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = a;
    ctx.fillStyle = e.near > 0.4 ? '#ffa050' : '#c8501e';
    ctx.fillRect(x - 0.6 - e.near * 0.5, y, 1.2 + e.near, len);
  }
  ctx.globalCompositeOperation = 'source-over';

  // 文字
  const serif = '"Songti TC", "Noto Serif TC", "PMingLiU", "Microsoft JhengHei", serif';
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.9)';
  ctx.shadowBlur = 8 * DPR;
  const a1 = ramp(0, 0.3) * (1 - ramp(FALL.text - 0.25, FALL.text));
  if (a1 > 0) {
    ctx.globalAlpha = a1 * (0.8 + 0.2 * Math.sin(now * 2.5));
    ctx.fillStyle = '#b08a5c';
    ctx.font = `20px ${serif}`;
    ctx.fillText('正在進入墜淵……', W / 2, H * 0.46);
  }
  const a2 = ramp(FALL.text, FALL.text + 0.45) * (1 - ramp(FALL.name + 0.3, FALL.end));
  if (a2 > 0) {
    const size = clamp(Math.min(W * 0.115, H * 0.13), 30, 62), y = H * 0.46;
    ctx.globalAlpha = a2 * 0.85;
    ctx.fillStyle = '#a08a68';
    ctx.font = `${Math.round(size * 0.36)}px ${serif}`;
    ctx.fillText(`墜淵第 ${depth} 層`, W / 2, y - size * 0.95);
    ctx.globalAlpha = a2;
    ctx.fillStyle = '#d9b36a';
    ctx.font = `bold ${size}px ${serif}`;
    ctx.fillText(name.split('').join(' '), W / 2, y + size * 0.25, W - 40);
    // 地名下面一條兩端漸淡的細線
    const lw = Math.min(W * 0.6, size * 6), line = ctx.createLinearGradient(W / 2 - lw / 2, 0, W / 2 + lw / 2, 0);
    line.addColorStop(0, 'rgba(176,64,32,0)'); line.addColorStop(0.5, 'rgba(176,64,32,1)'); line.addColorStop(1, 'rgba(176,64,32,0)');
    ctx.fillStyle = line;
    ctx.fillRect(W / 2 - lw / 2, y + size * 0.65, lw, 1.5);
  }
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'transparent';
  ctx.globalAlpha = 1;
}

// 剛進入地圖：從黑慢慢亮起來。補跑離開的時間時維持全黑
let enteringFor = 0;
function drawFade(dt) {
  if (entering) enteringFor += dt;
  else fadeIn = Math.max(0, fadeIn - dt / 0.9);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = entering ? 1 : fadeIn * fadeIn * (3 - 2 * fadeIn);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  if (entering && enteringFor > 0.5) { // 很快就好的話不用顯示文字
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8a7450';
    ctx.font = '16px "Microsoft JhengHei", "PingFang TC", serif';
    ctx.fillText('結算離開期間的收穫……', W / 2, H / 2);
  }
  ctx.globalAlpha = 1;
}

// 「前往下一層」的按鈕：找到墜落點才會出現，不理它就繼續留在這一層
const descendButton = document.createElement('button');
descendButton.id = 'descend';
document.body.appendChild(descendButton);
descendButton.addEventListener('pointerdown', e => e.stopPropagation());
descendButton.addEventListener('click', () => {
  if (pitFound && !player.jump && !gameOver && !replaying) { descending = !descending; player.spot = null; }
});
let descendShown = '';
function updateDescendButton() {
  const show = pitFound && !gameOver && !replaying && !intro && !entering && !player.jump;
  const html = !show ? '' : descending
    ? '正在前往墜落點……<b>取消</b>'
    : `前往墜淵第 ${depth + 1} 層<small>怪物更強，經驗更多</small>`;
  if (html === descendShown) return;
  descendShown = html;
  if (html) descendButton.innerHTML = html; // 消失時留著文字，淡出才好看
  descendButton.classList.toggle('show', show);
  descendButton.classList.toggle('going', descending);
}

// 開場全黑的時候，把左上角的文字和裝備按鈕藏起來
let hudHidden = false;
function hideHud(hide) {
  if (hide === hudHidden) return;
  hudHidden = hide;
  document.body.classList.toggle('falling', hide);
}

// 手機跑不動最高的細緻度，就自動降到 2 倍；降下來之後順了一陣子，再試著升回 3 倍
// 每 5 秒算一次平均：不到 50 張就降。降下來後連續 1 分鐘都有 55 張以上就升回去；
// 升回去 1 分鐘內又卡，下次就等兩倍久再試（最多 10 分鐘），才不會一直切來切去
// 剛打開、從背景切回來的 30 秒（iPhone 切回來時常常先卡幾秒），還有清晰圖還在載入時都不算
const sharpness = { auto: true, sec: 0, frames: 0, since: 0, smooth: 0, wait: 60, triedAt: -1e9 };
document.addEventListener('visibilitychange', () => { if (!document.hidden) sharpness.since = performance.now(); });
function watchSpeed(real) {
  if (!sharpness.auto || (window.devicePixelRatio || 1) <= 2 || performance.now() - sharpness.since < 30000 || real > 0.5 || entering || intro
    || (SHARP.on && SHARP.done < SHARP.total)) { sharpness.sec = sharpness.frames = 0; return; }
  sharpness.sec += real; sharpness.frames++;
  if (sharpness.sec < 5) return;
  const fps = sharpness.frames / sharpness.sec, now = performance.now();
  if (maxDpr > 2) {
    if (fps < 50) {
      sharpness.wait = now - sharpness.triedAt < 60000 ? Math.min(600, sharpness.wait * 2) : 60;
      sharpness.smooth = 0;
      maxDpr = 2; resize();
    }
  } else {
    sharpness.smooth = fps >= 55 ? sharpness.smooth + sharpness.sec : 0;
    if (sharpness.smooth >= sharpness.wait) { sharpness.smooth = 0; sharpness.triedAt = now; maxDpr = 3; resize(); }
  }
  sharpness.sec = sharpness.frames = 0;
}

// 在前景：每一幀跑遊戲、畫畫面
let lastFrame = performance.now();
function loop(now) {
  const real = (now - lastFrame) / 1000, dt = clamp(real, 0, 0.1);
  lastFrame = now;
  if (!document.hidden) {
    watchSpeed(real);
    if (gameOver && !replaying) reportAbsence(); // 離開時死了：先說明，再播回放
    // 玩家回來了，而且補跑完了：有回放就先播
    if (!replaying && deathReplay && backlog < STEP && !awayReport) startReplay();
    if (replaying) updateReplay(dt);
    else if (fallPaused()) lastTick = Date.now(); // 開場時遊戲先停著
    else tick();
    if (intro) updateFall(clamp(real, 0, 0.4)); // 手機慢的時候，開場也不會拖長
    hideHud(entering || fallPaused());
    if (!entering && !fallPaused()) { updateRain(dt); draw(); }
    if (intro) drawFall();
    else if (entering || fadeIn > 0) drawFade(clamp(real, 0, 0.2));
    updateDescendButton();
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// 在背景（切到別的分頁）：瀏覽器會停掉畫面更新，
// 所以另外開一個背景計時器，定時把遊戲往前推（不用畫畫面）
const bgTimer = new Worker(URL.createObjectURL(new Blob(
  ['setInterval(() => postMessage(0), 200);'], { type: 'text/javascript' })));
bgTimer.onmessage = () => { if (!document.hidden) return;
  if (intro) endFall(); // 切走了就不播開場，直接開始掛機
  tick();
};

function update(dt) {
  time += dt;
  if (player.jump) { updateJump(dt); return; } // 正在跳下墜落點

  // 怪物變少了：在遠處長出新的一群
  respawnTimer -= dt;
  if (respawnTimer <= 0) {
    // 等空位放得下一整群才長，不然會變成零零散散的一兩隻
    if (monsters.length <= CONFIG.maxMonsters - CONFIG.packSizeMax) spawnPack(CONFIG.respawnMinDistance);
    respawnTimer = CONFIG.respawnInterval;
  }

  // 法師 AI
  player.castTimer -= dt;
  player.walking = false;
  player.running = false; // 只有探索、走向墜落點時用跑的（下面決定）；打怪、撿東西都用走的
  // 體力還夠、跑步圖也載好了，才跑得動
  const canRun = !player.tired && typeof runArt !== 'undefined' && runArt.ready, moveSpeed = () => player.running ? CONFIG.runSpeed : CONFIG.playerSpeed;
  // 魔力慢慢回復
  player.mana = Math.min(CONFIG.playerMana, player.mana + CONFIG.manaRegen * dt);
  // 生命也會回復，但是慢很多
  player.hp = Math.min(CONFIG.playerHp, player.hp + CONFIG.hpRegen * dt);

  // 法師看得到的怪（視野內），由近到遠
  const seen = monsters
    .filter(m => dist(player, m) <= CONFIG.sightRange)
    .sort((a, b) => dist(player, a) - dist(player, b));
  // 施法距離內、而且站的地方霧夠淡看得清楚的怪（霧裡模模糊糊的先不打）
  const inRange = seen.filter(m => dist(player, m) <= CONFIG.castRange && clearAt(m) >= CONFIG.castSee);
  // 施法範圍內最近、而且中間沒有墓碑擋著的那隻
  let clearShot = inRange.find(m => !blockingGrave(player.x, player.y, m.x, m.y, 6));
  // 正在打的那隻稍微走出施法距離：先繼續打牠，不要馬上走開又停下來
  const ft = player.fightTarget;
  if (!clearShot && ft && ft.hp > 0 && monsters.includes(ft) && dist(player, ft) <= CONFIG.castRange * CONFIG.castKeep && clearAt(ft) >= CONFIG.castKeepSee
    && !blockingGrave(player.x, player.y, ft.x, ft.y, 6)) clearShot = ft;
  player.fightTarget = clearShot || null;
  // 正在走向某隻怪：決定了就走到夠近再停（怪死了、開始追過來、或有別的怪追到面前就不走了）
  const c = player.closing, x0 = player.x, y0 = player.y;
  player.goldTarget = null;
  if (c && (c.hp <= 0 || c.state !== 'idle' || dist(player, c) <= CONFIG.castRange * CONFIG.closeIn || dist(player, c) > CONFIG.sightRange
    || inRange.some(m => m.state !== 'idle'))) player.closing = null;

  // 還沒有怪發現法師（看得到的怪都在閒晃）：先撿地上掉的東西，再去打
  const noticed = seen.some(m => m.state !== 'idle');
  if (DEV.manual) {
    // 開發模式：用滑鼠點地面，法師走過去（不自動打怪、撿東西、探索）
    player.closing = null; player.spot = null; player.cast = null;
    const to = player.manualTo;
    if (to && dist(player, to) > 8) {
      player.facing = walkToward(player, to.x, to.y, CONFIG.playerSpeed * dt);
      player.walking = true;
    } else player.manualTo = null;
    logManualWalk();
  } else if (!descending && !noticed && (player.goldTarget = nearestGold())) {
    player.closing = null; player.spot = null;
    const g = player.goldTarget;
    if (Math.hypot(g.x - player.x, g.y - player.y) <= CONFIG.goldPickup) {
      // 走到了：先停一下，才把金幣撿起來
      if (player.pickTarget !== g) { player.pickTarget = g; player.pickT = 0; }
      player.pickT += dt;
      if (player.pickT >= CONFIG.goldPickPause) { collectGold(g); player.pickTarget = null; }
    } else {
      player.facing = walkToward(player, g.x, g.y, CONFIG.playerSpeed * dt);
      player.walking = true;
    }
  } else if (player.closing && !descending) {
    player.facing = walkToward(player, player.closing.x, player.closing.y, CONFIG.playerSpeed * dt);
    player.walking = true;
  } else if (clearShot) {
    // 有打得到的怪：站好放火球（魔力不夠就等）
    player.facing = Math.atan2(clearShot.y - player.y, clearShot.x - player.x);
    if (player.castTimer <= 0 && player.mana >= CONFIG.fireballCost && !player.cast) {
      // 有施法動作：先揮魔杖，手伸出去那一刻火球才飛出去（mage.js 的 CAST）
      if (CAST.on && castArt.ready) player.cast = { t: 0, target: clearShot, fired: false };
      else castFireball(clearShot);
      player.mana -= CONFIG.fireballCost;
      player.castTimer = CONFIG.castCooldown;
    }
    player.spot = null;
  } else if (player.spot || inRange.some(m => m.state !== 'idle')) {
    // 追過來的怪被墓碑擋住：選一個打得到的位置，決定了就走到底，不要走到一半又改變主意
    // （還在閒晃的怪被擋住就不管牠，繼續探索）
    if (!player.spot) player.spot = findFiringSpot(inRange.find(m => m.state !== 'idle')) || findEscapeSpot();
    const sp = player.spot;
    sp.timer -= dt;
    player.facing = walkToward(player, sp.x, sp.y, CONFIG.playerSpeed * dt);
    player.walking = true;
    player.waypoint = null;
    if (sp.timer <= 0 || dist(player, sp) < 8) player.spot = null; // 到了（或走太久）就重新判斷
  } else if (descending) {
    // 玩家選了往下一層：走向墜落點，到了洞口就跳
    player.running = canRun;
    player.facing = walkToward(player, world.pit.x, world.pit.y, moveSpeed() * dt);
    player.walking = true;
    player.waypoint = null;
    if (dist(player, world.pit) < world.pit.r + 14) player.jump = dt;
  } else if (noticed) {
    // 怪已經發現法師、正走過來：主動迎上去，一進入施法距離就開打（不要呆站著等）
    const m = seen.find(m => m.state !== 'idle');
    player.facing = walkToward(player, m.x, m.y, CONFIG.playerSpeed * dt);
    player.walking = true;
    // 原本要去的地方留著，打完繼續走
  } else {
    // 霧裡看得到閒晃的怪（就算只是模模糊糊的影子）：用走的靠過去，走到看清楚、進了施法距離就停下來丟火球
    // （剛剛走不過去的那隻先跳過；沒看到怪才照原本的路線探索）
    const lure = seen.find(m => m.state === 'idle' && sightAlpha(m) >= CONFIG.fogSpot && !(m === player.stuckOn && time < player.stuckUntil));
    if (lure) {
      player.closing = lure;
      player.facing = walkToward(player, lure.x, lure.y, CONFIG.playerSpeed * dt);
      player.walking = true;
    } else {
      // 在地圖上探索，優先去還沒走過的地方
      // 剛剛去打怪或撿東西（離開探索超過 0.3 秒）：從現在的位置重新挑探索點，不走回頭
      if (time - (player.exploreT ?? time) > 0.3) resumeExplore();
      player.exploreT = time;
      const w = player.waypoint = exploreTarget();
      player.running = canRun; // 探索時用跑的
      player.facing = walkToward(player, w.x, w.y, moveSpeed() * dt);
      player.walking = true;
    }
  }
  { const ox = player.x, oy = player.y; pushOutOfGraves(player, 12); stayWalkable(player, ox, oy); }
  // 體力：跑步時用掉，走路、站著、打怪時慢慢回來；用完了就改用走的，回到一定程度才再跑
  if (player.running && player.walking) {
    player.stamina = Math.max(0, (player.stamina ?? CONFIG.stamina) - CONFIG.staminaDrain * dt);
    if (player.stamina <= 0) player.tired = true;
  } else {
    player.stamina = Math.min(CONFIG.stamina, (player.stamina ?? CONFIG.stamina) + CONFIG.staminaRegen * dt);
    if (player.tired && player.stamina >= CONFIG.stamina * CONFIG.staminaResume) player.tired = false;
  }
  if (!player.walking) player.running = false;
  player.x = clamp(player.x, 10, MAP_SIZE - 10);
  player.y = clamp(player.y, 10, MAP_SIZE - 10);
  // 卡住偵測：想走路卻 0.6 秒幾乎沒移動（被墓碑、蕨類擋住）→ 放棄這次要去的地方，重新決定
  // （要走去的怪打得到就直接放火球；打不到就換一個位置；探索中就換一個目的地）
  if (player.walking && Math.hypot(player.x - x0, player.y - y0) < CONFIG.playerSpeed * dt * 0.15) player.stuckT = (player.stuckT || 0) + dt;
  else player.stuckT = 0;
  if (player.stuckT > CONFIG.stuckTime) {
    player.stuckT = 0;
    if (player.closing) { player.stuckOn = player.closing; player.stuckUntil = time + 4; player.closing = null; }
    if (player.goldTarget) player.goldTarget.skipUntil = time + 20; // 走不過去的金幣：先不管它，等一下再試
    player.spot = null; player.waypoint = null;
  }
  // 施法動作：揮到一半放出火球。一次揮手最多一發：
  // - 火球還沒出手就要走路（例如目標被上一發打死了）：這次不放，魔力退回，動作停掉
  // - 出手那一刻目標已經死了：改打旁邊打得到的怪，沒有就不放、魔力退回
  if (player.cast) {
    const c = player.cast;
    c.t += dt;
    const cancel = () => { player.cast = null; player.mana = Math.min(CONFIG.playerMana, player.mana + CONFIG.fireballCost); player.castTimer = 0; };
    if (!c.fired && player.walking) cancel();
    else {
      if (!c.fired && c.target.hp <= 0 && clearShot) c.target = clearShot;
      if (!c.fired) player.facing = Math.atan2(c.target.y - player.y, c.target.x - player.x);
      if (!c.fired && c.t >= CAST.release) {
        if (c.target.hp > 0) { c.fired = true; castFireball(c.target); } else cancel();
      }
      if (player.cast && (c.t >= CAST.time || player.walking)) player.cast = null;
    }
  }
  animateMage(dt);
  explore();
  markVisited();
  markSeen(); // 這一輪探索看過哪裡
  lookForPit();
  player.hurtFlash = Math.max(0, player.hurtFlash - dt);

  // 保險：一直在走卻沒離開原地，就換個方向走開
  if (!player.walking || Math.hypot(player.x - player.stuckX, player.y - player.stuckY) > 40) {
    player.stuckX = player.x; player.stuckY = player.y; player.stuckTime = 0;
  } else if ((player.stuckTime += dt) > 2.5) {
    player.spot = findEscapeSpot();
    player.waypoint = null;
    player.stuckTime = 0;
  }

  // 怪物
  for (const m of monsters) {
    const d = dist(player, m);
    m.asleep = m.state === 'idle' && d > CONFIG.sleepRange;
    if (m.asleep) continue;
    m.hitTimer -= dt;
    m.flash = Math.max(0, m.flash - dt);

    if (m.state === 'idle') {
      // 平常：在自己的地盤附近慢慢閒晃，走一走停一下
      if (d < CONFIG.aggroRange) { aggro(m); continue; }
      if (m.pause > 0) {
        m.pause -= dt;
      } else {
        const wd = dist(m, m.wander);
        if (wd < 6) {
          m.pause = rand(1, 3.5);
          const a = Math.random() * Math.PI * 2, r = Math.random() * CONFIG.monsterWanderRange;
          m.wander = { x: m.home.x + Math.cos(a) * r, y: m.home.y + Math.sin(a) * r };
          if (!walkLine(m.x, m.y, m.wander.x, m.wander.y)) m.wander = { x: m.x, y: m.y }; // 不晃進蕨類叢
        } else {
          walkToward(m, m.wander.x, m.wander.y, CONFIG.monsterWanderSpeed * dt);
        }
      }
    } else {
      // 追法師；離地盤太遠就放棄，走回去
      if (dist(m, m.home) > CONFIG.leashRange) {
        m.state = 'idle';
        m.wander = { x: m.home.x, y: m.home.y };
        m.pause = 0;
        continue;
      }
      if (d > 26) {
        walkToward(m, player.x, player.y, floorSpeed() * dt);
      } else if (m.hitTimer <= 0) {
        const dmg = DEV.god ? 0 : floorDamage() * DEV.damageMul;
        player.hp -= dmg;
        player.hurtFlash = 0.2;
        m.hitTimer = CONFIG.monsterHitCooldown;
        addDamageText(player.x, player.y, '-' + dmg, '#ff5544');
        if (player.hp <= 0) onDeath();
      }
    }
  }
  // 怪物之間互相推開，不要疊在一起
  const awake = monsters.filter(m => !m.asleep);
  for (const m of awake) { m.ox = m.x; m.oy = m.y; }
  for (let i = 0; i < awake.length; i++) {
    for (let j = i + 1; j < awake.length; j++) {
      const a = awake[i], b = awake[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.01;
      if (d < 28) {
        const push = (28 - d) / 2;
        a.x -= dx / d * push; a.y -= dy / d * push;
        b.x += dx / d * push; b.y += dy / d * push;
      }
    }
  }
  for (const m of awake) { pushOutOfGraves(m, 12); stayWalkable(m, m.ox, m.oy); animateMonster(m, dt); }

  // 火球飛行
  for (const f of fireballs) {
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.life -= dt;
    f.traveled += CONFIG.fireballSpeed * dt;
    // 尾焰、火星粉塵
    emitTrail(f, dt);
    // 撞到怪就爆炸
    for (const m of monsters) {
      if (dist(f, m) < 22) { explode(f); f.life = 0; break; }
    }
    // 撞到墓碑也會爆炸，還會噴出碎石
    if (!f.exploded) {
      if (world.graveGrid.near(f.x, f.y, 25, g => dist(f, g) < g.r + 4)) { explode(f); emitStoneChips(f); f.life = 0; }
    }
    if (f.life <= 0 && !f.exploded) explode(f);
  }
  fireballs = fireballs.filter(f => f.life > 0);

  // 清掉死掉的怪
  monsters = monsters.filter(m => {
    if (m.hp > 0) return true;
    kills++;
    gainXp(floorXp());
    breakMonster(m); // 骨架散開（bones.js）
    dropGold(m.x, m.y);
    return false;
  });
}

// 這個位置能不能站（在地圖內、不在墓碑上）
function canStand(x, y) {
  return x > 30 && y > 30 && x < MAP_SIZE - 30 && y < MAP_SIZE - 30
    && Math.hypot(x - world.pit.x, y - world.pit.y) > world.pit.r + 16 && walkable(x, y)
    && !world.graveGrid.near(x, y, 40, g => Math.hypot(g.x - x, g.y - y) < g.r + 16);
}

// 找一個打得到 m 的位置：在怪物四周試一圈，挑離法師最近、走得過去的
function findFiringSpot(m) {
  let best = null, bestD = Infinity;
  for (const r of [220, 180, 140]) {
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * Math.PI * 2;
      const x = m.x + Math.cos(a) * r, y = m.y + Math.sin(a) * r;
      if (!canStand(x, y) || blockingGrave(x, y, m.x, m.y, 12)) continue;
      let d = Math.hypot(x - player.x, y - player.y);
      if (blockingGrave(player.x, player.y, x, y, 12)) d += 200; // 路上有墓碑要繞，盡量不選
      if (d < bestD) { bestD = d; best = { x, y, timer: 5 }; }
    }
  }
  return best;
}

// 脫困：隨便挑一個走得過去的方向離開
function findEscapeSpot() {
  for (let i = 0; i < 30; i++) {
    const a = Math.random() * Math.PI * 2, r = rand(90, 180);
    const x = player.x + Math.cos(a) * r, y = player.y + Math.sin(a) * r;
    if (canStand(x, y) && !blockingGrave(player.x, player.y, x, y, 11)) return { x, y, timer: 3 };
  }
  return { x: MAP_SIZE / 2, y: MAP_SIZE / 2, timer: 3 };
}

function castFireball(target) {
  // 從法師身體正前方、身體中間的高度發出
  // 怪貼在身上時從更近的地方出手，不然火球一出現就飛過頭，永遠打不到牠
  const toward = Math.atan2(target.y - player.y, target.x - player.x), from = Math.min(18, dist(player, target));
  const sx = player.x + Math.cos(toward) * from, sy = player.y + Math.sin(toward) * from, z0 = CAST.chest;
  const a = Math.atan2(target.y - sy, target.x - sx);
  fireballs.push({
    x: sx, y: sy, z0,
    aim: Math.max(30, Math.hypot(target.x - sx, target.y - sy)), // 飛到目標要多遠：火球沿直線從胸前斜斜射向怪物的身體
    vx: Math.cos(a) * CONFIG.fireballSpeed,
    vy: Math.sin(a) * CONFIG.fireballSpeed,
    life: CONFIG.castRange / CONFIG.fireballSpeed + 0.3,
    exploded: false,
    seed: Math.random() * 100,
    traveled: 0,
  });
  castFx(sx, sy, z0);
}
// 火球離地多高：從法師胸前沿一條直線射向怪物身體的高度（不會飄），過了目標就維持那個高度
const FIREBALL_Z = 18;
function fireballZ(f) {
  const z0 = f.z0 ?? FIREBALL_Z, k = clamp((f.traveled || 0) / (f.aim || 1), 0, 1);
  return z0 + (FIREBALL_Z - z0) * k;
}

// 出手時法杖噴一點火花
function castFx(x, y, z = 24) {
  recordEvent(['cast', x, y, z]);
  playSound('cast', x, y, SOUND.cast);
  for (let i = 0; i < 6; i++) {
    addParticle('fire', x, y, z, {
      speed: rand(20, 60), vz: rand(10, 40), size: rand(6, 10), life: rand(0.15, 0.3),
    });
  }
}

function explode(f) {
  f.exploded = true;
  let best = null;
  for (const m of monsters) {
    if (dist(f, m) <= CONFIG.fireballRadius) {
      const dmg = Math.round(rand(CONFIG.fireballDamage[0], CONFIG.fireballDamage[1])); // 每隻分開算
      m.hp -= dmg;
      m.flash = 0.12;
      m.hitFrom = Math.atan2(f.y - m.y, f.x - m.x); // 爆炸在哪一邊（死掉時往另一邊噴）
      aggro(m); // 被打到就會發現法師
      addDamageText(m.x, m.y, dmg, '#ffd27a', 62);
      if (m.hp > 0 && (!best || m.hp > best.hp)) best = m;
    }
  }
  if (best) target = { m: best, t: time }; // 這次炸到的怪裡，剩下血最多的那隻顯示在畫面上方
  explodeFx(f.x, f.y);
}

// 爆炸的畫面效果（回放時也會用到）
function explodeFx(x, y) {
  recordEvent(['explode', x, y]);
  playSound(sound.boom, x, y, SOUND.boom);
  const f = { x, y };
  // 一瞬間的白熱強光
  addParticle('white', f.x, f.y, 18, { speed: 0, size: 45, life: 0.14 });
  // 火焰往外炸開
  for (let i = 0; i < 14; i++) {
    addParticle('fire', f.x, f.y, 18, {
      speed: rand(40, 140), vz: rand(20, 110), size: rand(12, 20), life: rand(0.3, 0.6), drag: 0.9,
    });
  }
  // 火星噴濺（會掉到地上彈一下）
  for (let i = 0; i < 18; i++) {
    addParticle('spark', f.x, f.y, 18, {
      speed: rand(150, 340), vz: rand(100, 260), size: 1.6, life: rand(0.5, 0.9), drag: 0.97,
    });
  }
  // 慢慢飄散的火星粉塵
  for (let i = 0; i < 22; i++) {
    addParticle('ember', f.x + rand(-15, 15), f.y + rand(-15, 15), rand(8, 30), {
      speed: rand(15, 70), vz: rand(10, 50), size: rand(1.2, 2.2), life: rand(0.6, 1.3), drag: 0.95,
    });
  }
  // 爆炸後冒出的黑煙
  for (let i = 0; i < 6; i++) {
    addParticle('smoke', f.x, f.y, 20, {
      speed: rand(15, 50), vz: rand(20, 45), size: rand(14, 22), life: rand(1.0, 1.6), drag: 0.95,
    });
  }
  // 爆炸的光把四周瞬間照亮
  lights.push({ x: f.x, y: f.y, life: 0.5, max: 0.5, r: LIGHT.explosion });
  scorches.push({ x: f.x, y: f.y, life: 5, max: 5 });
  if (scorches.length > 30) scorches.shift();
  shake = Math.max(shake, 3);
}

// ---------- 特效（粒子、傷害數字） ----------
// 粒子種類：fire 火焰、white 閃光、spark 火星、ember 火星粉塵、smoke 黑煙、bone 骨屑、dust 灰塵、chip 碎石
const MAX_PARTICLES = 700; // 粒子上限，避免手機卡頓

function addParticle(type, x, y, z, o) {
  if (particles.length >= MAX_PARTICLES) return;
  const a = Math.random() * Math.PI * 2;
  const speed = o.speed || 0;
  particles.push({
    type, x, y, z,
    vx: (o.vx !== undefined ? o.vx : Math.cos(a) * speed),
    vy: (o.vy !== undefined ? o.vy : Math.sin(a) * speed),
    vz: o.vz || 0,
    size: o.size || 4,
    life: o.life, maxLife: o.life,
    drag: o.drag || 0.92,
  });
}

// 每秒產生 rate 個（跟畫面更新快慢無關）
function countFor(rate, dt) {
  const n = rate * dt;
  return Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
}

// 火球飛行時：一點細細的火焰，加上沿路灑下的火星粉塵
function emitTrail(f, dt) {
  for (let i = countFor(35, dt); i > 0; i--) {
    addParticle('fire', f.x + rand(-3, 3), f.y + rand(-3, 3), fireballZ(f) + rand(-3, 3), {
      vx: -f.vx * 0.08 + rand(-15, 15), vy: -f.vy * 0.08 + rand(-15, 15),
      vz: rand(5, 20), size: rand(6, 9), life: rand(0.15, 0.25),
    });
  }
  for (let i = countFor(90, dt); i > 0; i--) {
    const back = rand(0, 40); // 灑在光束後方
    const sp = Math.hypot(f.vx, f.vy) || 1;
    addParticle('ember', f.x - f.vx / sp * back + rand(-5, 5), f.y - f.vy / sp * back + rand(-5, 5), fireballZ({ z0: f.z0, aim: f.aim, traveled: f.traveled - back }) + rand(-6, 6), {
      vx: rand(-20, 20), vy: rand(-20, 20), vz: rand(-15, 15),
      size: rand(1, 2), life: rand(0.35, 0.8), drag: 0.93,
    });
  }
}

// 火球打到墓碑時噴出的碎石
function emitStoneChips(f) {
  recordEvent(['chips', f.x, f.y]);
  for (let i = 0; i < 12; i++) {
    addParticle('chip', f.x, f.y, rand(14, 30), {
      speed: rand(60, 170), vz: rand(60, 180), size: rand(1.5, 3), life: rand(0.6, 1.0), drag: 0.96,
    });
  }
}

// life = 顯示幾秒；big = 大字（例如升級）
function addText(x, y, txt, color, life = 0.8, big = false, z = 30) {
  recordEvent(['text', x, y, txt, color, life, big, z]);
  texts.push({ x, y, txt: String(txt), color, life, z, big });
}

// 傷害數字：平常不顯示，開發者模式可以打開
function addDamageText(x, y, txt, color, z) {
  if (DEV.damageText) addText(x, y, txt, color, 0.8, false, z);
}

function updateEffects(dt) {
  for (const p of particles) {
    const drag = Math.pow(p.drag, dt * 60);
    p.vx *= drag; p.vy *= drag;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.type === 'spark' || p.type === 'bone' || p.type === 'chip') {
      // 會受重力往下掉，碰到地板彈一下
      p.vz -= 500 * dt;
      if (p.z < 0) { p.z = 0; p.vz *= -0.3; p.vx *= 0.5; p.vy *= 0.5; }
    } else if (p.type === 'fire') {
      p.vz += 30 * dt; // 火焰往上飄
    } else if (p.type === 'drop') {
      p.vz -= 420 * dt; // 水滴落回水面就不見，落在水裡會有一圈小漣漪（water.js）
      if (p.z < 0) { p.life = 0; dropLands(p.x, p.y); }
    }
    p.life -= dt;
  }
  particles = particles.filter(p => p.life > 0);
  updateWade(dt); // 踩水的波紋（water.js）
  updateGold(); // 金幣落地出聲
  for (const t of texts) { t.z += 40 * dt; t.life -= dt; }
  texts = texts.filter(t => t.life > 0);
  for (const l of lights) l.life -= dt;
  lights = lights.filter(l => l.life > 0);
  updateBones(dt);
  for (const s of scorches) s.life -= dt;
  scorches = scorches.filter(s => s.life > 0);
  shake = Math.max(0, shake - 25 * dt);
}

// ---------- 預先畫好的發光圖（每幀直接貼圖，比較不會卡） ----------
function makeGlowSprite(stops) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [o, col] of stops) gr.addColorStop(o, col);
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return c;
}
const SPRITE = {
  white:  makeGlowSprite([[0, 'rgba(255,255,240,1)'], [0.35, 'rgba(255,235,170,0.7)'], [1, 'rgba(255,200,100,0)']]),
  yellow: makeGlowSprite([[0, 'rgba(255,235,140,1)'], [0.45, 'rgba(255,180,60,0.55)'], [1, 'rgba(255,120,20,0)']]),
  orange: makeGlowSprite([[0, 'rgba(255,150,40,0.95)'], [0.5, 'rgba(230,80,20,0.4)'], [1, 'rgba(180,30,0,0)']]),
  red:    makeGlowSprite([[0, 'rgba(210,50,10,0.8)'], [0.5, 'rgba(130,20,5,0.3)'], [1, 'rgba(60,0,0,0)']]),
  smoke:  makeGlowSprite([[0, 'rgba(18,14,12,0.9)'], [0.6, 'rgba(18,14,12,0.4)'], [1, 'rgba(18,14,12,0)']]),
  ground: makeGlowSprite([[0, 'rgba(255,130,40,0.55)'], [1, 'rgba(255,80,10,0)']]),
  dust:   makeGlowSprite([[0, 'rgba(150,122,92,0.6)'], [0.5, 'rgba(130,104,78,0.28)'], [1, 'rgba(120,95,70,0)']]),
  scorch: makeGlowSprite([[0, 'rgba(0,0,0,0.75)'], [0.6, 'rgba(10,5,0,0.45)'], [1, 'rgba(0,0,0,0)']]),
};

// 在世界座標 (x, y, 高度 z) 貼一張發光圖
function drawSprite(img, x, y, z, size, alpha) {
  const s = toScreen(x, y);
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, s.sx - size, s.sy - z - size, size * 2, size * 2);
}
// 貼在地板上（斜 45 度，所以壓扁成橢圓）
function drawGroundSprite(img, x, y, r, alpha) {
  const s = toScreen(x, y);
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, s.sx - r * 1.41, s.sy - r * 0.71, r * 2.82, r * 1.41);
}

// ---------- 繪圖 ----------
// 光照的做法：先把整個場景畫好，再蓋上一張「光照圖」相乘。
// 光照圖平常很暗（環境光），只有火球、法杖、爆炸附近是亮的。
const LIGHT = {
  ambient: 'rgb(84,98,134)',   // 環境光（月光）：數字越小場景越暗，偏冷藍色，火光才顯得暖
  scale: 0.5,               // 光照圖解析度（0.5 = 一半，比較省效能）
  fireball: 330,            // 火球照亮的範圍
  staff: 230,               // 法杖照亮的範圍
  explosion: 320,           // 爆炸瞬間照亮的範圍
};
const lightCanvas = document.createElement('canvas');
const lctx = lightCanvas.getContext('2d');
// 光源的顏色：中心暖白，往外變橘再變暗
const LIGHT_SPRITE = makeGlowSprite([
  [0, 'rgba(255,184,120,1)'], [0.22, 'rgba(255,155,78,0.8)'],
  [0.55, 'rgba(226,104,36,0.3)'], [1, 'rgba(0,0,0,0)'],
]);

let camT = { s: 1, ox: 0, oy: 0 }; // 鏡頭：縮放與位移

function setWorld(c, mul) {
  c.setTransform(camT.s * mul, 0, 0, camT.s * mul, camT.ox * mul, camT.oy * mul);
}

// 法杖頂端的位置（畫法師、算光源都會用到）
function staffTip() {
  const s = toScreen(player.x, player.y);
  const bob = player.walking ? Math.sin(time * 12) * 2 : 0;
  const f = toScreen(Math.cos(player.facing), Math.sin(player.facing));
  const len = Math.hypot(f.sx, f.sy) || 1;
  const hx = s.sx + (f.sx / len) * 14, hy = s.sy - 22 + bob + (f.sy / len) * 6;
  return { hx, hy, bob };
}

// 這一幀所有的光源
function collectLights() {
  const out = [];
  const flick = 0.9 + Math.random() * 0.1;
  out.push({ x: player.x, y: player.y, r: LIGHT.staff, a: (player.hp > 0 ? 0.65 : 0.45) * flick });
  if (pitFound || exploredValue(world.pit.x, world.pit.y) > 0) out.push({ x: world.pit.x, y: world.pit.y, r: 170, a: 0.5 * flick });
  for (const f of fireballs) out.push({ x: f.x, y: f.y, r: LIGHT.fireball, a: 0.62 * flick });
  for (const l of lights) {
    const k = l.life / l.max;
    out.push({ x: l.x, y: l.y, r: l.r * (0.7 + 0.3 * k), a: 1.4 * k });
  }
  const bl = typeof boltLight === 'function' && boltLight(); // 閃電打到地上：那一帶一下子很亮（rain.js）
  if (bl) out.push(bl);
  for (const s of scorches) {
    const ember = (s.life - (s.max - 1.5)) / 1.5;
    if (ember > 0) out.push({ x: s.x, y: s.y, r: 70, a: 0.5 * ember });
  }
  return out;
}

// 四周暗角
function drawVignette() {
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.7)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

// 蓋上光照圖
function drawLightMap(lightList) {
  const lw = Math.ceil(W * LIGHT.scale), lh = Math.ceil(H * LIGHT.scale);
  if (lightCanvas.width !== lw || lightCanvas.height !== lh) { lightCanvas.width = lw; lightCanvas.height = lh; }
  lctx.setTransform(1, 0, 0, 1, 0, 0);
  lctx.globalCompositeOperation = 'source-over';
  lctx.globalAlpha = 1;
  lctx.fillStyle = ambientNow(LIGHT.ambient); // 閃電時會變亮（rain.js）
  lctx.fillRect(0, 0, lw, lh);
  setWorld(lctx, LIGHT.scale);
  lctx.globalCompositeOperation = 'lighter';
  for (const l of lightList) {
    const s = toScreen(l.x, l.y);
    // 太亮的光畫兩次，讓中心更飽和
    for (let a = l.a; a > 0; a -= 1) {
      lctx.globalAlpha = Math.min(1, a);
      lctx.drawImage(LIGHT_SPRITE, s.sx - l.r * 1.41, s.sy - l.r * 0.71, l.r * 2.82, l.r * 1.41);
    }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(lightCanvas, 0, 0, canvas.width, canvas.height);
}

// 鏡頭：慢一點點跟上法師，走路時稍微落後、停下來時慢慢停（有重量感，不會硬梆梆地黏在身上）
const CAMERA = {
  lag: 0.15,  // 鏡頭跟上的慢度（秒，越大越慢；0 = 直接黏在法師身上）
  snap: 260,  // 離法師超過這麼遠就直接跳過去（換地圖、跳下墜落點時）
};
let camPos = null, camTime = 0;
function followCamera() {
  const now = performance.now(), dt = Math.min(0.1, (now - camTime) / 1000 || 0);
  camTime = now;
  if (!camPos || !CAMERA.lag || Math.hypot(player.x - camPos.x, player.y - camPos.y) > CAMERA.snap) { camPos = { x: player.x, y: player.y }; return camPos; }
  const a = 1 - Math.exp(-dt / CAMERA.lag);
  camPos.x += (player.x - camPos.x) * a; camPos.y += (player.y - camPos.y) * a;
  return camPos;
}

function drawScene() {
  sharpFrame(); // 準備清晰的圖片（sharp.js）
  // 鏡頭跟著法師（慢一點點），爆炸時輕微震動
  const view = followCamera();
  const cam = toScreen(view.x, view.y);
  const zoom = viewZoom();
  const shx = (Math.random() - 0.5) * shake * 2, shy = (Math.random() - 0.5) * shake * 2;
  camT = { s: zoom, ox: W / 2 - cam.sx * zoom + shx, oy: H / 2 - cam.sy * zoom + shy };

  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#0b0806';
  ctx.fillRect(0, 0, W, H);
  setWorld(ctx, DPR);

  // ===== 1. 場景本身 =====
  const lightList = collectLights();
  drawMap(cam, zoom, lightList);

  // 地上的焦痕
  for (const s of scorches) {
    const f = s.life / s.max;
    drawGroundSprite(SPRITE.scorch, s.x, s.y, 34, Math.min(1, f * 2));
  }
  ctx.globalAlpha = 1;

  const visible = monsters.filter(m => sightAlpha(m) > 0.02); // 視野外的怪完全不畫
  drawWetGround();                 // 下雨時地面變濕變暗（rain.js）
  drawPuddles(cam, zoom, visible); // 積水和水裡的倒影（water.js）
  drawWade();                      // 踩水的波紋（water.js）
  drawSplashes();                  // 雨滴打在地上的水花

  drawBoneGround();  // 已經變成地面的骨頭（bones.js）
  for (const b of bones) if (b.age > 1) drawBones(b); // 剛躺平的骨頭在所有人腳下
  drawGold(cam, zoom);

  // 角色、怪物、草叢、墓碑依照前後順序畫（越下面越晚畫）
  const halfW = W / 2 / zoom + 140, halfH = H / 2 / zoom + 160;
  const things = [
    ...visible.map(m => ({ k: m.x + m.y, draw: () => drawMonster(m) })),
    ...bones.filter(b => b.age <= 1).map(b => ({ k: b.x + b.y, draw: () => drawBones(b) })), // 正在散開的
    { k: player.x + player.y, draw: drawPlayer },
  ];
  world.propGrid.near(player.x, player.y, halfH + halfW / 2, p => {
    const s = toScreen(p.x, p.y);
    if (Math.abs(s.sx - cam.sx) > halfW || Math.abs(s.sy - cam.sy) > halfH) return; // 畫面外的不畫
    if (exploredValue(p.x, p.y) === 0) return; // 還沒走過、全黑的地方也不用畫
    things.push({ k: p.x + p.y, draw: () => drawProp(p, s, visible) });
  });
  things.sort((a, b) => a.k - b.k);
  for (const t of things) t.draw();

  // 黑煙、灰塵、碎石和骨屑
  for (const p of particles) {
    const f = p.life / p.maxLife;
    if (p.type === 'smoke') {
      drawSprite(SPRITE.smoke, p.x, p.y, p.z, p.size * (1 + (1 - f) * 1.5), 0.5 * f);
    } else if (p.type === 'dust') {
      drawSprite(SPRITE.dust, p.x, p.y, p.z, p.size * (1 + (1 - f) * 0.9), 0.55 * f);
    } else if (p.type === 'drop') {
      const s = toScreen(p.x, p.y); // 濺起的小水滴：淡淡的亮點
      // 濺起的小水滴：順著飛的方向拉成一小段細線（飛得快拉得長），快落回水面時變淡
      const vx = p.vx - p.vy, vy = (p.vx + p.vy) / 2 - p.vz, v = Math.hypot(vx, vy) || 1;
      const len = Math.min(4, 0.4 + v * 0.018) * (0.6 + p.size * 0.5);
      ctx.globalAlpha = 0.8 * Math.min(1, p.z / 2 + 0.3);
      ctx.strokeStyle = '#c3cdd6';
      ctx.lineWidth = p.size * 0.8;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s.sx, s.sy - p.z); ctx.lineTo(s.sx - vx / v * len, s.sy - p.z - vy / v * len); ctx.stroke();
      ctx.lineCap = 'butt';
    } else if (p.type === 'stepdust') {
      drawStepDust(p); // 腳步灰塵（mage.js）
    } else if (p.type === 'bone' || p.type === 'chip') {
      const s = toScreen(p.x, p.y);
      ctx.globalAlpha = Math.min(1, f * 2);
      ctx.fillStyle = p.type === 'bone' ? '#a39474' : '#8a8478';
      ctx.beginPath(); ctx.arc(s.sx, s.sy - p.z, p.size, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  drawRain(cam, zoom, false); // 雨絲也會被光照圖影響，所以火光照到的地方雨才明顯

  // ===== 2. 蓋上光照圖（暗的地方變暗，有光的地方保持原色） =====
  drawLightMap(lightList);

  // ===== 3. 光暈：讓光源附近有一層暖橘色的霧光 =====
  setWorld(ctx, DPR);
  ctx.globalCompositeOperation = 'lighter';
  for (const l of lightList) drawGroundSprite(SPRITE.ground, l.x, l.y, l.r * 0.45, Math.min(1, l.a) * 0.35);

  // ===== 4. 本身會發光的東西（不受黑暗影響） =====
  if (pitOnScreen(cam, zoom)) drawPitGlow();
  for (const s of scorches) {
    const ember = (s.life - (s.max - 1.2)) / 1.2; // 剛炸完的焦痕還帶一點餘燼紅光
    if (ember > 0) drawGroundSprite(SPRITE.red, s.x, s.y, 22, ember * 0.8);
  }
  ctx.globalCompositeOperation = 'source-over';
  drawGoldAir(cam, zoom); // 空中的金幣：在最上層、不被壓暗
  ctx.globalCompositeOperation = 'lighter';

  for (const p of particles) {
    const f = p.life / p.maxLife;
    if (p.type === 'fire') {
      // 剛出來是黃白色，慢慢變橘、變暗紅
      const img = f > 0.66 ? SPRITE.yellow : f > 0.33 ? SPRITE.orange : SPRITE.red;
      drawSprite(img, p.x, p.y, p.z, p.size * (0.4 + 0.6 * f), Math.min(1, f * 1.6));
    } else if (p.type === 'white') {
      drawSprite(SPRITE.white, p.x, p.y, p.z, p.size * (1.3 - f * 0.3), f);
    } else if (p.type === 'ember') {
      // 細碎的火星粉塵
      const s = toScreen(p.x, p.y);
      ctx.globalAlpha = Math.min(1, f * 1.4);
      ctx.fillStyle = f > 0.5 ? '#ffe6a8' : '#ff9a40';
      ctx.fillRect(s.sx - p.size / 2, s.sy - p.z - p.size / 2, p.size, p.size);
    } else if (p.type === 'spark') {
      // 火星畫成一小條線，沿著飛行方向拉長
      const s = toScreen(p.x, p.y);
      const vs = toScreen(p.vx, p.vy);
      ctx.globalAlpha = Math.min(1, f * 1.5);
      ctx.strokeStyle = f > 0.6 ? '#ffd890' : '#ff8a30';
      ctx.lineWidth = p.size;
      ctx.beginPath();
      ctx.moveTo(s.sx, s.sy - p.z);
      ctx.lineTo(s.sx - vs.sx * 0.018, s.sy - p.z - (vs.sy - p.vz) * 0.018);
      ctx.stroke();
    }
  }

  // 火球：拉長的熾白光束，頭最亮，往後漸漸變細變橘
  for (const f of fireballs) {
    const flick = 1 + Math.sin(time * 40 + f.seed) * 0.06 + Math.random() * 0.06;
    const sp = Math.hypot(f.vx, f.vy) || 1;
    const dx = f.vx / sp, dy = f.vy / sp;
    const L = Math.min(110, f.traveled || 0); // 光束長度（剛出手時比較短）
    const N = 16;
    for (let i = N; i >= 1; i--) {
      const t = i / N; // 0 = 頭，1 = 尾
      const x = f.x - dx * L * t, y = f.y - dy * L * t, z = fireballZ({ z0: f.z0, aim: f.aim, traveled: (f.traveled || 0) - L * t });
      drawSprite(SPRITE.orange, x, y, z, (19 - 13 * t) * flick, 0.55 * (1 - t));
      drawSprite(SPRITE.yellow, x, y, z, (10 - 7 * t) * flick, 0.85 * (1 - t));
    }
    const z = fireballZ(f);
    drawSprite(SPRITE.orange, f.x, f.y, z, 26 * flick, 0.75);
    drawSprite(SPRITE.yellow, f.x, f.y, z, 14 * flick, 1);
    drawSprite(SPRITE.white, f.x, f.y, z, 8, 1);
  }

  // 怪物的紅眼（法師旁邊原本那團火光拿掉了：法師是真的角色了，手上不再浮著一顆光點）
  for (const m of visible) drawMonsterEyes(m);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  // ===== 5. 迷霧 =====
  drawFog();
  drawRain(cam, zoom, true);
  drawFlash();

  // ===== 6. 介面：怪物血條、傷害數字 =====
  for (const m of visible) {
    ctx.globalAlpha = sightAlpha(m);
    drawMonsterHpBar(m);
  }
  ctx.textAlign = 'center';
  drawGoldLabels(cam, zoom); // 地上金幣的「1 金幣」標籤
  for (const t of texts) {
    if (sightAlpha(t) < 0.3) continue; // 迷霧裡的字不顯示
    const s = toScreen(t.x, t.y);
    ctx.font = t.big ? 'bold 22px "Microsoft JhengHei", serif' : 'bold 16px sans-serif';
    ctx.globalAlpha = Math.min(1, t.life * 2);
    ctx.fillStyle = '#000';
    ctx.fillText(t.txt, s.sx + 1, s.sy - 30 - t.z + 1);
    ctx.fillStyle = t.color;
    ctx.fillText(t.txt, s.sx, s.sy - 30 - t.z);
  }
  ctx.globalAlpha = 1;

  // 四周暗角
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawVignette();

  if (player.jump) { // 跳下去時畫面跟著變黑
    const k = clamp((player.jump / JUMP_TIME - 0.45) / 0.55, 0, 1);
    ctx.fillStyle = `rgba(0,0,0,${k})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (player.hurtFlash > 0) {
    ctx.fillStyle = `rgba(150,0,0,${player.hurtFlash})`;
    ctx.fillRect(0, 0, W, H);
  }

  drawHud();
  if (replaying) drawReplayOverlay();
}

// ---------- 畫迷霧 ----------
const FOG = {
  scale: 0.25,                    // 迷霧圖的解析度（霧本來就模糊，用低解析度省效能）
  haze: 'rgba(14,20,33,0.52)',    // 走過的地方蓋上的薄霧
  mist: 0.1,                      // 薄霧裡飄動的霧氣有多明顯
  viewMist: 0.3,                  // 看得到的地方也飄著一層淡淡的地霧（0 = 沒有）
  viewMistColor: '46,54,70',      // 地霧的顏色（暗暗的灰藍，畫面才不會變白）
  viewMistClear: 0.45,            // 法師身邊多大一圈霧比較淡（× 視野），越遠霧越濃
};
const fogCanvas = document.createElement('canvas');   // 整個畫面的迷霧
const fctx = fogCanvas.getContext('2d');
const unseenCanvas = document.createElement('canvas'); // 沒走過的地方 = 黑
unseenCanvas.width = unseenCanvas.height = FOG_N;
const uctx = unseenCanvas.getContext('2d');
// 視野的形狀：中間清楚，往外慢慢變霧，邊緣不規則，會隨著走動和時間慢慢變形
const SIGHT_N = 40;
const sightCanvas = document.createElement('canvas');
sightCanvas.width = sightCanvas.height = SIGHT_N;
const sctx = sightCanvas.getContext('2d');
const sightImg = sctx.createImageData(SIGHT_N, SIGHT_N);
function updateSight(t) {
  const R = CONFIG.sightRange * FOG_REACH, cell = R * 2 / SIGHT_N;
  for (let j = 0, k = 3; j < SIGHT_N; j++) {
    for (let i = 0; i < SIGHT_N; i++, k += 4) {
      const dx = (i + 0.5) * cell - R, dy = (j + 0.5) * cell - R;
      const d = Math.hypot(dx, dy);
      sightImg.data[k] = d >= R ? 0 : 255 * fogEdge(d, fogNoise(player.x + dx, player.y + dy, t), 0.5, 1.1);
    }
  }
  sctx.putImageData(sightImg, 0, 0);
}
// 一團一團的霧氣，左右上下可以無縫接起來
function makeMist(color) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d'), rng = makeRng(9);
  for (let i = 0; i < 46; i++) {
    const x = rng() * 256, y = rng() * 256, r = 22 + rng() * 46;
    for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      gr.addColorStop(0, `rgba(${color},0.35)`);
      gr.addColorStop(1, `rgba(${color},0)`);
      g.fillStyle = gr;
      g.fillRect(0, 0, 256, 256);
    }
  }
  return c;
}
const mistSprite = makeMist('150,160,180');
let viewMistSprite = makeMist(FOG.viewMistColor);

function drawFog() {
  const w = Math.ceil(W * FOG.scale), h = Math.ceil(H * FOG.scale);
  if (fogCanvas.width !== w || fogCanvas.height !== h) { fogCanvas.width = w; fogCanvas.height = h; }
  if (exploredDirty) {
    exploredDirty = false;
    const img = uctx.createImageData(FOG_N, FOG_N);
    for (let i = 0; i < explored.length; i++) img.data[i * 4 + 3] = 255 * (1 - explored[i]);
    uctx.putImageData(img, 0, 0);
  }
  // 1. 地圖外面全黑
  fctx.setTransform(1, 0, 0, 1, 0, 0);
  fctx.globalCompositeOperation = 'source-over';
  fctx.globalAlpha = 1;
  fctx.fillStyle = '#000';
  fctx.fillRect(0, 0, w, h);
  // 2. 地圖裡面先蓋薄霧，再加上慢慢飄的霧氣
  fctx.save();
  setWorld(fctx, FOG.scale);
  fctx.transform(1, 0.5, -1, 0.5, 0, 0);
  fctx.beginPath(); fctx.rect(0, 0, MAP_SIZE, MAP_SIZE); fctx.clip(); // 霧不要飄到地圖外面
  fctx.clearRect(0, 0, MAP_SIZE, MAP_SIZE);
  fctx.fillStyle = FOG.haze;
  fctx.fillRect(0, 0, MAP_SIZE, MAP_SIZE);
  const M = 640, t = performance.now() / 1000, drift = (t * 9) % M;
  fctx.globalAlpha = FOG.mist * 3;
  const reach = (W / 2 + H) / camT.s / 1.4 + M; // 畫面外的霧氣不用畫
  for (let x = drift - M; x < MAP_SIZE; x += M) {
    if (Math.abs(x + M / 2 - player.x) > reach) continue;
    for (let y = drift * -1; y < MAP_SIZE; y += M) if (Math.abs(y + M / 2 - player.y) < reach) fctx.drawImage(mistSprite, x, y, M, M);
  }
  fctx.globalAlpha = 1;
  // 3. 沒走過的地方全黑
  fctx.restore();
  fctx.save();
  setWorld(fctx, FOG.scale);
  fctx.transform(1, 0.5, -1, 0.5, 0, 0);
  fctx.drawImage(unseenCanvas, -20, -20, MAP_SIZE + 40, MAP_SIZE + 40); // 稍微超出地圖，邊界才不會漏出一條線
  // 4. 挖出現在的視野
  const R = CONFIG.sightRange * FOG_REACH;
  updateSight(t);
  fctx.globalCompositeOperation = 'destination-out';
  fctx.drawImage(sightCanvas, player.x - R, player.y - R, R * 2, R * 2);
  // 5. 看得到的地方也有一層地霧：兩層往不同方向慢慢飄，只補在挖空的地方（畫在既有的霧後面）
  if (FOG.viewMist > 0) {
    fctx.globalCompositeOperation = 'destination-over';
    for (const [size, sx, sy, a] of [[900, 7, -4, 1], [560, -5, 6, 0.7]]) {
      const ox = (t * sx) % size, oy = (t * sy) % size;
      fctx.globalAlpha = FOG.viewMist * a;
      for (let x = Math.floor((player.x - R) / size) * size + ox - size; x < player.x + R; x += size)
        for (let y = Math.floor((player.y - R) / size) * size + oy - size; y < player.y + R; y += size) fctx.drawImage(viewMistSprite, x, y, size, size);
    }
    fctx.globalAlpha = 1;
    // 法師身邊的霧淡一點，越遠越濃
    const c = FOG.viewMistClear * R, g = fctx.createRadialGradient(player.x, player.y, 0, player.x, player.y, c);
    g.addColorStop(0, 'rgba(0,0,0,0.75)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    fctx.globalCompositeOperation = 'destination-out';
    fctx.fillStyle = g; fctx.fillRect(player.x - c, player.y - c, c * 2, c * 2);
  }
  fctx.restore();

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.drawImage(fogCanvas, 0, 0, w, h, 0, 0, w / FOG.scale * DPR, h / FOG.scale * DPR);
  ctx.restore();
}

function pitOnScreen(cam, zoom) {
  const s = toScreen(world.pit.x, world.pit.y);
  return exploredValue(world.pit.x, world.pit.y) > 0
    && Math.abs(s.sx - cam.sx) < W / 2 / zoom + 160 && Math.abs(s.sy - cam.sy) < H / 2 / zoom + 120;
}
// 墜落點深處透上來的紅光，和往上飄的火星
function drawPitGlow() {
  const p = world.pit, s = toScreen(p.x, p.y), t = performance.now() / 1000;
  const pulse = 0.8 + 0.2 * Math.sin(t * 1.7) * Math.sin(t * 0.9 + 1);
  ctx.globalAlpha = 0.75 * pulse;
  ctx.drawImage(SPRITE.red, s.sx - 62, s.sy - 26, 124, 66);
  ctx.globalAlpha = 0.4 * pulse;
  ctx.drawImage(SPRITE.orange, s.sx - 34, s.sy - 4, 68, 34);
  for (let i = 0; i < 12; i++) {
    const k = (t * (0.16 + i % 4 * 0.05) + i * 0.618) % 1;
    const x = s.sx + Math.sin(i * 2.4) * 36 + Math.sin(t * 1.6 + i) * 5 * k, y = s.sy + 12 - k * 74;
    ctx.globalAlpha = Math.min(1, k * 6) * (1 - k) * 0.9;
    ctx.fillStyle = k < 0.45 ? '#ffb060' : '#e0501c';
    ctx.fillRect(x - 0.9, y - 0.9, 1.8, 1.8);
  }
  ctx.globalAlpha = 1;
}

// 地面：把同一張圖一塊一塊接起來。iPhone 的瀏覽器畫「重複花紋」非常慢，直接貼圖就很快
function drawGround(x0, y0, x1, y1, cam, zoom) {
  const { tex, scale } = world.ground;
  if (!tex) { ctx.fillStyle = '#4a3a2c'; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); return; }
  // 拉近看的時候用清晰版：切成四塊，每塊是半張地面（sharp.js）
  const hd = SHARP.on && zoom * DPR > 2.2 ? GROUND.hd : null;
  const E = GROUND.edge, n = hd ? hd[0].width - E * 2 : tex.width, size = hd ? scale * tex.width / 2 / n : scale;
  if (!hd && !GROUND.tile) { // 四周多接一點點隔壁的圖，塊跟塊重疊，才不會看到接縫
    const c = GROUND.tile = document.createElement('canvas'), g = c.getContext('2d');
    c.width = c.height = n + E * 2;
    for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) g.drawImage(tex, E + dx, E + dy);
  }
  const T = n * size, e = E * size; // 一塊在地圖上多大
  for (let j = Math.floor(y0 / T); j * T < y1; j++) {
    for (let i = Math.floor(x0 / T); i * T < x1; i++) {
      const mid = toScreen((i + 0.5) * T, (j + 0.5) * T);
      if (Math.abs(mid.sx - cam.sx) > W / 2 / zoom + T + 40 || Math.abs(mid.sy - cam.sy) > H / 2 / zoom + T / 2 + 40) continue;
      // 只貼看得到的部分，也不超出地圖
      const l = Math.max(x0, i * T - e), t = Math.max(y0, j * T - e), r = Math.min(x1, (i + 1) * T + e), b = Math.min(y1, (j + 1) * T + e);
      ctx.drawImage(hd ? hd[(j & 1) * 2 + (i & 1)] : GROUND.tile, (l - i * T) / size + E, (t - j * T) / size + E, (r - l) / size, (b - t) / size, l, t, r - l, b - t);
    }
  }
}

function drawDecals(cam, zoom) {
  // 濕泥、青苔斑塊（讓重複的地面材質看不出來）
  for (const d of world.decals) {
    const ds = toScreen(d.x, d.y);
    if (Math.abs(ds.sx - cam.sx) > W / 2 / zoom + d.size || Math.abs(ds.sy - cam.sy) > H / 2 / zoom + d.size / 2) continue;
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.rot);
    ctx.globalAlpha = d.a;
    ctx.drawImage(d.img, -d.size / 2, -d.size / 2, d.size, d.size);
    ctx.restore();
  }
}

function drawMap(cam, zoom, lightList) {
  // 地面用「世界座標」畫，再整個斜 45 度投影到畫面上
  ctx.save();
  ctx.transform(1, 0.5, -1, 0.5, 0, 0);
  const R = (W / 2 + H) / zoom + 150; // 畫面看得到的範圍
  const x0 = clamp(player.x - R, 0, MAP_SIZE), x1 = clamp(player.x + R, 0, MAP_SIZE);
  const y0 = clamp(player.y - R, 0, MAP_SIZE), y1 = clamp(player.y + R, 0, MAP_SIZE);
  drawGround(x0, y0, x1, y1, cam, zoom);
  drawDecals(cam, zoom);
  ctx.restore();
  // 躺在地上的枯枝
  for (const p of world.sticks) {
    const s = toScreen(p.x, p.y);
    if (Math.abs(s.sx - cam.sx) < W / 2 / zoom + 120 && Math.abs(s.sy - cam.sy) < H / 2 / zoom + 80) drawProp(p, s);
  }
  drawCastShadows(cam, zoom, lightList); // 月光的長影子（shadow.js）
  // 墜落點
  const pit = world.pit, ps = toScreen(pit.x, pit.y);
  if (pitOnScreen(cam, zoom)) drawProp(pit, ps);
}

// ---------- 風 ----------
const WIND = {
  calm: 0.45,      // 平常微微晃動的強度
  gust: 0.7,       // 一陣風吹過時多加的強度
  gustEvery: 11,   // 大約幾秒一陣風
  sway: 0.15,      // 葉子左右歪斜的幅度
  bob: 0.11,       // 葉尖上下擺動的幅度
};

// 畫面座標 (sx, sy) 這個位置現在的風有多強（0~1）；風從左邊吹到右邊
function gustAt(sx, sy, t) {
  const a = Math.sin(t * 6.283 / WIND.gustEvery - sx * 0.0035 + Math.sin(sy * 0.004) * 0.8);
  const b = Math.sin(t * 6.283 / (WIND.gustEvery * 0.43) - sx * 0.006 + sy * 0.002);
  return Math.pow(Math.max(0, a * 0.8 + b * 0.2), 2);
}

// 火球爆炸的氣浪：從爆炸點往外擴散，草被吹倒後像彈簧一樣慢慢彈回來
const BLAST = {
  radius: 42,      // 氣浪吹得到的距離（火球傷害範圍是 50）
  speed: 480,      // 氣浪往外擴散的速度
  power: 1.1,      // 吹倒的幅度
  settle: 2.8,     // 彈回來的快慢（越大越快停）
  wobble: 4.6,     // 來回晃的快慢
  time: 1.6,       // 幾秒後完全恢復
};

// 地上 (x, y) 這一點現在被氣浪往哪裡推（畫面方向），用焦痕得知爆炸的位置和經過時間
function blastAt(x, y) {
  let bx = 0, by = 0, flat = 0;
  for (const b of scorches) {
    const age = b.max - b.life;
    if (age > BLAST.time) continue;
    const dx = x - b.x, dy = y - b.y, d = Math.hypot(dx, dy);
    if (d > BLAST.radius) continue;
    const a = age - d / BLAST.speed; // 氣浪吹到這裡之後過了多久
    if (a <= 0) continue;
    const near = 1 - (d / BLAST.radius) ** 2; // 越靠邊緣越弱，不會有明顯的界線
    const fade = 1 - age / BLAST.time;
    const f = near * Math.min(1, a / 0.07) * Math.exp(-a * BLAST.settle) * Math.cos(a * BLAST.wobble) * fade * BLAST.power;
    const v = toScreen(dx, dy), len = Math.hypot(v.sx, v.sy) + 12;
    bx += v.sx / len * f;
    by += v.sy / len * f;
    flat += Math.abs(f);
  }
  const lim = 0.85, n = Math.hypot(bx, by);
  if (n > lim) { bx *= lim / n; by *= lim / n; } // 連續爆炸也不會歪過頭
  return { bx, by, flat: Math.min(0.35, flat * 0.35) };
}

const NO_BLAST = { bx: 0, by: 0, flat: 0 };

// 這層葉子在地上的大概位置：大叢的蕨類只有靠近爆炸那一側的葉子會被吹動
function layerBlast(p, l) {
  const sx = (l.w / 2 - l.ax) * p.scale * 1.5, sy = (l.h / 2 - l.ay) * p.scale * 0.9; // 靠近葉尖的位置
  return blastAt(p.x + sy + sx / 2, p.y + sy - sx / 2);
}

// 每層葉子以根部為支點，各自用不同的快慢搖
// 薄霧裡看不清楚，草不用一層一層地搖，疊成一張靜止的圖就好（縮小畫面時差很多）
function stillPlant(sp) {
  const all = finePlant(sp), key = all === sp.layers ? 'still' : 'stillHd';
  if (sp[key]) return sp[key];
  const STILL_SCALE = key === 'still' ? 2 : 4; // 跟原圖一樣細
  const x = Math.min(...all.map(l => -l.ax)), y = Math.min(...all.map(l => -l.ay));
  const w = Math.max(...all.map(l => l.w - l.ax)) - x, h = Math.max(...all.map(l => l.h - l.ay)) - y;
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * STILL_SCALE); c.height = Math.ceil(h * STILL_SCALE);
  const g = c.getContext('2d');
  g.scale(STILL_SCALE, STILL_SCALE);
  for (const l of all) g.drawImage(l.c, -l.ax - x, -l.ay - y, l.w, l.h);
  return sp[key] = { c, x, y, w: c.width / STILL_SCALE, h: c.height / STILL_SCALE };
}
function drawPlant(p, s, t) {
  const sp = p.spr, k = p.scale;
  // 視野內正常搖；剛離開視野時越搖越小，再遠就完全靜止
  const calm = clamp((CONFIG.sightRange + 70 - dist(p, player)) / 70, 0, 1);
  if (calm === 0) {
    const st = stillPlant(sp);
    ctx.drawImage(sized(st, k), s.sx + st.x * k, s.sy + st.y * k, st.w * k, st.h * k);
    return;
  }
  const gust = gustAt(s.sx, s.sy, t) * WIND.gust * calm;
  const power = WIND.calm * calm + gust;
  const seed = p.x * 0.37 + p.y * 0.71; // 每叢的時間差
  // 附近最近有沒有爆炸（沒有就不用每層都算）
  const hit = scorches.some(b => b.max - b.life < BLAST.time && Math.hypot(p.x - b.x, p.y - b.y) < BLAST.radius + 90 * k);
  ctx.save();
  ctx.translate(s.sx, s.sy);
  ctx.scale(k, k);
  const layers = finePlant(sp);
  for (let i = 0; i < layers.length; i++) {
    const l = layers[i];
    const blast = hit ? layerBlast(p, l) : NO_BLAST;
    const osc = Math.sin(t * (1.45 + i * 0.23) + seed + i * 1.9) * 0.75
      + Math.sin(t * (3.7 + i * 0.5) + seed * 1.7 + i) * 0.25 * (0.4 + gust);
    const lean = (osc * power + gust * 0.9) * WIND.sway + blast.bx; // 陣風時整體往右倒
    const nod = Math.sin(t * (1.2 + i * 0.31) + seed * 1.3 + i * 2.4) * power * WIND.bob;
    // 往左、往右伸的葉子：葉尖上下擺；前面的葉子在根部下方，方向要反過來
    const tilt = l.part === 'l' || l.part === 'r' ? nod + blast.bx * 0.6 : nod * 0.3;
    const shear = l.part === 'f' ? lean * 1.5 : -lean;
    // 往畫面上方吹時後面的葉子拉長、前面的縮短，往下吹則相反；整體也會被壓低一點
    const stretch = (l.part === 'f' ? 1 + nod * 0.8 + blast.by * 0.7 : 1 + nod * 0.4 - blast.by * 0.5) * (1 - blast.flat);
    ctx.save();
    ctx.transform(1, tilt, shear, stretch, 0, 0);
    ctx.drawImage(sized(l, k), -l.ax, -l.ay, l.w, l.h);
    ctx.restore();
  }
  ctx.restore();
}

const FERN_SEE_THROUGH = false; // true = 人物或怪物走到蕨類後面時，蕨類變半透明
function drawProp(p, s, visible) {
  const sp = p.spr, k = p.scale;
  if (p.type === 'fern' || p.type === 'grass') {
    if (!sp.layers) return; // 圖片還沒載好
    if (p.type === 'fern') {
      // 蕨類擋住法師或怪物時要不要變半透明（FERN_SEE_THROUGH，現在關掉：蕨類永遠不透明）
      const depth = p.x + p.y;
      const x = s.sx + sp.x0 * k, y = s.sy + sp.y0 * k, w = (sp.x1 - sp.x0) * k, h = (sp.y1 - sp.y0) * k;
      const covers = e => {
        if (e.x + e.y > depth) return false;
        const q = toScreen(e.x, e.y);
        return q.sx > x && q.sx < x + w && q.sy > y - 6 && q.sy - 34 < y + h * 0.85;
      };
      const target = FERN_SEE_THROUGH && (covers(player) || visible.some(covers)) ? 0.12 : 1;
      p.alpha += (target - p.alpha) * 0.12;
      ctx.globalAlpha = p.alpha;
      if (p.low && p.scale > p.low) p.scale = Math.max(p.low, p.scale * 0.985); // 被倒下的怪物壓低，大約 1 秒
    }
    drawPlant(p, s, performance.now() / 1000);
    ctx.globalAlpha = 1;
    return;
  }
  if (!sp.c) return; // 圖片還沒載好
  const a = fine(sp);
  ctx.drawImage(sized(a, k), s.sx - a.ax * k, s.sy - a.ay * k, a.w * k, a.h * k);
}

// 腳底下的暗影（長影子在 shadow.js）
function drawShadow(x, y, r) {
  if (mirrored) return;
  const s = toScreen(x, y);
  ctx.drawImage(SPRITE.scorch, s.sx - r, s.sy - r / 2, r * 2, r);
}

function drawPlayer() {
  if (player.hp <= 0) { drawPlayerFallen(); return; }
  const s = toScreen(player.x, player.y);
  if (player.jump) {
    // 跳下墜落點：越掉越深、越小，最後消失在黑暗裡
    const k = Math.min(1, player.jump / JUMP_TIME), hop = Math.sin(Math.min(1, k * 2.2) * Math.PI) * 14;
    const size = 1 - 0.65 * k * k;
    ctx.save();
    ctx.globalAlpha = clamp((1 - k) * 2.2, 0, 1);
    ctx.translate(s.sx, s.sy + 46 * k * k - hop);
    ctx.scale(size, size);
    ctx.translate(-s.sx, -s.sy);
    drawMage(s);
    ctx.restore();
    ctx.globalAlpha = 1;
    return;
  }
  drawMage(s);
}
function drawMage(s) {
  const { hx, hy, bob } = staffTip();
  if (!player.jump && !mirrored) drawContactShadow(ctx, player.x, player.y); // 腳底的接觸陰影（mage.js）
  if (mageArt.ready) {
    const d = player.dir || 0;
    const f = player.frame ?? MAGE.walkFrames;
    drawGraded(ctx, s.sx, s.sy, g => { // 調色後再畫上去，融進環境（mage.js）
      drawMageBody(g, d, f, s.sx, s.sy);
      drawGearLayers(g, d, f, s.sx, s.sy); // 拿著、穿著的東西
    });
    return;
  }
  // 圖還沒載好（或載不到）：先用簡單的形狀代替
  // 長袍
  ctx.fillStyle = '#3a2458';
  ctx.beginPath();
  ctx.moveTo(s.sx - 12, s.sy - 2);
  ctx.lineTo(s.sx + 12, s.sy - 2);
  ctx.lineTo(s.sx + 7, s.sy - 30 + bob);
  ctx.lineTo(s.sx - 7, s.sy - 30 + bob);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#c9a05a'; ctx.lineWidth = 1.5; ctx.stroke();
  // 頭（兜帽）
  ctx.fillStyle = '#24163a';
  ctx.beginPath(); ctx.arc(s.sx, s.sy - 36 + bob, 8, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c9a05a'; ctx.stroke();
  // 法杖
  ctx.strokeStyle = '#7b5a3a'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(hx, hy + 10); ctx.lineTo(hx, hy - 16); ctx.stroke();
}

// 法師倒在地上：長袍攤在地上、兜帽滾到一旁、法杖掉在地上、身下一灘血
function drawPlayerFallen() {
  const s = toScreen(player.x, player.y);
  ctx.fillStyle = 'rgba(70,6,6,0.75)';
  ctx.beginPath(); ctx.ellipse(s.sx + 4, s.sy + 1, 24, 9, 0, 0, Math.PI * 2); ctx.fill();
  // 法杖
  ctx.strokeStyle = '#5b4028'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(s.sx - 22, s.sy + 6); ctx.lineTo(s.sx + 10, s.sy - 6); ctx.stroke();
  // 長袍（躺平）
  ctx.fillStyle = '#2e1c46';
  ctx.beginPath();
  ctx.moveTo(s.sx - 14, s.sy - 4);
  ctx.lineTo(s.sx + 14, s.sy - 9);
  ctx.lineTo(s.sx + 18, s.sy + 1);
  ctx.lineTo(s.sx - 12, s.sy + 5);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 1.2; ctx.stroke();
  // 兜帽
  ctx.fillStyle = '#1c1030';
  ctx.beginPath(); ctx.ellipse(s.sx - 19, s.sy - 1, 7, 5, -0.3, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#8a6a3a'; ctx.stroke();
}

function drawMonster(m) {
  if (skeletonArt.ready) { drawSkeleton(m); return; }
  // 圖還沒載好（或載不到）：先用簡單的形狀代替
  const s = toScreen(m.x, m.y);
  const bob = Math.sin(time * 6 + m.wobble) * 2;
  ctx.globalAlpha = sightAlpha(m); // 走進視野時慢慢浮現
  drawShadow(m.x, m.y, 14);
  // 身體（腐屍般的灰綠色）
  ctx.fillStyle = m.flash > 0 ? '#ffffff' : '#56664a';
  ctx.beginPath();
  ctx.ellipse(s.sx, s.sy - 16 + bob, 11, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1a2014'; ctx.lineWidth = 2; ctx.stroke();
  ctx.globalAlpha = 1;
}

// 紅眼在黑暗中也看得到
function drawMonsterEyes(m) {
  if (skeletonArt.ready) { drawSkeletonEyes(m); return; }
  const s = toScreen(m.x, m.y);
  const bob = Math.sin(time * 6 + m.wobble) * 2;
  const a = sightAlpha(m);
  ctx.globalAlpha = 0.6 * a;
  ctx.drawImage(SPRITE.red, s.sx - 9, s.sy - 31 + bob, 18, 12);
  ctx.globalAlpha = a;
  ctx.fillStyle = '#ff3a22';
  ctx.fillRect(s.sx - 5, s.sy - 24 + bob, 3, 3);
  ctx.fillRect(s.sx + 2, s.sy - 24 + bob, 3, 3);
}

// 暗血色的細血條，沒受傷的怪不顯示
function drawMonsterHpBar(m) {
  if (m.hp >= m.maxHp) return;
  const s = toScreen(m.x, m.y);
  const w = 22, h = 2, y = s.sy - (skeletonArt.ready ? SKELETON.hpBarY : 42);
  const a = ctx.globalAlpha; // 迷霧邊緣的怪，血條也跟著變淡
  ctx.globalAlpha = a * 0.9;
  ctx.fillStyle = 'rgba(0,0,0,0.7)';
  ctx.fillRect(s.sx - w / 2 - 0.5, y - 0.5, w + 1, h + 1);
  ctx.fillStyle = '#6e1a14';
  ctx.fillRect(s.sx - w / 2, y, w * Math.max(0, m.hp / m.maxHp), h);
  ctx.globalAlpha = a;
}

function drawGlow(x, y, r, color) {
  const s = toScreen(x, y);
  drawGlowScreen(s.sx, s.sy, r, color);
}
function drawGlowScreen(x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

function drawHud() {
  hud.style.marginTop = replaying ? '72px' : ''; // 回放時讓開上方的標題
  hud.innerHTML = ''; // 左上角不顯示文字（畫面保持乾淨）

  // 生命球（左下，紅）和魔力球（右下，藍）
  // 顏色配合場景：月光下的暗色調，不要太鮮豔（生命 = 乾掉的暗血色，魔力 = 夜色的灰藍）
  drawOrb(hudLeft() + ORB.edge, H - ORB.bottom - SAFE.b, Math.ceil(player.hp), CONFIG.playerHp, '#120a08', '#7a1e16', 'seraph');
  drawOrb(W - hudRight() - ORB.edge, H - ORB.bottom - SAFE.b, Math.floor(player.mana), CONFIG.playerMana, '#090b10', '#2e4a74', 'gargoyle');
  drawXpBar();
  drawStaminaBar();
  drawTarget();

  if (gameOver) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#c0281c';
    ctx.font = 'bold 42px "Microsoft JhengHei", serif';
    ctx.fillText('你已死亡', W / 2, H / 2 - 40);
    const d = deathInfo || { level: 1, kills, time, best: bestLevel };
    ctx.fillStyle = '#d9b36a';
    ctx.font = '18px "Microsoft JhengHei", sans-serif';
    ctx.fillText(`這一世練到 ${d.level} 等，擊殺 ${d.kills} 隻，撐了 ${formatDuration(d.time)}`, W / 2, H / 2, W - 24);
    ctx.fillStyle = '#a08a68';
    ctx.font = '15px "Microsoft JhengHei", sans-serif';
    ctx.fillText(`倒在墜淵第 ${d.depth || 1} 層　最高紀錄 ${d.best} 等`, W / 2, H / 2 + 26);
    ctx.fillStyle = '#c0281c';
    ctx.fillText('硬核模式：等級已歸零，點一下從第 1 層重新開始', W / 2, H / 2 + 56, W - 24);
  }
}

// 經驗條：在生命球和魔力球中間
// ---------- 畫面上方：目前打的怪物名字和血量 ----------
let target = null;      // { m: 怪物, t: 最後一次打到的時間 }
let targetTop = { y: 10, at: -1 };
function targetY(x0, x1) { // 避開上方的按鈕（手機上「裝備」和開發模式會在中間），每半秒重新量一次
  const now = performance.now();
  if (now - targetTop.at < 500) return targetTop.y;
  let y = 10 + CONFIG.targetDown;
  for (const el of document.querySelectorAll('#menuToggle, #menu.open, #hud, #dev > .head')) {
    const r = el.getBoundingClientRect();
    if (r.width && r.right > x0 && r.left < x1 && r.top < 60) y = Math.max(y, r.bottom + 8 + CONFIG.targetDown);
  }
  targetTop = { y, at: now };
  return y;
}
function drawTarget() {
  if (!target || replaying) return;
  const m = target.m, age = time - target.t;
  if (m.hp <= 0 || !monsters.includes(m) || age > CONFIG.targetShow) { target = null; return; }
  const a = Math.min(1, (CONFIG.targetShow - age) / 0.5); // 最後半秒淡掉
  const w = CONFIG.targetWidth, h = CONFIG.targetHeight, x0 = W / 2 - w / 2, y = targetY(x0, x0 + w);
  const ratio = clamp(m.hp / m.maxHp, 0, 1);
  ctx.save(); ctx.globalAlpha = a;
  // 沒有邊框：半透明的深色底，血是暗紅色
  ctx.fillStyle = 'rgba(8,6,5,0.7)'; ctx.fillRect(x0, y, w, h);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#ff2a1a'); g.addColorStop(1, '#b0100a');
  ctx.globalAlpha = a * CONFIG.targetRed; ctx.fillStyle = g; ctx.fillRect(x0, y, w * ratio, h); ctx.globalAlpha = a;
  // 名字在中間
  ctx.font = '600 12px "Microsoft JhengHei", "PingFang TC", sans-serif';
  ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.85)';
  ctx.textAlign = 'center';
  ctx.strokeText(CONFIG.monsterName, W / 2, y + h / 2 + 1); ctx.fillStyle = '#d8c8a8'; ctx.fillText(CONFIG.monsterName, W / 2, y + h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
  ctx.restore();
}

function drawXpBar() {
  // 經驗條：簡單的細石框 + 深色凹槽，經驗是看得清楚的暗琥珀色
  const x0 = hudLeft() + ORB.barGap, x1 = W - hudRight() - ORB.barGap, y = H - 22 - SAFE.b, h = 5;
  const w = x1 - x0;
  if (w < 60) return;
  const isMax = level >= CONFIG.maxLevel;
  const ratio = isMax ? 1 : xp / xpToNext(level);

  // 石框：上亮下暗
  const sg = ctx.createLinearGradient(0, y - 2, 0, y + h + 2);
  sg.addColorStop(0, '#5f5a52'); sg.addColorStop(1, '#24211d');
  ctx.fillStyle = sg;
  ctx.fillRect(x0 - 2, y - 2, w + 4, h + 4);
  // 凹槽
  ctx.fillStyle = '#080706';
  ctx.fillRect(x0, y, w, h);
  // 經驗
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#c4934a'); g.addColorStop(1, '#6a4716');
  ctx.fillStyle = g;
  ctx.fillRect(x0, y, w * ratio, h);
  // 每 10% 一道細刻痕
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  for (let i = 1; i < 10; i++) ctx.fillRect(Math.round(x0 + (w * i) / 10), y, 1, h);

  // 文字
  ctx.textAlign = 'center';
  ctx.font = '600 11px "Microsoft JhengHei", "PingFang TC", sans-serif';
  const text = isMax
    ? `等級 ${level}（最高等級）`
    : `等級 ${level}　經驗 ${Math.floor(xp)} / ${xpToNext(level)}（${Math.floor(ratio * 100)}%）`;
  ctx.fillStyle = 'rgba(0,0,0,0.9)';
  ctx.fillText(text, (x0 + x1) / 2 + 1, y - 7 + 1, w);
  ctx.fillStyle = '#b3a68c';
  ctx.fillText(text, (x0 + x1) / 2, y - 7, w);
}

// 體力條：經驗條下面左邊一小段，跑步時變少，用完了（只能走路）變暗紅色
function drawStaminaBar() {
  const x0 = hudLeft() + ORB.barGap, x1 = W - hudRight() - ORB.barGap, y = H - 22 - SAFE.b + 10, h = 3;
  const w = Math.min(160, (x1 - x0) * 0.3);
  if (x1 - x0 < 60) return;
  const r = Math.max(0, Math.min(1, (player.stamina ?? CONFIG.stamina) / CONFIG.stamina));
  ctx.fillStyle = '#2a2620'; ctx.fillRect(x0 - 1, y - 1, w + 2, h + 2); // 細框
  ctx.fillStyle = '#080706'; ctx.fillRect(x0, y, w, h);                 // 凹槽
  ctx.fillStyle = player.tired ? '#6e2a1c' : '#9a8a52';                  // 體力：乾草黃；累了：暗紅
  ctx.fillRect(x0, y, w * r, h);
}

// 生命球、魔力球：玻璃球裡裝著會晃、會流動的液體
const ORB = {
  move: false,    // 液體會不會動（false = 靜止：水面平的、紋路和氣泡不動）
  wave: 1.4,      // 平常水面起伏多高（像素）
  splash: 7,      // 血量突然變化時，水面多晃多少
  settle: 1.6,    // 晃動幾秒內平靜下來（越大越快）
  follow: 4,      // 水位跟上實際數值的快慢
  flow: 0.35,     // 液體裡流動紋路的明顯程度
  bubbles: 4,     // 往上浮的小氣泡數量
  gloss: 0.22,    // 玻璃左上的反光有多亮（0 = 沒有）
  spot: 0.55,     // 反光裡一個柔和的亮點
  scale: 0.68,    // 球和石像整體的大小（1 = 原本）
  edge: 38,       // 球心離螢幕左右邊多遠（像素）
  bottom: 32,     // 球心離螢幕底部多遠
  barGap: 74,     // 經驗條兩端讓給球的寬度
  maxWidth: 640,  // 底部介面（兩顆球加經驗條）最寬多少；螢幕更寬時整組放在中間
};
// 底部介面左右兩邊各空多少：手機就貼邊（留瀏海安全區），寬螢幕就把整組擠到中間
function hudLeft() { return Math.max(SAFE.l, (W - ORB.maxWidth) / 2); }
function hudRight() { return Math.max(SAFE.r, (W - ORB.maxWidth) / 2); }
const orbState = {};
// 球上的石像（tools/render_orb.py 用 Blender 算的）
// [寬, 高, 球心 x, 球心 y]（介面像素）
const ORB_FRAME = { seraph: [110.67, 152, 55.33, 113.67], seraphoff: [110.67, 149.33, 55.33, 111], gargoyle: [101.33, 174, 50.67, 135.67], gargoyleoff: [101.33, 174, 50.67, 135.67] }; // seraph = 跪在生命球上祈禱的天使石像，gargoyle = 蹲在魔力球上的石雕惡魔 // gargoyle = 蹲在球上的石雕惡魔
const orbFrameArt = {};
for (const k in ORB_FRAME) { const im = new Image(); im.onload = () => { orbFrameArt[k] = im; }; im.src = 'assets/ui/orb_' + k + '.webp?v=15'; }
// 石像的燈光：點一下天使開關頭上的光環，點一下惡魔開關發光的眼睛（記在瀏覽器裡，下次打開還是一樣）
const LIGHT_KEY = { seraph: 'abyss-fallen-halo', gargoyle: 'abyss-fallen-eyes' };
const statueLit = { seraph: true, gargoyle: true };
for (const k in LIGHT_KEY) try { statueLit[k] = localStorage.getItem(LIGHT_KEY[k]) !== 'off'; } catch (e) { /* 讀不到就用預設：開 */ }
const orbRects = {}; // 每顆球連石像在螢幕上的範圍（畫的時候記下來，點擊時用）
function orbHit(key, px, py) {
  const r = orbRects[key];
  return r && px >= r.x0 && px <= r.x1 && py >= r.y0 && py <= r.y1;
}
// 開發模式：點地面讓法師走過去（點一下就變成手動，自動打怪和探索停掉；開發面板可以切回自動）
function manualClick(e) {
  if (!DEV_MODE || gameOver || replaying || entering || intro || player.jump) return;
  for (const k in LIGHT_KEY) if (orbHit(k, e.clientX, e.clientY)) return; // 點的是石像
  const sx = (e.clientX - camT.ox) / camT.s, sy = (e.clientY - camT.oy) / camT.s; // 畫面 → 等角座標 → 地面
  const x = clamp(sy + sx / 2, 10, MAP_SIZE - 10), y = clamp(sy - sx / 2, 10, MAP_SIZE - 10);
  player.manualTo = nearestWalkable(x, y, 200);
  if (!DEV.manual) { DEV.manual = true; if (window.showManual) showManual(); }
}
// 手動走的路線記下來（存在瀏覽器，給 Claude 看）：每 0.25 秒記一點
const WALK_LOG_KEY = 'abyss-fallen-dev-walklog';
let walkLogAt = 0, walkLogSaved = 0;
function logManualWalk() {
  if (!DEV.walkLog || DEV.walkLog.seed !== world.seed) {
    try { DEV.walkLog = JSON.parse(localStorage.getItem(WALK_LOG_KEY + ':' + world.seed)); } catch (err) { DEV.walkLog = null; } // 每張地圖各記一份，換地圖不會蓋掉
    if (!DEV.walkLog || DEV.walkLog.seed !== world.seed) DEV.walkLog = { seed: world.seed, pts: [] }; // 換了地圖：重新記
  }
  if (time - walkLogAt < 0.25) return;
  walkLogAt = time;
  const pts = DEV.walkLog.pts, last = pts[pts.length - 1];
  if (!last || Math.hypot(last[0] - player.x, last[1] - player.y) > 4) pts.push([Math.round(player.x), Math.round(player.y)]);
  if (performance.now() - walkLogSaved > 2000) { walkLogSaved = performance.now(); try { const j = JSON.stringify(DEV.walkLog); localStorage.setItem(WALK_LOG_KEY + ':' + world.seed, j); localStorage.setItem(WALK_LOG_KEY, j); } catch (err) { /* 存不了就算了 */ } }
}
canvas.addEventListener('click', e => {
  manualClick(e);
  for (const k in LIGHT_KEY) {
    if (!orbHit(k, e.clientX, e.clientY)) continue;
    statueLit[k] = !statueLit[k];
    try { localStorage.setItem(LIGHT_KEY[k], statueLit[k] ? 'on' : 'off'); } catch (err) { /* 存不了就只有這次有效 */ }
  }
});
let orbNoise = null;
function makeOrbNoise() { // 一張柔和的雲狀紋路，疊在液體上慢慢飄，看起來像在翻湧
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), rnd = mulberry32(77);
  g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 70; i++) {
    const x = rnd() * 128, y = rnd() * 128, r = 8 + rnd() * 26, v = rnd() < 0.5 ? 0 : 255;
    for (const dx of [-128, 0, 128]) for (const dy of [-128, 0, 128]) { // 四邊接得起來，捲動時才沒有接縫
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      gr.addColorStop(0, `rgba(${v},${v},${v},0.18)`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
      g.fillStyle = gr; g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
    }
  }
  return c;
}
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function drawOrb(x, y, value, max, bg, fill, key = fill) {
  ctx.save(); ctx.translate(x, y); ctx.scale(ORB.scale, ORB.scale); ctx.translate(-x, -y); // 整顆球連石像一起縮放
  const r = 34, now = performance.now() / 1000;
  const ratio = clamp(value / max, 0, 1);
  const st = orbState[key] || (orbState[key] = { shown: ratio, wob: 0, t: now, seed: Object.keys(orbState).length * 3.7 });
  const dt = Math.min(0.1, now - st.t); st.t = now;
  const before = st.shown;
  st.shown += (ratio - st.shown) * Math.min(1, dt * ORB.follow);
  st.wob = Math.min(1, st.wob * Math.exp(-dt * ORB.settle) + Math.abs(ratio - before) * 6); // 突然掉血、回血 → 水面晃起來
  const c = hexRgb(fill), lite = c.map(v => Math.min(255, v * 1.2 + 10)), deep = c.map(v => v * 0.35);
  const T = ORB.move ? now + st.seed : st.seed, amp = ORB.move ? ORB.wave + ORB.splash * st.wob : 0;
  const level = y + r - st.shown * r * 2;
  const surf = px => level + Math.sin(px * 0.11 + T * 1.7) * amp * 0.6 + Math.sin(px * 0.23 - T * 2.6) * amp * 0.35 + Math.sin(px * 0.05 + T * 0.9) * amp * 0.5;

  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  if (st.shown > 0.002) {
    // 液體：水面是幾道波浪疊起來，越往下越深
    ctx.beginPath(); ctx.moveTo(x - r, surf(-r));
    for (let i = -r; i <= r; i += 3) ctx.lineTo(x + i, surf(i));
    ctx.lineTo(x + r, y + r + 2); ctx.lineTo(x - r, y + r + 2); ctx.closePath();
    const gr = ctx.createLinearGradient(0, level - 4, 0, y + r);
    gr.addColorStop(0, `rgb(${lite})`); gr.addColorStop(0.18, `rgb(${c})`); gr.addColorStop(1, `rgb(${deep})`);
    ctx.fillStyle = gr; ctx.fill();
    ctx.save(); ctx.clip();
    // 裡面慢慢翻湧的紋路：兩層往不同方向飄
    orbNoise = orbNoise || makeOrbNoise();
    ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = ORB.flow * 2;
    for (const [sx, sy, sc] of [[6, -4, 1], [-4, -7, 0.7]]) {
      const ox = ((T * sx) % 128 + 128) % 128, oy = ((T * sy) % 128 + 128) % 128, w = 128 * sc;
      for (let i = 0; i <= 1; i++) for (let j = 0; j <= 1; j++) ctx.drawImage(orbNoise, x - r - ox * sc + i * w, y - r - oy * sc + j * w, w, w);
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    // 小氣泡慢慢往上浮
    for (let i = 0; i < (ORB.move ? ORB.bubbles : 0); i++) {
      const life = 3 + i * 0.7, u = ((T + i * 1.9) % life) / life;
      const bx = x + Math.sin(i * 12.9 + st.seed) * r * 0.55 + Math.sin(T * 2 + i) * 1.5, by = y + r - u * (y + r - level + 4);
      ctx.fillStyle = `rgba(${lite},${0.35 * Math.sin(u * Math.PI)})`;
      ctx.beginPath(); ctx.arc(bx, by, 1 + (i % 2) * 0.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    // 水面那一條亮線
    ctx.beginPath(); ctx.moveTo(x - r, surf(-r));
    for (let i = -r; i <= r; i += 3) ctx.lineTo(x + i, surf(i));
    ctx.strokeStyle = `rgba(${lite},0.2)`; ctx.lineWidth = 1; ctx.stroke();
  }
  // 玻璃球：邊緣暗一點，左上一道弧形反光
  const vg = ctx.createRadialGradient(x - r * 0.25, y - r * 0.3, r * 0.3, x, y, r);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.75, 'rgba(0,0,0,0.12)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = vg; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.beginPath(); ctx.ellipse(x - r * 0.32, y - r * 0.42, r * 0.42, r * 0.2, -0.6, 0, Math.PI * 2);
  const hg = ctx.createLinearGradient(x - r * 0.6, y - r * 0.7, x - r * 0.1, y - r * 0.2);
  hg.addColorStop(0, `rgba(255,245,225,${ORB.gloss})`); hg.addColorStop(1, 'rgba(255,245,225,0)');
  ctx.fillStyle = hg; ctx.fill();
  const sp = ctx.createRadialGradient(x - r * 0.38, y - r * 0.4, 0, x - r * 0.38, y - r * 0.4, r * 0.16); // 柔和的亮點
  sp.addColorStop(0, `rgba(255,248,235,${ORB.spot})`); sp.addColorStop(1, 'rgba(255,248,235,0)');
  ctx.fillStyle = sp; ctx.fillRect(x - r, y - r, r, r);
  ctx.restore();
  const off = key in statueLit && !statueLit[key] && orbFrameArt[key + 'off'] ? key + 'off' : key; // 燈關掉時換成沒發光的那張
  const fr = ORB_FRAME[off], art = orbFrameArt[off];
  if (fr) orbRects[key] = { x0: x - fr[2] * ORB.scale, x1: x + (fr[0] - fr[2]) * ORB.scale, y0: y - fr[3] * ORB.scale, y1: y + (fr[1] - fr[3]) * ORB.scale };
  if (fr && art) ctx.drawImage(art, x - fr[2], y - fr[3], fr[0], fr[1]);
  else { ctx.strokeStyle = '#5e4a33'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); } // 外框圖還沒載好
  ctx.restore();
  // 數字放在球的正中間（字不跟著縮，才看得清楚）
  const text = `${value} / ${max}`;
  ctx.textAlign = 'center';
  ctx.font = 'bold 10.5px "Microsoft JhengHei", "PingFang TC", sans-serif';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(0,0,0,0.85)';
  ctx.textBaseline = 'middle';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = '#e8d2a0';
  ctx.fillText(text, x, y);
  ctx.textBaseline = 'alphabetic';
}

// ---------- 小工具 ----------
function nearestMonster() {
  let best = null, bd = Infinity;
  for (const m of monsters) {
    const d = dist(player, m);
    if (d < bd) { bd = d; best = m; }
  }
  return best;
}
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function rand(a, b) { return a + Math.random() * (b - a); }
