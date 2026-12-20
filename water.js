// =====================================================
//  墜淵者 — 積水：泥土低處薄薄的積水，會映出火球、火光、法師、怪物和旁邊的墓碑
//  水窪的位置在 world.js 決定；這裡只負責畫，不影響玩法
// =====================================================

const WATER = {
  detail: 0.5,     // 倒影的解析度（越小越省效能，也越柔和）
  strength: 0.9,   // 倒影的清楚程度
  ripple: 1.2,     // 水波晃動的幅度
  perFrame: matchMedia('(pointer: coarse)').matches ? 2 : 99, // 每格畫面重算幾個水窪；手機輪流算，其他沿用剛才的圖
};

const mirrorCanvas = document.createElement('canvas'), mirrorCtx = mirrorCanvas.getContext('2d');
// 每個看得到的水窪各有兩張圖：wave = 倒影，glint = 水邊的反光
const waterViews = { live: [], pool: [] };
function takeView(p) {
  const v = waterViews.pool.pop() || { wave: document.createElement('canvas'), glint: document.createElement('canvas') };
  v.p = p; v.at = -1; v.lit = false;
  waterViews.live.push(v);
  return v;
}
function dropView(v) {
  v.p = null;
  if (waterViews.pool.length < 4) waterViews.pool.push(v);             // 留幾組重複使用
  else v.wave.width = v.wave.height = v.glint.width = v.glint.height = 0; // 其餘馬上還給記憶體
}

// 圖片裡哪些地方真的有水（其餘是泥土，不用浪費力氣畫）。每張圖只算一次
// spots：有水的位置，top / bottom：最上面和最下面的水，都是 0～1
function waterArea(spr) {
  if (spr.area) return spr.area;
  const w = 120, h = 60, c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d'), spots = [], mask = new Uint8Array(w * h);
  g.drawImage(spr.water, 0, 0, w, h);
  let top = 1, bottom = 0;
  try {
    const d = g.getImageData(0, 0, w, h).data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] < 110) continue;
      mask[y * w + x] = 1;
      spots.push([(x + 0.5) / w, (y + 0.5) / h]);
      top = Math.min(top, (y - 1) / h); bottom = Math.max(bottom, (y + 2) / h);
    }
  } catch (e) { /* 直接點開檔案玩時，瀏覽器不准讀圖片 */ }
  if (!spots.length) { spots.push([0.5, 0.5]); top = 0; bottom = 1; mask.fill(1); }
  return (spr.area = { spots, mask, w, h, top: Math.max(0, top), bottom: Math.min(1, bottom) });
}

// ---------- 踩水：腳踩到水窪時，水面一圈圈漣漪往外擴散，濺起的小水滴落回水面也有小漣漪 ----------
// 漣漪不是一條線：外圈是反光的亮波峰、裡面跟著暗的波谷，邊緣是軟的，形狀有一點點不規則，
// 而且只出現在水面上（超出水窪的部分剪掉），不會畫到旁邊的泥土
const WADE = {
  on: false,    // 踩水時要不要濺水花、推出水波、發出踩水聲（關掉時是一般腳步聲，但不會揚灰塵）
  rings: 2,     // 一次踩水推出幾道波
  ringSize: 11, // 漣漪擴散到多大
  life: 0.8,    // 多久淡掉（秒）
  drops: 7,     // 濺起幾顆水滴
  alpha: 0.3,   // 多明顯（淡淡的就好，太明顯反而假）
};
const wadeRings = [];
// (x, y) 在哪個水窪的水裡：看水窪圖片那個位置是不是水（不是旁邊的泥土）。不在水裡回傳 null
function inWater(x, y) {
  const q = toScreen(x, y);
  for (const p of world.puddles) {
    if (Math.abs(p.x - x) > p.r * 2 || Math.abs(p.y - y) > p.r * 2 || !p.spr.water) continue;
    const c = toScreen(p.x, p.y), hw = p.r * 1.5, hh = p.r * 0.75;
    const u = ((q.sx - c.sx) * p.flip + hw) / (hw * 2), v = (q.sy - c.sy + hh) / (hh * 2);
    if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
    const m = waterArea(p.spr);
    if (m.mask[Math.floor(v * m.h) * m.w + Math.floor(u * m.w)]) return p;
  }
  return null;
}
// a = 往哪個方向推（世界角度；null = 四面八方一樣，像水滴落下）
function addRipple(p, x, y, size, life, rings, strength, a) {
  wadeRings.push({ p, x, y, t: 0, life, size, rings, strength, a,
    // 每道波都不規則：波的形狀用幾個隨機的起伏疊出來，還有幾段斷掉的地方
    shape: Array.from({ length: rings }, (_, k) => ({
      delay: k * rand(0.12, 0.2), push: rand(0.35, 0.6),
      bumps: [[rand(0, 6.3), rand(0.05, 0.1), 2], [rand(0, 6.3), rand(0.04, 0.08), 3], [rand(0, 6.3), rand(0.02, 0.05), 5]],
      gaps: [[rand(0, 6.3), rand(0.2, 0.5)], [rand(0, 6.3), rand(0.15, 0.4)]],
    })) });
}
// 腳踩在 (x, y)：有水就濺水，回傳 true（就不揚灰塵）
function wadeAt(x, y, a) {
  const p = world.puddles && inWater(x, y);
  if (!p) return false;
  if (!WADE.on) return true;
  // 每一步踩水的力道都不一樣：輕輕踩幾乎不濺，踩重一點才濺起一小片；濺的方向也每次偏一點
  const hard = Math.pow(Math.random(), 1.4) * 1.3;              // 0 ～ 1.3，大部分是輕的
  addRipple(p, x, y, WADE.ringSize * rand(0.75, 1.1) * (0.8 + hard * 0.3), WADE.life * rand(0.85, 1.15), WADE.rings, 0.7 + hard * 0.4, a);
  const n = Math.round(WADE.drops * hard * rand(0.5, 1.2));     // 輕踩時 0～2 顆，重踩時多一些
  const aim = a + rand(-0.7, 0.7), spread = rand(0.6, 1.6);     // 這一下主要往哪裡濺、散得多開
  for (let i = 0; i < n; i++) {
    const d = aim + rand(-spread, spread) * (Math.random() < 0.25 ? 2 : 1); // 少數往旁邊、後面飛
    const sp = rand(6, 26) * (0.6 + hard * 0.5), big = Math.random() < 0.15;  // 偶爾一顆大一點、飛得低
    addParticle('drop', x + rand(-3, 3), y + rand(-3, 3), rand(0.5, 2), {
      vx: Math.cos(d) * sp, vy: Math.sin(d) * sp,
      vz: big ? rand(25, 45) : rand(35, 85) * (0.6 + hard * 0.4),
      size: big ? rand(1.4, 2) : rand(0.7, 1.3), life: 1, drag: 0.97,
    });
  }
  return true;
}
// 小水滴落回水面：一圈很小的漣漪（落在泥土上就沒有）
function dropLands(x, y) {
  const p = inWater(x, y);
  if (p) addRipple(p, x, y, rand(2.5, 4), rand(0.4, 0.55), 1, 0.25, null);
}
function updateWade(dt) {
  for (const s of wadeRings) s.t += dt;
  for (let i = wadeRings.length - 1; i >= 0; i--) if (wadeRings[i].t >= wadeRings[i].life) wadeRings.splice(i, 1);
}
const wadeCanvas = document.createElement('canvas'), wadeCtx = wadeCanvas.getContext('2d');
// 水面上的漣漪（畫完水窪接著畫，在角色腳下）：每一組先畫在小畫布上，用水窪的形狀剪掉水外面的部分，再貼回去
function drawWade() {
  if (!wadeRings.length) return;
  const k = camT.s * DPR, o = wadeCtx;
  for (const s of wadeRings) {
    const c = toScreen(s.x, s.y), R = s.size * 2.6 + 4; // 往前推的波會跑比較遠，畫布要夠大
    const cw = Math.ceil(R * 2 * k), ch = Math.ceil(R * k * 1.2);
    if (wadeCanvas.width < cw || wadeCanvas.height < ch) { wadeCanvas.width = Math.max(wadeCanvas.width, cw); wadeCanvas.height = Math.max(wadeCanvas.height, ch); }
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.globalCompositeOperation = 'source-over'; o.globalAlpha = 1;
    o.clearRect(0, 0, cw, ch);
    o.setTransform(k, 0, 0, k, R * k, R * 0.6 * k); // 漣漪中心在小畫布中間，單位跟畫面一樣
    let any = false;
    for (let i = 0; i < s.rings; i++) {
      const sh = s.shape[i], f = (s.t / s.life - sh.delay) / (1 - sh.delay);
      if (f <= 0 || f >= 1) continue;
      any = true;
      const r = s.size * (0.15 + 0.85 * (1 - Math.pow(1 - f, 2.2))); // 一開始推得快，後來變慢
      const A = s.strength * WADE.alpha * Math.pow(1 - f, 1.6) * (1 - i * 0.3);
      // 沿著一圈取點：腳推的方向（前面）波比較遠、比較明顯，後面和兩側弱很多；形狀有起伏，有幾段斷掉
      const N = s.size > 8 ? 40 : 14, pts = []; // 小水滴的漣漪很小，少取幾個點就夠
      for (let n = 0; n <= N; n++) {
        const th = n / N * Math.PI * 2;
        const front = s.a === null ? 1 : Math.cos(th - s.a);              // 1 = 正前方，-1 = 正後方
        let rr = r * (1 + (s.a === null ? 0 : sh.push * front));         // 前面推得比較遠
        for (const [ph, amt, fr] of sh.bumps) rr += r * amt * Math.sin(th * fr + ph);
        let w = s.a === null ? 1 : Math.max(0.12, 0.25 + 0.75 * front);   // 前面亮、後面淡
        for (const [g0, gw] of sh.gaps) { const d = Math.abs(angleGap(th, g0)); if (d < gw) w *= d / gw; } // 斷掉的地方
        const q = toScreen(s.x + Math.cos(th) * rr, s.y + Math.sin(th) * rr);
        pts.push([q.sx - c.sx, q.sy - c.sy, w]);
      }
      // 一段一段畫：外面一圈亮的波峰，裡面一點點跟著暗的波谷，寬一點的淡線疊細一點的線，邊緣才是軟的
      o.lineCap = 'butt';
      const lw = 0.6 + r * 0.06;
      for (const [col, off, wid, mul] of [['8,10,14', -lw * 1.4, lw * 2.4, 0.3], ['206,216,226', 0, lw * 3, 0.18], ['214,222,230', 0, lw * 1.2, 0.3]]) {
        o.strokeStyle = 'rgb(' + col + ')';
        o.lineWidth = wid;
        for (let n = 0; n < N; n++) {
          const [x0, y0, w0] = pts[n], [x1, y1, w1] = pts[n + 1];
          const a = A * mul * (w0 + w1) / 2;
          if (a < 0.01) continue;
          const k0 = off ? 1 + off / Math.max(1, Math.hypot(x0, y0 * 2)) : 1, k1 = off ? 1 + off / Math.max(1, Math.hypot(x1, y1 * 2)) : 1;
          o.globalAlpha = Math.min(1, a);
          o.beginPath(); o.moveTo(x0 * k0, y0 * k0); o.lineTo(x1 * k1, y1 * k1); o.stroke();
        }
      }
      o.globalAlpha = 1;
    }
    // 剛踩下去的一瞬間，腳下的水被壓開：中心暗一下
    const hit = 1 - s.t / 0.18;
    if (hit > 0 && s.strength >= 1) {
      o.save(); o.scale(1, 0.5);
      const g = o.createRadialGradient(0, 0, 0, 0, 0, s.size * 0.35);
      g.addColorStop(0, 'rgba(5,6,8,' + 0.35 * hit + ')'); g.addColorStop(1, 'rgba(5,6,8,0)');
      o.fillStyle = g; o.beginPath(); o.arc(0, 0, s.size * 0.35, 0, Math.PI * 2); o.fill();
      o.restore(); any = true;
    }
    if (!any) continue;
    // 剪掉水窪外面的部分（用水窪自己的圖當形狀）
    const p = s.p, pc = toScreen(p.x, p.y), hw = p.r * 1.5, hh = p.r * 0.75;
    o.setTransform(k * p.flip, 0, 0, k, (pc.sx - c.sx + R) * k, (pc.sy - c.sy + R * 0.6) * k);
    o.globalCompositeOperation = 'destination-in';
    o.drawImage(p.spr.water, -hw, -hh, hw * 2, hh * 2);
    ctx.drawImage(wadeCanvas, 0, 0, cw, ch, c.sx - R, c.sy - R * 0.6, cw / k, ch / k);
  }
}

// 畫面上所有的水窪。在角色和草叢之前畫，所以站在水前面的東西會正常擋住水面
let waterTurn = 0;
function drawPuddles(cam, zoom, visible) {
  const shown = [];
  for (const p of world.puddles) {
    const c = toScreen(p.x, p.y), hw = p.r * 1.5, hh = p.r * 0.75;
    if (Math.abs(c.sx - cam.sx) > W / 2 / zoom + hw || Math.abs(c.sy - cam.sy) > H / 2 / zoom + hh) continue;
    if (!p.spr.water) continue; // 圖片還沒載好
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.translate(c.sx, c.sy);
    ctx.scale(p.flip, 1);
    ctx.drawImage(p.spr.water, -hw, -hh, hw * 2, hh * 2);
    ctx.restore();
    // 視野外是霧，看不到倒影，不用算
    const near = clamp((CONFIG.sightRange + 40 - dist(p, player)) / 80, 0, 1);
    if (near > 0) shown.push({ p, c, hw, hh, near });
  }
  waterViews.live = waterViews.live.filter(v => shown.some(s => s.p === v.p) || dropView(v));
  for (const s of shown) s.view = waterViews.live.find(v => v.p === s.p) || takeView(s.p);
  // 最久沒算的先算
  for (const s of shown.slice().sort((a, b) => a.view.at - b.view.at).slice(0, WATER.perFrame)) {
    updateReflection(s.p, s.c, s.hw, s.hh, zoom, visible, s.view);
    s.view.at = ++waterTurn;
  }
  for (const { c, hw, hh, near, view } of shown) {
    if (view.at < 0) continue; // 還沒輪到
    const put = img => ctx.drawImage(img, 0, 0, view.w, view.h, c.sx - hw, c.sy - hh, view.w / view.full, view.h / view.full);
    ctx.globalAlpha = near * WATER.strength;
    put(view.wave);
    if (!view.lit) continue;
    ctx.globalAlpha = near;
    ctx.globalCompositeOperation = 'lighter';
    put(view.glint);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.globalAlpha = 1;
}

// 重算一個水窪的倒影和反光，存在 view 裡
function updateReflection(p, c, hw, hh, zoom, visible, view) {
  const sharp = zoom * Math.min(DPR, 2); // 倒影本來就柔和，畫到 2 倍就夠了
  const k = sharp * WATER.detail;
  const w = Math.ceil(hw * 2 * k), h = Math.ceil(hh * 2 * k);
  if (w < 4 || h < 4) return;
  if (mirrorCanvas.width < w || mirrorCanvas.height < h) {
    mirrorCanvas.width = Math.max(w, mirrorCanvas.width);
    mirrorCanvas.height = Math.max(h, mirrorCanvas.height);
  }
  const g = mirrorCtx, t = performance.now() / 1000;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.clearRect(0, 0, w, h);
  g.setTransform(k, 0, 0, k, (hw - c.sx) * k, (hh - c.sy) * k);

  // 這個位置的東西，倒影會不會落在水窪裡（up：離地最高多少）
  const inside = (s, up, side) => Math.abs(s.sx - c.sx) < hw + side && s.sy < c.sy + hh && s.sy + up > c.sy - hh;

  // 1. 墓碑、草、怪物、法師：以腳底為軸上下顛倒
  const main = ctx;
  ctx = g; mirrored = true;
  try {
    const flip = (s, draw) => { g.save(); g.transform(1, 0, 0, -1, 0, 2 * s.sy); draw(); g.restore(); };
    for (const m of p.mirror) {
      const s = toScreen(m.x, m.y), sp = m.spr, q = m.scale;
      if (sp.layers) {
        const st = stillPlant(sp);
        flip(s, () => g.drawImage(st.c, s.sx + st.x * q, s.sy + st.y * q, st.w * q, st.h * q));
      } else if (sp.c) flip(s, () => drawProp(m, s));
    }
    const who = visible.filter(m => inside(toScreen(m.x, m.y), 85, 60));
    for (const m of who) flip(toScreen(m.x, m.y), () => drawMonster(m));
    const ps = toScreen(player.x, player.y), self = !player.jump && player.hp > 0 && inside(ps, 60, 24);
    if (self) flip(ps, () => drawMage(ps));
    // 水裡的倒影比實物暗
    g.globalAlpha = 0.42;
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = '#0a0d14';
    g.fillRect(c.sx - hw, c.sy - hh, hw * 2, hh * 2);

    // 2. 會發光的：火光在水面上會被拉長
    g.globalCompositeOperation = 'lighter';
    const glow = (img, s, z, rx, ry, a) => {
      if (Math.abs(s.sx - c.sx) > hw + rx || Math.abs(s.sy + z - c.sy) > hh + ry) return;
      g.globalAlpha = clamp(a, 0, 1);
      g.drawImage(img, s.sx - rx, s.sy + z - ry, rx * 2, ry * 2);
    };
    for (const m of who) flip(toScreen(m.x, m.y), () => drawMonsterEyes(m));
    for (const f of fireballs) {
      const sp = Math.hypot(f.vx, f.vy) || 1, L = Math.min(110, f.traveled || 0), N = 16;
      const head = toScreen(f.x, f.y);
      if (!inside(head, 150, 220)) continue;
      const flick = 1 + Math.sin(time * 40 + f.seed) * 0.08;
      glow(SPRITE.red, head, 18, 90, 50, 0.3);             // 整片水面被照亮
      for (let i = N; i >= 1; i--) {
        const u = i / N, s = toScreen(f.x - f.vx / sp * L * u, f.y - f.vy / sp * L * u);
        glow(SPRITE.orange, s, 18, (15 - 10 * u) * flick, (21 - 13 * u) * flick, 0.34 * (1 - u));
        glow(SPRITE.yellow, s, 18, 8 - 5 * u, 11 - 7 * u, 0.4 * (1 - u));
      }
      glow(SPRITE.orange, head, 18, 20 * flick, 30 * flick, 0.65);
      glow(SPRITE.yellow, head, 19, 10, 17, 0.8);
      glow(SPRITE.white, head, 19, 5, 9, 0.9);
    }
    for (const l of lights) {                                // 爆炸
      const a = Math.max(0, l.life / l.max), s = toScreen(l.x, l.y);
      glow(SPRITE.orange, s, 16, 100, 64, a * 0.6);
      glow(SPRITE.yellow, s, 16, 28, 28, a * a * 0.8);
    }
    for (const q of particles) {                             // 飛散的火焰
      if (q.type !== 'fire') continue;
      const a = q.life / q.maxLife;
      glow(a > 0.6 ? SPRITE.yellow : SPRITE.orange, toScreen(q.x, q.y), q.z, q.size * 0.8, q.size * 1.1, a * 0.6);
    }
  } finally {
    ctx = main; mirrored = false;
  }

  // 3. 水波：一條一條左右錯開，再用清楚的解析度剪成積水的形狀
  const full = sharp, fw = Math.ceil(hw * 2 * full), fh = Math.ceil(hh * 2 * full);
  view.w = fw; view.h = fh; view.full = full; view.lit = false;
  const open = cv => {
    if (cv.width < fw || cv.height < fh) { cv.width = Math.max(fw, cv.width); cv.height = Math.max(fh, cv.height); }
    return cv.getContext('2d');
  };
  let v = open(view.wave);
  const cut = img => { // 只留下圖片有顏色的地方
    v.globalCompositeOperation = 'destination-in';
    v.globalAlpha = 1;
    v.setTransform(p.flip, 0, 0, 1, p.flip < 0 ? fw : 0, 0);
    v.drawImage(img, 0, 0, fw, fh);
  };
  const clear = () => {
    v.setTransform(1, 0, 0, 1, 0, 0);
    v.globalCompositeOperation = 'source-over';
    v.globalAlpha = 1;
    v.clearRect(0, 0, fw, fh);
  };
  clear();
  const step = Math.max(1, Math.round(1.4 * k)), up = full / k;
  const area = waterArea(p.spr), yEnd = h * area.bottom;
  for (let y = Math.floor(h * area.top); y < yEnd; y += step) {
    const r = y / k, n = Math.min(step, h - y);
    const dx = (Math.sin(r * 0.55 + t * 2.3 + p.x) + Math.sin(r * 0.21 - t * 1.5) * 0.8) * WATER.ripple * (1 + rain.amount * 0.3) * full;
    v.drawImage(mirrorCanvas, 0, y, w, n, dx, y * up, w * up, n * up);
  }
  if (rain.flash > 0.01) { // 閃電時，水面映出發亮的天空
    v.setTransform(1, 0, 0, 1, 0, 0);
    v.globalAlpha = rain.flash * 0.55;
    v.fillStyle = '#a9bedf';
    v.fillRect(0, 0, fw, fh);
    v.globalAlpha = 1;
  }
  if (rain.amount > 0) { // 雨滴打出的漣漪
    v.setTransform(full, 0, 0, full, 0, 0);
    drawRipples(v, p, hw, hh);
  }
  cut(p.spr.water);

  // 4. 水邊的反光點：火光照到才亮，越近越亮
  if (!p.spr.glint) return;
  const shine = [];
  if (player.hp > 0) shine.push([player, 95, 0.55]);
  for (const f of fireballs) shine.push([f, 170, 1]);
  for (const l of lights) shine.push([l, 170, l.life / l.max]);
  const lit = shine.filter(([o, r]) => { const s = toScreen(o.x, o.y); return Math.abs(s.sx - c.sx) < hw + r && Math.abs(s.sy - c.sy) < hh + r * 0.6; });
  if (!lit.length) return;
  view.lit = true;
  v = open(view.glint);
  clear();
  v.setTransform(full, 0, 0, full, (hw - c.sx) * full, (hh - c.sy) * full);
  v.globalCompositeOperation = 'lighter';
  for (const [o, r, a] of lit) {
    const s = toScreen(o.x, o.y);
    v.globalAlpha = clamp(a, 0, 1);
    v.drawImage(LIGHT_SPRITE, s.sx - r, s.sy - r * 0.6, r * 2, r * 1.2);
  }
  cut(p.spr.glint);
}
