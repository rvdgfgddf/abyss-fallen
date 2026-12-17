// =====================================================
//  手機測速（開發者面板的按鈕，網址加上 ?dev=1 才有）
//  先量平常玩的順暢度，再把畫面停住，一次關掉一層，看哪一層最花時間
// =====================================================
const SPEED_TEST = { play: 5, each: 1.3, running: false };

// 可以單獨關掉的畫面（面板上的開關和測速都用這份名單）
const LAYERS = ['地板', '泥土青苔', '四周暗角', '長影子', '光照', '迷霧', '水窪', '地上的骨頭', '落葉枯枝', '草、蕨類、墓碑', '怪物', '文字和血球'];
const layersOff = new Set(); // 現在關掉的
if (DEV_MODE) {
  const guard = (name, f) => (...args) => { if (!layersOff.has(name)) f(...args); };
  drawGround = guard('地板', drawGround);
  drawDecals = guard('泥土青苔', drawDecals);
  drawVignette = guard('四周暗角', drawVignette);
  drawCastShadows = guard('長影子', drawCastShadows);
  drawLightMap = guard('光照', drawLightMap);
  drawFog = guard('迷霧', drawFog);
  drawPuddles = guard('水窪', drawPuddles);
  drawBoneGround = guard('地上的骨頭', drawBoneGround);
  drawMonster = guard('怪物', drawMonster);
  drawHud = guard('文字和血球', drawHud);
  const prop = drawProp;
  const groupOf = { stick: '落葉枯枝', fern: '草、蕨類、墓碑', grass: '草、蕨類、墓碑', grave: '草、蕨類、墓碑' };
  drawProp = (p, s, visible) => { if (!layersOff.has(groupOf[p.type])) prop(p, s, visible); };
}

// 量幾秒鐘，回傳每一格隔多久（毫秒）
function measureFrames(seconds) {
  return new Promise(done => {
    const gaps = [];
    let last = 0, first = 0;
    const step = now => {
      if (last) gaps.push(now - last); else first = now;
      last = now;
      if (now - first < seconds * 1000) requestAnimationFrame(step); else done(gaps);
    };
    requestAnimationFrame(step);
  });
}
const average = list => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
// 去掉最慢的兩成再平均，偶爾頓一下才不會影響結果
const steady = list => average(list.slice().sort((a, b) => a - b).slice(0, Math.ceil(list.length * 0.8)));

async function runSpeedTest(show) {
  if (SPEED_TEST.running || document.hidden || replaying || gameOver || intro) { show('現在不能測：請等法師正常走動時再按'); return; }
  SPEED_TEST.running = true;
  const wasAuto = sharpness.auto;
  sharpness.auto = false; // 測速會故意多畫，不能當成手機變慢
  const realDraw = draw, realTick = tick, realRain = updateRain, wasMax = maxDpr, wasOff = [...layersOff];
  layersOff.clear(); // 測速時全部打開，從完整的畫面開始比
  const weather = { on: rain.on, left: rain.left, amount: rain.amount, wet: rain.wet };
  const lines = [], timer = { draw: 0, tick: 0, n: 0 };
  try {
    // 1. 平常玩
    show('測速中，請不要碰畫面（1／2）…');
    draw = () => { const t = performance.now(); realDraw(); timer.draw += performance.now() - t; timer.n++; };
    tick = () => { const t = performance.now(); realTick(); timer.tick += performance.now() - t; };
    const play = await measureFrames(SPEED_TEST.play), slow = play.filter(g => g > 25).length;
    lines.push(`平常玩：每秒 ${(1000 / average(play)).toFixed(0)} 張，最慢一格 ${Math.max(...play).toFixed(0)} 毫秒，慢的 ${(slow / play.length * 100).toFixed(0)}%`);
    lines.push(`程式：畫面 ${(timer.draw / timer.n).toFixed(1)}，遊戲 ${(timer.tick / timer.n).toFixed(1)} 毫秒`);
    lines.push(`螢幕 ${W}×${H}×${DPR}（手機本身 ${window.devicePixelRatio}），怪 ${monsters.length}，雨 ${weather.amount.toFixed(1)}，骨頭圖 ${boneGround.live.length}`);

    // 2. 畫面停住。太快的手機每格多畫幾次，才量得出差別
    show('測速中，請不要碰畫面（2／2）…');
    tick = () => { lastTick = Date.now(); };
    updateRain = () => {};
    rain.amount = 0; rain.wet = 0; rain.flash = 0;
    const sink = document.createElement('canvas').getContext('2d');
    let reps = 1;
    draw = () => {
      for (let i = 0; i < reps; i++) {
        realDraw();
        if (reps > 1) sink.drawImage(canvas, 0, 0, 2, 2); // 每次都真的畫完，瀏覽器不能偷懶跳過
      }
    };
    while (reps < 32 && steady(await measureFrames(0.5)) < 30) reps *= 2;
    const cost = async () => steady((await measureFrames(SPEED_TEST.each)).slice(2)) / reps;
    let base = await cost();
    lines.push(`地板：${GROUND.tiles ? '新' : '舊'}畫法，畫一張 ${base.toFixed(1)} 毫秒（每格畫 ${reps} 次）`, '', '關掉之後省多少毫秒：');
    const results = [];
    const compare = async (name, off) => { // 前後各量一次原本的，避免手機變熱影響結果
      const undo = off();
      let v;
      try { v = await cost(); } finally { undo(); }
      const after = await cost();
      results.push([name, (base + after) / 2 - v]);
      base = after;
    };
    for (const name of LAYERS) await compare(name, () => { layersOff.add(name); return () => layersOff.delete(name); });
    await compare('地板換成' + (GROUND.tiles ? '舊' : '新') + '畫法', () => { GROUND.tiles = !GROUND.tiles; return () => { GROUND.tiles = !GROUND.tiles; }; });
    if (DPR > 1) await compare('細緻度降到 1', () => { maxDpr = 1; resize(); return () => { maxDpr = wasMax; resize(); }; });
    await compare('加上下雨', () => { rain.amount = rain.wet = 1; return () => { rain.amount = rain.wet = 0; }; });
    const wet = results.pop()[1];
    results.sort((a, b) => b[1] - a[1]);
    for (const [name, v] of results) lines.push(`${name}　${v.toFixed(1)}`);
    lines.push('', `下雨時多花　${(-wet).toFixed(1)}`);
  } catch (e) {
    lines.push('測速出錯：' + e.message);
  } finally {
    draw = realDraw; tick = realTick; updateRain = realRain;
    Object.assign(rain, weather);
    lastTick = Date.now();
    maxDpr = wasMax;
    sharpness.auto = wasAuto;
    resize();
    for (const name of wasOff) layersOff.add(name);
    SPEED_TEST.running = false;
  }
  show(lines.join('\n') + '\n\n請截圖給我。點一下關閉', true);
  return lines;
}

// =====================================================
//  畫質比較：每支手機都畫同一張地圖的同一塊石碑，放大來看，並列出顏色和清晰度的數字
//  兩支手機的數字一樣，但看起來不同 → 是螢幕的顯色不同；數字不一樣 → 是瀏覽器畫得不同
// =====================================================
function compareQuality() {
  saveGame();
  const myZoom = viewZoom();
  saving = false; tick = () => {}; updateRain = () => {}; // 畫面停住，也不存檔；關掉時整頁重新整理
  sharpness.auto = false;
  const realDraw = draw, random = Math.random, clock = performance.now;
  draw = () => {};
  Math.random = () => 0.5;
  performance.now = () => 100000; // 草停在同一個姿勢
  const dpr = DPR, lines = [], shots = [], cw = 120, ch = 84;
  try {
    reset();
    world = buildWorld(MAP_SIZE, 828202760);
    monsters = []; explored.fill(1); exploredDirty = true; shake = 0; backlog = 0;
    Object.assign(rain, { amount: 0, wet: 0, flash: 0 });
    userZoom = myZoom;
    const mid = { x: MAP_SIZE / 2, y: MAP_SIZE / 2 };
    const stone = world.graves.slice().sort((a, b) => dist(a, mid) - dist(b, mid))[0];
    player.x = stone.x - 10; player.y = stone.y + 70;
    for (const sharp of [false, true]) {
      SHARP.on = sharp;
      realDraw(); SHARP.still = 0; SHARP.budget = 1e6;
      for (let i = 0; i < 4; i++) realDraw(); // 多畫幾次，等圖準備好
      const s = toScreen(stone.x, stone.y), x = camT.ox + s.sx * camT.s - cw / 2, y = camT.oy + s.sy * camT.s - ch * 0.8;
      const c = document.createElement('canvas');
      c.width = cw * 3; c.height = ch * 3;
      const g = c.getContext('2d');
      g.drawImage(canvas, x * dpr, y * dpr, cw * dpr, ch * dpr, 0, 0, c.width, c.height);
      const d = g.getImageData(0, 0, c.width, c.height).data, sum = [0, 0, 0];
      let edge = 0;
      for (let i = 0; i < d.length; i += 4) {
        for (let j = 0; j < 3; j++) sum[j] += d[i + j];
        if (i % (c.width * 4)) edge += Math.abs(d[i + 1] - d[i - 3]);
      }
      const n = d.length / 4;
      lines.push(`${sharp ? '下：清晰版' : '上：一般'}　顏色 ${sum.map(v => (v / n).toFixed(1)).join(', ')}　清晰 ${(edge / n).toFixed(2)}`);
      shots.push(c);
    }
  } finally {
    Math.random = random; performance.now = clock;
  }
  const swatches = ['#6a7a3a', '#8a5a30', '#4a5468', '#c87830', '#a01010', '#1c3fb0'];
  const wide = matchMedia('(color-gamut: p3)').matches;
  const box = document.createElement('div');
  box.id = 'quality';
  box.style.cssText = 'position:fixed;inset:0;z-index:20;background:#000;color:#f0dcb0;overflow:auto;box-sizing:border-box;'
    + 'padding:calc(6px + var(--safe-t)) calc(6px + var(--safe-r)) calc(6px + var(--safe-b)) calc(6px + var(--safe-l));font:13px/1.5 "PingFang TC","Microsoft JhengHei",sans-serif';
  for (const c of shots) { c.style.cssText = 'position:static;display:block;width:100%;max-width:480px;margin-bottom:6px'; box.appendChild(c); }
  const row = document.createElement('div');
  row.style.cssText = 'display:flex;height:34px;max-width:480px';
  for (const color of swatches) { const i = document.createElement('i'); i.style.cssText = `flex:1;background:${color}`; row.appendChild(i); }
  box.appendChild(row);
  const text = document.createElement('div');
  text.style.whiteSpace = 'pre-wrap';
  text.textContent = `${lines.join('\n')}\n你平常的縮放 ${myZoom.toFixed(2)}　細緻度 ${dpr}（手機 ${window.devicePixelRatio}）　廣色域 ${wide ? '有' : '沒有'}\n請截圖給我。點一下關閉`;
  box.appendChild(text);
  box.addEventListener('pointerdown', e => e.stopPropagation());
  box.onclick = () => location.reload();
  document.body.appendChild(box);
  return lines;
}

// =====================================================
//  畫面檢查：在遊戲畫面和一張新的畫布上，各畫一組 1 像素寬的黑白細條紋
//  畫面真的有 3 倍細，條紋會一條一條分得清楚；被當成低解析度顯示，就會糊成一片灰
// =====================================================
let screenCheck = null;
function stripes(g, x, y, w, h, step) {
  g.fillStyle = '#fff'; g.fillRect(x, y, w, h);
  g.fillStyle = '#000';
  for (let i = 0; i < w; i += step * 2) g.fillRect(x + i, y, step, h);
}
function toggleScreenCheck() {
  if (screenCheck) { screenCheck.box.remove(); screenCheck = null; return; }
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:0;right:0;top:calc(40% + 64px);z-index:20;pointer-events:none;color:#fff;'
    + 'font:bold 13px/1.4 Arial,"PingFang TC",sans-serif;text-shadow:0 0 3px #000,0 0 3px #000;padding:0 8px';
  const fresh = document.createElement('canvas');
  box.appendChild(fresh);
  const text = document.createElement('div');
  box.appendChild(text);
  document.body.appendChild(box);
  screenCheck = { box, fresh, text };
}
// 每畫完一張遊戲畫面呼叫
function drawScreenCheck() {
  if (!screenCheck) return;
  const dpr = window.devicePixelRatio || 1, w = Math.round(W * 0.9), r = canvas.getBoundingClientRect(), vv = window.visualViewport;
  // 1. 遊戲畫面上（畫面 40% 高的地方）：左邊 1 像素、右邊 2 像素的條紋
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  const y = Math.round(H * 0.4 * DPR), h = Math.round(24 * DPR), half = Math.round(W * DPR / 2);
  stripes(ctx, 0, y, half, h, 1);
  stripes(ctx, half, y, half, h, 2);
  // 2. 新的畫布：照手機的螢幕像素建立
  const f = screenCheck.fresh;
  if (f.width !== Math.round(w * dpr)) {
    f.width = Math.round(w * dpr); f.height = Math.round(24 * dpr);
    f.style.cssText = `position:static;display:block;width:${w}px;height:24px;margin:8px 0`;
    const g = f.getContext('2d');
    stripes(g, 0, 0, f.width / 2, f.height, 1);
    stripes(g, f.width / 2, 0, f.width / 2, f.height, 2);
  }
  screenCheck.text.textContent = `上面那條是遊戲畫面，下面這條是新的畫布\n左半 1 像素、右半 2 像素的條紋，請截圖給我\n`
    + `手機 ${dpr}　細緻度 ${DPR}　畫布 ${canvas.width}×${canvas.height}　顯示 ${r.width.toFixed(1)}×${r.height.toFixed(1)}\n`
    + `視窗 ${innerWidth}×${innerHeight}　螢幕 ${screen.width}×${screen.height}　縮放 ${vv ? vv.scale.toFixed(3) : '-'}　寬 ${vv ? vv.width.toFixed(1) : '-'}`;
}
