// ============================================================
//  骷髏怪：走路和站立的圖、面向哪一邊、走到第幾步
//  圖是算好的：8 個方向，每個方向 24 格（前 16 格走路，後 8 格站著）
// ============================================================
const SKELETON = {
  artVersion: '?v=5', // 圖有重算就加一，瀏覽器才不會拿到舊圖
  walkFrames: 16,
  idleFrames: 8,
  stride: 40,       // 走完左右各一步，前進多少距離（跟圖對得上，腳才不會滑）
  idleTime: 3.4,    // 站著晃一輪幾秒
  turnSpeed: 4,     // 轉身多快
  hpBarY: 82,       // 血條離腳底多高
  footDown: [7, 14], // 第幾格是腳踩下去的時候
  dustTime: 0.7,    // 腳下揚起的塵土幾秒散掉
};

// 每走一步都更新：照實際走的方向轉身，照實際走的距離邁步
function animateMonster(m, dt) {
  const dx = m.x - m.lastX, dy = m.y - m.lastY, moved = Math.hypot(dx, dy);
  m.lastX = m.x; m.lastY = m.y;
  m.pace += (moved / dt - m.pace) * Math.min(1, dt * 8);
  // 已經圍到法師身邊：被同伴擠來擠去不算走路
  const close = m.state === 'chase' && dist(player, m) < 45;
  m.walking = m.pace > (close ? (m.walking ? 24 : 36) : (m.walking ? 5 : 9));

  let want = m.face;
  if (close) want = Math.atan2(player.y - m.y, player.x - m.x);
  else if (moved / dt > 5) want = Math.atan2(dy, dx);
  const turn = angleGap(want, m.face);
  m.face += clamp(turn, -SKELETON.turnSpeed * dt, SKELETON.turnSpeed * dt);

  // 轉超過一半多一點才換圖，免得在兩個方向之間閃來閃去
  if (Math.abs(angleGap(m.face, (1 - m.dir) * Math.PI / 4)) > 0.48) m.dir = faceToDir(m.face);

  if (m.walking) {
    m.step = (m.step + moved / SKELETON.stride) % 1;
    const before = m.frame;
    m.frame = Math.floor(m.step * SKELETON.walkFrames) % SKELETON.walkFrames;
    // 腳踩下去：在前腳的位置揚起一點塵土
    if (m.frame !== before && SKELETON.footDown.includes(m.frame)) {
      m.dust = { x: m.x + Math.cos(m.face) * 11, y: m.y + Math.sin(m.face) * 11, time };
    }
  } else {
    const t = ((time + m.wobble) / SKELETON.idleTime) % 1;
    m.frame = SKELETON.walkFrames + Math.floor(t * SKELETON.idleFrames) % SKELETON.idleFrames;
  }
}

function angleGap(a, b) {
  const d = (a - b) % (Math.PI * 2);
  return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d;
}
// 世界裡的角度 → 第幾個方向的圖（0 = 面向螢幕，逆時針每 45 度一張）
function faceToDir(a) {
  return ((Math.round(1 - a / (Math.PI / 4)) % 8) + 8) % 8;
}

const skeletonArt = { body: [], shadow: [], ready: false };
(function loadSkeleton() {
  let left = 16;
  const done = () => { if (--left === 0) { skeletonArt.ready = true; loadBones(); } };
  for (let d = 0; d < 8; d++) {
    loadArt('skeleton' + d, c => { skeletonArt.body[d] = c; done(); }, () => {}, 'monster', SKELETON.artVersion);
    loadArt('skeleton' + d + 's', c => { skeletonArt.shadow[d] = c; done(); }, () => {}, 'monster', SKELETON.artVersion);
  }
})();

// box = [一格多寬, 多高, 腳底在格子裡的位置 x, y]；q = 圖比畫面大幾倍；cols = 一排幾格
function drawSkeletonCell(g, img, box, q, frame, x, y) {
  const [w, h, ax, ay] = box, cols = SKELETON_ART.cols;
  g.drawImage(img, (frame % cols) * w * q, Math.floor(frame / cols) * h * q, w * q, h * q, x - ax, y - ay, w, h);
}

function drawFootDust(m) {
  if (!m.dust) return;
  const u = (time - m.dust.time) / SKELETON.dustTime;
  if (u < 0 || u >= 1) return;
  const s = toScreen(m.dust.x, m.dust.y), r = 7 + 9 * u, a = ctx.globalAlpha;
  ctx.globalAlpha = a * 0.5 * (1 - u);
  ctx.drawImage(SPRITE.dust, s.sx - r, s.sy - r * 0.6 - 3 * u, r * 2, r * 1.2);
  ctx.globalAlpha = a;
}

const flashCanvas = document.createElement('canvas');
function drawSkeleton(m) {
  const s = toScreen(m.x, m.y), box = SKELETON_ART.body[m.dir], q = SKELETON_ART.scale;
  ctx.globalAlpha = sightAlpha(m); // 走進視野時慢慢浮現
  if (!mirrored) {
    // 身體正下方壓一塊暗影，再畫照著姿勢的影子，看起來才踩在地上
    ctx.drawImage(SPRITE.scorch, s.sx - 21, s.sy - 10, 42, 21);
    drawSkeletonCell(ctx, skeletonArt.shadow[m.dir], SKELETON_ART.shadow[m.dir], 1, m.frame, s.sx, s.sy);
    drawFootDust(m);
  }
  if (m.flash > 0) {
    // 被打中：整隻閃一下白
    const [w, h, ax, ay] = box, g = flashCanvas.getContext('2d');
    flashCanvas.width = w * q; flashCanvas.height = h * q; // 改大小會順便清空
    g.scale(q, q);
    drawSkeletonCell(g, skeletonArt.body[m.dir], box, q, m.frame, ax, ay);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(255,255,255,0.8)';
    g.fillRect(0, 0, w, h);
    ctx.drawImage(flashCanvas, s.sx - ax, s.sy - ay, w, h);
  } else {
    drawSkeletonCell(ctx, skeletonArt.body[m.dir], box, q, m.frame, s.sx, s.sy);
  }
  ctx.globalAlpha = 1;
}

// 眼睛在黑暗中也看得到（背對或側面時看不到）
function drawSkeletonEyes(m) {
  const eyes = SKELETON_ART.eyes[m.dir][m.frame];
  if (!eyes.length) return;
  const s = toScreen(m.x, m.y), a = sightAlpha(m);
  let cx = 0, cy = 0;
  ctx.globalAlpha = a;
  ctx.fillStyle = '#ff4a22';
  for (const [x, y] of eyes) {
    ctx.beginPath(); ctx.arc(s.sx + x, s.sy + y, 0.75, 0, Math.PI * 2); ctx.fill();
    cx += x / eyes.length; cy += y / eyes.length;
  }
  ctx.globalAlpha = 0.5 * a;
  ctx.drawImage(SPRITE.red, s.sx + cx - 8, s.sy + cy - 6, 16, 12);
}

// 以下由 tools/render_skeleton.py 產生，不要手動改
const SKELETON_ART = {
  scale: 2.5, cols: 6,
  body: [[42,86,18,68],[48,84,18,68],[70,80,26,72],[62,86,24,76],[42,88,24,78],[48,88,30,78],[70,82,44,74],[62,84,38,70]],
  shadow: [[86,38,24,16],[97,38,23,18],[105,37,28,22],[100,40,27,27],[88,44,22,29],[89,42,31,27],[94,35,41,23],[94,37,39,20]],
  eyes: [
    [[[0.8,-52.6],[3.5,-52.3]],[[1.8,-50.4],[4.6,-49.9]],[[2,-49.6],[4.7,-49]],[[1.5,-50.4],[4.2,-49.8]],[[0.5,-51.9],[3.3,-51.3]],[[-0.7,-53],[2.1,-52.4]],[[-2,-53.2],[0.8,-52.8]],[[-3.2,-52.7],[-0.4,-52.5]],[[-4.4,-52.4],[-1.5,-52.3]],[[-5.2,-53],[-2.4,-53.1]],[[-5.7,-54.6],[-2.8,-54.8]],[[-5.7,-56.8],[-2.9,-57]],[[-5.2,-58.3],[-2.4,-58.5]],[[-4.2,-58.5],[-1.3,-58.6]],[[-2.6,-57.2],[0.2,-57.2]],[[-0.8,-54.8],[2,-54.6]],[[-2.9,-58.5],[-0.1,-58.5]],[[-2.4,-59],[0.4,-59.1]],[[-2.2,-58.9],[0.6,-59.1]],[[-2.4,-58.3],[0.4,-58.5]],[[-2.9,-57.3],[-0.1,-57.3]],[[-3.5,-56.7],[-0.7,-56.6]],[[-3.6,-57.1],[-0.8,-56.9]],[[-3.3,-57.9],[-0.5,-57.8]]],
    [[[12.3,-55.3]],[[14.8,-53.8]],[[16.1,-53.4]],[[15.9,-54]],[[14.7,-55.1]],[[12.8,-55.5]],[[10.9,-55]],[[9.4,-54]],[[8.5,-53.3]],[[8,-53.6]],[[7.5,-55]],[[6.9,-57]],[[6.3,-58.6]],[[6.4,-58.9]],[[7.5,-58.2]],[[9.8,-56.7]],[[7.1,-59.4]],[[6.9,-59.9]],[[7,-59.9]],[[7.3,-59.4]],[[7.7,-58.3]],[[7.8,-57.6]],[[7.6,-57.9]],[[7.3,-58.7]]],
    [[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[]],
    [[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[]],
    [[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[]],
    [[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[]],
    [[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[]],
    [[[-9.3,-53.4]],[[-10.3,-51.1]],[[-11.3,-50.4]],[[-11.9,-51.4]],[[-12,-53.1]],[[-11.8,-54.5]],[[-11.7,-55.1]],[[-12,-55.1]],[[-12.7,-55.3]],[[-13.3,-56.4]],[[-13.5,-58.2]],[[-12.9,-60.3]],[[-11.7,-61.5]],[[-10.2,-61]],[[-9.1,-59]],[[-8.9,-56]],[[-9.1,-60.4]],[[-8.3,-60.7]],[[-8.1,-60.6]],[[-8.6,-60.1]],[[-9.8,-59.4]],[[-10.9,-59]],[[-10.8,-59.3]],[[-10,-60]]]
  ],
};
