// 相撲擂台的主機畫面：等候室（共用的 room.js）、比賽畫面、結果頒獎台。

import { STAGES, ROUND_OPTIONS, WORLD_W, WORLD_H, SUMO, SUMO_ITEMS, SumoMatch, stageById } from './sumo.js';
import { drawSumoBackground, drawRing, drawSumoFighter, drawSumoTag, drawStageThumb, drawSumoItem, drawWindArrow, drawStormFlags } from './sumo-render.js';
import { FX, Ambient } from './fx.js';
import { charaImg } from './characters.js';
import { sfx } from './audio.js';
import { createRoom, esc, show } from './room.js';
import { toast, bigText, banner, resetHud, startConfetti } from './hud.js';
import { chipRow, markChips, cardList, markCards, showPodium, runLoop, fitWorld, renderRank, resetRank } from './host-kit.js';

const $ = (id) => document.getElementById(id);
const G = { stageId: STAGES[0].id, rounds: 5, items: 1 };

const room = createRoom({
  game: 'sumo',
  storageKey: 'pr-sumo',
  loadSettings(saved) {
    if (STAGES.some((s) => s.id === saved.stage)) G.stageId = saved.stage;
    if (ROUND_OPTIONS.includes(saved.rounds)) G.rounds = saved.rounds;
    if (saved.items === 0 || saved.items === 1) G.items = saved.items;
  },
  saveSettings: () => ({ stage: G.stageId, rounds: G.rounds, items: G.items }),
  lobbyInfo: () => ({ stage: G.stageId, rounds: G.rounds, items: G.items }),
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
    chipRow('item-chips', [1, 0], (v) => (v ? '有道具' : '沒有道具'), (v) => { G.items = v; room.saveSettings(); room.refreshLobby(); });
    $('again-btn').onclick = startMatch;
    $('lobby-btn').onclick = () => { S.match = null; resetHud(); room.backToLobby(); };
    $('end-btn').onclick = () => { if (S.match) S.match.finish(); };
  },
  afterRefresh() {
    markCards('track-list', G.stageId);
    markChips('round-chips', G.rounds);
    markChips('item-chips', G.items);
    const st = stageById(G.stageId);
    const items = G.items ? '・台上會冒出🍙大飯糰（變大變重）、🌶️辣椒（連續衝撞）、🍌香蕉皮（踩到滑一跤）' : '';
    $('track-info').innerHTML = `<b>${esc(st.name)}</b>　${esc(st.desc)}　・把對手撞出擂台，最後站著的人拿下一回合${items}`;
  },
  start: startMatch,
});
const S = room.S;
S.match = null;

// ── 比賽 ─────────────────────────────────────────────

const fx = new FX();
let ambient = null;
const squash = new Map();       // 被撞到時壓扁一下
const BUMP_WORDS = ['BAM!', 'POW!', 'WHAM!', '碰！', 'BONK!'];
const AMBIENT_OF = { ice: 'snow', typhoon: 'rain' };
const dustColor = () => ({ ice: '#f2fbff', typhoon: '#e3c595' }[S.match.stage.theme] || '#ead2a6');

function startMatch() {
  room.keepAwake();
  const entries = room.entries();
  if (!entries.length) return;
  S.match = new SumoMatch(stageById(G.stageId), entries, G.rounds, { items: !!G.items });
  S.racers = entries.filter((e) => !e.bot).map((e) => e.id);
  S.results = null;
  S.phase = 'play';
  fx.clear();
  const amb = AMBIENT_OF[S.match.stage.theme];
  ambient = amb ? new Ambient(amb, { alpha: amb === 'rain' ? 0.55 : 0.8 }) : null;
  wind = amb === 'rain' ? new Ambient('wind', { alpha: 0.7, density: 1 }) : null;
  if (wind) wind.setWind(0, 0);
  squash.clear();
  resetRank();
  resetHud();
  $('end-btn').classList.remove('hidden');
  show('h-race');
  resize();
  room.refreshLobby();
}

let wind = null;                 // 颱風擂台的強風線
const ITEM_ICON = { giant: '🍙', chili: '🌶️', banana: '🍌' };
const WIND_ARROWS = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'];
const arrowOf = (a) => WIND_ARROWS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];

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
          fx.pop(e.x, e.y, BUMP_WORDS[Math.floor(Math.random() * BUMP_WORDS.length)], { r: e.dash ? 40 : 28, dy: -60 });
          fx.ring(e.x, e.y + 10, { r0: 16, r1: e.dash ? 110 : 70, life: 0.35, w: 5, flat: 0.45 });
          fx.sparks(e.x, e.y - 30, { n: e.dash ? 12 : 6, speed: 380 });
          if (e.dash && e.p > 380) fx.shake(7, 0.25);
          squash.set(e.a, now); squash.set(e.b, now);
        }
        for (const id of [e.a, e.b]) room.sendTo(id, { t: 'fx', k: 'bump', p: e.p });
        break;
      }
      case 'dash':
        fx.dust(e.x - Math.cos(e.a) * 26, e.y + 14 - Math.sin(e.a) * 14, { n: 5, color: dustColor(), vx: -Math.cos(e.a) * 90, vy: -Math.sin(e.a) * 60, size: 10 });
        break;
      case 'out': {
        const v = byId(e.id), k = byId(e.by);
        fx.pop(e.x, e.y, 'OUT!', { r: 46, fill: '#e23a2c', color: '#ffcf33', life: 0.9, dy: -60 });
        fx.shake(9, 0.3);
        splashes.push({ id: e.id, at: SUMO.fallTime * 0.6 });
        sfx.bump();
        if (v && !v.bot) toast(k ? `${k.name} 把 ${v.name} 撞下擂台！` : `${v.name} 自己掉下去了`, k ? k.color : v.color);
        else if (k) toast(`${k.name} 把 ${v.name} 撞下擂台！`, k.color);
        room.sendTo(e.id, { t: 'fx', k: 'down', name: k ? k.name : '' });
        if (k) room.sendTo(k.id, { t: 'fx', k: 'ko', name: v.name });
        break;
      }
      case 'roundWin': {
        const w = byId(e.id);
        if (w) { fx.confetti(w.x, w.y - 40, { n: 50 }); fx.float(w.x, w.y - 150, 'WIN!', { size: 40, life: 1.6 }); }
        banner(w ? `${w.name} 拿下第 ${e.n} 回合！` : `第 ${e.n} 回合平手`, 'finish');
        sfx.lap();
        room.broadcast({ t: 'fx', k: 'roundWin', name: w ? w.name : '', me: '' });
        if (w) room.sendTo(w.id, { t: 'fx', k: 'roundWin', name: w.name, me: 1 });
        break;
      }
      case 'itemSpawn':
        fx.stars(e.x, e.y - 10, { n: 6, color: '#fbf1d8', speed: 110 });
        fx.ring(e.x, e.y + 6, { r0: 6, r1: 46, life: 0.4, w: 3, flat: 0.4, color: '#ffcf33' });
        break;
      case 'item': {
        const p = byId(e.id);
        const def = SUMO_ITEMS[e.kind];
        if (e.kind === 'banana') {
          fx.pop(e.x, e.y, '滑！', { r: 30, fill: '#ffd23f', color: '#1b1a1f', dy: -70 });
          sfx.bump();
        } else {
          fx.stars(e.x, e.y - 20, { n: 8 });
          fx.float(e.x, e.y - 110, def.name + '！', { size: 26, color: e.kind === 'chili' ? '#ff8a4c' : '#fbf1d8' });
          sfx.lap();
        }
        if (p && !p.bot) toast(e.kind === 'banana' ? `${p.name} 踩到香蕉皮 🍌` : `${p.name} 吃到${def.name} ${ITEM_ICON[e.kind]}`, p.color);
        room.sendTo(e.id, { t: 'fx', k: 'item', kind: e.kind });
        break;
      }
      case 'windWarn':
        banner(`強風要來了 ${arrowOf(e.a)}`);
        sfx.count();
        room.broadcast({ t: 'fx', k: 'wind', a: arrowOf(e.a) });
        break;
      case 'wind':
        if (wind) wind.setWind(e.a, 1);
        if (ambient) ambient.setWind(e.a, 1);
        fx.shake(4, 0.4);
        sfx.bump();
        break;
      case 'windEnd':
        if (wind) wind.setWind(0, 0);
        if (ambient) ambient.setWind(0, 0);
        break;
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

const splashes = [];             // 掉下去的人：落水那一刻噴水花（土俵是揚起塵土）
function updateFx(dt) {
  const m = S.match;
  fx.update(dt);
  if (ambient) ambient.update(dt);
  if (wind) wind.update(dt);
  for (let i = splashes.length - 1; i >= 0; i--) {
    const sp = splashes[i];
    const p = m.players.find((q) => q.id === sp.id);
    if (!p || p.fallT >= sp.at || !p.alive) {
      splashes.splice(i, 1);
      if (!p) continue;
      if (m.stage.theme === 'dohyo') { fx.dust(p.x, p.y + 12, { n: 9, color: '#ead2a6', size: 14, speed: 90 }); fx.debris(p.x, p.y, { n: 6 }); }
      else fx.splash(p.x, p.y + 12, { n: 18, color: m.stage.theme === 'ice' ? '#e6f6fc' : '#d8eef6' });
    }
  }
  // 快速移動時腳邊揚起一點塵土（冰上是冰屑）
  if (m.state === 'fight') {
    for (const p of m.standing()) {
      const sp = Math.hypot(p.vx, p.vy);
      if (sp > 230 && Math.random() < dt * (p.slipT > 0 ? 30 : 8)) {
        fx.dust(p.x - (p.vx / sp) * 20, p.y + 16, { n: 1, color: dustColor(), size: 7, speed: 20, life: 0.5 });
      }
    }
  }
}

function render(now, dt) {
  const m = S.match;
  updateFx(dt);
  const [sx, sy] = fx.shakeOffset();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#1b1a1f';
  if (sx || sy) ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bg, sx * view.dpr, sy * view.dpr);
  const mm = [...view.m];
  mm[4] += sx * view.dpr; mm[5] += sy * view.dpr;
  ctx.setTransform(...mm);
  const t = now / 1000;
  drawRing(ctx, m.stage, m.R, Math.max(0, m.time));
  for (const it of m.items) drawSumoItem(ctx, it, m.time);
  drawWindArrow(ctx, m.wind, t);
  fx.drawGround(ctx);
  const water = m.stage.theme !== 'dohyo';
  const list = m.players.filter((p) => p.alive).sort((a, b) => (a.falling === b.falling ? a.y - b.y : a.falling ? -1 : 1));
  const order = m.standings();
  const rank = new Map(order.map((p, i) => [p.id, i + 1]));
  for (const p of list) {
    const tt = squash.get(p.id);
    const k = tt ? (now - tt) / 220 : 1;
    drawSumoFighter(ctx, p, t, {
      water, squash: k < 1 ? Math.sin(k * Math.PI) * 0.16 : 0,
      giant: Math.max(0, p.giantUntil - m.time), chili: Math.max(0, p.chiliUntil - m.time),
    });
  }
  if (m.stage.theme === 'typhoon') drawStormFlags(ctx, m.stage, m.wind, t);
  for (const p of list) drawSumoTag(ctx, p, rank.get(p.id), m.time < p.giantUntil ? SUMO.giantScale : 1);
  fx.drawAir(ctx);
  if (wind) wind.draw(ctx);
  if (ambient) ambient.draw(ctx);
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
      dash: Math.round((p.dashCd / SUMO.dashCd) * 100) / 100,
      pw: m.time < p.giantUntil ? 'giant' : m.time < p.chiliUntil ? 'chili' : p.slipT > 0 ? 'banana' : '',
      wd: m.wind && m.wind.phase !== 'calm' ? arrowOf(m.wind.a) : '',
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
