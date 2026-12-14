// =====================================================
//  墜淵者 — 最簡單版本
//  一張墓地地圖、怪物一群群住在各處，法師自己探索、發現怪物就放火球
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

  sightRange: 380,         // 法師的視野：這個距離內的怪才「看得到」

  monsterHp: 40,
  monsterSpeed: 45,        // 怪物追人的速度（慢）
  monsterWanderSpeed: 18,  // 怪物平常閒晃的速度
  monsterWanderRange: 90,  // 怪物平常在自己的地盤附近多遠內閒晃
  monsterDamage: 8,        // 碰到法師每次造成的傷害
  monsterHitCooldown: 1.0,
  aggroRange: 150,         // 法師靠近到這個距離，怪物才會發現他
  packAlertRange: 170,     // 一隻怪被打，附近這個距離內的同伴也會一起衝過來
  leashRange: 650,         // 追太遠（離自己地盤超過這個距離）就放棄，回去閒晃

  maxMonsters: 26,         // 地圖上最多同時有幾隻怪
  packSizeMin: 2,          // 怪物一小群幾隻
  packSizeMax: 4,
  respawnInterval: 6,      // 怪物變少時，每幾秒在遠處長出一群新的
  respawnMinDistance: 650, // 新的怪物至少離法師多遠（不會突然出現在眼前）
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
// 場景（泥土地、草叢、墓碑）在 world.js 裡產生
const world = buildWorld(MAP_SIZE);
const groundPattern = ctx.createPattern(world.groundTex, 'repeat');
groundPattern.setTransform(new DOMMatrix().scale(GROUND_TEX_WORLD / GROUND_TEX_PX));

// 從 (ax, ay) 到 (bx, by) 的直線上，最先擋住的墓碑（沒有就回傳 null）
// pad = 東西本身的半徑，火球約 6
function blockingGrave(ax, ay, bx, by, pad) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  let best = null, bestT = Infinity;
  for (const g of world.graves) {
    const t = ((g.x - ax) * dx + (g.y - ay) * dy) / len2;
    if (t < 0 || t > 1) continue;
    const px = ax + dx * t, py = ay + dy * t;
    if (Math.hypot(g.x - px, g.y - py) < g.r + pad && t < bestT) { best = g; bestT = t; }
  }
  return best;
}

// 朝 (ux, uy) 方向走 step 的距離；前面有墓碑的話自動往旁邊繞
function moveWithSteering(e, ux, uy, step, radius) {
  const look = 45; // 往前看多遠
  const g = blockingGrave(e.x, e.y, e.x + ux * look, e.y + uy * look, radius);
  if (g) {
    // 墓碑在左邊就往右偏，在右邊就往左偏
    const side = ux * (g.y - e.y) - uy * (g.x - e.x) > 0 ? -1 : 1;
    let nx = ux + -uy * side * 1.3, ny = uy + ux * side * 1.3;
    const l = Math.hypot(nx, ny) || 1;
    ux = nx / l; uy = ny / l;
  }
  e.x += ux * step;
  e.y += uy * step;
}

// 墓碑會擋路：把角色或怪物推出墓碑外
function pushOutOfGraves(e, radius) {
  for (const g of world.graves) {
    const dx = e.x - g.x, dy = e.y - g.y;
    const d = Math.hypot(dx, dy) || 0.01;
    const min = g.r + radius;
    if (d < min) { e.x = g.x + dx / d * min; e.y = g.y + dy / d * min; }
  }
}

// ---------- 遊戲狀態 ----------
let player, monsters, fireballs, particles, texts;
let lights, scorches, shake;
let respawnTimer, kills, time, gameOver;

function reset() {
  player = {
    x: MAP_SIZE / 2, y: MAP_SIZE / 2,
    hp: CONFIG.playerHp, mana: CONFIG.playerMana, castTimer: 0, facing: 0, walking: false, hurtFlash: 0,
    waypoint: null, waypointTimer: 0, // 探索地圖時要去的地方
  };
  monsters = [];
  fireballs = [];
  particles = [];
  texts = [];
  lights = [];       // 爆炸瞬間照亮地板的光
  scorches = [];     // 地上的焦痕
  shake = 0;         // 畫面震動強度
  respawnTimer = CONFIG.respawnInterval;
  kills = 0;
  time = 0;
  gameOver = false;
  // 一開始地圖上就散布著一群一群的怪（出生點附近留空）
  let guard = 0;
  while (monsters.length < CONFIG.maxMonsters && guard++ < 100) spawnPack(WORLD.clearRadius + 150);
}

// 遊戲結束後點一下重來
window.addEventListener('pointerdown', () => { if (gameOver) reset(); });

// ---------- 怪物：一小群一小群住在地圖各處 ----------
// 在地圖上找一個空地（不在墓碑上、離法師至少 minDist）
function findSpot(minDist) {
  for (let i = 0; i < 60; i++) {
    const x = rand(120, MAP_SIZE - 120), y = rand(120, MAP_SIZE - 120);
    if (Math.hypot(x - player.x, y - player.y) < minDist) continue;
    if (world.graves.some(g => Math.hypot(g.x - x, g.y - y) < g.r + 40)) continue;
    return { x, y };
  }
  return null;
}

function spawnMonsterAt(x, y, home, pack) {
  monsters.push({
    x, y, hp: CONFIG.monsterHp, maxHp: CONFIG.monsterHp,
    hitTimer: 0, flash: 0, wobble: Math.random() * 10,
    state: 'idle',               // idle = 閒晃，chase = 追法師
    home,                        // 自己的地盤
    pack,                        // 同一群的編號
    wander: { x, y }, pause: rand(0, 2),
  });
}

let packId = 0;
function spawnPack(minDist) {
  const spot = findSpot(minDist);
  if (!spot) return;
  const n = CONFIG.packSizeMin + Math.floor(Math.random() * (CONFIG.packSizeMax - CONFIG.packSizeMin + 1));
  packId++;
  for (let i = 0; i < n && monsters.length < CONFIG.maxMonsters; i++) {
    spawnMonsterAt(spot.x + rand(-40, 40), spot.y + rand(-40, 40), spot, packId);
  }
}

// 怪物發現法師：開始追，順便叫附近同一群的同伴
function aggro(m) {
  if (m.state === 'chase') return;
  m.state = 'chase';
  addText(m.x, m.y, '!', '#ff5a3a');
  for (const o of monsters) {
    if (o !== m && o.state !== 'chase' && dist(o, m) < CONFIG.packAlertRange) {
      o.state = 'chase';
      addText(o.x, o.y, '!', '#ff5a3a');
    }
  }
}

// ---------- 主迴圈 ----------
reset();
let last = performance.now();
function loop(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05); // 不會是負的，也不會一次跳太多
  last = now;
  if (!gameOver) update(dt);
  updateEffects(dt);
  draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

function update(dt) {
  time += dt;

  // 怪物變少了：在遠處長出新的一群
  respawnTimer -= dt;
  if (respawnTimer <= 0) {
    if (monsters.length < CONFIG.maxMonsters) spawnPack(CONFIG.respawnMinDistance);
    respawnTimer = CONFIG.respawnInterval;
  }

  // 法師 AI
  player.castTimer -= dt;
  player.walking = false;
  // 魔力慢慢回復
  player.mana = Math.min(CONFIG.playerMana, player.mana + CONFIG.manaRegen * dt);

  // 法師看得到的怪（視野內），由近到遠
  const seen = monsters
    .filter(m => dist(player, m) <= CONFIG.sightRange)
    .sort((a, b) => dist(player, a) - dist(player, b));
  const inRange = seen.filter(m => dist(player, m) <= CONFIG.castRange);
  // 施法範圍內最近、而且中間沒有墓碑擋著的那隻
  const clearShot = inRange.find(m => !blockingGrave(player.x, player.y, m.x, m.y, 6));

  if (clearShot) {
    // 有打得到的怪：站好放火球（魔力不夠就等）
    player.facing = Math.atan2(clearShot.y - player.y, clearShot.x - player.x);
    if (player.castTimer <= 0 && player.mana >= CONFIG.fireballCost) {
      castFireball(clearShot);
      player.mana -= CONFIG.fireballCost;
      player.castTimer = CONFIG.castCooldown;
    }
  } else if (inRange.length) {
    // 範圍內的怪都被墓碑擋住：往旁邊走幾步，找到打得到的角度
    const m = inRange[0];
    const g = blockingGrave(player.x, player.y, m.x, m.y, 6);
    const a = Math.atan2(m.y - player.y, m.x - player.x);
    const ux = Math.cos(a), uy = Math.sin(a);
    // 墓碑在射擊線的哪一邊，就往另一邊走
    const side = ux * (g.y - player.y) - uy * (g.x - player.x) > 0 ? -1 : 1;
    moveWithSteering(player, -uy * side, ux * side, CONFIG.playerSpeed * dt, 12);
    player.facing = a;
    player.walking = true;
  } else if (seen.length) {
    // 看到怪了，但還打不到：走過去
    const m = seen[0];
    const a = Math.atan2(m.y - player.y, m.x - player.x);
    moveWithSteering(player, Math.cos(a), Math.sin(a), CONFIG.playerSpeed * dt, 12);
    player.facing = a;
    player.walking = true;
    player.waypoint = null;
  } else {
    // 什麼都沒看到：在地圖上探索，隨便挑一個遠一點的地方走過去
    player.waypointTimer -= dt;
    if (!player.waypoint || player.waypointTimer <= 0 || dist(player, player.waypoint) < 30) {
      player.waypoint = findSpot(350) || { x: MAP_SIZE / 2, y: MAP_SIZE / 2 };
      player.waypointTimer = 15;
    }
    const w = player.waypoint;
    const a = Math.atan2(w.y - player.y, w.x - player.x);
    moveWithSteering(player, Math.cos(a), Math.sin(a), CONFIG.playerSpeed * dt, 12);
    player.facing = a;
    player.walking = true;
  }
  pushOutOfGraves(player, 12);
  player.x = clamp(player.x, 10, MAP_SIZE - 10);
  player.y = clamp(player.y, 10, MAP_SIZE - 10);
  player.hurtFlash = Math.max(0, player.hurtFlash - dt);

  // 怪物
  for (const m of monsters) {
    const d = dist(player, m);
    m.hitTimer -= dt;
    m.flash = Math.max(0, m.flash - dt);

    if (m.state === 'idle') {
      // 平常：在自己的地盤附近慢慢閒晃，走一走停一下
      if (d < CONFIG.aggroRange) { aggro(m); continue; }
      if (m.pause > 0) {
        m.pause -= dt;
      } else {
        const wd = dist(m, m.wander);
        if (wd < 6) {
          m.pause = rand(1, 3.5);
          const a = Math.random() * Math.PI * 2, r = Math.random() * CONFIG.monsterWanderRange;
          m.wander = { x: m.home.x + Math.cos(a) * r, y: m.home.y + Math.sin(a) * r };
        } else {
          const a = Math.atan2(m.wander.y - m.y, m.wander.x - m.x);
          moveWithSteering(m, Math.cos(a), Math.sin(a), CONFIG.monsterWanderSpeed * dt, 12);
        }
      }
    } else {
      // 追法師；離地盤太遠就放棄，走回去
      if (dist(m, m.home) > CONFIG.leashRange) {
        m.state = 'idle';
        m.wander = { x: m.home.x, y: m.home.y };
        m.pause = 0;
        continue;
      }
      const a = Math.atan2(player.y - m.y, player.x - m.x);
      if (d > 26) {
        moveWithSteering(m, Math.cos(a), Math.sin(a), CONFIG.monsterSpeed * dt, 12);
      } else if (m.hitTimer <= 0) {
        player.hp -= CONFIG.monsterDamage;
        player.hurtFlash = 0.2;
        m.hitTimer = CONFIG.monsterHitCooldown;
        addText(player.x, player.y, '-' + CONFIG.monsterDamage, '#ff5544');
        if (player.hp <= 0) { player.hp = 0; gameOver = true; }
      }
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
  for (const m of monsters) pushOutOfGraves(m, 12);

  // 火球飛行
  for (const f of fireballs) {
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.life -= dt;
    f.traveled += CONFIG.fireballSpeed * dt;
    // 尾焰、火星粉塵
    emitTrail(f, dt);
    // 撞到怪就爆炸
    for (const m of monsters) {
      if (dist(f, m) < 22) { explode(f); f.life = 0; break; }
    }
    // 撞到墓碑也會爆炸，還會噴出碎石
    if (!f.exploded) {
      for (const g of world.graves) {
        if (dist(f, g) < g.r + 4) { explode(f); emitStoneChips(f); f.life = 0; break; }
      }
    }
    if (f.life <= 0 && !f.exploded) explode(f);
  }
  fireballs = fireballs.filter(f => f.life > 0);

  // 清掉死掉的怪
  monsters = monsters.filter(m => {
    if (m.hp > 0) return true;
    kills++;
    emitBlood(m);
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
    seed: Math.random() * 100,
    traveled: 0,
  });
  // 出手時法杖噴一點火花
  for (let i = 0; i < 6; i++) {
    addParticle('fire', player.x + Math.cos(a) * 18, player.y + Math.sin(a) * 18, 24, {
      speed: rand(20, 60), vz: rand(10, 40), size: rand(6, 10), life: rand(0.15, 0.3),
    });
  }
}

function explode(f) {
  f.exploded = true;
  for (const m of monsters) {
    if (dist(f, m) <= CONFIG.fireballRadius) {
      m.hp -= CONFIG.fireballDamage;
      m.flash = 0.12;
      aggro(m); // 被打到就會發現法師
      addText(m.x, m.y, CONFIG.fireballDamage, '#ffd27a');
    }
  }

  // 一瞬間的白熱強光
  addParticle('white', f.x, f.y, 18, { speed: 0, size: 45, life: 0.14 });
  // 火焰往外炸開
  for (let i = 0; i < 14; i++) {
    addParticle('fire', f.x, f.y, 18, {
      speed: rand(40, 140), vz: rand(20, 110), size: rand(12, 20), life: rand(0.3, 0.6), drag: 0.9,
    });
  }
  // 火星噴濺（會掉到地上彈一下）
  for (let i = 0; i < 18; i++) {
    addParticle('spark', f.x, f.y, 18, {
      speed: rand(150, 340), vz: rand(100, 260), size: 1.6, life: rand(0.5, 0.9), drag: 0.97,
    });
  }
  // 慢慢飄散的火星粉塵
  for (let i = 0; i < 22; i++) {
    addParticle('ember', f.x + rand(-15, 15), f.y + rand(-15, 15), rand(8, 30), {
      speed: rand(15, 70), vz: rand(10, 50), size: rand(1.2, 2.2), life: rand(0.6, 1.3), drag: 0.95,
    });
  }
  // 爆炸後冒出的黑煙
  for (let i = 0; i < 6; i++) {
    addParticle('smoke', f.x, f.y, 20, {
      speed: rand(15, 50), vz: rand(20, 45), size: rand(14, 22), life: rand(1.0, 1.6), drag: 0.95,
    });
  }
  // 爆炸的光把四周瞬間照亮
  lights.push({ x: f.x, y: f.y, life: 0.5, max: 0.5, r: LIGHT.explosion });
  scorches.push({ x: f.x, y: f.y, life: 5, max: 5 });
  if (scorches.length > 30) scorches.shift();
  shake = Math.max(shake, 3);
}

// ---------- 特效（粒子、傷害數字） ----------
// 粒子種類：fire 火焰、white 閃光、spark 火星、ember 火星粉塵、smoke 黑煙、blood 血、chip 碎石
const MAX_PARTICLES = 700; // 粒子上限，避免手機卡頓

function addParticle(type, x, y, z, o) {
  if (particles.length >= MAX_PARTICLES) return;
  const a = Math.random() * Math.PI * 2;
  const speed = o.speed || 0;
  particles.push({
    type, x, y, z,
    vx: (o.vx !== undefined ? o.vx : Math.cos(a) * speed),
    vy: (o.vy !== undefined ? o.vy : Math.sin(a) * speed),
    vz: o.vz || 0,
    size: o.size || 4,
    life: o.life, maxLife: o.life,
    drag: o.drag || 0.92,
  });
}

// 每秒產生 rate 個（跟畫面更新快慢無關）
function countFor(rate, dt) {
  const n = rate * dt;
  return Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
}

// 火球飛行時：一點細細的火焰，加上沿路灑下的火星粉塵
function emitTrail(f, dt) {
  for (let i = countFor(35, dt); i > 0; i--) {
    addParticle('fire', f.x + rand(-3, 3), f.y + rand(-3, 3), 18 + rand(-3, 3), {
      vx: -f.vx * 0.08 + rand(-15, 15), vy: -f.vy * 0.08 + rand(-15, 15),
      vz: rand(5, 20), size: rand(6, 9), life: rand(0.15, 0.25),
    });
  }
  for (let i = countFor(90, dt); i > 0; i--) {
    const back = rand(0, 40); // 灑在光束後方
    const sp = Math.hypot(f.vx, f.vy) || 1;
    addParticle('ember', f.x - f.vx / sp * back + rand(-5, 5), f.y - f.vy / sp * back + rand(-5, 5), 18 + rand(-6, 6), {
      vx: rand(-20, 20), vy: rand(-20, 20), vz: rand(-15, 15),
      size: rand(1, 2), life: rand(0.35, 0.8), drag: 0.93,
    });
  }
}

// 火球打到墓碑時噴出的碎石
function emitStoneChips(f) {
  for (let i = 0; i < 12; i++) {
    addParticle('chip', f.x, f.y, rand(14, 30), {
      speed: rand(60, 170), vz: rand(60, 180), size: rand(1.5, 3), life: rand(0.6, 1.0), drag: 0.96,
    });
  }
}

function emitBlood(m) {
  for (let i = 0; i < 14; i++) {
    addParticle('blood', m.x, m.y, 16, {
      speed: rand(30, 110), vz: rand(40, 140), size: rand(2, 3.5), life: rand(0.5, 0.8), drag: 0.95,
    });
  }
}

function addText(x, y, txt, color) {
  texts.push({ x, y, txt: String(txt), color, life: 0.8, z: 30 });
}

function updateEffects(dt) {
  for (const p of particles) {
    const drag = Math.pow(p.drag, dt * 60);
    p.vx *= drag; p.vy *= drag;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.type === 'spark' || p.type === 'blood' || p.type === 'chip') {
      // 會受重力往下掉，碰到地板彈一下
      p.vz -= 500 * dt;
      if (p.z < 0) { p.z = 0; p.vz *= -0.3; p.vx *= 0.5; p.vy *= 0.5; }
    } else if (p.type === 'fire') {
      p.vz += 30 * dt; // 火焰往上飄
    }
    p.life -= dt;
  }
  particles = particles.filter(p => p.life > 0);
  for (const t of texts) { t.z += 40 * dt; t.life -= dt; }
  texts = texts.filter(t => t.life > 0);
  for (const l of lights) l.life -= dt;
  lights = lights.filter(l => l.life > 0);
  for (const s of scorches) s.life -= dt;
  scorches = scorches.filter(s => s.life > 0);
  shake = Math.max(0, shake - 25 * dt);
}

// ---------- 預先畫好的發光圖（每幀直接貼圖，比較不會卡） ----------
function makeGlowSprite(stops) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [o, col] of stops) gr.addColorStop(o, col);
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return c;
}
const SPRITE = {
  white:  makeGlowSprite([[0, 'rgba(255,255,240,1)'], [0.35, 'rgba(255,235,170,0.7)'], [1, 'rgba(255,200,100,0)']]),
  yellow: makeGlowSprite([[0, 'rgba(255,235,140,1)'], [0.45, 'rgba(255,180,60,0.55)'], [1, 'rgba(255,120,20,0)']]),
  orange: makeGlowSprite([[0, 'rgba(255,150,40,0.95)'], [0.5, 'rgba(230,80,20,0.4)'], [1, 'rgba(180,30,0,0)']]),
  red:    makeGlowSprite([[0, 'rgba(210,50,10,0.8)'], [0.5, 'rgba(130,20,5,0.3)'], [1, 'rgba(60,0,0,0)']]),
  smoke:  makeGlowSprite([[0, 'rgba(18,14,12,0.9)'], [0.6, 'rgba(18,14,12,0.4)'], [1, 'rgba(18,14,12,0)']]),
  ground: makeGlowSprite([[0, 'rgba(255,130,40,0.55)'], [1, 'rgba(255,80,10,0)']]),
  scorch: makeGlowSprite([[0, 'rgba(0,0,0,0.75)'], [0.6, 'rgba(10,5,0,0.45)'], [1, 'rgba(0,0,0,0)']]),
};

// 在世界座標 (x, y, 高度 z) 貼一張發光圖
function drawSprite(img, x, y, z, size, alpha) {
  const s = toScreen(x, y);
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, s.sx - size, s.sy - z - size, size * 2, size * 2);
}
// 貼在地板上（斜 45 度，所以壓扁成橢圓）
function drawGroundSprite(img, x, y, r, alpha) {
  const s = toScreen(x, y);
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, s.sx - r * 1.41, s.sy - r * 0.71, r * 2.82, r * 1.41);
}

// ---------- 繪圖 ----------
// 光照的做法：先把整個場景畫好，再蓋上一張「光照圖」相乘。
// 光照圖平常很暗（環境光），只有火球、法杖、爆炸附近是亮的。
const LIGHT = {
  ambient: 'rgb(62,64,84)', // 環境光（月光）：數字越小場景越暗，偏一點冷藍色
  scale: 0.5,               // 光照圖解析度（0.5 = 一半，比較省效能）
  fireball: 260,            // 火球照亮的範圍
  staff: 150,               // 法杖照亮的範圍
  explosion: 320,           // 爆炸瞬間照亮的範圍
};
const lightCanvas = document.createElement('canvas');
const lctx = lightCanvas.getContext('2d');
// 光源的顏色：中心暖白，往外變橘再變暗
const LIGHT_SPRITE = makeGlowSprite([
  [0, 'rgba(255,220,170,1)'], [0.22, 'rgba(255,175,105,0.8)'],
  [0.55, 'rgba(210,95,40,0.3)'], [1, 'rgba(0,0,0,0)'],
]);

let camT = { s: 1, ox: 0, oy: 0 }; // 鏡頭：縮放與位移

function setWorld(c, mul) {
  c.setTransform(camT.s * mul, 0, 0, camT.s * mul, camT.ox * mul, camT.oy * mul);
}

// 法杖頂端的位置（畫法師、算光源都會用到）
function staffTip() {
  const s = toScreen(player.x, player.y);
  const bob = player.walking ? Math.sin(time * 12) * 2 : 0;
  const f = toScreen(Math.cos(player.facing), Math.sin(player.facing));
  const len = Math.hypot(f.sx, f.sy) || 1;
  const hx = s.sx + (f.sx / len) * 14, hy = s.sy - 22 + bob + (f.sy / len) * 6;
  return { hx, hy, bob };
}

// 這一幀所有的光源
function collectLights() {
  const out = [];
  const flick = 0.9 + Math.random() * 0.1;
  out.push({ x: player.x, y: player.y, r: LIGHT.staff, a: 0.55 * flick });
  for (const f of fireballs) out.push({ x: f.x, y: f.y, r: LIGHT.fireball, a: 1.0 * flick });
  for (const l of lights) {
    const k = l.life / l.max;
    out.push({ x: l.x, y: l.y, r: l.r * (0.7 + 0.3 * k), a: 1.4 * k });
  }
  for (const s of scorches) {
    const ember = (s.life - (s.max - 1.5)) / 1.5;
    if (ember > 0) out.push({ x: s.x, y: s.y, r: 70, a: 0.5 * ember });
  }
  return out;
}

function draw() {
  // 鏡頭跟著法師，爆炸時輕微震動
  const cam = toScreen(player.x, player.y);
  const zoom = Math.min(W, H) < 600 ? 0.8 : 1;
  const shx = (Math.random() - 0.5) * shake * 2, shy = (Math.random() - 0.5) * shake * 2;
  camT = { s: zoom, ox: W / 2 - cam.sx * zoom + shx, oy: H / 2 - cam.sy * zoom + shy };

  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#0b0806';
  ctx.fillRect(0, 0, W, H);
  setWorld(ctx, DPR);

  // ===== 1. 場景本身 =====
  drawMap(cam, zoom);

  // 地上的焦痕
  for (const s of scorches) {
    const f = s.life / s.max;
    drawGroundSprite(SPRITE.scorch, s.x, s.y, 34, Math.min(1, f * 2));
  }
  ctx.globalAlpha = 1;

  // 角色、怪物、草叢、墓碑依照前後順序畫（越下面越晚畫）
  const halfW = W / 2 / zoom + 140, halfH = H / 2 / zoom + 160;
  const things = [
    ...monsters.map(m => ({ k: m.x + m.y, draw: () => drawMonster(m) })),
    { k: player.x + player.y, draw: drawPlayer },
  ];
  for (const p of world.props) {
    const s = toScreen(p.x, p.y);
    if (Math.abs(s.sx - cam.sx) > halfW || Math.abs(s.sy - cam.sy) > halfH) continue; // 畫面外的不畫
    things.push({ k: p.x + p.y, draw: () => drawProp(p, s) });
  }
  things.sort((a, b) => a.k - b.k);
  for (const t of things) t.draw();

  // 黑煙和血
  for (const p of particles) {
    const f = p.life / p.maxLife;
    if (p.type === 'smoke') {
      drawSprite(SPRITE.smoke, p.x, p.y, p.z, p.size * (1 + (1 - f) * 1.5), 0.5 * f);
    } else if (p.type === 'blood' || p.type === 'chip') {
      const s = toScreen(p.x, p.y);
      ctx.globalAlpha = Math.min(1, f * 2);
      ctx.fillStyle = p.type === 'blood' ? '#6a0c0c' : '#8a8478';
      ctx.beginPath(); ctx.arc(s.sx, s.sy - p.z, p.size, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // ===== 2. 蓋上光照圖（暗的地方變暗，有光的地方保持原色） =====
  const lw = Math.ceil(W * LIGHT.scale), lh = Math.ceil(H * LIGHT.scale);
  if (lightCanvas.width !== lw || lightCanvas.height !== lh) { lightCanvas.width = lw; lightCanvas.height = lh; }
  lctx.setTransform(1, 0, 0, 1, 0, 0);
  lctx.globalCompositeOperation = 'source-over';
  lctx.globalAlpha = 1;
  lctx.fillStyle = LIGHT.ambient;
  lctx.fillRect(0, 0, lw, lh);
  setWorld(lctx, LIGHT.scale);
  lctx.globalCompositeOperation = 'lighter';
  const lightList = collectLights();
  for (const l of lightList) {
    const s = toScreen(l.x, l.y);
    // 太亮的光畫兩次，讓中心更飽和
    for (let a = l.a; a > 0; a -= 1) {
      lctx.globalAlpha = Math.min(1, a);
      lctx.drawImage(LIGHT_SPRITE, s.sx - l.r * 1.41, s.sy - l.r * 0.71, l.r * 2.82, l.r * 1.41);
    }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(lightCanvas, 0, 0, canvas.width, canvas.height);

  // ===== 3. 光暈：讓光源附近有一層暖橘色的霧光 =====
  setWorld(ctx, DPR);
  ctx.globalCompositeOperation = 'lighter';
  for (const l of lightList) drawGroundSprite(SPRITE.ground, l.x, l.y, l.r * 0.45, Math.min(1, l.a) * 0.35);

  // ===== 4. 本身會發光的東西（不受黑暗影響） =====
  for (const s of scorches) {
    const ember = (s.life - (s.max - 1.2)) / 1.2; // 剛炸完的焦痕還帶一點餘燼紅光
    if (ember > 0) drawGroundSprite(SPRITE.red, s.x, s.y, 22, ember * 0.8);
  }

  for (const p of particles) {
    const f = p.life / p.maxLife;
    if (p.type === 'fire') {
      // 剛出來是黃白色，慢慢變橘、變暗紅
      const img = f > 0.66 ? SPRITE.yellow : f > 0.33 ? SPRITE.orange : SPRITE.red;
      drawSprite(img, p.x, p.y, p.z, p.size * (0.4 + 0.6 * f), Math.min(1, f * 1.6));
    } else if (p.type === 'white') {
      drawSprite(SPRITE.white, p.x, p.y, p.z, p.size * (1.3 - f * 0.3), f);
    } else if (p.type === 'ember') {
      // 細碎的火星粉塵
      const s = toScreen(p.x, p.y);
      ctx.globalAlpha = Math.min(1, f * 1.4);
      ctx.fillStyle = f > 0.5 ? '#ffe6a8' : '#ff9a40';
      ctx.fillRect(s.sx - p.size / 2, s.sy - p.z - p.size / 2, p.size, p.size);
    } else if (p.type === 'spark') {
      // 火星畫成一小條線，沿著飛行方向拉長
      const s = toScreen(p.x, p.y);
      const vs = toScreen(p.vx, p.vy);
      ctx.globalAlpha = Math.min(1, f * 1.5);
      ctx.strokeStyle = f > 0.6 ? '#ffd890' : '#ff8a30';
      ctx.lineWidth = p.size;
      ctx.beginPath();
      ctx.moveTo(s.sx, s.sy - p.z);
      ctx.lineTo(s.sx - vs.sx * 0.018, s.sy - p.z - (vs.sy - p.vz) * 0.018);
      ctx.stroke();
    }
  }

  // 火球：拉長的熾白光束，頭最亮，往後漸漸變細變橘
  for (const f of fireballs) {
    const flick = 1 + Math.sin(time * 40 + f.seed) * 0.06 + Math.random() * 0.06;
    const sp = Math.hypot(f.vx, f.vy) || 1;
    const dx = f.vx / sp, dy = f.vy / sp;
    const L = Math.min(110, f.traveled || 0); // 光束長度（剛出手時比較短）
    const N = 16;
    for (let i = N; i >= 1; i--) {
      const t = i / N; // 0 = 頭，1 = 尾
      const x = f.x - dx * L * t, y = f.y - dy * L * t;
      drawSprite(SPRITE.orange, x, y, 18, (19 - 13 * t) * flick, 0.55 * (1 - t));
      drawSprite(SPRITE.yellow, x, y, 18, (10 - 7 * t) * flick, 0.85 * (1 - t));
    }
    drawSprite(SPRITE.orange, f.x, f.y, 18, 26 * flick, 0.75);
    drawSprite(SPRITE.yellow, f.x, f.y, 18, 14 * flick, 1);
    drawSprite(SPRITE.white, f.x, f.y, 18, 8, 1);
  }

  // 法杖頂端的火光、怪物的紅眼
  const tip = staffTip();
  ctx.globalAlpha = 0.9;
  const tipSize = 11 + Math.random() * 2;
  ctx.drawImage(SPRITE.orange, tip.hx - tipSize, tip.hy - 18 - tipSize, tipSize * 2, tipSize * 2);
  ctx.globalAlpha = 1;
  ctx.drawImage(SPRITE.white, tip.hx - 3, tip.hy - 21, 6, 6);
  for (const m of monsters) drawMonsterEyes(m);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  // ===== 5. 介面：怪物血條、傷害數字 =====
  for (const m of monsters) drawMonsterHpBar(m);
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

  // 四周暗角
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.7)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  if (player.hurtFlash > 0) {
    ctx.fillStyle = `rgba(150,0,0,${player.hurtFlash})`;
    ctx.fillRect(0, 0, W, H);
  }

  drawHud();
}

function drawMap(cam, zoom) {
  // 地面用「世界座標」畫，再整個斜 45 度投影到畫面上
  ctx.save();
  ctx.transform(1, 0.5, -1, 0.5, 0, 0);
  const R = (W / 2 + H) / zoom + 150; // 畫面看得到的範圍
  const x0 = clamp(player.x - R, 0, MAP_SIZE), x1 = clamp(player.x + R, 0, MAP_SIZE);
  const y0 = clamp(player.y - R, 0, MAP_SIZE), y1 = clamp(player.y + R, 0, MAP_SIZE);
  ctx.fillStyle = groundPattern;
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  // 濕泥、青苔斑塊（讓重複的地面材質看不出來）
  for (const d of world.decals) {
    if (Math.abs(d.x - player.x) > R + d.size || Math.abs(d.y - player.y) > R + d.size) continue;
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.rot);
    ctx.globalAlpha = d.a;
    ctx.drawImage(d.img, -d.size / 2, -d.size / 2, d.size, d.size);
    ctx.restore();
  }
  ctx.restore();
}

function drawProp(p, s) {
  const sp = p.spr, k = p.scale;
  ctx.drawImage(sp.c, s.sx - sp.ax * k, s.sy - sp.ay * k, sp.w * k, sp.h * k);
}

function drawShadow(x, y, r) {
  const s = toScreen(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath(); ctx.ellipse(s.sx, s.sy, r, r / 2, 0, 0, Math.PI * 2); ctx.fill();
}

function drawPlayer() {
  const s = toScreen(player.x, player.y);
  const { hx, hy, bob } = staffTip();
  drawShadow(player.x, player.y, 16);
  // 長袍
  ctx.fillStyle = '#3a2458';
  ctx.beginPath();
  ctx.moveTo(s.sx - 12, s.sy - 2);
  ctx.lineTo(s.sx + 12, s.sy - 2);
  ctx.lineTo(s.sx + 7, s.sy - 30 + bob);
  ctx.lineTo(s.sx - 7, s.sy - 30 + bob);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#c9a05a'; ctx.lineWidth = 1.5; ctx.stroke();
  // 頭（兜帽）
  ctx.fillStyle = '#24163a';
  ctx.beginPath(); ctx.arc(s.sx, s.sy - 36 + bob, 8, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c9a05a'; ctx.stroke();
  // 法杖
  ctx.strokeStyle = '#7b5a3a'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(hx, hy + 10); ctx.lineTo(hx, hy - 16); ctx.stroke();
}

function drawMonster(m) {
  const s = toScreen(m.x, m.y);
  const bob = Math.sin(time * 6 + m.wobble) * 2;
  drawShadow(m.x, m.y, 14);
  // 身體（腐屍般的灰綠色）
  ctx.fillStyle = m.flash > 0 ? '#ffffff' : '#56664a';
  ctx.beginPath();
  ctx.ellipse(s.sx, s.sy - 16 + bob, 11, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1a2014'; ctx.lineWidth = 2; ctx.stroke();
}

// 紅眼在黑暗中也看得到
function drawMonsterEyes(m) {
  const s = toScreen(m.x, m.y);
  const bob = Math.sin(time * 6 + m.wobble) * 2;
  ctx.globalAlpha = 0.6;
  ctx.drawImage(SPRITE.red, s.sx - 9, s.sy - 31 + bob, 18, 12);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ff3a22';
  ctx.fillRect(s.sx - 5, s.sy - 24 + bob, 3, 3);
  ctx.fillRect(s.sx + 2, s.sy - 24 + bob, 3, 3);
}

function drawMonsterHpBar(m) {
  const s = toScreen(m.x, m.y);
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
function rand(a, b) { return a + Math.random() * (b - a); }
