// 三對三足球的主機畫面：等候室（分隊預覽）、比賽畫面（比分、時間）、結果。

import { WORLD_W, WORLD_H, SOC, TEAMS, TIME_OPTIONS, SoccerMatch, assignTeams } from './soccer.js';
import { drawPitch, drawBall, drawPlayer, drawPlayerTag, drawSoccerEffects } from './soccer-render.js';
import { charaImg, charaCard } from './characters.js';
import { sfx } from './audio.js';
import { createRoom, esc, show } from './room.js';
import { toast, bigText, banner, resetHud, startConfetti, fmtClock } from './hud.js';
import { chipRow, markChips, runLoop, fitWorld } from './host-kit.js';

const $ = (id) => document.getElementById(id);
const G = { minutes: 3 };

// 等候室目前的分隊（真人依加入順序輪流、電腦補平）
function lobbyTeams() {
  return assignTeams([...room.humans().filter((p) => p.connected), ...S.bots]);
}

const room = createRoom({
  game: 'soccer',
  storageKey: 'pr-soccer',
  defaultBots: 5,
  minPlayers: 2,
  loadSettings(saved) { if (TIME_OPTIONS.includes(saved.minutes)) G.minutes = saved.minutes; },
  saveSettings: () => ({ minutes: G.minutes }),
  lobbyInfo: () => ({ minutes: G.minutes, teams: Object.fromEntries(lobbyTeams()) }),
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
    chipRow('time-chips', TIME_OPTIONS, (v) => `${v} 分`, (v) => { G.minutes = v; room.saveSettings(); room.refreshLobby(); });
    $('again-btn').onclick = startMatch;
    $('lobby-btn').onclick = () => { S.match = null; resetHud(); room.backToLobby(); };
    $('end-btn').onclick = () => { if (S.match) S.match.finish(); };
  },
  afterRefresh() {
    markChips('time-chips', G.minutes);
    $('track-info').innerHTML = '紅隊往右攻、藍隊往左攻。<b>射門</b>踢球，<b>衝刺</b>撞到對手會讓他暈一下。';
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

const effects = [];
function addEffect(x, y, text, opt = {}) {
  effects.push({ x, y, text, t: performance.now(), life: opt.life || 600, r: opt.r || 30, fill: opt.fill || '#ffcf33', color: opt.color || '#e23a2c', rot: (Math.random() - 0.5) * 0.5, seed: Math.floor(Math.random() * 1000) });
  while (effects.length > 6) effects.shift();
}

function startMatch() {
  room.keepAwake();
  const entries = room.entries();
  if (entries.length < 2) return;
  S.match = new SoccerMatch(entries, G.minutes);
  S.racers = entries.filter((e) => !e.bot).map((e) => e.id);
  S.results = null;
  S.phase = 'play';
  effects.length = 0;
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
      case 'count':
        bigText(String(e.n), 'c' + e.n); sfx.count();
        room.broadcast({ t: 'fx', k: 'count', n: e.n });
        break;
      case 'go':
        if (m.clock < 0.1) { bigText('開球！', 'go'); sfx.go(); }
        room.broadcast({ t: 'fx', k: 'go' });
        break;
      case 'kick': {
        sfx.shot();
        const p = byId(e.id);
        if (p && !p.bot) room.sendTo(p.id, { t: 'fx', k: 'kick' });
        break;
      }
      case 'tackle': {
        const a = byId(e.by), v = byId(e.id);
        sfx.bump();
        addEffect(e.x, e.y, ['TACKLE!', '鏟！', 'WHAM!'][Math.floor(Math.random() * 3)], { r: 30 });
        room.sendTo(e.id, { t: 'fx', k: 'tackled', name: a ? a.name : '' });
        room.sendTo(e.by, { t: 'fx', k: 'tackle', name: v ? v.name : '' });
        break;
      }
      case 'post':
        addEffect(e.x, e.y + 30, '噹！', { r: 24, fill: '#fbf1d8', color: '#2a5db0' });
        sfx.bump();
        break;
      case 'goal': {
        const by = byId(e.by);
        const team = TEAMS[e.team];
        bigText('GOAL!', 'go goal-' + e.team);
        sfx.finish();
        banner(e.own ? `烏龍球！${team.name}得分` : by ? `${by.name} 進球！` : `${team.name}得分！`, e.team === 'blue' ? 'finish' : '');
        if (by) toast(e.own ? `${by.name} 踢進自家球門…` : `${by.name} 幫${team.name}進球！`, by.color);
        for (const p of m.players) {
          if (p.bot) continue;
          room.sendTo(p.id, { t: 'fx', k: 'goal', mine: p.team === e.team ? 1 : 0, own: e.own ? 1 : 0, me: p.id === e.by ? 1 : 0, name: by ? by.name : '' });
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
    const rows = list.filter((r) => r.team === t).sort((a, b) => b.goals - a.goals);
    return `<div class="team-board ${t}${w === t ? ' win' : ''}">
      <div class="tb-head"><b>${TEAMS[t].name}</b><span>${m.score[t]}</span>${w === t ? '<em>WIN!</em>' : ''}</div>
      <div class="tb-cards">${rows.slice(0, 4).map((r) => `<div class="tb-card">${charaCard(r.chara)}<div class="pod-name" style="--pc:${r.color}">${esc(r.name)}</div><div class="pod-time">進球 ${r.goals}${r.own ? `・烏龍 ${r.own}` : ''}・鏟球 ${r.tackles}</div></div>`).join('')}</div>
    </div>`;
  };
  $('podium').innerHTML = `<div class="teams-result">${board('red')}<div class="tr-score">${m.score.red} : ${m.score.blue}</div>${board('blue')}</div>`;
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
  drawPitch(b);
}
window.addEventListener('resize', () => { if (S.match) resize(); });

function render(now) {
  const m = S.match;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(bg, 0, 0);
  ctx.setTransform(...view.m);
  const t = now / 1000;
  const items = [...m.players.map((p) => ({ y: p.y, p })), { y: m.ball.y, ball: true }].sort((a, b) => a.y - b.y);
  for (const it of items) {
    if (it.ball) drawBall(ctx, m.ball);
    else drawPlayer(ctx, it.p, t);
  }
  for (const p of m.players) drawPlayerTag(ctx, p);
  drawSoccerEffects(ctx, effects, now);
}

let hudAt = 0;
function updateHud(now) {
  if (now - hudAt < 150) return;
  hudAt = now;
  const m = S.match;
  $('sc-red').textContent = m.score.red;
  $('sc-blue').textContent = m.score.blue;
  const clock = $('hud-timer');
  clock.textContent = fmtClock(m.timeLeft());
  clock.classList.toggle('urgent', m.state === 'play' && m.timeLeft() <= 10);
}

let statusAt = 0;
let lastTen = false;
function sendStatus(now) {
  if (now - statusAt < 100) return;
  statusAt = now;
  const m = S.match;
  if (!lastTen && m.state === 'play' && m.timeLeft() <= 10) { lastTen = true; banner('最後 10 秒！'); }
  if (m.timeLeft() > 10) lastTen = false;
  const ph = m.state === 'countdown' ? 'count' : m.state === 'play' ? 'run' : m.state === 'goal' ? 'goal' : m.state === 'kickoff' ? 'kick' : 'done';
  for (const p of m.players) {
    if (p.bot) continue;
    const near = Math.hypot(m.ball.x - p.x, m.ball.y - p.y) < SOC.pr + SOC.br + SOC.kickReach;
    room.sendTo(p.id, {
      t: 'st', g: 'soccer', ph, c: ph === 'count' ? Math.ceil(m.stateT) : 0,
      tm: p.team, r: m.score.red, b: m.score.blue, tl: Math.ceil(m.timeLeft()),
      dash: Math.round((p.dashCd / SOC.dashCd) * 100) / 100, has: near ? 1 : 0, stun: p.stunT > 0 ? 1 : 0, gl: p.goals,
    });
  }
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
