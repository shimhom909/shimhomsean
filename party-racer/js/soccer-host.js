// 三對三足球的主機畫面：等候室（分隊預覽）、比賽畫面（比分、時間）、結果。

import { WORLD_W, WORLD_H, SOC, TEAMS, TIME_OPTIONS, PITCHES, FIELD, GOAL, SoccerMatch, assignTeams, pitchById } from './soccer.js';
import { savedOk } from './office.js';
import { drawPitch, drawBall, drawPlayer, drawPlayerTag, drawSoccerThumb, drawNetBulge, drawCrowdFlashes, crowdSpot, playerGrip, drawAttackHint } from './soccer-render.js';
import { FX, Ambient } from './fx.js';
import { Quips } from './quips.js';
import { giveAwards, awardHTML } from './awards.js';
import { playMove, markAttack } from './moves.js';
import { charaImg, charaCard } from './characters.js';
import { sfx } from './audio.js';
import { createRoom, esc, show } from './room.js';
import { toast, bigText, banner, resetHud, startConfetti, fmtClock } from './hud.js';
import { chipRow, markChips, cardList, markCards, runLoop, fitWorld } from './host-kit.js';
import { bossHost } from './boss-view.js';
import { preloadAnims } from './sprites.js';

preloadAnims();   // 角色走路、被打的動畫圖先載好

const $ = (id) => document.getElementById(id);
const G = { minutes: 3, pitch: PITCHES[0].id };

// 等候室目前的分隊（真人依加入順序輪流、電腦補平）
// 主機點頭像或玩家在手機上選的隊（id → 'red' | 'blue'），沒選的自動平均分
const PICKS = new Map();
function lobbyTeams() {
  return assignTeams([...room.humans().filter((p) => p.connected), ...S.bots], PICKS);
}
function pickTeam(id, t) {
  if (S.phase === 'play' || (t !== 'red' && t !== 'blue')) return;
  PICKS.set(id, t);
  room.refreshLobby();
}

const room = createRoom({
  game: 'soccer',
  storageKey: 'pr-soccer',
  defaultBots: 5,
  minPlayers: 2,
  loadSettings(saved) {
    if (TIME_OPTIONS.includes(saved.minutes)) G.minutes = saved.minutes;
    if (savedOk(saved) && PITCHES.some((p) => p.id === saved.pitch)) G.pitch = saved.pitch;
  },
  saveSettings: () => ({ minutes: G.minutes, pitch: G.pitch }),
  venue: () => (G.pitch === 'roof' ? 'rooftop' : G.pitch),
  lobbyInfo: () => ({ minutes: G.minutes, pitch: G.pitch, teams: Object.fromEntries(lobbyTeams()) }),
  slotSub: (p) => { const t = lobbyTeams().get(p.id); return t ? TEAMS[t].name : ''; },
  slotArt(el, p) {
    if (el.dataset.key !== p.chara) { el.dataset.key = p.chara; el.innerHTML = charaImg(p.chara, 'sprite'); }
  },
  onInput(p, m) {
    p.input = { mx: m.mx, my: m.my, k: m.k, d: m.d };
    if (S.match) S.match.setInput(p.id, p.input);
  },
  onTeam(p, m) { pickTeam(p.id, m.v); },
  onDrop(p) {
    p.input = { mx: 0, my: 0, k: 0, d: 0 };
    if (S.match) S.match.setInput(p.id, p.input);
  },
  onReady() {
    cardList('track-list', PITCHES, (cv, pt) => drawSoccerThumb(cv, { pitch: pt }), (id) => { G.pitch = id; room.saveSettings(); room.refreshLobby(); });
    chipRow('time-chips', TIME_OPTIONS, (v) => `${v} 分`, (v) => { G.minutes = v; room.saveSettings(); room.refreshLobby(); });
    // 點隊伍預覽裡的頭像：換到另一隊
    $('team-preview').onclick = (e) => {
      const f = e.target.closest('[data-id]');
      if (f) pickTeam(f.dataset.id, lobbyTeams().get(f.dataset.id) === 'red' ? 'blue' : 'red');
    };
    $('again-btn').onclick = startMatch;
    $('lobby-btn').onclick = () => { S.match = null; boss.stop(); resetHud(); room.backToLobby(); };
    $('end-btn').onclick = () => { if (S.match) S.match.finish(); };
  },
  afterRefresh() {
    markChips('time-chips', G.minutes);
    markCards('track-list', G.pitch);
    const pt = pitchById(G.pitch);
    $('track-info').innerHTML = `<b>${esc(pt.name)}</b>　${esc(pt.desc)}<br>紅隊往右攻、藍隊往左攻。<b>射門</b>踢球，<b>衝刺</b>撞到對手會讓他暈一下；<b>衝刺接射門</b>是火焰射門，打到對手會把他撞暈。`;
    const tm = lobbyTeams();
    const all = [...room.humans().filter((p) => p.connected), ...S.bots];
    const side = (t) => all.filter((p) => tm.get(p.id) === t)
      .map((p) => `<button type="button" class="tp-face" data-id="${esc(p.id)}" style="--pc:${p.color}" title="${esc(p.name)}：點一下換隊">${charaImg(p.chara, 'face')}</button>`).join('');
    const nr = all.filter((p) => tm.get(p.id) === 'red').length, nb = all.length - nr;
    $('team-preview').innerHTML = `<div class="tp red"><b>紅隊 ${nr}</b>${side('red')}</div><i>VS</i><div class="tp blue"><b>藍隊 ${nb}</b>${side('blue')}</div><p class="tp-hint">點頭像可以換隊，玩家也能在手機上自己換</p>`;
  },
  start: startMatch,
});
const S = room.S;
S.match = null;
// 老闆巡視（頂樓才有）：腳步聲 → 老闆從圍欄後面回頭看，這時還在動的人被抓到、罰站 2 秒（一二三木頭人）
const playerOf = (id) => S.match && S.match.players.find((p) => p.id === id);
const boss = bossHost(room, {
  mode: 'freeze', side: 'top',
  onCaught(ids) {
    for (const id of ids) { const p = playerOf(id); if (p) p.stunT = Math.max(p.stunT, 2); }
    return '罰站 2 秒';
  },
  freezeBot(id, on) { const p = playerOf(id); if (p) p.frozen = on; },
});

// ── 比賽 ─────────────────────────────────────────────

const fx = new FX();
const quips = new Quips();     // 角色吐槽泡泡
let ambient = null;
let net = null;                 // 進球時被撐開的網子 { side, y, t }
const flashes = [];             // 觀眾席的相機閃光
let ftime = 0;
const DUST = { roof: '#d0e8bc', grass: '#d9e8b0', ice: '#f4fbff' };

function startMatch() {
  room.keepAwake();
  const entries = room.entries();
  if (entries.length < 2) return;
  S.match = new SoccerMatch(entries, G.minutes, { pitch: pitchById(G.pitch), teams: assignTeams(entries, PICKS) });
  if (G.pitch === 'roof') boss.start(S.match.players); else boss.stop();
  S.racers = entries.filter((e) => !e.bot).map((e) => e.id);
  S.results = null;
  S.phase = 'play';
  fx.clear();
  quips.clear();
  net = null;
  flashes.length = 0;
  ambient = S.match.pitch.theme === 'ice' ? new Ambient('snow', { alpha: 0.75, density: 0.8 }) : null;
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
        if (m.clock < 0.1) { bigText('開球！', 'go'); sfx.go(); quips.opening(m.players, 2); }
        room.broadcast({ t: 'fx', k: 'go' });
        break;
      case 'kick': {
        sfx.shot();
        const p = byId(e.id);
        if (p) p._kick = { t0: performance.now() / 1000, a: e.a, fire: e.fire };   // 踢球動作
        fx.dust(e.x, e.y + 8, { n: e.fire ? 6 : 3, color: DUST[m.pitch.theme], size: 7, speed: 60 });
        if (e.fire && p) {
          // 大腳射門＝出招
          const g = playerGrip(p, e.a);
          markAttack('soccer' + p.id);
          playMove(fx, p.chara, g.x, g.y, e.a, { scale: 1.1 });
        }
        if (e.fire) {
          fx.pop(e.x, e.y, 'FIRE!', { r: 34, fill: '#f5891f', color: '#ffcf33', dy: -40 });
          fx.sparks(e.x, e.y, { n: 10, color: '#ffcf33', dir: e.a + Math.PI, arc: 1.6, speed: 260 });
          fx.shake(5, 0.2);
        }
        if (p && !p.bot) room.sendTo(p.id, { t: 'fx', k: 'kick', fire: e.fire ? 1 : 0 });
        break;
      }
      case 'dash':
        fx.dust(e.x - Math.cos(e.a) * 18, e.y + 12, { n: 4, color: DUST[m.pitch.theme], vx: -Math.cos(e.a) * 80, vy: -Math.sin(e.a) * 50, size: 8 });
        break;
      case 'burn': {
        const v = byId(e.id), a = byId(e.by);
        sfx.bump();
        fx.pop(e.x, e.y, '燙！', { r: 32, fill: '#e23a2c', color: '#ffcf33', dy: -50 });
        fx.stars(e.x, e.y - 40, { n: 6 });
        fx.shake(6, 0.25);
        if (v && !v.bot) toast(`${v.name} 被火焰球打暈了！`, a ? a.color : v.color);
        room.sendTo(e.id, { t: 'fx', k: 'tackled', name: a ? a.name : '' });
        break;
      }
      case 'wall':
        if (e.p > 600) fx.dust(e.x, e.y, { n: 3, color: DUST[m.pitch.theme], size: 6, speed: 40 });
        break;
      case 'tackle': {
        const a = byId(e.by), v = byId(e.id);
        sfx.bump();
        if (a) {
          const ang = Math.atan2(e.y - a.y, e.x - a.x);
          const g = playerGrip(a, ang);
          markAttack('soccer' + a.id);
          playMove(fx, a.chara, g.x, g.y, ang, { scale: 1 });
        }
        fx.pop(e.x, e.y, ['TACKLE!', '鏟！', 'WHAM!'][Math.floor(Math.random() * 3)], { r: 30, dy: -50 });
        fx.stars(e.x, e.y - 40, { n: 5, speed: 100 });
        fx.dust(e.x, e.y + 10, { n: 4, color: DUST[m.pitch.theme], size: 9 });
        room.sendTo(e.id, { t: 'fx', k: 'tackled', name: a ? a.name : '' });
        room.sendTo(e.by, { t: 'fx', k: 'tackle', name: v ? v.name : '' });
        if (v) quips.say(v.id, v.chara, 'hit', { chance: 0.45 });
        else if (a) quips.say(a.id, a.chara, 'ko', { chance: 0.3 });
        break;
      }
      case 'post':
        fx.pop(e.x, e.y, '噹！', { r: 24, fill: '#fbf1d8', color: '#2a5db0', dy: -20 });
        fx.sparks(e.x, e.y, { n: 6, speed: 220 });
        sfx.bump();
        break;
      case 'goal': {
        const by = byId(e.by);
        const team = TEAMS[e.team];
        const gx = e.team === 'red' ? FIELD.r + GOAL.depth / 2 : FIELD.l - GOAL.depth / 2;
        net = { side: e.team, y: m.ball.y, t: ftime };
        fx.confetti(gx, (GOAL.t + GOAL.b) / 2, { n: 70, colors: [team.color, '#fbf1d8', '#ffcf33'], speed: 520, spread: 60, size: 1.4 });
        fx.ring(gx, m.ball.y, { r0: 20, r1: 160, life: 0.5, w: 6, color: team.color });
        fx.shake(12, 0.45);
        for (let i = 0; i < 40; i++) { const sp = crowdSpot(); flashes.push({ ...sp, t: ftime + Math.random() * 1.2, life: 0.25 + Math.random() * 0.2, r: 8 + Math.random() * 8 }); }
        bigText('GOAL!', 'go goal-' + e.team);
        sfx.finish();
        banner(e.own ? `烏龍球！${team.name}得分` : by ? `${by.name} 進球！` : `${team.name}得分！`, e.team === 'blue' ? 'finish' : '');
        // 對方射門擦到防守球員才進：算射門的人進球（不算烏龍），順便講一下擦到誰
        const via = e.via && byId(e.via);
        if (by) toast(e.own ? `${by.name} 踢進自家${TEAMS[by.team].name}球門…` : via ? `${by.name} 射門，擦到 ${via.name} 進球！` : `${by.name} 幫${team.name}進球！`, team.color);
        if (by) quips.say(by.id, by.chara, e.own ? 'out' : 'goal', { force: true });
        { // 被進球那隊的守門員（離球門最近的人）崩潰一下
          const sad = m.players.filter((p) => p.team !== e.team && p.id !== e.by).sort((a, b) => Math.abs(a.x - gx) - Math.abs(b.x - gx))[0];
          if (sad) quips.say(sad.id, sad.chara, 'hit', { chance: 0.6 });
        }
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
        { const win = m.score.red === m.score.blue ? null : m.score.red > m.score.blue ? 'red' : 'blue';
          const star = win && m.players.filter((p) => p.team === win).sort((a, b) => (b.goals || 0) - (a.goals || 0))[0];
          if (star) quips.say(star.id, star.chara, 'win', { force: true }); }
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
  boss.stop();
  const m = S.match;
  const list = giveAwards('soccer', m.results());
  S.results = list;
  room.broadcast({ t: 'res', list });
  room.refreshLobby();
  const w = m.winner();
  $('results-title').textContent = w ? `${TEAMS[w].name}獲勝！` : '平手！';
  const board = (t) => {
    const rows = list.filter((r) => r.team === t).sort((a, b) => b.goals - a.goals);
    return `<div class="team-board ${t}${w === t ? ' win' : ''}">
      <div class="tb-head"><b>${TEAMS[t].name}</b><span>${m.score[t]}</span>${w === t ? '<em>WIN!</em>' : ''}</div>
      <div class="tb-cards">${rows.slice(0, 4).map((r) => `<div class="tb-card">${charaCard(r.chara)}<div class="pod-name" style="--pc:${r.color}">${esc(r.name)}</div>${awardHTML(r.award)}<div class="pod-time">進球 ${r.goals}${r.own ? `・烏龍 ${r.own}` : ''}・鏟球 ${r.tackles}</div></div>`).join('')}</div>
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
  drawPitch(b, S.match.pitch);
}
window.addEventListener('resize', () => { if (S.match) resize(); });

function updateFx(dt) {
  const m = S.match;
  ftime += dt;
  fx.update(dt);
  quips.update(dt);
  if (ambient) ambient.update(dt);
  // 平常偶爾有一兩個閃光
  if (Math.random() < dt * 1.5) { const sp = crowdSpot(); flashes.push({ ...sp, t: ftime, life: 0.3, r: 7 + Math.random() * 5 }); }
  for (let i = flashes.length - 1; i >= 0; i--) if (ftime > flashes[i].t + flashes[i].life) flashes.splice(i, 1);
  // 火焰球的火星、跑步揚起的沙／冰屑
  const b = m.ball;
  if (b.fire > 0 && Math.random() < dt * 40) fx.sparks(b.x, b.y, { n: 1, color: Math.random() < 0.5 ? '#f5891f' : '#ffcf33', speed: 60, life: 0.3 });
  if (m.pitch.theme !== 'grass' && m.pitch.theme !== 'roof') {
    for (const p of m.players) {
      const sp = Math.hypot(p.vx, p.vy);
      if (sp > 200 && Math.random() < dt * 5) fx.dust(p.x - (p.vx / sp) * 14, p.y + 14, { n: 1, color: DUST[m.pitch.theme], size: 6, speed: 20, life: 0.45 });
    }
  }
}

function render(now, dt) {
  const m = S.match;
  updateFx(dt);
  const [sx, sy] = fx.shakeOffset();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (sx || sy) { ctx.fillStyle = '#1b1a1f'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.drawImage(bg, sx * view.dpr, sy * view.dpr);
  const mm = [...view.m];
  mm[4] += sx * view.dpr; mm[5] += sy * view.dpr;
  ctx.setTransform(...mm);
  const t = now / 1000;
  drawCrowdFlashes(ctx, flashes, ftime);
  if (net) drawNetBulge(ctx, net.side, net.y, (ftime - net.t) / 1.2);
  fx.drawGround(ctx);
  // 開球前提醒兩隊往哪邊踢
  if (m.state === 'countdown' || m.state === 'kickoff') drawAttackHint(ctx, t);
  const items = [...m.players.map((p) => ({ y: p.y, p })), { y: m.ball.y, ball: true }].sort((a, b) => a.y - b.y);
  for (const it of items) {
    if (it.ball) drawBall(ctx, m.ball);
    else drawPlayer(ctx, it.p, t);
  }
  for (const p of m.players) drawPlayerTag(ctx, p);
  fx.drawAir(ctx);
  quips.draw(ctx, (id) => { const p = m.players.find((q) => q.id === id); return p ? { x: p.x, y: p.y - 106 } : null; }, { size: 20, bounds: { w: WORLD_W, h: WORLD_H } });
  if (ambient) ambient.draw(ctx);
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
    if (S.phase === 'play') boss.tick(dt, { paused: S.match.state !== 'play', speedOf: (id) => { const p = playerOf(id); return p ? Math.hypot(p.vx, p.vy) : 0; } });
    if (S.phase === 'play') { handleEvents(); sendStatus(now); }
    render(now, dt);
    updateHud(now);
  },
});
