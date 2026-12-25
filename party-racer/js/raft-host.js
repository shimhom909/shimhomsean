// 泛舟的主機畫面：等候室（選難度＝水流速度）、比賽畫面（第三人稱河道、進度條）、結果。

import { LEVELS, OBSTACLES, RaftMatch, levelById } from './raft.js';
import { WORLD_W, WORLD_H, drawRiver, drawSpeedLines, drawRaftThumb, makeCamera, project } from './raft-render.js';
import { FX } from './fx.js';
import { Quips } from './quips.js';
import { giveAwards } from './awards.js';
import { playMove, markAttack, attacking } from './moves.js';
import { whenCharasLoaded, charaImg } from './characters.js';
import { sfx, tone } from './audio.js';
import { createRoom, esc, show } from './room.js';
import { toast, bigText, banner, resetHud, startConfetti } from './hud.js';
import { chipRow, markChips, showPodium, runLoop, fitWorld, renderRank, resetRank } from './host-kit.js';

const $ = (id) => document.getElementById(id);
const G = { level: 'normal' };

const room = createRoom({
  game: 'raft',
  storageKey: 'pr-raft',
  defaultBots: 3,
  loadSettings(saved) {
    if (LEVELS.some((l) => l.id === saved.level)) G.level = saved.level;
  },
  saveSettings: () => ({ level: G.level }),
  lobbyInfo: () => ({ level: G.level, levelName: levelById(G.level).name }),
  slotSub: () => '',
  slotArt(el, p) {
    if (el.dataset.key !== p.chara) { el.dataset.key = p.chara; el.innerHTML = charaImg(p.chara, 'sprite'); }
  },
  onInput(p, m) {
    p.input = { l: m.l, r: m.r, j: m.j };
    if (S.match) S.match.setInput(p.id, p.input);
  },
  onDrop(p) {
    p.input = { l: 0, r: 0, j: 0 };
    if (S.match) S.match.setInput(p.id, p.input);
  },
  onReady() {
    chipRow('level-chips', LEVELS.map((l) => l.id), (id) => levelById(id).name, (id) => {
      G.level = id; room.saveSettings(); room.refreshLobby(); thumb();
    });
    requestAnimationFrame(thumb);
    whenCharasLoaded(thumb);
    window.addEventListener('resize', () => { if (S.phase === 'lobby') thumb(); });
    $('again-btn').onclick = startMatch;
    $('lobby-btn').onclick = () => { S.match = null; resetHud(); room.backToLobby(); requestAnimationFrame(thumb); };
    $('end-btn').onclick = () => { if (S.match) S.match.finish(); };
  },
  afterRefresh() {
    markChips('level-chips', G.level);
    const lv = levelById(G.level);
    const stars = '🌊'.repeat(LEVELS.indexOf(lv) + 1);
    $('track-info').innerHTML = `<b>${esc(lv.name)}</b> ${stars}　${esc(lv.desc)}`
      + `<br><span class="raft-spec">水流 <b>${lv.speed}</b> m/s → 終點前 <b>${Math.round(lv.speed * (1 + lv.ramp))}</b> m/s・河長 <b>${lv.length}</b> m・彎道${['很緩', '有點急', '很急', '超急'][LEVELS.indexOf(lv)]}</span>`
      + '<br>手機只有 <b>◀ ▶</b> 和 <b>跳</b>：🪨 岩石跳不過，只能閃；🪵 漂流木、🛢️ 木桶、🐊 鱷魚和整排的大木頭要<b>跳過去</b>。'
      + '<b>撞到就翻船出局</b>，撐到終點的人比⭐星星，翻船的比漂多遠。';
  },
  start: startMatch,
});
const S = room.S;
S.match = null;

function thumb() {
  const cv = $('raft-thumb');
  if (cv && cv.offsetParent) drawRaftThumb(cv, G.level);
}

// ── 比賽 ─────────────────────────────────────────────

const fx = new FX();
const quips = new Quips();     // 角色吐槽泡泡
const squash = new Map();
const BUMP_WORDS = ['BUMP!', 'BONK!', 'THUD!', 'BOING!'];
const CRASH_WORDS = { rock: 'CRASH!', log: 'WHACK!', wall: 'WHACK!', barrel: 'BONK!', croc: 'CHOMP!' };

function startMatch() {
  room.keepAwake();
  const entries = room.entries();
  if (!entries.length) return;
  S.match = new RaftMatch(entries, G.level);
  S.racers = entries.filter((e) => !e.bot).map((e) => e.id);
  S.results = null;
  S.phase = 'play';
  fx.clear();
  quips.clear();
  squash.clear();
  resetRank();
  resetHud();
  buildProgress();
  $('end-btn').classList.remove('hidden');
  show('h-race');
  resize();
  room.refreshLobby();
}

// 畫面上這個人的船在哪（特效放這裡）
function screenOf(p, dy = 0) {
  const m = S.match;
  const cam = makeCamera(m);
  const q = project(cam, p.out ? p.crashX : p.x, p.h + 0.5 + dy, p.out ? p.crashZ : m.zOf(p));
  return q || { x: WORLD_W / 2, y: WORLD_H * 0.7, s: 80 };
}

const throttle = new Map();
const every = (key, ms) => {
  const now = performance.now();
  if (now - (throttle.get(key) || 0) < ms) return false;
  throttle.set(key, now);
  return true;
};

function handleEvents() {
  const m = S.match;
  const byId = (id) => m.players.find((p) => p.id === id);
  for (const e of m.drainEvents()) {
    switch (e.type) {
      case 'count':
        bigText(String(e.n), 'c' + e.n); sfx.count();
        room.broadcast({ t: 'fx', k: 'count', n: e.n });
        break;
      case 'go':
        bigText('出發！', 'go'); sfx.go();
        room.broadcast({ t: 'fx', k: 'go' });
        quips.opening(m.players, 2);
        break;
      case 'jump': {
        const p = byId(e.id);
        const q = screenOf(p, -0.5);
        fx.splash(q.x, q.y + 0.4 * q.s, { n: 10, color: '#e6f6fc', speed: 140, up: 260 });
        if (!p.bot && every('jump' + p.id, 120)) tone(420, 0.12, { type: 'triangle', vol: 0.08, slide: 2 });
        break;
      }
      case 'land': {
        const p = byId(e.id);
        const q = screenOf(p, -0.5);
        fx.splash(q.x, q.y + 0.4 * q.s, { n: 18, color: '#ffffff', speed: 200, up: 320 });
        fx.ring(q.x, q.y + 0.5 * q.s, { r0: 0.4 * q.s, r1: 1.6 * q.s, life: 0.45, w: 3, flat: 0.32, color: '#ffffff' });
        squash.set(p.id, performance.now());
        if (every('land', 90)) tone(180, 0.1, { type: 'sine', vol: 0.1, slide: 0.5 });
        break;
      }
      case 'bank': {
        const p = byId(e.id);
        const q = screenOf(p);
        if (every('bank' + p.id, 400)) {
          fx.splash(q.x + e.side * 0.8 * q.s, q.y, { n: 8, color: '#ffffff' });
          if (!p.bot) sfx.bump();
        }
        break;
      }
      case 'bump': {
        const a = byId(e.a), b = byId(e.b), by = byId(e.by);
        const qa = screenOf(a), qb = screenOf(b);
        const x = (qa.x + qb.x) / 2, y = (qa.y + qb.y) / 2;
        if (every('bumpfx', 140)) {
          fx.pop(x, y - 0.6 * qa.s, BUMP_WORDS[Math.floor(Math.random() * BUMP_WORDS.length)], { r: Math.max(22, 0.35 * qa.s), dy: -40 });
          fx.splash(x, y + 0.3 * qa.s, { n: 10, color: '#ffffff' });
          sfx.bump();
        }
        squash.set(a.id, performance.now()); squash.set(b.id, performance.now());
        if (by) { const v = by === a ? b : a; quips.say(by.id, by.chara, 'ko', { chance: 0.25 }); quips.say(v.id, v.chara, 'hit', { chance: 0.3 }); }
        // 撞人＝出招：撞的人放出自己的招式
        if (by && every('move' + by.id, 1300)) {
          const q = by === a ? qa : qb, other = by === a ? qb : qa;
          markAttack('raft' + by.id);
          playMove(fx, by.chara, q.x, q.y - 0.4 * q.s, Math.atan2(other.y - q.y, other.x - q.x), { scale: Math.max(0.6, q.s / 90) });
        }
        for (const id of [e.a, e.b]) room.sendTo(id, { t: 'fx', k: 'bump' });
        break;
      }
      case 'crash': {
        const p = byId(e.id);
        const q = screenOf(p);
        const rock = e.kind === 'rock';
        fx.pop(q.x, q.y - 0.8 * q.s, CRASH_WORDS[e.kind] || 'CRASH!', { r: Math.max(36, 0.6 * q.s), fill: rock ? '#e23a2c' : '#ffcf33', color: rock ? '#ffcf33' : '#e23a2c', life: 0.9, dy: -60 });
        fx.splash(q.x, q.y, { n: 30, color: '#ffffff', speed: 260, up: 420, life: 1.1 });
        fx.debris(q.x, q.y - 0.3 * q.s, { n: 10, colors: rock ? ['#8d8998', '#c6c3cf', p.color] : ['#8a5a2b', '#c8955c', p.color], speed: 240, up: 380 });
        fx.shake(p.bot ? 5 : 9, 0.3);
        sfx.bump();
        tone(140, 0.35, { type: 'sawtooth', vol: 0.09, slide: 0.4 });
        const what = OBSTACLES[e.kind].name;
        toast(`${p.name} 撞上${what}翻船了！（剩 ${e.left} 人）`, p.color);
        quips.say(p.id, p.chara, 'out', { chance: 0.9 });
        room.sendTo(p.id, { t: 'fx', k: 'crash', kind: e.kind, what, d: m.distOf(p) });
        break;
      }
      case 'last': {
        const p = byId(e.id);
        banner(`只剩 ${p.name} 還在漂！`, 'finish');
        quips.say(p.id, p.chara, 'phew', { force: true });
        room.sendTo(p.id, { t: 'fx', k: 'last' });
        break;
      }
      case 'close': {
        const p = byId(e.id);
        quips.say(p.id, p.chara, 'phew', { chance: 0.4 });
        if (every('close' + p.id, 500)) {
          const q = screenOf(p, 0.8);
          fx.float(q.x, q.y - 0.6 * q.s, 'CLOSE!', { size: Math.max(18, 0.3 * q.s), color: '#7ef0ff', life: 0.8, rise: 40 });
          if (!p.bot) room.sendTo(p.id, { t: 'fx', k: 'close' });
        }
        break;
      }
      case 'hop': {
        const p = byId(e.id);
        if (every('hop' + p.id, 400)) {
          const q = screenOf(p, 0.8);
          fx.float(q.x, q.y - 0.6 * q.s, 'NICE!', { size: Math.max(18, 0.32 * q.s), color: '#ffcf33', life: 0.8, rise: 50 });
          fx.stars(q.x, q.y - 0.3 * q.s, { n: 5, color: '#ffffff', speed: 120 });
          if (!p.bot) room.sendTo(p.id, { t: 'fx', k: 'hop' });
        }
        break;
      }
      case 'star': {
        const p = byId(e.id);
        const q = screenOf(p, e.high ? 0.8 : 0);
        quips.say(p.id, p.chara, 'item', { chance: 0.25 });
        fx.stars(q.x, q.y - 0.3 * q.s, { n: 8, color: '#ffcf33', speed: 160 });
        fx.float(q.x, q.y - 0.7 * q.s, e.high ? '+1 ★' : '+1', { size: Math.max(16, 0.28 * q.s), color: '#ffcf33', life: 0.8, rise: 50 });
        if (!p.bot) { sfx.pickup(); room.sendTo(p.id, { t: 'fx', k: 'star', n: e.n }); }
        break;
      }
      case 'faster':
        banner(e.n === 1 ? '水流變急了！' : '最後一段，激流來了！');
        sfx.whoosh();
        room.broadcast({ t: 'fx', k: 'faster', n: e.n });
        break;
      case 'finish': {
        const names = e.ids.map((id) => byId(id).name);
        banner(names.length ? `抵達終點！${names.length} 人撐過來了` : '抵達終點', 'finish');
        if (e.ids.length) { const w = byId(e.ids[Math.floor(Math.random() * e.ids.length)]); quips.say(w.id, w.chara, 'win', { force: true }); }
        for (const id of e.ids) {
          const q = screenOf(byId(id));
          fx.confetti(q.x, q.y - 0.5 * q.s, { n: 40 });
          room.sendTo(id, { t: 'fx', k: 'finish' });
        }
        sfx.lap();
        break;
      }
      case 'done':
        $('end-btn').classList.add('hidden');
        sfx.finish();
        setTimeout(showResults, 1100);
        break;
      default:
        break;
    }
  }
}

function showResults() {
  if (!S.match || S.phase !== 'play') return;
  S.phase = 'results';
  const list = giveAwards('raft', S.match.results());
  S.results = list;
  room.broadcast({ t: 'res', list });
  room.refreshLobby();
  const how = (r) => (r.finished ? `抵達終點・★ ${r.stars}` : r.out ? `漂了 ${r.dist} m・撞上${OBSTACLES[r.kind].name}` : `漂了 ${r.dist} m・★ ${r.stars}`);
  showPodium(list, {
    sub: how,
    tail: (r) => (r.finished ? `🏁 ★ ${r.stars}` : `${r.dist} m`),
    note: (r) => `${how(r)}・跳 ${r.jumps} 次`,
  });
  $('results-title').textContent = `${S.match.level.name}・比賽結果`;
  $('results').classList.remove('hidden');
  requestAnimationFrame(startConfetti);
}

// ── 進度條（上面一條河，大家的頭像在上面跑） ──────────

const faceEls = new Map();
function buildProgress() {
  const box = $('rp-faces');
  box.innerHTML = '';
  faceEls.clear();
  for (const p of S.match.players) {
    const el = document.createElement('span');
    el.className = 'rp-face';
    el.style.setProperty('--pc', p.color);
    el.innerHTML = charaImg(p.chara, 'face');
    box.appendChild(el);
    faceEls.set(p.id, el);
  }
}
function updateProgress() {
  const m = S.match;
  const L = m.level.length;
  $('rp-fill').style.width = `${Math.min(100, (m.dist / L) * 100)}%`;
  for (const p of m.players) {
    const el = faceEls.get(p.id);
    const d = p.out ? p.crashD : Math.min(m.dist, L);
    el.style.left = `${(d / L) * 100}%`;
    el.classList.toggle('out', p.out);
  }
}

// ── 畫面 ─────────────────────────────────────────────

const canvas = $('game');
const ctx = canvas.getContext('2d');
let view = null;

function resize() {
  if (!S.match) return;
  view = fitWorld(canvas, WORLD_W, WORLD_H);
}
window.addEventListener('resize', () => { if (S.match) resize(); });

function render(now, dt) {
  const m = S.match;
  fx.update(dt);
  quips.update(dt);
  const [sx, sy] = fx.shakeOffset();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#1b1a1f';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const mm = [...view.m];
  mm[4] += sx * view.dpr; mm[5] += sy * view.dpr;
  ctx.setTransform(...mm);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, WORLD_W, WORLD_H); ctx.clip();
  const t = now / 1000;
  const heads = [];
  drawRiver(ctx, m, t, {
    headsOut: heads,
    fxOf: (p) => {
      const tt = squash.get(p.id);
      const k = tt ? (now - tt) / 240 : 1;
      return { squash: k < 1 ? Math.sin(k * Math.PI) * 0.14 : 0, pose: attacking('raft' + p.id) ? 'hold' : 'sprite' };
    },
  });
  if (m.state === 'run') drawSpeedLines(ctx, m.speed(), t);
  fx.drawGround(ctx);
  fx.drawAir(ctx);
  quips.draw(ctx, (id) => { const hd = heads.find((h) => h.p.id === id); return hd ? { x: hd.x, y: hd.y - 32 } : null; }, { size: 20, bounds: { w: WORLD_W, h: WORLD_H } });
  ctx.restore();
}

let hudAt = 0;
function updateHud(now) {
  if (now - hudAt < 120) return;
  hudAt = now;
  const m = S.match;
  const left = m.alive().length;
  $('hud-timer').textContent = `${Math.floor(Math.min(m.dist, m.level.length))} / ${m.level.length} m`;
  $('rp-speed').textContent = `${m.level.name}・${m.speed().toFixed(1)} m/s・還在漂 ${left}/${m.players.length}`;
  updateProgress();
  renderRank(m.standings().map((p) => ({
    id: p.id, name: p.name, color: p.color, chara: p.chara,
    text: p.out ? `${m.distOf(p)}m` : `★ ${p.stars}`, cls: p.out ? 'dead' : '',
  })));
}

let statusAt = 0;
function sendStatus(now) {
  if (now - statusAt < 100) return;
  statusAt = now;
  const m = S.match;
  const order = m.standings();
  const ph = m.state === 'countdown' ? 'count' : m.state === 'run' ? 'run' : m.state === 'end' ? 'end' : 'done';
  const left = m.alive().length;
  order.forEach((p, i) => {
    if (p.bot) return;
    room.sendTo(p.id, {
      t: 'st', g: 'raft', ph, c: ph === 'count' ? Math.ceil(-m.time) : 0,
      d: m.distOf(p), L: m.level.length, st: p.stars, rk: i + 1, n: order.length, left,
      out: p.out ? 1 : 0, kind: p.crashKind || '', air: p.h > 0 ? 1 : 0,
      sp: Math.round(m.speed() * 10) / 10, lv: m.level.name,
    });
  });
}

runLoop({
  active: () => (S.phase === 'play' || S.phase === 'results') && S.match && view,
  step: (dt) => { if (S.phase === 'play') S.match.step(dt); },
  frame: (dt, now) => {
    if (S.phase === 'play') { handleEvents(); sendStatus(now); }
    render(now, dt);
    updateHud(now);
  },
});

