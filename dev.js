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

  // ---------- 順不順 ----------
  // 一邊看左上角的 FPS，一邊把畫面一層一層關掉，找出哪一層讓手機變慢（重新整理就全部恢復）
  group('順不順（點一下開、關）');
  const fpsShown = () => document.getElementById('fps').style.display !== 'none';
  button(() => fpsShown() ? 'FPS：開' : 'FPS：關', () => {
    document.getElementById('fps').style.display = fpsShown() ? 'none' : '';
  });
  button('傷害數字：關', b => {
    DEV.damageText = !DEV.damageText;
    b.textContent = DEV.damageText ? '傷害數字：開' : '傷害數字：關';
    b.classList.toggle('on', DEV.damageText);
  });
  const layerButtons = LAYERS.map(name => button(name + '：開', () => {
    if (!layersOff.delete(name)) layersOff.add(name);
    showLayers();
  }));
  function showLayers() {
    LAYERS.forEach((name, i) => {
      const off = layersOff.has(name);
      layerButtons[i].textContent = name + (off ? '：關' : '：開');
      layerButtons[i].classList.toggle('on', off);
    });
  }
  button('全部打開', () => { layersOff.clear(); showLayers(); });
  {
    // 手機的細緻度每次用到才量（Chrome 剛開啟時可能先量到錯的）；電腦螢幕沒得調，按鈕就藏起來
    const names = { 3: '最高', 2: '高', 1.5: '中', 1: '低' }, top = () => window.devicePixelRatio > 2 ? 3 : 2;
    const now = () => Math.min(maxDpr, top());
    const label = () => '細緻度：' + names[now()];
    const b = button(label, () => { sharpness.auto = false; maxDpr = { 3: 2, 2: 1.5, 1.5: 1, 1: top() }[now()]; resize(); });
    const show = () => { b.textContent = label(); b.style.display = window.devicePixelRatio > 1 ? '' : 'none'; };
    show();
    setInterval(show, 1000); // 自動降低時，按鈕上的字也要跟著變
  }
  button('手機測速', () => {
    let box = document.getElementById('speed');
    if (!box) {
      box = document.createElement('div');
      box.id = 'speed';
      document.body.appendChild(box);
      box.addEventListener('pointerdown', e => e.stopPropagation());
      box.onclick = () => { if (!SPEED_TEST.running) box.remove(); };
    }
    panel.style.visibility = 'hidden';
    runSpeedTest((text, full) => {
      box.className = full ? 'full' : '';
      box.textContent = text;
      if (!SPEED_TEST.running) panel.style.visibility = '';
    });
  });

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

  button('打一道閃電', () => strike(1));

  // ---------- 聲音 ----------
  // 輪流試聽 4 種爆炸聲，邊玩邊比較
  group('聲音');
  const BOOMS = { boom1: '短促有力', boom2: '火焰炸開', boom3: '碎石飛濺', boom4: '低沉轟隆' };
  button(() => '爆炸聲：' + BOOMS[sound.boom], () => {
    const names = Object.keys(BOOMS);
    sound.boom = names[(names.indexOf(sound.boom) + 1) % names.length];
    if (sound.ctx) loadSounds(sound.boom);
  });

  button(() => '試聽踩水聲（隨機一個）', () => { if (sound.ctx) playSound('wade', player.x, player.y, SOUND.wade); });
  button(() => '試聽掉金幣', () => { if (sound.ctx) playSound('gold', player.x, player.y, SOUND.gold); });

  // ---------- 角色 ----------
  group('角色');
  // 腳底接觸陰影：拉了馬上看得到（重新整理會回到預設，調好的數字告訴 Claude 寫進遊戲）
  for (const [key, name, max] of [['dark', '角色壓暗', 0.8], ['fog', '角色霧色', 0.6], ['feet', '腳邊變暗', 0.8], ['fire', '火光照在身上', 2], ['fireR', '火光照多遠', 2.5]]) {
    const row = document.createElement('label'), text = document.createElement('span'), r = document.createElement('input');
    row.className = 'mix';
    r.type = 'range'; r.min = 0; r.max = max; r.step = 0.01; r.value = GRADE[key];
    const show = () => { text.textContent = name + ' ' + (+GRADE[key].toFixed(2)); };
    show();
    r.oninput = () => { GRADE[key] = +r.value; show(); };
    row.append(text, r);
    body.appendChild(row);
  }
  for (const [key, name, max] of [['alpha', '腳底陰影濃度', 1], ['size', '腳底陰影大小', 24], ['stride', '跨步拉長', 1.5], ['feet', '腳下加深', 1]]) {
    const row = document.createElement('label'), text = document.createElement('span'), r = document.createElement('input');
    row.className = 'mix';
    r.type = 'range'; r.min = 0; r.max = max; r.step = max / 100; r.value = CONTACT[key];
    const show = () => { text.textContent = name + ' ' + (+CONTACT[key].toFixed(2)); };
    show();
    r.oninput = () => { CONTACT[key] = +r.value; show(); };
    row.append(text, r);
    body.appendChild(row);
  }

  for (const [obj, key, name, max] of [[STEP_DUST, 'n', '每步灰塵數', 8], [STEP_DUST, 'size', '腳步灰塵大小', 24], [STEP_DUST, 'alpha', '腳步灰塵濃度', 1.5], [STEP_DUST, 'life', '腳步灰塵多久淡掉', 3], [STEP_DUST, 'chance', '每步揚塵機會', 1], [CAMERA, 'lag', '鏡頭跟隨延遲', 0.8]]) {
    const row = document.createElement('label'), text = document.createElement('span'), r = document.createElement('input');
    row.className = 'mix';
    r.type = 'range'; r.min = 0; r.max = max; r.step = key === 'n' ? 1 : max / 100; r.value = obj[key];
    const show = () => { text.textContent = name + ' ' + (+obj[key].toFixed(2)); };
    show();
    r.oninput = () => { obj[key] = +r.value; show(); };
    row.append(text, r);
    body.appendChild(row);
  }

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
  button('清光所有怪', () => { if (alive()) monsters = []; });
  // 在法師旁邊掉幾堆不同大小的金幣，看樣子用
  button('旁邊掉金幣', () => {
    if (!alive()) return;
    for (const n of [4, 10, 30, 7, 18]) dropGold(player.x + rand(-90, 90), player.y + rand(-90, 90), n);
  });

  // ---------- 墜淵 ----------
  group('墜淵');
  button('走到墜落點旁', () => {
    if (!alive() || player.jump) return;
    player.x = world.pit.x + 160; player.y = world.pit.y + 60;
    explore(true);
  });
  button('直接下一層', () => { if (alive() && !player.jump) descend(); });

  button('走到水窪旁', () => {
    if (!alive() || player.jump) return;
    // 站在最近的水窪後面（先跳過腳邊這一個）
    const p = world.puddles.filter(q => dist(q, player) > 130).sort((a, b) => dist(a, player) - dist(b, player))[0];
    player.x = p.x - p.r * 0.8; player.y = p.y - p.r * 0.8;
    explore(true);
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
