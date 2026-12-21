// =====================================================
//  開發者面板（只有網址加上 ?dev=1 才會出現）
//  用來測試死亡、回放、升級、離開收益，不用真的等很久
//  開發者模式用另一個存檔，不會動到正式的角色
// =====================================================
(function () {
  if (!DEV_MODE) return;

  const style = document.createElement('style');
  style.textContent = `
    #dev { position: fixed; top: calc(10px + var(--safe-t)); right: calc(10px + var(--safe-r)); z-index: 10; width: 210px;
      font: 13px/1.4 "Microsoft JhengHei", "PingFang TC", sans-serif; color: #e8d2a0;
      background: rgba(20,12,10,0.9); border: 1px solid #b0402a; box-shadow: 0 0 12px rgba(200,40,20,0.3); }
    #dev .head { padding: 6px 10px; background: #5a1410; color: #ffd0b0; font-weight: bold; cursor: pointer; user-select: none; }
    #dev .body { padding: 6px 8px 8px; max-height: 75vh; overflow-y: auto; }
    #dev.closed .body { display: none; }
    #dev .group { margin: 6px 0 2px; color: #a08a68; font-size: 12px; }
    #dev button { margin: 2px 2px 0 0; padding: 4px 7px; font: inherit; color: #f0dcb0;
      background: #2c1c14; border: 1px solid #6a4a2a; border-radius: 3px; cursor: pointer; }
    #dev button:hover { background: #42281a; }
    #speed { position: fixed; z-index: 11; left: calc(10px + var(--safe-l)); top: calc(10px + var(--safe-t)); padding: 8px 12px;
      font: 14px/1.5 "Microsoft JhengHei", "PingFang TC", sans-serif; color: #f0dcb0; background: rgba(20,12,10,0.95); border: 1px solid #b0402a; white-space: pre-wrap; }
    #speed.full { right: calc(10px + var(--safe-r)); max-width: 420px; max-height: 88vh; overflow-y: auto; box-sizing: border-box; }
    #dev .mix { display: flex; align-items: center; justify-content: space-between; margin: 2px 0; font-size: 12px; }
    #dev .mix input { width: 110px; accent-color: #b0402a; }
    #dev button.on { background: #7a2418; border-color: #d0583a; color: #fff; }
  `;
  document.head.appendChild(style);

  const panel = document.createElement('div');
  panel.id = 'dev';
  document.body.appendChild(panel);
  // 點面板不要觸發遊戲的「點一下重來 / 跳過回放」
  panel.addEventListener('pointerdown', e => e.stopPropagation());

  const head = document.createElement('div');
  head.className = 'head';
  head.textContent = '▼ 開發模式（測試存檔）';
  head.onclick = () => {
    panel.classList.toggle('closed');
    head.textContent = (panel.classList.contains('closed') ? '▶' : '▼') + ' 開發模式（測試存檔）';
  };
  panel.appendChild(head);
  if (Math.min(W, H) < 600) head.onclick(); // 手機上先收起來，才不會擋住畫面

  const body = document.createElement('div');
  body.className = 'body';
  panel.appendChild(body);

  function group(title) {
    const g = document.createElement('div');
    g.className = 'group';
    g.textContent = title;
    body.appendChild(g);
  }
  function button(label, onClick) {
    const b = document.createElement('button');
    b.textContent = typeof label === 'function' ? label() : label;
    b.onclick = () => {
      onClick(b);
      if (typeof label === 'function') b.textContent = label();
    };
    body.appendChild(b);
    return b;
  }
  // 在幾個選項之間輪流切換的按鈕
  function cycle(name, values, get, set) {
    const b = button(() => `${name} ×${get()}`, () => {
      set(values[(values.indexOf(get()) + 1) % values.length]);
    });
    const mark = () => b.classList.toggle('on', get() !== values[0]);
    b.addEventListener('click', mark);
    mark();
  }
  function alive() {
    return !gameOver && !replaying;
  }

  // ---------- 天氣 ----------
  // 按了馬上變，而且維持到下次按（不會自己下雨或停雨）
  group('天氣');
  // 地霧和月光：比較調整前後用（舊 = 原本的亮度、沒有地霧）
  const MIST = [['淡', 0.3, 'rgb(84,98,134)'], ['濃', 0.45, 'rgb(84,98,134)'], ['關（舊的亮度）', 0, 'rgb(108,128,172)']];
  let mistAt = 0;
  button(() => '地霧：' + MIST[mistAt][0], () => { mistAt = (mistAt + 1) % MIST.length; FOG.viewMist = MIST[mistAt][1]; LIGHT.ambient = MIST[mistAt][2]; });
  button('天氣：自動', b => {
    const on = !rain.on;
    setRain(on);
    rain.left = Infinity;
    rain.amount = rain.wet = on ? 1 : 0;
    b.textContent = on ? '天氣：下雨' : '天氣：晴天';
    b.classList.toggle('on', on);
  });

  button('打一道閃電（看得到）', () => strike(1, true));
  button('遠處打雷（雲裡閃）', () => strike(0.7, false));

  // ---------- 法師 ----------
  group('法師');
  // 用滑鼠點地面，法師走過去（點地面就會自動切成手動）；切回自動就恢復打怪、探索
  const manualText = () => '走路：' + (DEV.manual ? '手動（點地面）' : '自動');
  const manualBtn = button(manualText, b => { DEV.manual = !DEV.manual; player.manualTo = null; b.classList.toggle('on', DEV.manual); });
  const outerText = () => '探索：' + (DEV.outerOnly ? '只繞外圈' : '整張（外圈＋中間）');
  button(outerText, b => { DEV.outerOnly = !DEV.outerOnly; localStorage.setItem('abyss-fallen-dev-outeronly', DEV.outerOnly ? '1' : '0'); b.textContent = outerText(); b.classList.toggle('on', DEV.outerOnly);
    const ex = player.explore; // 正在探中間時打開：馬上回外圈，從最近的地方開始繞
    if (DEV.outerOnly && ex && (ex.middle || ex.lap)) { ex.middle = false; ex.lap = 0; ex.i = ex.ring.length; ex.target = null; }
  }).classList.toggle('on', DEV.outerOnly);
  window.showManual = () => { manualBtn.textContent = manualText(); manualBtn.classList.toggle('on', DEV.manual); };
  button('清除我走的路線', () => { DEV.walkLog = { seed: world.seed, pts: [] }; localStorage.removeItem('abyss-fallen-dev-walklog'); localStorage.removeItem('abyss-fallen-dev-walklog:' + world.seed); });
  button(() => '施法動作：' + (CAST.on ? '開' : '關'), b => { CAST.on = !CAST.on; b.classList.toggle('on', !CAST.on); });

  // ---------- 生死 ----------
  group('生死');
  button('立刻死亡', () => { if (alive()) onDeath(); });
  button('陣亡回放', () => {
    // 假裝法師是在你看不到的時候死的：死掉並播放最近 8 秒
    if (!alive()) return;
    onDeath();
    recordFrame();
    deathReplay = recFrames.slice();
  });
  // 扣血：跟被怪打到一樣，扣到 0 就會死（無敵時也照扣，方便測試）
  const hurt = n => button('扣 ' + n + ' 血', () => {
    if (!alive()) return;
    player.hp -= n;
    player.hurtFlash = 0.2;
    addDamageText(player.x, player.y, '-' + n, '#ff5544');
    if (player.hp <= 0) onDeath();
  });
  hurt(10);
  hurt(50);
  button('回滿血', () => {
    if (!alive()) return;
    player.hp = CONFIG.playerHp;
    player.mana = CONFIG.playerMana;
  });
  button('無敵：關', b => {
    DEV.god = !DEV.god;
    b.textContent = DEV.god ? '無敵：開' : '無敵：關';
    b.classList.toggle('on', DEV.god);
  });

  // ---------- 怪物 ----------
  group('怪物');
  cycle('怪物傷害', [1, 5, 20], () => DEV.damageMul, v => { DEV.damageMul = v; });
  button('旁邊生一群', () => {
    if (!alive()) return;
    const a = Math.random() * Math.PI * 2;
    const spot = { x: player.x + Math.cos(a) * 220, y: player.y + Math.sin(a) * 220 };
    packId++;
    for (let i = 0; i < 4; i++) spawnMonsterAt(spot.x + rand(-40, 40), spot.y + rand(-40, 40), spot, packId);
  });
  // 一鍵關掉怪物：清光，之後也不會再生（換地圖也一樣，會記住）；再按一下打開，整張地圖重新長滿怪
  const monsterText = () => '生怪：' + (DEV.noMonsters ? '關（全部移除）' : '開');
  const monsterBtn = button(monsterText, b => {
    if (!alive()) return;
    DEV.noMonsters = !DEV.noMonsters;
    localStorage.setItem('abyss-fallen-dev-nomonsters', DEV.noMonsters ? '1' : '0');
    if (DEV.noMonsters) { monsters = []; player.closing = null; player.spot = null; }
    else { let guard = 0; while (monsters.length < CONFIG.maxMonsters && guard++ < 100) spawnPack(CONFIG.respawnMinDistance); }
  });
  monsterBtn.classList.toggle('on', DEV.noMonsters);
  monsterBtn.addEventListener('click', () => monsterBtn.classList.toggle('on', DEV.noMonsters));
  // 在法師旁邊掉幾堆不同大小的金幣，看樣子用
  button('旁邊掉金幣', () => {
    if (!alive()) return;
    for (const n of [4, 10, 30, 7, 18]) dropGold(player.x + rand(-90, 90), player.y + rand(-90, 90), n);
  });

  // ---------- 等級 ----------
  group('等級');
  button('升一級', () => { if (alive()) gainXp(xpToNext(level) - xp); });
  button('升十級', () => {
    if (!alive()) return;
    for (let i = 0; i < 10; i++) gainXp(xpToNext(level) - xp, i < 9);
  });
  button('設定等級…', () => {
    if (!alive()) return;
    const n = parseInt(prompt('設定等級（1 ~ ' + CONFIG.maxLevel + '）', level), 10);
    if (!n) return;
    level = clamp(n, 1, CONFIG.maxLevel);
    xp = 0;
    bestLevel = Math.max(bestLevel, level);
  });

  // ---------- 時間 ----------
  group('時間');
  cycle('遊戲速度', [1, 2, 5, 10], () => DEV.speed, v => { DEV.speed = v; });
  // 模擬離開：把「上次更新的時間」往前推，下一次更新就會當成你離開了這麼久
  const away = (label, sec) => button(label, () => { if (alive()) lastTick -= sec * 1000; });
  away('離開 10 分', 600);
  away('離開 1 小時', 3600);
  away('離開 8 小時', 8 * 3600);

  // ---------- 存檔 ----------
  group('存檔');
  button('清除測試存檔', () => {
    if (!confirm('清除測試存檔，從 1 等重新開始？（正式存檔不受影響）')) return;
    if (replaying) endReplay();
    deathReplay = null;
    level = 1; xp = 0; bestLevel = 1;
    rateSeconds = 0; rateKills = 0;
    depth = 1;
    reset();
    fadeIn = 1;
    saveGame();
  });
})();
