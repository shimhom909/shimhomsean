// 21 點（Blackjack）：大家一起跟電腦莊家比，不是互相比。
// 流程：下注 → 發牌（每人兩張明牌；莊家一明一暗）→ 大家同時決定要牌／停牌／加倍 → 莊家翻暗牌、補到 17 點以上 → 結算。
// 點數：2～10 照牌面，J、Q、K 算 10，A 算 11 或 1（看哪個不會爆）。超過 21 點＝爆牌，直接輸。
// 頭兩張就 21 點（A＋10 點牌）是「黑傑克」，贏了賠 1.5 倍。和莊家同點數＝平手退回賭注。
// 莊家規則固定：16 點以下一定要牌，17 點以上（含軟 17）停牌。莊家明牌是 A 或 10 點時會先偷看暗牌，是黑傑克就直接開牌。
// 為了好上手，這裡沒有分牌和保險。打完設定的局數（或大家都輸光）結束，籌碼最多的人贏。
// 純計算、不碰 DOM，主機畫面與 Node 測試共用。

import { lvOf } from './botlevel.js';

export const BJ = {
  stack: 1000,
  minBet: 50,
  bets: [50, 100, 200, 500],   // 手機上的下注按鈕（另外還有「全下」）
  decks: 4,                    // 牌靴裡幾副牌；剩不到一副就重洗
  betTime: 15,                 // 下注時間（秒），時間到沒下的人自動下最低注
  dealTime: 1.8,               // 發牌動畫
  dealerStep: 0.9,             // 莊家每翻／補一張停多久
  settleTime: 5,               // 結算後停多久
  dealerStand: 17,
  botThink: [0.7, 1.8],
};
export const ROUND_OPTIONS = [8, 12, 16];
export const TURN_OPTIONS = [15, 25, 40];

// 牌用 0～51 表示，和德州撲克共用（點數 c % 13：0＝2 … 8＝10、9＝J、10＝Q、11＝K、12＝A）
export function cardValue(c) {
  const r = c % 13;
  return r === 12 ? 11 : r >= 8 ? 10 : r + 2;
}

// 一手牌的點數：A 先算 11，爆了再一張一張改成 1。soft＝還有 A 當 11 用
export function handValue(cards) {
  let total = 0, aces = 0;
  for (const c of cards) { const v = cardValue(c); total += v; if (v === 11) aces++; }
  while (total > 21 && aces) { total -= 10; aces--; }
  return { total, soft: aces > 0, bj: cards.length === 2 && total === 21, bust: total > 21 };
}

export const OUTCOME = { bj: '黑傑克！', win: '贏', push: '平手', lose: '輸', bust: '爆牌' };

export class BlackjackGame {
  // entries: [{ id, name, color, chara, bot, lv }]
  constructor(entries, { rand = Math.random, rounds = 12, turnTime = 25, stack = BJ.stack, botAct = bjBot, botBet = bjBotBet } = {}) {
    this.rand = rand;
    this.rounds = rounds;
    this.turnTime = turnTime;
    this.botAct = botAct;
    this.botBet = botBet;
    this.round = 0;
    this.events = [];
    this.bustSeq = 0;
    this.players = entries.map((e) => ({
      id: e.id, name: e.name, color: e.color, chara: e.chara, bot: !!e.bot, lv: e.lv,
      chips: stack, bet: 0, cards: [], done: false, status: '', doubled: false, out: false,
      result: null, net: 0, t: 0, think: 0, lastBet: BJ.minBet,
      wins: 0, bjs: 0, biggest: 0, timeouts: 0, bustAt: 0, brain: null,
    }));
    this.dealer = [];
    this.hidden = true;           // 莊家的暗牌還沒翻
    this.shoe = [];
    this.state = 'idle';
    this.timer = 0;
    this.startRound();
  }

  live() { return this.players.filter((p) => !p.out); }
  inHand() { return this.players.filter((p) => !p.out && p.bet > 0); }
  dealerValue() { return handValue(this.hidden ? this.dealer.slice(0, 1) : this.dealer); }
  get up() { return this.dealer[0]; }

  shuffle() {
    const n = 52 * BJ.decks;
    this.shoe = Array.from({ length: n }, (_, i) => i % 52);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [this.shoe[i], this.shoe[j]] = [this.shoe[j], this.shoe[i]]; }
    this.events.push({ type: 'shuffle' });
  }
  draw() {
    if (!this.shoe.length) this.shuffle();
    return this.shoe.pop();
  }

  startRound() {
    if (this.round >= this.rounds || !this.live().length) { this.end(); return; }
    this.round++;
    if (this.shoe.length < 52) this.shuffle();
    for (const p of this.players) {
      Object.assign(p, { bet: 0, cards: [], done: false, status: '', doubled: false, result: null, net: 0, t: 0 });
      if (p.bot && !p.out) p.think = BJ.botThink[0] + this.rand() * 1.5;
    }
    this.dealer = [];
    this.hidden = true;
    this.state = 'bet';
    this.timer = BJ.betTime;
    this.events.push({ type: 'round', n: this.round });
  }

  // 下注上限＝身上的籌碼；不到最低注就只能全下
  betBounds(p) {
    return { min: Math.min(BJ.minBet, p.chips), max: p.chips };
  }

  // 玩家的動作：{ a: 'bet', amt } / { a: 'hit' } / { a: 'stand' } / { a: 'double' }。回傳錯誤訊息（沒錯回傳 null）
  act(id, m, auto = false) {
    const p = this.players.find((q) => q.id === id);
    if (!p || p.out) return '你已經出局了';
    if (m.a === 'bet') {
      if (this.state !== 'bet') return '現在不能下注';
      const { min, max } = this.betBounds(p);
      const amt = Math.round(Number(m.amt));
      if (!Number.isFinite(amt) || amt < min || amt > max) return `下注要在 ${min}～${max} 之間`;
      p.bet = amt;
      p.lastBet = amt;
      this.events.push({ type: 'bet', id: p.id, amt, auto });
      if (this.live().every((q) => q.bet > 0)) this.deal();
      return null;
    }
    if (this.state !== 'play') return '現在不能動作';
    if (p.done || !p.bet) return '你這一局已經結束了';
    if (m.a === 'hit') {
      p.cards.push(this.draw());
      p.t = this.turnTime;
      this.events.push({ type: 'act', id: p.id, a: 'hit', c: p.cards[p.cards.length - 1] });
      const v = handValue(p.cards);
      if (v.bust) this.closeHand(p, 'bust');
      else if (v.total === 21) this.closeHand(p, 'stand');
    } else if (m.a === 'stand') {
      this.events.push({ type: 'act', id: p.id, a: 'stand', auto });
      this.closeHand(p, 'stand');
    } else if (m.a === 'double') {
      if (p.cards.length !== 2) return '只有頭兩張牌可以加倍';
      if (p.chips < p.bet * 2) return '籌碼不夠加倍';
      p.bet *= 2;
      p.doubled = true;
      p.cards.push(this.draw());
      this.events.push({ type: 'act', id: p.id, a: 'double', c: p.cards[2] });
      this.closeHand(p, handValue(p.cards).bust ? 'bust' : 'double');
    } else return '不認識的動作';
    if (this.inHand().every((q) => q.done)) this.dealerTurn();
    return null;
  }

  closeHand(p, status) {
    p.done = true;
    p.status = status;
    if (status === 'bust') this.events.push({ type: 'bust', id: p.id });
  }

  // 發牌：從第一位開始每人一張，莊家一張；再一輪（莊家第二張蓋著）
  deal() {
    for (const p of this.live()) if (!p.bet) { p.bet = Math.min(p.lastBet, p.chips) || p.chips; }
    for (let k = 0; k < 2; k++) {
      for (const p of this.inHand()) p.cards.push(this.draw());
      this.dealer.push(this.draw());
    }
    this.state = 'deal';
    this.timer = BJ.dealTime;
    this.events.push({ type: 'deal' });
  }

  afterDeal() {
    for (const p of this.inHand()) {
      if (handValue(p.cards).bj) { this.closeHand(p, 'bj'); this.events.push({ type: 'bj', id: p.id }); }
    }
    // 莊家明牌是 A 或 10 點：先偷看，是黑傑克就直接開牌結算
    if (cardValue(this.up) >= 10 && handValue(this.dealer).bj) {
      this.events.push({ type: 'peek', bj: true });
      this.hidden = false;
      this.settle();
      return;
    }
    if (this.inHand().every((q) => q.done)) { this.dealerTurn(); return; }
    this.state = 'play';
    for (const p of this.inHand()) {
      p.t = this.turnTime;
      if (p.bot) p.think = this.thinkTime();
    }
    this.events.push({ type: 'play' });
  }

  thinkTime() { return BJ.botThink[0] + this.rand() * (BJ.botThink[1] - BJ.botThink[0]); }

  dealerTurn() {
    this.state = 'dealer';
    this.timer = BJ.dealerStep;
    this.hidden = false;
    this.events.push({ type: 'reveal', c: this.dealer[1], total: handValue(this.dealer).total });
  }

  // 莊家每一步：還有人沒爆、而且點數不到 17 就補一張
  dealerStep() {
    const v = handValue(this.dealer);
    const anyAlive = this.inHand().some((p) => p.status !== 'bust' && p.status !== 'bj');
    if (anyAlive && v.total < BJ.dealerStand) {
      this.dealer.push(this.draw());
      const nv = handValue(this.dealer);
      this.events.push({ type: 'dealerHit', c: this.dealer[this.dealer.length - 1], total: nv.total, bust: nv.bust });
      this.timer = BJ.dealerStep;
      return;
    }
    this.settle();
  }

  settle() {
    const d = handValue(this.dealer);
    const list = [];
    for (const p of this.inHand()) {
      const v = handValue(p.cards);
      let r;
      if (v.bust) r = 'bust';
      else if (v.bj && !d.bj) r = 'bj';
      else if (d.bj && !v.bj) r = 'lose';
      else if (d.bust || v.total > d.total) r = 'win';
      else if (v.total === d.total) r = 'push';
      else r = 'lose';
      const net = r === 'bj' ? Math.floor(p.bet * 1.5) : r === 'win' ? p.bet : r === 'push' ? 0 : -p.bet;
      p.chips += net;
      p.net = net;
      p.result = r;
      if (net > 0) { p.wins++; p.biggest = Math.max(p.biggest, net); }
      if (r === 'bj') p.bjs++;
      list.push({ id: p.id, r, net, total: v.total });
    }
    this.state = 'settle';
    this.timer = BJ.settleTime;
    this.events.push({ type: 'settle', dealer: d.total, dbust: d.bust, dbj: d.bj, list });
  }

  endRound() {
    for (const p of this.players) {
      if (!p.out && p.chips <= 0) {
        p.out = true;
        p.bustAt = ++this.bustSeq;
        this.events.push({ type: 'broke', id: p.id });
      }
      p.bet = 0;
    }
    this.startRound();
  }

  step(dt) {
    if (this.state === 'done' || this.state === 'idle') return;
    this.timer -= dt;
    if (this.state === 'bet') {
      for (const p of this.live()) {
        if (!p.bot || p.bet) continue;
        p.think -= dt;
        if (p.think <= 0) this.act(p.id, { a: 'bet', amt: this.botBet(this, p) });
        if (this.state !== 'bet') return;
      }
      if (this.timer <= 0) {
        for (const p of this.live()) if (!p.bet) { if (!p.bot) p.timeouts++; this.act(p.id, { a: 'bet', amt: Math.max(this.betBounds(p).min, Math.min(p.lastBet, p.chips)) }, true); }
      }
    } else if (this.state === 'deal') {
      if (this.timer <= 0) this.afterDeal();
    } else if (this.state === 'play') {
      for (const p of this.inHand()) {
        if (p.done) continue;
        if (p.bot) {
          p.think -= dt;
          if (p.think <= 0) { p.think = this.thinkTime() * 0.7; this.act(p.id, { a: this.botAct(this, p) }); }
        } else {
          p.t -= dt;
          if (p.t <= 0) { p.timeouts++; this.act(p.id, { a: 'stand' }, true); }
        }
        if (this.state !== 'play') return;
      }
    } else if (this.state === 'dealer') {
      if (this.timer <= 0) this.dealerStep();
    } else if (this.state === 'settle') {
      if (this.timer <= 0) this.endRound();
    }
  }

  end() {
    this.state = 'done';
    this.events.push({ type: 'done' });
  }

  // 提早結束：桌上還沒結算的賭注不算
  finish() {
    if (this.state === 'done') return;
    for (const p of this.players) p.bet = 0;
    this.end();
  }

  standings() {
    return [...this.players].sort((a, b) => (a.out ? 1 : 0) - (b.out ? 1 : 0) || b.chips - a.chips || b.bustAt - a.bustAt);
  }

  results() {
    let place = 0, prev = null;
    return this.standings().map((p, i) => {
      if (!prev || p.chips !== prev.chips || p.out !== prev.out || (p.out && p.bustAt !== prev.bustAt)) place = i + 1;
      prev = p;
      return { id: p.id, name: p.name, color: p.color, chara: p.chara, bot: p.bot, chips: p.chips, wins: p.wins, bjs: p.bjs, biggest: p.biggest, out: p.out, place };
    });
  }

  drainEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }
}

// ── 基本策略（沒有分牌）──────────────────────────────
// total／soft：自己的點數；up：莊家明牌的點數（A＝11）；canDouble：頭兩張而且籌碼夠
export function basicMove(total, soft, up, canDouble) {
  const dbl = (ok, fallback = 'hit') => (ok && canDouble ? 'double' : fallback);
  if (soft) {
    if (total >= 19) return 'stand';
    if (total === 18) return up >= 3 && up <= 6 ? dbl(true, 'stand') : up <= 8 ? 'stand' : 'hit';
    if (total === 17) return dbl(up >= 3 && up <= 6);
    if (total >= 15) return dbl(up >= 4 && up <= 6);
    return dbl(up >= 5 && up <= 6);
  }
  if (total >= 17) return 'stand';
  if (total >= 13) return up <= 6 ? 'stand' : 'hit';
  if (total === 12) return up >= 4 && up <= 6 ? 'stand' : 'hit';
  if (total === 11) return dbl(up <= 10);
  if (total === 10) return dbl(up <= 9);
  if (total === 9) return dbl(up >= 3 && up <= 6);
  return 'hit';
}

// ── 電腦玩家 ─────────────────────────────────────────
// 高：照基本策略打，幾乎不出錯；中：大致照策略，偶爾手滑，只在 10、11 點加倍；
// 低：像新手一樣「不到 15 就要牌」，常常判斷錯，不太會加倍。
export function bjBot(g, p) {
  const v = handValue(p.cards);
  const up = cardValue(g.up);
  const canDouble = p.cards.length === 2 && p.chips >= p.bet * 2;
  const lv = lvOf(p);
  const br = (p.brain = p.brain || { cut: 14 + Math.floor(g.rand() * 3) });
  let a;
  if (lv === 0) a = v.total < br.cut ? 'hit' : 'stand';
  else {
    a = basicMove(v.total, v.soft, up, canDouble);
    if (lv === 1 && a === 'double' && (v.soft || v.total < 10)) a = v.soft && v.total >= 18 ? 'stand' : 'hit';
  }
  const slip = [0.15, 0.1, 0.02][lv];
  if (v.total < 20 && g.rand() < slip) a = a === 'hit' ? 'stand' : 'hit';
  if (a === 'double' && !canDouble) a = 'hit';
  if (v.total <= 8) a = a === 'double' ? a : 'hit';   // 不可能爆的牌誰都會要
  return a;
}

// 電腦下注：每台個性不同，大多下最低注的 1～4 倍；籌碼少時偶爾全下拚一把
export function bjBotBet(g, p) {
  const br = (p.brain = p.brain || {});
  if (br.mult === undefined) br.mult = 1 + Math.floor(g.rand() * 4);
  const { min, max } = g.betBounds(p);
  if (max <= BJ.minBet * 2 && g.rand() < 0.5) return max;
  const want = BJ.minBet * br.mult * (g.rand() < 0.2 ? 2 : 1);
  return Math.max(min, Math.min(max, want));
}
