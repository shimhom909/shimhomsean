// 德州撲克的主機畫面：綠色牌桌、座位（籌碼、下注、底牌）、公牌與底池、攤牌結果；
// 等候室與遊戲中都可以打開「玩法說明」與「牌型表」。

import { PokerGame, POKER, HAND_OPTIONS, TURN_OPTIONS, STREETS, evaluate, equity, holeName } from './poker.js';
import { cardHTML, guideHTML, handGuideHTML } from './poker-guide.js';
import { charaImg } from './characters.js';
import { sfx, tone } from './audio.js';
import { createRoom, esc, show } from './room.js';
import { toast, bigText, banner, resetHud, startConfetti } from './hud.js';
import { TABLE_VENUES, venueBackdrop } from './office-rooms.js';
import { savedOk } from './office.js';
import { chipRow, markChips, showPodium, runLoop } from './host-kit.js';
import { bossHost } from './boss-view.js';

const $ = (id) => document.getElementById(id);
const G = { venue: 'pantry', hands: 20, turnTime: 30, hints: 1 };
const fmt = (n) => Math.round(n).toLocaleString('en-US');

const room = createRoom({
  game: 'poker',
  storageKey: 'pr-poker',
  minPlayers: 2,
  defaultBots: 3,
  loadSettings(saved) {
    if (savedOk(saved) && TABLE_VENUES.poker.some((v) => v.id === saved.venue)) G.venue = saved.venue;
    if (HAND_OPTIONS.includes(saved.hands)) G.hands = saved.hands;
    if (TURN_OPTIONS.includes(saved.turn)) G.turnTime = saved.turn;
    if (saved.hints === 0 || saved.hints === 1) G.hints = saved.hints;
  },
  saveSettings: () => ({ venue: G.venue, hands: G.hands, turn: G.turnTime, hints: G.hints }),
  lobbyInfo: () => ({ venue: G.venue, hands: G.hands, turn: G.turnTime, hints: G.hints }),
  slotSub: () => '',
  slotArt(el, p) {
    if (el.dataset.key !== p.chara) { el.dataset.key = p.chara; el.innerHTML = charaImg(p.chara, 'sprite'); }
  },
  onInput(p, m) {
    if (boss.input(p, m)) return;
    if (!S.game || S.phase !== 'play' || boss.busy || !['fold', 'check', 'call', 'raise', 'allin'].includes(m.a)) return;
    const err = S.game.act(p.id, { a: m.a, amt: m.amt });
    if (err) room.sendTo(p.id, { t: 'fx', k: 'err', msg: err });
    else dirty = true;
  },
  venue: () => G.venue,
  onReady() {
    chipRow('venue-chips', TABLE_VENUES.poker.map((v) => v.id), (id) => TABLE_VENUES.poker.find((v) => v.id === id).name, (v) => { G.venue = v; room.saveSettings(); room.refreshLobby(); });
    chipRow('hand-chips', HAND_OPTIONS, (v) => `${v} 手`, (v) => { G.hands = v; room.saveSettings(); room.refreshLobby(); });
    chipRow('turn-chips', TURN_OPTIONS, (v) => `${v} 秒`, (v) => { G.turnTime = v; room.saveSettings(); room.refreshLobby(); });
    chipRow('hint-chips', [1, 0], (v) => (v ? '開（顯示牌型、勝率）' : '關'), (v) => { G.hints = v; room.saveSettings(); room.refreshLobby(); });
    $('pk-guide-body').innerHTML = guideHTML();
    $('pk-side').innerHTML = `<div class="pk-side-title">牌型大小</div>${handGuideHTML()}`;
    $('guide-btn').onclick = () => $('pk-guide').classList.remove('hidden');
    $('pk-guide-close').onclick = () => $('pk-guide').classList.add('hidden');
    $('pk-guide').addEventListener('click', (e) => { if (e.target.id === 'pk-guide') $('pk-guide').classList.add('hidden'); });
    $('pk-side-btn').onclick = () => $('pk-side').classList.toggle('hidden');
    $('again-btn').onclick = startGame;
    $('lobby-btn').onclick = () => { S.game = null; boss.stop(); resetHud(); room.backToLobby(); };
    $('end-btn').onclick = () => { if (S.game) S.game.finish(); };
  },
  afterRefresh() {
    markChips('hand-chips', G.hands);
    markChips('turn-chips', G.turnTime);
    markChips('venue-chips', G.venue);
    markChips('hint-chips', G.hints);
    $('track-info').innerHTML = `每人 ${fmt(POKER.stack)} 籌碼，兩張底牌只在自己手機上。用<b>自己 2 張＋桌上 5 張</b>組最大的牌型，或下注逼大家棄牌。`
      + `<br>盲注從 ${POKER.blinds[0][0]}/${POKER.blinds[0][1]} 開始，每 ${POKER.levelEvery} 手升一級；打完 ${G.hands} 手籌碼最多的人贏。第一次玩先看<b>玩法說明</b>。`;
  },
  start: startGame,
});
const S = room.S;
const backdrop = venueBackdrop($('pk-stage'), { table: 'none', clock: [20, 0] });
S.game = null;
let dirty = true;
// 老闆巡視（茶水間才有）：大家在手機狂按「藏！」，沒藏好或最慢的罰 50 籌碼（全下的人、最後一個籌碼不罰）
const BOSS_FINE = 50;
const boss = bossHost(room, {
  mode: 'hide',
  onCaught(ids) {
    for (const id of ids) {
      const p = S.game && byId(id);
      if (!p || p.out || p.allin) continue;
      p.chips -= Math.max(0, Math.min(BOSS_FINE, p.chips - 1));
    }
    dirty = true;
    return `罰 ${BOSS_FINE} 籌碼`;
  },
});

function startGame() {
  room.keepAwake();
  const entries = room.entries();
  if (entries.length < 2) return;
  S.game = new PokerGame(entries, { hands: G.hands, turnTime: G.turnTime, hints: !!G.hints });
  S.racers = entries.filter((e) => !e.bot).map((e) => e.id);
  S.results = null;
  S.phase = 'play';
  eqCache.clear();
  resetHud();
  $('end-btn').classList.remove('hidden');
  $('pk-guide').classList.add('hidden');
  $('pk-side-btn').classList.remove('hidden');
  buildSeats();
  dirty = true;
  show('h-race');
  backdrop.set(G.venue);
  if (G.venue === 'pantry') boss.start(S.game.players); else boss.stop();
  room.refreshLobby();
}

const byId = (id) => S.game.players.find((p) => p.id === id);

// 座位排成橢圓：從正下方開始順時針
function buildSeats() {
  const ps = S.game.players;
  const n = ps.length;
  $('pk-seats').innerHTML = ps.map((p, i) => {
    const a = Math.PI / 2 + (i / n) * Math.PI * 2;
    const x = 50 + Math.cos(a) * 44, y = 50 + Math.sin(a) * 40;
    const bx = 50 + Math.cos(a) * 26, by = 50 + Math.sin(a) * 22;
    return `<div class="pk-seat" data-id="${esc(p.id)}" style="--pc:${p.color};left:${x}%;top:${y}%">
      <div class="ps-cards"></div>
      <div class="ps-face">${charaImg(p.chara, 'face')}</div>
      <div class="ps-name">${esc(p.name)}</div>
      <div class="ps-chips"></div>
      <div class="ps-tag"></div>
      <div class="ps-timer"><i></i></div>
      <div class="ps-btn"></div>
    </div>
    <div class="pk-bet" data-id="${esc(p.id)}" style="left:${bx}%;top:${by}%"></div>`;
  }).join('');
}

const ACT_TEXT = { fold: '棄牌', check: '過牌', call: '跟注', bet: '下注', raise: '加注到', allin: '全下！', sb: '小盲', bb: '大盲' };
function actText(l) {
  if (!l) return '';
  if (l.a === 'fold' || l.a === 'check') return ACT_TEXT[l.a];
  if (l.a === 'allin') return `全下 ${fmt(l.amt)}`;
  return `${ACT_TEXT[l.a]} ${fmt(l.amt)}`;
}

function handleEvents() {
  const g = S.game;
  for (const e of g.drainEvents()) {
    dirty = true;
    switch (e.type) {
      case 'hand':
        bigText(`第 ${e.n} 手`, 'go small');
        for (let i = 0; i < 6; i++) tone(900 - i * 40, 0.04, { type: 'square', vol: 0.03, at: i * 0.09 });
        $('pk-msg').innerHTML = '';
        $('pk-msg').className = 'pk-msg';
        room.broadcast({ t: 'fx', k: 'deal', n: e.n });
        break;
      case 'level':
        banner(`盲注升級：${e.sb} / ${e.bb}`);
        break;
      case 'turn': {
        const p = byId(e.id);
        if (p && !p.bot) room.sendTo(p.id, { t: 'fx', k: 'turn' });
        break;
      }
      case 'action': {
        const p = byId(e.id);
        if (e.a === 'fold') tone(200, 0.08, { type: 'triangle', vol: 0.05 });
        else if (e.a === 'check') { tone(420, 0.04, { type: 'square', vol: 0.04 }); tone(420, 0.04, { type: 'square', vol: 0.04, at: 0.08 }); }
        else { for (let i = 0; i < 3; i++) tone(1200 + i * 90, 0.03, { type: 'triangle', vol: 0.05, at: i * 0.05 }); }
        if (e.a === 'allin') { bigText('ALL IN!', 'go'); sfx.whoosh(); }
        if (p && e.auto && !p.bot) toast(`${p.name} 想太久，自動${e.a === 'fold' ? '棄牌' : '過牌'}`, p.color);
        break;
      }
      case 'street':
        sfx.join();
        break;
      case 'win': {
        const p = byId(e.id);
        $('pk-msg').innerHTML = `<b style="--pc:${p.color}">${esc(p.name)}</b> 拿下底池 <em>${fmt(e.amount)}</em><small>其他人都棄牌了</small>`;
        $('pk-msg').className = 'pk-msg show';
        sfx.lap();
        for (const q of g.players) if (!q.bot && !q.out) room.sendTo(q.id, { t: 'fx', k: 'pwin', me: q.id === e.id ? 1 : 0, amt: e.amount, name: p.name });
        break;
      }
      case 'showdown': {
        const parts = e.pots.map((pt, i) => {
          const names = pt.winners.map((id) => byId(id)).map((w) => `<b style="--pc:${w.color}">${esc(w.name)}</b>`).join('、');
          return `<div class="pm-row">${e.pots.length > 1 ? `<span class="pm-pot">${i ? '邊池' + i : '主池'}</span>` : ''}${names} ${pt.split ? '平分' : '贏得'} <em>${fmt(pt.amount)}</em><span class="pm-hand">${esc(pt.name)}</span></div>`;
        }).join('');
        $('pk-msg').innerHTML = parts;
        $('pk-msg').className = 'pk-msg show';
        sfx.finish();
        const big = e.pots.reduce((s, pt) => s + pt.amount, 0);
        if (big >= 1500 || e.pots.some((pt) => pt.cat >= 6)) { bigText(e.pots[0].cat >= 6 ? e.pots[0].name.split('（')[0] + '！' : 'BIG POT!', 'go'); requestAnimationFrame(startConfetti); }
        for (const q of g.players) {
          if (q.bot || q.out) continue;
          const mine = e.pots.filter((pt) => pt.winners.includes(q.id)).reduce((s, pt) => s + Math.floor(pt.amount / pt.winners.length), 0);
          room.sendTo(q.id, { t: 'fx', k: 'pwin', me: mine > 0 ? 1 : 0, amt: mine, sd: 1, name: byId(e.pots[0].winners[0]).name, hand: e.pots[0].name });
        }
        break;
      }
      case 'bust': {
        const p = byId(e.id);
        toast(`${p.name} 的籌碼輸光了！`, p.color);
        if (!p.bot) room.sendTo(p.id, { t: 'fx', k: 'bust' });
        break;
      }
      case 'done':
        $('end-btn').classList.add('hidden');
        banner('牌局結束！', 'finish');
        sfx.finish();
        setTimeout(showResults, 1800);
        break;
      default:
        break;
    }
  }
}

function showResults() {
  if (!S.game || S.phase !== 'play') return;
  S.phase = 'results';
  boss.stop();
  const list = S.game.results();
  S.results = list;
  room.broadcast({ t: 'res', list });
  room.refreshLobby();
  $('results-title').textContent = '牌桌之王';
  showPodium(list, {
    sub: (r) => (r.out ? '籌碼輸光' : `籌碼 ${fmt(r.chips)}`) + `・贏 ${r.handsWon} 手`,
    tail: (r) => (r.out ? '出局' : fmt(r.chips)),
    note: (r) => `贏 ${r.handsWon} 手・最大一池 ${fmt(r.biggest)}` + (boss.countOf(r.id) ? `・被老闆抓到 ${boss.countOf(r.id)} 次` : ''),
  });
  $('pk-side-btn').classList.add('hidden');
  $('pk-side').classList.add('hidden');
  $('results').classList.remove('hidden');
  requestAnimationFrame(startConfetti);
}

// ── 畫面 ─────────────────────────────────────────────

let boardKey = '';
function render() {
  const g = S.game;
  $('pk-hand').textContent = `第 ${g.hand} / ${g.hands} 手`;
  $('pk-blinds').innerHTML = `盲注 <b>${g.sb} / ${g.bb}</b>${g.state === 'bet' || g.state === 'street' ? `・${STREETS[g.street]}` : ''}`;
  // 公牌：五個位置，新翻的有翻牌動畫
  const bk = g.hand + ':' + g.board.join(',');
  if (bk !== boardKey) {
    const prev = boardKey.split(':')[0] === String(g.hand) ? boardKey.split(':')[1].split(',').filter(Boolean).length : 0;
    boardKey = bk;
    $('pk-board').innerHTML = [0, 1, 2, 3, 4].map((i) => (g.board[i] != null ? cardHTML(g.board[i], i >= prev ? 'flip' : '') : '<span class="pcard slot"></span>')).join('');
    $('pk-board').querySelectorAll('.pcard.flip').forEach((el, k) => el.style.setProperty('--d', `${k * 0.18}s`));
  }
  const res = g.result;
  const winCards = new Set(res && !res.fold ? res.pots.flatMap((pt) => pt.best || []) : []);
  for (const el of $('pk-board').querySelectorAll('.pcard[data-c]')) el.classList.toggle('win', winCards.has(+el.dataset.c));
  $('pk-board').classList.toggle('sd', !!res && !res.fold);
  const pot = g.pot;
  $('pk-pot').innerHTML = pot > 0 ? `<i class="chip-ico"></i>底池 <b>${fmt(pot)}</b>` : res ? '' : '<span>底池 0</span>';
  const cur = g.state === 'bet' ? g.current : null;
  for (const el of $('pk-seats').querySelectorAll('.pk-seat')) {
    const p = byId(el.dataset.id);
    const idx = g.players.indexOf(p);
    el.classList.toggle('turn', cur === p);
    el.classList.toggle('folded', p.folded && !p.out);
    el.classList.toggle('out', p.out);
    el.classList.toggle('allin', p.allin && !p.folded);
    const winner = res && res.pots.some((pt) => pt.winners.includes(p.id));
    el.classList.toggle('winner', !!winner);
    el.querySelector('.ps-chips').textContent = p.out ? '出局' : fmt(p.chips);
    el.querySelector('.ps-tag').textContent = p.out ? '' : p.allin && !p.folded && !(p.last && p.last.a === 'allin') ? '全下' : actText(p.last);
    el.querySelector('.ps-tag').className = 'ps-tag' + (p.last ? ' a-' + p.last.a : '');
    const btn = idx === g.dealer ? 'D' : idx === g.sbSeat ? 'SB' : idx === g.bbSeat ? 'BB' : '';
    const be = el.querySelector('.ps-btn');
    be.textContent = btn; be.className = 'ps-btn' + (btn ? ' b-' + btn : '');
    // 底牌：平常蓋著，攤牌時打開
    const show = p.shown && res && !res.fold;
    const ck = `${g.hand}:${p.out ? 'o' : p.folded ? 'f' : show ? p.hole.join(',') : 'b'}:${p.eval ? p.eval.cat : ''}`;
    const cards = el.querySelector('.ps-cards');
    if (cards.dataset.key !== ck) {
      cards.dataset.key = ck;
      if (p.out) cards.innerHTML = '';
      else if (show) cards.innerHTML = p.hole.map((c) => cardHTML(c, 'flip' + (winCards.has(c) && winner ? ' win' : ''))).join('') + (p.eval ? `<span class="ps-hand">${esc(p.eval.name)}</span>` : '');
      else cards.innerHTML = p.folded ? '' : `${cardHTML(null, 'deal')}${cardHTML(null, 'deal d2')}`;
    }
    const bet = $('pk-seats').querySelector(`.pk-bet[data-id="${CSS.escape(p.id)}"]`);
    bet.innerHTML = p.bet > 0 ? `<i class="chip-ico"></i>${fmt(p.bet)}` : '';
    bet.classList.toggle('on', p.bet > 0);
  }
}

function tickTimers() {
  const g = S.game;
  for (const el of $('pk-seats').querySelectorAll('.pk-seat')) {
    const on = g.state === 'bet' && g.current && g.current.id === el.dataset.id;
    el.querySelector('.ps-timer i').style.width = on ? `${Math.max(0, g.timer / g.turnTime) * 100}%` : '0%';
  }
}

// 新手提示：每條街幫真人算一次勝率
const eqCache = new Map();
function hintFor(g, p) {
  if (!g.hints || p.out || p.folded || !p.hole.length) return null;
  const key = `${p.id}:${g.hand}:${g.board.length}:${g.live().length}`;
  let h = eqCache.get(key);
  if (!h) {
    const opps = g.live().length - 1;
    const name = g.board.length >= 3 ? evaluate([...p.hole, ...g.board]).name : holeName(p.hole);
    h = { n: name, e: Math.round(equity(p.hole, g.board, opps, 260) * 100) };
    eqCache.set(key, h);
    if (eqCache.size > 200) eqCache.delete(eqCache.keys().next().value);
  }
  return h;
}

let statusAt = 0;
function sendStatus(now, force) {
  if (!force && now - statusAt < 1000) return;
  statusAt = now;
  const g = S.game;
  const cur = g.state === 'bet' ? g.current : null;
  const res = g.result;
  for (const p of g.players) {
    if (p.bot) continue;
    const my = cur === p;
    const rb = my ? g.raiseBounds(p) : null;
    room.sendTo(p.id, {
      t: 'st', g: 'poker', ph: g.state, hd: g.hand, H: g.hands, chips: p.chips, hole: p.hole, board: g.board,
      pot: g.pot, my: my ? 1 : 0, tl: Math.max(0, Math.ceil(g.timer)), tc: g.toCall(p), cb: g.currentBet, mb: p.bet,
      rb, bb: g.bb, sb: g.sb, st: g.street, tn: cur ? cur.name : '', fo: p.folded ? 1 : 0, ai: p.allin ? 1 : 0, out: p.out ? 1 : 0,
      hint: hintFor(g, p), win: res ? res.pots.some((pt) => pt.winners.includes(p.id)) ? 1 : 0 : null,
      last: p.last ? actText(p.last) : '',
    });
  }
}

runLoop({
  active: () => S.phase === 'play' && S.game,
  step: (dt) => { if (!boss.busy) S.game.step(dt); },   // 老闆在旁邊時大家都停手（不會因此超時）
  frame: (dt, now) => {
    for (const q of S.game.players) if (q.out && boss.has(q.id)) boss.remove(q.id);   // 出局的人不用再躲
    boss.tick(dt, { paused: S.game.state !== 'bet' });
    handleEvents();
    if (dirty) { render(); sendStatus(now, true); dirty = false; }
    else sendStatus(now, false);
    tickTimers();
  },
});

// 測試用
window.__poker = { get game() { return S.game; } };
