// ============================================================
//  音效（火球發射、爆炸）、雨聲和背景音樂。音效由 CC0 真實錄音疊成，雨聲和音樂是原創
//  手機要先點一下畫面才能出聲，這是瀏覽器的規定
// ============================================================
const SOUND = {
  volume: 0.5,        // 總音量（0~1）
  cast: 0.28,         // 發射的音量：只是陪襯，要比爆炸小很多
  castHigh: 3800,     // 發射聲高於這個頻率的尖銳部分會變柔
  boom: 0.8,          // 爆炸的音量
  step: 0.13,         // 法師腳步聲的音量：赤腳踩土，輕輕的
  stepFar: 0.5,       // 腳步聽起來多遠（0 = 貼在耳邊像第一人稱，1 = 很遠）：鏡頭在高處往下看，要有點距離
  bonesTail: 0.12,   // 骨頭全部落地後，聲音再留幾秒就收掉
  wade: 0.2,          // 踩到水窪的腳步聲（取代一般腳步）
  equip: 0.5,         // 打開裝備欄的聲音
  gold: 0.6,          // 怪物掉金幣的聲音（每次都一樣）
  pickup: 0.5,        // 撿東西的聲音（金幣和所有物品都用這一聲）
  goldFar: 0.3,       // 掉金幣在遠處時，只照一般聲音的幾成變小、變悶（0 = 遠近一樣大，1 = 跟其他聲音一樣）：遠處掉錢也要聽得到
  bones: 0.85,        // 骷髏死掉、骨頭垮下來的音量（骷髏大多在遠處死，要大一點才聽得清楚）
  music: 0.5,         // 背景音樂的音量
  rain: 0.15,         // 雨最大時的音量
  thunder: 0.9,       // 近的雷（看得到電光）的音量；遠的雷由 rain.js 給比較小的音量
  thunderFarHigh: 700, // 遠的雷：高於這個頻率的「霹啪」都被空氣吃掉，只剩低沉的轟隆
  near: 70,           // 這個距離內是最大聲、最飽滿
  far: 250,           // 這個距離以外是最小聲（火球大多在 170~210 爆炸）
  farVolume: 0.35,    // 最遠時剩多少音量
  farLow: 210,        // 最遠時，低於這個頻率的「轟」會拿掉
  farHigh: 2400,      // 最遠時，高於這個頻率的細節會變悶
  tire: 0.13,         // 連續爆炸時變小聲的程度，停一下就恢復（0 = 不變）
  rest: 5,            // 大約休息幾秒恢復
  vary: 0.07,         // 每次音高隨機差多少，才不會一直聽到同一聲
  gap: 0.07,          // 同一種聲音最短間隔（秒）
};
// 同一種爆炸的不同版本：輪流播，耳朵才不會累
const SOUND_SETS = { boom1: ['boom1', 'boom1b', 'boom1c', 'boom1d', 'boom1e', 'boom1f'], step: ['step1', 'step2', 'step3', 'step4'],
  wade: ['wade1', 'wade2', 'wade3', 'wade4', 'wade5', 'wade6', 'wade7', 'wade8'], // 踩水：兩段真實錄音剪出來的單步
  thunderNear: ['thundernear1', 'thundernear2', 'thundernear3'], thunderFar: ['thunderfar1', 'thunderfar2', 'thunderfar3'], // 雷聲：CC0 真實錄音剪的
  bones: ['bones1', 'bones2', 'bones3', 'bones4', 'bones5', 'bones6', 'bones7', 'bones8'] }; // 骷髏死掉：四種垮法，各兩個版本
const SOUND_KEY = 'abyss-fallen-sound';
const sound = { on: true, ctx: null, out: null, files: {}, buffers: {}, last: {}, music: null, rain: null, decks: {}, lastOf: {}, tired: 0, tiredAt: 0, boom: 'boom1' };
try { sound.on = localStorage.getItem(SOUND_KEY) !== 'off'; } catch (e) { /* 讀不到就用預設：開 */ }

// 聲音檔自己的版本號：換了聲音檔才加 1，手機才會重新下載（不跟著程式的版本走，免得每次更新都重載 2 MB）
const SOUND_VERSION = '?s=5';
const soundFailed = {}; // 載不到的聲音：什麼時候失敗的（30 秒內不再重試，免得每一幀都去要）
function loadSound(name) {
  if (sound.files[name] || Date.now() - (soundFailed[name] || -1e9) < 30000) return;
  sound.files[name] = fetch('assets/sound/' + name + '.mp3' + SOUND_VERSION)
    .then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .then(data => new Promise((ok, no) => sound.ctx.decodeAudioData(data, ok, no)))
    .then(b => { sound.buffers[name] = b; if (name === MUSIC.name) startMusic(); })
    .catch(() => { delete sound.files[name]; soundFailed[name] = Date.now(); }); // 載不到就沒有聲音，不影響遊戲
}

// 背景音樂：「孤獨的琴」，原創，一直循環。檔案前後各多 1 秒，循環點放在中間才沒有接縫
const MUSIC = { name: 'music', from: 0.5, length: 96, fadeIn: 4 };
function startMusic() {
  const c = sound.ctx, buffer = sound.buffers[MUSIC.name];
  if (sound.music || !buffer) return;
  const src = c.createBufferSource(), gain = c.createGain();
  src.buffer = buffer;
  src.loop = true;
  src.loopStart = MUSIC.from;
  src.loopEnd = MUSIC.from + MUSIC.length;
  gain.gain.setValueAtTime(0, c.currentTime);
  gain.gain.linearRampToValueAtTime(SOUND.music, c.currentTime + MUSIC.fadeIn);
  src.connect(gain);
  gain.connect(c.destination); // 不經過爆炸的壓低，音樂才不會忽大忽小
  src.start(0, MUSIC.from + 1); // 從曲子的開頭開始
  sound.music = { src, gain };
}

// 雨聲：雨勢多大就多大聲，雨停了就關掉。amount = 雨勢 0~1（rain.js 每一幀呼叫）
// 小雨聽起來悶悶的、遠遠的，雨變大才聽得到清脆的雨滴
const RAIN_LOOP = { from: 0.5, length: 32 }; // 檔案前後各多 1 秒，循環點放在中間才沒有接縫
function updateRainSound(amount) {
  const c = sound.ctx;
  if (!c) return;
  if (amount <= 0) {
    if (sound.rain) { sound.rain.src.stop(c.currentTime + 1); sound.rain.gain.gain.setTargetAtTime(0, c.currentTime, 0.2); sound.rain = null; }
    return;
  }
  loadSound('rain'); // 真的下雨才載入
  if (amount > 0.4) { loadSounds('thunderNear'); loadSounds('thunderFar'); } // 雨大了才可能打雷，這時才載入
  if (!sound.buffers.rain) return;
  if (!sound.rain) {
    const src = c.createBufferSource(), soft = c.createBiquadFilter(), gain = c.createGain();
    src.buffer = sound.buffers.rain;
    src.loop = true;
    src.loopStart = RAIN_LOOP.from;
    src.loopEnd = RAIN_LOOP.from + RAIN_LOOP.length;
    soft.type = 'lowpass';
    soft.frequency.value = 900;
    gain.gain.value = 0;
    src.connect(soft);
    soft.connect(gain);
    gain.connect(c.destination);
    src.start(0, RAIN_LOOP.from + Math.random() * RAIN_LOOP.length); // 每場雨從不同地方開始
    sound.rain = { src, soft, gain };
  }
  sound.rain.gain.gain.setTargetAtTime(SOUND.rain * Math.pow(amount, 1.5), c.currentTime, 0.3);
  sound.rain.soft.frequency.setTargetAtTime(900 * Math.pow(10, amount), c.currentTime, 0.3);
}

function loadSounds(name) { for (const n of SOUND_SETS[name] || [name]) loadSound(n); }

// 挑下一個版本：像洗牌一樣，全部播過一輪才重來，而且不會連續兩次一樣
function pickSound(name) {
  const set = SOUND_SETS[name];
  if (!set) return name;
  const deck = sound.decks[name] || (sound.decks[name] = []); // 每一種聲音各洗各的牌
  if (!deck.length) {
    deck.push(...set);
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = deck[i]; deck[i] = deck[j]; deck[j] = t;
    }
    if (deck[deck.length - 1] === sound.lastOf[name]) deck.unshift(deck.pop());
  }
  const pick = sound.lastOf[name] = deck.pop();
  return sound.buffers[pick] ? pick : set.find(n => sound.buffers[n]) || name; // 還沒載好就先用載好的
}

// 玩家點了畫面：打開聲音
function unlockSound() {
  if (!sound.on || document.hidden) return;
  if (!sound.ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    // iPhone：遊戲聲音是背景音效。開靜音開關就不出聲，也不會把 Spotify 之類的音樂停掉，兩個一起播（iOS 17 以上）
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) { /* 舊的 iPhone 沒有這個設定，本來就是這樣 */ }
    sound.ctx = new AC();
    // 好幾個爆炸疊在一起時自動壓低，才不會破音
    const limit = sound.ctx.createDynamicsCompressor();
    sound.out = sound.ctx.createGain();
    sound.out.gain.value = SOUND.volume;
    sound.out.connect(limit);
    limit.connect(sound.ctx.destination);
    loadSound('cast');
    loadSounds(sound.boom);
    loadSounds('step');
    loadSounds('bones');
    if (typeof WADE === 'undefined' || WADE.on) loadSounds('wade'); // 踩水聲關掉時就不用載入
    loadSound('bagopen'); // 打開裝備欄：背包打開、布料翻動（CC0 真實錄音）
    loadSound('gold'); // 掉金幣：固定這一聲（CC0 真實錄音剪的，兩三枚落地）
    loadSound('pickup'); // 撿東西：抓布的一聲，音調壓低一點（CC0 真實錄音剪的）
    loadSound(MUSIC.name);
  }
  if (sound.ctx.state === 'running') return;
  sound.ctx.resume().catch(() => {});
  // iPhone 要在這一下點擊裡真的播出一點聲音，才算打開：播一段聽不到的
  const quiet = sound.ctx.createBufferSource();
  quiet.buffer = sound.ctx.createBuffer(1, 1, 22050);
  quiet.connect(sound.ctx.destination);
  quiet.start(0);
}
// iPhone 只承認「手指放開」和「點擊」這兩種時機，按下去的瞬間不算
for (const type of ['touchend', 'pointerup', 'click', 'keydown']) window.addEventListener(type, unlockSound, true);
// 切到背景就安靜，回來再繼續
document.addEventListener('visibilitychange', () => {
  if (!sound.ctx) return;
  if (document.hidden) sound.ctx.suspend().catch(() => {});
  else unlockSound();
});

// 在地圖的 (x, y) 發出聲音：離法師越遠越小聲，左右也聽得出來
function playSound(name, x, y, volume, end) { // end = 幾秒後收掉（不填就整段播完）
  const c = sound.ctx;
  const set = SOUND_SETS[name];
  if (!sound.on || !c || c.state !== 'running' || !(sound.buffers[name] || set && set.some(n => sound.buffers[n]))) return;
  if (document.hidden || entering || awayReport || backlog > 0.5) return; // 補跑離開的時間時不出聲
  if (c.currentTime - (sound.last[name] || -1) < SOUND.gap) return;
  sound.last[name] = c.currentTime;
  const dx = x - player.x, dy = y - player.y, d = Math.hypot(dx, dy);
  const k = name === 'step' || name === 'wade' ? SOUND.stepFar : Math.max(0, Math.min(1, (d - SOUND.near) / (SOUND.far - SOUND.near))) * (name === 'gold' ? SOUND.goldFar : 1); // 0 = 近，1 = 遠
  // 一直爆炸就慢慢變小聲，耳朵才不會累；停幾秒後的第一發又是完整的音量
  sound.tired *= Math.exp(-(c.currentTime - sound.tiredAt) / SOUND.rest);
  sound.tiredAt = c.currentTime;
  const calm = name === 'step' || name === 'wade' || name === 'bones' || name.startsWith('gold') || name === 'pickup' ? 1 : 1 / (1 + SOUND.tire * sound.tired); // 腳步和骷髏垮掉不受爆炸影響
  if (name.startsWith('boom')) sound.tired++;
  const src = c.createBufferSource(), gain = c.createGain();
  src.buffer = sound.buffers[pickSound(name)];
  src.playbackRate.value = name === 'gold' || name === 'pickup' ? 1 : 1 + (Math.random() * 2 - 1) * SOUND.vary; // 掉金幣、撿東西固定同一聲，不變音高
  gain.gain.value = volume * Math.pow(SOUND.farVolume, k) * calm * (0.88 + Math.random() * 0.12);
  // 越遠，低音和高音都越少，聽起來就像在遠處
  const low = c.createBiquadFilter(), high = c.createBiquadFilter();
  low.type = 'highpass';
  low.frequency.value = 25 * Math.pow(SOUND.farLow / 25, k);
  high.type = 'lowpass';
  high.frequency.value = name === 'cast' ? SOUND.castHigh : 16000 * Math.pow(SOUND.farHigh / 16000, k);
  src.connect(low);
  low.connect(high);
  high.connect(gain);
  if (c.createStereoPanner) {
    const pan = c.createStereoPanner();
    pan.pan.value = Math.max(-0.6, Math.min(0.6, (dx - dy) / 500));
    gain.connect(pan);
    pan.connect(sound.out);
  } else gain.connect(sound.out);
  src.start();
  if (end) {
    gain.gain.setTargetAtTime(0, c.currentTime + end, 0.03);
    src.stop(c.currentTime + end + 0.25);
  }
}

// 雷聲：閃電之後 delay 秒才傳到（光比聲音快）。near = 看得到電光的近雷（先霹啪再轟隆），不然是遠處雲裡的悶雷
// 不經過爆炸的壓低，雷聲本來就要比火球大；遠的雷再把高音濾掉，聽起來像從很遠滾過來
function playThunder(near, delay, volume, pan) {
  const c = sound.ctx, set = near ? 'thunderNear' : 'thunderFar';
  if (!sound.on || !c || c.state !== 'running' || document.hidden || entering) return;
  if (!SOUND_SETS[set].some(n => sound.buffers[n])) return;
  const src = c.createBufferSource(), gain = c.createGain(), high = c.createBiquadFilter();
  src.buffer = sound.buffers[pickSound(set)];
  src.playbackRate.value = near ? 1 : 0.92 + Math.random() * 0.1; // 遠的稍微低一點、慢一點，每次不一樣
  high.type = 'lowpass';
  high.frequency.value = near ? 18000 : SOUND.thunderFarHigh;
  gain.gain.value = SOUND.thunder * volume;
  src.connect(high); high.connect(gain);
  if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan || 0; gain.connect(p); p.connect(c.destination); }
  else gain.connect(c.destination);
  src.start(c.currentTime + delay);
}

// 聲音開關：在「裝備」下面
(() => {
  const b = document.createElement('button');
  b.id = 'soundToggle';
  const show = () => {
    b.setAttribute('aria-label', sound.on ? '關閉聲音' : '打開聲音');
    b.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">' +
      '<path d="M4 9.5v5h3.5L12 18.5v-13L7.500 9.5z" fill="currentColor" stroke-linejoin="round"/>' +
      (sound.on ? '<path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>' : '<path d="M16 9.500l5 5M21 9.500l-5 5"/>') + '</svg>';
    b.classList.toggle('off', !sound.on);
  };
  b.addEventListener('pointerdown', e => e.stopPropagation()); // 不要觸發遊戲的「點一下重來」
  b.addEventListener('click', () => {
    sound.on = !sound.on;
    try { localStorage.setItem(SOUND_KEY, sound.on ? 'on' : 'off'); } catch (e) { /* 存不了就算了 */ }
    if (sound.on) unlockSound();
    else if (sound.ctx) sound.ctx.suspend().catch(() => {});
    show();
  });
  show();
  document.body.appendChild(b);
})();
