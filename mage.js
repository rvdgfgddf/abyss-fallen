// ============================================================
//  法師：走路和站立的圖、面向哪一邊、走到第幾步
//  比地圖早載入，網路慢的時候一開始就看得到法師（不會先看到暫代的形狀）
// ============================================================
// 法師的圖：8 個方向，每個方向一張，前 16 格走路、最後 1 格站著
const MAGE = {
  version: '?v=4',  // 圖有重算就加一
  walkFrames: 16,
  stride: 82,       // 走完左右各一步，前進多少距離（跟圖對得上，腳才不會滑）
  turnSpeed: 9,     // 轉身多快
  footDown: [5, 13], // 第幾格是腳踩下去的時候（發出腳步聲）
};
const mageArt = { body: [], sil: [], ready: false };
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
})();
// 畫法師的某一格（g = 畫在哪裡，x, y = 腳底）
function drawMageCell(g, img, dir, frame, x, y) {
  const [w, h, ax, ay] = MAGE_ART.box[dir], q = MAGE_ART.scale, cols = MAGE_ART.cols;
  g.drawImage(img, (frame % cols) * w * q, Math.floor(frame / cols) * h * q, w * q, h * q, x - ax, y - ay, w, h);
}
// 每一步都更新：照實際走的方向轉身，照實際走的距離邁步
function animateMage(dt) {
  if (player.lastX === undefined) { player.lastX = player.x; player.lastY = player.y; player.face = player.facing || 0; player.dir = 0; player.step = 0; player.frame = MAGE.walkFrames; }
  const moved = Math.hypot(player.x - player.lastX, player.y - player.lastY);
  player.lastX = player.x; player.lastY = player.y;
  const turn = angleGap(player.facing, player.face);
  player.face += clamp(turn, -MAGE.turnSpeed * dt, MAGE.turnSpeed * dt);
  // 轉超過一半多一點才換圖，免得在兩個方向之間閃來閃去
  if (Math.abs(angleGap(player.face, (1 - player.dir) * Math.PI / 4)) > 0.48) player.dir = faceToDir(player.face);
  if (player.walking && moved > 0.01) {
    player.step = (player.step + moved / MAGE.stride) % 1;
    const before = player.frame;
    player.frame = Math.floor(player.step * MAGE.walkFrames) % MAGE.walkFrames;
    if (player.frame !== before && MAGE.footDown.includes(player.frame)) playSound('step', player.x, player.y, SOUND.step);
  } else {
    player.frame = MAGE.walkFrames; // 站著
  }
}

// 以下由算圖程式產生，不要手動改（D:/Work/UE5/AbyssMage_temp/scripts/hero.py pack）
const MAGE_ART = {
  scale: 3, cols: 6,
  box: [[34,88,18,76],[49,86,22,76],[57,83,26,76],[47,86,21,77],[34,88,16,77],[49,87,27,78],[57,84,31,78],[47,86,26,77]],
};
