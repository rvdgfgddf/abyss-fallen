// =====================================================
//  墜淵者 — 月光的影子：月亮很低，從左後方照過來，影子長長地拖在地上
//  所有影子先疊在同一張圖，再一次蓋到地面，重疊的地方才不會越疊越黑
//  墓碑和植物的影子是算好的圖；會動的怪物和法師，用身體的剪影壓扁、拉斜
// =====================================================

const SHADOW = {
  dark: 0.86,      // 影子多黑
  scale: 0.5,      // 影子圖的解析度（影子本來就柔和，用一半省效能）
  rain: 0.45,      // 下雨時月亮被雲遮住，影子變淡多少
  lean: [0.55, -0.42, -1.75, -0.3], // 站著的東西往右前方倒下去的樣子（跟算好的影子同一個方向）
  fire: 0.5,       // 火光照到的地方，影子最多變淡多少
};
const shadowCanvas = document.createElement('canvas');
const shctx = shadowCanvas.getContext('2d');

// 怪物的剪影：每個方向只做一次，縮小到跟畫面一樣大就夠了
const silhouettes = [];
function skeletonSilhouette(dir) {
  if (silhouettes[dir]) return silhouettes[dir];
  const img = skeletonArt.body[dir], q = SKELETON_ART.scale, c = document.createElement('canvas');
  c.width = Math.round(img.width / q); c.height = Math.round(img.height / q);
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0, c.width, c.height);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  return (silhouettes[dir] = c);
}

// 在 (x, y) 站著的東西：draw 畫出以腳底為原點的黑色身形
function leanShadow(x, y, alpha, draw) {
  const s = toScreen(x, y);
  shctx.save();
  shctx.globalAlpha = alpha;
  shctx.fillStyle = '#000';
  shctx.translate(s.sx, s.sy);
  shctx.transform(...SHADOW.lean, 0, 0);
  draw(shctx);
  shctx.restore();
}

// 在地面畫好之後、其他東西之前畫
function drawCastShadows(cam, zoom, lightList) {
  // 影子圖的格子固定對齊地面（只移動整數格，剩下的零頭留到貼上去時再補），走路時細細的草影才不會閃
  const g = shctx, S = SHADOW.scale, M = 2; // M：四周多畫幾格
  const w = Math.ceil(W * S) + M * 2, h = Math.ceil(H * S) + M * 2;
  const gx = Math.floor(camT.ox * S), gy = Math.floor(camT.oy * S);
  if (shadowCanvas.width !== w || shadowCanvas.height !== h) { shadowCanvas.width = w; shadowCanvas.height = h; }
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.clearRect(0, 0, w, h);
  g.setTransform(camT.s * S, 0, 0, camT.s * S, gx + M, gy + M);

  // 墓碑、蕨類、草（影子往右拖，所以左邊要多看遠一點）
  const halfW = W / 2 / zoom, halfH = H / 2 / zoom + 120;
  world.propGrid.near(player.x, player.y, halfH + (halfW + 280) / 2, p => {
    const t = p.spr.cast;
    if (!t) return;
    const s = toScreen(p.x, p.y), dx = s.sx - cam.sx;
    if (dx > halfW + 130 || dx < -halfW - 280 || Math.abs(s.sy - cam.sy) > halfH || exploredValue(p.x, p.y) === 0) return;
    g.drawImage(t.c, s.sx - t.ax * p.scale, s.sy - t.ay * p.scale, t.w * p.scale, t.h * p.scale);
  });

  if (skeletonArt.ready) {
    for (const m of monsters) {
      const a = sightAlpha(m);
      if (a > 0.02) leanShadow(m.x, m.y, a, c => drawSkeletonCell(c, skeletonSilhouette(m.dir), SKELETON_ART.body[m.dir], 1, m.frame, 0, 0));
    }
  }
  if (player.hp > 0 && !player.jump) {
    if (mageArt.ready && mageArt.shadowReady) {
      const s = toScreen(player.x, player.y), d = player.dir || 0;
      drawMageShadow(g, d, player.frame ?? MAGE.walkFrames, s.sx, s.sy);
      drawGearShadows(g, d, player.frame ?? MAGE.walkFrames, s.sx, s.sy);
    } else leanShadow(player.x, player.y, 1, c => {
      if (mageArt.ready) { const d = player.dir || 0; drawMageCell(c, mageArt.sil[d], d, player.frame ?? MAGE.walkFrames, 0, 0); return; }
      c.beginPath();
      c.moveTo(-12, 0); c.lineTo(12, 0); c.lineTo(7, -30); c.lineTo(-7, -30); c.closePath();
      c.moveTo(8, -36); c.arc(0, -36, 8, 0, Math.PI * 2);
      c.fill();
    });
  }

  // 火光照到的地方，影子變淡
  g.globalCompositeOperation = 'destination-out';
  for (const l of lightList) {
    const s = toScreen(l.x, l.y), r = l.r * 0.5;
    g.globalAlpha = Math.min(SHADOW.fire, l.a * 0.45);
    g.drawImage(LIGHT_SPRITE, s.sx - r * 1.41, s.sy - r * 0.71, r * 2.82, r * 1.41);
  }

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = SHADOW.dark * (1 - SHADOW.rain * rain.amount);
  const up = DPR / S;
  ctx.drawImage(shadowCanvas, (camT.ox * S - gx - M) * up, (camT.oy * S - gy - M) * up, w * up, h * up);
  ctx.restore();
}
