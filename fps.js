// =====================================================
//  左上角的 FPS：每秒畫了幾張，和這一秒裡最慢的一張花了多久
//  網址加上 ?fps=1 才會出現。開發模式 ?dev=1 一開始藏起來，在開發面板按「FPS」才顯示
// =====================================================
(function () {
  const old = location.pathname.includes('/v18/'); // 舊版只用來比較，一律顯示
  if (!old && !/[?&](fps|dev)=1/.test(location.search)) return;
  const box = document.createElement('div');
  box.id = 'fps';
  box.style.cssText = 'position:fixed;z-index:6;pointer-events:none;top:calc(84px + var(--safe-t));left:calc(12px + var(--safe-l));'
    + 'font:bold 20px/1.3 Arial,"PingFang TC","Microsoft JhengHei",sans-serif;text-shadow:0 0 4px #000,0 0 4px #000;white-space:pre';
  if (!old && !/[?&]fps=1/.test(location.search)) box.style.display = 'none';
  document.body.appendChild(box);
  // 版本和畫布的細緻度，截圖時才知道當時是什麼狀況
  const src = (document.querySelector('script[src*="game.js"]') || {}).src || '', ver = (src.match(/v=(\d+)/) || [])[1];
  let start = 0, last = 0, frames = 0, worst = 0;
  function step(now) {
    requestAnimationFrame(step);
    if (!last || now - last > 2000) { start = last = now; frames = worst = 0; return; } // 剛打開，或剛從別的分頁回來
    frames++;
    worst = Math.max(worst, now - last);
    last = now;
    if (now - start < 1000) return;
    const fps = Math.round(frames * 1000 / (now - start));
    box.textContent = `${old ? '舊版　' : ''}FPS ${fps}\n最慢 ${Math.round(worst)} 毫秒` + (old ? '' : `\n第 ${ver} 版　細緻度 ${DPR}`)
      + (SHARP.on && SHARP.done < SHARP.total ? `\n清晰圖載入中 ${SHARP.done}/${SHARP.total}` : '');
    box.style.color = fps >= 50 ? '#7fd66a' : fps >= 30 ? '#f0c040' : '#ff5a40'; // 綠 = 順，黃 = 普通，紅 = 卡
    start = now; frames = worst = 0;
  }
  requestAnimationFrame(step);
})();
