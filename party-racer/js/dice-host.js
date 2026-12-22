// 吹牛骰的主機畫面：桌面上每個人的骰盅、目前喊價的對話框、喊價紀錄、抓！之後開骰。

import { DiceGame, ROUND_OPTIONS, TURN_OPTIONS, DICE, dieHTML, countFace } from './dice.js';
import { PUNISH_KINDS } from './dice-cards.js';
import { charaImg } from './characters.js';
import { sfx, tone } from './audio.js';
import { createRoom, esc, show } from './room.js';
import { toast, bigText, banner, resetHud, startConfetti } from './hud.js';
import { chipRow, markChips, showPodium, runLoop } from './host-kit.js';

const $ = (id) => document.getElementById(id);
// punish：1＝輸的人還要抽真心話／大冒險卡
const G = { rounds: 8, turnTime: 30, punish: 1 };

const room = createRoom({
  game: 'dice',
  storageKey: 'pr-dice',
  minPlayers: 2,
  loadSettings(saved) {
    if (ROUND_OPTIONS.includes(saved.rounds)) G.rounds = saved.rounds;
    if (TURN_OPTIONS.includes(saved.turn)) G.turnTime = saved.turn;
    if (saved.punish === 0 || saved.punish === 1) G.punish = saved.punish;
  },
  saveSettings: () => ({ rounds: G.rounds, turn: G.turnTime, punish: G.punish }),
  lobbyInfo: () => ({ rounds: G.rounds, turn: G.turnTime, punish: G.punish }),
  slotSub: () => '',
  slotArt(el, p) {
    if (el.dataset.key !== p.chara) { el.dataset.key = p.chara; el.innerHTML = charaImg(p.chara, 'sprite'); }
  },
  onInput(p, m) {
    if (!S.game || S.phase !== 'play' || (m.a !== 'bid' && m.a !== 'call' && m.a !== 'pick')) return;
    const err = S.game.act(p.id, m);
    if (err) room.sendTo(p.id, { t: 'fx', k: 'err', msg: err });
    else dirty = true;
  },
  onReady() {
    chipRow('round-chips', ROUND_OPTIONS, (v) => `${v} 局`, (v) => { G.rounds = v; room.saveSettings(); room.refreshLobby(); });
    chipRow('turn-chips', TURN_OPTIONS, (v) => `${v} 秒`, (v) => { G.turnTime = v; room.saveSettings(); room.refreshLobby(); });
    chipRow('punish-chips', [0, 1], (v) => (v ? '真心話大冒險' : '只罰喝'), (v) => { G.punish = v; room.saveSettings(); room.refreshLobby(); });
    $('again-btn').onclick = startGame;
    $('lobby-btn').onclick = () => { S.game = null; resetHud(); room.backToLobby(); };
    $('end-btn').onclick = () => { if (S.game) S.game.finish(); };
  },
  afterRefresh() {
    markChips('round-chips', G.rounds);
    markChips('turn-chips', G.turnTime);
    markChips('punish-chips', G.punish);
    $('track-info').innerHTML = '每人 5 顆骰子只有自己看得到。輪流喊「全場至少幾個幾點」，下一家要喊更大或<b>抓！</b>開骰，輸的罰一杯。<b>1 點萬用</b>（有人喊過 1 點就不算）。'
      + (G.punish ? '<br>💬🔥 輸的人還要在手機上選<b>真心話</b>或<b>大冒險</b>，抽一張卡照做。' : '');
  },
  start: startGame,
});
const S = room.S;
S.game = null;
let dirty = true;

function startGame() {
  room.keepAwake();
  const entries = room.entries();
  if (entries.length < 2) return;
  S.game = new DiceGame(entries, G.rounds, { turnTime: G.turnTime, punish: !!G.punish });
  clearTimeout(revealTimer); clearInterval(countTimer);
  S.racers = entries.filter((e) => !e.bot).map((e) => e.id);
  S.results = null;
  S.phase = 'play';
  resetHud();
  $('end-btn').classList.remove('hidden');
  $('dice-reveal').classList.add('hidden');
  buildSeats();
  dirty = true;
  show('h-race');
  room.refreshLobby();
}

const byId = (id) => S.game.players.find((p) => p.id === id);

function buildSeats() {
  $('dice-seats').innerHTML = S.game.players.map((p) => `
    <div class="seat" data-id="${esc(p.id)}" style="--pc:${p.color}">
      <div class="seat-face">${charaImg(p.chara, 'face')}</div>
      <div class="seat-name">${esc(p.name)}</div>
      <div class="seat-cup"></div>
      <div class="seat-pen"></div>
      <div class="seat-timer"><i></i></div>
    </div>`).join('');
}

function handleEvents() {
  const g = S.game;
  for (const e of g.drainEvents()) {
    dirty = true;
    switch (e.type) {
      case 'roll':
        $('dice-reveal').classList.add('hidden');
        bigText(`第 ${e.n} 局`, 'go small');
        sfx.join();
        room.broadcast({ t: 'fx', k: 'roll', n: e.n });
        break;
      case 'turn': {
        const p = byId(e.id);
        if (p && !p.bot) room.sendTo(p.id, { t: 'fx', k: 'turn' });
        break;
      }
      case 'bid': {
        sfx.count();
        const p = byId(e.id);
        if (e.auto && p) toast(`${p.name} 想太久，系統幫他喊了`, p.color);
        break;
      }
      case 'call': {
        const p = byId(e.id);
        bigText('抓！', 'go');
        sfx.bump();
        if (p) room.broadcast({ t: 'fx', k: 'call', name: p.name });
        break;
      }
      case 'reveal':
        clearTimeout(revealTimer);
        revealTimer = setTimeout(() => showReveal(e), 900);
        break;
      case 'punish':
        showPick(e.id);
        break;
      case 'card':
        showCard(e);
        break;
      case 'done':
        $('end-btn').classList.add('hidden');
        banner('喝完收工！', 'finish');
        sfx.finish();
        setTimeout(showResults, 1600);
        break;
      default:
        break;
    }
  }
}

// 開骰：骰盅掀開，符合的骰子一顆一顆跳進盤子、數字往上數，數完蓋章（成立／吹牛）
let revealTimer = 0, countTimer = 0;
function showReveal(rv) {
  const g = S.game;
  if (!g || g.state !== 'reveal') return;
  const loser = byId(rv.loser), bidder = byId(rv.bidder);
  const box = $('dice-reveal');
  box.className = 'dice-reveal';
  box.innerHTML = `
    <div class="rv-bid">${esc(bidder.name)} 喊 <b>${rv.q}</b> 個 ${dieHTML(rv.f)}</div>
    <div class="rv-tray"></div>
    <div class="rv-count">全場共有 <b class="rv-n">0</b><span class="rv-of">／${rv.q}</span> 個 ${dieHTML(rv.f)}${rv.wild && rv.f !== 1 ? '<small>（含 1 點萬用）</small>' : ''}</div>
    <div class="rv-end">
      <div class="rv-verdict ${rv.truth ? 'ok' : 'bust'}">${rv.truth ? '喊成立！' : '吹牛被抓包！'}</div>
      <div class="rv-loser" style="--pc:${loser.color}">${charaImg(loser.chara, 'face')}<span>${esc(loser.name)} 罰一杯！</span><em>🍺</em></div>
    </div>
    <div class="rv-pick"></div>`;
  const tray = box.querySelector('.rv-tray'), num = box.querySelector('.rv-n');
  const hits = [...document.querySelectorAll('#dice-seats .seat-cup .die[data-hit="1"]')];
  let n = 0;
  const step = Math.max(110, Math.min(260, 2200 / Math.max(1, hits.length)));
  const finish = () => {
    clearInterval(countTimer);
    for (const d of document.querySelectorAll('#dice-seats .seat-cup .die[data-hit="0"]')) d.classList.add('dim');
    box.classList.add('verdict');
    if (rv.truth) sfx.lap(); else sfx.finish();
    for (const p of g.players) {
      if (p.bot) continue;
      room.sendTo(p.id, { t: 'fx', k: 'reveal', lose: p.id === rv.loser ? 1 : 0, truth: rv.truth ? 1 : 0 });
    }
    dirty = true;
  };
  box.classList.remove('hidden');
  clearInterval(countTimer);
  setTimeout(() => {
    if (!hits.length) { finish(); return; }
    countTimer = setInterval(() => {
      if (!S.game || S.game.state === 'roll') { clearInterval(countTimer); return; }
      const d = hits[n++];
      d.classList.add('hit');
      tray.insertAdjacentHTML('beforeend', dieHTML(+d.dataset.f, 'drop'));
      num.textContent = n;
      num.classList.remove('tick'); void num.offsetWidth; num.classList.add('tick');
      if (n === rv.q) box.classList.add('reached');
      tone(380 + n * 40, 0.06, { type: 'triangle', vol: 0.07 });
      if (n >= hits.length) setTimeout(finish, 450);
      if (n >= hits.length) clearInterval(countTimer);
    }, step);
  }, 500);
}

// 真心話大冒險：兩張蓋著的卡，輸的人在手機上選
function showPick(id) {
  const p = byId(id);
  const box = $('dice-reveal');
  if (!p || box.classList.contains('hidden')) return;
  box.classList.add('punish');
  box.querySelector('.rv-pick').innerHTML = `
    <div class="pk-title" style="--pc:${p.color}">${charaImg(p.chara, 'face')}<span><b>${esc(p.name)}</b> ${p.bot ? '正在選…' : '用手機選一張！'}</span><i class="pk-time"></i></div>
    <div class="pk-cards">${Object.entries(PUNISH_KINDS).map(([k, v]) => `
      <div class="pk-card" data-k="${k}" style="--kc:${v.color}">
        <div class="pk-inner">
          <div class="pk-back"><em>${v.icon}</em><b>${v.name}</b></div>
          <div class="pk-front"><small>${v.icon} ${v.name}</small><p></p></div>
        </div>
      </div>`).join('')}</div>`;
  sfx.join();
}

function showCard(e) {
  const box = $('dice-reveal');
  const card = box.querySelector(`.pk-card[data-k="${e.kind}"]`);
  if (!card) { showPick(e.id); return showCard(e); }
  card.querySelector('.pk-front p').textContent = e.text;
  box.classList.add('carded');
  card.classList.add('chosen');
  const p = byId(e.id);
  const t = box.querySelector('.pk-title span');
  if (p && t) t.innerHTML = `<b>${esc(p.name)}</b> ${e.auto && !p.bot ? '時間到，幫你抽了' : '抽到'}${PUNISH_KINDS[e.kind].name}！`;
  sfx.finish();
  room.broadcast({ t: 'fx', k: 'card', kind: e.kind, name: p ? p.name : '' });
}

function showResults() {
  if (!S.game || S.phase !== 'play') return;
  S.phase = 'results';
  const list = S.game.results();
  S.results = list;
  room.broadcast({ t: 'res', list });
  room.refreshLobby();
  $('results-title').textContent = '最清醒的人';
  showPodium(list, {
    sub: (r) => `罰 ${r.pen} 杯・被抓包 ${r.caught} 次${r.cards ? `・抽卡 ${r.cards} 張` : ''}`,
    tail: (r) => `🍺 × ${r.pen}`,
    note: (r) => `抓人 ${r.calls} 次・被抓包 ${r.caught} 次`,
  });
  $('results').classList.remove('hidden');
  requestAnimationFrame(startConfetti);
}

// ── 畫面 ─────────────────────────────────────────────

function render() {
  const g = S.game;
  $('dice-round').textContent = `第 ${g.round} / ${g.rounds} 局`;
  $('dice-rule').innerHTML = g.onesCalled ? '有人喊過 1 點：<b>1 不再萬用</b>' : '<b>1 點萬用</b>・第一口至少 ' + g.minFirst + ' 個';
  const cur = g.state === 'bid' || g.state === 'roll' ? g.current : null;
  const bid = $('dice-bid');
  if (g.bid) {
    const b = byId(g.bid.by);
    bid.innerHTML = `<div class="bb-who">${charaImg(b.chara, 'face')}<span>${esc(b.name)} 喊</span></div><div class="bb-bid"><b>${g.bid.q}</b><span>個</span>${dieHTML(g.bid.f)}</div>`;
  } else if (g.state === 'roll') {
    bid.innerHTML = '<div class="bb-roll">搖骰中…</div>';
  } else if (cur) {
    bid.innerHTML = `<div class="bb-who">${charaImg(cur.chara, 'face')}<span>${esc(cur.name)} 先喊</span></div><div class="bb-hint">至少 ${g.minFirst} 個</div>`;
  }
  bid.classList.toggle('shake', g.state === 'roll');
  $('dice-history').innerHTML = g.history.slice(-7).map((h) => {
    const p = byId(h.by);
    return `<span class="hb" style="--pc:${p.color}">${esc(p.name)} <b>${h.q}</b>×${dieHTML(h.f)}</span>`;
  }).join('');
  const rv = (g.state === 'reveal' || g.state === 'punish') ? g.reveal : null;
  for (const el of $('dice-seats').children) {
    const p = byId(el.dataset.id);
    el.classList.toggle('turn', !!cur && g.state === 'bid' && cur.id === p.id);
    el.classList.toggle('loser', !!rv && rv.loser === p.id);
    el.querySelector('.seat-pen').textContent = p.pen ? '🍺'.repeat(Math.min(p.pen, 6)) + (p.pen > 6 ? `×${p.pen}` : '') : '—';
    const cup = el.querySelector('.seat-cup');
    const key = rv ? 'rv' + g.round : g.state === 'roll' ? 'roll' : 'cup';
    if (cup.dataset.key !== key) {
      cup.dataset.key = key;
      if (rv) {
        // 先蓋著的骰盅往上掀開，骰子的亮暗交給開骰動畫一顆一顆處理
        const hit = (d) => d === rv.f || (rv.wild && rv.f !== 1 && d === 1);
        cup.innerHTML = p.dice.map((d) => dieHTML(d).replace('<span class="die', `<span data-f="${d}" data-hit="${hit(d) ? 1 : 0}" class="die`)).join('') + '<span class="cup lift"></span>';
      }
      else cup.innerHTML = `<span class="cup${g.state === 'roll' ? ' shake' : ''}"><b>${p.dice.length}</b></span>`;
    }
  }
}

function tickTimers() {
  const g = S.game;
  const pt = document.querySelector('#dice-reveal .pk-time');
  if (pt) pt.textContent = g.state === 'punish' && !g.card ? `${Math.max(0, Math.ceil(g.timer))}` : '';
  for (const el of $('dice-seats').children) {
    const on = g.state === 'bid' && g.current.id === el.dataset.id;
    el.querySelector('.seat-timer i').style.width = on ? `${Math.max(0, g.timer / g.turnTime) * 100}%` : '0%';
  }
}

let statusAt = 0;
function sendStatus(now, force) {
  if (!force && now - statusAt < 1000) return;
  statusAt = now;
  const g = S.game;
  const cur = g.current;
  const rv = (g.state === 'reveal' || g.state === 'punish') && g.reveal ? g.reveal : null;
  const bidder = g.bid && byId(g.bid.by);
  for (const p of g.players) {
    if (p.bot) continue;
    room.sendTo(p.id, {
      t: 'st', g: 'dice', ph: g.state, rd: g.round, R: g.rounds, dice: p.dice, pen: p.pen,
      tn: cur ? cur.name : '', my: g.state === 'bid' && cur && cur.id === p.id ? 1 : 0, tl: Math.max(0, Math.ceil(g.timer)),
      bid: g.bid ? { q: g.bid.q, f: g.bid.f, n: bidder.name, me: bidder.id === p.id ? 1 : 0 } : null,
      min: g.minFirst, ones: g.onesCalled ? 1 : 0, total: g.total,
      rv: rv ? { q: rv.q, f: rv.f, c: rv.count, ok: rv.truth ? 1 : 0, lo: byId(rv.loser).name, me: rv.loser === p.id ? 1 : 0 } : null,
      pu: g.state === 'punish' ? 1 : 0,
      cd: g.state === 'punish' && g.card ? { k: g.card.kind, t: g.card.text } : null,
    });
  }
}

runLoop({
  active: () => S.phase === 'play' && S.game,
  step: (dt) => S.game.step(dt),
  frame: (dt, now) => {
    handleEvents();
    if (dirty) { render(); sendStatus(now, true); dirty = false; }
    else sendStatus(now, false);
    tickTimers();
  },
});

// 測試用
window.__dice = { get game() { return S.game; }, countFace };
