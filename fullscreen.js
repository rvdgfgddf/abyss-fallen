// =====================================================
//  手機全螢幕
//  能全螢幕的手機（主要是 Android）才會出現按鈕；iPhone 不支援，就不顯示
// =====================================================
(function () {
  const root = document.documentElement;
  const touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  // 已經是從主畫面圖示打開的，就不需要按鈕
  const installed = navigator.standalone === true
    || matchMedia('(display-mode: standalone)').matches
    || matchMedia('(display-mode: fullscreen)').matches;
  const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  const request = root.requestFullscreen || root.webkitRequestFullscreen;
  if (!touch || installed || !request) return;

  const btn = document.createElement('button');
  btn.id = 'fs';
  btn.textContent = '全螢幕';
  if (DEV_MODE) btn.style.right = 'calc(230px + var(--safe-r))'; // 讓開開發者面板
  // 不要觸發遊戲的「點一下重來 / 跳過回放」
  btn.addEventListener('pointerdown', e => e.stopPropagation());
  btn.onclick = async () => {
    try { await request.call(root); } catch (e) { btn.remove(); } // 這個瀏覽器不給全螢幕，按鈕就收起來
  };
  document.body.appendChild(btn);

  const update = () => { btn.hidden = isFull(); };
  document.addEventListener('fullscreenchange', update);
  document.addEventListener('webkitfullscreenchange', update);
})();
