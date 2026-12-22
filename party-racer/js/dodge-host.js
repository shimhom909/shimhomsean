// 躲避球的主機畫面：等候室（分隊預覽、局數、球數）、比賽畫面（局數比分、時間、內場剩幾人）、結果。

import { WORLD_W, WORLD_H, DODGE, TEAMS, ROUND_OPTIONS, BALL_OPTIONS, COURT, DodgeMatch, assignTeams, maxBalls } from './dodge.js';
import { drawGym, drawDodgeball, drawDodger, drawDodgerTag, drawDodgeThumb } from './dodge-render.js';
import { FX } from './fx.js';
import { whenCharasLoaded, charaImg, charaCard } from './characters.js';
import { sfx, tone } from './audio.js';
import { createRoom, esc, show } from './room.js';
import { toast, bigText, banner, resetHud, startConfetti, fmtClock } from './hud.js';
import { chipRow, markChips, runLoop, fitWorld } from './host-kit.js';

const $ = (id) => document.getElementById(id);
const G = { rounds: 5, balls: 3 };

function lobbyTeams() {
  return assignTeams([...room.humans().filter((p) => p.connected), ...S.bots]);
}

const room = createRoom({
  game: 'dodge',
  storageKey: 'pr-dodge',
  defaultBots: 5,
  minPlayers: 2,
  loadSettings(saved) {
    if (ROUND_OPTIONS.includes(saved.rounds)) G.rounds = saved.rounds;
    if (BALL_OPTIONS.includes(saved.balls)) G.balls = saved.balls;
  },
  saveSettings: () => ({ rounds: G.rounds, balls: G.balls }),
  lobbyInfo: () => ({ rounds: G.rounds, balls: Math.min(G.balls, maxBalls(room.entries().length)), teams: Object.fromEntries(lobbyTeams()) }),
  slotSub: (p) => { const t = lobbyTeams().get(p.id); return t ? TEAMS[t].name : ''; },
  slotArt(el, p) {
    if (el.dataset.key !== p.chara) { el.dataset.key = p.chara; el.innerHTML = charaImg(p.chara, 'sprite'); }
  },
  onInput(p, m) {
    p.input = { mx: m.mx, my: m.my, k: m.k, d: m.d };
    if (S.match) S.match.setInput(p.id, p.input);
  },
  onDrop(p) {
    p.input = { mx: 0, my: 0, k: 0, d: 0 };
    if (S.match) S.match.setInput(p.id, p.input);
  },
  onReady() {
    chipRow('round-chips', ROUND_OPTIONS, (v) => `搶 ${Math.floor(v / 2) + 1} 勝`, (v) => { G.rounds = v; room.saveSettings(); room.refreshLobby(); });
    chipRow('ball-chips', BALL_OPTIONS, (v) => (v === 1 ? '1 顆（經典）' : `${v} 顆`), (v) => { G.balls = v; room.saveSettings(); room.refreshLobby(); });
    const thumb = () => drawDodgeThumb($('dodge-thumb'), { chibis: ['cat', 'dog', 'rabbit', 'raccoon'] });
    requestAnimationFrame(thumb);
    whenCharasLoaded(thumb);
    $('again-btn').onclick = startMatch;
    $('lobby-btn').onclick = () => { S.match = null; resetHud(); room.backToLobby(); };
    $('end-btn').onclick = () => { if (S.match) S.match.finish(); };
  },
  afterRefresh() {
    markChips('round-chips', G.rounds);
    markChips('ball-chips', G.balls);
    $('track-info').innerHTML = '碰到地上的球就撿起來，<b>按住「丟球」蓄力、放開丟出去</b>；球飛過來時按<b>「接球」</b>擺架式接住。'
      + '<br>被丟中就到<b>外場</b>（對方場地外圍），外場的人丟中對手就能回內場；<b>接住球＝丟的人出局</b>，還能救一位隊友回來。把對方內場打光拿下一局。'
      + (maxBalls(room.entries().length) < G.balls ? `<br><small>人數少，這場會用 ${maxBalls(room.entries().length)} 顆球（大約兩人一顆）</small>` : '');
    const tm = lobbyTeams();
    const all = [...room.humans().filter((p) => p.connected), ...S.bots];
    const side = (t) => all.filter((p) => tm.get(p.id) === t)
      .map((p) => `<span class="tp-face" style="--pc:${p.color}" title="${esc(p.name)}">${charaImg(p.chara, 'face')}</span>`).join('');
    const nr = all.filter((p) => tm.get(p.id) === 'red').length, nb = all.length - nr;
    $('team-preview').innerHTML = `<div class="tp red"><b>紅隊 ${nr}</b>${side('red')}</div><i>VS</i><div class="tp blue"><b>藍隊 ${nb}</b>${side('blue')}</div>`;
  },
  start: startMatch,
});
const S = room.S;
S.match = null;

// ── 比賽 ─────────────────────────────────────────────

const fx = new FX();
const WOOD = '#f1d6a6';

function startMatch() {
  room.keepAwake();
  const entries = room.entries();
  if (entries.length < 2) return;
  S.match = new DodgeMatch(entries, G.rounds, { balls: G.balls });
  S.racers = entries.filter((e) => !e.bot).map((e) => e.id);
  S.results = null;
  S.phase = 'play';
  fx.clear();
  resetHud();
  $('end-btn').classList.remove('hidden');
  show('h-race');
  resize();
  room.refreshLobby();
}

function handleEvents() {
  const m = S.match;
  const byId = (id) => m.players.find((p) => p.id === id);
  for (const e of m.drainEvents()) {
    switch (e.type) {
      case 'round':
        if (e.n > 1) bigText(`第 ${e.n} 局`, 'go small');
        room.broadcast({ t: 'fx', k: 'round', n: e.n });
        break;
      case 'count':
        bigText(String(e.n), 'c' + e.n); sfx.count();
        room.broadcast({ t: 'fx', k: 'count', n: e.n });
        break;
      case 'go':
        bigText('開打！', 'go'); sfx.go();
        room.broadcast({ t: 'fx', k: 'go' });
        break;
      case 'pick': {
        tone(520, 0.05, { type: 'triangle', vol: 0.05 });
        fx.dust(e.x, e.y + 8, { n: 2, color: WOOD, size: 6, speed: 30 });
        const p = byId(e.id);
        if (p && !p.bot) room.sendTo(p.id, { t: 'fx', k: 'pick' });
        break;
      }
      case 'throw':
        if (e.power) {
          sfx.whoosh();
          fx.pop(e.x, e.y, 'POWER!', { r: 32, fill: '#f5891f', color: '#ffcf33', dy: -46 });
          fx.shake(4, 0.15);
        } else sfx.shot();
        fx.dust(e.x - Math.cos(e.a) * 20, e.y + 12, { n: 3, color: WOOD, size: 7, speed: 50 });
        break;
      case 'stance':
        tone(300, 0.05, { type: 'square', vol: 0.03 });
        break;
      case 'hit': {
        const v = byId(e.id), a = byId(e.by);
        sfx.bump();
        fx.pop(e.x, e.y - 20, ['BONK!', '啪！', 'OUCH!', 'POW!'][Math.floor(Math.random() * 4)], { r: e.power ? 38 : 32, dy: -50 });
        fx.stars(e.x, e.y - 40, { n: 6, speed: 120 });
        fx.ring(e.x, e.y, { r0: 10, r1: 70, life: 0.35, w: 4, color: TEAMS[v.team].color });
        fx.shake(e.power ? 9 : 5, 0.25);
        if (v && !v.bot) toast(`${v.name} 被${a ? ` ${a.name} ` : ''}打中，到外場！`, v.color);
        else if (a && !a.bot) toast(`${a.name} 打中 ${v.name}！`, a.color);
        room.sendTo(e.id, { t: 'fx', k: 'hitOut', name: a ? a.name : '' });
        if (a) room.sendTo(a.id, { t: 'fx', k: 'dhit', name: v ? v.name : '' });
        break;
      }
      case 'catch': {
        const c = byId(e.id);
        sfx.pickup();
        fx.pop(e.x, e.y - 30, '接住！', { r: 34, fill: '#3fa34d', color: '#fbf1d8', dy: -50 });
        fx.ring(e.x, e.y, { r0: 14, r1: 90, life: 0.45, w: 5, color: '#ffcf33' });
        fx.sparks(e.x, e.y - 20, { n: 10, speed: 220, color: '#ffcf33' });
        if (c && !c.bot) toast(`${c.name} 接住了！`, c.color);
        room.sendTo(e.id, { t: 'fx', k: 'caught' });
        break;
      }
      case 'caughtOut': {
        const t = byId(e.id), c = byId(e.by);
        fx.float(e.x, e.y - 60, '被接殺！', { color: '#ff70a6', size: 24 });
        if (t && !t.bot) toast(`${t.name} 的球被 ${c ? c.name : ''} 接住，出局！`, t.color);
        room.sendTo(e.id, { t: 'fx', k: 'caughtOut', name: c ? c.name : '' });
        break;
      }
      case 'revive': {
        const p = byId(e.id);
        sfx.lap();
        fx.float(e.x, e.y - 70, '復活！', { color: '#3fa34d', size: 26 });
        fx.ring(e.x, e.y, { r0: 10, r1: 80, life: 0.5, w: 5, color: '#3fa34d' });
        fx.confetti(e.x, e.y, { n: 14, speed: 200, up: 260, size: 0.8 });
        if (p && !p.bot) toast(e.how === 'catch' ? `${p.name} 被隊友救回內場！` : `${p.name} 從外場打中人，回到內場！`, p.color);
        room.sendTo(e.id, { t: 'fx', k: 'revive', how: e.how });
        break;
      }
      case 'pass':
        tone(660, 0.05, { type: 'triangle', vol: 0.05 });
        break;
      case 'return':
        fx.dust(e.from.x, e.from.y, { n: 4, color: '#fbf1d8', size: 8 });
        fx.dust(e.x, e.y, { n: 4, color: '#fbf1d8', size: 8 });
        break;
      case 'wall':
        fx.dust(e.x, e.y, { n: 3, color: WOOD, size: 6, speed: 40 });
        tone(140, 0.06, { type: 'square', vol: 0.04 });
        break;
      case 'roundWin': {
        const team = e.team ? TEAMS[e.team] : null;
        if (team) {
          const x = e.team === 'red' ? (COURT.l + 800) / 2 : (COURT.r + 800) / 2;
          fx.confetti(x, 460, { n: 60, colors: [team.color, '#fbf1d8', '#ffcf33'], speed: 480, size: 1.3 });
          bigText(`${team.name}拿下這局！`, 'go small goal-' + e.team);
          banner(e.timeUp ? `時間到！內場人多的${team.name}贏` : `${team.name}把對手全部打光！`, e.team === 'blue' ? 'finish' : '');
        } else {
          bigText('平手！', 'go small');
          banner('時間到，內場人數一樣');
        }
        sfx.finish();
        for (const p of m.players) {
          if (!p.bot) room.sendTo(p.id, { t: 'fx', k: 'roundWin', me: p.team === e.team ? 1 : 0, tie: e.team ? 0 : 1 });
        }
        break;
      }
      case 'done':
        $('end-btn').classList.add('hidden');
        banner('比賽結束！', 'finish');
        sfx.finish();
        setTimeout(showResults, 1600);
        break;
      default:
        break;
    }
  }
}

function showResults() {
  if (!S.match || S.phase !== 'play') return;
  S.phase = 'results';
  const m = S.match;
  const list = m.results();
  S.results = list;
  room.broadcast({ t: 'res', list });
  room.refreshLobby();
  const w = m.winner();
  $('results-title').textContent = w ? `${TEAMS[w].name}獲勝！` : '平手！';
  const board = (t) => {
    const rows = list.filter((r) => r.team === t).sort((a, b) => (b.hits + b.catches * 2) - (a.hits + a.catches * 2));
    return `<div class="team-board ${t}${w === t ? ' win' : ''}">
      <div class="tb-head"><b>${TEAMS[t].name}</b><span>${m.wins[t]}</span>${w === t ? '<em>WIN!</em>' : ''}</div>
      <div class="tb-cards">${rows.slice(0, 4).map((r) => `<div class="tb-card">${charaCard(r.chara)}<div class="pod-name" style="--pc:${r.color}">${esc(r.name)}</div><div class="pod-time">打中 ${r.hits}・接住 ${r.catches}・出局 ${r.outs}</div></div>`).join('')}</div>
    </div>`;
  };
  $('podium').innerHTML = `<div class="teams-result">${board('red')}<div class="tr-score">${m.wins.red} : ${m.wins.blue}</div>${board('blue')}</div>`;
  $('results-table').innerHTML = '';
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
  bg.width = canvas.width; bg.height = canvas.height;
  const b = bg.getContext('2d');
  b.setTransform(...view.m);
  drawGym(b);
}
window.addEventListener('resize', () => { if (S.match) resize(); });

function render(now, dt) {
  const m = S.match;
  fx.update(dt);
  const [sx, sy] = fx.shakeOffset();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (sx || sy) { ctx.fillStyle = '#1b1a1f'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.drawImage(bg, sx * view.dpr, sy * view.dpr);
  const mm = [...view.m];
  mm[4] += sx * view.dpr; mm[5] += sy * view.dpr;
  ctx.setTransform(...mm);
  const t = now / 1000;
  fx.drawGround(ctx);
  // 地上的球、人（依 y 排序），飛行中的球最後畫
  const items = [...m.players.map((p) => ({ y: p.y, p })), ...m.balls.filter((b) => b.holder === null && !b.live).map((b) => ({ y: b.y, b }))].sort((a, c) => a.y - c.y);
  for (const it of items) {
    if (it.b) drawDodgeball(ctx, it.b, t);
    else {
      const grip = drawDodger(ctx, it.p, m, t);
      if (it.p.ball !== null) drawDodgeball(ctx, m.balls[it.p.ball], t, grip);
    }
  }
  for (const b of m.balls) if (b.live) drawDodgeball(ctx, b, t);
  for (const p of m.players) drawDodgerTag(ctx, p);
  fx.drawAir(ctx);
}

let hudAt = 0;
function updateHud(now) {
  if (now - hudAt < 150) return;
  hudAt = now;
  const m = S.match;
  $('sc-red').textContent = m.wins.red;
  $('sc-blue').textContent = m.wins.blue;
  const clock = $('hud-timer');
  clock.textContent = m.state === 'countdown' ? `第 ${m.round} 局` : fmtClock(m.timeLeft());
  clock.classList.toggle('urgent', m.state === 'play' && m.timeLeft() <= 10);
  const dots = (t) => m.team(t).map((p) => `<i class="${p.out ? 'out' : ''}" style="--pc:${p.color}"></i>`).join('');
  const key = m.players.map((p) => (p.out ? 1 : 0)).join('');
  const el = $('hud-alive');
  if (el.dataset.key !== key) {
    el.dataset.key = key;
    el.innerHTML = `<span class="al red">內場 ${m.inner('red').length} ${dots('red')}</span><span class="al blue">${dots('blue')} 內場 ${m.inner('blue').length}</span>`;
  }
}

let statusAt = 0;
let lastTen = false;
function sendStatus(now) {
  if (now - statusAt < 100) return;
  statusAt = now;
  const m = S.match;
  if (!lastTen && m.state === 'play' && m.timeLeft() <= 10) { lastTen = true; banner('最後 10 秒！'); }
  if (m.timeLeft() > 10 || m.state !== 'play') lastTen = false;
  const ph = m.state === 'countdown' ? 'count' : m.state === 'play' ? 'run' : m.state === 'roundEnd' ? 'end' : 'done';
  for (const p of m.players) {
    if (p.bot) continue;
    room.sendTo(p.id, {
      t: 'st', g: 'dodge', ph, c: ph === 'count' ? Math.ceil(m.stateT) : 0,
      tm: p.team, wr: m.wins.red, wb: m.wins.blue, rd: m.round, R: m.rounds, tl: Math.ceil(m.timeLeft()),
      out: p.out ? 1 : 0, has: p.ball !== null ? 1 : 0, ch: Math.round(Math.min(1, p.charge / DODGE.chargeTime) * 100) / 100,
      cc: Math.round((p.catchCd / DODGE.catchCd) * 100) / 100, cat: p.catchT > 0 ? 1 : 0, stun: p.stunT > 0 ? 1 : 0,
      hits: p.hits, catches: p.catches, ir: m.inner('red').length, ib: m.inner('blue').length,
    });
  }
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
