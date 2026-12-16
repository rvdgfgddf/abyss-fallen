// =====================================================
//  墜淵者 — 積水：泥土低處薄薄的積水，會映出火球、火光、法師、怪物和旁邊的墓碑
//  水窪的位置在 world.js 決定；這裡只負責畫，不影響玩法
// =====================================================

const WATER = {
  detail: 0.5,     // 倒影的解析度（越小越省效能，也越柔和）
  strength: 0.9,   // 倒影的清楚程度
  ripple: 1.2,     // 水波晃動的幅度
};

const mirrorCanvas = document.createElement('canvas'), mirrorCtx = mirrorCanvas.getContext('2d');
const waveCanvas = document.createElement('canvas'), waveCtx = waveCanvas.getContext('2d');

// 圖片裡哪些地方真的有水（其餘是泥土，不用浪費力氣畫）。每張圖只算一次
// spots：有水的位置，top / bottom：最上面和最下面的水，都是 0～1
function waterArea(spr) {
  if (spr.area) return spr.area;
  const w = 120, h = 60, c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d'), spots = [];
  g.drawImage(spr.water, 0, 0, w, h);
  let top = 1, bottom = 0;
  try {
    const d = g.getImageData(0, 0, w, h).data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] < 110) continue;
      spots.push([(x + 0.5) / w, (y + 0.5) / h]);
      top = Math.min(top, (y - 1) / h); bottom = Math.max(bottom, (y + 2) / h);
    }
  } catch (e) { /* 直接點開檔案玩時，瀏覽器不准讀圖片 */ }
  if (!spots.length) { spots.push([0.5, 0.5]); top = 0; bottom = 1; }
  return (spr.area = { spots, top: Math.max(0, top), bottom: Math.min(1, bottom) });
}

// 畫面上所有的水窪。在角色和草叢之前畫，所以站在水前面的東西會正常擋住水面
function drawPuddles(cam, zoom, visible) {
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
    if (near > 0) drawReflection(p, c, hw, hh, zoom, near, visible);
  }
  ctx.globalAlpha = 1;
}

function drawReflection(p, c, hw, hh, zoom, near, visible) {
  const k = zoom * DPR * WATER.detail;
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
    const who = visible.filter(m => inside(toScreen(m.x, m.y), 40, 14));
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
    if (self) {                                              // 法杖的火光
      const tip = staffTip(), s = { sx: tip.hx, sy: 2 * ps.sy - tip.hy };
      glow(SPRITE.orange, s, 18, 13, 19, 0.9);
      glow(SPRITE.white, s, 18, 4, 6, 0.9);
    }
  } finally {
    ctx = main; mirrored = false;
  }

  // 3. 水波：一條一條左右錯開，再用清楚的解析度剪成積水的形狀
  const v = waveCtx, full = zoom * DPR, fw = Math.ceil(hw * 2 * full), fh = Math.ceil(hh * 2 * full);
  if (waveCanvas.width < fw || waveCanvas.height < fh) {
    waveCanvas.width = Math.max(fw, waveCanvas.width);
    waveCanvas.height = Math.max(fh, waveCanvas.height);
  }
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
  ctx.globalAlpha = near * WATER.strength;
  ctx.drawImage(waveCanvas, 0, 0, fw, fh, c.sx - hw, c.sy - hh, fw / full, fh / full);

  // 4. 水邊的反光點：火光照到才亮，越近越亮
  if (!p.spr.glint) return;
  const shine = [];
  if (player.hp > 0) shine.push([player, 95, 0.55]);
  for (const f of fireballs) shine.push([f, 170, 1]);
  for (const l of lights) shine.push([l, 170, l.life / l.max]);
  const lit = shine.filter(([o, r]) => { const s = toScreen(o.x, o.y); return Math.abs(s.sx - c.sx) < hw + r && Math.abs(s.sy - c.sy) < hh + r * 0.6; });
  if (!lit.length) return;
  clear();
  v.setTransform(full, 0, 0, full, (hw - c.sx) * full, (hh - c.sy) * full);
  v.globalCompositeOperation = 'lighter';
  for (const [o, r, a] of lit) {
    const s = toScreen(o.x, o.y);
    v.globalAlpha = clamp(a, 0, 1);
    v.drawImage(LIGHT_SPRITE, s.sx - r, s.sy - r * 0.6, r * 2, r * 1.2);
  }
  cut(p.spr.glint);
  ctx.globalAlpha = near;
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(waveCanvas, 0, 0, fw, fh, c.sx - hw, c.sy - hh, fw / full, fh / full);
  ctx.globalCompositeOperation = 'source-over';
}
