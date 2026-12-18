// ====================================================================
//  右上角的小選單：平常只露出一個向下的小箭頭，點了才展開「裝備」和音量按鈕
// ====================================================================
const MENU_SHOW = false; // false = 右上角不顯示箭頭選單（裝備改成點法師打開）
(() => {
  const style = document.createElement('style');
  style.textContent = `
    #menuToggle { position: fixed; top: calc(10px + var(--safe-t)); right: calc(12px + var(--safe-r)); z-index: 6;
      width: 34px; height: 26px; padding: 0; display: flex; align-items: center; justify-content: center;
      color: #c2a36a; cursor: pointer; border: 2px solid; border-radius: 0;
      background: linear-gradient(#3b3530, #1d1916); border-color: #6a5f52 #1a1613 #0c0a08 #4e463c;
      box-shadow: 0 0 0 1px #000, 0 2px 8px rgba(0,0,0,0.8); transition: opacity 0.8s; }
    #menuToggle svg { transition: transform 0.2s; }
    #menuToggle.open svg { transform: rotate(180deg); }
    #menu { position: fixed; top: calc(44px + var(--safe-t)); right: calc(12px + var(--safe-r)); z-index: 5;
      display: none; flex-direction: column; align-items: flex-end; gap: 8px; }
    #menu.open { display: flex; }
    #menu #equipOpen, #menu #soundToggle { position: static; }
    .falling #menuToggle, .falling #menu { opacity: 0; pointer-events: none; }
  `;
  document.head.appendChild(style);

  const toggle = document.createElement('button');
  toggle.id = 'menuToggle';
  toggle.setAttribute('aria-label', '選單');
  toggle.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M5 8h14l-7 9z"/></svg>';
  const menu = document.createElement('div');
  menu.id = 'menu';
  for (const id of ['equipOpen', 'soundToggle']) {
    const b = document.getElementById(id);
    if (!b) continue;
    b.style.right = ''; // 原本開發模式會把它們往左推，現在改推整個選單
    menu.appendChild(b);
  }
  document.body.appendChild(toggle);
  document.body.appendChild(menu);
  if (!MENU_SHOW) toggle.style.display = 'none';

  if (DEV_MODE) { // 讓開右上角的開發者面板
    toggle.style.right = 'calc(232px + var(--safe-r))';
    menu.style.right = toggle.style.right;
  }

  const setOpen = open => { menu.classList.toggle('open', open); toggle.classList.toggle('open', open); };
  toggle.addEventListener('pointerdown', e => e.stopPropagation()); // 不要觸發遊戲的「點一下重來」
  menu.addEventListener('pointerdown', e => e.stopPropagation());
  toggle.addEventListener('click', () => setOpen(!menu.classList.contains('open')));
  document.getElementById('equipOpen')?.addEventListener('click', () => setOpen(false)); // 打開裝備就把選單收起來
})();
