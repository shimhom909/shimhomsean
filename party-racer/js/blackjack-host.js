// 21 點的主機畫面：半圓形綠色牌桌，上面是莊家，下面一排玩家座位（明牌、點數、賭注、狀態）；
// 等候室與遊戲中都可以打開「玩法說明」。

import { BlackjackGame, BJ, ROUND_OPTIONS, TURN_OPTIONS, handValue, cardValue, OUTCOME } from './blackjack.js';
import { bjGuideHTML } from './blackjack-guide.js';
import { cardHTML } from './poker-guide.js';
import { charaImg } from './characters.js';
import { sfx, tone } from './audio.js';
import { createRoom, esc, show } from './room.js';
import { toast, bigText, banner, resetHud, startConfetti } from './hud.js';
import { TABLE_VENUES, venueBackdrop } from './office-rooms.js';
import { savedOk } from './office.js';
import { chipRow, markChips, showPodium, runLoop } from './host-kit.js';
import { bossHost } from './boss-view.js';

const $ = (id) => document.getElementById(id);
const G = { venue: 'pantry', rounds: 12, turnTime: 25 };
const fmt = (n) => Math.round(n).toLocaleString('en-US');

const room = createRoom({
  game: 'blackjack',
  storageKey: 'pr-blackjack',
  minPlayers: 1,
  defaultBots: 3,
  loadSettings(saved) {
    if (savedOk(saved) && TABLE_VENUES.blackjack.some((v) => v.id === saved.venue)) G.venue = saved.venue;
    if (ROUND_OPTIONS.includes(saved.rounds)) G.rounds = saved.rounds;
    if (TURN_OPTIONS.includes(saved.turn)) G.turnTime = saved.turn;
  },
  saveSettings: () => ({ venue: G.venue, rounds: G.rounds, turn: G.turnTime }),
  lobbyInfo: () => ({ venue: G.venue, rounds: G.rounds, turn: G.turnTime }),
  slotSub: () => '',
  slotArt(el, p) {
    if (el.dataset.key !== p.chara) { el.dataset.key = p.chara; el.innerHTML = charaImg(p.chara, 'sprite'); }
  },
  onInput(p, m) {
    if (boss.input(p, m)) return;
    if (!S.game || S.phase !== 'play' || boss.busy || !['bet', 'hit', 'stand', 'double'].includes(m.a)) return;
    const err = S.game.act(p.id, { a: m.a, amt: m.amt });
    if (err) room.sendTo(p.id, { t: 'fx', k: 'err', msg: err });
    dirty = true;
  },
  venue: () => G.venue,
  onReady() {
    chipRow('venue-chips', TABLE_VENUES.blackjack.map((v) => v.id), (id) => TABLE_VENUES.blackjack.find((v) => v.id === id).name, (v) => { G.venue = v; room.saveSettings(); room.refreshLobby(); });
    chipRow('round-chips', ROUND_OPTIONS, (v) => `${v} 局`, (v) => { G.rounds = v; room.saveSettings(); room.refreshLobby(); });
    chipRow('turn-chips', TURN_OPTIONS, (v) => `${v} 秒`, (v) => { G.turnTime = v; room.saveSettings(); room.refreshLobby(); });
    $('pk-guide-body').innerHTML = bjGuideHTML();
    $('guide-btn').onclick = () => $('pk-guide').classList.remove('hidden');
    $('bj-help-btn').onclick = () => $('pk-guide').classList.remove('hidden');
    $('pk-guide-close').onclick = () => $('pk-guide').classList.add('hidden');
    $('pk-guide').addEventListener('click', (e) => { if (e.target.id === 'pk-guide') $('pk-guide').classList.add('hidden'); });
    $('again-btn').onclick = startGame;
    $('lobby-btn').onclick = () => { S.game = null; boss.stop(); resetHud(); room.backToLobby(); };
    $('end-btn').onclick = () => { if (S.game) S.game.finish(); };
  },
  afterRefresh() {
    markChips('round-chips', G.rounds);
    markChips('turn-chips', G.turnTime);
    markChips('venue-chips', G.venue);
    $('track-info').innerHTML = `每人 ${fmt(BJ.stack)} 籌碼，大家一起跟<b>莊家</b>比：牌越接近 <b>21 點</b>越好，超過就爆牌。`
      + `<br>手機上下注、<b>要牌／停牌／加倍</b>，大家同時決定不用排隊。打完 ${G.rounds} 局籌碼最多的人贏。一個人也能玩。`;
  },
  start: startGame,
});
const S = room.S;
const backdrop = venueBackdrop($('bj-stage'), { table: 'none', clock: [16, 0] });
S.game = null;
let dirty = true;
// 老闆巡視（茶水間才有）：大家在手機狂按「藏！」，沒藏好或最慢的罰 50 籌碼（不會罰到不能下注、不能加倍）
const BOSS_FINE = 50;
const boss = bossHost(room, {
  mode: 'hide',
  onCaught(ids) {
    for (const id of ids) {
      const p = S.game && byId(id);
      if (!p || p.out) continue;
      p.chips -= Math.max(0, Math.min(BOSS_FINE, p.chips - 2 * p.bet, p.chips - 1));
    }
    dirty = true;
    return `罰 ${BOSS_FINE} 籌碼`;
  },
});

function startGame() {
  room.keepAwake();
  const entries = room.entries();
  if (entries.length < 1) return;
  S.game = new BlackjackGame(entries, { rounds: G.rounds, turnTime: G.turnTime });
  S.racers = entries.filter((e) => !e.bot).map((e) => e.id);
  S.results = null;
  S.phase = 'play';
  resetHud();
  $('end-btn').classList.remove('hidden');
  $('pk-guide').classList.add('hidden');
  $('bj-help-btn').classList.remove('hidden');
  buildSeats();
  dirty = true;
  show('h-race');
  backdrop.set(G.venue);
  if (G.venue === 'pantry') boss.start(S.game.players); else boss.stop();
  room.refreshLobby();
}

const byId = (id) => S.game.players.find((p) => p.id === id);

// 座位沿著牌桌下緣的弧線排，從左到右；左右間距平均，人多時座位縮小（.many）
function buildSeats() {
  const ps = S.game.players;
  const n = ps.length;
  const span = Math.min(86, 16 + n * 11);
  $('bj-seats').classList.toggle('many', n >= 7);
  $('bj-seats').innerHTML = ps.map((p, i) => {
    const x = n === 1 ? 50 : 50 - span / 2 + (span * i) / (n - 1);
    const y = 40 + 44 * Math.sqrt(Math.max(0, 1 - ((x - 50) / 47) ** 2));
    return `<div class="bj-seat" data-id="${esc(p.id)}" style="--pc:${p.color};left:${x}%;top:${y}%">
      <div class="bs-cards"></div>
      <div class="bs-total"></div>
      <div class="bs-bet"></div>
      <div class="ps-face">${charaImg(p.chara, 'face')}</div>
      <div class="ps-name">${esc(p.name)}</div>
      <div class="ps-chips"></div>
      <div class="ps-tag"></div>
      <div class="ps-timer"><i></i></div>
    </div>`;
  }).join('');
}

const TAG = { bust: '爆牌', bj: '黑傑克！', stand: '停牌', double: '加倍' };
function seatTag(g, p) {
  if (p.out) return ['出局', 'out'];
  if (g.state === 'settle' && p.result) {
    const sign = p.net > 0 ? '+' : '';
    return [`${OUTCOME[p.result]} ${p.net ? sign + fmt(p.net) : ''}`.trim(), 'r-' + p.result];
  }
  if (g.state === 'bet') return p.bet ? ['已下注', 'a-bet'] : ['下注中…', 'a-wait'];
  if (p.status) return [TAG[p.status], 'a-' + p.status];
  if (g.state === 'play' && p.bet) return ['想想…', 'a-wait'];
  return ['', ''];
}

function handleEvents() {
  const g = S.game;
  for (const e of g.drainEvents()) {
    dirty = true;
    switch (e.type) {
      case 'round':
        bigText(`第 ${e.n} 局`, 'go small');
        room.broadcast({ t: 'fx', k: 'bjround', n: e.n });
        break;
      case 'shuffle':
        if (g.round > 1) toast('牌靴快用完了，重新洗牌', '#2f7d4b');
        break;
      case 'bet':
        for (let i = 0; i < 2; i++) tone(1300 + i * 120, 0.03, { type: 'triangle', vol: 0.05, at: i * 0.05 });
        if (e.auto) { const p = byId(e.id); if (p && !p.bot) toast(`${p.name} 沒下注，自動下 ${fmt(e.amt)}`, p.color); }
        break;
      case 'deal':
        for (let i = 0; i < 8; i++) tone(900 - i * 30, 0.04, { type: 'square', vol: 0.03, at: i * 0.08 });
        break;
      case 'play':
        room.broadcast({ t: 'fx', k: 'bjplay' });
        break;
      case 'act':
        if (e.a === 'hit' || e.a === 'double') tone(700, 0.05, { type: 'square', vol: 0.04 });
        else { tone(420, 0.04, { type: 'square', vol: 0.04 }); tone(420, 0.04, { type: 'square', vol: 0.04, at: 0.08 }); }
        if (e.a === 'double') { const p = byId(e.id); if (p) toast(`${p.name} 加倍！`, p.color); }
        if (e.auto) { const p = byId(e.id); if (p && !p.bot) toast(`${p.name} 想太久，自動停牌`, p.color); }
        break;
      case 'bust':
        tone(180, 0.18, { type: 'sawtooth', vol: 0.05 });
        break;
      case 'bj': {
        const p = byId(e.id);
        bigText('BLACKJACK!', 'go');
        sfx.lap();
        if (p) toast(`${p.name} 拿到黑傑克！`, p.color);
        break;
      }
      case 'peek':
        banner('莊家黑傑克！');
        break;
      case 'reveal':
        sfx.join();
        break;
      case 'dealerHit':
        tone(600, 0.05, { type: 'square', vol: 0.04 });
        if (e.bust) { bigText('莊家爆牌！', 'go'); sfx.finish(); }
        break;
      case 'settle': {
        const winners = e.list.filter((r) => r.net > 0).length;
        $('bj-msg').innerHTML = e.dbj ? '<div class="pm-row">莊家<em>黑傑克</em></div><small>只有同樣黑傑克的人平手</small>'
          : e.dbust ? `<div class="pm-row">莊家<em>爆牌</em>（${e.dealer} 點）</div><small>沒爆的人都贏</small>`
            : `<div class="pm-row">莊家 <em>${e.dealer}</em> 點</div><small>${winners ? `${winners} 人贏了莊家` : '莊家通吃'}</small>`;
        $('bj-msg').className = 'pk-msg show';
        if (e.list.some((r) => r.net >= 300)) requestAnimationFrame(startConfetti);
        sfx.finish();
        for (const r of e.list) {
          const p = byId(r.id);
          if (p && !p.bot) room.sendTo(p.id, { t: 'fx', k: 'bjres', r: r.r, net: r.net });
        }
        break;
      }
      case 'broke': {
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
  $('results-title').textContent = '賭神誕生';
  showPodium(list, {
    sub: (r) => (r.out ? '籌碼輸光' : `籌碼 ${fmt(r.chips)}`) + `・贏 ${r.wins} 局`,
    tail: (r) => (r.out ? '出局' : fmt(r.chips)),
    note: (r) => `贏 ${r.wins} 局・黑傑克 ${r.bjs} 次・最多一次贏 ${fmt(r.biggest)}` + (boss.countOf(r.id) ? `・被老闆抓到 ${boss.countOf(r.id)} 次` : ''),
  });
  $('bj-help-btn').classList.add('hidden');
  $('results').classList.remove('hidden');
  requestAnimationFrame(startConfetti);
}

// ── 畫面 ─────────────────────────────────────────────

const PHASE = { bet: '請下注', deal: '發牌中', play: '大家決定：要牌、停牌還是加倍？', dealer: '莊家開牌', settle: '結算', done: '牌局結束' };

function totalBadge(el, cards, { hidden = false, done = false } = {}) {
  if (!cards.length) { el.textContent = ''; el.className = el.className.split(' ')[0]; return; }
  const v = handValue(hidden ? cards.slice(0, 1) : cards);
  el.textContent = v.bj && !hidden ? 'BJ' : v.bust ? `${v.total} 爆` : hidden ? `${v.total}＋?` : v.soft && v.total < 21 && !done ? `${v.total - 10}/${v.total}` : String(v.total);
  el.className = el.className.split(' ')[0] + (v.bust ? ' bust' : v.bj && !hidden ? ' bj' : v.total === 21 ? ' t21' : '');
}

function cardsHTML(cards, key, prevKey, hiddenSecond = false) {
  // 只有新的牌有發牌動畫
  const prev = prevKey && prevKey.split(':')[0] === key.split(':')[0] ? +prevKey.split(':')[1] : 0;
  return cards.map((c, i) => cardHTML(hiddenSecond && i === 1 ? null : c, i >= prev ? 'deal' : '')).join('');
}

function render() {
  const g = S.game;
  $('bj-round').textContent = `第 ${g.round} / ${g.rounds} 局`;
  $('bj-phase').textContent = PHASE[g.state] || '';
  // 莊家
  const dk = `${g.round}:${g.dealer.length}:${g.hidden ? 1 : 0}`;
  const dc = $('bj-dcards');
  if (dc.dataset.key !== dk) {
    const wasHidden = dc.dataset.key && dc.dataset.key.endsWith(':1') && dc.dataset.key.split(':')[0] === String(g.round);
    dc.innerHTML = cardsHTML(g.dealer, `${g.round}:${g.dealer.length}`, dc.dataset.key ? dc.dataset.key.split(':').slice(0, 2).join(':') : '', g.hidden);
    if (wasHidden && !g.hidden && dc.children[1]) dc.children[1].className = dc.children[1].className.replace(' deal', '') + ' flip';
    dc.dataset.key = dk;
  }
  totalBadge($('bj-dtotal'), g.dealer, { hidden: g.hidden, done: g.state === 'settle' });
  if (g.state !== 'settle') { $('bj-msg').className = 'pk-msg'; $('bj-msg').innerHTML = ''; }
  const timerTxt = g.state === 'bet' ? `下注倒數 ${Math.max(0, Math.ceil(g.timer))} 秒` : '';
  $('bj-timer').textContent = timerTxt;
  for (const el of $('bj-seats').querySelectorAll('.bj-seat')) {
    const p = byId(el.dataset.id);
    el.classList.toggle('out', p.out);
    el.classList.toggle('acting', g.state === 'play' && p.bet > 0 && !p.done);
    el.classList.toggle('winner', g.state === 'settle' && p.net > 0);
    el.classList.toggle('loser', g.state === 'settle' && p.net < 0);
    el.querySelector('.ps-chips').textContent = p.out ? '出局' : fmt(p.chips);
    const [tag, cls] = seatTag(g, p);
    const te = el.querySelector('.ps-tag');
    te.textContent = tag; te.className = 'ps-tag' + (cls ? ' ' + cls : '');
    const ce = el.querySelector('.bs-cards');
    const ck = `${g.round}:${p.cards.length}`;
    if (ce.dataset.key !== ck) { ce.innerHTML = cardsHTML(p.cards, ck, ce.dataset.key || ''); ce.dataset.key = ck; }
    ce.classList.toggle('busted', p.status === 'bust');
    totalBadge(el.querySelector('.bs-total'), p.cards, { done: p.done });
    const be = el.querySelector('.bs-bet');
    be.innerHTML = p.bet > 0 ? `<i class="chip-ico"></i>${fmt(p.bet)}${p.doubled ? '<small>×2</small>' : ''}` : '';
    be.classList.toggle('on', p.bet > 0);
  }
}

function tickTimers() {
  const g = S.game;
  for (const el of $('bj-seats').querySelectorAll('.bj-seat')) {
    const p = byId(el.dataset.id);
    const on = g.state === 'play' && !p.bot && p.bet > 0 && !p.done;
    el.querySelector('.ps-timer i').style.width = on ? `${Math.max(0, p.t / g.turnTime) * 100}%` : '0%';
  }
  if (g.state === 'bet') $('bj-timer').textContent = `下注倒數 ${Math.max(0, Math.ceil(g.timer))} 秒`;
}

let statusAt = 0;
function sendStatus(now, force) {
  if (!force && now - statusAt < 1000) return;
  statusAt = now;
  const g = S.game;
  const dv = g.dealerValue();
  for (const p of g.players) {
    if (p.bot) continue;
    const v = handValue(p.cards);
    const canAct = g.state === 'play' && p.bet > 0 && !p.done;
    room.sendTo(p.id, {
      t: 'st', g: 'blackjack', ph: g.state, rd: g.round, R: g.rounds, chips: p.chips, bet: p.bet, cards: p.cards,
      tot: p.cards.length ? v.total : 0, soft: v.soft && v.total < 21 ? 1 : 0, status: p.status, out: p.out ? 1 : 0,
      dc: g.hidden ? g.dealer.slice(0, 1) : g.dealer, dh: g.hidden && g.dealer.length > 1 ? 1 : 0, dt: g.dealer.length ? dv.total : 0,
      my: canAct ? 1 : 0, dbl: canAct && p.cards.length === 2 && p.chips >= p.bet * 2 ? 1 : 0,
      tl: Math.max(0, Math.ceil(g.state === 'bet' ? g.timer : p.t)), min: g.betBounds(p).min, last: p.lastBet,
      res: g.state === 'settle' ? p.result : null, net: p.net, up: g.dealer.length ? cardValue(g.up) : 0,
    });
  }
}

runLoop({
  active: () => S.phase === 'play' && S.game,
  step: (dt) => { if (!boss.busy) S.game.step(dt); },   // 老闆在旁邊時大家都停手（不會因此超時）
  frame: (dt, now) => {
    for (const q of S.game.players) if (q.out && boss.has(q.id)) boss.remove(q.id);   // 出局的人不用再躲
    boss.tick(dt, { paused: !['bet', 'play'].includes(S.game.state) });
    handleEvents();
    if (dirty) { render(); sendStatus(now, true); dirty = false; }
    else sendStatus(now, false);
    tickTimers();
  },
});

// 測試用
window.__bj = { get game() { return S.game; } };
