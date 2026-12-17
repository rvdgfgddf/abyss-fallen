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
