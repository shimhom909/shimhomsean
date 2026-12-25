// 21 點規則測試
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BlackjackGame, BJ, cardValue, handValue, basicMove, bjBot } from '../js/blackjack.js';
import { card } from '../js/poker.js';

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
const C = (str) => str.split(' ').map((t) => card(t.slice(0, -1), '♠♥♦♣'.indexOf(t.slice(-1))));
const people = (n, bot = false) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, color: '#f00', chara: 'cat', bot }));
const steps = (g, seconds, dt = 1 / 30) => { for (let i = 0; i < Math.round(seconds / dt); i++) g.step(dt); };

// 讓牌靴照指定順序發（draw 從尾巴拿，所以反過來放）
function rig(g, order) { g.shoe = [...C(order)].reverse(); }

test('21 點：點數計算（J、Q、K 算 10，A 算 11 或 1）', () => {
  assert.deepEqual(C('2♠ 10♥ J♦ Q♣ K♠ A♥').map(cardValue), [2, 10, 10, 10, 10, 11]);
  assert.deepEqual(handValue(C('A♠ K♥')), { total: 21, soft: true, bj: true, bust: false });
  assert.equal(handValue(C('A♠ A♥')).total, 12);
  assert.equal(handValue(C('A♠ A♥ 9♦')).total, 21);
  const h = handValue(C('A♠ 6♥ 10♦'));
  assert.equal(h.total, 17); assert.equal(h.soft, false);
  assert.ok(handValue(C('K♠ Q♥ 2♦')).bust);
  assert.equal(handValue(C('7♠ 7♥ 7♦')).bj, false, '三張 21 點不是黑傑克');
});

test('21 點：下注 → 發牌 → 要牌爆牌輸、停牌比大小、莊家補到 17', () => {
  const g = new BlackjackGame(people(2), { rand: rng(1), rounds: 3 });
  assert.equal(g.state, 'bet');
  assert.ok(g.act('p0', { a: 'bet', amt: 10 }), '低於最低注不行');
  assert.ok(g.act('p0', { a: 'bet', amt: 5000 }), '超過籌碼不行');
  assert.equal(g.act('p0', { a: 'bet', amt: 100 }), null);
  assert.equal(g.state, 'bet', '還有人沒下注');
  // p0: 10 6，p1: 9 9，莊家 10 + 6（暗），之後依序：p0 要到 K（爆），莊家補 5 → 21
  rig(g, '10♠ 9♠ 10♥ 6♠ 9♥ 6♥ K♣ 5♦');
  assert.equal(g.act('p1', { a: 'bet', amt: 200 }), null);
  assert.equal(g.state, 'deal');
  assert.equal(g.players[0].chips, 1000, '賭注結算時才扣');
  steps(g, BJ.dealTime + 0.1);
  assert.equal(g.state, 'play');
  assert.equal(g.dealerValue().total, 10, '暗牌還沒翻，只算明牌');
  assert.equal(g.act('p0', { a: 'hit' }), null);
  assert.equal(g.players[0].status, 'bust', '16 點再拿 K 爆牌');
  assert.equal(g.state, 'play', 'p1 還沒決定');
  g.act('p1', { a: 'stand' });
  steps(g, BJ.dealerStep * 3);
  assert.equal(g.dealer.length, 3, '莊家 16 點要補一張');
  assert.equal(g.state, 'settle');
  assert.equal(handValue(g.dealer).total, 21);
  assert.deepEqual(g.players.map((p) => p.result), ['bust', 'lose']);
  assert.deepEqual(g.players.map((p) => p.chips), [900, 800]);
  steps(g, BJ.settleTime + 0.1);
  assert.equal(g.state, 'bet');
  assert.equal(g.round, 2);
});

test('21 點：爆牌直接輸；莊家爆牌時沒爆的人都贏；平手退回', () => {
  const g = new BlackjackGame(people(3), { rand: rng(2) });
  // p0: 10 6 → 要 K 爆；p1: 9 9 停 18；p2: 10 6 停 16；莊家 10 6 → 補 9 爆（25）
  rig(g, '10♠ 9♠ 10♦ 10♥ 6♠ 9♥ 6♦ 6♥ K♣ 9♦');
  for (const id of ['p0', 'p1', 'p2']) g.act(id, { a: 'bet', amt: 100 });
  steps(g, BJ.dealTime + 0.1);
  assert.equal(g.act('p0', { a: 'hit' }), null);
  assert.equal(g.players[0].status, 'bust');
  assert.ok(g.act('p0', { a: 'hit' }), '爆了就不能再要');
  g.act('p1', { a: 'stand' });
  g.act('p2', { a: 'stand' });
  assert.equal(g.state, 'dealer');
  assert.equal(g.hidden, false, '莊家翻開暗牌');
  steps(g, BJ.dealerStep * 3);
  assert.equal(g.state, 'settle');
  assert.deepEqual(g.players.map((p) => p.result), ['bust', 'win', 'win']);
  assert.deepEqual(g.players.map((p) => p.chips), [900, 1100, 1100]);

  // 平手：p0 停 18，莊家 18
  const h = new BlackjackGame(people(1), { rand: rng(3) });
  rig(h, '10♠ 10♥ 8♠ 8♥');
  h.act('p0', { a: 'bet', amt: 100 });
  steps(h, BJ.dealTime + 0.1);
  h.act('p0', { a: 'stand' });
  steps(h, BJ.dealerStep * 2);
  assert.equal(h.players[0].result, 'push');
  assert.equal(h.players[0].chips, 1000);
});

test('21 點：黑傑克賠 1.5 倍；莊家明牌 A 先偷看，黑傑克直接開牌', () => {
  const g = new BlackjackGame(people(2), { rand: rng(4) });
  // p0 黑傑克 A K；p1 10 7；莊家 9 8（17）
  rig(g, 'A♠ 10♠ 9♥ K♠ 7♠ 8♥');
  g.act('p0', { a: 'bet', amt: 100 });
  g.act('p1', { a: 'bet', amt: 100 });
  steps(g, BJ.dealTime + 0.1);
  assert.equal(g.players[0].status, 'bj');
  assert.equal(g.players[0].done, true, '黑傑克不用再動作');
  g.act('p1', { a: 'stand' });
  steps(g, BJ.dealerStep * 2);
  assert.equal(g.players[0].result, 'bj');
  assert.equal(g.players[0].chips, 1150);
  assert.equal(g.players[1].result, 'push');

  const h = new BlackjackGame(people(2), { rand: rng(5) });
  // p0 A K 黑傑克（和莊家平手）；p1 10 9；莊家 A K
  rig(h, 'A♠ 10♠ A♥ K♠ 9♠ K♥');
  h.act('p0', { a: 'bet', amt: 100 });
  h.act('p1', { a: 'bet', amt: 100 });
  steps(h, BJ.dealTime + 0.1);
  assert.equal(h.state, 'settle', '莊家黑傑克：不用玩就結算');
  assert.deepEqual(h.players.map((p) => p.result), ['push', 'lose']);
  assert.deepEqual(h.players.map((p) => p.chips), [1000, 900]);
});

test('21 點：加倍只能頭兩張、賭注翻倍拿一張就停；時間到自動停牌', () => {
  const g = new BlackjackGame(people(2), { rand: rng(6), turnTime: 10 });
  // p0 6 5 加倍拿 10 → 21；p1 10 2；莊家 10 7
  rig(g, '6♠ 10♠ 10♥ 5♠ 2♠ 7♥ 10♦');
  g.act('p0', { a: 'bet', amt: 200 });
  g.act('p1', { a: 'bet', amt: 100 });
  steps(g, BJ.dealTime + 0.1);
  assert.equal(g.act('p0', { a: 'double' }), null);
  assert.equal(g.players[0].bet, 400);
  assert.equal(g.players[0].cards.length, 3);
  assert.equal(g.players[0].done, true);
  assert.equal(g.state, 'play');
  steps(g, 10.5);
  assert.equal(g.players[1].status, 'stand', '想太久自動停牌');
  assert.equal(g.players[1].timeouts, 1);
  steps(g, BJ.dealerStep * 2);
  assert.equal(g.players[0].result, 'win');
  assert.equal(g.players[0].chips, 1400);
  assert.equal(g.players[1].result, 'lose');

  const h = new BlackjackGame(people(1), { rand: rng(7) });
  rig(h, '5♠ 10♥ 3♠ 7♥ 2♦');
  h.act('p0', { a: 'bet', amt: 100 });
  steps(h, BJ.dealTime + 0.1);
  h.act('p0', { a: 'hit' });
  assert.ok(h.act('p0', { a: 'double' }), '三張以後不能加倍');
  const k = new BlackjackGame(people(1), { rand: rng(8) });
  k.players[0].chips = 150;
  k.act('p0', { a: 'bet', amt: 100 });
  steps(k, BJ.dealTime + 0.1);
  if (k.state === 'play') assert.ok(k.act('p0', { a: 'double' }), '籌碼不夠不能加倍');
});

test('21 點：下注時間到自動下注；輸光的人出局；打完局數結束排名', () => {
  const g = new BlackjackGame(people(2), { rand: rng(9), rounds: 2 });
  steps(g, BJ.betTime + 0.1);
  assert.notEqual(g.state, 'bet');
  assert.ok(g.players.every((p) => p.bet === BJ.minBet), '沒下注的自動下最低注');
  g.players[1].chips = 0;
  g.finish();
  assert.equal(g.state, 'done');
  const r = g.results();
  assert.equal(r[0].place, 1);
  assert.equal(r.length, 2);

  // 全電腦打完整場
  const b = new BlackjackGame(people(5, true), { rand: rng(10), rounds: 6 });
  let t = 0;
  while (b.state !== 'done' && t < 600) { b.step(1 / 30); t += 1 / 30; }
  assert.equal(b.state, 'done', '六局要打完');
  assert.equal(b.round, 6);
  const res = b.results();
  for (let i = 1; i < res.length; i++) assert.ok(res[i - 1].out <= res[i].out && (res[i - 1].out || res[i - 1].chips >= res[i].chips));
  assert.ok(b.players.every((p) => p.chips >= 0));
});

test('21 點：基本策略與電腦強度', () => {
  assert.equal(basicMove(16, false, 10, true), 'hit');
  assert.equal(basicMove(16, false, 6, true), 'stand');
  assert.equal(basicMove(11, false, 6, true), 'double');
  assert.equal(basicMove(11, false, 6, false), 'hit');
  assert.equal(basicMove(12, false, 2, true), 'hit');
  assert.equal(basicMove(18, true, 9, true), 'hit');
  assert.equal(basicMove(18, true, 7, true), 'stand');
  assert.equal(basicMove(19, true, 6, true), 'stand');
  assert.equal(basicMove(20, false, 11, true), 'stand');
  // 強度高的電腦長期輸得比較少（莊家有優勢，大家都會慢慢輸）
  const avg = (lv) => {
    let sum = 0, n = 0;
    for (let s = 1; s <= 6; s++) {
      const g = new BlackjackGame(people(4, true).map((p) => ({ ...p, lv })), { rand: rng(s * 31), rounds: 40, botBet: () => 50 });
      let t = 0;
      while (g.state !== 'done' && t < 4000) { g.step(1 / 20); t += 1 / 20; }
      for (const p of g.players) { sum += p.chips; n++; }
    }
    return sum / n;
  };
  const lo = avg(0), hi = avg(2);
  assert.ok(hi > lo, `平均籌碼 低 ${lo.toFixed(0)}／高 ${hi.toFixed(0)}`);
  // 電腦不會在 21 點還要牌
  const g = new BlackjackGame(people(1, true), { rand: rng(11) });
  g.dealer = C('10♠ 6♥');
  g.players[0].cards = C('K♠ A♥');
  g.players[0].bet = 50;
  assert.equal(bjBot(g, g.players[0]), 'stand');
});
