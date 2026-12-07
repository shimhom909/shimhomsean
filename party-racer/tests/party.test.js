// 相撲擂台、三對三足球、吹牛骰、找臥底的規則測試：node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SumoMatch, STAGES, SUMO, CENTER } from '../js/sumo.js';
import { SoccerMatch, SOC, FIELD, GOAL, MID, assignTeams } from '../js/soccer.js';
import { DiceGame, bidHigher, countFace, minQtyFor, diceBot, dieHTML, DICE } from '../js/dice.js';
import { SpyGame, WORD_PAIRS, SPY, spyCount } from '../js/spy.js';

function rng(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const people = (n, bot = false) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, color: '#f00', chara: 'cat', bot }));
const steps = (g, seconds, dt = 1 / 60) => { for (let i = 0; i < Math.round(seconds / dt); i++) g.step(dt); };

// ── 相撲擂台 ─────────────────────────────────────────

test('相撲：倒數後才能動，衝撞把人撞出擂台，最後站著的人拿下回合', () => {
  const m = new SumoMatch(STAGES[0], people(2), 3, { rand: rng(1) });
  const [a, b] = m.players;
  m.setInput('p0', { mx: 1, my: 0 });
  steps(m, 1);
  assert.equal(m.state, 'countdown');
  assert.equal(Math.round(a.vx), 0, '倒數時不能動');
  steps(m, SUMO.countdown);
  assert.equal(m.state, 'fight');
  // A 在中間、B 在 A 右邊靠邊緣：A 往右衝撞
  a.x = CENTER.x; a.y = CENTER.y; b.x = CENTER.x + 120; b.y = CENTER.y;
  a.vx = a.vy = b.vx = b.vy = 0;
  m.setInput('p1', { mx: 0, my: 0 });
  m.setInput('p0', { mx: 1, my: 0, d: 1 });
  let out = null;
  for (let i = 0; i < 240 && !out; i++) {
    m.step(1 / 60);
    if (i === 2) m.setInput('p0', { mx: 0, my: 0, d: 0 });
    for (const e of m.drainEvents()) if (e.type === 'out') out = e;
  }
  assert.ok(out, 'B 應該被撞出擂台');
  assert.equal(out.id, 'p1');
  assert.equal(out.by, 'p0', '擊落算 A 的');
  steps(m, SUMO.fallTime + 0.1);
  assert.equal(m.state, 'roundEnd');
  assert.equal(a.pts, 1);
  assert.equal(a.ko, 1);
  assert.equal(b.falls, 1);
  steps(m, SUMO.roundEnd + 0.1);
  assert.equal(m.round, 2, '進入下一回合');
  assert.ok(m.players.every((p) => p.alive && !p.falling), '下一回合大家都回到台上');
});

test('相撲：擂台會縮小，最小不低於設定比例', () => {
  const m = new SumoMatch(STAGES[0], people(2), 3, { rand: rng(2) });
  const R0 = STAGES[0].radius;
  assert.equal(m.ringRadius(0), R0);
  assert.equal(m.ringRadius(SUMO.shrinkStart), R0);
  assert.ok(m.ringRadius(SUMO.shrinkStart + SUMO.shrinkTime / 2) < R0);
  assert.ok(Math.abs(m.ringRadius(999) - R0 * SUMO.minScale) < 0.001);
});

test('相撲：電腦玩家打完整場（兩種擂台），名次照回合數排', () => {
  for (const st of STAGES) {
    const m = new SumoMatch(st, people(5, true), 3, { rand: rng(7) });
    steps(m, 400);
    assert.equal(m.state, 'done', `${st.name} 要打完`);
    const res = m.results();
    assert.equal(res.length, 5);
    const pts = res.map((r) => r.pts);
    assert.deepEqual(pts, [...pts].sort((x, y) => y - x));
    assert.ok(pts.reduce((s, v) => s + v, 0) <= 3, '每回合最多一人得分');
    assert.equal(res[0].place, 1);
  }
});

// ── 三對三足球 ───────────────────────────────────────

test('足球：分隊平均，真人先分、電腦補', () => {
  const list = [...people(2), ...people(4, true).map((p, i) => ({ ...p, id: 'b' + i }))];
  const t = assignTeams(list);
  assert.notEqual(t.get('p0'), t.get('p1'), '兩個真人分在不同隊');
  const n = { red: 0, blue: 0 };
  for (const v of t.values()) n[v]++;
  assert.deepEqual(n, { red: 3, blue: 3 });
});

test('足球：球整顆過球門線才算進球，進球後重新開球', () => {
  const m = new SoccerMatch(people(2), 3, { rand: rng(3), botInput: null });
  steps(m, SOC.countdown + 0.05);
  assert.equal(m.state, 'play');
  const red = m.players.find((p) => p.team === 'red');
  // 球在藍隊球門前，往右滾進去
  Object.assign(m.ball, { x: FIELD.r - 60, y: MID.y, vx: 600, vy: 0, lastTouch: red.id, lastTeam: 'red' });
  let goal = null;
  for (let i = 0; i < 120 && !goal; i++) { m.step(1 / 60); for (const e of m.drainEvents()) if (e.type === 'goal') goal = e; }
  assert.ok(goal, '要進球');
  assert.equal(goal.team, 'red');
  assert.equal(m.score.red, 1);
  assert.equal(red.goals, 1);
  steps(m, SOC.goalPause + 0.1);
  assert.equal(m.state, 'kickoff');
  assert.equal(m.ball.x, MID.x, '球回到中間');
  steps(m, SOC.kickoff + 0.1);
  assert.equal(m.state, 'play');
});

test('足球：球打在門柱外側不算進球，會彈回場內', () => {
  const m = new SoccerMatch(people(2), 3, { rand: rng(4), botInput: null });
  steps(m, SOC.countdown + 0.05);
  Object.assign(m.ball, { x: FIELD.r - 60, y: GOAL.t - 60, vx: 700, vy: 0 });
  steps(m, 1);
  assert.equal(m.score.red + m.score.blue, 0);
  assert.ok(m.ball.x <= FIELD.r, '球留在場內');
});

test('足球：踢得到球才踢得出去；衝刺撞到對手會讓他暈', () => {
  const m = new SoccerMatch(people(2), 3, { rand: rng(5), botInput: null });
  steps(m, SOC.countdown + 0.05);
  const [a, b] = m.players;
  a.x = 600; a.y = 450; b.x = 1000; b.y = 300;
  Object.assign(m.ball, { x: 600 + SOC.pr + SOC.br + 4, y: 450, vx: 0, vy: 0 });
  m.setInput(a.id, { mx: 1, my: 0, k: 1 });
  m.step(1 / 60);
  assert.ok(m.ball.vx > SOC.kickPower * 0.8, '球往右飛');
  // 衝刺鏟人
  m.setInput(a.id, { mx: 0, my: 0, k: 0 });
  steps(m, 0.5);
  a.x = 900; a.y = 600; b.x = 1000; b.y = 600; a.vx = a.vy = b.vx = b.vy = 0;
  a.dashCd = 0;
  m.setInput(a.id, { mx: 1, my: 0, d: 1 });
  let tackled = false;
  for (let i = 0; i < 30; i++) { m.step(1 / 60); for (const e of m.drainEvents()) if (e.type === 'tackle') tackled = true; }
  assert.ok(tackled, '要鏟到');
  assert.ok(b.stunT > 0 || b.vx > 0, '對手被撞飛／暈');
});

test('足球：電腦打完整場 3 對 3，會進球，時間到結束', () => {
  const m = new SoccerMatch(people(6, true), 2, { rand: rng(9) });
  steps(m, 2 * 60 + 30);
  assert.equal(m.state, 'done');
  assert.ok(m.score.red + m.score.blue > 0, '電腦要會進球');
  const res = m.results();
  assert.equal(res.length, 6);
  const w = m.winner();
  if (w) assert.ok(res.filter((r) => r.place === 1).every((r) => r.team === w));
});

// ── 吹牛骰 ───────────────────────────────────────────

test('吹牛骰：喊價大小（數量優先、同數量比點數，1 最大）', () => {
  assert.ok(bidHigher({ q: 4, f: 2 }, { q: 3, f: 6 }));
  assert.ok(bidHigher({ q: 3, f: 6 }, { q: 3, f: 5 }));
  assert.ok(bidHigher({ q: 3, f: 1 }, { q: 3, f: 6 }), '1 點最大');
  assert.ok(!bidHigher({ q: 3, f: 2 }, { q: 3, f: 1 }));
  assert.ok(!bidHigher({ q: 3, f: 4 }, { q: 3, f: 4 }));
  assert.ok(bidHigher({ q: 1, f: 2 }, null));
  assert.equal(minQtyFor(6, { q: 3, f: 5 }, 2), 3);
  assert.equal(minQtyFor(4, { q: 3, f: 5 }, 2), 4);
  assert.equal(minQtyFor(4, null, 3), 3);
});

test('吹牛骰：1 點萬用，喊過 1 就不算', () => {
  const dice = [1, 1, 4, 4, 6, 2, 4];
  assert.equal(countFace(dice, 4, true), 5);
  assert.equal(countFace(dice, 4, false), 3);
  assert.equal(countFace(dice, 1, true), 2, '數 1 點時 1 只算自己');
  assert.ok(dieHTML(4).includes('f4') && (dieHTML(4).match(/class="on"/g) || []).length === 4);
});

test('吹牛骰：不合法的喊價會被擋，抓了之後輸的罰一杯、下一局由輸的人先喊', () => {
  const g = new DiceGame(people(3), 5, { rand: rng(11), turnTime: 30 });
  g.players[0].dice = [2, 2, 3, 5, 6];
  g.players[1].dice = [2, 4, 4, 1, 6];
  g.players[2].dice = [3, 3, 5, 5, 6];
  steps(g, DICE.rollTime + 0.1, 0.1);
  assert.equal(g.state, 'bid');
  const first = g.current;
  const other = g.players.find((p) => p !== first);
  assert.ok(g.act(other.id, { a: 'bid', q: 3, f: 2 }), '還沒輪到他');
  assert.ok(g.act(first.id, { a: 'call' }), '第一口不能抓');
  assert.ok(g.act(first.id, { a: 'bid', q: 2, f: 2 }), '第一口至少 3 個');
  assert.equal(g.act(first.id, { a: 'bid', q: 3, f: 2 }), null);
  const second = g.current;
  assert.ok(g.act(second.id, { a: 'bid', q: 3, f: 2 }), '要比上一家大');
  assert.equal(g.act(second.id, { a: 'bid', q: 5, f: 6 }), null);
  // 全場 6 點：3 個 + 1 點萬用 1 個 = 4 個 → 喊 5 個不成立，喊的人輸
  const third = g.current;
  assert.equal(g.act(third.id, { a: 'call' }), null);
  assert.equal(g.state, 'reveal');
  assert.equal(g.reveal.count, 4);
  assert.equal(g.reveal.truth, false);
  assert.equal(g.reveal.loser, second.id);
  assert.equal(second.pen, 1);
  steps(g, DICE.revealTime + 0.1, 0.1);
  assert.equal(g.round, 2);
  steps(g, DICE.rollTime + 0.1, 0.1);
  assert.equal(g.current.id, second.id, '輸的人先喊');
});

test('吹牛骰：時間到會自動出手；電腦打完全部局數，罰杯總數＝局數', () => {
  const g = new DiceGame([...people(1), ...people(3, true).map((p, i) => ({ ...p, id: 'b' + i }))], 6, { rand: rng(13), turnTime: 5 });
  steps(g, 1200, 0.1);
  assert.equal(g.state, 'done');
  assert.equal(g.players.reduce((s, p) => s + p.pen, 0), 6);
  const res = g.results();
  assert.deepEqual(res.map((r) => r.pen), [...res.map((r) => r.pen)].sort((a, b) => a - b));
  assert.ok(g.players[0].auto > 0, '真人沒出手時系統會幫他');
});

test('吹牛骰：電腦一定給合法的動作', () => {
  const g = new DiceGame(people(4, true), 3, { rand: rng(17) });
  for (let i = 0; i < 200; i++) {
    g.bid = i % 5 ? { q: 1 + (i % 18), f: 1 + (i % 6), by: 'p0' } : null;
    g.onesCalled = i % 3 === 0;
    const a = diceBot(g, g.players[1]);
    if (a.a === 'bid') {
      assert.ok(bidHigher(a, g.bid), `${JSON.stringify(a)} 要比 ${JSON.stringify(g.bid)} 大`);
      assert.ok(a.q <= g.total);
      if (!g.bid) assert.ok(a.q >= g.minFirst);
    } else assert.ok(g.bid, '沒人喊時不能抓');
  }
});

// ── 找臥底 ───────────────────────────────────────────

test('找臥底：詞庫的線索不會直接說出詞', () => {
  assert.ok(WORD_PAIRS.length >= 30);
  for (const [a, b, shared, ca, cb] of WORD_PAIRS) {
    assert.notEqual(a, b);
    for (const c of [shared, ...ca, ...cb]) assert.ok(!c.includes(a) && !c.includes(b), `「${c}」洩漏了 ${a}/${b}`);
  }
});

test('找臥底：臥底人數、拿到的詞', () => {
  assert.equal(spyCount(3), 1);
  assert.equal(spyCount(6), 1);
  assert.equal(spyCount(7), 2);
  const g = new SpyGame(people(7), { rand: rng(21) });
  const spies = g.players.filter((p) => p.role === 'spy');
  assert.equal(spies.length, 2);
  assert.ok(spies.every((p) => p.word === g.spyWord));
  assert.ok(g.players.filter((p) => p.role === 'civ').every((p) => p.word === g.civWord));
  assert.notEqual(g.civWord, g.spyWord);
});

test('找臥底：輪流描述 → 投票，最多票出局；投到臥底平民就贏', () => {
  const g = new SpyGame(people(4), { rand: rng(23), talkTime: 10 });
  g.skip();
  assert.equal(g.state, 'talk');
  const order = g.order.map((p) => p.id);
  assert.ok(g.act(order[1], { a: 'done' }), '還沒輪到的人不能說完');
  for (const id of order) assert.equal(g.act(id, { a: 'done' }), null);
  assert.equal(g.state, 'vote');
  const spy = g.players.find((p) => p.role === 'spy');
  const civs = g.players.filter((p) => p.role === 'civ');
  assert.ok(g.act(civs[0].id, { a: 'vote', id: civs[0].id }), '不能投自己');
  for (const c of civs) assert.equal(g.act(c.id, { a: 'vote', id: spy.id }), null);
  assert.ok(g.act(civs[0].id, { a: 'vote', id: spy.id }), '不能投兩次');
  assert.equal(g.act(spy.id, { a: 'vote', id: civs[0].id }), null);
  assert.equal(g.state, 'reveal', '全部投完直接開票');
  assert.equal(g.lastReveal.out, spy.id);
  assert.equal(g.lastReveal.spy, true);
  steps(g, SPY.revealTime + 0.1, 0.1);
  assert.equal(g.state, 'done');
  assert.equal(g.winner, 'civ');
  const res = g.results();
  assert.ok(res.filter((r) => r.place === 1).every((r) => r.role === 'civ'));
});

test('找臥底：平手沒人出局；臥底撐到人數追上平民就贏', () => {
  const g = new SpyGame(people(3), { rand: rng(29), talkTime: 5 });
  g.skip();
  for (const p of [...g.order]) g.act(p.id, { a: 'done' });
  const [x, y, z] = g.players;
  g.act(x.id, { a: 'vote', id: y.id });
  g.act(y.id, { a: 'vote', id: z.id });
  g.act(z.id, { a: 'vote', id: x.id });
  assert.equal(g.lastReveal.tie, true);
  assert.ok(g.players.every((p) => p.alive));
  steps(g, SPY.revealTime + 0.1, 0.1);
  assert.equal(g.state, 'talk', '平手就再來一輪');
  for (const p of [...g.order]) g.act(p.id, { a: 'done' });
  const spy = g.players.find((p) => p.role === 'spy');
  const civs = g.players.filter((p) => p.role === 'civ');
  g.act(spy.id, { a: 'vote', id: civs[0].id });
  g.act(civs[1].id, { a: 'vote', id: civs[0].id });
  g.act(civs[0].id, { a: 'vote', id: spy.id });
  assert.equal(g.lastReveal.out, civs[0].id);
  assert.equal(g.winner, 'spy', '剩 1 臥底 1 平民，臥底贏');
});

test('找臥底：全部電腦也能自己打完', () => {
  for (let s = 1; s <= 10; s++) {
    const g = new SpyGame(people(6, true), { rand: rng(100 + s), talkTime: 10 });
    steps(g, 900, 0.1);
    assert.equal(g.state, 'done');
    assert.ok(g.winner === 'civ' || g.winner === 'spy');
    assert.ok(g.log.length > 0, '電腦會說線索');
  }
});
