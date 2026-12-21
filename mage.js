// ============================================================
//  法師：走路和站立的圖、面向哪一邊、走到第幾步
//  比地圖早載入，網路慢的時候一開始就看得到法師（不會先看到暫代的形狀）
// ============================================================
// 法師的圖：8 個方向，每個方向一張，前 16 格走路、最後 1 格站著
const MAGE = {
  version: '?v=13',  // 圖有重算就加一
  walkFrames: 16,
  stride: 82,       // 走完左右各一步，前進多少距離（跟圖對得上，腳才不會滑）
  turnSpeed: 16,    // 轉身多快（弧度／秒；掉頭約 0.2 秒，太快會像瞬間翻過去）
  footDown: [5, 13], // 第幾格是腳踩下去的時候（發出腳步聲）
};
const mageArt = { body: [], sil: [], ready: false, shadow: [], shadowReady: false };
(function loadMage() {
  let left = 8;
  for (let d = 0; d < 8; d++) {
    loadArt('mage' + d, c => {
      // 另外做一張全黑的剪影，給月光拉長的影子用
      const sil = document.createElement('canvas'); sil.width = c.width; sil.height = c.height;
      const g = sil.getContext('2d'); g.drawImage(c, 0, 0);
      g.globalCompositeOperation = 'source-in'; g.fillStyle = '#000'; g.fillRect(0, 0, sil.width, sil.height);
      mageArt.body[d] = c; mageArt.sil[d] = sil;
      if (--left === 0) mageArt.ready = true;
    }, () => {}, 'hero', MAGE.version);
  }
  // 月光的影子：在 Blender 裡用同一個月亮算好，每一格都貼著腳（剪影壓扁的影子，跨大步時腳會跟影子分開）
  // 身體的圖先載，影子晚一點到；到之前先用剪影代替
  let shadows = 8;
  for (let d = 0; d < 8; d++) {
    loadArt('mageshadow' + d, c => {
      mageArt.shadow[d] = c;
      if (--shadows === 0) mageArt.shadowReady = true;
    }, () => {}, 'hero', MAGE.version);
  }
})();
// ---------- 跑步：探索時用慢跑（MCO Jog），體力用完改走路（game.js 的 runSpeed、stamina） ----------
const RUN = {
  frames: 16,        // 一輪幾格（左右各一步）
  stride: 103.8,     // 跑完一輪前進多少距離（Blender 量的，腳才不會滑）
  footDown: [4, 11], // 第幾格腳踩下去（發出腳步聲）
};
// 一輪慢跑中，踩在地上的腳每一小段往後滑多少（Blender 量的，96 段，平均 = 1；跟 WALK_SLIDE 一樣用來讓腳貼著地面）
const RUN_SLIDE = [1.127,1.135,1.137,1.131,0.958,0.982,1,1.011,0.816,0.851,0.877,0.892,0.922,0.923,0.916,0.9,0.767,0.71,0.644,0.57,0.414,0.258,0.259,0.26,0.708,0.732,0.754,0.775,1.218,1.23,1.235,1.232,1.464,1.45,1.431,1.41,1.35,1.35,1.346,1.339,1.271,1.279,1.283,1.281,1.21,1.225,1.235,1.24,1.117,1.13,1.138,1.141,1.014,1.041,1.059,1.067,1.029,1.03,1.022,1.007,0.944,0.916,0.886,0.853,0.76,0.38,0,0,0.378,0.378,0.377,0.376,0.537,0.578,0.616,0.65,1.185,1.22,1.236,1.235,1.411,1.409,1.401,1.388,1.34,1.343,1.342,1.338,1.275,1.298,1.314,1.323,1.229,1.251,1.264,1.269];
const runArt = { body: [], wand: [], shadow: [], wandShadow: [], ready: false };
(function loadRun() {
  let left = 32; // 四層都載好才跑，免得身體和魔杖對不上
  const done = () => { if (--left === 0) runArt.ready = true; };
  for (let d = 0; d < 8; d++) {
    loadArt('magerun' + d, c => { runArt.body[d] = c; done(); }, () => {}, 'hero', MAGE.version);
    loadArt('wandrun' + d, c => { runArt.wand[d] = c; done(); }, () => {}, 'hero', MAGE.version);
    loadArt('magerunshadow' + d, c => { runArt.shadow[d] = c; done(); }, () => {}, 'hero', MAGE.version);
    loadArt('wandrunshadow' + d, c => { runArt.wandShadow[d] = c; done(); }, () => {}, 'hero', MAGE.version);
  }
})();
const running = () => player.runAnim && runArt.ready && castCell() == null; // 現在畫跑步的圖嗎

// ---------- 施法：放火球時右手往前揮一下魔杖（上半身動作，腳站著不動） ----------
const CAST = {
  on: true,       // 要不要播施法動作（關掉 = 像以前一樣，一決定就馬上放火球，身體不動）
  frames: 24,     // 圖有幾格
  time: 0.9,      // 整個動作幾秒（跟 Mixamo 原本的速度差不多，太快會一格一格跳）
  release: 0.55,  // 動作開始後幾秒火球飛出去（手伸最直、魔杖指向前方的那一刻）
  chest: 34,      // 火球從身體中間多高的地方發出（法師大約 76 高）
};
const castArt = { body: [], wand: [], shadow: [], wandShadow: [], ready: false };
(function loadCast() {
  let left = 32; // 四層都載好才播，免得身體和魔杖對不上
  const done = () => { if (--left === 0) castArt.ready = true; };
  for (let d = 0; d < 8; d++) {
    loadArt('magecast' + d, c => { castArt.body[d] = c; done(); }, () => {}, 'hero', MAGE.version);
    loadArt('wandcast' + d, c => { castArt.wand[d] = c; done(); }, () => {}, 'hero', MAGE.version);
    loadArt('magecastshadow' + d, c => { castArt.shadow[d] = c; done(); }, () => {}, 'hero', MAGE.version);
    loadArt('wandcastshadow' + d, c => { castArt.wandShadow[d] = c; done(); }, () => {}, 'hero', MAGE.version);
  }
})();
// 現在是施法動作的第幾格（沒在施法、或圖還沒載好就是 null）
function castCell() {
  return player.castF != null && castArt.ready ? player.castF : null;
}
const holdingWand = () => Object.values(gear.worn).includes('wand');

// ---------- 裝備：穿在身上的東西是另外一層圖，畫在身體上面 ----------
// 每種物品：名稱、穿在哪個部位、在背包裡占幾格（寬, 高）、身上那層圖的名字
const ITEMS = {
  // pose = 拿著它時身體換成另一套走路圖（拿魔杖時右手擺小一點、杖尖朝前下方，才不會筆直朝上）
  wand: { name: '魔杖', slot: 'mainHand', size: [1, 2], layer: 'wand', pose: 'magewand' },
};
// 身上穿的（部位 → 物品）和背包裡的（物品、放在第幾格：左上角那格的編號）
const gear = { worn: {}, bag: [{ id: 'wand', at: 0 }] };
const gearArt = {}; // 物品那層圖：{ body: [8 個方向], shadow: [8 個方向], pose: 身體換的圖, poseShadow, ready }
function loadGearArt(id) {
  const layer = ITEMS[id] && ITEMS[id].layer;
  if (!layer || gearArt[layer]) return;
  const art = gearArt[layer] = { body: [], shadow: [], pose: [], poseShadow: [], ready: false };
  const pose = ITEMS[id].pose;
  let left = pose ? 32 : 16; // 全部載好才換上，免得身體和魔杖對不上
  const done = () => { if (--left === 0) art.ready = true; };
  for (let d = 0; d < 8; d++) {
    loadArt(layer + d, c => { art.body[d] = c; done(); }, () => {}, 'hero', MAGE.version);
    loadArt(layer + 'shadow' + d, c => { art.shadow[d] = c; done(); }, () => {}, 'hero', MAGE.version);
    if (pose) {
      loadArt(pose + d, c => { art.pose[d] = c; done(); }, () => {}, 'hero', MAGE.version);
      loadArt(pose + 'shadow' + d, c => { art.poseShadow[d] = c; done(); }, () => {}, 'hero', MAGE.version);
    }
  }
}
// 現在身上穿著、而且圖已經載好的那幾層
function wornLayers() {
  const out = [];
  for (const id of Object.values(gear.worn)) {
    const art = gearArt[ITEMS[id].layer];
    if (art && art.ready) out.push(ITEMS[id].layer);
  }
  return out;
}
// 畫一張圖表裡的某一格：box = [寬, 高, 腳底 x, 腳底 y]（遊戲單位），q = 圖放大幾倍算的
function drawSheetCell(g, img, box, q, frame, x, y) {
  const [w, h, ax, ay] = box, cols = MAGE_ART.cols;
  g.drawImage(img, (frame % cols) * w * q, Math.floor(frame / cols) * h * q, w * q, h * q, x - ax, y - ay, w, h);
}
// 拿著會換身體姿勢的東西時：{ name, art }，沒有就 null
function wornPose() {
  for (const id of Object.values(gear.worn)) {
    const it = ITEMS[id], art = gearArt[it.layer];
    if (it.pose && art && art.ready) return { name: it.pose, art };
  }
  return null;
}
// 畫法師的身體（拿魔杖時換成拿魔杖的走路圖）
function drawMageBody(g, dir, frame, x, y) {
  const cf = castCell();
  if (cf != null) return drawSheetCell(g, castArt.body[dir], MAGE_ART.magecast[dir], MAGE_ART.scale, cf, x, y);
  if (running()) return drawSheetCell(g, runArt.body[dir], MAGE_ART.magerun[dir], MAGE_ART.scale, frame, x, y);
  const p = wornPose();
  if (p) drawSheetCell(g, p.art.pose[dir], MAGE_ART[p.name][dir], MAGE_ART.scale, frame, x, y);
  else drawMageCell(g, mageArt.body[dir], dir, frame, x, y);
}
function drawGearLayers(g, dir, frame, x, y) {
  const cf = castCell();
  if (cf != null) { if (holdingWand()) drawSheetCell(g, castArt.wand[dir], MAGE_ART.wandcast[dir], MAGE_ART.scale, cf, x, y); return; }
  if (running()) { if (holdingWand()) drawSheetCell(g, runArt.wand[dir], MAGE_ART.wandrun[dir], MAGE_ART.scale, frame, x, y); return; }
  for (const layer of wornLayers()) drawSheetCell(g, gearArt[layer].body[dir], MAGE_ART[layer][dir], MAGE_ART.scale, frame, x, y);
}
function drawGearShadows(g, dir, frame, x, y) {
  const cf = castCell();
  if (cf != null) { if (holdingWand()) drawSheetCell(g, castArt.wandShadow[dir], MAGE_ART.wandcastShadow[dir], 1, cf, x, y); return; }
  if (running()) { if (holdingWand()) drawSheetCell(g, runArt.wandShadow[dir], MAGE_ART.wandrunShadow[dir], 1, frame, x, y); return; }
  for (const layer of wornLayers()) drawSheetCell(g, gearArt[layer].shadow[dir], MAGE_ART[layer + 'Shadow'][dir], 1, frame, x, y);
}

// 畫法師的某一格（g = 畫在哪裡，x, y = 腳底）
function drawMageCell(g, img, dir, frame, x, y) {
  const [w, h, ax, ay] = MAGE_ART.box[dir], q = MAGE_ART.scale, cols = MAGE_ART.cols;
  g.drawImage(img, (frame % cols) * w * q, Math.floor(frame / cols) * h * q, w * q, h * q, x - ax, y - ay, w, h);
}
// 每一步都更新：照實際走的方向轉身，照實際走的距離邁步
// 走路一輪中，踩在地上的腳每一小段往後滑多少（Blender 量的，96 段，平均 = 1）。
// 腳換步時身體會慢下來，一輪最後還有一小段完全不動；遊戲如果用固定速度推著圖走，那幾段腳就會在地上滑、看起來在飄。
// 所以：走了多少距離 → 換算成動畫走到哪一格，讓圖裡的腳跟地面一起動
const WALK_SLIDE = [1.129,1.129,1.128,1.124,1.11,1.102,1.093,1.096,1.114,1.107,1.099,1.094,1.089,1.077,1.063,1.058,1.056,1.05,1.043,0.995,0.996,1.008,1.019,0.814,0.853,0.893,0.881,0.586,0.597,0.816,1.036,1.072,1.077,1.081,1.076,1.075,1.085,1.094,1.093,1.102,1.116,1.127,1.125,1.13,1.136,1.138,1.14,1.142,1.143,1.137,1.065,1.064,1.062,1.068,1.091,1.088,1.085,1.095,1.111,1.108,1.103,1.083,1.068,1.066,1.063,1.041,1.039,1.043,1.045,0.878,0.869,0.871,0.849,0.601,0.608,0.79,0.971,1.058,1.063,1.066,1.075,1.095,1.102,1.108,1.121,1.14,1.152,1.162,1.127,1.118,1.128,1.133,0.182,0,0,0];
const cumSlide = sl => { const c = [0]; for (const v of sl) c.push(c[c.length - 1] + v); return c.map(v => v / c[c.length - 1]); };
const WALK_CUM = cumSlide(WALK_SLIDE), RUN_CUM = cumSlide(RUN_SLIDE);
function walkPhase(u, cum = WALK_CUM) { // u = 這一輪走了幾成（0～1）→ 動畫走到幾成
  const n = cum.length - 1;
  let lo = 0, hi = n;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= u) lo = m; else hi = m; }
  const span = cum[lo + 1] - cum[lo] || 1;
  return (lo + (u - cum[lo]) / span) / n;
}

function animateMage(dt) {
  if (player.lastX === undefined) { player.lastX = player.x; player.lastY = player.y; player.face = player.facing || 0; player.dir = 0; player.step = 0; player.frame = MAGE.walkFrames; }
  const moved = Math.hypot(player.x - player.lastX, player.y - player.lastY);
  player.lastX = player.x; player.lastY = player.y;
  const turn = angleGap(player.facing, player.face);
  player.face += clamp(turn, -MAGE.turnSpeed * dt, MAGE.turnSpeed * dt);
  // 轉超過一半多一點才換圖，免得在兩個方向之間閃來閃去
  if (Math.abs(angleGap(player.face, (1 - player.dir) * Math.PI / 4)) > 0.48) player.dir = faceToDir(player.face);
  const run = player.running && player.walking && runArt.ready;
  if (player.walking && moved > 0.01) {
    // 走路和跑步都是左右各一步一輪，換的時候接著同一個位置走下去
    const A = run ? { stride: RUN.stride, frames: RUN.frames, foot: RUN.footDown, cum: RUN_CUM } : { stride: MAGE.stride, frames: MAGE.walkFrames, foot: MAGE.footDown, cum: WALK_CUM };
    player.step = (player.step + moved / A.stride) % 1;
    const before = player.frame, was = player.runAnim;
    player.runAnim = run;
    player.frame = Math.floor(walkPhase(player.step, A.cum) * A.frames) % A.frames;
    if ((player.frame !== before || was !== run) && A.foot.includes(player.frame)) {
      footStep(A.foot.indexOf(player.frame)); // 腳步聲、灰塵或踩水
    }
  } else {
    player.frame = MAGE.walkFrames; // 站著
    player.runAnim = false;
  }
  // 施法動作走到第幾格
  player.castF = player.cast ? Math.min(CAST.frames - 1, Math.floor(player.cast.t / CAST.time * CAST.frames)) : null;
}

// 角色調色：算出來的角色比地面亮、顏色乾淨，看起來像貼上去的。畫上去之前先壓暗一點、染一點霧的顏色，
// 而且越靠近腳越暗（地面擋住反光），人才融進墓園裡、有重量
const GRADE = {
  dark: 0.22,  // 整體壓暗多少（0 = 不變）
  fog: 0.12,   // 染上多少夜霧的藍灰色
  feet: 0.35,  // 腳邊再暗多少（從腰往下慢慢變暗）
  fire: 0.22,  // 火球、爆炸在附近時，角色朝火的那一側變亮變暖多少（0 = 不會）
  fireR: 1.2,  // 火光照得到角色的距離（乘上那團光照地面的範圍）
};
let gradeCanvas = null, gradeMask = null;
// 附近的火（火球、爆炸、地上的餘燼）照在角色身上：回傳螢幕上火在哪個方向（dx, dy）、多亮（amt）、多近（near，1 = 就在身上）
function fireOnHero() {
  let dx = 0, dy = 0, amt = 0, near = 0;
  const add = (x, y, r, a) => {
    const d = Math.hypot(x - player.x, y - player.y), R = r * GRADE.fireR;
    if (d >= R) return;
    const k = a * Math.pow(1 - d / R, 1.5); // 越近越亮
    const p = toScreen(x, y), q = toScreen(player.x, player.y), l = Math.hypot(p.sx - q.sx, p.sy - q.sy) || 1;
    dx += (p.sx - q.sx) / l * k; dy += (p.sy - q.sy) / l * k; amt += k;
    near = Math.max(near, k * Math.max(0, 1 - d / 40));
  };
  for (const f of fireballs) if (!f.exploded) add(f.x, f.y, LIGHT.fireball, 0.62);
  for (const l of lights) add(l.x, l.y, l.r, 1.4 * l.life / l.max);
  for (const s of scorches) { const e = (s.life - (s.max - 1.5)) / 1.5; if (e > 0) add(s.x, s.y, 70, 0.5 * e); }
  const l = Math.hypot(dx, dy) || 1;
  return { dx: dx / l, dy: dy / l, amt: Math.min(1, amt), near: Math.min(1, near) };
}
// draw(g) 把角色畫在 g 上（腳底在 x, y）；先畫在小畫布上調色，再貼回去
function drawGraded(g, x, y, draw) {
  const fire = GRADE.fire && !mirrored ? fireOnHero() : null, lit = fire && fire.amt > 0.02;
  if (!GRADE.dark && !GRADE.fog && !GRADE.feet && !lit) { draw(g); return; }
  const k = g.getTransform().a, L = 48, T = 100, W = 96, H = 108; // 角色可能占的範圍（從腳底往左 L、往上 T）
  const c = gradeCanvas || (gradeCanvas = document.createElement('canvas'));
  const cw = Math.ceil(W * k), ch = Math.ceil(H * k);
  if (c.width < cw || c.height < ch) { c.width = Math.max(c.width, cw); c.height = Math.max(c.height, ch); }
  const o = c.getContext('2d');
  o.setTransform(1, 0, 0, 1, 0, 0);
  o.clearRect(0, 0, cw, ch);
  o.setTransform(k, 0, 0, k, (L - x) * k, (T - y) * k);
  draw(o);
  o.setTransform(1, 0, 0, 1, 0, 0);
  o.globalCompositeOperation = 'source-atop'; // 只染在角色身上
  if (GRADE.fog) { o.fillStyle = LIGHT.ambient; o.globalAlpha = GRADE.fog; o.fillRect(0, 0, cw, ch); }
  if (GRADE.dark) { o.fillStyle = '#000'; o.globalAlpha = GRADE.dark; o.fillRect(0, 0, cw, ch); }
  if (GRADE.feet) {
    const gr = o.createLinearGradient(0, (T - 45) * k, 0, T * k); // 腰到腳底
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,' + GRADE.feet + ')');
    o.globalAlpha = 1; o.fillStyle = gr; o.fillRect(0, 0, cw, ch);
  }
  if (lit) {
    // 火光：朝火的那一側用「濾色」加上暖橘色（暗的地方變亮、亮的地方不會爆白），再用原本的形狀剪回角色
    const m = gradeMask || (gradeMask = document.createElement('canvas'));
    if (m.width < c.width || m.height < c.height) { m.width = c.width; m.height = c.height; }
    const mo = m.getContext('2d');
    mo.globalCompositeOperation = 'copy'; mo.drawImage(c, 0, 0); // 先記住角色的形狀
    const cx = L * k, cy = (T - 45) * k, R = 22 * k, a = Math.min(1, GRADE.fire * fire.amt);
    const back = fire.near * 0.2; // 火就在身上時，背光的那一側也照得到一點
    const gr = o.createLinearGradient(cx - fire.dx * R, cy - fire.dy * R, cx + fire.dx * R, cy + fire.dy * R);
    gr.addColorStop(0, 'rgba(150,95,55,' + a * back + ')');
    gr.addColorStop(0.5, 'rgba(150,95,55,' + a * (0.15 + back) + ')');
    gr.addColorStop(1, 'rgba(170,110,60,' + a * 0.85 + ')');
    // 「加亮顏色」：原本亮的地方亮更多、暗的地方還是暗，衣服的皺褶和明暗都留著，像真的被火照到
    o.globalCompositeOperation = 'color-dodge'; o.globalAlpha = 1; o.fillStyle = gr; o.fillRect(0, 0, cw, ch);
    o.globalCompositeOperation = 'destination-in'; o.drawImage(m, 0, 0);
  }
  o.globalCompositeOperation = 'source-over'; o.globalAlpha = 1;
  g.drawImage(c, 0, 0, cw, ch, x - L, y - T, cw / k, ch / k);
}

// 腳底的接觸陰影：腳踩著的地方被身體擋住光，比較暗。有這一團，人才像真的站在地上、有重量
// 走路時腳張開，陰影跟著往前後拉長，兩隻腳底下再暗一點
const CONTACT = {
  size: 11,     // 陰影多大（世界單位，半徑）
  alpha: 0.75,  // 多暗（0 = 沒有，1 = 最暗）
  stride: 0.55, // 腳張開時，往前後拉長多少
  feet: 0.5,    // 兩隻腳底下再多暗多少
};
let contactSprite = null;
function drawContactShadow(g, x, y) {
  if (!contactSprite) contactSprite = makeGlowSprite([[0, 'rgba(0,0,0,1)'], [0.4, 'rgba(0,0,0,0.65)'], [1, 'rgba(0,0,0,0)']]);
  const s = toScreen(x, y), f = player.frame ?? MAGE.walkFrames;
  const open = f < MAGE.walkFrames ? Math.abs(Math.sin((f - 1) / 8 * Math.PI)) : 0; // 0 = 兩腳併攏，1 = 跨最大步
  const R = CONTACT.size, L = R * (1 + open * CONTACT.stride);
  g.save();
  g.globalAlpha = CONTACT.alpha;
  g.transform(1, 0.5, -1, 0.5, s.sx, s.sy); // 從這裡開始用地面的座標畫（圓形會變成斜斜的橢圓）
  g.rotate((1 - (player.dir || 0)) * Math.PI / 4); // 順著面向
  g.drawImage(contactSprite, -L, -R * 0.8, L * 2, R * 1.6);
  if (CONTACT.feet) {
    g.globalAlpha = CONTACT.alpha * CONTACT.feet;
    const d = R * 0.6 * open, r = R * 0.5;
    for (const k of [-1, 1]) g.drawImage(contactSprite, k * d - r, k * R * 0.18 - r * 0.8, r * 2, r * 1.6);
  }
  g.restore();
}
// 腳踩下去揚起一點點灰塵：貼著地面往四周擴散的一小片土，一開始很快、馬上慢下來，邊擴散邊稍微浮起、慢慢淡掉
// 不是圓圓的一團光：每一小片都是不規則的薄土，壓扁貼在地上，顏色跟泥土一樣
const STEP_DUST = {
  n: 4,        // 每一步幾小片
  size: 9,     // 擴散到最後多大
  alpha: 0.5,  // 多明顯
  ahead: 0.24, // 在身體前面多遠（乘上一輪走路的距離，前腳踩下去的地方）
  life: 1.1,   // 多久淡掉（秒）
  chance: 0.35, // 每一步有多少機會揚塵（不是每步都有，才不會很規律）
};
let stepDustArt = null;
function makeStepDustArt() {
  // 三種不規則的薄土：幾團淡淡的小雲疊在一起，外圍慢慢淡掉
  const out = [];
  for (let v = 0; v < 3; v++) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * 14, r = 9 + Math.random() * 12;
      const x = 32 + Math.cos(a) * d, y = 32 + Math.sin(a) * d;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(196,182,160,0.4)'); gr.addColorStop(1, 'rgba(196,182,160,0)'); // 揚起的灰比地面淡、偏灰白
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    }
    g.globalCompositeOperation = 'destination-in'; // 外圍一定淡到看不見，不會有方形的邊
    const m = g.createRadialGradient(32, 32, 10, 32, 32, 32);
    m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = m; g.fillRect(0, 0, 64, 64);
    out.push(c);
  }
  return out;
}
// 腳剛踩下去時，前腳的位置：在身體前面大約半步，左右各偏一點（which = 第幾隻腳）
function footPos(which) {
  const a = (1 - (player.dir || 0)) * Math.PI / 4, side = which % 2 ? 4 : -4, ahead = MAGE.stride * STEP_DUST.ahead;
  return { x: player.x + Math.cos(a) * ahead - Math.sin(a) * side, y: player.y + Math.sin(a) * ahead + Math.cos(a) * side, a };
}
// 一步踩下去：踩到水窪就濺水（water.js），不然偶爾揚一點灰塵
function footStep(which) {
  const f = footPos(which);
  // 踩在水裡：不揚灰塵；踩水的聲音跟著 WADE.on（關掉時就是一般腳步聲）
  if (typeof wadeAt === 'function' && wadeAt(f.x, f.y, f.a)) { if (WADE.on) playSound('wade', player.x, player.y, SOUND.wade); else playSound('step', player.x, player.y, SOUND.step); return; }
  playSound('step', player.x, player.y, SOUND.step);
  stepDust(f);
}
function stepDust(f) {
  if (!STEP_DUST.n || typeof addParticle !== 'function' || Math.random() > STEP_DUST.chance) return;
  const big = rand(0.5, 1.2); // 每次踩起來的量都不一樣：有時只一點點，有時多一些
  const { x, y, a } = f;
  const n = Math.max(1, Math.round(STEP_DUST.n * big * rand(0.6, 1.2)));
  for (let i = 0; i < n; i++) {
    const before = particles.length, d = rand(0, Math.PI * 2), sp = rand(14, 30) * big;
    addParticle('stepdust', x + rand(-2, 2), y + rand(-2, 2), 0, {
      vx: Math.cos(d) * sp + Math.cos(a) * 6, vy: Math.sin(d) * sp + Math.sin(a) * 6, // 往四周擴散，稍微順著走的方向
      vz: rand(2, 5), size: STEP_DUST.size * big * rand(0.7, 1.15), life: STEP_DUST.life * rand(0.8, 1.2), drag: 0.86,
    });
    if (particles.length > before) Object.assign(particles[particles.length - 1], { rot: rand(0, Math.PI * 2), art: Math.floor(rand(0, 3)), spin: rand(-0.6, 0.6) });
  }
}
// 畫一小片腳步灰塵（game.js 畫粒子時呼叫）
function drawStepDust(p) {
  if (!stepDustArt) stepDustArt = makeStepDustArt();
  const f = 1 - p.life / p.maxLife;                         // 0 → 1
  const grow = 0.35 + 0.65 * (1 - Math.pow(1 - f, 3));       // 一開始很快變大，後來慢慢擴散
  const fade = Math.min(1, f / 0.08) * Math.pow(1 - f, 1.6); // 一下子出現，慢慢淡掉
  const s = toScreen(p.x, p.y), r = p.size * grow;
  ctx.save();
  ctx.globalAlpha = Math.min(1, STEP_DUST.alpha * fade);
  ctx.translate(s.sx, s.sy - p.z);
  ctx.scale(1, 0.5 + 0.25 * f); // 剛揚起時貼著地面很扁，浮起來後稍微變圓
  ctx.rotate(p.rot + p.spin * f);
  ctx.drawImage(stepDustArt[p.art], -r, -r, r * 2, r * 2);
  ctx.restore();
}

// 畫法師某一格的影子（x, y = 腳底）
function drawMageShadow(g, dir, frame, x, y) {
  const cf = castCell();
  if (cf != null) return drawSheetCell(g, castArt.shadow[dir], MAGE_ART.magecastShadow[dir], 1, cf, x, y);
  if (running()) return drawSheetCell(g, runArt.shadow[dir], MAGE_ART.magerunShadow[dir], 1, frame, x, y);
  const p = wornPose();
  if (p) return drawSheetCell(g, p.art.poseShadow[dir], MAGE_ART[p.name + 'Shadow'][dir], 1, frame, x, y);
  const [w, h, ax, ay] = MAGE_ART.shadowBox[dir], cols = MAGE_ART.cols;
  g.drawImage(mageArt.shadow[dir], (frame % cols) * w, Math.floor(frame / cols) * h, w, h, x - ax, y - ay, w, h);
}
// 以下由算圖程式產生，不要手動改（D:/Work/UE5/AbyssMage_temp/scripts/hero.py pack）
const MAGE_ART = {
  scale: 3, cols: 6,
  box: [[34,88,18,76],[49,86,22,76],[57,83,26,76],[47,86,21,77],[34,88,16,77],[49,87,27,78],[57,84,31,78],[47,86,26,77]],
  wand: [[10,16,16,37],[29,17,14,37],[38,23,8,45],[27,32,-2,57],[11,36,-7,64],[29,30,15,63],[25,24,30,55],[23,19,29,45]],
  wandShadow: [[246,106,16,80],[249,108,19,80],[253,102,23,80],[250,99,20,80],[243,94,13,80],[251,92,21,80],[257,89,27,80],[252,99,22,80]],
  magewand: [[34,88,18,76],[48,86,22,76],[57,83,26,76],[46,86,21,77],[34,88,16,77],[48,87,26,78],[57,84,31,78],[47,86,26,77]], // 拿魔杖時的身體：整個照空手走路（左手手指放鬆），右手握杖（grip_walk.json），手往後擺時右手往外張開一點，杖才不會插進腿
  magewandShadow: [[246,109,16,80],[249,109,19,80],[253,109,23,80],[251,109,21,80],[243,108,13,80],[252,108,22,80],[259,108,29,80],[253,109,23,80]],
  magecast: [[60,79,31,76],[69,82,36,76],[71,84,28,77],[68,83,29,78],[60,86,29,82],[69,90,33,85],[71,88,43,82],[68,85,39,79]], // 施法：24 格
  wandcast: [[52,55,39,77],[79,52,37,70],[73,57,24,74],[45,71,3,89],[52,66,13,94],[79,59,42,98],[73,55,49,91],[36,57,42,85]],
  magecastShadow: [[246,122,16,80],[241,121,11,80],[240,117,10,80],[242,117,12,80],[244,112,14,80],[245,111,15,80],[240,112,10,80],[245,117,15,80]],
  wandcastShadow: [[245,108,15,80],[241,105,11,80],[240,105,10,80],[241,101,11,80],[244,102,14,80],[244,93,14,80],[241,93,11,80],[245,102,15,80]],
  magerun: [[34,85,18,73],[52,82,27,74],[63,80,32,76],[48,87,24,78],[34,91,16,80],[52,86,25,78],[63,79,31,76],[48,83,24,74]], // 慢跑：16 格（MCO Jog，握杖照 grip_user.json）
  wandrun: [[20,20,12,47],[31,26,8,52],[27,33,0,61],[16,36,-7,68],[21,33,8,70],[31,21,23,64],[18,17,27,55],[13,17,23,48]],
  magerunShadow: [[241,112,11,80],[248,111,18,80],[253,109,23,80],[248,108,18,80],[241,105,11,80],[252,106,22,80],[256,109,26,80],[250,111,20,80]],
  wandrunShadow: [[240,106,10,80],[247,104,17,80],[249,101,19,80],[246,97,16,80],[238,92,8,80],[251,90,21,80],[255,95,25,80],[249,104,19,80]],
  shadowBox: [[246,109,16,80],[249,109,19,80],[253,109,23,80],[251,109,21,80],[243,108,13,80],[252,108,22,80],[259,108,29,80],[253,109,23,80]], // 影子：1 倍
};
