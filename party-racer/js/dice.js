// 吹牛骰：每人 5 顆骰子，只有自己的手機看得到。輪流喊「全場至少有幾個幾點」，
// 下一個人要喊得更大，或是「抓！」開骰。喊的成立就是抓的人輸，不成立就是喊的人輸，輸的罰一杯。
// 1 點是萬用（可以當任何點數），但只要有人喊過 1 點，這一局 1 就不再萬用。
// 打完設定的局數，罰最少杯的人贏。
// 可以開「真心話大冒險」：每局輸的人開完骰後選一種，抽一張懲罰卡照做。
// 純計算、不碰 DOM，主機畫面與 Node 測試共用。

import { CARDS, PUNISH_KINDS } from './dice-cards.js';
import { byLv } from './botlevel.js';

export const DICE = {
  perPlayer: 5,
  rollTime: 2.2,       // 搖骰動畫
  revealTime: 7,       // 開骰後停多久
  botThink: [1.2, 2.6],// 電腦想多久（秒）
  pickTime: 9,         // 真心話大冒險：輸的人有幾秒可以選（時間到隨機）
  cardTime: 9,         // 抽到卡之後停多久（給他照做）
};
export const ROUND_OPTIONS = [5, 8, 12];
export const TURN_OPTIONS = [20, 30, 45];

// 點數大小：2 < 3 < 4 < 5 < 6 < 1
export const FACE_RANK = { 2: 0, 3: 1, 4: 2, 5: 3, 6: 4, 1: 5 };
export const FACES_BY_RANK = [2, 3, 4, 5, 6, 1];

export function bidHigher(a, b) {
  if (!b) return true;
  if (a.q !== b.q) return a.q > b.q;
  return FACE_RANK[a.f] > FACE_RANK[b.f];
}

// 數全場有幾個 f 點（wild：1 點算萬用）
export function countFace(dice, f, wild) {
  let n = 0;
  for (const d of dice) if (d === f || (wild && f !== 1 && d === 1)) n++;
  return n;
}

// 某個點數最少要喊幾個才比目前的喊價大
export function minQtyFor(f, bid, minFirst) {
  if (!bid) return minFirst;
  return FACE_RANK[f] > FACE_RANK[bid.f] ? bid.q : bid.q + 1;
}

// 骰子的 HTML（主機和手機共用）：3×3 格子，有點的格子亮起來；1 點和 4 點是紅的
const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
export function dieHTML(f, cls = '') {
  const on = new Set(PIPS[f] || []);
  let s = `<span class="die f${f}${cls ? ' ' + cls : ''}" aria-label="${f} 點">`;
  for (let i = 1; i <= 9; i++) s += on.has(i) ? '<i class="on"></i>' : '<i></i>';
  return s + '</span>';
}

const clampInt = (v, a, b) => Math.max(a, Math.min(b, Math.round(+v || 0)));

export class DiceGame {
  // entries: [{ id, name, color, chara, bot }]
  constructor(entries, rounds, { rand = Math.random, turnTime = 30, botThink = diceBot, punish = false } = {}) {
    this.rand = rand;
    this.punish = !!punish;
    this.decks = { truth: [], dare: [] };
    this.card = null;
    this.rounds = rounds;
    this.turnTime = turnTime;
    this.botThink = botThink;
    this.players = entries.map((e) => ({ id: e.id, name: e.name, color: e.color, chara: e.chara, bot: !!e.bot, lv: e.lv, dice: [], pen: 0, calls: 0, caught: 0, auto: 0, cards: 0 }));
    this.round = 0;
    this.events = [];
    this.starter = Math.floor(rand() * this.players.length);
    this.state = 'idle';
    this.newRound();
  }

  get total() { return this.players.length * DICE.perPlayer; }
  get minFirst() { return Math.max(1, Math.min(this.players.length, this.total)); }
  get current() { return this.players[this.turn]; }

  newRound() {
    this.round++;
    for (const p of this.players) {
      p.dice = Array.from({ length: DICE.perPlayer }, () => 1 + Math.floor(this.rand() * 6)).sort((a, b) => a - b);
    }
    this.bid = null;
    this.history = [];
    this.onesCalled = false;
    this.turn = this.starter;
    this.reveal = null;
    this.card = null;
    this.state = 'roll';
    this.timer = DICE.rollTime;
    this.events.push({ type: 'roll', n: this.round });
  }

  startTurn() {
    this.state = 'bid';
    this.timer = this.turnTime;
    const p = this.current;
    this.think = p.bot ? DICE.botThink[0] + this.rand() * (DICE.botThink[1] - DICE.botThink[0]) : 0;
    this.events.push({ type: 'turn', id: p.id });
  }

  step(dt) {
    if (this.state === 'done') return;
    this.timer -= dt;
    if (this.state === 'roll') {
      if (this.timer <= 0) this.startTurn();
    } else if (this.state === 'bid') {
      const p = this.current;
      if (p.bot) {
        this.think -= dt;
        if (this.think <= 0) this.act(p.id, this.botThink(this, p));
      } else if (this.timer <= 0) {
        // 時間到：幫他用電腦的判斷出手
        p.auto++;
        this.act(p.id, this.botThink(this, p), true);
      }
    } else if (this.state === 'reveal') {
      if (this.timer <= 0) {
        if (this.punish) this.startPunish();
        else this.nextRound();
      }
    } else if (this.state === 'punish') {
      const loser = this.players.find((p) => p.id === this.reveal.loser);
      if (!this.card) {
        // 電腦想一下就選；真人時間到就隨機
        if ((loser && loser.bot && this.timer < DICE.pickTime - 1.4) || this.timer <= 0) {
          this.drawCard(loser, this.rand() < 0.5 ? 'truth' : 'dare', true);
        }
      } else if (this.timer <= 0) {
        this.nextRound();
      }
    }
  }

  nextRound() {
    if (this.round >= this.rounds) { this.state = 'done'; this.events.push({ type: 'done' }); }
    else this.newRound();
  }

  // 真心話大冒險：輸的人先選一種
  startPunish() {
    this.state = 'punish';
    this.timer = DICE.pickTime;
    this.card = null;
    this.events.push({ type: 'punish', id: this.reveal.loser });
  }

  // 從那一疊抽一張（整疊抽完才重新洗牌，同一場不會一直抽到同一張）
  drawCard(p, kind, auto = false) {
    if (!this.decks[kind].length) {
      const d = CARDS[kind].map((_, i) => i);
      for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
      this.decks[kind] = d;
    }
    const idx = this.decks[kind].pop();
    this.card = { id: p.id, kind, idx, text: CARDS[kind][idx] };
    p.cards++;
    this.timer = DICE.cardTime;
    this.events.push({ type: 'card', id: p.id, kind, text: this.card.text, auto });
  }

  // 玩家出手：{ a: 'bid', q, f } 或 { a: 'call' }。回傳錯誤訊息（成功是 null）
  act(id, m, auto = false) {
    if (m && m.a === 'pick') {
      if (this.state !== 'punish' || this.card) return '現在不能選';
      if (id !== this.reveal.loser) return '輸的人才要選';
      if (!PUNISH_KINDS[m.k]) return '看不懂的選擇';
      this.drawCard(this.players.find((p) => p.id === id), m.k);
      return null;
    }
    if (this.state !== 'bid') return '現在不能出手';
    const p = this.current;
    if (!p || p.id !== id) return '還沒輪到你';
    if (m && m.a === 'call') {
      if (!this.bid) return '還沒有人喊，不能抓';
      this.callBluff(p, auto);
      return null;
    }
    if (!m || m.a !== 'bid') return '看不懂的動作';
    const f = clampInt(m.f, 1, 6), q = clampInt(m.q, 1, this.total);
    if (!this.bid && q < this.minFirst) return `第一口至少要喊 ${this.minFirst} 個`;
    const b = { q, f };
    if (!bidHigher(b, this.bid)) return '要喊得比上一家大';
    this.bid = { q, f, by: p.id };
    if (f === 1) this.onesCalled = true;
    this.history.push({ q, f, by: p.id });
    this.events.push({ type: 'bid', id: p.id, q, f, auto });
    this.turn = (this.turn + 1) % this.players.length;
    this.startTurn();
    return null;
  }

  callBluff(challenger, auto) {
    const bid = this.bid;
    const bidder = this.players.find((p) => p.id === bid.by);
    const wild = !this.onesCalled;
    const all = this.players.flatMap((p) => p.dice);
    const count = countFace(all, bid.f, wild);
    const truth = count >= bid.q;
    const loser = truth ? challenger : bidder;
    loser.pen++;
    challenger.calls++;
    if (!truth) bidder.caught++;
    this.reveal = { q: bid.q, f: bid.f, wild, count, truth, challenger: challenger.id, bidder: bidder.id, loser: loser.id };
    this.starter = this.players.indexOf(loser);
    this.state = 'reveal';
    this.timer = DICE.revealTime;
    this.events.push({ type: 'call', id: challenger.id, auto });
    this.events.push({ type: 'reveal', ...this.reveal });
  }

  // 名次：罰最少杯的在前；一樣的話被抓包少的在前
  standings() {
    return [...this.players].sort((a, b) => a.pen - b.pen || a.caught - b.caught);
  }

  results() {
    let place = 0, prev = null;
    return this.standings().map((p, i) => {
      if (!prev || p.pen !== prev.pen || p.caught !== prev.caught) place = i + 1;
      prev = p;
      return { id: p.id, name: p.name, color: p.color, chara: p.chara, bot: p.bot, pen: p.pen, caught: p.caught, calls: p.calls, cards: p.cards, place };
    });
  }

  drainEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  finish() {
    if (this.state === 'done') return;
    this.state = 'done';
    this.events.push({ type: 'done' });
  }
}

// ── 電腦玩家 ─────────────────────────────────────────
// 用自己的骰子＋機率估算全場大概有幾個：上一家喊得太誇張就抓，
// 不然挑自己手上最多的點數，喊剛好比上一家大的數量；偶爾虛張聲勢。
export function diceBot(g, p) {
  const others = g.total - p.dice.length;
  const expect = (f, wild) => countFace(p.dice, f, wild) + others * (f === 1 || !wild ? 1 / 6 : 1 / 3);
  const wildNow = !g.onesCalled;
  const r = g.rand();
  if (g.bid) {
    const e = expect(g.bid.f, wildNow);
    // 強度越低，越常亂抓或該抓不抓
    if (g.bid.q > e + byLv(p, [0.3, 0.6, 0.9]) + r * byLv(p, [3, 2, 1.2])) return { a: 'call' };
    if (g.bid.q >= g.total) return { a: 'call' };
  }
  let best = null;
  for (const f of FACES_BY_RANK) {
    const q = minQtyFor(f, g.bid, g.minFirst);
    if (q > g.total) continue;
    const wild = wildNow && f !== 1;
    const score = expect(f, wild) - q + (f === 1 ? -0.4 : 0) + g.rand() * byLv(p, [1.8, 1.2, 0.6]);
    if (!best || score > best.score) best = { f, q, score };
  }
  if (!best) return { a: 'call' };
  // 估得不夠有把握：通常會抓，偶爾硬喊（吹牛）
  if (best.score < -1.2 && g.bid && g.rand() < 0.8) return { a: 'call' };
  // 第一口偶爾多喊一點
  if (!g.bid && g.rand() < 0.3 && best.q + 1 <= g.total) best.q++;
  return { a: 'bid', q: best.q, f: best.f };
}
