// 手機搖桿：加入房間、角色設定、選車／選武器，比賽時當搖桿
// （賽車按鍵、射擊雙搖桿、摔角／足球的單搖桿，吹牛骰的骰盅與喊價、找臥底的看詞與投票）。

import { CARS, COLORS, FUN_NAMES, STAT_LABELS, carById, trackById } from './config.js';
import { WEAPONS, WEAPON_STAT_LABELS, weaponById, arenaById, POWERS, MODES as BRAWL_MODES, specialOf as brawlSpecial } from './brawl.js';
import { joinRoom, normalizeCode, passthroughQuery } from './net.js';
import { drawShowcase, drawCarPreview } from './render.js';
import { drawFighter, drawWeaponIcon } from './brawl-render.js';
import { CHARACTERS, charaById, isChara, randomChara, charaImg, charaImage } from './characters.js';
import { dieHTML, minQtyFor, bidHigher } from './dice.js';
import { stageById } from './sumo.js';
import { TEAMS, pitchById } from './soccer.js';
import { specialOf } from './dodge.js';
import { ITEMS, ITEM_KINDS } from './items.js';
import { cardHTML, guideHTML } from './poker-guide.js';
import { bjGuideHTML } from './blackjack-guide.js';
import { BJ, OUTCOME } from './blackjack.js';
import { Tilt } from './tilt.js';
import { floorOf } from './office.js';
import { ROBOTS, ROBOT_IDS, DEFAULT_ROBOT, paintIdx } from './fight.js';
import { PAINTS, paintOf } from './mech-paint.js';
import { drawMech, demoFighter, mechStill, preparePaint, loadMechs } from './fight-render.js';

const $ = (id) => document.getElementById(id);

// ── 狀態 ─────────────────────────────────────────────

const params = new URLSearchParams(location.search);
let room = normalizeCode(params.get('room'));

// cid 存在 sessionStorage：重新整理還是同一個人（可以接回位置），不同分頁則是不同玩家
let cid = sessionStorage.getItem('pr-cid');
if (!cid) {
  cid = 'p-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  sessionStorage.setItem('pr-cid', cid);
}

const profile = (() => {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('pr-profile') || '{}'); } catch (e) { /* ignore */ }
  return {
    name: typeof saved.name === 'string' ? saved.name : '',
    color: COLORS.some((c) => c.hex === saved.color) ? saved.color : COLORS[Math.floor(Math.random() * COLORS.length)].hex,
    car: CARS.some((c) => c.id === saved.car) ? saved.car : CARS[0].id,
    weapon: WEAPONS.some((w) => w.id === saved.weapon) ? saved.weapon : WEAPONS[0].id,
    chara: isChara(saved.chara) ? saved.chara : randomChara(),
    mech: ROBOT_IDS.includes(saved.mech) ? saved.mech : null,     // 機器人對決：沒選過就照角色給一台
    paint: paintIdx(saved.paint),
  };
})();
const myMech = () => profile.mech || DEFAULT_ROBOT[profile.chara] || 'tank';
const placeholderName = FUN_NAMES[Math.floor(Math.random() * FUN_NAMES.length)];

function saveProfile() {
  try { localStorage.setItem('pr-profile', JSON.stringify(profile)); } catch (e) { /* ignore */ }
}

let game = 'racer';            // 主機在玩哪個遊戲：racer、brawl、sumo、soccer、dice、spy
let net = null;
let connected = false;
let everConnected = false;
let lastMsgAt = 0;
let lobby = null;
let ready = false;
let current = null;
let results = null;
let retryTimer = null;
let retryDelay = 1000;
let retryCount = 0;

const PADS = ['c-pad', 'c-brawl', 'c-stick', 'c-dice', 'c-spy', 'c-draw', 'c-poker', 'c-raft', 'c-bj', 'c-fight'];
const LIVE_PADS = ['c-pad', 'c-brawl', 'c-stick', 'c-raft', 'c-fight'];      // 即時操作（一直送搖桿狀態）
const inPad = () => PADS.includes(current);
const GAMES = {
  racer: { name: '下班衝刺賽車', flag: 'flag', gear: '車庫' },
  brawl: { name: '辦公室彩彈戰', flag: 'flag paint', gear: '武器庫' },
  sumo: { name: '尾牙摔角大賽', flag: 'flag sumo' },
  soccer: { name: '頂樓翹班足球', flag: 'flag ball' },
  dice: { name: '茶水間吹牛骰', flag: 'flag die' },
  spy: { name: '誰是抓耙子', flag: 'flag spy' },
  dodge: { name: '甩鍋躲避球', flag: 'flag dodge' },
  draw: { name: '打卡快槍手', flag: 'flag draw' },
  poker: { name: '年終德州撲克', flag: 'flag poker' },
  raft: { name: '員工旅遊泛舟', flag: 'flag raft' },
  blackjack: { name: '午休 21 點', flag: 'flag bj' },
  fight: { name: '停車場機器人對決', flag: 'flag fight', gear: '機庫' },
};

// 等待、搖桿、結果畫面一律橫向：手機直拿（或鎖定直向）時整個 #stage 轉 90°（CSS 的 body.land.rot），
// 能鎖方向的瀏覽器（Android 全螢幕）直接鎖成橫向。
// 手機往左轉（頂端在左）時畫面順時針轉；往右轉（頂端在右）時要反過來轉（body.flip）。
// 有方向感測器就自動判斷；沒有（iPhone 沒給權限）就用等待畫面的「翻轉」按鈕，按過會記住。
const LAND = ['c-wait', ...PADS, 'c-result'];
let rot = false;
let flip = false, flipManual = false;
try { flip = localStorage.getItem('pr-flip') === '1'; flipManual = flip; } catch (e) { /* ignore */ }
function updateRot() {
  const land = LAND.includes(current);
  document.body.classList.toggle('land', land);
  rot = land && innerHeight > innerWidth;
  document.body.classList.toggle('rot', rot);
  document.body.classList.toggle('flip', rot && flip);
}
function setFlip(v, manual) {
  if (manual) {
    flipManual = true;
    try { localStorage.setItem('pr-flip', v ? '1' : '0'); } catch (e) { /* ignore */ }
  }
  if (flip === v) return;
  flip = v;
  updateRot();
}
// 感測器：算出「天空」在手機座標裡偏向哪一邊（跟體感方向盤同一套算法）。
// 右側邊朝上＝手機往左轉，左側邊朝上＝往右轉；要明顯而且維持 0.4 秒才換，平放桌上不會亂跳。
let flipWant = null, flipSince = 0;
addEventListener('deviceorientation', (e) => {
  if (flipManual || !rot || !Number.isFinite(e.beta) || !Number.isFinite(e.gamma)) return;
  const ux = -Math.sin(e.gamma * Math.PI / 180) * Math.cos(e.beta * Math.PI / 180);
  if (Math.abs(ux) < 0.45) { flipWant = null; return; }
  const want = ux < 0;
  if (want === flip) { flipWant = null; return; }
  const now = performance.now();
  if (flipWant !== want) { flipWant = want; flipSince = now; return; }
  if (now - flipSince > 400) { flipWant = null; setFlip(want, false); }
});
function lockLand(on) {
  const so = screen.orientation;
  try {
    if (on && document.fullscreenElement && so && so.lock) so.lock('landscape').catch(() => {});
    else if (!on && so && so.unlock) so.unlock();
  } catch (e) { /* ignore */ }
}
addEventListener('resize', updateRot);
addEventListener('orientationchange', () => setTimeout(updateRot, 60));

// 手指在「舞台」上的座標：舞台轉了 90° 時，把螢幕座標換回橫向版面的座標
function padXY(e) {
  if (!rot) return { x: e.clientX, y: e.clientY };
  const st = $('stage');
  return flip ? { x: st.offsetWidth - e.clientY, y: e.clientX } : { x: e.clientY, y: st.offsetHeight - e.clientX };
}
function padRect(el) {
  const r = el.getBoundingClientRect();
  if (!rot) return r;
  const st = $('stage');
  return flip
    ? { left: st.offsetWidth - r.bottom, top: r.left, width: r.height, height: r.width }
    : { left: r.top, top: st.offsetHeight - r.right, width: r.height, height: r.width };
}
for (const b of document.querySelectorAll('.flip-btn')) b.onclick = () => setFlip(!flip, true);
// 足球、躲避球：在等待畫面自己換隊（主機會照著重新分）
$('wait-car-name').addEventListener('click', (e) => {
  const b = e.target.closest('.team-swap');
  if (b) { send({ t: 'team', v: b.dataset.to }); vibrate(10); }
});

function show(id) {
  const wasLand = LAND.includes(current);
  current = id;
  for (const el of document.querySelectorAll('.screen')) el.classList.toggle('hidden', el.id !== id);
  document.body.classList.toggle('playing', PADS.includes(id));
  if (!PADS.includes(id)) bossOv(null);
  updateRot();
  if (LAND.includes(id) !== wasLand) lockLand(LAND.includes(id));
}

function banner(text) {
  const b = $('c-banner');
  b.textContent = text || '';
  b.classList.toggle('hidden', !text);
}

function send(msg) {
  if (net && connected) net.send(msg);
}

function vibrate(p) {
  try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* ignore */ }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const ORD = (n) => (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');

// ── 連線 ─────────────────────────────────────────────

function profileMsg() {
  return { name: profile.name || placeholderName, color: profile.color, car: profile.car, weapon: profile.weapon, chara: profile.chara, mech: myMech(), paint: profile.paint };
}

function connect() {
  clearTimeout(retryTimer);
  if (!everConnected) {
    $('conn-msg').textContent = `連線到房間 ${room}…`;
    show('c-connecting');
  }
  if (net) net.close();
  net = joinRoom(room, {
    onOpen() {
      connected = true;
      everConnected = true;
      retryDelay = 1000;
      lastMsgAt = performance.now();
      banner(null);
      send({ t: 'hello', cid, ready, ...profileMsg() });
    },
    onMessage,
    onClose() {
      connected = false;
      scheduleRetry();
    },
    onError(kind, msg) {
      connected = false;
      if (kind === 'fatal') return fail(msg);
      if (kind === 'notfound' && !everConnected) {
        showJoin(`找不到房間「${room}」，請確認代碼是否正確`);
        return;
      }
      if (kind === 'notfound' && everConnected) {
        // 主機重新整理後會換一個新代碼，舊房間就不存在了
        retryCount++;
        if (retryCount > 6) return fail('主機的房間已關閉。如果主機重新整理過，代碼會改變，請重新掃描 QR code。');
      }
      scheduleRetry();
    },
  });
}

function scheduleRetry() {
  if (!everConnected) $('conn-msg').textContent = '連線失敗，重試中…';
  else banner('連線中斷，重新連線中…');
  clearTimeout(retryTimer);
  retryTimer = setTimeout(connect, retryDelay);
  retryDelay = Math.min(8000, retryDelay * 1.6);
}

function fail(msg) {
  clearTimeout(retryTimer);
  if (net) net.close();
  net = null;
  connected = false;
  banner(null);
  $('err-msg').textContent = msg;
  show('c-error');
}

// 主機每 2 秒會送心跳；太久沒收到就重連
setInterval(() => {
  if (connected && performance.now() - lastMsgAt > 7000) {
    connected = false;
    if (net) net.close();
    scheduleRetry();
  }
}, 1000);

function setGame(g) {
  if (!GAMES[g]) return;
  const changed = g !== game;
  game = g;
  const info = GAMES[g];
  const brawl = g === 'brawl';
  $('game-name').textContent = info.name;
  $('game-flag').className = info.flag;
  // 只有賽車和大亂鬥有第二個分頁（車庫／武器庫）
  document.querySelector('.tabs').classList.toggle('hidden', !info.gear);
  if (!info.gear && tab === 'gear') { tab = 'chara'; renderTabs(); }
  if (info.gear) $('tab-gear').textContent = info.gear;
  $('garage').classList.toggle('hidden', g !== 'racer');
  $('armory').classList.toggle('hidden', !brawl);
  $('hangar').classList.toggle('hidden', g !== 'fight');
  if (g === 'fight') loadMechs();
  if (changed && current === 'c-setup') renderGear();
}

function onMessage(m) {
  if (!m || typeof m !== 'object') return;
  lastMsgAt = performance.now();
  retryCount = 0;
  switch (m.t) {
    case 'welcome':
      setGame(m.game || 'racer');
      $('s-room').textContent = room;
      if (!lobby) enterSetupOrWait();
      break;
    case 'reject':
      fail(m.msg || '無法加入房間');
      break;
    case 'lobby':
      if (m.game) setGame(m.game);
      onLobby(m);
      break;
    case 'st':
      if (m.g === 'brawl') onBrawlStatus(m);
      else if (m.g === 'sumo' || m.g === 'soccer' || m.g === 'dodge') onStickStatus(m);
      else if (m.g === 'draw') onDrawStatus(m);
      else if (m.g === 'raft') onRaftStatus(m);
      else if (m.g === 'poker') onPokerStatus(m);
      else if (m.g === 'blackjack') onBjStatus(m);
      else if (m.g === 'dice') onDiceStatus(m);
      else if (m.g === 'spy') onSpyStatus(m);
      else if (m.g === 'fight') onFightStatus(m);
      else onRaceStatus(m);
      break;
    case 'fx':
      onFx(m);
      break;
    case 'boss':
      onBoss(m);
      break;
    case 'trk':
      onTrackMsg(m);
      break;
    case 'png':
      // 快槍手：主機量網路延遲用，馬上回
      send({ t: 'in', a: 'pong', i: m.i });
      break;
    case 'res':
      results = m.list;
      if (lobby && lobby.phase === 'results') showResult();
      break;
    default:
      break;
  }
}

function me() {
  return lobby && lobby.players.find((p) => p.id === cid);
}

// ── 老闆巡視（摸魚股份有限公司）─────────────────────────
// hide：整個畫面變成一顆「藏！」大按鈕；freeze：半透明警告「別動」，搖桿照樣能用（動了就會被抓）
let bossTimer = 0;
function bossOv(cls, title, sub) {
  const ov = $('c-boss');
  clearTimeout(bossTimer);
  if (!cls) { ov.className = 'boss-ov hidden'; return; }
  ov.className = 'boss-ov ' + cls;
  ov.querySelector('.bo-title').textContent = title;
  ov.querySelector('.bo-sub').textContent = sub || '';
}
function bossHide(e) {
  if (e) e.preventDefault();
  const ov = $('c-boss');
  if (!ov.classList.contains('hide') || !ov.classList.contains('on')) return;
  send({ t: 'in', a: 'hide' });
  vibrate(20);
  bossOv('hide hid', '藏好了…', '希望不是最慢的那個 😅');
}
$('c-boss').addEventListener('pointerdown', bossHide);
addEventListener('keydown', (e) => { if ((e.code === 'Space' || e.code === 'Enter') && $('c-boss').classList.contains('on') && $('c-boss').classList.contains('hide')) bossHide(e); }, true);
function onBoss(m) {
  if (!inPad()) { bossOv(null); return; }
  const hide = m.m === 'hide';
  if (m.s === 'warn') {
    bossOv('warn ' + (hide ? 'hide' : 'freeze'), '👞 叩、叩、叩…', hide ? '有腳步聲！老闆要來了，準備藏牌' : '有腳步聲！老闆要回頭了，準備放開搖桿');
    vibrate([60, 80, 60]);
  } else if (m.s === 'on') {
    if (hide) bossOv('hide on', '老闆來了！', '快按！最慢的會被抓包');
    else bossOv('freeze on', '老闆在看！', '別動！放開搖桿');
    vibrate(220);
  } else if (m.s === 'hid') {
    bossOv('hide hid', '藏好了…', '希望不是最慢的那個 😅');
  } else if (m.s === 'off') {
    if (m.caught) { bossOv('caught', '被抓包了！', m.fine || '被老闆瞄到了'); vibrate([200, 80, 200]); }
    else bossOv('safe', '好險～', hide ? '老闆什麼都沒看到' : '老闆走了，繼續！');
    bossTimer = setTimeout(() => bossOv(null), 1800);
  } else if (m.s === 'gone') {
    if (!$('c-boss').classList.contains('caught') && !$('c-boss').classList.contains('safe')) bossOv(null);
  }
}

function enterSetupOrWait() {
  if (ready) showWait();
  else showSetup();
}

function onLobby(m) {
  const prevPhase = lobby && lobby.phase;
  lobby = m;
  const mine = me();
  if (mine) {
    // 主機可能因為撞色幫你換了顏色
    if (mine.color !== profile.color) { profile.color = mine.color; saveProfile(); if (current === 'c-setup') renderSetup(); }
    ready = mine.ready;
  }
  const playing = m.phase === 'play' && m.racers.includes(cid);
  if (playing) {
    if (!inPad()) enterPad();
  } else if (m.phase === 'results' && m.racers.includes(cid)) {
    if (results) showResult();
  } else if (m.phase === 'lobby') {
    if (prevPhase && prevPhase !== 'lobby') { results = null; showSetup(); }
    else if (current === 'c-connecting' || inPad() || current === 'c-result') enterSetupOrWait();
  } else if (current === 'c-connecting' || inPad()) {
    showWait();
  }
  if (current === 'c-setup') renderColors();
  if (current === 'c-wait') renderWait();
}

// ── 加入畫面 ─────────────────────────────────────────

function showJoin(err) {
  clearTimeout(retryTimer);
  if (net) net.close();
  net = null;
  everConnected = false;
  $('join-err').textContent = err || '';
  $('join-err').classList.toggle('hidden', !err);
  $('code-input').value = room || '';
  show('c-join');
  setTimeout(() => $('code-input').focus(), 50);
}

$('code-btn').onclick = () => {
  const code = normalizeCode($('code-input').value);
  if (code.length < 4) { $('join-err').textContent = '代碼是 4 個字'; $('join-err').classList.remove('hidden'); return; }
  room = code;
  const extra = passthroughQuery();
  history.replaceState(null, '', `?room=${code}` + (extra ? '&' + extra : ''));
  connect();
};
$('code-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('code-btn').click(); });
$('code-input').addEventListener('input', (e) => { e.target.value = normalizeCode(e.target.value); });
$('err-btn').onclick = () => showJoin('');

// ── 設定畫面：分頁 ───────────────────────────────────

let tab = 'chara';
for (const t of document.querySelectorAll('.tab')) {
  t.onclick = () => { tab = t.dataset.tab; renderTabs(); };
}
function renderTabs() {
  for (const t of document.querySelectorAll('.tab')) t.classList.toggle('selected', t.dataset.tab === tab);
  $('pane-chara').classList.toggle('hidden', tab !== 'chara');
  $('pane-gear').classList.toggle('hidden', tab !== 'gear');
  if (tab === 'gear') renderGear();
}

function showSetup() {
  show('c-setup');
  $('name-input').value = profile.name;
  $('name-input').placeholder = placeholderName;
  renderTabs();
  renderSetup();
}

function renderSetup() {
  renderColors();
  renderChara();
  renderGear();
}

function renderGear() {
  if (game === 'brawl') renderWeapons();
  else if (game === 'racer') renderCars();
  else if (game === 'fight') renderHangar();
}

function sendProfile() {
  send({ t: 'prof', ...profileMsg() });
}

function changed() {
  saveProfile();
  sendProfile();
}

// ── 角色設定 ─────────────────────────────────────────

// 六個角色：上方大立繪（可以左右滑或按箭頭切換），下方六格縮圖
function selectChara(id) {
  if (profile.chara === id) return;
  profile.chara = id;
  changed();
  renderChara();
  if (game === 'brawl') renderWeapons();
  vibrate(12);
}

function stepChara(d) {
  const i = CHARACTERS.findIndex((c) => c.id === profile.chara);
  selectChara(CHARACTERS[(i + d + CHARACTERS.length) % CHARACTERS.length].id);
}

let charaShown = '';
function renderChara() {
  const list = $('chara-list');
  if (!list.children.length) {
    for (const c of CHARACTERS) {
      const b = document.createElement('button');
      b.className = 'chara-card';
      b.dataset.id = c.id;
      b.style.setProperty('--cc', c.color);
      b.innerHTML = `<span class="chara-card-name">${c.name}</span><span class="chara-thumb">${charaImg(c.id, 'sprite')}</span>`;
      b.onclick = () => selectChara(c.id);
      list.appendChild(b);
    }
  }
  for (const b of list.children) b.classList.toggle('selected', b.dataset.id === profile.chara);
  const c = charaById(profile.chara);
  if (charaShown !== c.id) {
    charaShown = c.id;
    // 立繪＋旁邊小一點的「拿到東西時」的樣子
    $('chara-art').innerHTML = charaImg(c.id, 'art', 'idle') + `<span class="chara-hold">${charaImg(c.id, 'hold')}<small>拿到東西</small></span>`;
    $('chara-art').closest('.chara-stage').style.setProperty('--cc', c.color);
    $('chara-name').textContent = c.name;
    $('chara-desc').textContent = c.desc;
  }
}

$('chara-prev').onclick = () => stepChara(-1);
$('chara-next').onclick = () => stepChara(1);

function takenColors() {
  const set = new Set();
  if (lobby) for (const p of lobby.players) if (p.id !== cid && !p.bot) set.add(p.color);
  return set;
}

function renderColors() {
  const list = $('color-list');
  const taken = takenColors();
  if (!list.children.length) {
    for (const c of COLORS) {
      const b = document.createElement('button');
      b.className = 'color-dot';
      b.dataset.hex = c.hex;
      b.style.setProperty('--c', c.hex);
      b.setAttribute('aria-label', c.name);
      b.onclick = () => {
        if (b.disabled) return;
        profile.color = c.hex;
        changed();
        renderSetup();
      };
      list.appendChild(b);
    }
  }
  for (const b of list.children) {
    const t = taken.has(b.dataset.hex);
    b.disabled = t;
    b.classList.toggle('taken', t);
    b.classList.toggle('selected', b.dataset.hex === profile.color);
  }
  document.documentElement.style.setProperty('--me', profile.color);
}

let nameTimer = null;
$('name-input').addEventListener('input', (e) => {
  profile.name = Array.from(e.target.value).slice(0, 10).join('');
  saveProfile();
  clearTimeout(nameTimer);
  nameTimer = setTimeout(sendProfile, 300);
});
$('name-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });

// ── 車庫（賽車） ─────────────────────────────────────

function selectCar(id) {
  if (profile.car === id) return;
  profile.car = id;
  changed();
  renderCars();
}

function stepCar(d) {
  const i = CARS.findIndex((c) => c.id === profile.car);
  selectCar(CARS[(i + d + CARS.length) % CARS.length].id);
  spin = -0.6;
}

function renderCars() {
  const list = $('car-list');
  if (!list.children.length) {
    for (const car of CARS) {
      const b = document.createElement('button');
      b.className = 'car-card';
      b.dataset.id = car.id;
      b.innerHTML = `<canvas></canvas><span>${car.name}</span>`;
      b.onclick = () => { selectCar(car.id); spin = -0.6; };
      list.appendChild(b);
    }
  }
  const car = carById(profile.car);
  $('car-name').textContent = car.name;
  $('car-type').textContent = car.type;
  $('car-desc').textContent = car.desc;
  $('car-stats').innerHTML = statBars(car.stats, STAT_LABELS);
  requestAnimationFrame(() => {
    for (const b of list.children) {
      const c = carById(b.dataset.id);
      b.classList.toggle('selected', c.id === profile.car);
      drawCarPreview(b.querySelector('canvas'), c.shape, profile.color, { angle: -Math.PI / 2, scale: 0.8 });
    }
  });
}

function statBars(stats, labels) {
  return Object.entries(stats).map(([k, v]) =>
    `<div class="stat"><span>${labels[k]}</span><div class="bar">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= v ? 'on' : ''}"></i>`).join('')}</div></div>`).join('');
}

$('car-prev').onclick = () => stepCar(-1);
$('car-next').onclick = () => stepCar(1);

// 在展示區左右滑動＝換下一個
function swipe(el, fn) {
  let sx = null;
  el.addEventListener('pointerdown', (e) => { sx = e.clientX; });
  el.addEventListener('pointerup', (e) => {
    if (sx != null && Math.abs(e.clientX - sx) > 40) fn(e.clientX < sx ? 1 : -1);
    sx = null;
  });
  el.addEventListener('pointercancel', () => { sx = null; });
}
swipe($('showcase'), stepCar);
swipe($('chara-art'), stepChara);

// ── 武器庫（彩彈大亂鬥） ─────────────────────────────

function selectWeapon(id) {
  if (profile.weapon === id) return;
  profile.weapon = id;
  changed();
  renderWeapons();
}

function stepWeapon(d) {
  const i = WEAPONS.findIndex((w) => w.id === profile.weapon);
  selectWeapon(WEAPONS[(i + d + WEAPONS.length) % WEAPONS.length].id);
}

function renderWeapons() {
  const list = $('wpn-list');
  if (!list.children.length) {
    for (const w of WEAPONS) {
      const b = document.createElement('button');
      b.className = 'car-card';
      b.dataset.id = w.id;
      b.innerHTML = `<canvas></canvas><span>${w.name}</span>`;
      b.onclick = () => selectWeapon(w.id);
      list.appendChild(b);
    }
  }
  const w = weaponById(profile.weapon);
  $('wpn-name').textContent = w.name;
  $('wpn-type').textContent = w.type;
  $('wpn-desc').textContent = w.desc;
  $('wpn-stats').innerHTML = statBars(w.stats, WEAPON_STAT_LABELS);
  const sp = brawlSpecial(profile.chara);
  $('wpn-sp').innerHTML = `<b>必殺技・${sp.name}</b><span>${sp.desc}（打中人、被打都會集氣，集滿按「必殺技」）</span>`;
  requestAnimationFrame(() => {
    for (const b of list.children) {
      b.classList.toggle('selected', b.dataset.id === profile.weapon);
      drawWeaponIcon(b.querySelector('canvas'), b.dataset.id, profile.color);
    }
  });
}

$('wpn-prev').onclick = () => stepWeapon(-1);
$('wpn-next').onclick = () => stepWeapon(1);
swipe($('wpn-showcase'), stepWeapon);

// 武器庫展示：自己的 Q 版角色拿著武器，左右瞄準、射出彩彈
function drawArmory(canvas, t) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const k = (h / 100) * dpr;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  const W = w * dpr / k;
  const wp = weaponById(profile.weapon);
  const aim = Math.sin(t * 1.3) * 0.35;
  const p = { x: W * 0.32, y: 84, aim, color: profile.color, chara: profile.chara, weapon: wp, vx: 0, vy: 0, dashT: 0, protectUntil: 0, shield: 0 };
  // 飛出去的彩彈
  const span = W * 0.62;
  for (let i = 0; i < 4; i++) {
    const age = (t * 240 / Math.max(0.6, wp.rate * 3) + i * span / 4) % span;
    for (let k2 = 0; k2 < wp.pellets; k2++) {
      const a = aim + (wp.pellets > 1 ? (k2 / (wp.pellets - 1) - 0.5) * wp.spread : 0);
      const x = p.x + Math.cos(a) * (40 + age), y = p.y - 8 + Math.sin(a) * (40 + age);
      if (x > W - 6) continue;
      ctx.fillStyle = profile.color;
      ctx.strokeStyle = '#17244a'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(x, y, wp.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }
  drawFighter(ctx, p, t, { scale: 0.81 });
}

// ── 機庫（停車場機器人對決）：三台機器人、每台三種塗裝 ─────────────

function selectMech(id) {
  if (myMech() === id && profile.mech) return;
  profile.mech = id;
  changed();
  renderHangar();
}
function selectPaint(i) {
  if (profile.paint === i) return;
  profile.paint = i;
  changed();
  renderHangar();
}
function stepMech(d) {
  const i = ROBOT_IDS.indexOf(myMech());
  selectMech(ROBOT_IDS[(i + d + ROBOT_IDS.length) % ROBOT_IDS.length]);
}
const lv5 = (v, lo, hi) => Math.max(1, Math.min(5, Math.round(1 + ((v - lo) / (hi - lo)) * 4)));
function renderHangar() {
  const id = myMech();
  const M = ROBOTS[id];
  preparePaint(id, profile.paint);
  const list = $('mech-list');
  if (!list.children.length) {
    for (const rid of ROBOT_IDS) {
      const b = document.createElement('button');
      b.className = 'car-card';
      b.dataset.id = rid;
      b.innerHTML = `<canvas></canvas><span>${ROBOTS[rid].type}</span>`;
      b.onclick = () => selectMech(rid);
      list.appendChild(b);
    }
  }
  $('mech-name').textContent = M.mech;
  $('mech-type').textContent = M.style;
  $('mech-desc').textContent = M.desc;
  $('mech-stats').innerHTML = statBars({ pow: lv5(M.pow * M.reach, 0.85, 1.05), spd: lv5(M.spd, 0.8, 1.18), hp: lv5(M.hp, 94, 110), jump: lv5(M.jump, 0.9, 1.1) }, { pow: '力量', spd: '速度', hp: '耐打', jump: '跳躍' });
  $('mech-moves').innerHTML = [
    ['技（近）', M.special], ['技（遠）', M.ranged], ['↓＋技', M.special2], ['必殺', M.super],
  ].map(([k, m]) => `<div class="mm"><b>${k}</b><span>${escapeHtml(m.name)}</span><small>${escapeHtml(m.desc || '')}</small></div>`).join('');
  $('paint-list').innerHTML = PAINTS[id].map((pt, i) => `<button class="paint-sw${i === profile.paint ? ' selected' : ''}" data-i="${i}" role="radio" aria-checked="${i === profile.paint}" style="--sw:${pt.swatch}"><i></i><span>${pt.name}</span></button>`).join('');
  for (const b of $('paint-list').children) b.onclick = () => selectPaint(+b.dataset.i);
  for (const b of list.children) {
    b.classList.toggle('selected', b.dataset.id === id);
    drawStillThumb(b.querySelector('canvas'), b.dataset.id, b.dataset.id === id ? profile.paint : 0);
  }
}
// 小縮圖：換好顏色的立繪（換色在背景做，還沒好就過一下再畫）
function drawStillThumb(cv, mech, paint, tries = 0) {
  const img = mechStill(mech, paint);
  const w = cv.clientWidth || 90, h = cv.clientHeight || 70;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  const c = cv.getContext('2d');
  c.scale(dpr, dpr);
  const iw = img && (img.naturalWidth || img.width), ih = img && (img.naturalHeight || img.height);
  if (iw) { const k = Math.min(w / iw, h / ih); c.drawImage(img, (w - iw * k) / 2, h - ih * k, iw * k, ih * k); }
  const done = iw && (paintOf(mech, paint).to == null || img instanceof HTMLCanvasElement);
  if (!done && tries < 40) setTimeout(() => { if (cv.isConnected && myMech() && current === 'c-setup') drawStillThumb(cv, mech, paint, tries + 1); }, 250);
}
$('mech-prev').onclick = () => stepMech(-1);
$('mech-next').onclick = () => stepMech(1);
swipe($('mech-showcase'), stepMech);

// 機庫展示：機器人在停車場的地上待機（每幾秒換一個招式給你看）
function drawHangar(canvas, t) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const k = (h / 420) * dpr;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  const W = (w * dpr) / k;
  // 地板
  const g = ctx.createLinearGradient(0, 300, 0, 420);
  g.addColorStop(0, 'rgba(93,99,109,0)'); g.addColorStop(1, 'rgba(61,66,74,0.55)');
  ctx.fillStyle = g; ctx.fillRect(0, 300, W, 120);
  ctx.strokeStyle = 'rgba(240,240,235,0.5)'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(W * 0.12, 395); ctx.lineTo(W * 0.88, 395); ctx.stroke();
  const id = myMech(), M = ROBOTS[id];
  const show = [null, 'combo', M.special, M.ranged, M.special2, M.super];
  const cyc = Math.floor(t / 3) % show.length;
  let m = show[cyc];
  let mf = Math.floor((t % 3) * 60);
  let label = m ? m.name : '待機';
  // 連擊：拳 → 腳 → 重踢 接著播
  if (m === 'combo') {
    label = '連擊';
    m = null;
    let r = mf;
    for (const s of COMBO_DEMO) { if (r < s.len) { m = s; mf = r; break; } r -= s.len; }
  }
  const f = demoFighter(id, 0, 1, m && mf < (m.len || 40) ? 'attack' : 'idle', { m: m && mf < (m.len || 40) ? m : null, mf, paint: profile.paint, side: 0, color: profile.color });
  ctx.fillStyle = 'rgba(10,10,20,0.35)';
  ctx.beginPath(); ctx.ellipse(W / 2, 395, 120, 18, 0, 0, Math.PI * 2); ctx.fill();
  drawMech(ctx, f, W / 2 - 40, 395, t, { scale: 1.0, paint: profile.paint });
  ctx.fillStyle = '#fbf1d8'; ctx.font = `900 22px ${'system-ui, sans-serif'}`; ctx.textAlign = 'right';
  ctx.fillText(label, W - 16, 34);
}
const COMBO_DEMO = [
  { name: '拳', len: 15, hits: [{ from: 4, to: 6, hb: [30, 175, 150, 238] }] },
  { name: '腳', len: 25, hits: [{ from: 7, to: 10, hb: [30, 95, 188, 178] }] },
  { name: '重踢', len: 32, hits: [{ from: 12, to: 16, hb: [40, 140, 210, 245] }] },
];

// 車庫展示台旋轉、武器庫動畫（只在設定畫面跑，比賽時不耗電）
let spin = -0.6;
let animLast = 0;
function animLoop(now) {
  const dt = Math.min(0.05, (now - animLast) / 1000 || 0);
  animLast = now;
  if (current === 'c-setup' && tab === 'gear' && GAMES[game].gear) {
    spin += dt * 0.9;
    if (game === 'brawl') drawArmory($('wpn-showcase'), now / 1000);
    else if (game === 'fight') drawHangar($('mech-showcase'), now / 1000);
    else drawShowcase($('showcase'), carById(profile.car).shape, profile.color, spin, { face: charaImage(profile.chara, 'face') });
  }
  requestAnimationFrame(animLoop);
}
requestAnimationFrame(animLoop);

$('ready-btn').onclick = () => {
  if (!profile.name.trim()) { profile.name = placeholderName; saveProfile(); }
  sendProfile();
  ready = true;
  send({ t: 'ready', v: true });
  goFullscreen();
  keepAwake();
  showWait();
};

$('edit-btn').onclick = () => {
  ready = false;
  send({ t: 'ready', v: false });
  showSetup();
};

// ── 等待畫面 ─────────────────────────────────────────

function showWait() {
  show('c-wait');
  renderWait();
}

let waitKey = '';
const STAFF_TITLES = ['資深摸魚專員', '茶水間股長', '午休研究員', '打卡機守門員', '會議室潛水員', '準時下班主任', '下午茶採購', '影印機調解員', '週報代筆人', '冷氣遙控器保管員'];
function renderWait() {
  const mine = me();
  const name = (mine && mine.name) || profile.name || placeholderName;
  $('wait-name').textContent = name;
  if (game === 'brawl') {
    const w = weaponById(profile.weapon);
    // 塗地模式：顯示自己在哪一隊，可以換隊
    const t = lobby && lobby.mode === 'turf' && lobby.teams && lobby.teams[cid];
    const o = t === 'red' ? 'blue' : 'red';
    if (t) $('wait-car-name').innerHTML = `你在 <b class="team-tag ${t}">${TEAMS[t].name}</b><button type="button" class="btn team-swap" data-to="${o}">換到${TEAMS[o].name}</button>`;
    else $('wait-car-name').textContent = `${w.name} · ${w.type}`;
  } else if (game === 'racer') {
    const car = carById(profile.car);
    $('wait-car-name').textContent = `${car.name} · ${car.type}`;
  } else if (game === 'soccer' || game === 'dodge') {
    const t = lobby && lobby.teams && lobby.teams[cid];
    const o = t === 'red' ? 'blue' : 'red';
    $('wait-car-name').innerHTML = t ? `你在 <b class="team-tag ${t}">${TEAMS[t].name}</b><button type="button" class="btn team-swap" data-to="${o}">換到${TEAMS[o].name}</button>` : '';
  } else if (game === 'fight') {
    const M = ROBOTS[myMech()];
    $('wait-car-name').textContent = `${M.mech}・${M.type}・${paintOf(M.id, profile.paint).name}`;
  } else {
    $('wait-car-name').textContent = charaById(profile.chara).name;
  }
  if (profile.chara !== waitKey) { waitKey = profile.chara; $('wait-art').innerHTML = charaImg(profile.chara, 'art'); }
  // 員工證：部門＝這款遊戲在公司的哪一層，職稱照名字固定一個（同一個人每次都一樣）
  const fl = floorOf(game);
  const seed = [...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const dept = fl ? `${fl.no} ${(fl.rooms && fl.rooms[game]) || fl.name}` : '摸魚部';
  $('wait-dept').innerHTML = `<b>${escapeHtml(dept)}</b>${STAFF_TITLES[seed % STAFF_TITLES.length]}`;
  const slot = lobby ? Math.max(0, lobby.players.findIndex((p) => p.id === cid)) + 1 : 1;
  $('wait-no').textContent = `No. ${room || '----'}-${String(slot).padStart(2, '0')}`;
  document.documentElement.style.setProperty('--me', profile.color);
  $('w-room').textContent = room;
  const wt = $('wait-track');
  const next = waitInfo();
  if (next) {
    wt.innerHTML = next;
    wt.classList.remove('hidden');
  } else if (lobby && game === 'brawl' && lobby.arena) {
    const md = BRAWL_MODES.find((x) => x.id === lobby.mode);
    wt.innerHTML = `下一場　<b>${escapeHtml(arenaById(lobby.arena).name)}</b>${md ? `・${md.name}` : ''}・${lobby.minutes} 分鐘`;
    wt.classList.remove('hidden');
  } else if (lobby && lobby.track) {
    wt.innerHTML = `下一場　<b>${escapeHtml(trackById(lobby.track).name)}</b>・${lobby.laps} 圈${lobby.items ? '・道具賽' : ''}`;
    wt.classList.remove('hidden');
  }
  const racing = lobby && lobby.phase !== 'lobby' && !lobby.racers.includes(cid);
  $('ready-stamp').classList.toggle('hidden', !!racing);
  $('wait-msg').textContent = racing ? '遊戲進行中，下一場就能加入！' : '等待主機開始…';
  $('edit-btn').classList.toggle('hidden', !!racing);
  $('wait-players').innerHTML = lobby ? lobby.players.map((p) =>
    `<span class="mini" style="--pc:${p.color}">${escapeHtml(p.name)}${p.ready && !p.bot ? ' ✓' : ''}</span>`).join('') : '';
}

// ── 搖桿（共用） ─────────────────────────────────────

function enterPad() {
  releaseAll();
  document.documentElement.style.setProperty('--me', profile.color);
  const name = (me() && me().name) || profile.name || placeholderName;
  if (game === 'sumo' || game === 'soccer' || game === 'dodge') {
    enterStick(name);
  } else if (game === 'draw') {
    enterDraw(name);
  } else if (game === 'raft') {
    enterRaft(name);
  } else if (game === 'poker') {
    enterPoker(name);
  } else if (game === 'blackjack') {
    enterBj(name);
  } else if (game === 'dice') {
    enterDice(name);
  } else if (game === 'spy') {
    enterSpy(name);
  } else if (game === 'fight') {
    enterFight(name);
  } else if (game === 'brawl') {
    for (const k of Object.keys(bin)) bin[k] = 0;
    $('b-name').textContent = name;
    $('b-face').dataset.key = '';
    padFace($('b-face'));
    $('b-rank').textContent = '–';
    $('b-msg').textContent = '準備…';
    $('b-msg').className = 'pad-msg';
    $('b-dead').classList.add('hidden');
    $('sp-label').textContent = brawlSpecial(profile.chara).name;
    $('btn-sp').style.setProperty('--charge', 0);
    $('btn-sp').classList.remove('full');
    show('c-brawl');
  } else {
    for (const k of Object.keys(input)) input[k] = 0;
    $('pad-pos').textContent = '–';
    $('pad-pos').className = 'pad-pos';
    $('pad-lap').textContent = '–';
    $('pad-time').textContent = '0:00.0';
    $('pad-lt').textContent = '–';
    $('pad-best').textContent = '–';
    $('pad-name').textContent = name;
    $('wheel-face').innerHTML = charaImg(profile.chara, 'face');
    $('stick-face').innerHTML = charaImg(profile.chara, 'face');
    setGauge(0);
    showWheel(0);
    $('pad-msg').textContent = '準備…';
    $('pad-msg').className = 'pad-msg';
    show('c-pad');
  }
  keepAwake();
}

// 比賽中每 200ms 補送一次目前狀態（也當作心跳）；其他時候每 2 秒 ping 一下
let lastSent = 0;
setInterval(() => {
  const gap = LIVE_PADS.includes(current) ? 200 : 2000;
  if (connected && performance.now() - lastSent >= gap) {
    if (current === 'c-pad') flushInput();
    else if (current === 'c-brawl' || current === 'c-stick') flushBrawl();
    else if (current === 'c-raft') flushRaft();
    else if (current === 'c-fight') flushFight();
    else { lastSent = performance.now(); send({ t: 'ping' }); }
  }
}, 100);

function releaseAll() {
  fin.x = 0; fin.y = 0;
  steerTouches.clear();
  wheelGrip.clear();
  steerEl.classList.remove('held');
  for (const b of holdButtons) { b.touches.clear(); b.el.classList.remove('active'); }
  for (const s of sticks) s.reset();
  for (const id of ['btn-dash', 'btn-push', 'btn-kick']) $(id).classList.remove('active');
}

// 長按不要跳出選單、不要選取文字
document.addEventListener('contextmenu', (e) => { if (inPad()) e.preventDefault(); });
document.addEventListener('touchmove', (e) => { if (inPad() && !e.target.closest('.scroll-ok')) e.preventDefault(); }, { passive: false });
// 切到背景時放開所有按鍵，免得角色一直衝
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') {
    releaseAll();
    for (const k of Object.keys(input)) input[k] = 0;
    for (const k of Object.keys(bin)) bin[k] = 0;
    for (const k of Object.keys(rin)) rin[k] = 0;
    if (current === 'c-pad') flushInput();
    if (current === 'c-brawl' || current === 'c-stick') flushBrawl();
    if (current === 'c-raft') flushRaft();
  } else {
    keepAwake();
  }
});

// 跳一下就消失的訊息（GO!、圈數、擊倒）
function flashMsg(text, id = 'pad-msg') {
  const msg = $(id);
  msg.textContent = text;
  msg.className = 'pad-msg';
  void msg.offsetWidth;
  msg.className = 'pad-msg go';
}

// ── 賽車搖桿 ─────────────────────────────────────────

const input = { s: 0, g: 0, b: 0, n: 0, it: 0 };

function setInput(k, v) {
  if (input[k] === v) return;
  input[k] = v;
  flushInput();
}

function flushInput() {
  lastSent = performance.now();
  send({ t: 'in', s: input.s, g: input.g, b: input.b, n: input.n, it: input.it });
}

// 方向操作有三種（儀表板右上角的按鈕切換，記在這支手機上）：
//   stick 搖桿：搖桿頭跟著手指左右走，離中間越遠轉越多（推到半邊的一半就打滿），可以直接滑過去換邊
//   wheel 方向盤：抓著方向盤轉，轉 120° 打滿；放開自己回正
//   tilt  體感：傾斜手機轉彎（這時碰方向區就照搖桿算）
const STEER_MODES = ['stick', 'wheel', 'tilt'];
const STEER_LABEL = { stick: '🕹️ 搖桿', wheel: '🎡 方向盤', tilt: '📱 體感' };
const STEER_HINT = { stick: '左右推搖桿轉彎', wheel: '抓著方向盤轉', tilt: '傾斜手機轉彎' };
const WHEEL_LOCK = 120;                 // 方向盤轉幾度算打滿
const steerEl = $('steer');
const steerTouches = new Map();         // pointerId → 方向值（-1~1）
const wheelGrip = new Map();            // 方向盤模式：pointerId → { a: 上一次的角度, w: 目前方向盤角度 }
let steerMode = 'stick';
try { const m = localStorage.getItem('pr-steer'); if (m === 'wheel') steerMode = m; } catch (e) { /* ignore */ }
const q05 = (v) => (Math.abs(v) < 0.06 ? 0 : Math.round(Math.max(-1, Math.min(1, v)) * 20) / 20);
// 搖桿：手指離方向區中間多遠
function stickVal(e) {
  const r = padRect(steerEl), x = padXY(e).x;
  const off = (x - (r.left + r.width / 2)) / (r.width / 2 || 1);
  const v = Math.max(-1, Math.min(1, off / 0.5));
  return Math.abs(v) < 0.1 ? 0 : Math.round(v * 20) / 20;
}
// 方向盤：手指繞著方向盤中心轉了多少（一點一點累加，可以超過半圈；太靠近中心時角度不準就不算）
function wheelAngle(e) {
  const r = padRect(steerEl), p = padXY(e);
  const w = $('wheel').getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const dx = p.x - cx, dy = p.y - cy;
  if (Math.hypot(dx, dy) < Math.max(14, (Math.min(w.width, w.height) || 100) * 0.12)) return null;
  return Math.atan2(dy, dx) * 180 / Math.PI;
}
function showWheel(v) {
  $('wheel').style.transform = `rotate(${(v * WHEEL_LOCK).toFixed(1)}deg)`;
  $('stick-knob').style.setProperty('--sx', v.toFixed(3));
  steerEl.classList.toggle('turning', v !== 0);
}
function updateSteer() {
  const vals = [...steerTouches.values()];
  let s = vals.length ? vals[vals.length - 1] : 0;
  if (!vals.length && steerMode === 'tilt' && tilt.on) s = Math.round(tilt.v * 20) / 20;
  showWheel(s);
  if (Math.sign(s) !== Math.sign(input.s) && s !== 0 && vals.length) vibrate(8);
  setInput('s', s);
}
function steerRelease(id) {
  wheelGrip.delete(id);
  if (steerTouches.delete(id)) { steerEl.classList.toggle('held', steerTouches.size > 0); updateSteer(); }
}
steerEl.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  try { steerEl.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  steerTouches.delete(e.pointerId);
  if (steerMode === 'wheel') {
    // 從方向盤現在的角度接著轉（兩隻手輪流抓也不會跳）
    const cur = steerTouches.size ? [...steerTouches.values()].pop() : 0;
    wheelGrip.set(e.pointerId, { a: wheelAngle(e), w: cur * WHEEL_LOCK });
    steerTouches.set(e.pointerId, cur);
  } else steerTouches.set(e.pointerId, stickVal(e));
  steerEl.classList.add('held');
  updateSteer();
});
steerEl.addEventListener('pointermove', (e) => {
  if (!steerTouches.has(e.pointerId)) return;
  let d;
  const g = wheelGrip.get(e.pointerId);
  if (g) {
    const a = wheelAngle(e);
    if (a === null) return;
    if (g.a !== null) {
      let da = a - g.a;
      if (da > 180) da -= 360; else if (da < -180) da += 360;
      g.w = Math.max(-WHEEL_LOCK, Math.min(WHEEL_LOCK, g.w + da));
    }
    g.a = a;
    d = q05(g.w / WHEEL_LOCK);
  } else d = stickVal(e);
  if (steerTouches.get(e.pointerId) !== d) { steerTouches.set(e.pointerId, d); updateSteer(); }
});
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  steerEl.addEventListener(ev, (e) => steerRelease(e.pointerId));
}

// 體感方向盤：傾斜手機轉彎。感測器很密，最多每 50ms 送一次
let tiltSentAt = 0, tiltTimer = null;
const tilt = new Tilt(() => {
  if (steerTouches.size || current !== 'c-pad' || steerMode !== 'tilt') return;
  const now = performance.now();
  if (now - tiltSentAt >= 50) { tiltSentAt = now; updateSteer(); }
  else if (!tiltTimer) tiltTimer = setTimeout(() => { tiltTimer = null; tiltSentAt = performance.now(); if (!steerTouches.size) updateSteer(); }, 50);
}, () => (rot ? (flip ? 270 : 90) : 0));
function markSteer() {
  const btn = $('steer-btn');
  btn.textContent = STEER_LABEL[steerMode];
  btn.classList.toggle('on', steerMode !== 'stick');
  for (const m of STEER_MODES) steerEl.classList.toggle('mode-' + m, m === steerMode);
  $('steer-hint').textContent = STEER_HINT[steerMode];
  $('c-pad').classList.toggle('tilting', steerMode === 'tilt');
}
let steerSwitching = false;            // 等感測器權限時不要重複切換
async function setSteerMode(m) {
  if (steerSwitching) return;
  steerSwitching = true;
  try { await applySteerMode(m); } finally { steerSwitching = false; }
}
async function applySteerMode(m) {
  if (m === 'tilt') {
    const r = await tilt.enable();
    if (r !== 'ok') { flashMsg(r === 'denied' ? '沒有感測器權限' : '這支手機不支援體感'); m = 'stick'; }
  } else if (tilt.on) tilt.disable();
  steerMode = m;
  for (const id of [...steerTouches.keys()]) steerRelease(id);
  try { localStorage.setItem('pr-steer', m === 'tilt' ? 'stick' : m); } catch (e) { /* ignore */ }
  markSteer();
  updateSteer();
  flashMsg({ stick: '🕹️ 搖桿', wheel: '🎡 方向盤', tilt: '📱 傾斜手機轉彎！' }[m]);
}
$('steer-btn').addEventListener('click', () => setSteerMode(STEER_MODES[(STEER_MODES.indexOf(steerMode) + 1) % STEER_MODES.length]));
markSteer();

const holdButtons = [];
function bindHold(el, onChange) {
  const touches = new Set();
  const refresh = () => {
    el.classList.toggle('active', touches.size > 0);
    onChange(touches.size > 0 ? 1 : 0);
  };
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    touches.add(e.pointerId);
    refresh();
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    el.addEventListener(ev, (e) => { if (touches.delete(e.pointerId)) refresh(); });
  }
  holdButtons.push({ el, touches, refresh });
}
bindHold($('btn-gas'), (v) => setInput('g', v));
bindHold($('btn-brake'), (v) => setInput('b', v));
bindHold($('btn-nitro'), (v) => setInput('n', v));
bindHold($('btn-item'), (v) => setInput('it', v));

// ── 賽車儀表板：轉速表（指針）、小地圖、時間 ─────────────

const GAUGE_MAX = 240;
const D2R = Math.PI / 180;
const gaugeAng = (v) => 135 + (Math.max(0, Math.min(GAUGE_MAX, v)) / GAUGE_MAX) * 270;
(function buildGauge() {
  const pt = (v, r) => { const a = gaugeAng(v) * D2R; return `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`; };
  let h = '<circle class="g-ink" r="57"/><circle class="g-face" r="53"/>';
  h += `<path class="g-red" d="M ${pt(200, 47)} A 47 47 0 0 1 ${pt(GAUGE_MAX, 47)}"/>`;
  for (let v = 0; v <= GAUGE_MAX; v += 10) {
    const major = v % 40 === 0;
    h += `<path class="${major ? 'g-tick major' : 'g-tick'}" d="M ${pt(v, major ? 39 : 44)} L ${pt(v, 51)}"/>`;
    // 0 和最大值不標數字，留位置給下面的數字時速
    if (major && v > 0 && v < GAUGE_MAX) { const [x, y] = pt(v, 30).split(' '); h += `<text class="g-num" x="${x}" y="${y}">${v}</text>`; }
  }
  h += '<g id="needle"><path class="g-needle" d="M -3.2 6 L 0 -47 L 3.2 6 Z"/></g><circle class="g-cap" r="6.5"/>';
  $('gauge').innerHTML = h;
})();
function setGauge(kmh, boost) {
  $('needle').style.transform = `rotate(${(gaugeAng(kmh) - 270).toFixed(1)}deg)`;
  $('pad-speed').textContent = kmh;
  const gear = kmh < 2 ? 'N' : 1 + [22, 50, 82, 118, 155].filter((t) => kmh >= t).length;
  $('pad-gear').textContent = gear;
  $('gauge-box').classList.toggle('boost', !!boost);
  $('gauge-box').classList.toggle('redline', kmh >= 200);
}
const fmtRace = (ds) => {
  if (ds == null || ds < 0) return '–';
  const t = ds / 10, mm = Math.floor(t / 60), ss = t - mm * 60;
  return `${mm}:${ss < 10 ? '0' : ''}${ss.toFixed(1)}`;
};

// 小地圖：賽道線（向主機要一次）＋每台車的點；自己是大一點、有白框的那個
const map = { key: '', pts: null, w: 100, cars: [], cn: [], bg: null, fit: null, reqAt: 0, pos: null };
function onTrackMsg(m) {
  if (!Array.isArray(m.pts) || m.pts.length < 8) return;
  Object.assign(map, { key: m.k, pts: m.pts, w: m.w || 100, cars: m.cars || [], cn: m.cn || [], night: !!m.night, bg: null });
  drawMap();
}
function mapCanvas() {
  const cv = $('pad-map');
  const box = cv.parentElement;
  const w = box.clientWidth, h = box.clientHeight;
  if (!w || !h) return null;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); map.bg = null;
  }
  return { cv, w, h, dpr };
}
function buildMapBg(c) {
  const p = map.pts;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
  const pad = map.w * 0.6 + 14;
  x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  const s = Math.min(c.w / (x1 - x0), c.h / (y1 - y0));
  const ox = (c.w - (x1 - x0) * s) / 2 - x0 * s, oy = (c.h - (y1 - y0) * s) / 2 - y0 * s;
  map.fit = { s, ox, oy };
  const bg = document.createElement('canvas');
  bg.width = c.cv.width; bg.height = c.cv.height;
  const g = bg.getContext('2d');
  g.setTransform(c.dpr, 0, 0, c.dpr, 0, 0);
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.beginPath();
  for (let i = 0; i < p.length; i += 2) { const x = ox + p[i] * s, y = oy + p[i + 1] * s; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
  g.closePath();
  const tw = Math.max(5, map.w * s);
  g.strokeStyle = '#1b1a1f'; g.lineWidth = tw + 5; g.stroke();
  g.strokeStyle = map.night ? '#c3c8d8' : '#e9e2cf'; g.lineWidth = tw; g.stroke();
  g.strokeStyle = 'rgba(27,26,31,0.35)'; g.lineWidth = 1; g.setLineDash([4, 4]); g.stroke(); g.setLineDash([]);
  // 起終點線（黑白格）
  const ax = p[0], ay = p[1], bx = p[2], by = p[3];
  const a = Math.atan2(by - ay, bx - ax);
  g.save(); g.translate(ox + ax * s, oy + ay * s); g.rotate(a);
  const cw = tw / 4;
  for (let k = 0; k < 4; k++) for (let r = 0; r < 2; r++) { g.fillStyle = (k + r) % 2 ? '#1b1a1f' : '#fff'; g.fillRect(-cw + r * cw, -tw / 2 + k * cw, cw, cw); }
  g.restore();
  // 彎道編號（跟主畫面的黃色牌子一樣）
  g.font = '900 9px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const [x, y, n] of map.cn) {
    const px = ox + x * s, py = oy + y * s;
    g.fillStyle = '#ffcf33'; g.strokeStyle = '#1b1a1f'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(px, py, 6.5, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#1b1a1f'; g.fillText(String(n), px, py + 0.5);
  }
  map.bg = bg;
}
function drawMap() {
  if (!map.pts || current !== 'c-pad') return;
  const c = mapCanvas();
  if (!c) return;
  if (!map.bg) buildMapBg(c);
  const g = c.cv.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, c.cv.width, c.cv.height);
  g.drawImage(map.bg, 0, 0);
  const pos = map.pos;
  if (!pos) return;
  g.setTransform(c.dpr, 0, 0, c.dpr, 0, 0);
  const { s, ox, oy } = map.fit;
  let mine = null;
  for (let j = 0; j < map.cars.length && j * 2 + 1 < pos.length; j++) {
    const [color, isMe] = map.cars[j];
    const x = ox + pos[j * 2] * s, y = oy + pos[j * 2 + 1] * s;
    if (isMe) { mine = [x, y, color]; continue; }
    g.fillStyle = color; g.strokeStyle = '#1b1a1f'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill(); g.stroke();
  }
  if (mine) {
    const [x, y, color] = mine;
    const pulse = 9 + Math.sin(performance.now() / 160) * 2;
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 2;
    g.beginPath(); g.arc(x, y, pulse, 0, Math.PI * 2); g.stroke();
    g.fillStyle = color; g.strokeStyle = '#1b1a1f'; g.lineWidth = 2.5;
    g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(x, y, 2, 0, Math.PI * 2); g.fill();
  }
}
window.addEventListener('resize', () => { map.bg = null; drawMap(); });

function onRaceStatus(m) {
  if (current !== 'c-pad') return;
  const pos = $('pad-pos');
  pos.innerHTML = `${m.p}<small>/${m.n}</small>`;
  pos.className = 'pad-pos' + (m.p <= 3 ? ' p' + m.p : '');
  $('pad-lap').innerHTML = m.f ? 'GOAL' : `${m.l}<small>/${m.L}</small>`;
  $('pad-time').textContent = fmtRace(m.rt || 0);
  $('pad-lt').textContent = m.f ? '–' : fmtRace(m.lt);
  $('pad-best').textContent = m.bl > 0 ? fmtRace(m.bl) : '–';
  const kmh = Math.round((m.sp || 0) * 0.72);
  setGauge(kmh, m.bo || m.tu);
  // 小地圖：沒有這場的賽道資料就跟主機要（最多一秒一次）
  if (m.tk && m.tk !== map.key && performance.now() - map.reqAt > 1000) {
    map.reqAt = performance.now();
    send({ t: 'in', q: 'trk' });
  }
  if (Array.isArray(m.cx)) { map.pos = m.cx; drawMap(); }
  const nb = $('btn-nitro');
  nb.style.setProperty('--charge', m.ni);
  nb.classList.toggle('full', m.ni >= 0.99 && !m.bo);
  nb.classList.toggle('boosting', !!m.bo);
  // 道具賽：道具按鈕（抽道具時圖示快速切換）
  const pedals = document.querySelector('#c-pad .pedals');
  pedals.classList.toggle('items', !!m.im);
  if (m.im) {
    const ib = $('btn-item');
    const kind = m.it || '';
    const icon = m.ir ? ITEMS[ITEM_KINDS[Math.floor(Math.random() * ITEM_KINDS.length)]].icon : kind ? ITEMS[kind].icon : '？';
    $('item-icon').textContent = icon;
    $('item-name').textContent = m.ir ? '抽道具…' : kind ? ITEMS[kind].name : '道具';
    ib.classList.toggle('empty', !kind);
    ib.classList.toggle('rolling', !!m.ir);
    ib.classList.toggle('ready', !!kind && !m.ir);
  }
  $('c-pad').classList.toggle('shielded', !!m.sh);
  $('c-pad').classList.toggle('spinning', !!m.sn);
  const msg = $('pad-msg');
  if (m.ph === 'count') { msg.textContent = m.c > 0 ? String(m.c) : ''; msg.className = 'pad-msg count'; }
  else if (m.f) { msg.textContent = `🏁 第 ${m.f} 名`; msg.className = 'pad-msg done'; }
  else if (m.w) { msg.textContent = '⚠ 逆向了！回頭'; msg.className = 'pad-msg warn'; }
  else if (msg.classList.contains('count') || msg.classList.contains('warn')) { msg.textContent = ''; msg.className = 'pad-msg'; }
}

// ── 射擊雙搖桿 ───────────────────────────────────────

const bin = { mx: 0, my: 0, ax: 0, ay: 0, d: 0, k: 0 };
let brawlTimer = null;
let brawlSentAt = 0;

function flushBrawl() {
  clearTimeout(brawlTimer);
  brawlTimer = null;
  lastSent = brawlSentAt = performance.now();
  const r = (v) => Math.round(v * 100) / 100;
  send({ t: 'in', mx: r(bin.mx), my: r(bin.my), ax: r(bin.ax), ay: r(bin.ay), d: bin.d, k: bin.k });
}

// 搖桿一直在動，最多每 40ms 送一次，最後一次一定會送到
function queueBrawl(now = false) {
  if (now || performance.now() - brawlSentAt >= 40) flushBrawl();
  else if (!brawlTimer) brawlTimer = setTimeout(flushBrawl, 40);
}

// 浮動搖桿：手指放哪裡，搖桿中心就在哪裡
const sticks = [];
function makeStick(zone, onMove) {
  const base = zone.querySelector('.stick-base');
  const knob = zone.querySelector('.stick-knob');
  let pid = null, cx = 0, cy = 0;
  const reset = () => {
    pid = null;
    zone.classList.remove('active');
    base.style.left = ''; base.style.top = '';
    knob.style.transform = '';
    onMove(0, 0, true);
  };
  const move = (e) => {
    const R = base.offsetWidth * 0.42;
    const q = padXY(e);
    let dx = q.x - cx, dy = q.y - cy;
    const d = Math.hypot(dx, dy);
    if (d > R) { dx *= R / d; dy *= R / d; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    onMove(dx / R, dy / R, false);
  };
  zone.addEventListener('pointerdown', (e) => {
    if (pid !== null) return;
    e.preventDefault();
    pid = e.pointerId;
    try { zone.setPointerCapture(pid); } catch (err) { /* ignore */ }
    const r = padRect(zone), q = padXY(e);
    cx = q.x; cy = q.y;
    base.style.left = `${cx - r.left}px`;
    base.style.top = `${cy - r.top}px`;
    zone.classList.add('active');
    move(e);
  });
  zone.addEventListener('pointermove', (e) => { if (e.pointerId === pid) move(e); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    zone.addEventListener(ev, (e) => { if (e.pointerId === pid) reset(); });
  }
  const s = { reset };
  sticks.push(s);
  return s;
}
makeStick($('stick-move'), (x, y, end) => { bin.mx = x; bin.my = y; queueBrawl(end); });
makeStick($('stick-aim'), (x, y, end) => { bin.ax = x; bin.ay = y; queueBrawl(end); });
bindHold($('btn-dash'), (v) => { if (bin.d !== v) { bin.d = v; if (v) vibrate(10); queueBrawl(true); } });
bindHold($('btn-sp'), (v) => { if (bin.k !== v) { bin.k = v; if (v) vibrate(15); queueBrawl(true); } });
makeStick($('stick-solo'), (x, y, end) => { bin.mx = x; bin.my = y; queueBrawl(end); });
bindHold($('btn-push'), (v) => { if (bin.d !== v) { bin.d = v; if (v) vibrate(12); queueBrawl(true); } });
bindHold($('btn-kick'), (v) => { if (bin.k !== v) { bin.k = v; if (v) vibrate(12); queueBrawl(true); } });

// 被打的方向：螢幕邊緣那一側閃紅光（電視和手機都是橫的，電視左邊＝手機左邊）
function hitDir(box, from) {
  const c = Math.cos(from), s = Math.sin(from), k = Math.max(Math.abs(c), Math.abs(s)) || 1;
  const el = document.createElement('div');
  el.className = 'hitdir';
  el.style.setProperty('--hx', `${50 + (c / k) * 50}%`);
  el.style.setProperty('--hy', `${50 + (s / k) * 50}%`);
  box.appendChild(el);
  while (box.querySelectorAll('.hitdir').length > 3) box.querySelector('.hitdir').remove();
  setTimeout(() => el.remove(), 650);
}

function onBrawlStatus(m) {
  if (current !== 'c-brawl') return;
  const rk = $('b-rank');
  rk.innerHTML = `${m.rk}<sup>${ORD(m.rk)}</sup><small>/${m.n}</small>`;
  rk.className = 'pad-pos small' + (m.rk <= 3 ? ' p' + m.rk : '');
  $('b-hp').style.width = `${m.hp}%`;
  $('b-hp').className = m.hp > 60 ? '' : m.hp > 30 ? 'mid' : 'low';
  $('b-sh').style.width = `${Math.min(100, m.sh * 2)}%`;
  $('b-hp-num').textContent = m.hp;
  $('b-ko').textContent = m.tf ? m.ko : m.pts != null && m.pts !== m.ko ? `${m.ko}（${m.pts} 分）` : m.ko;
  $('b-de').textContent = m.de;
  $('b-time').textContent = `${Math.floor(m.tl / 60)}:${String(m.tl % 60).padStart(2, '0')}`;
  $('b-time').classList.toggle('urgent', m.ph === 'run' && m.tl <= 10);
  $('btn-dash').style.setProperty('--charge', 1 - m.dash);
  $('btn-dash').classList.toggle('full', m.dash <= 0);
  $('btn-sp').style.setProperty('--charge', m.sp || 0);
  $('btn-sp').classList.toggle('full', m.sp >= 1);
  $('b-buffs').innerHTML = (m.rapid ? `<span style="--pc:${POWERS.rapid.color}">連射加速</span>` : '') + (m.speed ? `<span style="--pc:${POWERS.speed.color}">加速鞋</span>` : '') +
    (m.tri ? `<span style="--pc:${POWERS.triple.color}">三向彈</span>` : '') +
    (m.sh > 0 ? `<span style="--pc:${POWERS.shield.color}">護盾</span>` : '') + (m.stk >= 2 ? `<span style="--pc:#e23a2c">🔥 ${m.stk} 連殺</span>` : '') +
    (m.zz ? '<span style="--pc:#6b4fb0">💤 睡著了</span>' : '') + (m.zen ? '<span style="--pc:#d9a632">佛系結界</span>' : '') + (m.bar ? '<span style="--pc:#e23a2c">連發掃射</span>' : '');
  // 塗地：自己的隊、兩隊塗了幾 %；懸賞：自己被懸賞、或懸賞的是誰
  const extra = (m.tf ? `<span class="turf-chip"><b class="team-tag ${m.tm}">${TEAMS[m.tm].name}</b> 紅 ${m.cr}% : ${m.cb}% 藍・你塗了 ${m.pt}%</span>` : '') +
    (m.bt ? `<span class="bounty-chip me">💰 你被懸賞了！${m.tf ? '' : `被打倒對方 +${m.bb}`}</span>` : m.bn ? `<span class="bounty-chip">💰 打倒 ${escapeHtml(m.bn)} ${m.tf ? '潑大漆' : `+${m.bb} 分`}</span>` : '');
  if (extra) $('b-buffs').insertAdjacentHTML('afterbegin', extra);
  padFace($('b-face'), !m.dead && !!(m.rapid || m.speed || m.tri), m.tri ? '🔱' : m.rapid ? '⚡' : m.speed ? '👟' : '');
  const dead = $('b-dead');
  dead.classList.toggle('hidden', !m.dead);
  if (m.dead) $('b-dead-num').textContent = m.dead;
  const msg = $('b-msg');
  if (m.ph === 'count') { msg.textContent = m.c > 0 ? String(m.c) : ''; msg.className = 'pad-msg count'; }
  else if (msg.classList.contains('count')) { msg.textContent = ''; msg.className = 'pad-msg'; }
}

// 電腦鍵盤也能玩（方便測試）
// 賽車：方向鍵／WASD、空白鍵＝氮氣；射擊：WASD 移動、方向鍵瞄準射擊、空白鍵衝刺
const keysDown = new Set();
function applyKeys() {
  const k = (...c) => c.some((x) => keysDown.has(x));
  if (current === 'c-pad') {
    const l = k('ArrowLeft', 'KeyA'), r = k('ArrowRight', 'KeyD');
    setInput('s', l === r ? 0 : l ? -1 : 1);
    setInput('g', k('ArrowUp', 'KeyW') ? 1 : 0);
    setInput('b', k('ArrowDown', 'KeyS') ? 1 : 0);
    setInput('n', k('Space', 'ShiftLeft') ? 1 : 0);
    setInput('it', k('KeyE', 'KeyQ', 'Enter') ? 1 : 0);
  } else if (current === 'c-stick') {
    bin.mx = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0);
    bin.my = (k('KeyS', 'ArrowDown') ? 1 : 0) - (k('KeyW', 'ArrowUp') ? 1 : 0);
    bin.d = k('Space', 'ShiftLeft') ? 1 : 0;
    bin.k = k('KeyJ', 'KeyK', 'Enter') ? 1 : 0;
    queueBrawl(true);
  } else if (current === 'c-fight') {
    fin.x = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0);
    fin.y = (k('KeyW', 'ArrowUp', 'Space') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0);
    flushFight();
  } else if (current === 'c-raft') {
    rin.l = k('ArrowLeft', 'KeyA') ? 1 : 0;
    rin.r = k('ArrowRight', 'KeyD') ? 1 : 0;
    rin.j = k('Space', 'ArrowUp', 'KeyW', 'Enter', 'KeyJ', 'KeyK') ? 1 : 0;
    flushRaft();
  } else if (current === 'c-brawl') {
    bin.mx = (k('KeyD') ? 1 : 0) - (k('KeyA') ? 1 : 0);
    bin.my = (k('KeyS') ? 1 : 0) - (k('KeyW') ? 1 : 0);
    bin.ax = (k('ArrowRight') ? 1 : 0) - (k('ArrowLeft') ? 1 : 0);
    bin.ay = (k('ArrowDown') ? 1 : 0) - (k('ArrowUp') ? 1 : 0);
    bin.d = k('Space') ? 1 : 0;
    bin.k = k('KeyE', 'KeyQ', 'Enter') ? 1 : 0;
    queueBrawl(true);
  }
}
const KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space', 'ShiftLeft', 'KeyJ', 'KeyK', 'Enter', 'KeyE', 'KeyQ']);
// 機器人對決的按鈕：J 拳、K 腳、L 技、I 必殺（按下去才算一次）
const FIGHT_KEYS = { KeyJ: 'p', KeyK: 'k', KeyL: 's', KeyI: 'x', KeyU: 'x' };
addEventListener('keydown', (e) => {
  if (current === 'c-fight' && FIGHT_KEYS[e.code]) { e.preventDefault(); if (!e.repeat) fightPress(FIGHT_KEYS[e.code]); return; }
  if (!LIVE_PADS.includes(current) || !KEYS.has(e.code)) return;
  e.preventDefault();
  keysDown.add(e.code);
  applyKeys();
});
addEventListener('keyup', (e) => {
  if (!KEYS.has(e.code)) return;
  keysDown.delete(e.code);
  if (LIVE_PADS.includes(current)) applyKeys();
});

// ── 停車場機器人對決：手機是遙控器 ───────────────────────
// 搖桿：左右走、↑跳、↓蹲、往後拉（背對對手）＝擋；按鈕按下去就送一次（拳 p、腳 k、技 s、必殺 x）

const fin = { x: 0, y: 0 };
let finSent = '', finSentAt = 0;
function flushFight() {
  const key = fin.x + ',' + fin.y;
  lastSent = performance.now();
  if (key === finSent && performance.now() - finSentAt < 180) return;
  finSent = key; finSentAt = performance.now();
  send({ t: 'in', a: 'fs', x: fin.x, y: fin.y });
}
function fightPress(b) {
  send({ t: 'in', a: 'fb', b });
  vibrate(b === 'x' ? 25 : 8);
  const el = $('fb-' + b);
  if (el) { el.classList.remove('tap'); void el.offsetWidth; el.classList.add('tap'); }
}
makeStick($('stick-fight'), (x, y, end) => {
  // 推過一點點才算：左右 0.35、上下 0.5（往上推比較不會誤跳）
  const nx = Math.abs(x) > 0.35 ? Math.sign(x) : 0;
  const ny = y < -0.5 ? 1 : y > 0.5 ? -1 : 0;
  if (nx === fin.x && ny === fin.y && !end) return;
  if (ny === 1 && fin.y !== 1) vibrate(6);
  fin.x = nx; fin.y = ny;
  finSent = '';
  flushFight();
});
for (const b of ['p', 'k', 's', 'x']) {
  $('fb-' + b).addEventListener('pointerdown', (e) => { e.preventDefault(); fightPress(b); });
}

function enterFight(name) {
  fin.x = 0; fin.y = 0; finSent = '';
  const M = ROBOTS[myMech()];
  $('fp-name').textContent = name;
  $('fp-mech').textContent = `${M.mech}・${paintOf(M.id, profile.paint).name}`;
  $('fp-face').dataset.key = '';
  padFace($('fp-face'));
  $('fp-msg').textContent = '準備…';
  $('fp-msg').className = 'pad-msg';
  $('fp-sleep').classList.add('hidden');
  $('fp-wait').classList.add('hidden');
  $('fb-x').style.setProperty('--charge', 0);
  $('fb-x').classList.remove('full');
  show('c-fight');
}

const dots = (n, on) => Array.from({ length: n }, (_, i) => `<i class="${i < on ? 'on' : ''}"></i>`).join('');
function onFightStatus(m) {
  if (current !== 'c-fight') return;
  const wait = $('fp-wait');
  if (!m.in) {
    wait.classList.remove('hidden');
    let title = '觀戰中', sub = '';
    if (m.ph === 'done') { title = '比賽結束'; sub = '看主畫面的頒獎台'; }
    else if (!m.al) { title = '被淘汰了…'; sub = `${m.w} 勝 ${m.l} 敗・看別人打吧`; }
    else if (m.nx) { title = `下一場：VS ${m.op}`; sub = '拿好遙控器，馬上開打！'; }
    else if (m.md === 'king') { title = '排隊中'; sub = `${m.q > 0 ? `前面還有 ${m.q} 場` : '快輪到你了'}・目前 ${m.w} 勝 ${m.l} 敗`; }
    else { sub = m.q > 0 ? `再 ${m.q} 場輪到你` : m.st || ''; }
    $('fp-wait-title').textContent = title;
    $('fp-wait-sub').textContent = sub;
    $('fp-sleep').classList.add('hidden');
    return;
  }
  wait.classList.add('hidden');
  $('fp-hp').style.width = `${m.hp}%`;
  $('fp-hp').className = m.hp > 50 ? '' : m.hp > 25 ? 'mid' : 'low';
  $('fp-ohp').style.width = `${m.ohp}%`;
  $('fp-op').textContent = m.op;
  $('fp-opm').textContent = m.om;
  $('fp-op').parentElement.parentElement.parentElement.style.setProperty('--pc', m.oc);
  $('fp-wins').innerHTML = dots(m.need, m.rw);
  $('fp-owins').innerHTML = dots(m.need, m.ow);
  $('fp-time').textContent = m.tl;
  $('fp-time').classList.toggle('urgent', m.ph === 'fight' && m.tl <= 10);
  $('fp-round').textContent = `ROUND ${m.rd}`;
  const g = m.ga / m.gc;
  const x = $('fb-x');
  x.style.setProperty('--charge', Math.min(1, g));
  x.classList.toggle('full', g >= 1);
  $('fb-x-sub').textContent = g >= 2 ? '×2' : g >= 1 ? 'OK!' : `${Math.floor(Math.min(1, g) * 100)}%`;
  $('fb-s-sub').textContent = m.far ? '遠程' : '近身';
  $('fb-s').classList.toggle('far', !!m.far);
  $('fp-sleep').classList.toggle('hidden', !m.sl);
  const msg = $('fp-msg');
  if (m.cb >= 3 && !msg.classList.contains('go')) { msg.textContent = `${m.cb} 連段！`; msg.className = 'pad-msg'; }
}

// ── 摔角擂台、三對三足球：單搖桿 ───────────────────────

// 頭像：拿到球或道具時換成拿東西的頭像（表情也不一樣），右下角放一個小圖示；換的瞬間彈一下
function padFace(el, holding = false, badge = '') {
  const key = (holding ? 'hold:' : 'face:') + profile.chara + ':' + badge;
  if (el.dataset.key === key) return;
  const was = el.dataset.key;
  el.dataset.key = key;
  el.innerHTML = charaImg(profile.chara, holding ? 'holdFace' : 'face') + (holding && badge ? `<i class="face-badge">${badge}</i>` : '');
  el.classList.toggle('holding', holding);
  if (was) { el.classList.remove('swap'); void el.offsetWidth; el.classList.add('swap'); }
}

function enterStick(name) {
  for (const k of Object.keys(bin)) bin[k] = 0;
  const soccer = game === 'soccer';
  const dodge = game === 'dodge';
  $('k-name').textContent = name;
  $('k-face').dataset.key = '';
  padFace($('k-face'));
  $('k-stat').textContent = '';
  $('k-score').innerHTML = '';
  $('k-msg').textContent = '準備…';
  $('k-msg').className = 'pad-msg';
  $('k-out').classList.add('hidden');
  const kick = $('btn-kick');
  kick.classList.toggle('hidden', !soccer && !dodge);
  kick.classList.remove('ready', 'max');
  kick.style.setProperty('--pw', 0);
  kick.querySelector('span').textContent = dodge ? '丟球' : '射門';
  kick.dataset.sfx = dodge ? 'WHAM!' : 'BOOM!';
  const push = $('btn-push');
  push.querySelector('span').textContent = dodge ? '接球' : soccer ? '衝刺' : '衝撞';
  push.dataset.sfx = dodge ? 'CATCH!' : soccer ? 'ZOOM!' : 'SLAM!';
  document.getElementById('c-stick').className = 'screen ' + game;
  show('c-stick');
}

function onStickStatus(m) {
  if (current !== 'c-stick') return;
  const push = $('btn-push');
  const msg = $('k-msg');
  // 分隊的遊戲：搖桿的球換成自己隊伍的顏色
  const zone = $('stick-solo');
  const tm = m.g === 'soccer' || m.g === 'dodge' ? m.tm : '';
  zone.classList.toggle('team-red', tm === 'red');
  zone.classList.toggle('team-blue', tm === 'blue');
  if (m.g === 'dodge') {
    // 躲避球：按住「丟球」蓄力、放開丟；「接球」在球飛來前一瞬間按
    push.style.setProperty('--charge', 1 - m.cc);
    push.classList.toggle('full', m.cc <= 0 && !m.has);
    push.classList.toggle('stance', !!m.cat);
    const kick = $('btn-kick');
    kick.classList.toggle('ready', !!m.has && m.ch <= 0);
    kick.classList.toggle('max', !!m.has && m.ch >= 1);
    const spOk = m.sp >= 1;
    kick.classList.toggle('sp', spOk && !!m.has);
    kick.style.setProperty('--pw', m.has ? m.ch : 0);
    kick.querySelector('span').textContent = !m.has ? '丟球' : m.ch >= 1 ? (spOk ? '必殺!' : 'MAX!') : m.ch > 0 ? '蓄力…' : spOk ? '必殺球' : '丟球';
    kick.classList.toggle('empty', !m.has);
    const t = TEAMS[m.tm];
    $('k-stat').innerHTML = `<b class="team-tag ${m.tm}">${t.name}</b>・${m.out ? '<b class="ks-outfield">外場</b>' : '內場'}・打中 ${m.hits}・接住 ${m.catches}`;
    const clock = `${Math.floor(m.tl / 60)}:${String(m.tl % 60).padStart(2, '0')}`;
    $('k-score').innerHTML = `<span class="sc red${m.tm === 'red' ? ' me' : ''}">紅 ${m.wr}</span><b>:</b><span class="sc blue${m.tm === 'blue' ? ' me' : ''}">${m.wb} 藍</span>`
      + `<span class="ks-time${m.tl <= 10 && m.ph === 'run' ? ' urgent' : ''}">${clock}</span><span class="ks-in">場內 紅${m.ir}・藍${m.ib}</span>`
      + `<span class="ks-sp${spOk ? ' full' : ''}" style="--sp:${Math.min(1, m.sp || 0)}"><i></i><em>${spOk ? '必殺OK' : '必殺'}</em></span>`
      + (m.zz ? '<span class="ks-tip zz">被枕頭催眠了… Zzz（動不了、接不了球）</span>' : m.out ? '<span class="ks-tip">在外場撿球打中對手就能回內場</span>' : '');
    $('k-out').classList.add('hidden');
    $('c-stick').classList.toggle('outfield', !!m.out);
    $('c-stick').classList.toggle('holding', !!m.has);
    padFace($('k-face'), !!m.has, '<b class="fb-ball"></b>');
  } else if (m.g === 'sumo') {
    push.style.setProperty('--charge', 1 - m.dash);
    push.classList.toggle('full', m.dash <= 0);
    $('k-stat').textContent = `ROUND ${m.rd}/${m.R}`;
    const pw = { giant: '💪 變大中', energy: '⚡ 連續衝撞', chair: '🪑 拿著鐵椅', banana: '🍌 滑倒了', stun: '😵 被反摔了' }[m.pw];
    const held = { giant: '💪', energy: '⚡', chair: '🪑' }[m.pw];
    padFace($('k-face'), !!held && !!m.up, held || '');
    $('k-score').innerHTML = `<span class="ks-pts">★ ${m.pts}</span><span>丟出 ${m.ko} 人</span><span>台上 ${m.left} 人</span>` +
      (pw ? `<span class="ks-pw ${m.pw}">${pw}</span>` : '') + (m.wd ? `<span class="ks-wind">強風 ${m.wd}</span>` : '') +
      // 被逼到繩邊時提醒反制：搖桿往中間推＝撐住；對方衝過來按衝撞＝反摔
      (m.up && m.nr && m.ph === 'run' ? `<span class="ks-tip rope${m.br ? ' on' : ''}">${m.br ? '🛡️ 撐住中！對方衝過來時按「衝撞」＝反摔' : '⚠️ 背靠繩子！搖桿往台中間推＝撐住'}</span>` : '');
    const out = $('k-out');
    $('k-out-title').textContent = '被丟出場外了！';
    out.classList.toggle('hidden', !!m.up || m.ph === 'count');
    if (m.ph === 'end' && m.up) { msg.textContent = '你撐到最後！'; msg.className = 'pad-msg done'; }
  } else {
    push.style.setProperty('--charge', 1 - m.dash);
    push.classList.toggle('full', m.dash <= 0);
    const mine = TEAMS[m.tm];
    // 自己的隊＋往哪邊踢（電視上紅隊在左、往右攻；藍隊在右、往左攻），免得踢烏龍球
    const atk = m.tm === 'red' ? '往右踢 ➜' : '⬅ 往左踢';
    $('k-stat').innerHTML = `<b class="team-tag ${m.tm}">${mine.name}</b><b class="atk-dir ${m.tm}">${atk}</b>・進球 ${m.gl}`;
    $('k-score').innerHTML = `<span class="sc red${m.tm === 'red' ? ' me' : ''}">紅 ${m.r}</span><b>:</b><span class="sc blue${m.tm === 'blue' ? ' me' : ''}">${m.b} 藍</span><span class="ks-time${m.tl <= 10 && m.ph === 'run' ? ' urgent' : ''}">${Math.floor(m.tl / 60)}:${String(m.tl % 60).padStart(2, '0')}</span>`;
    $('btn-kick').classList.toggle('ready', !!m.has);
    $('k-out').classList.toggle('hidden', !m.stun);
    if (m.stun) { $('k-out-title').textContent = '被鏟倒了！'; }
  }
  if (m.ph === 'count') { msg.textContent = m.c > 0 ? String(m.c) : ''; msg.className = 'pad-msg count'; }
  else if (msg.classList.contains('count')) { msg.textContent = ''; msg.className = 'pad-msg'; }
}

// ── 激流泛舟：◀ ▶ 和跳 ────────────────────────────────

const rin = { l: 0, r: 0, j: 0 };
const rs = { c: -1, out: false };

function flushRaft() {
  lastSent = performance.now();
  send({ t: 'in', l: rin.l, r: rin.r, j: rin.j });
}
function setRaft(k, v) {
  if (rin[k] === v) return;
  rin[k] = v;
  if (k === 'j' && v) vibrate(15);
  flushRaft();
}
bindHold($('btn-rl'), (v) => setRaft('l', v));
bindHold($('btn-rr'), (v) => setRaft('r', v));
bindHold($('btn-rj'), (v) => setRaft('j', v));

function enterRaft(name) {
  for (const k of Object.keys(rin)) rin[k] = 0;
  rs.c = -1; rs.out = false;
  $('rf-name').textContent = name;
  $('rf-face').innerHTML = charaImg(profile.chara, 'face');
  $('rf-stat').textContent = '準備出發';
  $('rf-msg').textContent = '準備…';
  $('rf-msg').className = 'pad-msg';
  $('rf-out').classList.add('hidden');
  $('rf-fill').style.width = '0%';
  $('rf-me').style.left = '0%';
  $('c-raft').classList.remove('air', 'out');
  show('c-raft');
}

function onRaftStatus(m) {
  if (current !== 'c-raft') return;
  const k = Math.min(1, m.d / m.L);
  $('rf-fill').style.width = `${k * 100}%`;
  $('rf-me').style.left = `${k * 100}%`;
  $('rf-dist').textContent = `${m.d} / ${m.L} m`;
  $('rf-left').textContent = `還在漂 ${m.left} 人`;
  $('rf-stat').innerHTML = m.out ? `${escapeHtml(m.lv)}・翻船` : `${escapeHtml(m.lv)}・<b class="rf-star">★ ${m.st}</b>・${m.sp} m/s`;
  $('c-raft').classList.toggle('air', !!m.air);
  $('c-raft').classList.toggle('out', !!m.out);
  if (m.out !== rs.out) {
    rs.out = !!m.out;
    $('rf-out').classList.toggle('hidden', !m.out);
    if (m.out) for (const b of ['btn-rl', 'btn-rr', 'btn-rj']) $(b).classList.remove('active');
  }
  const msg = $('rf-msg');
  if (m.ph === 'count') {
    if (m.c !== rs.c) { rs.c = m.c; msg.textContent = m.c > 0 ? String(m.c) : ''; msg.className = 'pad-msg count'; }
  } else if (msg.classList.contains('count')) { msg.textContent = ''; msg.className = 'pad-msg'; }
}

// ── 吹牛骰 ───────────────────────────────────────────

const dz = { st: null, q: 1, f: 2, key: '', hide: false, diceKey: '' };

function enterDice(name) {
  $('d-name').textContent = name;
  $('d-face').innerHTML = charaImg(profile.chara, 'face');
  $('d-msg').textContent = '';
  $('d-msg').className = 'pad-msg';
  dz.key = ''; dz.diceKey = ''; dz.st = null;
  $('d-faces').innerHTML = [2, 3, 4, 5, 6, 1].map((f) => `<button class="d-face-btn" data-f="${f}">${dieHTML(f)}</button>`).join('');
  show('c-dice');
}

function diceMin(f) {
  const m = dz.st;
  return minQtyFor(f, m.bid, m.min);
}

function onDiceStatus(m) {
  if (current !== 'c-dice') return;
  dz.st = m;
  $('d-pen').textContent = m.pen ? `罰了 ${'🍺'.repeat(Math.min(5, m.pen))}${m.pen > 5 ? '×' + m.pen : ''}` : '還沒罰過';
  $('d-round').textContent = `第 ${m.rd}/${m.R} 局`;
  const dk = m.dice.join('') + m.rd + (dz.hide ? 'h' : '') + (m.rv ? 'r' : '');
  if (dk !== dz.diceKey) {
    dz.diceKey = dk;
    const hit = (d) => m.rv && (d === m.rv.f || (!m.ones && m.rv.f !== 1 && d === 1));
    $('d-dice').innerHTML = dz.hide ? '<span class="cup big"><b>?</b></span>' : m.dice.map((d) => dieHTML(d, m.ph === 'roll' ? 'shake' : hit(d) ? 'hit' : '')).join('');
  }
  const bid = $('d-bid');
  if (m.bid) bid.innerHTML = `<span>${escapeHtml(m.bid.me ? '你' : m.bid.n)} 喊</span><b>${m.bid.q}</b><span>個</span>${dieHTML(m.bid.f)}${m.ones ? '<small>1 不萬用</small>' : '<small>1 點萬用</small>'}`;
  else bid.innerHTML = m.ph === 'roll' ? '<span>搖骰中…</span>' : `<span>還沒人喊・第一口至少 <b>${m.min}</b> 個</span>`;
  const turn = $('d-turn');
  const ctr = $('d-controls');
  if (m.rv) {
    turn.innerHTML = `全場 <b>${m.rv.c}</b> 個 ${dieHTML(m.rv.f)}・${m.rv.ok ? '喊成立' : '吹牛被抓'}！<br><b>${escapeHtml(m.rv.me ? '你' : m.rv.lo)}</b> 罰一杯 🍺`;
    turn.className = 'd-turn' + (m.rv.me ? ' lose' : '');
  } else if (m.my) {
    turn.innerHTML = `輪到你了！<small>${m.tl} 秒</small>`;
    turn.className = 'd-turn mine';
  } else {
    turn.innerHTML = m.ph === 'bid' ? `輪到 <b>${escapeHtml(m.tn)}</b>…<small>${m.tl} 秒</small>` : '';
    turn.className = 'd-turn';
  }
  ctr.classList.toggle('off', !m.my);
  // 輪到我的時候，預設選手上最多的點數、剛好合法的數量
  const key = m.my ? `${m.rd}-${m.bid ? m.bid.q + 'x' + m.bid.f : '-'}` : '';
  if (key && key !== dz.key) {
    let best = 2, bestN = -1;
    for (const f of [2, 3, 4, 5, 6, 1]) {
      const n = m.dice.filter((d) => d === f || (!m.ones && f !== 1 && d === 1)).length;
      if (n > bestN) { bestN = n; best = f; }
    }
    dz.f = best;
    dz.q = Math.min(m.total, diceMin(best));
  }
  dz.key = key;
  renderDiceControls();
}

function renderDiceControls() {
  const m = dz.st;
  if (!m) return;
  const lo = diceMin(dz.f);
  if (dz.q < lo) dz.q = lo;
  if (dz.q > m.total) dz.q = m.total;
  $('d-q').textContent = dz.q;
  for (const b of $('d-faces').children) {
    const f = +b.dataset.f;
    b.classList.toggle('selected', f === dz.f);
    b.disabled = diceMin(f) > m.total;
  }
  const ok = m.my && dz.q <= m.total && bidHigher({ q: dz.q, f: dz.f }, m.bid) && (m.bid || dz.q >= m.min);
  const say = $('d-say');
  say.disabled = !ok;
  say.innerHTML = `喊 ${dz.q} 個 ${dieHTML(dz.f)}`;
  $('d-call').disabled = !m.my || !m.bid;
  $('d-minus').disabled = !m.my || dz.q <= lo;
  $('d-plus').disabled = !m.my || dz.q >= m.total;
}

$('d-faces').addEventListener('click', (e) => {
  const b = e.target.closest('.d-face-btn');
  if (!b || b.disabled || !dz.st) return;
  dz.f = +b.dataset.f;
  dz.q = Math.max(dz.q, diceMin(dz.f));
  renderDiceControls();
});
$('d-minus').onclick = () => { dz.q--; renderDiceControls(); };
$('d-plus').onclick = () => { dz.q++; renderDiceControls(); };
$('d-say').onclick = () => { if (!$('d-say').disabled) { send({ t: 'in', a: 'bid', q: dz.q, f: dz.f }); vibrate(20); } };
$('d-call').onclick = () => { if (!$('d-call').disabled) { send({ t: 'in', a: 'call' }); vibrate([30, 30, 30]); } };
$('d-hide').onclick = () => {
  dz.hide = !dz.hide;
  $('d-hide').textContent = dz.hide ? '打開看' : '蓋起來';
  if (dz.st) onDiceStatus(dz.st);
};

// ── 找臥底 ───────────────────────────────────────────

const sz = { st: null, voteKey: '' };

function enterSpy(name) {
  $('s-name').textContent = name;
  $('s-face').innerHTML = charaImg(profile.chara, 'face');
  $('s-msg').textContent = '';
  $('s-msg').className = 'pad-msg';
  $('s-word').textContent = '● ● ●';
  sz.voteKey = '';
  show('c-spy');
}

// 按住看詞、放開蓋起來（旁邊的人比較難偷看）
const card = $('s-card');
const peek = (on) => {
  card.classList.toggle('open', on);
  $('s-word').textContent = on && sz.st ? sz.st.word || '⬜ 白板' : '● ● ●';
  card.classList.toggle('blank', on && !!sz.st && !sz.st.word);
};
card.addEventListener('pointerdown', (e) => { e.preventDefault(); try { card.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } peek(true); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) card.addEventListener(ev, () => peek(false));
card.addEventListener('contextmenu', (e) => e.preventDefault());

function onSpyStatus(m) {
  if (current !== 'c-spy') return;
  sz.st = m;
  if (card.classList.contains('open')) $('s-word').textContent = m.word || '⬜ 白板';
  $('s-round').textContent = m.rd ? `第 ${m.rd} 輪` : '發詞';
  $('s-left').textContent = `還有 ${m.left} 人${m.up ? '' : '・你已出局'}`;
  const ph = $('s-phase');
  const done = $('s-done');
  const vote = $('s-vote');
  done.classList.toggle('hidden', !(m.ph === 'talk' && m.spMe));
  vote.classList.toggle('hidden', !(m.ph === 'vote' && m.cands));
  ph.className = 's-phase';
  const rn = m.rn || { spy: '臥底', blank: '白板', civ: '平民' };
  if (m.ph === 'deal') ph.innerHTML = `<b>按住上面的卡片看你的詞</b>，記住它！<br><small>你可能是${escapeHtml(rn.spy)}，但你自己不知道</small>`;
  else if (m.ph === 'talk') {
    if (m.spMe) { ph.innerHTML = `<b>輪到你描述！</b>用一句話形容你的詞，不能直接說出來<br><small>${m.tl} 秒</small>`; ph.className = 's-phase mine'; }
    else ph.innerHTML = `<b>${escapeHtml(m.sp)}</b> 正在描述…<small>${m.tl} 秒</small>`;
  } else if (m.ph === 'vote') {
    if (!m.up) ph.innerHTML = '你已出局，看大家投票吧';
    else if (m.voted) ph.innerHTML = `已投票 ✓<small>等其他人…${m.tl} 秒</small>`;
    else { ph.innerHTML = `<b>投出你覺得的${escapeHtml(rn.spy)}！</b><small>${m.tl} 秒</small>`; ph.className = 's-phase mine'; }
  } else if (m.ph === 'reveal' && !m.rv) {
    ph.innerHTML = '🗳️ 開票中…<small>看主畫面</small>';
  } else if (m.ph === 'reveal' && m.rv) {
    const who = `${escapeHtml(rn[m.rv.role] || (m.rv.spy ? rn.spy : rn.civ))}${m.rv.spy ? '！' : '…'}`;
    ph.innerHTML = m.rv.tie ? '平手，這輪沒人出局' : m.rv.me ? `<b>你出局了</b>　你是${who}` : `<b>${escapeHtml(m.rv.name)}</b> 出局　是${who}`;
  } else if (m.ph === 'done') ph.innerHTML = '結果出爐！看主畫面';
  if (m.ph === 'vote' && m.cands) {
    const key = m.cands.map((c) => c.id).join(',') + '|' + (m.voted || '');
    if (key !== sz.voteKey) {
      sz.voteKey = key;
      vote.innerHTML = m.cands.map((c) => `<button class="vote-btn${m.voted === c.id ? ' selected' : ''}" data-id="${escapeHtml(c.id)}" style="--pc:${c.color}" ${m.voted ? 'disabled' : ''}>${charaImg(c.chara, 'face')}<span>${escapeHtml(c.name)}</span></button>`).join('');
    }
  }
}
$('s-done').onclick = () => { send({ t: 'in', a: 'done' }); vibrate(20); $('s-done').classList.add('hidden'); };
$('s-vote').addEventListener('click', (e) => {
  const b = e.target.closest('.vote-btn');
  if (!b || b.disabled) return;
  send({ t: 'in', a: 'vote', id: b.dataset.id });
  vibrate(30);
  for (const x of $('s-vote').children) { x.disabled = true; x.classList.toggle('selected', x === b); }
});

// ── 快槍手對決 ───────────────────────────────────────
// 手機只有一顆大按鈕，不顯示口令（一定要看主畫面），按下去馬上送出

const dw = { st: null, shot: false };

function enterDraw(name) {
  $('w-name').textContent = name;
  $('w-face').innerHTML = charaImg(profile.chara, 'face');
  $('w-msg').textContent = '';
  $('w-msg').className = 'pad-msg';
  $('w-info').textContent = '看主畫面！';
  $('btn-shoot').classList.remove('shot', 'foul');
  dw.st = null; dw.shot = false;
  show('c-draw');
}

function shoot() {
  const m = dw.st;
  if (!m || !m.in || dw.shot || m.sh !== 0) return;
  dw.shot = true;
  send({ t: 'in', a: 'shoot' });
  vibrate(25);
  const b = $('btn-shoot');
  b.classList.remove('shot'); void b.offsetWidth; b.classList.add('shot');
}
$('btn-shoot').addEventListener('pointerdown', (e) => { e.preventDefault(); shoot(); });
$('btn-shoot').addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => {
  if (current === 'c-draw' && (e.code === 'Space' || e.code === 'Enter') && !e.repeat) { e.preventDefault(); shoot(); }
});

function onDrawStatus(m) {
  if (current !== 'c-draw') return;
  dw.st = m;
  if (m.sh === 0 && (m.ph === 'intro' || m.ph === 'result')) dw.shot = false;
  const all = m.md === 'all';
  $('w-round').textContent = all ? `第 ${Math.min(m.rd, m.R)}/${m.R} 回合` : '淘汰賽';
  $('w-stat').textContent = all ? `${m.pts} 分・第 ${m.rk} 名` : !m.al ? '已淘汰' : m.best ? `最快 ${(m.best / 1000).toFixed(3)} 秒` : '還在場上';
  const info = $('w-info');
  let text;
  if (!m.in) text = all ? '看主畫面' : m.al ? '等你上場…看主畫面' : '你被淘汰了，幫大家加油！';
  else if (m.sh === -1) text = '犯規！';
  else if (m.sh > 0) text = `${(m.sh / 1000).toFixed(3)} 秒`;
  else if (m.ph === 'ready' || m.ph === 'fire') text = '盯著主畫面！';
  else if (m.op && m.sc) text = `對手 ${m.op}　${m.sc[0]} : ${m.sc[1]}`;
  else text = '準備…';
  info.textContent = text;
  info.className = 'w-info' + (m.sh === -1 ? ' foul' : m.sh > 0 ? ' hit' : m.in && (m.ph === 'ready' || m.ph === 'fire') ? ' tense' : '');
  const b = $('btn-shoot');
  if (m.cue && b.dataset.cue !== m.cue) {
    // 辦公室場景：大按鈕變成刷卡（嗶！看到「下班！」才按）
    b.dataset.cue = m.cue;
    const office = m.cue !== '開槍！';
    b.querySelector('b').textContent = office ? '嗶！打卡' : 'BANG!';
    b.querySelector('small').textContent = `看到「${m.cue}」才按`;
    b.classList.toggle('punch', office);
  }
  b.classList.toggle('off', !m.in || m.ph === 'done');
  b.classList.toggle('foul', m.sh === -1);
  if (m.sh === 0 && m.ph !== 'ready' && m.ph !== 'fire') b.classList.remove('shot');
}

// ── 德州撲克 ─────────────────────────────────────────

const pz = { st: null, hide: false, amt: 0, key: '' };
const fmtN = (n) => Math.round(n).toLocaleString('en-US');

function enterPoker(name) {
  $('p-name').textContent = name;
  $('p-face').innerHTML = charaImg(profile.chara, 'face');
  $('p-msg').textContent = '';
  $('p-msg').className = 'pad-msg';
  $('p-actions').classList.add('hidden');
  $('p-sheet').classList.add('hidden');
  pz.st = null; pz.key = '';
  show('c-poker');
}

function pokerRaiseTo(m, kind) {
  const rb = m.rb;
  const potAfterCall = m.pot + m.tc;
  let to = kind === 'min' ? rb.min : kind === 'half' ? m.cb + Math.round(potAfterCall / 2) : kind === 'pot' ? m.cb + potAfterCall : rb.max;
  return Math.max(rb.min, Math.min(rb.max, to));
}

function renderRaise() {
  const m = pz.st;
  if (!m || !m.rb) return;
  pz.amt = Math.max(m.rb.min, Math.min(m.rb.max, pz.amt));
  const all = pz.amt >= m.rb.max;
  $('p-amt').textContent = fmtN(pz.amt);
  $('p-raise').textContent = all ? `全下 ${fmtN(pz.amt)}` : m.cb === 0 ? `下注 ${fmtN(pz.amt)}` : `加注到 ${fmtN(pz.amt)}`;
  $('p-raise').classList.toggle('allin', all);
  for (const b of $('p-presets').children) b.classList.toggle('on', pokerRaiseTo(m, b.dataset.k) === pz.amt);
}

function onPokerStatus(m) {
  if (current !== 'c-poker') return;
  pz.st = m;
  $('p-chips').innerHTML = m.out ? '籌碼輸光了' : `籌碼 <b>${fmtN(m.chips)}</b>${m.ai ? '・全下中' : ''}${m.mb ? `・已下 ${fmtN(m.mb)}` : ''}`;
  const hk = `${m.hd}:${(m.hole || []).join(',')}:${pz.hide ? 1 : 0}:${m.fo}`;
  if ($('p-hole').dataset.key !== hk) {
    $('p-hole').dataset.key = hk;
    $('p-hole').innerHTML = (m.hole && m.hole.length ? m.hole : [null, null]).map((c) => cardHTML(pz.hide ? null : c, 'big')).join('');
  }
  $('p-hole').classList.toggle('folded', !!m.fo);
  const hint = $('p-hint');
  if (m.hint && !m.fo && !m.out && !pz.hide) hint.innerHTML = `你目前：<b>${escapeHtml(m.hint.n)}</b><span class="p-eq">勝率約 ${m.hint.e}%</span>`;
  else hint.innerHTML = '';
  const bk = (m.board || []).join(',');
  if ($('p-board').dataset.key !== bk) {
    $('p-board').dataset.key = bk;
    $('p-board').innerHTML = [0, 1, 2, 3, 4].map((i) => (m.board && m.board[i] != null ? cardHTML(m.board[i], 'mini') : '<span class="pcard slot mini"></span>')).join('');
  }
  const turn = $('p-turn');
  const potTxt = `底池 ${fmtN(m.pot)}`;
  turn.className = 'p-turn';
  if (m.out) turn.innerHTML = '籌碼輸光了，看大家打吧';
  else if (m.ph === 'deal') turn.innerHTML = '發牌中…';
  else if (m.ph === 'showdown' || m.ph === 'win') { turn.innerHTML = m.win ? '<b>你贏了這一手！</b>' : m.fo ? '這手結束' : '這手結束，看主畫面'; if (m.win) turn.className = 'p-turn win'; }
  else if (m.ph === 'done') turn.innerHTML = '牌局結束！';
  else if (m.fo) turn.innerHTML = `你這手棄牌了，等下一手<small>${potTxt}</small>`;
  else if (m.my) { turn.innerHTML = `<b>輪到你！</b>${m.tc ? `要跟 ${fmtN(m.tc)}` : '可以過牌'}<small>${potTxt}・${m.tl} 秒</small>`; turn.className = 'p-turn mine' + (m.tl <= 5 ? ' urgent' : ''); }
  else if (m.ai) turn.innerHTML = `你全下了，等開牌！<small>${potTxt}</small>`;
  else turn.innerHTML = `等 <b>${escapeHtml(m.tn || '…')}</b> 決定<small>${potTxt}</small>`;
  const acts = $('p-actions');
  acts.classList.toggle('hidden', !m.my);
  if (!m.my) return;
  const call = $('p-call');
  call.textContent = m.tc <= 0 ? '過牌' : m.tc >= m.chips ? `全下跟 ${fmtN(m.chips)}` : `跟注 ${fmtN(m.tc)}`;
  acts.querySelector('.p-raise').classList.toggle('hidden', !m.rb);
  $('p-raise').classList.toggle('hidden', !m.rb);
  if (m.rb) {
    const key = `${m.hd}:${m.st}:${m.cb}:${m.mb}`;
    if (key !== pz.key) {
      pz.key = key;
      pz.amt = m.rb.min;
      const opts = [['min', '最小'], ['half', '½ 池'], ['pot', '1 池'], ['all', '全下']];
      $('p-presets').innerHTML = opts.map(([k, t]) => `<button class="chip" type="button" data-k="${k}">${t}</button>`).join('');
    }
    renderRaise();
  }
}
const pokerAct = (a, amt) => {
  send({ t: 'in', a, amt });
  vibrate(20);
  $('p-actions').classList.add('hidden');
};
$('p-fold').onclick = () => pokerAct('fold');
$('p-call').onclick = () => { const m = pz.st; if (m) pokerAct(m.tc > 0 ? 'call' : 'check'); };
$('p-raise').onclick = () => { const m = pz.st; if (m && m.rb) pokerAct(pz.amt >= m.rb.max ? 'allin' : 'raise', pz.amt); };
$('p-minus').onclick = () => { const m = pz.st; if (m && m.rb) { pz.amt -= m.bb; renderRaise(); } };
$('p-plus').onclick = () => { const m = pz.st; if (m && m.rb) { pz.amt += m.bb; renderRaise(); } };
$('p-presets').addEventListener('click', (e) => {
  const b = e.target.closest('[data-k]');
  if (!b || !pz.st || !pz.st.rb) return;
  pz.amt = pokerRaiseTo(pz.st, b.dataset.k);
  renderRaise();
});
$('p-hide').onclick = () => {
  pz.hide = !pz.hide;
  $('p-hide').textContent = pz.hide ? '看牌' : '蓋牌';
  if (pz.st) onPokerStatus(pz.st);
};
$('p-help').onclick = () => {
  if (!$('p-sheet-body').innerHTML) $('p-sheet-body').innerHTML = guideHTML();
  $('p-sheet').classList.remove('hidden');
};
$('p-sheet-close').onclick = () => $('p-sheet').classList.add('hidden');

// ── 21 點 ────────────────────────────────────────────

const bj = { st: null, sent: 0 };

function enterBj(name) {
  $('j-name').textContent = name;
  $('j-face').innerHTML = charaImg(profile.chara, 'face');
  $('j-msg').textContent = '';
  $('j-msg').className = 'pad-msg';
  $('j-bets').classList.add('hidden');
  $('j-actions').classList.add('hidden');
  $('j-sheet').classList.add('hidden');
  $('j-cards').innerHTML = ''; $('j-cards').dataset.key = '';
  $('j-dcards').innerHTML = ''; $('j-dcards').dataset.key = '';
  bj.st = null; bj.sent = 0;
  show('c-bj');
}

function bjTotal(el, tot, soft, cards, extra = '') {
  el.textContent = !cards.length ? '' : tot > 21 ? `${tot} 爆牌` : cards.length === 2 && tot === 21 ? '黑傑克' : soft ? `${tot - 10} 或 ${tot}` : `${tot} 點${extra}`;
  el.className = el.className.split(' ').filter((c) => c === 'j-tot' || c === 'big').join(' ') + (tot > 21 ? ' bust' : tot === 21 ? ' t21' : '');
}

function onBjStatus(m) {
  if (current !== 'c-bj') return;
  bj.st = m;
  if (m.ph !== 'bet') bj.sent = 0;
  $('j-chips').innerHTML = m.out ? '籌碼輸光了' : `籌碼 <b>${fmtN(m.chips)}</b>${m.bet ? `・下注 ${fmtN(m.bet)}` : ''}<small>　第 ${m.rd}/${m.R} 局</small>`;
  const ck = `${m.rd}:${m.cards.length}`;
  if ($('j-cards').dataset.key !== ck) {
    const prev = $('j-cards').dataset.key.split(':')[0] === String(m.rd) ? +$('j-cards').dataset.key.split(':')[1] : 0;
    $('j-cards').dataset.key = ck;
    $('j-cards').innerHTML = m.cards.length ? m.cards.map((c, i) => cardHTML(c, 'big' + (i >= prev ? ' deal' : ''))).join('') : '<span class="pcard slot big"></span><span class="pcard slot big"></span>';
  }
  $('j-cards').classList.toggle('busted', m.tot > 21);
  bjTotal($('j-tot'), m.tot, m.soft, m.cards);
  const dk = `${m.rd}:${m.dc.length}:${m.dh}`;
  if ($('j-dcards').dataset.key !== dk) {
    $('j-dcards').dataset.key = dk;
    $('j-dcards').innerHTML = m.dc.map((c) => cardHTML(c, 'mini')).join('') + (m.dh ? cardHTML(null, 'mini') : '');
  }
  bjTotal($('j-dtot'), m.dt, false, m.dc, m.dh ? '＋?' : '');
  const turn = $('j-turn');
  turn.className = 'p-turn';
  if (m.out) turn.innerHTML = '籌碼輸光了，看大家玩吧';
  else if (m.ph === 'bet') {
    turn.innerHTML = m.bet ? `已下注 <b>${fmtN(m.bet)}</b>，等其他人<small>還可以改・${m.tl} 秒</small>` : `<b>請下注！</b><small>點籌碼就下注・${m.tl} 秒後自動下 ${fmtN(Math.min(m.last, m.chips))}</small>`;
    if (!m.bet) turn.className = 'p-turn mine' + (m.tl <= 5 ? ' urgent' : '');
  } else if (m.ph === 'deal') turn.innerHTML = '發牌中…';
  else if (m.my) {
    turn.innerHTML = `<b>要牌還是停牌？</b><small>莊家明牌 ${m.up === 11 ? 'A' : m.up}・${m.tl} 秒</small>`;
    turn.className = 'p-turn mine' + (m.tl <= 5 ? ' urgent' : '');
  } else if (m.ph === 'play') turn.innerHTML = m.status === 'bust' ? '爆牌了…等這局結束' : m.status === 'bj' ? '<b>黑傑克！</b>等莊家開牌' : '你停了，等其他人';
  else if (m.ph === 'dealer') turn.innerHTML = '莊家開牌中…';
  else if (m.ph === 'settle' && m.res) {
    turn.innerHTML = `<b>${OUTCOME[m.res]}</b>　${m.net > 0 ? `+${fmtN(m.net)}` : m.net < 0 ? `−${fmtN(-m.net)}` : '退回賭注'}${m.rd < m.R ? "<small>下一局馬上開始</small>" : ""}`;
    turn.className = 'p-turn' + (m.net > 0 ? ' win' : '');
  } else if (m.ph === 'done') turn.innerHTML = '牌局結束！';
  else turn.innerHTML = '';
  // 下注籌碼
  const bets = $('j-bets');
  const betting = m.ph === 'bet' && !m.out;
  bets.classList.toggle('hidden', !betting);
  if (betting) {
    const opts = [...BJ.bets.filter((v) => v >= m.min && v < m.chips), m.chips];
    const key = opts.join(',') + ':' + m.bet;
    if (bets.dataset.key !== key) {
      bets.dataset.key = key;
      bets.innerHTML = opts.map((v) => `<button class="j-chip${v === m.chips ? ' all' : ''}${v === m.bet ? ' on' : ''}" type="button" data-v="${v}"><b>${v === m.chips ? '全下' : fmtN(v)}</b>${v === m.chips ? `<small>${fmtN(v)}</small>` : ''}</button>`).join('');
    }
  }
  const acts = $('j-actions');
  acts.classList.toggle('hidden', !m.my);
  $('j-double').disabled = !m.dbl;
  $('j-double').innerHTML = m.dbl ? `加倍<small>再下 ${fmtN(m.bet)}</small>` : '加倍';
}
$('j-bets').addEventListener('click', (e) => {
  const b = e.target.closest('[data-v]');
  if (!b || !bj.st) return;
  send({ t: 'in', a: 'bet', amt: +b.dataset.v });
  vibrate(15);
  for (const x of $('j-bets').children) x.classList.toggle('on', x === b);
});
const bjAct = (a) => { send({ t: 'in', a }); vibrate(20); if (a !== 'hit') $('j-actions').classList.add('hidden'); };
$('j-hit').onclick = () => bjAct('hit');
$('j-stand').onclick = () => bjAct('stand');
$('j-double').onclick = () => { if (bj.st && bj.st.dbl) bjAct('double'); };
$('j-help').onclick = () => {
  if (!$('j-sheet-body').innerHTML) $('j-sheet-body').innerHTML = bjGuideHTML();
  $('j-sheet').classList.remove('hidden');
};
$('j-sheet-close').onclick = () => $('j-sheet').classList.add('hidden');

// ── 新遊戲的提示、結果文字 ───────────────────────────

function onPartyFx(m, msgId) {
  switch (m.k) {
    case 'round':
      $('k-out').classList.add('hidden');
      flashMsg(`第 ${m.n} 回合`, msgId);
      return true;
    case 'roundWin':
      if (m.me) { vibrate([60, 40, 120]); flashMsg(game === 'dodge' ? '你們隊拿下這回合！' : '你拿下這回合！', msgId); }
      else if (game === 'dodge') flashMsg(m.tie ? '平手！' : '這回合輸了…', msgId);
      return true;
    // 躲避球
    case 'pick': vibrate(15); flashMsg('拿到球！', msgId); return true;
    case 'dhit': vibrate([30, 30, 60]); flashMsg(`打中 ${m.name}！`, msgId); return true;
    case 'hitOut': vibrate([200, 80, 200]); flashMsg(m.name ? `被 ${m.name} 打中，去外場！` : '被打中，去外場！', msgId); return true;
    case 'caught': vibrate([40, 30, 100]); flashMsg(m.special ? '接住必殺球！必殺氣集滿' : 'NICE CATCH!', msgId); return true;
    case 'spReady': vibrate([30, 30, 30, 30, 80]); flashMsg(`必殺氣滿了！按住丟球蓄滿力＝「${specialOf(profile.chara).name}」`, msgId); return true;
    case 'special': if (m.me) { vibrate([80, 40, 160]); flashMsg(`必殺「${m.name}」！`, msgId); } else flashMsg(`${m.who} 放出必殺「${m.name}」！小心`, msgId); return true;
    case 'sleep': vibrate([300]); flashMsg('被枕頭催眠了… Zzz', msgId); return true;
    case 'caughtOut': vibrate([200, 80, 200]); flashMsg(m.name ? `被 ${m.name} 接住，你出局！` : '被接住了，出局！', msgId); return true;
    case 'revive': vibrate([60, 40, 120]); flashMsg(m.how === 'catch' ? '隊友接到球，你復活了！' : '打中了！回到內場！', msgId); return true;
    // 激流泛舟
    case 'crash':
      vibrate([250, 80, 250]);
      $('rf-out-by').textContent = `撞上${m.what}・漂了 ${m.d} m`;
      return true;
    case 'close': vibrate(20); flashMsg('好險！', msgId); return true;
    case 'hop': vibrate([20, 20, 40]); flashMsg('跳過去了！', msgId); return true;
    case 'star': vibrate(25); flashMsg(`★ ${m.n}`, msgId); return true;
    case 'faster': vibrate([40, 40, 40]); flashMsg(m.n === 1 ? '水流變急了！' : '最後一段！', msgId); return true;
    case 'last': vibrate([60, 40, 60, 40, 120]); flashMsg('只剩你了！撐下去', msgId); return true;
    // 快槍手
    case 'duel': vibrate(30); dw.shot = false; return true;
    case 'ready': dw.shot = false; $('btn-shoot').classList.remove('shot', 'foul'); return true;
    case 'fire': return true;            // 手機不提示開槍，一律看主畫面
    case 'foul': vibrate([200, 80, 200]); $('btn-shoot').classList.add('foul'); flashMsg(m.fake ? `被假口令騙了！${m.office ? '早退' : '犯規'}` : m.office ? '太早打卡！早退' : '太早了！犯規', msgId); return true;
    case 'shot': vibrate(m.n === 1 ? [40, 30, 80] : 40); flashMsg(`${(m.ms / 1000).toFixed(3)} 秒${m.n === 1 ? '　最快！' : ''}`, msgId); return true;
    case 'dres':
      if (m.me) vibrate([60, 40, 120]);
      if (m.foul) flashMsg(m.pts ? `犯規 ${m.pts} 分` : '犯規', msgId);
      else if (m.pts != null && m.pts > 0) flashMsg(`第 ${m.rank} 名　+${m.pts} 分`, msgId);
      else if (m.me) flashMsg('你贏了這一槍！', msgId);
      return true;
    // 德州撲克
    case 'deal': vibrate(30); pz.key = ''; flashMsg(`第 ${m.n} 手`, msgId); return true;
    case 'pwin':
      if (m.me) { vibrate([60, 40, 160]); flashMsg(`贏了 ${m.amt.toLocaleString('en-US')}！`, msgId); }
      else if (m.sd) flashMsg(`${m.name}：${m.hand}`, msgId);
      return true;
    case 'bust': vibrate([200, 80, 200]); flashMsg('籌碼輸光了…', msgId); return true;
    case 'goal':
      vibrate(m.mine ? [80, 50, 160] : 200);
      flashMsg(m.me && !m.own ? '你進球了！' : m.mine ? 'GOAL!' : m.own ? '烏龍球…' : '被進球了…', msgId);
      return true;
    case 'streak': vibrate([40, 30, 40, 30, 80]); flashMsg(m.text, msgId); return true;
    case 'kick': vibrate(m.fire ? [30, 20, 60] : 15); if (m.fire) flashMsg('火焰射門！🔥', msgId); return true;
    case 'item':
      vibrate(m.kind === 'banana' ? [120, 60, 120] : [30, 30, 30]);
      flashMsg({ protein: '蛋白粉！變大變重', energy: '能量飲料！衝撞冷卻變短', chair: '拿到鐵椅！下一撞把人打飛', banana: '踩到香蕉皮！' }[m.kind] || '', msgId);
      return true;
    case 'wind': vibrate([40, 40, 40]); flashMsg(`強風要來了 ${m.a}`, msgId); return true;
    case 'tackle': vibrate([20, 20, 40]); flashMsg(`鏟到 ${m.name}！`, msgId); return true;
    case 'tackled': vibrate(150); return true;
    case 'err': vibrate([40, 40, 40]); flashMsg(m.msg, msgId); return true;
    case 'turn': vibrate([60, 60, 60]); flashMsg('輪到你！', msgId); return true;
    case 'roll': vibrate(80); dz.key = ''; return true;
    case 'call': vibrate(60); flashMsg(`${m.name}：抓！`, msgId); return true;
    case 'reveal':
      if (game === 'dice') { vibrate(m.lose ? [200, 80, 200] : 40); flashMsg(m.lose ? '罰一杯！🍺' : '安全！', msgId); }
      else { vibrate(m.me ? [200, 80, 200] : 50); }
      return true;
    case 'speak': vibrate([80, 60, 80]); flashMsg('輪到你描述！', msgId); return true;
    case 'bjround': vibrate(30); flashMsg(`第 ${m.n} 局`, msgId); return true;
    case 'bjplay': vibrate([40, 40, 40]); return true;
    case 'bjres': vibrate(m.net > 0 ? [60, 40, 120] : 50); flashMsg(m.r === 'bj' ? 'BLACKJACK!' : m.net > 0 ? `贏了 +${fmtN(m.net)}` : m.r === 'bust' ? '爆牌…' : m.net < 0 ? `輸了 −${fmtN(-m.net)}` : '平手', msgId); return true;
    case 'vote': vibrate(60); return true;
    default: return false;
  }
}

function partyResultSub(r) {
  if (game === 'sumo') return `拿下 ${r.pts} 回合・丟出場外 ${r.ko} 人`;
  if (game === 'soccer') return `紅隊 ${r.red} : ${r.blue} 藍隊・你進了 ${r.goals} 球`;
  if (game === 'dice') return `罰了 ${r.pen} 杯・被抓包 ${r.caught} 次`;
  if (game === 'dodge') return `紅隊 ${r.red} : ${r.blue} 藍隊・打中 ${r.hits} 人・接住 ${r.catches} 球`;
  if (game === 'draw') return r.mode === 'all' ? `${r.pts} 分・最快 ${fmtShot(r.best)}・犯規 ${r.fouls} 次` : `贏 ${r.wins} 槍・最快 ${fmtShot(r.best)}`;
  if (game === 'poker') return r.out ? `籌碼輸光・贏了 ${r.handsWon} 手` : `籌碼 ${r.chips.toLocaleString('en-US')}・贏了 ${r.handsWon} 手`;
  if (game === 'raft') return r.finished ? `抵達終點！★ ${r.stars}・跳了 ${r.jumps} 次` : `漂了 ${r.dist} m・撞上${RAFT_HIT[r.kind] || '障礙物'}・★ ${r.stars}`;
  if (game === 'blackjack') return r.out ? `籌碼輸光・贏了 ${r.wins} 局` : `籌碼 ${r.chips.toLocaleString('en-US')}・贏了 ${r.wins} 局・黑傑克 ${r.bjs} 次`;
  if (game === 'fight') return `${r.wins} 勝 ${r.losses} 敗・傷害 ${r.dmg}・最長連段 ${r.combo}・必殺 ${r.supers} 次`;
  if (game === 'spy') {
    const rn = r.rn || { spy: '臥底', blank: '白板', civ: '平民' };
    return `你是<b>${escapeHtml(rn[r.role])}</b>・${r.role === 'blank' ? '你沒有詞' : `你的詞「${escapeHtml(r.word)}」`}<br><small>${escapeHtml(rn.civ)}的詞「${escapeHtml(r.civWord)}」・${escapeHtml(rn.spy)}的詞「${escapeHtml(r.spyWord)}」</small>`;
  }
  return '';
}

function partyTail(r) {
  if (game === 'sumo') return `★ ${r.pts}`;
  if (game === 'soccer') return `${TEAMS[r.team].name}・⚽ ${r.goals}`;
  if (game === 'dice') return `🍺 ${r.pen}`;
  if (game === 'spy') return (r.rn || { spy: '臥底', blank: '白板', civ: '平民' })[r.role] || '平民';
  if (game === 'dodge') return `${TEAMS[r.team].name}・🎯 ${r.hits}`;
  if (game === 'draw') return r.mode === 'all' ? `${r.pts} 分` : fmtShot(r.best);
  if (game === 'poker') return r.out ? '出局' : r.chips.toLocaleString('en-US');
  if (game === 'raft') return r.finished ? `🏁 ★ ${r.stars}` : `${r.dist} m`;
  if (game === 'blackjack') return r.out ? '出局' : r.chips.toLocaleString('en-US');
  if (game === 'fight') return `${r.wins} 勝`;
  return '';
}

const RAFT_HIT = { rock: '岩石', log: '漂流木', wall: '大木頭', barrel: '木桶', croc: '鱷魚' };
const fmtShot = (t) => (t == null ? '—' : `${t.toFixed(3)} 秒`);

// 等待畫面：下一場的設定
function waitInfo() {
  if (!lobby) return '';
  if (game === 'sumo' && lobby.stage) return `下一場　<b>${escapeHtml(stageById(lobby.stage).name)}</b>・${lobby.rounds} 回合${lobby.items ? '・有道具' : ''}`;
  if (game === 'soccer' && lobby.minutes) return `下一場　<b>${escapeHtml(pitchById(lobby.pitch).name)}</b>・${lobby.minutes} 分鐘`;
  if (game === 'dice' && lobby.rounds) return `下一場　<b>茶水間吹牛骰</b>・${lobby.rounds} 局`;
  if (game === 'dodge' && lobby.rounds) return `下一場　<b>甩鍋躲避球</b>・搶 ${Math.floor(lobby.rounds / 2) + 1} 勝・${lobby.balls} 顆球`;
  if (game === 'draw' && lobby.mode) return `下一場　<b>${lobby.mode === 'duel' ? '淘汰賽' : '大亂鬥'}</b>${lobby.mode === 'all' ? `・${lobby.rounds} 回合` : ''}${lobby.fakes ? '・有假口令' : ''}`;
  if (game === 'poker' && lobby.hands) return `下一場　<b>年終德州撲克</b>・${lobby.hands} 手・思考 ${lobby.turn} 秒`;
  if (game === 'raft' && lobby.levelName) return `下一場　<b>員工旅遊泛舟</b>・${escapeHtml(lobby.levelName)}`;
  if (game === 'fight' && lobby.mode) return `下一場　<b>${lobby.mode === 'king' ? '擂台賽' : '淘汰賽'}</b>・${lobby.rounds === 1 ? '一局決勝' : '三戰兩勝'}・每局 ${lobby.time} 秒・你遙控 <b>${escapeHtml(ROBOTS[myMech()].mech)}</b>`;
  if (game === 'blackjack' && lobby.rounds) return `下一場　<b>午休 21 點</b>・${lobby.rounds} 局・思考 ${lobby.turn} 秒`;
  if (game === 'spy' && lobby.talk) return `下一場　<b>${lobby.deck === 'office' ? '誰是抓耙子' : '找臥底'}</b>・每人描述 ${lobby.talk} 秒${lobby.blank ? (lobby.deck === 'office' ? '・有新人' : '・有白板') : ''}`;
  return '';
}

// ── 震動與提示 ───────────────────────────────────────

function onFx(m) {
  const msgId = { 'c-fight': 'fp-msg', 'c-brawl': 'b-msg', 'c-stick': 'k-msg', 'c-dice': 'd-msg', 'c-spy': 's-msg', 'c-draw': 'w-msg', 'c-poker': 'p-msg', 'c-raft': 'rf-msg', 'c-bj': 'j-msg' }[current] || 'pad-msg';
  if (onPartyFx(m, msgId)) return;
  switch (m.k) {
    case 'count': vibrate(40); break;
    case 'go':
      vibrate(150);
      if (inPad()) flashMsg(game === 'racer' ? 'GO!' : game === 'soccer' ? '開球！' : game === 'raft' ? '出發！' : '開打！', msgId);
      break;
    case 'bump': vibrate(Math.min(80, 15 + (m.p || 0) / 4)); break;
    // 摔角：撐住、反摔、被反摔
    case 'brace': vibrate([20, 20, 40]); if (current === 'c-stick') flashMsg('撐住！', 'k-msg'); break;
    case 'counter': vibrate([40, 30, 80]); if (current === 'c-stick') flashMsg(`反摔 ${m.name}！`, 'k-msg'); break;
    case 'reversed': vibrate([80, 40, 80]); if (current === 'c-stick') flashMsg('😵 被反摔了！', 'k-msg'); break;
    case 'lap':
      vibrate([40, 40, 40]);
      if (current === 'c-pad' && !$('pad-msg').classList.contains('warn')) flashMsg(m.final ? '最後一圈！' : `LAP ${m.lap}`);
      break;
    case 'finish':
      vibrate([100, 60, 100, 60, 200]);
      if (current === 'c-raft') flashMsg('抵達終點！', msgId);
      break;
    // 道具賽
    case 'box': vibrate(20); break;
    case 'itemReady': vibrate([20, 30, 20]); break;
    case 'spin':
      vibrate([60, 40, 60, 40, 60]);
      if (current === 'c-pad') flashMsg(m.cause === 'oil' ? '💫 踩到油了！' : '💫 被彩彈打中！');
      break;
    case 'itemHit': vibrate([30, 30, 50]); if (current === 'c-pad') flashMsg(`命中 ${m.name}！`); break;
    case 'block': vibrate(40); if (current === 'c-pad') flashMsg('🛡️ 擋下了！'); break;
    // 機器人對決
    case 'vs': vibrate([40, 40, 40]); flashMsg(`VS ${m.op}`, msgId); break;
    case 'super': vibrate([60, 30, 140]); flashMsg(`必殺「${m.n}」！`, msgId); break;
    case 'mres': vibrate(m.win ? [60, 40, 60, 40, 200] : [250]); flashMsg(m.win ? '你贏了！🏆' : '輸了…遙控器交給下一位', msgId); break;
    case 'hit':
      vibrate(game === 'fight' ? Math.min(90, 20 + (m.d || 0) * 5) : 25);
      if (current === 'c-fight') { const el = $('c-fight'); el.classList.remove('hurt'); void el.offsetWidth; el.classList.add('hurt'); }
      if (current === 'c-brawl') {
        const bar = $('c-brawl');
        if (m.from != null) hitDir(bar, m.from);
        else { bar.classList.remove('hurt'); void bar.offsetWidth; bar.classList.add('hurt'); }
      }
      break;
    case 'bounty':
      vibrate([40, 40, 40]);
      if (current === 'c-brawl') flashMsg(m.turf ? '💰 你被懸賞了！小心點' : `💰 你被懸賞了！被打倒對方多拿 ${m.bonus} 分`, 'b-msg');
      break;
    case 'bountyKo':
      vibrate([40, 30, 40, 30, 120]);
      if (current === 'c-brawl') flashMsg(m.turf ? `懸賞達成！打倒 ${m.name}，潑了一大灘` : `懸賞達成！打倒 ${m.name} +${m.bonus}`, 'b-msg');
      break;
    case 'ko':
      vibrate([30, 30, 60]);
      if (current === 'c-brawl') flashMsg(`擊倒 ${m.name}！`, 'b-msg');
      if (current === 'c-stick') flashMsg(`把 ${m.name} 丟出場外！`, 'k-msg');
      break;
    case 'down':
      vibrate([200, 80, 200]);
      $('b-dead-by').textContent = m.name ? `被 ${m.name} 擊倒` : '';
      $('k-out-by').textContent = m.name ? `被 ${m.name} 丟出去` : '自己翻出去了';
      break;
    case 'power':
      vibrate(30);
      if (current === 'c-brawl') flashMsg(`${POWERS[m.kind] ? POWERS[m.kind].name : ''}！`, 'b-msg');
      break;
    // 大亂鬥的搞笑突發事件
    case 'boss':
      if (current === 'c-brawl') flashMsg('老闆來了！別站著不動', 'b-msg');
      break;
    case 'moyu':
      vibrate([60, 40, 60]);
      if (current === 'c-brawl') flashMsg('摸魚被老闆抓到！變慢了', 'b-msg');
      break;
    case 'slip':
      vibrate([30, 20, 30, 20, 30]);
      if (current === 'c-brawl') flashMsg('踩到香蕉皮！', 'b-msg');
      break;
    case 'chicken':
      vibrate(40);
      if (current === 'c-brawl') flashMsg('打中雞！必殺氣 +35', 'b-msg');
      break;
    default: break;
  }
}

// ── 結果 ─────────────────────────────────────────────

function showResult() {
  releaseAll();
  for (const k of Object.keys(input)) input[k] = 0;
  for (const k of Object.keys(bin)) bin[k] = 0;
  const mine = results && results.find((r) => r.id === cid);
  const rp = $('r-place');
  $('r-art').innerHTML = charaImg(profile.chara, 'art');
  if (mine) {
    rp.innerHTML = `${mine.place}<sup>${ORD(mine.place)}</sup>`;
    rp.className = 'r-place' + (mine.place <= 3 ? ' p' + mine.place : '');
    if (game === 'brawl' && mine.team) $('r-sub').textContent = `紅隊 ${mine.red}% : ${mine.blue}% 藍隊・你塗了 ${mine.paint}%・擊倒 ${mine.ko}`;
    else if (game === 'brawl') $('r-sub').textContent = `${mine.pts !== mine.ko ? `得分 ${mine.pts}・` : ''}擊倒 ${mine.ko}・被擊倒 ${mine.deaths}`;
    else if (game === 'racer') $('r-sub').textContent = mine.finished ? `完成時間 ${mine.time.toFixed(2)} 秒` : '沒能在時間內完成';
    else $('r-sub').innerHTML = partyResultSub(mine);
    if (game === 'brawl' && mine.team) {
      // 塗地：隊伍輸贏
      rp.textContent = !mine.win ? 'DRAW' : mine.win === mine.team ? 'WIN!' : 'LOSE';
      rp.className = 'r-place' + (mine.win === mine.team ? ' p1' : '');
    }
    if (game === 'soccer' || game === 'spy' || game === 'dodge') {
      const team = game === 'soccer' || game === 'dodge';
      const win = team ? mine.place === 1 && mine.red !== mine.blue : mine.place === 1;
      const draw = team && mine.red === mine.blue;
      rp.textContent = draw ? 'DRAW' : win ? 'WIN!' : 'LOSE';
      rp.className = 'r-place' + (win ? ' p1' : '');
    }
  } else {
    rp.textContent = 'FINISH';
    rp.className = 'r-place';
    $('r-sub').textContent = '';
  }
  // 搞笑稱號
  const aw = mine && mine.award;
  $('r-award').classList.toggle('hidden', !aw);
  if (aw) $('r-award').innerHTML = `<small>你的稱號</small><b><i>${aw.icon}</i>${escapeHtml(aw.title)}</b><span>${escapeHtml(aw.desc)}</span>`;
  const tail = (r) => (game === 'brawl' ? (r.team ? `${TEAMS[r.team].name}・🖌 ${r.paint}%` : `★ ${r.pts ?? r.ko}`) : game === 'racer' ? (r.finished ? r.time.toFixed(2) + 's' : '—') : partyTail(r));
  $('r-list').innerHTML = (results || []).map((r) =>
    `<div class="r-row${r.id === cid ? ' me' : ''}" style="--pc:${r.color}"><b>${r.place}</b><i></i><span>${escapeHtml(r.name)}${r.award ? ` <small class="r-aw">${r.award.icon}${escapeHtml(r.award.title)}</small>` : ''}</span><em>${tail(r)}</em></div>`).join('');
  show('c-result');
}

// ── 其他 ─────────────────────────────────────────────

// 手機當搖桿用，不需要縮放：iOS Safari 會無視 user-scalable=no，兩指一碰畫面就被放大、按鈕跑掉
// （連點兩下放大由 CSS 的 touch-action: manipulation 擋掉，不影響按鈕連點）
for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });

function goFullscreen() {
  const el = document.documentElement;
  if (el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().then(() => lockLand(LAND.includes(current))).catch(() => {});
}

let wakeLock = null;
async function keepAwake() {
  try {
    if ('wakeLock' in navigator && document.visibilityState === 'visible' && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    }
  } catch (e) { /* ignore */ }
}

// ── 開始 ─────────────────────────────────────────────

if (room.length === 4) connect();
else showJoin('');

window.__pad = { get state() { return { current, connected, ready, lobby, profile, cid, game }; } };
