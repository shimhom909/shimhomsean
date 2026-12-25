import { lvRange } from './botlevel.js';
// 德州撲克（無限注）：每人兩張只有自己手機看得到的底牌，桌上五張公牌，用七張裡最好的五張比大小。
// 流程：盲注 → 發底牌 → 翻牌前下注 → 翻牌（3 張）→ 下注 → 轉牌（第 4 張）→ 下注 → 河牌（第 5 張）→ 下注 → 攤牌。
// 動作：棄牌、過牌、跟注、加注（至少加上一次加注的量）、全下；有人全下時自動分邊池。
// 盲注每幾手升一級；打完設定的手數（或只剩一個人有籌碼）結束，籌碼最多的人贏。
// 純計算、不碰 DOM，主機畫面與 Node 測試共用。

export const POKER = {
  stack: 1000,
  // 盲注：每 levelEvery 手升一級
  blinds: [[10, 20], [15, 30], [25, 50], [40, 80], [60, 120], [100, 200], [150, 300], [250, 500], [400, 800]],
  levelEvery: 5,
  dealTime: 1.8,       // 發底牌的動畫
  streetPause: 1.2,    // 翻出新的公牌後停一下
  showdownTime: 6,     // 攤牌後停多久（每多一個邊池再多一點）
  foldWinTime: 3,      // 其他人都棄牌時停多久
  botThink: [1.1, 2.8],
};
export const HAND_OPTIONS = [12, 20, 30];
export const TURN_OPTIONS = [20, 30, 45];
export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export const SUITS = ['♠', '♥', '♦', '♣'];
export const CAT_NAMES = ['高牌', '一對', '兩對', '三條', '順子', '同花', '葫蘆', '四條', '同花順'];
export const STREETS = { preflop: '翻牌前', flop: '翻牌', turn: '轉牌', river: '河牌' };

export const rankOf = (c) => c % 13;
export const suitOf = (c) => (c / 13) | 0;
export const cardName = (c) => SUITS[suitOf(c)] + RANKS[rankOf(c)];
export const card = (r, s) => s * 13 + RANKS.indexOf(r);

// 五張連續的最大那張（A-2-3-4-5 算到 5）；沒有順子回傳 -1。has[r]：有沒有這個點數
function straightTop(has) {
  for (let top = 12; top >= 3; top--) {
    let ok = true;
    for (let k = 0; k < 5; k++) {
      const r = top - k;
      if (!has[r < 0 ? 12 : r]) { ok = false; break; }
    }
    if (ok) return top;
  }
  return -1;
}

function kickers(rc, skip, n) {
  const out = [];
  for (let r = 12; r >= 0 && out.length < n; r--) if (rc[r] > 0 && !skip.includes(r)) out.push(r);
  return out;
}

// 算出 5～7 張牌最好的牌型。score 越大越好（可以直接比）。
// detail=false 只回傳分數（電腦算勝率時用，比較快）
export function evaluate(cards, detail = true) {
  const rc = new Array(13).fill(0);
  const sc = [0, 0, 0, 0];
  for (const c of cards) { rc[c % 13]++; sc[(c / 13) | 0]++; }
  let fs = -1;
  for (let s = 0; s < 4; s++) if (sc[s] >= 5) fs = s;
  let cat = -1, ranks = null;
  let flushRanks = null;
  if (fs >= 0) {
    const has = new Array(13).fill(false);
    for (const c of cards) if (((c / 13) | 0) === fs) has[c % 13] = true;
    const top = straightTop(has);
    if (top >= 0) { cat = 8; ranks = [top]; }
    flushRanks = [];
    for (let r = 12; r >= 0 && flushRanks.length < 5; r--) if (has[r]) flushRanks.push(r);
  }
  if (cat < 0) {
    let quad = -1;
    const trips = [], pairs = [];
    for (let r = 12; r >= 0; r--) {
      if (rc[r] === 4) quad = r;
      else if (rc[r] === 3) trips.push(r);
      else if (rc[r] === 2) pairs.push(r);
    }
    if (quad >= 0) { cat = 7; ranks = [quad, ...kickers(rc, [quad], 1)]; }
    else if (trips.length && (trips.length > 1 || pairs.length)) { cat = 6; ranks = [trips[0], Math.max(trips[1] ?? -1, pairs[0] ?? -1)]; }
    else if (fs >= 0) { cat = 5; ranks = flushRanks; }
    else {
      const top = straightTop(rc.map((n) => n > 0));
      if (top >= 0) { cat = 4; ranks = [top]; }
      else if (trips.length) { cat = 3; ranks = [trips[0], ...kickers(rc, [trips[0]], 2)]; }
      else if (pairs.length >= 2) { cat = 2; ranks = [pairs[0], pairs[1], ...kickers(rc, [pairs[0], pairs[1]], 1)]; }
      else if (pairs.length === 1) { cat = 1; ranks = [pairs[0], ...kickers(rc, [pairs[0]], 3)]; }
      else { cat = 0; ranks = kickers(rc, [], 5); }
    }
  }
  let score = cat;
  for (let i = 0; i < 5; i++) score = score * 13 + (ranks[i] ?? 0);
  if (!detail) return score;
  return { score, cat, ranks, name: handName(cat, ranks), best: bestFive(cards, cat, ranks, fs) };
}

export function handName(cat, ranks) {
  const R = (i) => RANKS[ranks[i]];
  switch (cat) {
    case 8: return ranks[0] === 12 ? '皇家同花順' : `同花順（${ranks[0] === 3 ? 'A' : RANKS[ranks[0] - 4]}～${R(0)}）`;
    case 7: return `四條 ${R(0)}`;
    case 6: return `葫蘆（三張 ${R(0)}＋一對 ${R(1)}）`;
    case 5: return `同花（${R(0)} 最大）`;
    case 4: return `順子（${ranks[0] === 3 ? 'A' : RANKS[ranks[0] - 4]}～${R(0)}）`;
    case 3: return `三條 ${R(0)}`;
    case 2: return `兩對（${R(0)} 和 ${R(1)}）`;
    case 1: return `一對 ${R(0)}`;
    default: return `高牌 ${R(0)}`;
  }
}

// 組成這個牌型的五張牌（攤牌時亮起來）
function bestFive(cards, cat, ranks, fs) {
  const used = new Set();
  const take = (r, n, suit = -1) => {
    const out = [];
    for (const c of cards) {
      if (out.length >= n) break;
      if (used.has(c) || c % 13 !== r || (suit >= 0 && ((c / 13) | 0) !== suit)) continue;
      used.add(c); out.push(c);
    }
    return out;
  };
  const run = (top, suit = -1) => {
    const out = [];
    for (let k = 0; k < 5; k++) { const r = top - k; out.push(...take(r < 0 ? 12 : r, 1, suit)); }
    return out;
  };
  switch (cat) {
    case 8: return run(ranks[0], fs);
    case 7: return [...take(ranks[0], 4), ...take(ranks[1], 1)];
    case 6: return [...take(ranks[0], 3), ...take(ranks[1], 2)];
    case 5: return ranks.flatMap((r) => take(r, 1, fs));
    case 4: return run(ranks[0]);
    case 3: return [...take(ranks[0], 3), ...take(ranks[1], 1), ...take(ranks[2], 1)];
    case 2: return [...take(ranks[0], 2), ...take(ranks[1], 2), ...take(ranks[2], 1)];
    case 1: return [...take(ranks[0], 2), ...ranks.slice(1).flatMap((r) => take(r, 1))];
    default: return ranks.flatMap((r) => take(r, 1));
  }
}

// 翻牌前兩張底牌的說明（新手提示）
export function holeName(hole) {
  const [a, b] = [...hole].sort((x, y) => rankOf(y) - rankOf(x));
  if (rankOf(a) === rankOf(b)) return `口袋對子 ${RANKS[rankOf(a)]}`;
  return `${RANKS[rankOf(a)]} ${RANKS[rankOf(b)]}${suitOf(a) === suitOf(b) ? '（同花色）' : ''}`;
}

// 蒙地卡羅估勝率：隨機發完剩下的牌很多次，看贏幾次（平手照人數分）
export function equity(hole, board, opponents, iters = 200, rand = Math.random) {
  if (opponents <= 0) return 1;
  const known = new Set([...hole, ...board]);
  const deck = [];
  for (let c = 0; c < 52; c++) if (!known.has(c)) deck.push(c);
  const needBoard = 5 - board.length;
  const need = needBoard + opponents * 2;
  let win = 0;
  const full = new Array(7);
  for (let it = 0; it < iters; it++) {
    // 部分洗牌：只洗需要的張數
    for (let i = 0; i < need; i++) {
      const j = i + Math.floor(rand() * (deck.length - i));
      const t = deck[i]; deck[i] = deck[j]; deck[j] = t;
    }
    const b = board.concat(deck.slice(0, needBoard));
    full[0] = hole[0]; full[1] = hole[1];
    for (let i = 0; i < 5; i++) full[2 + i] = b[i];
    const mine = evaluate(full, false);
    let best = -1, ties = 0;
    for (let o = 0; o < opponents; o++) {
      full[0] = deck[needBoard + o * 2]; full[1] = deck[needBoard + o * 2 + 1];
      const s = evaluate(full, false);
      if (s > best) { best = s; ties = 0; }
      if (s === best) ties++;
    }
    if (mine > best) win += 1;
    else if (mine === best) win += 1 / (ties + 1);
  }
  return win / iters;
}

export class PokerGame {
  // entries: [{ id, name, color, chara, bot }]
  constructor(entries, { rand = Math.random, hands = 20, turnTime = 30, stack = POKER.stack, botAct = pokerBot, hints = true } = {}) {
    this.rand = rand;
    this.hands = hands;
    this.turnTime = turnTime;
    this.botAct = botAct;
    this.hints = hints;
    this.hand = 0;
    this.events = [];
    this.bustSeq = 0;
    this.players = entries.map((e) => ({
      id: e.id, name: e.name, color: e.color, chara: e.chara, bot: !!e.bot, lv: e.lv,
      chips: stack, hole: [], folded: false, allin: false, out: false, bet: 0, total: 0,
      acted: false, locked: false, last: null, shown: false, won: 0, eval: null,
      handsWon: 0, biggest: 0, timeouts: 0, bustAt: 0, raises: 0, brain: null,
    }));
    this.dealer = null;
    this.board = [];
    this.result = null;
    this.state = 'idle';
    this.startHand();
  }

  get pot() { return this.players.reduce((s, p) => s + p.total, 0); }
  get current() { return this.turn == null ? null : this.players[this.turn]; }
  live() { return this.players.filter((p) => !p.out && !p.folded); }
  canAct() { return this.players.filter((p) => !p.out && !p.folded && !p.allin); }

  // 從 from 的下一個座位開始找（inclusive=true 從 from 自己開始）
  seatFrom(from, pred, inclusive = false) {
    const n = this.players.length;
    for (let k = inclusive ? 0 : 1; k <= n; k++) {
      const i = (from + k + n) % n;
      if (pred(this.players[i])) return i;
    }
    return -1;
  }

  startHand() {
    const alive = this.players.filter((p) => p.chips > 0);
    if (this.hand >= this.hands || alive.length <= 1) { this.end(); return; }
    this.hand++;
    const prevLevel = this.level;
    this.level = Math.min(POKER.blinds.length - 1, Math.floor((this.hand - 1) / POKER.levelEvery));
    [this.sb, this.bb] = POKER.blinds[this.level];
    if (prevLevel !== undefined && this.level !== prevLevel) this.events.push({ type: 'level', sb: this.sb, bb: this.bb });
    for (const p of this.players) {
      Object.assign(p, { hole: [], folded: p.chips <= 0, out: p.chips <= 0, allin: false, bet: 0, total: 0, acted: false, locked: false, last: null, shown: false, won: 0, eval: null, raises: 0 });
    }
    this.dealer = this.dealer == null ? this.players.indexOf(alive[Math.floor(this.rand() * alive.length)]) : this.seatFrom(this.dealer, (q) => !q.out);
    // 洗牌、發底牌（從莊家左手邊開始，一人一張發兩輪）
    this.deck = Array.from({ length: 52 }, (_, i) => i);
    for (let i = 51; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]]; }
    for (let k = 0; k < 2; k++) {
      let s = this.dealer;
      for (let n = 0; n < alive.length; n++) {
        s = this.seatFrom(s, (q) => !q.out);
        this.players[s].hole.push(this.deck.pop());
      }
    }
    this.board = [];
    this.street = 'preflop';
    this.result = null;
    // 盲注（兩個人時莊家放小盲、翻牌前先說話）
    const heads = alive.length === 2;
    this.sbSeat = heads ? this.dealer : this.seatFrom(this.dealer, (q) => !q.out);
    this.bbSeat = this.seatFrom(this.sbSeat, (q) => !q.out);
    this.post(this.players[this.sbSeat], this.sb, 'sb');
    this.post(this.players[this.bbSeat], this.bb, 'bb');
    this.currentBet = this.bb;
    this.lastRaise = this.bb;
    this.firstSeat = heads ? this.sbSeat : this.seatFrom(this.bbSeat, (q) => !q.out);
    this.turn = null;
    this.state = 'deal';
    this.timer = POKER.dealTime;
    this.events.push({ type: 'hand', n: this.hand, dealer: this.players[this.dealer].id, sb: this.sb, bb: this.bb });
  }

  post(p, amt, kind) {
    const pay = Math.min(amt, p.chips);
    this.pay(p, pay);
    p.last = { a: kind, amt: pay };
  }

  pay(p, amt) {
    amt = Math.max(0, Math.min(amt, p.chips));
    p.chips -= amt;
    p.bet += amt;
    p.total += amt;
    if (p.chips === 0) p.allin = true;
  }

  step(dt) {
    if (this.state === 'done' || this.state === 'idle') return;
    this.timer -= dt;
    if (this.state === 'deal') {
      if (this.timer <= 0) this.beginBetting(this.firstSeat);
    } else if (this.state === 'street') {
      if (this.timer <= 0) this.beginBetting(this.seatFrom(this.dealer, () => true));
    } else if (this.state === 'bet') {
      const p = this.current;
      if (p.bot) {
        this.think -= dt;
        if (this.think <= 0) this.act(p.id, this.botAct(this, p));
      } else if (this.timer <= 0) {
        p.timeouts++;
        this.act(p.id, { a: this.currentBet > p.bet ? 'fold' : 'check' }, true);
      }
    } else if (this.state === 'showdown' || this.state === 'win') {
      if (this.timer <= 0) this.endHand();
    }
  }

  // 一條街的下注開始：還能動作的人都要說話；只剩一個（或沒有）人能動作就直接發下一張
  beginBetting(fromSeat) {
    const can = this.canAct();
    this.needToAct = new Set(can.map((p) => p.id));
    const solo = can.length === 1 && can[0].bet >= this.currentBet;
    if (!can.length || solo || this.live().length <= 1) { this.endStreet(); return; }
    this.turn = this.seatFrom(fromSeat, (q) => this.needToAct.has(q.id), true);
    this.startTurn();
  }

  startTurn() {
    this.state = 'bet';
    this.timer = this.turnTime;
    const p = this.current;
    this.think = p.bot ? POKER.botThink[0] + this.rand() * (POKER.botThink[1] - POKER.botThink[0]) : 0;
    this.events.push({ type: 'turn', id: p.id });
  }

  toCall(p) { return Math.max(0, this.currentBet - p.bet); }

  // 可以加注到多少（「加注到」的總額）；不能加注回傳 null
  raiseBounds(p) {
    if (p.locked || p.allin || p.folded) return null;
    const max = p.bet + p.chips;
    if (max <= this.currentBet) return null;
    const others = this.players.filter((q) => q !== p && !q.out && !q.folded && !q.allin);
    if (!others.length) return null;       // 其他人都全下了，加注沒意義
    const min = this.currentBet === 0 ? this.bb : this.currentBet + this.lastRaise;
    return { min: Math.min(min, max), max };
  }

  // 動作：{ a: 'fold' | 'check' | 'call' | 'raise' | 'allin', amt（加注到多少）}。回傳錯誤訊息（成功是 null）
  act(id, m, auto = false) {
    if (this.state !== 'bet') return '現在不能下注';
    const p = this.current;
    if (!p || p.id !== id) return '還沒輪到你';
    const a = m && m.a;
    const toCall = this.toCall(p);
    const before = this.currentBet;
    if (a === 'fold') {
      p.folded = true;
      p.last = { a: 'fold' };
    } else if (a === 'check' || (a === 'call' && toCall === 0)) {
      if (toCall > 0) return '有人下注了，要跟注或棄牌';
      p.last = { a: 'check' };
    } else if (a === 'call') {
      this.pay(p, toCall);
      p.last = { a: p.allin ? 'allin' : 'call', amt: p.bet };
    } else if (a === 'raise' || a === 'allin') {
      const b = this.raiseBounds(p);
      let to = a === 'allin' ? p.bet + p.chips : Math.round(+m.amt || 0);
      if (a === 'allin' && to <= this.currentBet) {
        // 全下的錢不夠跟：算跟注
        this.pay(p, p.chips);
        p.last = { a: 'allin', amt: p.bet };
      } else {
        if (!b) return toCall > 0 ? '現在只能跟注或棄牌' : '現在不能加注';
        to = Math.max(b.min, Math.min(b.max, to));
        const size = to - this.currentBet;
        const full = size >= this.lastRaise;
        this.pay(p, to - p.bet);
        for (const q of this.canAct()) {
          if (q === p) continue;
          if (full) q.locked = false;
          else if (q.acted) q.locked = true;
          this.needToAct.add(q.id);
        }
        if (full) this.lastRaise = size;
        this.currentBet = to;
        p.raises++;
        p.last = { a: p.allin ? 'allin' : before === 0 ? 'bet' : 'raise', amt: to };
      }
    } else return '看不懂的動作';
    p.acted = true;
    this.needToAct.delete(p.id);
    this.events.push({ type: 'action', id: p.id, a: p.last.a, amt: p.last.amt || 0, auto, toCall });
    const live = this.live();
    if (live.length === 1) { this.foldWin(live[0]); return null; }
    if (!this.needToAct.size) { this.endStreet(); return null; }
    this.turn = this.seatFrom(this.turn, (q) => this.needToAct.has(q.id));
    this.startTurn();
    return null;
  }

  endStreet() {
    for (const p of this.players) { p.bet = 0; p.acted = false; p.locked = false; p.raises = 0; }
    this.currentBet = 0;
    this.lastRaise = this.bb;
    this.turn = null;
    if (this.live().length <= 1) { this.foldWin(this.live()[0]); return; }
    if (this.street === 'river') { this.showdown(); return; }
    const next = { preflop: 'flop', flop: 'turn', turn: 'river' }[this.street];
    this.deck.pop();                                  // 燒一張
    const n = next === 'flop' ? 3 : 1;
    for (let i = 0; i < n; i++) this.board.push(this.deck.pop());
    this.street = next;
    this.state = 'street';
    this.timer = POKER.streetPause;
    // 都全下了：一張一張翻慢一點，比較刺激
    if (this.canAct().length <= 1) this.timer += 0.8;
    this.events.push({ type: 'street', street: next, board: [...this.board] });
  }

  foldWin(w) {
    const pot = this.pot;
    for (const p of this.players) p.total = 0;
    w.chips += pot;
    w.won = pot;
    w.handsWon++;
    w.biggest = Math.max(w.biggest, pot);
    this.result = { fold: true, pots: [{ amount: pot, winners: [w.id], name: '' }] };
    this.turn = null;
    this.state = 'win';
    this.timer = POKER.foldWinTime;
    this.events.push({ type: 'win', id: w.id, amount: pot });
  }

  // 邊池：照每個人這手投入的金額一層一層切
  buildPots() {
    const rem = new Map(this.players.map((p) => [p.id, p.total]));
    const pots = [];
    for (;;) {
      const live = this.players.filter((p) => !p.folded && !p.out && rem.get(p.id) > 0);
      if (!live.length) break;
      const level = Math.min(...live.map((p) => rem.get(p.id)));
      let amount = 0;
      for (const p of this.players) {
        const take = Math.min(rem.get(p.id), level);
        amount += take;
        rem.set(p.id, rem.get(p.id) - take);
      }
      pots.push({ amount, eligible: live.map((p) => p.id) });
    }
    // 棄牌的人多投的錢（沒人能跟到的部分）併進最後一個池
    const left = [...rem.values()].reduce((s, v) => s + v, 0);
    if (left && pots.length) pots[pots.length - 1].amount += left;
    return pots;
  }

  showdown() {
    const live = this.live();
    for (const p of live) { p.eval = evaluate([...p.hole, ...this.board]); p.shown = true; }
    const pots = this.buildPots();
    const out = [];
    for (const pot of pots) {
      const el = pot.eligible.map((id) => this.players.find((p) => p.id === id));
      const best = Math.max(...el.map((p) => p.eval.score));
      // 平分：零頭給莊家左手邊最近的贏家
      const winners = el.filter((p) => p.eval.score === best)
        .sort((a, b) => this.seatDist(a) - this.seatDist(b));
      const share = Math.floor(pot.amount / winners.length);
      let extra = pot.amount - share * winners.length;
      for (const w of winners) {
        const amt = share + (extra > 0 ? 1 : 0);
        if (extra > 0) extra--;
        w.chips += amt;
        w.won += amt;
      }
      out.push({ amount: pot.amount, winners: winners.map((w) => w.id), name: winners[0].eval.name, cat: winners[0].eval.cat, best: winners[0].eval.best, split: winners.length > 1 });
    }
    for (const p of live) if (p.won > 0) { p.handsWon++; p.biggest = Math.max(p.biggest, p.won); }
    for (const p of this.players) p.total = 0;
    this.result = { fold: false, pots: out };
    this.turn = null;
    this.state = 'showdown';
    this.timer = POKER.showdownTime + (out.length - 1) * 1.5;
    this.events.push({ type: 'showdown', pots: out });
  }

  seatDist(p) {
    const n = this.players.length;
    return (this.players.indexOf(p) - this.dealer + n - 1) % n;
  }

  endHand() {
    for (const p of this.players) {
      if (!p.out && p.chips <= 0) {
        p.out = true;
        p.bustAt = ++this.bustSeq;
        this.events.push({ type: 'bust', id: p.id });
      }
    }
    this.startHand();
  }

  end() {
    this.state = 'done';
    this.turn = null;
    this.events.push({ type: 'done' });
  }

  // 名次：還有籌碼的照籌碼多寡；輸光的照誰撐得比較久
  standings() {
    return [...this.players].sort((a, b) => (a.out ? 1 : 0) - (b.out ? 1 : 0) || b.chips - a.chips || b.bustAt - a.bustAt);
  }

  results() {
    let place = 0, prev = null;
    return this.standings().map((p, i) => {
      if (!prev || p.chips !== prev.chips || p.out !== prev.out || (p.out && p.bustAt !== prev.bustAt)) place = i + 1;
      prev = p;
      return { id: p.id, name: p.name, color: p.color, chara: p.chara, bot: p.bot, chips: p.chips, handsWon: p.handsWon, biggest: p.biggest, out: p.out, place };
    });
  }

  drainEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  finish() {
    if (this.state === 'done') return;
    // 提早結束：這一手桌上的籌碼退回給下注的人
    for (const p of this.players) { p.chips += p.total; p.total = 0; p.bet = 0; }
    this.end();
  }
}

// ── 電腦玩家 ─────────────────────────────────────────
// 用蒙地卡羅估勝率，跟「底池賠率」比：划算就跟、很強就加注、偶爾詐唬；每個電腦個性不太一樣。
export function pokerBot(g, p) {
  // noise：電腦對自己牌力的誤判程度（不然勝率算得太準，很難贏）
  const br = (p.brain = p.brain || { agg: 0.3 + g.rand() * 0.6, loose: 0.3 + g.rand() * 0.5, bluff: 0.03 + g.rand() * 0.09, noise: lvRange(p, [[0.15, 0.3], [0.08, 0.2], [0, 0.06]], g.rand) });
  const opps = g.live().length - 1;
  const eq0 = equity(p.hole, g.board, opps, g.board.length ? 160 : 120, g.rand);
  const eq = Math.max(0.01, Math.min(0.99, eq0 + (g.rand() - 0.5) * 2 * br.noise));
  const rel = eq * (opps + 1);                       // 1＝跟平均一樣，越大越強
  const toCall = g.toCall(p);
  const pot = g.pot;
  const b = g.raiseBounds(p);
  const r = g.rand();
  const raiseTo = (frac) => {
    let to = g.currentBet + Math.max(g.lastRaise, Math.round(pot * frac / g.bb) * g.bb);
    to = Math.max(b.min, Math.min(b.max, to));
    if (to > b.max * 0.65) to = b.max;               // 快要全下了就乾脆全下
    return { a: 'raise', amt: to };
  };
  if (toCall === 0) {
    if (b && p.raises < 2 && (rel > 1.3 + (1 - br.agg) * 0.35 || (g.board.length >= 3 && r < br.bluff * 2))) {
      if (rel > 2.3 && g.rand() < 0.25) return { a: 'allin' };
      return raiseTo(0.45 + g.rand() * 0.4);
    }
    return { a: 'check' };
  }
  const odds = toCall / (pot + toCall);
  const cheap = toCall <= g.bb && g.rand() < br.loose * 0.6;
  if (eq < odds * (1.0 + (1 - br.loose) * 0.5) && !cheap) {
    // 偶爾反過來詐唬加注
    if (b && p.raises < 1 && r < br.bluff * 0.5 && toCall < p.chips * 0.25) return raiseTo(0.8);
    return { a: 'fold' };
  }
  if (b && p.raises < 2 && rel > 1.75 + (1 - br.agg) * 0.35 && g.rand() < br.agg) return raiseTo(0.6 + g.rand() * 0.4);
  return { a: 'call' };
}
