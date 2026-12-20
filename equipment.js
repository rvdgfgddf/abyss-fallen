// =====================================================
//  裝備欄和背包：點背包裡的東西就穿上，點身上的東西就脫下放回背包
//  上面：十個部位，格子大小依部位不同；下面：10 × 4 的背包
//  打開時遊戲照常進行，法師會繼續打怪
// =====================================================
(function () {
  const BAG_COLS = 10, BAG_ROWS = 4;
  // 十個部位：box = [左, 上, 寬, 高]，單位是一個背包格；icon = 空格子裡淡淡的輪廓圖
  const SLOTS = [
    { id: 'gloves', name: '手套', box: [0.2, 4.7, 2, 2], icon: 'M15 41V26l-5-6 4-3 5 5V9h4v11h1V6h4v14h1V8h4v13h1v-9h4v20l-5 9z' },
    { id: 'helmet', name: '頭盔', box: [4, 0, 2, 2], icon: 'M9 39V23C9 13 15 7 24 7s15 6 15 16v16h-9V29h3v-5H15v5h3v10zM24 24v15' },
    { id: 'amulet', name: '護身符', box: [6.4, 0.6, 1, 1], icon: 'M11 6c0 13 5 19 13 23 8-4 13-10 13-23M24 29l6 6-6 8-6-8z' },
    { id: 'mainHand', name: '主手', box: [0.2, 0.3, 2, 4], icon: 'M39 6l-3 9-18 18-4-4L32 11zM11 27l10 10M15 33l-7 7' },
    { id: 'armor', name: '盔甲', box: [4, 2.2, 2, 3], icon: 'M16 8l-9 5 3 11 5-1v18h18V23l5 1 3-11-9-5c-2 4-4 5-8 5s-6-1-8-5zM24 13v28M15 30h18' },
    { id: 'offHand', name: '副手', box: [7.8, 0.3, 2, 4], icon: 'M24 6l15 5v12c0 9-6 15-15 19C15 38 9 32 9 23V11zM24 12v24M14 21h20' },
    { id: 'ring1', name: '戒指', box: [2.6, 5.4, 1, 1], icon: 'M24 17a12 12 0 1 0 .1 0zM24 21a8 8 0 1 0 .1 0zM19 12l5-6 5 6-5 5z' },
    { id: 'belt', name: '腰帶', box: [4, 5.4, 2, 1], icon: 'M4 19h14v10H4zM30 19h14v10H30zM17 16h14v16H17zM22 21h5v6h-5z' },
    { id: 'ring2', name: '戒指', box: [6.4, 5.4, 1, 1], icon: 'M24 17a12 12 0 1 0 .1 0zM24 21a8 8 0 1 0 .1 0zM19 12l5-6 5 6-5 5z' },
    { id: 'boots', name: '鞋子', box: [7.8, 4.7, 2, 2], icon: 'M15 7h13v19l10 6c3 2 3 4 3 8H15zM15 35h26M15 13h13' },
  ];

  const style = document.createElement('style');
  style.textContent = `
    #equipOpen { position: fixed; top: calc(10px + var(--safe-t)); right: calc(12px + var(--safe-r)); z-index: 5;
      padding: 9px 14px; font: bold 15px/1 "Songti TC", "STSong", "Noto Serif TC", "PMingLiU", serif; letter-spacing: 2px; color: #c2a36a; cursor: pointer;
      text-shadow: 0 -1px 0 #000; background: linear-gradient(#3b3530, #1d1916); border: 2px solid; border-radius: 0;
      border-color: #6a5f52 #1a1613 #0c0a08 #4e463c; box-shadow: 0 0 0 1px #000, 0 2px 8px rgba(0,0,0,0.8); }
    #equip { --u: min(34px, calc((100vw - 36px) / 10), calc((100vh - 116px) / 11)); /* 一個背包格的大小 */
      position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);
      z-index: 8; padding: 12px 17px 19px; font: bold 12px/1.2 "Songti TC", "STSong", "Noto Serif TC", "PMingLiU", serif; color: #a88c5c;
      background: #1a1613; box-shadow: 0 0 0 1px #000, 0 6px 34px #000; }
    #equip > canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
    #equip .head, #equip .body { position: relative; }
    #equip[hidden] { display: none; }
    #equip .head { display: flex; align-items: center; justify-content: space-between; height: 40px;
      font-size: 20px; letter-spacing: 8px; color: #b9955a; text-shadow: 0 -1px 0 #000, 0 1px 0 rgba(255,225,170,0.18); }
    #equip .close { width: 40px; height: 40px; margin-right: -12px; padding: 0; font: bold 24px/1 serif; color: #8f2a1c; text-shadow: 0 1px 0 #000;
      background: none; border: none; cursor: pointer; }
    #equip .doll { position: relative; width: calc(var(--u) * 10); height: calc(var(--u) * 6.95); }
    #equip .cell { box-sizing: border-box; position: absolute; display: flex; flex-direction: column; align-items: center;
      justify-content: center; }
    #equip .cell svg { width: calc(var(--u) * 1.35); height: calc(var(--u) * 1.35); flex: none; fill: rgba(0,0,0,0.38); fill-rule: evenodd; stroke: #070504;
      filter: drop-shadow(0 1px 0 rgba(190,158,108,0.7)); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
    #equip .cell span { color: #a0875a; white-space: nowrap; text-shadow: 0 -1px 0 #000, 0 1px 2px #000; }
    /* 一格高的小格子：名稱放在格子下面 */
    #equip .low svg { width: calc(var(--u) * 0.86); height: calc(var(--u) * 0.86); }
    #equip .low span { position: absolute; top: calc(100% + 6px); font-size: 11px; line-height: 1; }
    #equip .gold { margin-top: 8px; text-align: right; user-select: none; -webkit-user-select: none; font-size: 14px; letter-spacing: 2px; color: #a88c5c; text-shadow: 0 -1px 0 #000; }
    #equip .gold b { margin-left: 10px; font-weight: 600; color: #e8dcc0; letter-spacing: 0; }
    #equip .bagTitle { margin: 10px 0 6px; font-size: 14px; letter-spacing: 4px; color: #a88c5c; text-shadow: 0 -1px 0 #000, 0 1px 0 rgba(255,225,170,0.15); }
    #equip .bag { display: grid; grid-template-columns: repeat(${BAG_COLS}, var(--u)); grid-template-rows: repeat(${BAG_ROWS}, var(--u));
      width: max-content; }
    #equip .bag { position: relative; }
    /* 物品：圖示放在格子裡，滑過去有淡淡的光 */
    #equip .item { position: absolute; display: flex; align-items: center; justify-content: center; cursor: pointer; }
    #equip .item img { max-width: 90%; max-height: 92%; filter: drop-shadow(0 2px 2px #000); pointer-events: none; }
    #equip .item:hover { background: radial-gradient(rgba(190,140,70,0.22), rgba(190,140,70,0) 70%); }
    #equip .cell.full svg, #equip .cell.full span { visibility: hidden; }
    #equip .cell .item { inset: 0; }
    /* 寬螢幕：靠右邊，不要擋住法師 */
    @media (min-width: 700px) { #equip { left: auto; right: calc(16px + var(--safe-r)); transform: translateY(-50%); } }
    /* 手機橫向（很矮）：裝備在左、背包在右，格子才夠大 */
    @media (max-height: 430px) and (min-width: 560px) {
      #equip { --u: min(34px, calc((100vw - 66px - var(--safe-l) - var(--safe-r)) / 20), calc((100vh - 82px) / 7));
        left: 50%; right: auto !important; transform: translate(-50%, -50%); }
      #equip .body { display: flex; gap: 16px; }
      #equip .bagTitle { margin-top: 0; }
    }
  `;
  document.head.appendChild(style);

  const openButton = document.createElement('button');
  openButton.id = 'equipOpen';
  openButton.textContent = '裝備';
  document.body.appendChild(openButton);

  const panel = document.createElement('div');
  panel.id = 'equip';
  panel.hidden = true;
  const u = n => `calc(var(--u) * ${n})`;
  const cells = SLOTS.map(({ id, name, box: [x, y, w, h], icon }) =>
    `<div class="cell${h === 1 ? ' low' : ''}" data-slot="${id}" style="left:${u(x)};top:${u(y)};width:${u(w)};height:${u(h)}">`
    + `<svg viewBox="0 0 48 48"><path d="${icon}"/></svg><span>${name}</span></div>`).join('');
  panel.innerHTML = `<canvas></canvas><div class="head">裝備<button class="close" aria-label="關閉">×</button></div>
    <div class="body"><div class="doll">${cells}</div>
    <div><div class="bagTitle">背包</div><div class="bag">${'<div></div>'.repeat(BAG_COLS * BAG_ROWS)}</div><div class="gold">金幣<b>0</b></div></div></div>`;
  document.body.appendChild(panel);
  // 身上的金幣：撿到時（game.js 呼叫）和打開裝備欄時更新
  const goldText = panel.querySelector('.gold b');
  window.showGold = () => { goldText.textContent = (typeof gold === 'number' ? gold : 0).toLocaleString(); };

  if (DEV_MODE) { // 讓開右上角的開發者面板
    openButton.style.right = 'calc(232px + var(--safe-r))';
    document.getElementById('soundToggle').style.right = openButton.style.right;
    if (window.innerWidth >= 700) panel.style.right = 'calc(232px + var(--safe-r))';
  }

  // ---------- 背景：風化的石板、生鏽的鐵框、鑿進石頭的凹槽 ----------
  const TEX = 384; // 材質大小（像素），會無縫重複

  // 用「高低起伏 + 左上方打光」畫出粗糙的表面
  function makeSurface(seed, octaves, bump, shade) {
    const rng = makeRng(seed), h = new Float32Array(TEX * TEX);
    for (const [cells, amp] of octaves) {
      const g = Array.from({ length: cells * cells }, () => rng());
      for (let y = 0; y < TEX; y++) {
        const fy = y / TEX * cells, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), y1 = (y0 + 1) % cells;
        for (let x = 0; x < TEX; x++) {
          const fx = x / TEX * cells, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % cells;
          const a = g[y0 * cells + x0] * (1 - sx) + g[y0 * cells + x1] * sx;
          const b = g[y1 * cells + x0] * (1 - sx) + g[y1 * cells + x1] * sx;
          h[y * TEX + x] += (a * (1 - sy) + b * sy) * amp;
        }
      }
    }
    const cv = document.createElement('canvas');
    cv.width = cv.height = TEX;
    const c = cv.getContext('2d'), img = c.createImageData(TEX, TEX);
    for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) {
      const i = y * TEX + x, v = h[i];
      const slope = v - h[((y + TEX - 1) % TEX) * TEX + (x + TEX - 1) % TEX];
      const rgb = shade(v, 1 + slope * bump, rng());
      for (let k = 0; k < 3; k++) img.data[i * 4 + k] = rgb[k];
      img.data[i * 4 + 3] = 255;
    }
    c.putImageData(img, 0, 0);
    return cv;
  }

  let stone = null, iron = null;
  function makeTextures() {
    if (stone) return;
    // 石頭：灰褐色，低的地方積了污垢
    stone = makeSurface(71, [[4, 0.3], [9, 0.25], [22, 0.2], [60, 0.14], [150, 0.11]], 7, (v, l, n) => {
      const k = (20 + v * 41 + n * 6) * Math.max(0.35, l);
      return [k * 1.04, k * 0.94, k * 0.82];
    });
    // 鐵：冷灰色，混著一塊一塊的鏽
    iron = makeSurface(29, [[7, 0.35], [26, 0.25], [80, 0.22], [160, 0.18]], 5, (v, l, n) => {
      const k = (38 + v * 38 + n * 8) * Math.max(0.4, l), rust = clamp((v - 0.5) * 5, 0, 1);
      return [k * (0.98 + rust * 0.42), k * (0.94 - rust * 0.1), k * (0.9 - rust * 0.36)];
    });
  }

  function paint() {
    if (panel.hidden) return;
    makeTextures();
    const cv = panel.querySelector('canvas'), w = panel.offsetWidth, h = panel.offsetHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = w * dpr; cv.height = h * dpr;
    const c = cv.getContext('2d');
    c.scale(dpr, dpr);
    const rng = makeRng(5);
    const fillRect = (style, x, y, ww, hh) => { c.fillStyle = style; c.fillRect(x, y, ww, hh); };
    const line = (color, width, pts) => {
      c.strokeStyle = color; c.lineWidth = width;
      c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke();
    };

    // 石板
    fillRect(c.createPattern(stone, 'repeat'), 0, 0, w, h);
    // 裂縫：深色的縫，旁邊一條受光的邊
    for (const [x0, y0, a0, len] of [[w * 0.3, 8, 1.2, 60], [w - 8, h * 0.57, 2.9, 90], [8, h * 0.72, -0.5, 50], [w * 0.72, h - 8, -1.9, 55]]) {
      const pts = [[x0, y0]];
      let x = x0, y = y0, a = a0;
      for (let d = 0; d < len; d += 6) { a += (rng() - 0.5) * 1.1; x += Math.cos(a) * 6; y += Math.sin(a) * 6; pts.push([x, y]); }
      line('rgba(170,150,120,0.22)', 1, pts.map(([px, py]) => [px + 1, py + 1]));
      line('rgba(0,0,0,0.85)', 1.4, pts);
    }
    // 乾掉的血跡
    for (const [bx, by, r] of [[w * 0.93, h * 0.06, 46], [w * 0.05, h * 0.6, 40], [w * 0.62, h * 0.97, 52]]) {
      for (let i = 0; i < 16; i++) {
        const a = rng() * 6.28, d = rng() * r, s = 3 + rng() * 13 * (1 - d / r);
        c.fillStyle = `rgba(62,8,5,${0.1 + rng() * 0.16})`;
        c.beginPath(); c.ellipse(bx + Math.cos(a) * d, by + Math.sin(a) * d, s, s * 0.75, a, 0, 6.28); c.fill();
      }
    }
    // 上方像被火光照到，四周壓暗
    let g = c.createRadialGradient(w / 2, h * 0.28, 20, w / 2, h * 0.4, Math.max(w, h) * 0.72);
    g.addColorStop(0, 'rgba(190,110,45,0.13)'); g.addColorStop(0.45, 'rgba(0,0,0,0.12)'); g.addColorStop(1, 'rgba(0,0,0,0.72)');
    fillRect(g, 0, 0, w, h);

    // 鑿進石頭的凹槽
    const base = panel.getBoundingClientRect();
    const rectOf = el => { const r = el.getBoundingClientRect(); return [r.left - base.left, r.top - base.top, r.width, r.height]; };
    const recess = (x, y, ww, hh) => {
      // 外圈：一道舊銅邊，上暗下亮，看起來是凹下去的
      fillRect('#050403', x - 3, y - 3, ww + 6, hh + 6);
      line('#6f5733', 1.2, [[x - 2, y + hh + 2], [x + ww + 2, y + hh + 2], [x + ww + 2, y - 2]]);
      line('#38291a', 1.2, [[x - 2, y + hh + 2], [x - 2, y - 2], [x + ww + 2, y - 2]]);
      c.save();
      c.beginPath(); c.rect(x, y, ww, hh); c.clip();
      fillRect(c.createPattern(stone, 'repeat'), x, y, ww, hh);
      fillRect('rgba(4,3,3,0.66)', x, y, ww, hh);
      // 上緣和左緣的陰影
      const d = Math.min(16, hh * 0.45);
      let s = c.createLinearGradient(0, y, 0, y + d);
      s.addColorStop(0, 'rgba(0,0,0,0.9)'); s.addColorStop(1, 'rgba(0,0,0,0)'); fillRect(s, x, y, ww, d);
      s = c.createLinearGradient(x, 0, x + d * 0.7, 0);
      s.addColorStop(0, 'rgba(0,0,0,0.75)'); s.addColorStop(1, 'rgba(0,0,0,0)'); fillRect(s, x, y, d * 0.7, hh);
      c.restore();
    };
    for (const el of panel.querySelectorAll('.cell')) recess(...rectOf(el));
    // 背包：一大塊凹槽，裡面刻出格線
    const [bx, by, bw, bh] = rectOf(panel.querySelector('.bag'));
    recess(bx, by, bw, bh);
    for (let i = 1; i < BAG_COLS; i++) {
      const x = bx + bw * i / BAG_COLS;
      line('rgba(0,0,0,0.9)', 1.4, [[x, by], [x, by + bh]]); line('rgba(150,122,82,0.24)', 1, [[x + 1.2, by], [x + 1.2, by + bh]]);
    }
    for (let i = 1; i < BAG_ROWS; i++) {
      const y = by + bh * i / BAG_ROWS;
      line('rgba(0,0,0,0.9)', 1.4, [[bx, y], [bx + bw, y]]); line('rgba(150,122,82,0.24)', 1, [[bx, y + 1.2], [bx + bw, y + 1.2]]);
    }

    // 鐵框
    const F = 10, ironFill = c.createPattern(iron, 'repeat');
    c.fillStyle = ironFill;
    c.beginPath(); c.rect(0, 0, w, h); c.rect(F, F, w - F * 2, h - F * 2); c.fill('evenodd');
    const bevel = (x, y, ww, hh, light, dark) => {
      line(light, 1.5, [[x, y + hh], [x, y], [x + ww, y]]);
      line(dark, 1.5, [[x + ww, y], [x + ww, y + hh], [x, y + hh]]);
    };
    bevel(1, 1, w - 2, h - 2, 'rgba(190,172,145,0.45)', 'rgba(0,0,0,0.85)');
    bevel(F, F, w - F * 2, h - F * 2, 'rgba(0,0,0,0.95)', 'rgba(170,145,110,0.35)');
    g = c.createLinearGradient(0, F, 0, F + 12); // 框在石板上的影子
    g.addColorStop(0, 'rgba(0,0,0,0.75)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    fillRect(g, F, F, w - F * 2, 12);

    const rivet = (x, y, r) => {
      c.fillStyle = 'rgba(0,0,0,0.8)'; c.beginPath(); c.arc(x + 0.8, y + 1, r + 1, 0, 6.28); c.fill();
      const q = c.createRadialGradient(x - r * 0.4, y - r * 0.4, 0, x, y, r);
      q.addColorStop(0, '#a3937c'); q.addColorStop(0.5, '#574b3f'); q.addColorStop(1, '#1e1814');
      c.fillStyle = q; c.beginPath(); c.arc(x, y, r, 0, 6.28); c.fill();
    };
    const nx = Math.max(2, Math.round(w / 90)), ny = Math.max(2, Math.round(h / 90));
    for (let i = 1; i < nx; i++) { rivet(w * i / nx, F / 2, 2.4); rivet(w * i / nx, h - F / 2, 2.4); }
    for (let i = 1; i < ny; i++) { rivet(F / 2, h * i / ny, 2.4); rivet(w - F / 2, h * i / ny, 2.4); }
    // 四個角：尖角鐵片加大鉚釘
    for (const [cx, cy, dx, dy] of [[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]]) {
      const P = [[0, 0], [34, 0], [26, 11], [15, 15], [11, 26], [0, 34]].map(([x, y]) => [cx + x * dx, cy + y * dy]);
      const path = () => { c.beginPath(); P.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
      c.save(); c.shadowColor = '#000'; c.shadowBlur = 5; c.shadowOffsetY = 2 * dpr; c.fillStyle = ironFill; path(); c.fill(); c.restore();
      c.strokeStyle = 'rgba(0,0,0,0.9)'; c.lineWidth = 2; path(); c.stroke();
      c.strokeStyle = 'rgba(185,160,122,0.4)'; c.lineWidth = 1; path(); c.stroke();
      rivet(cx + 9 * dx, cy + 9 * dy, 4);
    }
  }
  window.addEventListener('resize', paint);

  // ---------- 物品：背包和身上 ----------
  const bagEl = panel.querySelector('.bag');
  const bagCells = (id, at) => { const [w, h] = ITEMS[id].size, out = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out.push(at + y * BAG_COLS + x); return out; };
  const fits = (id, at) => {
    const [w, h] = ITEMS[id].size, x = at % BAG_COLS, y = Math.floor(at / BAG_COLS);
    if (x + w > BAG_COLS || y + h > BAG_ROWS) return false;
    const used = new Set(gear.bag.flatMap(b => bagCells(b.id, b.at)));
    return bagCells(id, at).every(c => !used.has(c));
  };
  const freeSpot = id => { for (let at = 0; at < BAG_COLS * BAG_ROWS; at++) if (fits(id, at)) return at; return -1; };
  function itemEl(id, click) {
    const el = document.createElement('div');
    el.className = 'item';
    el.title = ITEMS[id].name;
    el.innerHTML = `<img src="assets/items/${id}.webp" alt="${ITEMS[id].name}">`;
    el.onclick = click;
    return el;
  }
  function showItems() {
    for (const el of panel.querySelectorAll('.item')) el.remove();
    for (const b of gear.bag) {
      const [w, h] = ITEMS[b.id].size, el = itemEl(b.id, () => wear(b));
      Object.assign(el.style, { left: u(b.at % BAG_COLS), top: u(Math.floor(b.at / BAG_COLS)), width: u(w), height: u(h) });
      bagEl.appendChild(el);
    }
    for (const cell of panel.querySelectorAll('.cell')) {
      const id = gear.worn[cell.dataset.slot];
      cell.classList.toggle('full', !!id);
      if (id) cell.appendChild(itemEl(id, () => takeOff(cell.dataset.slot)));
    }
  }
  // 穿上：從背包拿出來；那個部位原本有東西，就換回背包
  function wear(b) {
    const slot = ITEMS[b.id].slot, old = gear.worn[slot], bag = gear.bag;
    gear.bag = bag.filter(x => x !== b);
    if (old) {
      const at = fits(old, b.at) ? b.at : freeSpot(old);
      if (at < 0) { gear.bag = bag; return; } // 換下來的放不回背包：不換
      gear.bag.push({ id: old, at });
    }
    gear.worn[slot] = b.id;
    loadGearArt(b.id);
    changed();
  }
  // 脫下：放回背包空的地方（背包滿了就脫不下來）
  function takeOff(slot) {
    const id = gear.worn[slot], at = freeSpot(id);
    if (at < 0) return;
    delete gear.worn[slot];
    gear.bag.push({ id, at });
    changed();
  }
  function changed() {
    showItems();
    saveGame();
    // 剛打開遊戲、還在補算離開時間時不會存檔：至少把裝備寫進原本的存檔
    try {
      const data = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (data) { data.gear = gear; localStorage.setItem(SAVE_KEY, JSON.stringify(data)); }
    } catch (e) { /* 存不了就算了 */ }
  }
  showItems();

  const toggle = show => {
    const opening = show && panel.hidden;
    panel.hidden = !show; paint(); if (show) { showItems(); showGold(); }
    if (opening && typeof playSound === 'function') {
      // 打開時的聲音（關上不出聲）。剛打開遊戲的第一下點擊，聲音才開始下載：等它載好（0.6 秒內）再補播
      const t0 = performance.now(), play = () => { if (!panel.hidden && performance.now() - t0 < 600) playSound('bagopen', player.x, player.y, SOUND.equip); };
      if (sound.buffers.bagopen) play(); else if (sound.files.bagopen) sound.files.bagopen.then(play);
    }
  };
  openButton.onclick = () => toggle(panel.hidden);
  panel.querySelector('.close').onclick = () => toggle(false);
  window.addEventListener('keydown', e => { if (e.key === 'Escape') toggle(false); });
  // 點裝備欄以外的地方也會關掉（點裝備欄裡面不會，因為裡面的點擊不會傳出來）
  let closedAt = -1e9;
  window.addEventListener('pointerdown', () => { if (!panel.hidden) { toggle(false); closedAt = performance.now(); } });
  // 點畫面中間的法師也能打開裝備欄（點一下就好，拖動或兩指縮放不算）
  canvas.addEventListener('click', e => {
    if (!panel.hidden || performance.now() - closedAt < 500 || entering || fallPaused() || replaying || gameOver) return; // 剛剛那一下是用來關掉的，就不要又打開
    const q = toScreen(player.x, player.y), s = camT.s;
    const dx = e.clientX - (q.sx * s + camT.ox), dy = e.clientY - (q.sy * s + camT.oy); // 法師腳底到點的地方
    if (Math.abs(dx) < 24 * s && dy > -92 * s && dy < 10 * s) toggle(true);
  });
  // 點裝備欄不要觸發遊戲的「點一下重來 / 跳過回放」
  for (const el of [openButton, panel]) el.addEventListener('pointerdown', e => e.stopPropagation());
})();
