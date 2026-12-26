// 快槍手對決的主機畫面：1F 大廳打卡機前（預設，「下班！」）或西部小鎮的街道、槍手們、口令看板（預備… → 開槍！／假口令）、
// 每回合的反應時間與名次；淘汰賽時顯示籤表。手機延遲用來回 ping 估算後補償，不同網路的人比較公平。

import { DrawGame, DRAW, ROUND_OPTIONS, SCENES, SCENE_IDS } from './draw.js';
import { savedOk } from './office.js';
import { SCENE_W, SCENE_H, GROUND_Y, drawTown, drawOfficeLobby, drawPaperBall, drawGunslinger, drawTumbleweed, drawShotLabel, drawDrawThumb } from './draw-render.js';
import { drawChibi, drawNameTag, preloadAnims } from './sprites.js';
import { FX } from './fx.js';
import { charaImg, whenCharasLoaded } from './characters.js';
import { sfx, tone } from './audio.js';
import { createRoom, esc, show } from './room.js';
import { toast, bigText, banner, resetHud, startConfetti } from './hud.js';
import { chipRow, markChips, showPodium, runLoop, fitWorld, renderRank, resetRank } from './host-kit.js';

preloadAnims();   // 角色走路、被打的動畫圖先載好

const $ = (id) => document.getElementById(id);
const G = { mode: 'all', rounds: 8, fakes: 1, scene: 'office' };
const SC = () => SCENES[S.game ? S.game.scene : G.scene];
const isOffice = () => (S.game ? S.game.scene : G.scene) === 'office';

const room = createRoom({
  game: 'draw',
  storageKey: 'pr-draw',
  minPlayers: 2,
  defaultBots: 3,
  loadSettings(saved) {
    if (saved.mode === 'all' || saved.mode === 'duel') G.mode = saved.mode;
    if (ROUND_OPTIONS.includes(saved.rounds)) G.rounds = saved.rounds;
    if (saved.fakes === 0 || saved.fakes === 1) G.fakes = saved.fakes;
    if (savedOk(saved) && SCENES[saved.scene]) G.scene = saved.scene;
  },
  saveSettings: () => ({ mode: G.mode, rounds: G.rounds, fakes: G.fakes, scene: G.scene }),
  lobbyInfo: () => ({ mode: G.mode, rounds: G.rounds, fakes: G.fakes, scene: G.scene }),
  venue: () => (G.scene === 'office' ? 'office' : G.scene),
  slotSub: () => '',
  slotArt(el, p) {
    if (el.dataset.key !== p.chara) { el.dataset.key = p.chara; el.innerHTML = charaImg(p.chara, 'sprite'); }
  },
  onInput(p, m) {
    if (m.a === 'pong') { gotPong(p, m.i); return; }
    if (m.a !== 'shoot' || !S.game || S.phase !== 'play') return;
    S.game.shoot(p.id, lagOf(p));
  },
  onReady() {
    const thumb = () => drawDrawThumb($('draw-thumb'), { chibis: ['dog', 'raccoon'], scene: G.scene });
    chipRow('scene-chips', SCENE_IDS, (v) => SCENES[v].name, (v) => { G.scene = v; room.saveSettings(); room.refreshLobby(); thumb(); });
    chipRow('mode-chips', ['all', 'duel'], (v) => (v === 'all' ? '大亂鬥（大家一起比）' : '淘汰賽（一對一）'), (v) => { G.mode = v; room.saveSettings(); room.refreshLobby(); });
    chipRow('round-chips', ROUND_OPTIONS, (v) => `${v} 回合`, (v) => { G.rounds = v; room.saveSettings(); room.refreshLobby(); });
    chipRow('fake-chips', [1, 0], (v) => (v ? '有假口令' : '沒有'), (v) => { G.fakes = v; room.saveSettings(); room.refreshLobby(); });
    requestAnimationFrame(thumb);
    whenCharasLoaded(thumb);
    $('again-btn').onclick = startGame;
    $('lobby-btn').onclick = () => { S.game = null; resetHud(); resetRank(); room.backToLobby(); };
    $('end-btn').onclick = () => { if (S.game) S.game.finish(); };
  },
  afterRefresh() {
    markChips('mode-chips', G.mode);
    markChips('round-chips', G.rounds);
    markChips('fake-chips', G.fakes);
    markChips('scene-chips', G.scene);
    $('round-row').classList.toggle('hidden', G.mode === 'duel');
    const sc = SCENES[G.scene];
    $('track-info').innerHTML = (G.scene === 'office'
      ? '17:59:50，大家站在打卡機前。主畫面喊「預備…」，看到<b>「下班！」</b>才能按手機上的大按鈕，最快打卡的人贏！太早按算<b>早退</b>（犯規）。'
      : '主畫面喊「預備…」，看到<b>「開槍！」</b>才能按手機上的大按鈕，最快的人贏！太早按就是<b>犯規</b>。')
      + (G.fakes ? `<br>小心假口令：「${sc.fakes[0]}」「${sc.fakes[2]}」也長得很像，按下去一樣算犯規。` : '')
      + (G.mode === 'all' ? `<br>每回合最快的三人拿 3、2、1 分，犯規扣 1 分，${G.rounds} 回合後比總分。` : '<br>抽籤一對一，先拿 2 分的晉級（對手犯規你得分），一路打到冠軍。');
  },
  start: startGame,
});
const S = room.S;
S.game = null;

// ── 網路延遲 ─────────────────────────────────────────
const pings = new Map();      // id → { seq, sent: Map(i → t), rtts: [] }
function pingAll() {
  if (!S.game || S.phase !== 'play') return;
  for (const p of S.game.players) {
    if (p.bot) continue;
    let pg = pings.get(p.id);
    if (!pg) { pg = { seq: 0, sent: new Map(), rtts: [] }; pings.set(p.id, pg); }
    const i = ++pg.seq;
    pg.sent.set(i, performance.now());
    if (pg.sent.size > 10) pg.sent.delete(pg.sent.keys().next().value);
    room.sendTo(p.id, { t: 'png', i });
  }
}
setInterval(pingAll, 700);
function gotPong(p, i) {
  const pg = pings.get(p.id);
  const t0 = pg && pg.sent.get(i);
  if (!t0) return;
  pg.sent.delete(i);
  pg.rtts.push(performance.now() - t0);
  if (pg.rtts.length > 7) pg.rtts.shift();
}
function lagOf(p) {
  const pg = pings.get(p.id);
  if (!pg || !pg.rtts.length) return 0;
  const r = [...pg.rtts].sort((a, b) => a - b);
  return r[Math.floor(r.length / 2)] / 2000;     // 單程（秒）
}

// ── 遊戲 ─────────────────────────────────────────────

const fx = new FX();
const look = new Map();         // id → { state, at }
let flash = 0;
let weed = null;

function startGame() {
  room.keepAwake();
  const entries = room.entries();
  if (entries.length < 2) return;
  S.game = new DrawGame(entries, { mode: G.mode, rounds: G.rounds, fakes: !!G.fakes, scene: G.scene });
  S.racers = entries.filter((e) => !e.bot).map((e) => e.id);
  S.results = null;
  S.phase = 'play';
  fx.clear();
  look.clear();
  resetHud();
  resetRank();
  $('end-btn').classList.remove('hidden');
  setCue('', '');
  show('h-race');
  resize();
  room.refreshLobby();
}

const byId = (id) => S.game.players.find((p) => p.id === id);
const setLook = (id, state) => look.set(id, { state, at: performance.now() / 1000 });

function setCue(text, cls) {
  const el = $('draw-cue');
  el.textContent = text;
  el.className = 'draw-cue' + (cls ? ' ' + cls : '');
}

function handleEvents() {
  const g = S.game;
  for (const e of g.drainEvents()) {
    switch (e.type) {
      case 'round': {
        look.clear();
        if (e.duel) {
          const a = byId(e.duel.a), b = byId(e.duel.b);
          bigText(`${a.name} VS ${b.name}`, 'go small duel');
          room.broadcast({ t: 'fx', k: 'duel', a: a.name, b: b.name, ia: a.id, ib: b.id });
        } else {
          bigText(`第 ${e.n} 回合`, 'go small');
        }
        setCue('', '');
        break;
      }
      case 'bracket':
        banner(e.size === 2 ? '決賽！' : e.size <= 4 ? '準決賽！' : `第 ${e.level} 輪`);
        break;
      case 'ready':
        setCue('預備…', 'ready');
        tone(220, 0.25, { type: 'triangle', vol: 0.06 });
        room.broadcast({ t: 'fx', k: 'ready' });
        break;
      case 'fake':
        setCue(e.text, 'fire fake');
        tone(700, 0.12, { type: 'square', vol: 0.08 });
        break;
      case 'fakeEnd':
        setCue('預備…', 'ready');
        break;
      case 'fire':
        setCue(g.cueText, 'fire');
        flash = 1;
        fx.shake(6, 0.2);
        tone(1000, 0.08, { type: 'square', vol: 0.12 });
        room.broadcast({ t: 'fx', k: 'fire' });
        break;
      case 'foul': {
        const p = byId(e.id);
        setLook(e.id, 'foul');
        sfx.bump();
        toast(`${p.name} ${isOffice() ? '早退！' : '犯規！'}${e.fake ? '被假口令騙了' : isOffice() ? '太早打卡' : '太早開槍'}`, p.color);
        if (!p.bot) room.sendTo(p.id, { t: 'fx', k: 'foul', fake: e.fake ? 1 : 0, office: isOffice() ? 1 : 0 });
        break;
      }
      case 'shot': {
        const p = byId(e.id);
        setLook(e.id, 'shot');
        tone(150 + Math.random() * 40, 0.15, { type: 'sawtooth', vol: 0.12, slide: 0.3 });
        fx.shake(e.n === 1 ? 7 : 3, 0.15);
        if (!p.bot) room.sendTo(p.id, { t: 'fx', k: 'shot', ms: Math.round(e.t * 1000), n: e.n });
        break;
      }
      case 'result':
        showRound(e);
        break;
      case 'duelEnd': {
        const w = byId(e.winner), l = byId(e.loser);
        toast(`${w.name} 晉級！${l.name} 淘汰`, w.color);
        break;
      }
      case 'done':
        $('end-btn').classList.add('hidden');
        setCue('', '');
        banner('決鬥結束！', 'finish');
        sfx.finish();
        setTimeout(showResults, 1800);
        break;
      default:
        break;
    }
  }
}

function showRound(r) {
  const g = S.game;
  setCue('', '');
  const valid = r.rows.filter((x) => x.t != null).sort((a, b) => a.t - b.t);
  if (g.mode === 'all') {
    const slowest = valid.length >= 3 ? valid[valid.length - 1].id : null;
    for (const row of r.rows) {
      if (row.miss || row.id === slowest) setLook(row.id, 'hit');
      else if (row.id === r.winner) setLook(row.id, 'win');
    }
  } else if (r.duel) {
    const loser = r.winner ? (r.winner === r.duel.a ? r.duel.b : r.duel.a) : null;
    if (loser && !(r.rows.find((x) => x.id === loser) || {}).foul) setLook(loser, 'hit');
    if (r.winner) setLook(r.winner, 'win');
  }
  if (r.winner) {
    const w = byId(r.winner);
    const row = r.rows.find((x) => x.id === r.winner);
    banner(row && row.t != null ? `${w.name} 最快！${(row.t).toFixed(3)} 秒` : `${w.name} 得分（對手犯規）`);
    sfx.lap();
  } else banner(r.rows.every((x) => x.foul) ? (isOffice() ? '全部早退！這回合不算' : '全部犯規！這回合不算') : (isOffice() ? '沒人打卡…這回合不算' : '沒人開槍…這回合不算'));
  for (const p of g.players) {
    if (p.bot) continue;
    const row = r.rows.find((x) => x.id === p.id);
    room.sendTo(p.id, { t: 'fx', k: 'dres', me: r.winner === p.id ? 1 : 0, rank: row && row.rank ? row.rank : 0, pts: row && row.pts != null ? row.pts : null, foul: row && row.foul ? 1 : 0 });
  }
}

function showResults() {
  if (!S.game || S.phase !== 'play') return;
  S.phase = 'results';
  const list = S.game.results();
  S.results = list;
  room.broadcast({ t: 'res', list });
  room.refreshLobby();
  $('results-title').textContent = '最快的槍手';
  const fmtT = (t) => (t == null ? '—' : `${t.toFixed(3)} 秒`);
  showPodium(list, {
    sub: (r) => (r.mode === 'all' ? `${r.pts} 分・最快 ${fmtT(r.best)}` : `贏 ${r.wins} 槍・最快 ${fmtT(r.best)}`),
    tail: (r) => (r.mode === 'all' ? `${r.pts} 分` : fmtT(r.best)),
    note: (r) => `最快 ${fmtT(r.best)}・平均 ${fmtT(r.avg)}・犯規 ${r.fouls} 次`,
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
  if (!S.game) return;
  view = fitWorld(canvas, SCENE_W, SCENE_H);
  bg.width = canvas.width; bg.height = canvas.height;
  const b = bg.getContext('2d');
  b.setTransform(...view.m);
  if (isOffice()) drawOfficeLobby(b); else drawTown(b);
}
window.addEventListener('resize', () => { if (S.game) resize(); });

// 每個槍手站哪裡、面向哪邊
function layout(g) {
  const out = [];
  if (g.mode === 'duel' && g.duel) {
    const d = g.duel;
    out.push({ p: byId(d.a), x: 470, dir: 1, scale: 1.45 });
    out.push({ p: byId(d.b), x: 1130, dir: -1, scale: 1.45 });
    return out;
  }
  const ps = g.mode === 'duel' ? [] : g.players;
  const n = ps.length;
  const left = Math.ceil(n / 2);
  const scale = n <= 4 ? 1.15 : n <= 6 ? 0.95 : 0.82;
  ps.forEach((p, i) => {
    const onLeft = i < left;
    const k = onLeft ? i : i - left;
    const cnt = onLeft ? left : n - left;
    const span = 560;
    const x = onLeft ? 130 + (cnt > 1 ? (k / (cnt - 1)) * span : span / 2) : SCENE_W - 130 - (cnt > 1 ? (k / (cnt - 1)) * span : span / 2);
    out.push({ p, x, dir: onLeft ? 1 : -1, scale });
  });
  return out;
}

function render(now, dt) {
  const g = S.game;
  const t = now / 1000;
  fx.update(dt);
  const [sx, sy] = fx.shakeOffset();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (sx || sy) { ctx.fillStyle = '#1b1a1f'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.drawImage(bg, sx * view.dpr, sy * view.dpr);
  const mm = [...view.m];
  mm[4] += sx * view.dpr; mm[5] += sy * view.dpr;
  ctx.setTransform(...mm);
  // 預備時偶爾滾過一顆滾草
  if (!weed && g.state === 'ready' && Math.random() < dt * 0.4) weed = { x: -60, v: 260 + Math.random() * 160, r: 30 + Math.random() * 16 };
  if (weed) {
    weed.x += weed.v * dt;
    if (isOffice()) drawPaperBall(ctx, weed.x, GROUND_Y - weed.r * 0.6 + Math.abs(Math.sin(weed.x / 60)) * -14, weed.r * 0.6, weed.x / weed.r);
    else drawTumbleweed(ctx, weed.x, GROUND_Y - weed.r + Math.abs(Math.sin(weed.x / 70)) * -18, weed.r, weed.x / weed.r);
    if (weed.x > SCENE_W + 80) weed = null;
  }
  // 淘汰賽：沒在比的人在下面當觀眾
  if (g.mode === 'duel') {
    const d = g.duel;
    const crowd = g.players.filter((p) => !d || (p.id !== d.a && p.id !== d.b));
    crowd.forEach((p, i) => {
      const x = 180 + (crowd.length > 1 ? (i / (crowd.length - 1)) * (SCENE_W - 360) : (SCENE_W - 360) / 2);
      drawChibi(ctx, { x, y: SCENE_H - 18, chara: p.chara, color: p.color, scale: 0.2, ring: p.color, ringW: 22, alpha: p.alive ? 1 : 0.45, bob: Math.abs(Math.sin(t * 4 + i)) * (p.alive ? 3 : 0) });
      drawNameTag(ctx, x, SCENE_H - 112, p.name, p.color, p.alive ? '' : '✕');
    });
  }
  const res = g.state === 'result' ? g.lastResult : null;
  for (const L of layout(g)) {
    const lk = look.get(L.p.id);
    const state = lk ? lk.state : 'idle';
    const H = drawGunslinger(ctx, { x: L.x, chara: L.p.chara, color: L.p.color, dir: L.dir, scale: L.scale, state, t: lk ? t - lk.at : 0, office: isOffice() }, t);
    const top = GROUND_Y - H - 40 * L.scale;
    drawNameTag(ctx, L.x, GROUND_Y + 34, L.p.name, L.p.color, g.mode === 'all' ? String(L.p.pts) : '');
    const shot = g.shots.get(L.p.id);
    if (shot && shot.foul) drawShotLabel(ctx, L.x, top, SC().foul, { fill: '#e23a2c', color: '#fff', size: 28 * L.scale });
    else if (shot && res) {
      const row = res.rows.find((x) => x.id === L.p.id);
      const medal = row && row.rank ? ['1st', '2nd', '3rd'][row.rank - 1] || `${row.rank}th` : '';
      drawShotLabel(ctx, L.x, top, `${medal ? medal + '  ' : ''}${shot.t.toFixed(3)}s${row && row.pts ? `  +${row.pts}` : ''}`, { fill: row && row.rank === 1 ? '#ffcf33' : '#fbf1d8', size: 26 * L.scale });
    } else if (shot) drawShotLabel(ctx, L.x, top, `${shot.t.toFixed(3)}s`, { size: 24 * L.scale });
    else if (res) drawShotLabel(ctx, L.x, top, isOffice() ? '沒打卡' : '沒開槍', { fill: '#cfc6b0', size: 24 * L.scale });
  }
  // 淘汰賽比分
  if (g.mode === 'duel' && g.duel) {
    const d = g.duel;
    for (const [x, sc] of [[470, d.sa], [1130, d.sb]]) {
      for (let k = 0; k < DRAW.duelTo; k++) {
        ctx.fillStyle = k < sc ? '#ffcf33' : 'rgba(27,26,31,0.35)'; ctx.strokeStyle = '#1b1a1f'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(x - 18 + k * 36, GROUND_Y + 80, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
  }
  fx.drawAir(ctx);
  if (flash > 0) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = `rgba(255,251,230,${flash * 0.55})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    flash = Math.max(0, flash - dt * 5);
  }
}

let hudAt = 0;
function updateHud(now) {
  if (now - hudAt < 200) return;
  hudAt = now;
  const g = S.game;
  $('hud-timer').textContent = g.mode === 'all' ? `第 ${Math.min(g.round, g.rounds)} / ${g.rounds} 回合` : g.bracket ? (g.bracket.size === 2 ? '決賽' : g.bracket.size <= 4 ? '準決賽' : `第 ${g.bracket.level} 輪`) : '';
  if (g.mode === 'all') {
    const st = g.standings();
    $('hud-standings').classList.remove('hidden');
    renderRank(st.map((p) => ({ id: p.id, name: p.name, color: p.color, chara: p.chara, text: `${p.pts} 分` })));
    $('draw-bracket').classList.add('hidden');
  } else {
    $('hud-standings').classList.add('hidden');
    renderBracket(g);
  }
}

function renderBracket(g) {
  const el = $('draw-bracket');
  const br = g.bracket;
  if (!br) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  const face = (id) => { const p = byId(id); return `<span class="bk-p${p.alive ? '' : ' out'}" style="--pc:${p.color}">${charaImg(p.chara, 'face')}<b>${esc(p.name)}</b></span>`; };
  el.innerHTML = `<div class="bk-title">${br.size === 2 ? '決賽' : br.size <= 4 ? '準決賽' : `第 ${br.level} 輪`}</div>` + br.pairs.map((d, i) => `
    <div class="bk-pair${i === br.idx ? ' now' : ''}${d.winner ? ' done' : ''}">${face(d.a)}<i>${d.sa}:${d.sb}</i>${face(d.b)}</div>`).join('')
    + (br.bye ? `<div class="bk-pair bye">${face(br.bye)}<i>輪空</i></div>` : '');
}

let statusAt = 0;
let lastPh = '';
function sendStatus(now) {
  const g = S.game;
  const force = g.state !== lastPh;
  lastPh = g.state;
  if (!force && now - statusAt < 300) return;
  statusAt = now;
  const st = g.standings();
  const shooters = g.shooters();
  const d = g.duel;
  for (const p of g.players) {
    if (p.bot) continue;
    const s = g.shots.get(p.id);
    const opp = d ? byId(d.a === p.id ? d.b : d.b === p.id ? d.a : '') : null;
    room.sendTo(p.id, {
      t: 'st', g: 'draw', ph: g.state, md: g.mode, rd: g.round, R: g.rounds, cue: g.cueText,
      in: shooters.includes(p) ? 1 : 0, sh: s ? (s.foul ? -1 : Math.round(s.t * 1000)) : 0,
      pts: p.pts, rk: st.indexOf(p) + 1, n: g.players.length, al: p.alive ? 1 : 0,
      op: opp ? opp.name : '', sc: d && (d.a === p.id || d.b === p.id) ? (d.a === p.id ? [d.sa, d.sb] : [d.sb, d.sa]) : null,
      best: p.best != null ? Math.round(p.best * 1000) : 0,
    });
  }
}

runLoop({
  active: () => (S.phase === 'play' || S.phase === 'results') && S.game && view,
  step: (dt) => { if (S.phase === 'play') S.game.step(dt); },
  frame: (dt, now) => {
    if (S.phase === 'play') { handleEvents(); sendStatus(now); }
    render(now, dt);
    updateHud(now);
  },
});

// 測試用
window.__draw = { get game() { return S.game; }, lagOf: (id) => lagOf({ id }) };
