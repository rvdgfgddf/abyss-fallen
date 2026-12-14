// =====================================================
//  墜淵者 — 最簡單版本
//  一張地圖、法師自動放火球、怪物從四面八方慢慢過來
// =====================================================

// ---------- 可調整的數值（想改手感就改這裡） ----------
const CONFIG = {
  mapTiles: 30,            // 地圖大小（格數，正方形）
  tile: 64,                // 每格大小（世界單位）

  playerSpeed: 120,        // 法師走路速度
  playerHp: 100,
  playerMana: 100,         // 魔力上限
  manaRegen: 10,           // 每秒自動回復多少魔力（越大越好打）
  fireballCost: 15,        // 放一次火球要花多少魔力

  castRange: 260,          // 火球施法距離：怪在這範圍內才放火球，太遠就走過去
  castCooldown: 0.9,       // 每幾秒放一次火球
  fireballSpeed: 380,
  fireballDamage: 20,
  fireballRadius: 50,      // 爆炸範圍

  monsterHp: 40,
  monsterSpeed: 45,        // 怪物走路速度（慢）
  monsterDamage: 8,        // 碰到法師每次造成的傷害
  monsterHitCooldown: 1.0,

  spawnIntervalStart: 3.0, // 一開始每 3 秒出一隻
  spawnIntervalMin: 0.8,   // 最快每 0.8 秒出一隻
  spawnSpeedup: 0.02,      // 每出一隻，間隔縮短多少秒
  spawnDistance: 520,      // 怪物在法師周圍多遠的地方出生
};

// ---------- 畫布 ----------
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const hud = document.getElementById('hud');
let W = 0, H = 0, DPR = 1;

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = W * DPR;
  canvas.height = H * DPR;
}
window.addEventListener('resize', resize);
resize();

// ---------- 等角（45 度俯視）座標換算 ----------
// 遊戲邏輯都在平面世界座標 (x, y)，畫的時候轉成斜 45 度
function toScreen(x, y) {
  return { sx: x - y, sy: (x + y) / 2 };
}

// ---------- 地圖 ----------
const MAP_SIZE = CONFIG.mapTiles * CONFIG.tile;
// 每格隨機一點明暗，讓地板不會太單調
const tileShade = [];
for (let i = 0; i < CONFIG.mapTiles * CONFIG.mapTiles; i++) {
  tileShade.push(Math.random());
}

// ---------- 遊戲狀態 ----------
let player, monsters, fireballs, particles, texts;
let spawnTimer, spawnInterval, kills, time, gameOver;

function reset() {
  player = {
    x: MAP_SIZE / 2, y: MAP_SIZE / 2,
    hp: CONFIG.playerHp, mana: CONFIG.playerMana, castTimer: 0, facing: 0, walking: false, hurtFlash: 0,
  };
  monsters = [];
  fireballs = [];
  particles = [];
  texts = [];
  spawnTimer = 1.5;
  spawnInterval = CONFIG.spawnIntervalStart;
  kills = 0;
  time = 0;
  gameOver = false;
}
reset();

// 遊戲結束後點一下重來
window.addEventListener('pointerdown', () => { if (gameOver) reset(); });

// ---------- 怪物生成：從法師四周隨機方向出現 ----------
function spawnMonster() {
  const angle = Math.random() * Math.PI * 2;
  let x = player.x + Math.cos(angle) * CONFIG.spawnDistance;
  let y = player.y + Math.sin(angle) * CONFIG.spawnDistance;
  x = clamp(x, 20, MAP_SIZE - 20);
  y = clamp(y, 20, MAP_SIZE - 20);
  monsters.push({
    x, y, hp: CONFIG.monsterHp, maxHp: CONFIG.monsterHp,
    hitTimer: 0, flash: 0, wobble: Math.random() * 10,
  });
}

// ---------- 主迴圈 ----------
let last = performance.now();
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (!gameOver) update(dt);
  updateEffects(dt);
  draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

function update(dt) {
  time += dt;

  // 生怪
  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    spawnMonster();
    spawnInterval = Math.max(CONFIG.spawnIntervalMin, spawnInterval - CONFIG.spawnSpeedup);
    spawnTimer = spawnInterval;
  }

  // 法師 AI：找最近的怪
  const target = nearestMonster();
  player.castTimer -= dt;
  player.walking = false;
  // 魔力慢慢回復
  player.mana = Math.min(CONFIG.playerMana, player.mana + CONFIG.manaRegen * dt);
  if (target) {
    const d = dist(player, target);
    player.facing = Math.atan2(target.y - player.y, target.x - player.x);
    if (d > CONFIG.castRange) {
      // 太遠：走過去
      player.x += Math.cos(player.facing) * CONFIG.playerSpeed * dt;
      player.y += Math.sin(player.facing) * CONFIG.playerSpeed * dt;
      player.walking = true;
    } else if (player.castTimer <= 0 && player.mana >= CONFIG.fireballCost) {
      // 魔力夠才放火球，不夠就站著等魔力回來
      castFireball(target);
      player.mana -= CONFIG.fireballCost;
      player.castTimer = CONFIG.castCooldown;
    }
  }
  player.x = clamp(player.x, 10, MAP_SIZE - 10);
  player.y = clamp(player.y, 10, MAP_SIZE - 10);
  player.hurtFlash = Math.max(0, player.hurtFlash - dt);

  // 怪物：朝法師走，碰到就打
  for (const m of monsters) {
    const a = Math.atan2(player.y - m.y, player.x - m.x);
    const d = dist(player, m);
    m.hitTimer -= dt;
    m.flash = Math.max(0, m.flash - dt);
    if (d > 26) {
      m.x += Math.cos(a) * CONFIG.monsterSpeed * dt;
      m.y += Math.sin(a) * CONFIG.monsterSpeed * dt;
    } else if (m.hitTimer <= 0) {
      player.hp -= CONFIG.monsterDamage;
      player.hurtFlash = 0.2;
      m.hitTimer = CONFIG.monsterHitCooldown;
      addText(player.x, player.y, '-' + CONFIG.monsterDamage, '#ff5544');
      if (player.hp <= 0) { player.hp = 0; gameOver = true; }
    }
  }
  // 怪物之間互相推開，不要疊在一起
  for (let i = 0; i < monsters.length; i++) {
    for (let j = i + 1; j < monsters.length; j++) {
      const a = monsters[i], b = monsters[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.01;
      if (d < 28) {
        const push = (28 - d) / 2;
        a.x -= dx / d * push; a.y -= dy / d * push;
        b.x += dx / d * push; b.y += dy / d * push;
      }
    }
  }

  // 火球飛行
  for (const f of fireballs) {
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.life -= dt;
    // 尾焰
    particles.push(makeParticle(f.x, f.y, 0.35, '#ff9a2e', 30));
    // 撞到怪就爆炸
    for (const m of monsters) {
      if (dist(f, m) < 22) { explode(f); f.life = 0; break; }
    }
    if (f.life <= 0 && !f.exploded) explode(f);
  }
  fireballs = fireballs.filter(f => f.life > 0);

  // 清掉死掉的怪
  monsters = monsters.filter(m => {
    if (m.hp > 0) return true;
    kills++;
    for (let i = 0; i < 14; i++) particles.push(makeParticle(m.x, m.y, 0.6, '#6a1010', 90));
    return false;
  });
}

function castFireball(target) {
  const a = Math.atan2(target.y - player.y, target.x - player.x);
  fireballs.push({
    x: player.x + Math.cos(a) * 18,
    y: player.y + Math.sin(a) * 18,
    vx: Math.cos(a) * CONFIG.fireballSpeed,
    vy: Math.sin(a) * CONFIG.fireballSpeed,
    life: CONFIG.castRange / CONFIG.fireballSpeed + 0.3,
    exploded: false,
  });
}

function explode(f) {
  f.exploded = true;
  for (const m of monsters) {
    if (dist(f, m) <= CONFIG.fireballRadius) {
      m.hp -= CONFIG.fireballDamage;
      m.flash = 0.12;
      addText(m.x, m.y, CONFIG.fireballDamage, '#ffd27a');
    }
  }
  for (let i = 0; i < 22; i++) {
    const c = ['#ffdd66', '#ff8a1e', '#ff4a12'][i % 3];
    particles.push(makeParticle(f.x, f.y, 0.5, c, 160));
  }
}

// ---------- 特效（粒子、傷害數字） ----------
function makeParticle(x, y, life, color, spread) {
  const a = Math.random() * Math.PI * 2;
  const s = Math.random() * spread;
  return { x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, maxLife: life, color, z: 10 + Math.random() * 10 };
}
function addText(x, y, txt, color) {
  texts.push({ x, y, txt: String(txt), color, life: 0.8, z: 30 });
}
function updateEffects(dt) {
  for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; p.vx *= 0.92; p.vy *= 0.92; }
  particles = particles.filter(p => p.life > 0);
  for (const t of texts) { t.z += 40 * dt; t.life -= dt; }
  texts = texts.filter(t => t.life > 0);
}

// ---------- 繪圖 ----------
function draw() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = '#0b0806';
  ctx.fillRect(0, 0, W, H);

  // 鏡頭跟著法師
  const cam = toScreen(player.x, player.y);
  const zoom = Math.min(W, H) < 600 ? 0.8 : 1;
  ctx.setTransform(DPR * zoom, 0, 0, DPR * zoom, DPR * (W / 2 - cam.sx * zoom), DPR * (H / 2 - cam.sy * zoom));

  drawMap(cam, zoom);

  // 地上的光（火球照亮地板）
  ctx.globalCompositeOperation = 'lighter';
  for (const f of fireballs) drawGlow(f.x, f.y, 90, 'rgba(255,120,30,0.25)');
  drawGlow(player.x, player.y, 140, 'rgba(255,150,70,0.10)');
  ctx.globalCompositeOperation = 'source-over';

  // 角色和怪依照前後順序畫（越下面越晚畫）
  const things = [
    ...monsters.map(m => ({ k: m.x + m.y, draw: () => drawMonster(m) })),
    { k: player.x + player.y, draw: drawPlayer },
  ];
  things.sort((a, b) => a.k - b.k);
  for (const t of things) t.draw();

  // 火球與粒子
  ctx.globalCompositeOperation = 'lighter';
  for (const p of particles) {
    const s = toScreen(p.x, p.y);
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(s.sx, s.sy - p.z, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of fireballs) {
    const s = toScreen(f.x, f.y);
    drawGlowScreen(s.sx, s.sy - 18, 22, 'rgba(255,170,60,0.8)');
    ctx.fillStyle = '#fff2c0';
    ctx.beginPath(); ctx.arc(s.sx, s.sy - 18, 5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';

  // 傷害數字
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'center';
  for (const t of texts) {
    const s = toScreen(t.x, t.y);
    ctx.globalAlpha = Math.min(1, t.life * 2);
    ctx.fillStyle = '#000';
    ctx.fillText(t.txt, s.sx + 1, s.sy - 30 - t.z + 1);
    ctx.fillStyle = t.color;
    ctx.fillText(t.txt, s.sx, s.sy - 30 - t.z);
  }
  ctx.globalAlpha = 1;

  // 四周暗角，營造陰暗氣氛
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.7);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.85)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  if (player.hurtFlash > 0) {
    ctx.fillStyle = `rgba(150,0,0,${player.hurtFlash})`;
    ctx.fillRect(0, 0, W, H);
  }

  drawHud();
}

function drawMap(cam, zoom) {
  const T = CONFIG.tile;
  // 只畫畫面附近的格子
  const range = Math.ceil(Math.max(W, H) / zoom / T) + 2;
  const cx = Math.floor(player.x / T), cy = Math.floor(player.y / T);
  for (let ty = cy - range; ty <= cy + range; ty++) {
    for (let tx = cx - range; tx <= cx + range; tx++) {
      if (tx < 0 || ty < 0 || tx >= CONFIG.mapTiles || ty >= CONFIG.mapTiles) continue;
      const shade = tileShade[ty * CONFIG.mapTiles + tx];
      const p1 = toScreen(tx * T, ty * T);
      const p2 = toScreen((tx + 1) * T, ty * T);
      const p3 = toScreen((tx + 1) * T, (ty + 1) * T);
      const p4 = toScreen(tx * T, (ty + 1) * T);
      const base = 34 + Math.floor(shade * 14);
      ctx.fillStyle = `rgb(${base + 6},${base},${base - 6})`;
      ctx.beginPath();
      ctx.moveTo(p1.sx, p1.sy); ctx.lineTo(p2.sx, p2.sy);
      ctx.lineTo(p3.sx, p3.sy); ctx.lineTo(p4.sx, p4.sy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // 偶爾一點裂縫/血跡
      if (shade > 0.93) {
        const c = toScreen(tx * T + T / 2, ty * T + T / 2);
        ctx.fillStyle = 'rgba(90,10,10,0.5)';
        ctx.beginPath(); ctx.ellipse(c.sx, c.sy, 14, 6, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  // 地圖邊界
  const e1 = toScreen(0, 0), e2 = toScreen(MAP_SIZE, 0), e3 = toScreen(MAP_SIZE, MAP_SIZE), e4 = toScreen(0, MAP_SIZE);
  ctx.strokeStyle = '#5a3a1a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(e1.sx, e1.sy); ctx.lineTo(e2.sx, e2.sy); ctx.lineTo(e3.sx, e3.sy); ctx.lineTo(e4.sx, e4.sy);
  ctx.closePath(); ctx.stroke();
}

function drawShadow(x, y, r) {
  const s = toScreen(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath(); ctx.ellipse(s.sx, s.sy, r, r / 2, 0, 0, Math.PI * 2); ctx.fill();
}

function drawPlayer() {
  const s = toScreen(player.x, player.y);
  const bob = player.walking ? Math.sin(time * 12) * 2 : 0;
  drawShadow(player.x, player.y, 16);
  // 長袍
  ctx.fillStyle = '#2a1840';
  ctx.beginPath();
  ctx.moveTo(s.sx - 12, s.sy - 2);
  ctx.lineTo(s.sx + 12, s.sy - 2);
  ctx.lineTo(s.sx + 7, s.sy - 30 + bob);
  ctx.lineTo(s.sx - 7, s.sy - 30 + bob);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#c9a05a'; ctx.lineWidth = 1.5; ctx.stroke();
  // 頭（兜帽）
  ctx.fillStyle = '#1a0f28';
  ctx.beginPath(); ctx.arc(s.sx, s.sy - 36 + bob, 8, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c9a05a'; ctx.stroke();
  // 法杖：指向面對方向
  const f = toScreen(Math.cos(player.facing), Math.sin(player.facing));
  const len = Math.hypot(f.sx, f.sy) || 1;
  const hx = s.sx + (f.sx / len) * 14, hy = s.sy - 22 + bob + (f.sy / len) * 6;
  ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(hx, hy + 10); ctx.lineTo(hx, hy - 16); ctx.stroke();
  ctx.globalCompositeOperation = 'lighter';
  drawGlowScreen(hx, hy - 18, 12, 'rgba(255,140,40,0.9)');
  ctx.globalCompositeOperation = 'source-over';
}

function drawMonster(m) {
  const s = toScreen(m.x, m.y);
  const bob = Math.sin(time * 6 + m.wobble) * 2;
  drawShadow(m.x, m.y, 14);
  // 身體（腐屍般的灰綠色）
  ctx.fillStyle = m.flash > 0 ? '#ffffff' : '#3d4a32';
  ctx.beginPath();
  ctx.ellipse(s.sx, s.sy - 16 + bob, 11, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1a2014'; ctx.lineWidth = 2; ctx.stroke();
  // 紅眼
  ctx.fillStyle = '#ff2a1a';
  ctx.fillRect(s.sx - 5, s.sy - 24 + bob, 3, 3);
  ctx.fillRect(s.sx + 2, s.sy - 24 + bob, 3, 3);
  // 血條
  const w = 26;
  ctx.fillStyle = '#000';
  ctx.fillRect(s.sx - w / 2, s.sy - 42, w, 4);
  ctx.fillStyle = '#b01818';
  ctx.fillRect(s.sx - w / 2, s.sy - 42, w * Math.max(0, m.hp / m.maxHp), 4);
}

function drawGlow(x, y, r, color) {
  const s = toScreen(x, y);
  drawGlowScreen(s.sx, s.sy, r, color);
}
function drawGlowScreen(x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

function drawHud() {
  hud.innerHTML =
    `生命 ${Math.ceil(player.hp)} / ${CONFIG.playerHp}<br>` +
    `魔力 ${Math.floor(player.mana)} / ${CONFIG.playerMana}<br>` +
    `擊殺 ${kills}　時間 ${Math.floor(time)} 秒`;

  // 生命球（左下，紅）和魔力球（右下，藍）
  drawOrb(50, H - 50, player.hp / CONFIG.playerHp, '#1a0606', '#a01010');
  drawOrb(W - 50, H - 50, player.mana / CONFIG.playerMana, '#06081a', '#1c3fb0');

  if (gameOver) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#c0281c';
    ctx.font = 'bold 42px "Microsoft JhengHei", serif';
    ctx.fillText('你已死亡', W / 2, H / 2 - 10);
    ctx.fillStyle = '#d9b36a';
    ctx.font = '18px "Microsoft JhengHei", sans-serif';
    ctx.fillText(`擊殺 ${kills} 隻，撐了 ${Math.floor(time)} 秒 — 點一下重來`, W / 2, H / 2 + 30);
  }
}

function drawOrb(x, y, ratio, bg, fill) {
  const r = 34;
  ratio = Math.max(0, Math.min(1, ratio));
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = fill;
  ctx.fillRect(x - r, y + r - ratio * r * 2, r * 2, ratio * r * 2);
  ctx.restore();
  ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
}

// ---------- 小工具 ----------
function nearestMonster() {
  let best = null, bd = Infinity;
  for (const m of monsters) {
    const d = dist(player, m);
    if (d < bd) { bd = d; best = m; }
  }
  return best;
}
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
