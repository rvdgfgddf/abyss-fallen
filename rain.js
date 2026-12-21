// =====================================================
//  墜淵者 — 下雨：偶爾下一陣，慢慢變大再慢慢停；雨大的時候偶爾有閃電
//  只是氣氛，不影響玩法；沒下雨、或切到背景時不花力氣
// =====================================================

const RAIN = {
  first: [60, 180],     // 打開遊戲後，多久下第一場（秒，最短～最長）
  every: [300, 600],    // 兩場雨隔多久
  last: [60, 120],      // 一場下多久
  fade: 12,             // 變大、變小各要幾秒
  drops: 420,           // 雨絲最多幾條
  splashes: 260,        // 地面每秒幾個水花
  wind: 0.16,           // 雨絲歪斜的程度
  bolt: [20, 40],       // 下大雨時，兩道閃電隔多久
  showBolt: false,      // 要不要畫那一條電光（和電光打到的地面亮起來）；關掉時天空還是會閃白，也有雷聲
  boltSeen: 0.4,        // 每道閃電有多少機率打在看得到的地方（看得到那一條電光，其他只是雲裡亮一下）
  boltNear: [120, 380], // 看得到的閃電打在離法師多遠的地上（地圖單位；不會打在法師身上，而且要在畫面裡）
  thunderNear: [0.35, 1.4], // 看得到的閃電：亮了之後幾秒聽到雷（近的先聽到「霹」再轟隆）
  thunderFar: [2.5, 8],     // 雲裡的閃電：遠，要等比較久，只有低沉的轟隆
};

const rain = {
  on: false, left: between(RAIN.first), // left：離下一次開始或停止還有幾秒
  amount: 0,      // 雨勢 0～1
  wet: 0,         // 地面有多濕 0～1（雨停了還會濕一陣子）
  clock: 0,       // 雨絲動畫的時間
  frame: 1 / 60,  // 最近平均一張畫面要幾秒
  quality: 1,     // 手機跑不順時自動變小，雨絲就變少
  splashes: [], owed: 0,
  boltIn: between(RAIN.bolt), // 離下一道閃電還有幾秒
  boltAge: 99,    // 這道閃電打了幾秒
  boltPower: 1,   // 這道有多亮（有遠有近）
  flash: 0,       // 現在多亮 0～1
  bolt: null,     // 看得到的那一條電光：{ x, y 打到地上的位置, main 主幹, arms 分枝 }
};

function between(r) { return r[0] + Math.random() * (r[1] - r[0]); }

// 系統設定「減少動態效果」的人，閃光會弱很多
const CALM = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function strike(power, seen) {
  rain.boltAge = 0;
  rain.boltPower = power * (CALM ? 0.3 : 1);
  rain.boltIn = between(RAIN.bolt);
  if (seen == null) seen = Math.random() < RAIN.boltSeen;
  rain.bolt = null;
  let near = seen; // 近雷（先霹啪再轟隆）還是遠雷
  if (seen && RAIN.showBolt && typeof player !== 'undefined') {
    // 打在法師四周某個地方，往畫面上方（天空）長上去
    // 挑一個畫面裡看得到的地方（太靠邊、太靠上的不要），試幾次找不到就當成雲裡閃
    let at = null;
    for (let i = 0; i < 30 && !at; i++) {
      const a = Math.random() * Math.PI * 2, d = between(RAIN.boltNear), x = player.x + Math.cos(a) * d, y = player.y + Math.sin(a) * d;
      const g = toScreen(x, y), sx = g.sx * camT.s + camT.ox, sy = g.sy * camT.s + camT.oy;
      if (sx > W * 0.08 && sx < W * 0.92 && sy > H * 0.3 && sy < H * 0.9) at = { x, y };
    }
    if (at) rain.bolt = makeBolt(at.x, at.y);
    rain.boltPower = Math.max(rain.boltPower, 0.8) * (CALM ? 0.3 : 1);
  }
  // 雷聲：光走得比聲音快，所以先看到再聽到；近的有「霹啪」，遠的只剩低沉滾動
  if (typeof playThunder === 'function') {
    if (RAIN.showBolt) near = !!rain.bolt;
    let pan = near ? (Math.random() * 2 - 1) * 0.5 : 0; // 不畫閃電時，近雷隨便從左邊或右邊來
    if (rain.bolt) { const dx = rain.bolt.x - player.x, dy = rain.bolt.y - player.y; pan = Math.max(-0.7, Math.min(0.7, (dx - dy) / 600)); }
    playThunder(near, between(near ? RAIN.thunderNear : RAIN.thunderFar), near ? 1 : 0.45 + 0.4 * power, pan);
  }
}

// 一條閃電的形狀：主幹從天上歪歪扭扭往下到地面，中途分出幾條越來越細、沒打到地上的分枝
// 形狀用「往下的距離 0～1」和「左右偏多少（畫面像素）」記，畫的時候再換算到畫面上（鏡頭動了也跟著地面走）
function makeBolt(x, y) {
  // 一段電光路線：頭尾先定好，中間一直對半切、往旁邊隨機推（大彎裡面有小折，像真的閃電一樣有層次）
  // t = 往下的距離（0 天上 ～ 1 地面），o = 左右偏多少（以 500 為整條的高度）
  const path = (a, b, depth, rough) => {
    if (depth === 0) return [a];
    const len = Math.hypot((b.t - a.t) * 500, b.o - a.o);
    const m = { t: (a.t + b.t) / 2, o: (a.o + b.o) / 2 + (Math.random() * 2 - 1) * len * rough };
    return [...path(a, m, depth - 1, rough), ...path(m, b, depth - 1, rough)];
  };
  const start = { t: 0, o: (Math.random() * 2 - 1) * 120 }, end = { t: 1, o: 0 }; // 主幹最後剛好打在 (x, y)
  const main = [...path(start, end, 7, 0.32), end];
  const arms = [];
  const nArms = 3 + Math.floor(Math.random() * 4);
  for (let k = 0; k < nArms; k++) {
    // 分枝從主幹上半段長出來，斜斜往下，沒打到地面就散掉
    const from = main[4 + Math.floor(Math.random() * main.length * 0.55)];
    const len = 0.1 + Math.random() * 0.22, dir = Math.random() < 0.5 ? -1 : 1;
    const to = { t: Math.min(0.95, from.t + len), o: from.o + dir * len * 500 * (0.25 + Math.random() * 0.45) };
    const pts = [...path(from, to, 5, 0.3), to];
    arms.push({ pts, w: 0.4 + Math.random() * 0.25 });
    if (Math.random() < 0.6) { // 分枝上再分一小枝
      const f2 = pts[6 + Math.floor(Math.random() * 16)], l2 = len * 0.45;
      const t2 = { t: Math.min(0.97, f2.t + l2), o: f2.o + dir * l2 * 500 * (0.2 + Math.random() * 0.5) * (Math.random() < 0.3 ? -1 : 1) };
      arms.push({ pts: [...path(f2, t2, 4, 0.3), t2], w: 0.22 });
    }
  }
  return { x, y, main, arms };
}

// 看得到的電光多亮：一道閃電其實是同一條路連打好幾下（回擊），每下都很短，中間幾乎暗掉
const BOLT_STROKES = [[0, 1], [0.06, 0.75], [0.15, 0.9], [0.42, 0.65]]; // [第幾秒, 多亮]
function boltGlow(t) {
  let v = 0;
  for (const [at, k] of BOLT_STROKES) if (t >= at) v = Math.max(v, k * Math.exp(-(t - at) / 0.035));
  return t > 0.8 ? 0 : v;
}

// 電光打到的地方，地面被照得很亮（game.js 的光照圖用）
function boltLight() {
  const b = rain.bolt;
  if (!b) return null;
  const v = boltGlow(rain.boltAge) * rain.boltPower;
  return v > 0.02 ? { x: b.x, y: b.y, r: 340, a: 2.2 * v } : null;
}

// 畫那一條電光：外面一層冷紫色的光暈，裡面白色的芯；分枝細、暗，只在第一下最亮
function drawBolt() {
  const b = rain.bolt;
  if (!b) return;
  const t = rain.boltAge, v = boltGlow(t) * rain.boltPower;
  if (v < 0.02) { if (t > 0.8) rain.bolt = null; return; }
  const g = toScreen(b.x, b.y), gx = g.sx * camT.s + camT.ox, gy = g.sy * camT.s + camT.oy;
  const top = -60, h = gy - top, first = t < 0.12;
  const line = (pts, w) => { ctx.beginPath(); pts.forEach((p, i) => { const x = gx + p.o * h / 500, y = top + p.t * h; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.lineWidth = w; ctx.stroke(); };
  ctx.save();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // 打到地上那一點：一團亮光
  const sp = ctx.createRadialGradient(gx, gy, 0, gx, gy, 70);
  sp.addColorStop(0, `rgba(220,230,255,${0.55 * v})`); sp.addColorStop(1, 'rgba(120,140,255,0)');
  ctx.fillStyle = sp; ctx.fillRect(gx - 70, gy - 70, 140, 140);
  for (const [w, col, a, blur] of [[22, '110,120,255', 0.05, 0], [9, '150,165,255', 0.16, 30], [3.2, '225,232,255', 0.85, 12], [1.4, '255,255,255', 1, 0]]) {
    ctx.shadowBlur = blur; ctx.shadowColor = `rgba(150,170,255,${0.9 * v})`;
    ctx.strokeStyle = `rgba(${col},${Math.min(1, a * v)})`;
    line(b.main, w);
    if (first || w < 3) for (const arm of b.arms) { ctx.strokeStyle = `rgba(${col},${Math.min(1, a * v * arm.w * (first ? 1 : 0.4))})`; line(arm.pts, w * arm.w); }
  }
  ctx.restore();
}

// 閃電的亮度：亮一下、暗下來，再弱弱地亮一下，然後慢慢退掉（最多兩下，不會連續快閃）
function flashAt(t) {
  const pulse = (at, rise, fall) => t < at ? 0 : t < at + rise ? (t - at) / rise : Math.exp(-(t - at - rise) / fall);
  return t > 2.5 ? 0 : Math.max(pulse(0, 0.05, 0.16), 0.6 * pulse(0.42, 0.08, 0.38));
}

// 閃電時，環境光從夜色變成冷白色（game.js 的光照圖用）
function ambientNow(night) { // night 的格式：rgb(紅,綠,藍)
  if (rain.flash < 0.01) return night;
  const [r, g, b] = night.match(/\d+/g).map(Number), k = rain.flash * 0.8;
  const mix = (v, to) => Math.round(v + (to - v) * k);
  return `rgb(${mix(r, 215)},${mix(g, 230)},${mix(b, 255)})`;
}

// 空氣中的雨霧也會被照亮，所以整個畫面蓋上淡淡一層冷光（在迷霧之後畫）
function drawFlash() {
  drawBolt();
  if (rain.flash < 0.01) return;
  ctx.save();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = rain.flash * 0.1;
  ctx.fillStyle = '#9db4dc';
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

function setRain(on) {
  rain.on = on;
  rain.left = between(on ? RAIN.last : RAIN.every);
}

// 每畫一次更新一次（dt：這一張畫面經過幾秒）
function updateRain(dt) {
  rain.left -= dt;
  if (rain.left <= 0) setRain(!rain.on);
  rain.amount = clamp(rain.amount + (rain.on ? dt : -dt) / RAIN.fade, 0, 1);
  updateRainSound(rain.amount);
  rain.wet = clamp(rain.wet + (rain.amount > 0.2 ? dt / 20 : -dt / 60), 0, 1);
  if (rain.amount > 0.6) {
    rain.boltIn -= dt;
    if (rain.boltIn <= 0) strike(0.45 + 0.55 * Math.random());
  }
  rain.boltAge += dt;
  rain.flash = flashAt(rain.boltAge) * rain.boltPower;
  if (rain.amount === 0) { rain.splashes.length = 0; return; }

  rain.clock += dt;
  // 平均每秒不到 45 張就減少雨絲，順了再慢慢加回來
  rain.frame += (dt - rain.frame) * 0.03;
  rain.quality = clamp(rain.quality + (rain.frame > 1 / 45 ? -dt * 0.4 : dt * 0.05), 0.35, 1);

  // 地面的水花：落在畫面裡隨機的位置，之後就固定在地上
  for (const s of rain.splashes) s.t += dt;
  rain.splashes = rain.splashes.filter(s => s.t < s.life);
  rain.owed += RAIN.splashes * rain.amount * rain.quality * dt;
  const c = toScreen(player.x, player.y), z = viewZoom();
  const rw = Math.min(W / 2 / z, 420), rh = Math.min(H / 2 / z, 300);
  for (; rain.owed >= 1; rain.owed--) {
    rain.splashes.push({ x: c.sx + rand(-rw, rw), y: c.sy + rand(-rh, rh), t: 0, life: rand(0.12, 0.2), size: rand(2, 3.4) });
  }
}

// 地面淋濕變暗、偏冷（在地面之後、角色之前畫）
function drawWetGround() {
  if (rain.wet <= 0) return;
  ctx.save();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.globalAlpha = rain.wet * 0.3;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

// 先畫好水波，之後直接貼上去，比每次重新描線省力很多
// 每一滴只有一圈：稍微不圓，有的地方亮、有的地方淡到斷開。多準備幾種，才不會看起來重複
function ringSprite(width, seed) {
  const c = document.createElement('canvas'), N = 120;
  c.width = 128; c.height = 64;
  const g = c.getContext('2d');
  const a1 = seed * 2.4, a2 = seed * 5.1, a3 = seed * 3.3;
  const at = t => {
    const r = 54 * (1 + 0.025 * Math.sin(t * 2 + a2) + 0.015 * Math.sin(t * 5 + a3));
    return [64 + Math.cos(t) * r, 32 + Math.sin(t) * r * 0.5];
  };
  g.strokeStyle = '#e4ecf6';
  for (const [w, a] of [[width * 2.2, 0.3], [width, 0.7]]) { // 外面一層柔邊，中間細細一條
    g.lineWidth = w;
    for (let i = 0; i < N; i++) {
      const t = i / N * Math.PI * 2;
      const k = 0.5 + 0.28 * Math.sin(t + a1) + 0.22 * Math.sin(t * 2 + a2) + 0.16 * Math.sin(t * 3 + a3);
      g.globalAlpha = a * Math.min(1, Math.max(0.04, k));
      g.beginPath();
      g.moveTo(...at(t)); g.lineTo(...at(t + Math.PI * 2 / N));
      g.stroke();
    }
  }
  return c;
}
const RING_KINDS = 6;
const RINGS_SMALL = Array.from({ length: RING_KINDS }, (_, i) => ringSprite(9, i + 1));
const RINGS_BIG = Array.from({ length: RING_KINDS }, (_, i) => ringSprite(3.5, i + 11));

// 打在泥土上的動畫：泥土會吸水，所以沒有圓圈，只有一小點濕痕和兩三粒彈起的細水珠
// 6 格排成一列，每格 48×48，落點在 (24, 36)
const SPLASH_FRAMES = 6;
const SPLASH = (() => {
  const c = document.createElement('canvas');
  c.width = 48 * SPLASH_FRAMES; c.height = 48;
  const g = c.getContext('2d');
  g.fillStyle = '#a9afb8';
  const dot = (x, y, rx, ry, a) => {
    g.globalAlpha = a;
    g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill();
  };
  for (let i = 0; i < SPLASH_FRAMES; i++) {
    const f = (i + 0.5) / SPLASH_FRAMES, x = 24 + 48 * i, up = Math.sin(f * Math.PI) * 15;
    dot(x, 36, 8, 4, 0.7 * (1 - f));
    for (const [dx, h] of [[-11, 0.8], [9, 0.6], [2, 1.2]]) dot(x + dx * f, 35 - up * h, 4, 4, 1 - f * f);
  }
  return c;
})();

// 一條雨絲：從右上斜到左下，上面淡、下面亮
const DROP = (() => {
  const c = document.createElement('canvas');
  c.width = 16; c.height = 64;
  const g = c.getContext('2d'), grad = g.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, 'rgba(219,230,245,0.25)');
  grad.addColorStop(1, 'rgba(219,230,245,1)');
  g.strokeStyle = grad;
  g.lineWidth = 2.6;
  g.beginPath(); g.moveTo(13, 1); g.lineTo(3, 63); g.stroke();
  return c;
})();

// 雨滴打在泥土上：很小，一閃就沒了（積水上的漣漪在 drawRipples）
function drawSplashes() {
  if (!rain.splashes.length) return;
  ctx.globalAlpha = 1;
  for (const s of rain.splashes) {
    const i = Math.min(SPLASH_FRAMES - 1, Math.floor(s.t / s.life * SPLASH_FRAMES)), k = s.size * 2.4;
    ctx.drawImage(SPLASH, i * 48, 0, 48, 48, s.x - k / 2, s.y - k * 0.75, k, k);
  }
}

// 固定的亂數（同樣的輸入永遠得到同樣的 0～1）
function rainHash(n) { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); }

// 雨絲。near = false：中景，會被火光照亮（在蓋上光照之前畫）
//        near = true ：最靠近鏡頭的幾條，淡淡的（在迷霧之後畫）
function drawRain(cam, zoom, near) {
  if (rain.amount <= 0) return;
  const size = clamp(W * H / 400000, 0.6, 1.3); // 畫面小就少畫一點
  const n = Math.round(RAIN.drops * size * rain.amount * rain.quality * (near ? 0.12 : 0.88));
  const m = 60, bw = W + m * 2, bh = H + m * 2;
  ctx.save();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = near ? 0.13 : 0.55;
  for (let i = 0; i < n; i++) {
    const id = i + (near ? 1000 : 0), far = near ? 0 : i % 2;  // 一半遠一點：細、短、慢
    const sp = (near ? 1500 : far ? 900 : 1160) * (0.85 + 0.3 * rainHash(id + 0.5));
    const l = (near ? 46 : far ? 15 : 24) * (0.7 + 0.6 * rainHash(id + 0.25));
    const fall = rainHash(id) * bh + rain.clock * sp - cam.sy * zoom;
    const lap = Math.floor(fall / bh), y = fall - lap * bh; // 掉到底就換個位置，從上面再來
    let x = (rainHash(id + lap * 7.31) * bw - cam.sx * zoom - y * RAIN.wind) % bw;
    if (x < 0) x += bw;
    ctx.drawImage(DROP, x - m, y - m - l, l * RAIN.wind * 1.6, l);
  }
  ctx.restore();
}

// 積水上的漣漪（water.js 呼叫；g 已經換算成以水窪左上角為原點，1 = 地圖上的 1 單位）
function drawRipples(g, p, hw, hh) {
  if (rain.amount <= 0) return;
  const spots = waterArea(p.spr).spots; // 只打在有水的地方
  const n = Math.round(p.r * 0.28 * rain.amount * rain.quality);
  for (let i = 0; i < n; i++) {
    const period = 0.7 + 0.9 * rainHash(i * 1.31 + p.x);
    const q = rain.clock / period + rainHash(i * 3.7 + p.y), lap = Math.floor(q), id = i * 17.3 + lap * 5.9 + p.x;
    // 每一滴都不一樣大：大多很小，偶爾才有一圈大的；越大的留得越久
    const big = Math.pow(rainHash(id), 3), R = 2 + 3 * rainHash(id + 0.7) + 8 * big;
    const f = (q - lap) * period / Math.min(period, 0.22 + R * 0.065);
    if (f >= 1) continue; // 這一滴已經散了，等下一滴
    const [u, v] = spots[Math.floor(rainHash(id + 1.9) * spots.length)];
    const x = hw * 2 * (p.flip < 0 ? 1 - u : u), y = hh * 2 * v;
    const r = R * (0.15 + 0.85 * (1 - Math.pow(1 - f, 1.7)));
    g.globalAlpha = (0.6 + 0.4 * rainHash(id + 4.1)) * Math.pow(1 - f, 1.1);
    const kinds = R > 5 ? RINGS_BIG : RINGS_SMALL;
    g.drawImage(kinds[Math.floor(rainHash(id + 5.3) * RING_KINDS)], x - r * 1.18, y - r * 0.59, r * 2.36, r * 1.18);
  }
  g.globalAlpha = 1;
}
