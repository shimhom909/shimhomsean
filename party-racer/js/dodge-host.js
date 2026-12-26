// 躲避球的主機畫面：等候室（分隊預覽、局數、球數）、比賽畫面（局數比分、時間、內場剩幾人）、結果。

import { WORLD_W, WORLD_H, DODGE, TEAMS, ROUND_OPTIONS, BALL_OPTIONS, COURT, DodgeMatch, assignTeams, maxBalls, SPECIALS } from './dodge.js';
import { VENUES, drawGymScene, drawHoop, HOOPS, drawDodgeball, drawDodger, drawDodgerTag, drawDodgeThumb, drawCutIn, dodgerGrip } from './dodge-render.js';
import { TILT, tiltY, groundMatrix, upright } from './oblique.js';
import { attachPost } from './post.js';
import { savedOk } from './office.js';
import { FX } from './fx.js';
import { Quips } from './quips.js';
import { drawLump, drawSoul } from './gags.js';
import { giveAwards, awardHTML } from './awards.js';
import { playMove, MOVE_WORDS } from './moves.js';
import { whenCharasLoaded, charaImg, charaCard } from './characters.js';
import { sfx, tone } from './audio.js';
import { createRoom, esc, show } from './room.js';
import { toast, bigText, banner, resetHud, startConfetti, fmtClock } from './hud.js';
import { chipRow, markChips, runLoop, fitWorld } from './host-kit.js';
import { bossHost } from './boss-view.js';
import { preloadAnims } from './sprites.js';

preloadAnims();   // 角色走路、被打的動畫圖先載好

const $ = (id) => document.getElementById(id);
const G = { rounds: 5, balls: 3, venue: 'rooftop' };
// 必殺技：切入畫面＋慢動作；必殺球打中人：一格衝擊畫面
const SLOW = { cut: null, cutT: 0, slowT: 0, impactT: 0, impact: null };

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
  game: 'dodge',
  storageKey: 'pr-dodge',
  defaultBots: 5,
  minPlayers: 2,
  loadSettings(saved) {
    if (ROUND_OPTIONS.includes(saved.rounds)) G.rounds = saved.rounds;
    if (BALL_OPTIONS.includes(saved.balls)) G.balls = saved.balls;
    if (savedOk(saved) && VENUES.some((v) => v.id === saved.venue)) G.venue = saved.venue;
  },
  saveSettings: () => ({ rounds: G.rounds, balls: G.balls, venue: G.venue }),
  venue: () => G.venue,
  lobbyInfo: () => ({ rounds: G.rounds, balls: Math.min(G.balls, maxBalls(room.entries().length)), teams: Object.fromEntries(lobbyTeams()) }),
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
    chipRow('round-chips', ROUND_OPTIONS, (v) => `搶 ${Math.floor(v / 2) + 1} 勝`, (v) => { G.rounds = v; room.saveSettings(); room.refreshLobby(); });
    chipRow('ball-chips', BALL_OPTIONS, (v) => (v === 1 ? '1 顆（經典）' : `${v} 顆`), (v) => { G.balls = v; room.saveSettings(); room.refreshLobby(); });
    const thumb = () => drawDodgeThumb($('dodge-thumb'), { chibis: ['cat', 'dog', 'rabbit', 'raccoon'], venue: G.venue });
    chipRow('venue-chips', VENUES.map((v) => v.id), (v) => VENUES.find((x) => x.id === v).name, (v) => { G.venue = v; room.saveSettings(); room.refreshLobby(); thumb(); });
    requestAnimationFrame(thumb);
    whenCharasLoaded(thumb);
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
    markChips('round-chips', G.rounds);
    markChips('venue-chips', G.venue);
    markChips('ball-chips', G.balls);
    $('track-info').innerHTML = '碰到地上的球就撿起來，<b>按住「丟球」蓄力、放開丟出去</b>；球飛過來時按<b>「接球」</b>擺架式接住。'
      + '<br>被丟中就到<b>外場</b>（對方場地外圍），外場的人丟中對手就能回內場；<b>接住球＝丟的人出局</b>，還能救一位隊友回來。把對方內場打光拿下一局。'
      + '<br><b>必殺球</b>：打中、接球、被打都會集必殺氣，滿了蓄滿力丟出去就是角色的必殺技——'
      + Object.values(SPECIALS).map((v) => `<span class="sp-chip" style="--sc:${v.color}">${v.name}</span>`).join('')
      + (maxBalls(room.entries().length) < G.balls ? `<br><small>人數少，這場會用 ${maxBalls(room.entries().length)} 顆球（大約兩人一顆）</small>` : '');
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
fx.upY = 1 / TILT;             // 地板往後倒：字、爆炸框拉回直立
const quips = new Quips();     // 角色吐槽泡泡
const bonks = new Map();       // 被球打中：頭上腫包、靈魂飄出來（id → 時間）
const WOOD = '#f1d6a6';

function startMatch() {
  room.keepAwake();
  const entries = room.entries();
  if (entries.length < 2) return;
  S.match = new DodgeMatch(entries, G.rounds, { balls: G.balls, teams: assignTeams(entries, PICKS) });
  if (G.venue === 'rooftop') boss.start(S.match.players); else boss.stop();
  S.racers = entries.filter((e) => !e.bot).map((e) => e.id);
  S.results = null;
  S.phase = 'play';
  fx.clear();
  quips.clear();
  bonks.clear();
  SLOW.cut = null; SLOW.slowT = 0; SLOW.impactT = 0;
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
        quips.opening(m.players.filter((p) => !p.out), 2);
        break;
      case 'pick': {
        tone(520, 0.05, { type: 'triangle', vol: 0.05 });
        fx.dust(e.x, e.y + 8, { n: 2, color: WOOD, size: 6, speed: 30 });
        const p = byId(e.id);
        if (p && !p.bot) room.sendTo(p.id, { t: 'fx', k: 'pick' });
        break;
      }
      case 'throw': {
        // 丟球＝出招：每個角色自己的出招特效（必殺球的話更大）
        const p = byId(e.id);
        if (p) {
          const g = dodgerGrip(p, Math.cos(e.a) < 0);
          playMove(fx, p.chara, g.x, g.y, e.a, { scale: 1.05, big: !!e.special });
        }
        if (e.special) break;            // 必殺球另外在 special 處理
        if (e.power) {
          sfx.whoosh();
          fx.pop(e.x, e.y, 'POWER!', { r: 32, fill: '#f5891f', color: '#ffcf33', dy: -46 });
          fx.shake(4, 0.15);
        } else sfx.shot();
        fx.dust(e.x - Math.cos(e.a) * 20, e.y + 12, { n: 3, color: WOOD, size: 7, speed: 50 });
        break;
      }
      case 'spReady': {
        const p = byId(e.id);
        if (!p) break;
        tone(880, 0.08, { type: 'triangle', vol: 0.05 });
        fx.float(p.x, p.y - 96, '必殺OK!', { color: '#ffcf33', size: 22 });
        fx.ring(p.x, p.y + 10, { r0: 12, r1: 60, life: 0.45, w: 4, color: '#ffcf33', flat: 0.4 });
        if (!p.bot) room.sendTo(p.id, { t: 'fx', k: 'spReady' });
        break;
      }
      case 'special': {
        const p = byId(e.id);
        SLOW.cut = { chara: e.chara, name: e.name, team: e.team }; SLOW.cutT = 0;
        if (p) quips.say(p.id, p.chara, 'special', { force: true });
        SLOW.slowT = 0.5;
        sfx.whoosh();
        tone(220, 0.3, { type: 'sawtooth', vol: 0.05, slide: 3 });
        fx.pop(e.x, e.y - 30, MOVE_WORDS[e.chara] || 'SPECIAL!', { r: 46, fill: '#e23a2c', color: '#ffcf33', dy: -60, life: 0.9 });
        fx.shake(8, 0.3);
        fx.ring(e.x, e.y + 10, { r0: 16, r1: 140, life: 0.5, w: 6, color: TEAMS[e.team].color, flat: 0.45 });
        if (p) toast(`${p.name}：必殺球「${e.name}」！`, p.color);
        for (const q of m.players) if (!q.bot) room.sendTo(q.id, { t: 'fx', k: 'special', me: q.id === e.id ? 1 : 0, name: e.name, who: p ? p.name : '' });
        break;
      }
      case 'zenGo':
        // 水豚的球停完了：蓮花一閃再衝出去
        playMove(fx, 'capybara', e.x - Math.cos(e.a) * 20, e.y - Math.sin(e.a) * 20, e.a, { scale: 1, big: true });
        fx.float(e.x, e.y - 40, '去吧～', { color: '#ffd86b', size: 22 });
        sfx.whoosh();
        break;
      case 'sleep': {
        fx.ring(e.x, e.y, { r0: 20, r1: DODGE.sleepR, life: 0.7, w: 5, color: '#9c63c9', flat: 0.5 });
        for (const id of e.ids) {
          const q = byId(id);
          if (!q) continue;
          fx.float(q.x, q.y - 80, 'Zzz…', { color: '#c9a6ff', size: 24 });
          for (let i = 0; i < 4; i++) fx.add({ kind: 'feather', x: q.x + (Math.random() - 0.5) * 40, y: q.y - 50, vx: (Math.random() - 0.5) * 120, vy: -60 - Math.random() * 60, drag: 2, size: 6, life: 1.1, rot: Math.random() * 6, spin: 4, color: '#ffffff' });
          if (!q.bot) room.sendTo(id, { t: 'fx', k: 'sleep' });
        }
        tone(330, 0.35, { type: 'sine', vol: 0.05, slide: 0.5 });
        break;
      }
      case 'stance':
        tone(300, 0.05, { type: 'square', vol: 0.03 });
        break;
      case 'hit': {
        const v = byId(e.id), a = byId(e.by);
        sfx.bump();
        if (e.special) {
          // 必殺球打中：一格黑白的衝擊畫面＋放射線
          SLOW.impactT = 0.16; SLOW.impact = { x: e.x, y: e.y - 30 };
          fx.sparks(e.x, e.y - 30, { n: 18, speed: 420, color: '#ffcf33' });
          fx.ring(e.x, e.y, { r0: 20, r1: 150, life: 0.5, w: 7, color: '#ffcf33' });
        }
        fx.pop(e.x, e.y - 20, ['BONK!', '啪！', 'OUCH!', 'POW!'][Math.floor(Math.random() * 4)], { r: e.power ? 38 : 32, dy: -50 });
        fx.stars(e.x, e.y - 40, { n: 6, speed: 120 });
        fx.ring(e.x, e.y, { r0: 10, r1: 70, life: 0.35, w: 4, color: TEAMS[v.team].color });
        fx.shake(e.power ? 9 : 5, 0.25);
        if (v && !v.bot) toast(`${v.name} 被${a ? ` ${a.name} ` : ''}打中，到外場！`, v.color);
        else if (a && !a.bot) toast(`${a.name} 打中 ${v.name}！`, a.color);
        room.sendTo(e.id, { t: 'fx', k: 'hitOut', name: a ? a.name : '' });
        if (a) room.sendTo(a.id, { t: 'fx', k: 'dhit', name: v ? v.name : '' });
        if (v) { quips.say(v.id, v.chara, 'out'); bonks.set(v.id, performance.now() / 1000); }
        if (a) quips.say(a.id, a.chara, 'ko', { chance: e.special ? 1 : 0.45 });
        break;
      }
      case 'catch': {
        const c = byId(e.id);
        sfx.pickup();
        if (e.special) {
          fx.pop(e.x, e.y - 30, '接住必殺球！', { r: 44, fill: '#2a5db0', color: '#ffcf33', dy: -60, life: 0.9 });
          fx.shake(7, 0.25);
          if (c) toast(`${c.name} 接住了必殺球！必殺氣直接集滿`, c.color);
        } else fx.pop(e.x, e.y - 30, '接住！', { r: 34, fill: '#3fa34d', color: '#fbf1d8', dy: -50 });
        fx.ring(e.x, e.y, { r0: 14, r1: 90, life: 0.45, w: 5, color: '#ffcf33' });
        fx.sparks(e.x, e.y - 20, { n: 10, speed: 220, color: '#ffcf33' });
        if (c && !c.bot && !e.special) toast(`${c.name} 接住了！`, c.color);
        room.sendTo(e.id, { t: 'fx', k: 'caught', special: e.special ? 1 : 0 });
        if (c) quips.say(c.id, c.chara, 'phew', { chance: e.special ? 1 : 0.6 });
        break;
      }
      case 'caughtOut': {
        const t = byId(e.id), c = byId(e.by);
        fx.float(e.x, e.y - 60, '被接殺！', { color: '#ff70a6', size: 24 });
        if (t && !t.bot) toast(`${t.name} 的球被 ${c ? c.name : ''} 接住，出局！`, t.color);
        room.sendTo(e.id, { t: 'fx', k: 'caughtOut', name: c ? c.name : '' });
        if (t) quips.say(t.id, t.chara, 'out', { force: true });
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
        if (p) quips.say(p.id, p.chara, 'item', { chance: 0.5 });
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
          const ws = m.players.filter((p) => p.team === e.team && !p.out);
          const w = ws[Math.floor(Math.random() * ws.length)];
          if (w) quips.say(w.id, w.chara, 'win', { force: true });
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
  boss.stop();
  const m = S.match;
  const list = giveAwards('dodge', m.results());
  S.results = list;
  room.broadcast({ t: 'res', list });
  room.refreshLobby();
  const w = m.winner();
  $('results-title').textContent = w ? `${TEAMS[w].name}獲勝！` : '平手！';
  const board = (t) => {
    const rows = list.filter((r) => r.team === t).sort((a, b) => (b.hits + b.catches * 2) - (a.hits + a.catches * 2));
    return `<div class="team-board ${t}${w === t ? ' win' : ''}">
      <div class="tb-head"><b>${TEAMS[t].name}</b><span>${m.wins[t]}</span>${w === t ? '<em>WIN!</em>' : ''}</div>
      <div class="tb-cards">${rows.slice(0, 4).map((r) => `<div class="tb-card">${charaCard(r.chara)}<div class="pod-name" style="--pc:${r.color}">${esc(r.name)}</div>${awardHTML(r.award)}<div class="pod-time">打中 ${r.hits}・接住 ${r.catches}・出局 ${r.outs}</div></div>`).join('')}</div>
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
const post = attachPost(canvas, { look: 'gym' });     // 後製光影（WebGL；不支援或太慢會自己關）

function resize() {
  if (!S.match) return;
  view = fitWorld(canvas, WORLD_W, WORLD_H);
  bg.width = canvas.width; bg.height = canvas.height;
  const b = bg.getContext('2d');
  b.setTransform(...view.m);
  drawGymScene(b, G.venue);
  post?.setLook((VENUES.find((v) => v.id === G.venue) || VENUES[0]).look);
}
window.addEventListener('resize', () => { if (S.match) resize(); });

// 必殺球飛行時一路掉的東西（跟出招特效同一套：咖啡、彈殼火花、星星、金光、羽毛、泡沫）
function specialTrail(b, dt) {
  b.trailAcc = (b.trailAcc || 0) + dt;
  if (b.trailAcc < 0.035) return;
  b.trailAcc = 0;
  const r = () => (Math.random() - 0.5) * 14;
  const x = b.x + r(), y = b.y - (b.z || 0) * 26 + r();
  switch (b.special) {
    case 'homing':
      if (Math.random() < 0.35) fx.add({ kind: 'paper', x, y, vx: r() * 6, vy: r() * 6, z: 10, vz: 80, g: 300, drag: 2, size: 8, life: 0.9, rot: Math.random() * 6, spin: 8 });
      else fx.add({ kind: 'drop', x, y, vx: r() * 4, vy: r() * 4, z: 8, vz: 60, g: 600, drag: 2, size: 3, life: 0.5, color: '#7a4320' });
      break;
    case 'bullet':
      fx.sparks(x, y, { n: 2, speed: 160, color: '#ffe27a', life: 0.2 });
      break;
    case 'pierce':
      fx.add({ kind: 'star', x, y, vx: r() * 3, vy: r() * 3, drag: 2, size: 6, life: 0.5, rot: Math.random() * 6, spin: 6, color: '#ffcf33' });
      break;
    case 'zen':
      fx.add({ kind: 'puff', x, y, vx: 0, vy: -20, drag: 2, size: 7, grow: 1.6, life: 0.5, color: '#ffe9a6' });
      break;
    case 'sleep':
      if (Math.random() < 0.5) fx.add({ kind: 'feather', x, y, vx: r() * 4, vy: -30, drag: 2, size: 5, life: 0.9, rot: Math.random() * 6, spin: 5, color: '#ffffff' });
      else fx.add({ kind: 'puff', x, y, vx: 0, vy: 0, drag: 2, size: 6, grow: 1.4, life: 0.45, color: '#c9a6ff' });
      break;
    case 'zigzag':
      fx.add({ kind: 'puff', x, y, vx: r() * 3, vy: r() * 3, drag: 3, size: 8, grow: 1.8, life: 0.55, color: '#ffffff' });
      break;
    default:
      break;
  }
}

function render(now, dt) {
  const m = S.match;
  if (S.phase === 'play') for (const b of m.balls) if (b.live && b.special) specialTrail(b, dt);
  fx.update(dt);
  quips.update(dt);
  const [sx, sy] = fx.shakeOffset();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (sx || sy) { ctx.fillStyle = '#1b1a1f'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.drawImage(bg, sx * view.dpr, sy * view.dpr);
  const mm = [...view.m];
  mm[4] += sx * view.dpr; mm[5] += sy * view.dpr;
  // 2.5D：地板往後倒，人、球、籃球架在自己腳下拉回直立（oblique.js）
  ctx.setTransform(...groundMatrix(mm, WORLD_H));
  const up = (x, y, fn) => upright(ctx, x, y, TILT, fn);
  const t = now / 1000;
  fx.drawGround(ctx);
  // 地上的球、人、籃球架（依 y 排序），飛行中的球最後畫
  const items = [
    ...m.players.map((p) => ({ y: p.y, p })),
    ...m.balls.filter((b) => b.holder === null && !b.live).map((b) => ({ y: b.y, b })),
    ...HOOPS.map((h) => ({ y: h.y, h })),
  ].sort((a, c) => a.y - c.y);
  for (const it of items) {
    if (it.h) up(it.h.x, it.h.y, () => drawHoop(ctx, it.h));
    else if (it.b) up(it.b.x, it.b.y, () => drawDodgeball(ctx, it.b, t));
    else {
      const p = it.p;
      up(p.x, p.y, () => {
        const grip = drawDodger(ctx, p, m, t);
        if (p.ball !== null) drawDodgeball(ctx, m.balls[p.ball], t, grip);
      });
    }
  }
  for (const b of m.balls) if (b.live) up(b.x, b.y, () => drawDodgeball(ctx, b, t));
  // 被打中的人：頭上鼓一個包、靈魂從頭頂飄出來又被吸回去
  const nowS = performance.now() / 1000;
  for (const p of m.players) {
    const b0 = bonks.get(p.id);
    if (b0 == null) continue;
    const u = nowS - b0;
    if (u > 2.4) { bonks.delete(p.id); continue; }
    up(p.x, p.y, () => {
      ctx.save();
      ctx.globalAlpha = u > 2.1 ? (2.4 - u) / 0.3 : 1;
      drawLump(ctx, p.x + 8, p.y - 82, u / 2.4, { scale: 1.1 });
      if (u < 1.6) {
        const k = u / 1.6, rise = k < 0.6 ? k / 0.6 : 1 - (k - 0.6) / 0.4;
        drawSoul(ctx, p.x - 4, p.y - 86 - rise * 50, { alpha: 0.85 * Math.min(1, u * 5), scale: 1.05, t: u });
      }
      ctx.restore();
    });
  }
  for (const p of m.players) up(p.x, p.y, () => drawDodgerTag(ctx, p, t));
  fx.drawAir(ctx);
  if (SLOW.impactT > 0) { drawImpact(ctx, SLOW.impact, SLOW.impactT / 0.16, t); SLOW.impactT -= dt; }
  // 吐槽泡泡、必殺技切入畫面：畫面座標（不跟著地板倒）
  ctx.setTransform(...mm);
  quips.draw(ctx, (id) => { const p = m.players.find((q) => q.id === id); return p ? { x: p.x, y: tiltY(p.y, WORLD_H) - 112 } : null; }, { size: 20, bounds: { w: WORLD_W, h: WORLD_H } });
  if (SLOW.cut) { if (!drawCutIn(ctx, SLOW.cut, SLOW.cutT)) SLOW.cut = null; SLOW.cutT += dt; }
  post?.render(now);
}

// 衝擊畫面：整個畫面一下子變成黑底白線的放射線，中間一顆白光
function drawImpact(ctx, at, k, t) {
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.6) * 0.85;
  ctx.fillStyle = '#1b1a1f';
  ctx.fillRect(-200, -200, WORLD_W + 400, WORLD_H + 400);
  ctx.globalAlpha = Math.min(1, k * 1.6);
  ctx.fillStyle = '#fbf1d8';
  const n = 46, seed = Math.floor(t * 20);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + ((i * 7919 + seed) % 13) * 0.01;
    const r0 = 60 + ((i * 31 + seed) % 7) * 20, w = 0.012 + ((i * 17) % 5) * 0.006;
    ctx.beginPath();
    ctx.moveTo(at.x + Math.cos(a - w) * r0, at.y + Math.sin(a - w) * r0);
    ctx.lineTo(at.x + Math.cos(a) * 2000, at.y + Math.sin(a) * 2000);
    ctx.lineTo(at.x + Math.cos(a + w) * r0, at.y + Math.sin(a + w) * r0);
    ctx.closePath(); ctx.fill();
  }
  const g = ctx.createRadialGradient(at.x, at.y, 4, at.x, at.y, 70);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.6, 'rgba(255,207,51,0.9)'); g.addColorStop(1, 'rgba(255,207,51,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(at.x, at.y, 70, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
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
      sp: Math.round(Math.min(1, p.sp) * 100) / 100, zz: p.sleepT > 0 ? 1 : 0,
    });
  }
}

runLoop({
  active: () => (S.phase === 'play' || S.phase === 'results') && S.match && view,
  step: (dt) => {
    if (S.phase !== 'play') return;
    // 必殺技出手的那一下：慢動作
    if (SLOW.slowT > 0) { SLOW.slowT -= dt; S.match.step(dt * 0.3); } else S.match.step(dt);
  },
  frame: (dt, now) => {
    if (S.phase === 'play') boss.tick(dt, { paused: S.match.state !== 'play', speedOf: (id) => { const p = playerOf(id); return p ? Math.hypot(p.vx, p.vy) : 0; } });
    if (S.phase === 'play') { handleEvents(); sendStatus(now); }
    render(now, dt);
    updateHud(now);
  },
});
