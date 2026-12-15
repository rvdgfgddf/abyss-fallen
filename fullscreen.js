// =====================================================
//  手機全螢幕
//  Android：按一下直接全螢幕
//  iPhone：Safari 不開放網頁全螢幕，改教玩家「加入主畫面」，從圖示打開就沒有網址列
// =====================================================
(function () {
  const root = document.documentElement;
  const touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  // 已經是從主畫面圖示打開的，就不需要按鈕
  const installed = navigator.standalone === true
    || matchMedia('(display-mode: standalone)').matches
    || matchMedia('(display-mode: fullscreen)').matches;
  if (!touch || installed) return;

  const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  const request = root.requestFullscreen || root.webkitRequestFullscreen;

  const btn = document.createElement('button');
  btn.id = 'fs';
  btn.textContent = '全螢幕';
  if (DEV_MODE) btn.style.right = 'calc(230px + var(--safe-r))'; // 讓開開發者面板
  // 不要觸發遊戲的「點一下重來 / 跳過回放」
  btn.addEventListener('pointerdown', e => e.stopPropagation());
  btn.onclick = async () => {
    if (!request) { showHelp(); return; }
    try { await request.call(root); } catch (e) { showHelp(); }
  };
  document.body.appendChild(btn);

  const update = () => { btn.hidden = isFull(); };
  document.addEventListener('fullscreenchange', update);
  document.addEventListener('webkitfullscreenchange', update);

  function showHelp() {
    if (document.getElementById('fshelp')) return;
    const box = document.createElement('div');
    box.id = 'fshelp';
    box.innerHTML = `<div>
      <b>加入主畫面，就沒有網址列了</b>
      <ol>
        <li>點瀏覽器的<b>分享</b>按鈕（方框加向上箭頭；找不到的話先點 <b>⋯</b>）</li>
        <li>往下找，選<b>加入主畫面</b>，再按<b>加入</b></li>
        <li>從主畫面的<b>墜淵者</b>圖示打開遊戲</li>
      </ol>
      <small>如果有「以網頁 App 打開」的開關，請保持開啟。</small>
      <small>注意：主畫面版的存檔和瀏覽器是分開的，角色會從 1 等開始。</small>
      <button>知道了</button></div>`;
    box.addEventListener('pointerdown', e => e.stopPropagation());
    box.querySelector('button').onclick = () => box.remove();
    document.body.appendChild(box);
  }
})();
