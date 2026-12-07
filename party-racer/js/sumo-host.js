// 相撲擂台的主機畫面：等候室（共用的 room.js）、比賽畫面、結果頒獎台。

import { STAGES, ROUND_OPTIONS, WORLD_W, WORLD_H, SumoMatch, stageById } from './sumo.js';
import { drawSumoBackground, drawRing, drawSumoFighter, drawSumoTag, drawSumoEffects, drawStageThumb } from './sumo-render.js';
import { charaImg } from './characters.js';
import { sfx } from './audio.js';
import { createRoom, esc, show } from './room.js';
import { toast, bigText, banner, resetHud, startConfetti } from './hud.js';
import { chipRow, markChips, cardList, markCards, showPodium, runLoop, fitWorld, renderRank, resetRank } from './host-kit.js';

const $ = (id) => document.getElementById(id);
const G = { stageId: STAGES[0].id, rounds: 5 };

const room = createRoom({
  game: 'sumo',
  storageKey: 'pr-sumo',
  loadSettings(saved) {
    if (STAGES.some((s) => s.id === saved.stage)) G.stageId = saved.stage;
    if (ROUND_OPTIONS.includes(saved.rounds)) G.rounds = saved.rounds;
  },
  saveSettings: () => ({ stage: G.stageId, rounds: G.rounds }),
  lobbyInfo: () => ({ stage: G.stageId, rounds: G.rounds }),
  slotSub: () => '',
  slotArt(el, p) {
    if (el.dataset.key !== p.chara) { el.dataset.key = p.chara; el.innerHTML = charaImg(p.chara, 'sprite'); }
  },
  onInput(p, m) {
    p.input = { mx: m.mx, my: m.my, d: m.d };
    if (S.match) S.match.setInput(p.id, p.input);
  },
  onDrop(p) {
    p.input = { mx: 0, my: 0, d: 0 };
    if (S.match) S.match.setInput(p.id, p.input);
  },
  onReady() {
    cardList('track-list', STAGES, (cv, st) => drawStageThumb(cv, st), (id) => { G.stageId = id; room.saveSettings(); room.refreshLobby(); });
    chipRow('round-chips', ROUND_OPTIONS, (v) => `${v} 回合`, (v) => { G.rounds = v; room.saveSettings(); room.refreshLobby(); });
    $('again-btn').onclick = startMatch;
    $('lobby-btn').onclick = () => { S.match = null; resetHud(); room.backToLobby(); };
    $('end-btn').onclick = () => { if (S.match) S.match.finish(); };
  },
  afterRefresh() {
    markCards('track-list', G.stageId);
    markChips('round-chips', G.rounds);
    const st = stageById(G.stageId);
    $('track-info').innerHTML = `<b>${esc(st.name)}</b>　${esc(st.desc)}　・把對手撞出擂台，最後站著的人拿下一回合`;
  },
  start: startMatch,
});
const S = room.S;
S.match = null;

// ── 比賽 ─────────────────────────────────────────────

const effects = [];             // 碰撞、出局的漫畫字
const squash = new Map();       // 被撞到時壓扁一下
const BUMP_WORDS = ['BAM!', 'POW!', 'WHAM!', '碰！', 'BONK!'];

function startMatch() {
  room.keepAwake();
  const entries = room.entries();
  if (!entries.length) return;
  S.match = new SumoMatch(stageById(G.stageId), entries, G.rounds);
  S.racers = entries.filter((e) => !e.bot).map((e) => e.id);
  S.results = null;
  S.phase = 'play';
  effects.length = 0;
  squash.clear();
  resetRank();
  resetHud();
  $('end-btn').classList.remove('hidden');
  show('h-race');
  resize();
  room.refreshLobby();
}

function addEffect(x, y, text, opt = {}) {
  effects.push({ x, y, text, t: performance.now(), life: opt.life || 600, r: opt.r || 34, fill: opt.fill || '#ffcf33', color: opt.color || '#e23a2c', rot: (Math.random() - 0.5) * 0.5, seed: Math.floor(Math.random() * 1000) });
  while (effects.length > 6) effects.shift();
}

let bumpSfxAt = 0;
function handleEvents() {
  const m = S.match;
  const byId = (id) => m.players.find((p) => p.id === id);
  for (const e of m.drainEvents()) {
    switch (e.type) {
      case 'round':
        if (e.n > 1) room.broadcast({ t: 'fx', k: 'round', n: e.n });
        break;
      case 'count':
        bigText(String(e.n), 'c' + e.n); sfx.count();
        room.broadcast({ t: 'fx', k: 'count', n: e.n });
        break;
      case 'go':
        bigText('開打！', 'go'); sfx.go();
        room.broadcast({ t: 'fx', k: 'go' });
        break;
      case 'bump': {
        const now = performance.now();
        if (e.p > 200 || e.dash) {
          if (now - bumpSfxAt > 80) { bumpSfxAt = now; sfx.bump(); }
          addEffect(e.x, e.y, BUMP_WORDS[Math.floor(Math.random() * BUMP_WORDS.length)], { r: e.dash ? 40 : 28 });
          squash.set(e.a, now); squash.set(e.b, now);
        }
        for (const id of [e.a, e.b]) room.sendTo(id, { t: 'fx', k: 'bump', p: e.p });
        break;
      }
      case 'out': {
        const v = byId(e.id), k = byId(e.by);
        addEffect(e.x, e.y, 'OUT!', { r: 46, fill: '#e23a2c', color: '#ffcf33', life: 900 });
        sfx.bump();
        if (v && !v.bot) toast(k ? `${k.name} 把 ${v.name} 撞下擂台！` : `${v.name} 自己掉下去了`, k ? k.color : v.color);
        else if (k) toast(`${k.name} 把 ${v.name} 撞下擂台！`, k.color);
        room.sendTo(e.id, { t: 'fx', k: 'down', name: k ? k.name : '' });
        if (k) room.sendTo(k.id, { t: 'fx', k: 'ko', name: v.name });
        break;
      }
      case 'roundWin': {
        const w = byId(e.id);
        banner(w ? `${w.name} 拿下第 ${e.n} 回合！` : `第 ${e.n} 回合平手`, 'finish');
        sfx.lap();
        room.broadcast({ t: 'fx', k: 'roundWin', name: w ? w.name : '', me: '' });
        if (w) room.sendTo(w.id, { t: 'fx', k: 'roundWin', name: w.name, me: 1 });
        break;
      }
      case 'done':
        $('end-btn').classList.add('hidden');
        sfx.finish();
        setTimeout(showResults, 900);
        break;
      default:
        break;
    }
  }
}

function showResults() {
  if (!S.match || S.phase !== 'play') return;
  S.phase = 'results';
  const list = S.match.results();
  S.results = list;
  room.broadcast({ t: 'res', list });
  room.refreshLobby();
  showPodium(list, {
    sub: (r) => `拿下 ${r.pts} 回合・撞下 ${r.ko} 人`,
    tail: (r) => `★ ${r.pts}・撞下 ${r.ko}`,
    note: (r) => `掉下去 ${r.falls} 次`,
  });
  $('results').classList.remove('hidden');
  requestAnimationFrame(startConfetti);
}

// ── 畫面 ─────────────────────────────────────────────

const canvas = $('game');
const ctx = canvas.getContext('2d');
const bg = document.createElement('canvas');
let view = null;

function resize() {
  if (!S.match) return;
  view = fitWorld(canvas, WORLD_W, WORLD_H);
  bg.width = Math.round(canvas.width);
  bg.height = Math.round(canvas.height);
  const b = bg.getContext('2d');
  b.setTransform(...view.m);
  drawSumoBackground(b, S.match.stage);
}
window.addEventListener('resize', () => { if (S.match) resize(); });

function render(now) {
  const m = S.match;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(bg, 0, 0);
  ctx.setTransform(...view.m);
  drawRing(ctx, m.stage, m.R, Math.max(0, m.time));
  const ice = m.stage.theme === 'ice';
  const list = m.players.filter((p) => p.alive).sort((a, b) => (a.falling === b.falling ? a.y - b.y : a.falling ? -1 : 1));
  const order = m.standings();
  const rank = new Map(order.map((p, i) => [p.id, i + 1]));
  for (const p of list) {
    const t = squash.get(p.id);
    const k = t ? (now - t) / 220 : 1;
    drawSumoFighter(ctx, p, now / 1000, { ice, squash: k < 1 ? Math.sin(k * Math.PI) * 0.16 : 0 });
  }
  for (const p of list) drawSumoTag(ctx, p, rank.get(p.id));
  drawSumoEffects(ctx, effects, now);
}

let hudAt = 0;
function updateHud(now) {
  if (now - hudAt < 150) return;
  hudAt = now;
  const m = S.match;
  $('hud-timer').textContent = `ROUND ${m.round}/${m.rounds}`;
  renderRank(m.standings().map((p) => ({
    id: p.id, name: p.name, color: p.color, chara: p.chara,
    text: `★ ${p.pts}`, cls: p.alive && !p.falling ? '' : 'dead',
  })));
}

let statusAt = 0;
function sendStatus(now) {
  if (now - statusAt < 100) return;
  statusAt = now;
  const m = S.match;
  const order = m.standings();
  const ph = m.state === 'countdown' ? 'count' : m.state === 'fight' ? 'run' : m.state === 'roundEnd' ? 'end' : 'done';
  const left = m.standing().length;
  order.forEach((p, i) => {
    if (p.bot) return;
    room.sendTo(p.id, {
      t: 'st', g: 'sumo', ph, c: ph === 'count' ? Math.ceil(-m.time) : 0,
      rd: m.round, R: m.rounds, pts: p.pts, ko: p.ko, rk: i + 1, n: order.length,
      up: p.alive && !p.falling ? 1 : 0, left,
      dash: Math.round((p.dashCd / 1.5) * 100) / 100,
    });
  });
}

runLoop({
  active: () => (S.phase === 'play' || S.phase === 'results') && S.match && view,
  step: (dt) => { if (S.phase === 'play') S.match.step(dt); },
  frame: (dt, now) => {
    if (S.phase === 'play') { handleEvents(); sendStatus(now); }
    render(now);
    updateHud(now);
  },
});
