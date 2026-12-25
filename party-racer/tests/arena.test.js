// 躲避球、快槍手對決、德州撲克的規則測試
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DodgeMatch, DODGE, COURT, MID_X, MID_Y, zoneOf, innerBox, assignTeams, SPECIALS, specialOf } from '../js/dodge.js';
import { DrawGame, DRAW, CUE, FAKES } from '../js/draw.js';
import { PokerGame, POKER, evaluate, equity, card, holeName, CAT_NAMES } from '../js/poker.js';

function rng(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const people = (n, bot = false) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, color: '#f00', chara: 'cat', bot }));
const steps = (g, seconds, dt = 1 / 60) => { for (let i = 0; i < Math.round(seconds / dt); i++) g.step(dt); };
const idle = () => ({ mx: 0, my: 0, k: 0, d: 0 });

// ── 躲避球 ───────────────────────────────────────────

// 2 對 2，大家都是真人（不會自己動），倒數完進入比賽
function dodgeDuel(balls = 1) {
  const m = new DodgeMatch(people(4), 3, { rand: rng(4), balls });
  steps(m, DODGE.countdown + 0.05);
  assert.equal(m.state, 'play');
  m.drainEvents();
  const [r1, b1, r2, b2] = ['p0', 'p1', 'p2', 'p3'].map((id) => m.players.find((p) => p.id === id));
  // 不相干的兩個人站遠一點
  Object.assign(r2, { x: COURT.l + 60, y: COURT.b - 60 });
  Object.assign(b2, { x: COURT.r - 60, y: COURT.b - 60 });
  Object.assign(r1, { x: MID_X - 200, y: MID_Y });
  Object.assign(b1, { x: MID_X + 200, y: MID_Y });
  for (const b of m.balls) Object.assign(b, { x: COURT.l + 40, y: COURT.t + 40 });
  const ball = m.balls[0];
  ball.holder = r1.id; r1.ball = ball.id;
  return { m, r1, b1, r2, b2, ball };
}
// forward：放開時搖桿還推著往前（只瞄前面 ±0.6 弧度內的對手）；不然自動瞄最近的對手
function throwAt(m, p, charge = 0, forward = false) {
  m.setInput(p.id, { mx: 1, my: 0, k: 1 });
  m.step(1 / 60);
  steps(m, charge);
  m.setInput(p.id, { mx: forward ? 1 : 0, my: 0, k: 0 });
  m.step(1 / 60);      // 放開的那一格丟出去
}
const until = (m, type, max = 2) => {
  const seen = [];
  for (let t = 0; t < max; t += 1 / 60) {
    m.step(1 / 60);
    seen.push(...m.drainEvents());
    if (seen.some((e) => e.type === type)) return seen;
  }
  return seen;
};

test('躲避球：分隊平均、球放在自己場地、四人以上的隊伍開局就有外場', () => {
  const teams = assignTeams(people(5));
  assert.deepEqual([...teams.values()].filter((t) => t === 'red').length, 3);
  const m = new DodgeMatch(people(8), 5, { rand: rng(1), balls: 3 });
  assert.equal(m.balls.length, 3);
  assert.equal(new DodgeMatch(people(4), 5, { rand: rng(1), balls: 5 }).balls.length, 2, '人少時球數自動減少（兩人一顆）');
  assert.equal(new DodgeMatch(people(2), 5, { rand: rng(1), balls: 3 }).balls.length, 1);
  for (const b of m.balls) assert.ok(Math.abs(b.x - MID_X) > 150, '球不在中線上');
  assert.equal(m.inner('red').length, 3);
  assert.equal(m.outer('red').length, 1);
  assert.equal(zoneOf(m.outer('red')[0].x, m.outer('red')[0].y), 'outRed', '紅隊外場在藍隊那邊外圍');
  // 倒數中不能動
  const p = m.players[0];
  const x0 = p.x;
  m.setInput(p.id, { mx: 1, my: 0 });
  steps(m, 1);
  assert.equal(p.x, x0);
  assert.equal(m.state, 'countdown');
});

test('躲避球：被打中去外場；外場的人打中對手就回內場', () => {
  const { m, r1, b1, ball } = dodgeDuel();
  throwAt(m, r1);
  const ev = until(m, 'hit');
  const hit = ev.find((e) => e.type === 'hit');
  assert.ok(hit, '有打中');
  assert.equal(hit.id, b1.id);
  assert.equal(b1.out, true);
  assert.equal(zoneOf(b1.x, b1.y), 'outBlue', '藍隊被打中的人到紅隊那邊的外場');
  assert.equal(r1.hits, 1);
  assert.equal(ball.live, false);
  // 現在 b1 在外場拿球，從紅隊後面打回去
  ball.holder = b1.id; b1.ball = ball.id; r1.ball = null;
  b1.stunT = 0; b1.vx = b1.vy = 0;
  b1.x = COURT.l - 60; b1.y = MID_Y;
  r1.x = COURT.l + 200; r1.y = MID_Y;
  throwAt(m, b1);
  const ev2 = until(m, 'revive');
  assert.ok(ev2.some((e) => e.type === 'hit' && e.id === r1.id), '外場打中紅隊');
  assert.ok(ev2.some((e) => e.type === 'revive' && e.id === b1.id && e.how === 'hit'), '外場的人回到內場');
  assert.equal(b1.out, false);
  assert.equal(zoneOf(b1.x, b1.y), 'blue');
});

test('躲避球：抓準時機按接球——接住了，丟的人出局、隊友從外場復活', () => {
  const { m, r1, b1, b2 } = dodgeDuel();
  // 先讓藍隊另一個人在外場
  m.sendOut(b2);
  assert.equal(m.inner('blue').length, 1);
  throwAt(m, r1);
  // 球飛到一半才按接球
  steps(m, 0.2);
  m.setInput(b1.id, { d: 1 });
  m.step(1 / 60);
  m.setInput(b1.id, { d: 0 });
  const ev = until(m, 'catch');
  assert.ok(ev.some((e) => e.type === 'catch' && e.id === b1.id), '接住');
  assert.ok(ev.some((e) => e.type === 'caughtOut' && e.id === r1.id), '丟球的人出局');
  assert.ok(ev.some((e) => e.type === 'revive' && e.id === b2.id && e.how === 'catch'), '外場的隊友復活');
  assert.equal(b1.ball !== null, true, '接到球拿在手上');
  assert.equal(b1.catches, 1);
});

test('躲避球：太早按接球（接球姿勢過了）還是會被打中，而且接球有冷卻', () => {
  const { m, r1, b1 } = dodgeDuel();
  m.setInput(b1.id, { d: 1 });
  m.step(1 / 60);
  m.setInput(b1.id, { d: 0 });
  steps(m, DODGE.catchWindow + 0.05);
  assert.ok(b1.catchCd > 0, '接球冷卻中');
  // 冷卻中再按沒用
  m.setInput(b1.id, { d: 1 });
  m.step(1 / 60);
  m.setInput(b1.id, { d: 0 });
  assert.equal(b1.catchT, 0);
  throwAt(m, r1);
  const ev = until(m, 'hit');
  assert.ok(ev.some((e) => e.type === 'hit' && e.id === b1.id));
});

test('躲避球：按住蓄力，滿了丟出去是火球（比較快）', () => {
  const a = dodgeDuel();
  throwAt(a.m, a.r1, 0);
  const slow = Math.hypot(a.ball.vx, a.ball.vy);
  assert.equal(a.ball.power, false);
  const b = dodgeDuel();
  throwAt(b.m, b.r1, DODGE.chargeTime + 0.05);
  const fast = Math.hypot(b.ball.vx, b.ball.vy);
  assert.equal(b.ball.power, true);
  assert.ok(fast > slow * 1.3, `火球比較快 ${fast} > ${slow}`);
});

test('躲避球：球停在沒人能撿的外場，會滾回內場', () => {
  const { m, r1, ball } = dodgeDuel();
  r1.ball = null;
  Object.assign(ball, { holder: null, live: false, x: COURT.r + 40, y: MID_Y, vx: 0, vy: 0 });
  assert.equal(zoneOf(ball.x, ball.y), 'outRed');
  assert.equal(m.outer('red').length, 0);
  const ev = until(m, 'return', 2);
  assert.ok(ev.some((e) => e.type === 'return'));
  const box = innerBox('blue');
  assert.ok(ball.x >= box.l && ball.x <= box.r, '回到藍隊內場');
});

test('躲避球：電腦打完整場（各種人數、球數），先拿到過半局數的隊伍贏', () => {
  for (const [n, balls] of [[2, 1], [4, 3], [6, 3], [8, 5], [5, 1]]) {
    const m = new DodgeMatch(people(n, true), 5, { rand: rng(n * 7 + balls), balls });
    let t = 0;
    while (m.state !== 'done' && t < 900) { m.step(1 / 30); t += 1 / 30; }
    assert.equal(m.state, 'done', `${n} 人 ${balls} 顆球打得完`);
    const ev = m.drainEvents();
    assert.ok(ev.some((e) => e.type === 'hit'), '有人被打中');
    const w = m.winner();
    if (w) assert.ok(m.wins[w] >= m.need || m.round >= m.rounds);
    const res = m.results();
    assert.equal(res.length, n);
    for (const r of res) assert.equal(r.place, !w || r.team === w ? 1 : 2);
  }
});

// ── 快槍手對決 ───────────────────────────────────────

// ── 必殺球 ──
// r1 換成某個角色、必殺氣集滿、蓄滿力往右丟
function special(chara, setup, forward = false) {
  const d = dodgeDuel();
  d.r1.chara = chara;
  d.r1.sp = 1;
  if (setup) setup(d);
  throwAt(d.m, d.r1, DODGE.chargeTime + 0.05, forward);
  return d;
}
// 球飛到離某人剩 dist 時，那個人按接球
function catchWhenNear(m, p, ball, dist, max = 2) {
  const seen = [];
  for (let t = 0; t < max; t += 1 / 60) {
    if (Math.hypot(ball.x - p.x, ball.y - p.y) <= dist && !p.input.d) m.setInput(p.id, { mx: 0, my: 0, k: 0, d: 1 });
    m.step(1 / 60);
    seen.push(...m.drainEvents());
    if (seen.some((e) => e.type === 'hit' || e.type === 'catch')) break;
  }
  return seen;
}

test('必殺球：必殺氣會隨時間、打中人增加；集滿＋蓄滿力才是必殺球，丟完歸零', () => {
  assert.deepEqual(Object.keys(SPECIALS).sort(), ['alpaca', 'capybara', 'cat', 'dog', 'rabbit', 'raccoon']);
  assert.equal(new Set(Object.values(SPECIALS).map((v) => v.kind)).size, 6, '六種必殺球都不一樣');
  for (const v of Object.values(SPECIALS)) assert.ok(v.name && v.desc && /^#[0-9a-f]{6}$/i.test(v.color));
  assert.equal(specialOf('fox').kind, 'bullet', '不認得的角色也有一招');
  const { m, r1 } = dodgeDuel();
  r1.sp = 0;
  steps(m, 2);
  assert.ok(Math.abs(r1.sp - DODGE.spFill * 2) < 0.01, '每秒自己漲一點');
  // 沒集滿：蓄滿力只是火球
  r1.sp = 0.9;
  throwAt(m, r1, DODGE.chargeTime + 0.05);
  let ev = until(m, 'hit');
  assert.ok(!ev.some((e) => e.type === 'special'));
  // 打中人：必殺氣多一截
  assert.ok(r1.sp >= 0.9 + DODGE.spHit - 0.001 || r1.sp === 1);
  // 集滿但沒蓄滿力：普通球、氣還在
  const d2 = dodgeDuel();
  d2.r1.sp = 1;
  throwAt(d2.m, d2.r1, 0.1);
  ev = d2.m.drainEvents();
  assert.ok(ev.some((e) => e.type === 'throw') && !ev.some((e) => e.type === 'special'));
  assert.equal(d2.r1.sp, 1);
  // 集滿＋蓄滿力：必殺球
  const d3 = special('cat');
  ev = d3.m.drainEvents();
  const sp = ev.find((e) => e.type === 'special');
  assert.ok(sp && sp.kind === 'homing' && sp.name === SPECIALS.cat.name);
  assert.equal(d3.ball.special, 'homing');
  assert.equal(d3.r1.sp, 0);
  assert.equal(d3.r1.specials, 1);
});

test('必殺球（橘貓）死線追擊：球會轉彎追到不在正前方的對手', () => {
  // 對手站在瞄準輔助的範圍外（另一個藍隊在外場）
  const offside = (d) => {
    Object.assign(d.b1, { x: MID_X + 270, y: COURT.b - 30 });
    Object.assign(d.b2, { out: true, x: COURT.r + 80, y: COURT.t - 60 });
  };
  // 先確認普通火球往正前方丟打不到
  const plain = dodgeDuel();
  offside(plain);
  throwAt(plain.m, plain.r1, DODGE.chargeTime + 0.05, true);
  assert.ok(!until(plain.m, 'hit', 1.5).some((e) => e.type === 'hit'));
  const { m, b1 } = special('cat', offside, true);
  const ev = until(m, 'hit', 2);
  const hit = ev.find((e) => e.type === 'hit');
  assert.ok(hit && hit.id === b1.id && hit.special === 'homing', '轉彎打中');
});

test('必殺球（柴柴）連發子彈球：超快，接球時機要比火球更準', () => {
  const { m, b1, ball } = special('dog', (d) => { d.b1.x = MID_X + 420; });
  assert.ok(Math.abs(Math.hypot(ball.vx, ball.vy) - DODGE.bulletSpeed) < 1);
  // 還差 0.2 秒才到就按接球：子彈球接不住
  const ev = catchWhenNear(m, b1, ball, 0.2 * DODGE.bulletSpeed + 34);
  assert.ok(ev.some((e) => e.type === 'hit' && e.id === b1.id), '子彈球：太早按就被打中');
  // 同樣提早 0.2 秒，普通火球接得住
  const d2 = dodgeDuel();
  d2.b1.x = MID_X + 420;
  throwAt(d2.m, d2.r1, DODGE.chargeTime + 0.05);
  assert.ok(d2.ball.power && !d2.ball.special);
  const ev2 = catchWhenNear(d2.m, d2.b1, d2.ball, 0.2 * DODGE.powerSpeed + 34);
  assert.ok(ev2.some((e) => e.type === 'catch'), '火球：提早 0.2 秒接得住');
});

test('必殺球（躺平兔）全壘打：一路打穿，同一顆球打中兩個人', () => {
  const { m, b1, b2, ball } = special('rabbit', (d) => {
    Object.assign(d.b1, { x: MID_X + 120, y: MID_Y });
    Object.assign(d.b2, { x: MID_X + 330, y: MID_Y });
  });
  const ev = until(m, 'roundWin', 2);
  const hits = ev.filter((e) => e.type === 'hit').map((e) => e.id);
  assert.deepEqual(hits, [b1.id, b2.id]);
  assert.ok(b1.out && b2.out);
  assert.ok(!ball.live || ball.special === 'pierce');
});

test('必殺球（水豚）佛系一停：球先停在半空，再突然衝向對手', () => {
  const { m, b1, ball } = special('capybara', (d) => { d.b1.y = MID_Y + 200; });
  steps(m, DODGE.zenHold * 0.7);
  assert.ok(ball.live && Math.hypot(ball.vx, ball.vy) < DODGE.zenSlow * 0.4, '停在半空');
  const ev = until(m, 'zenGo', 1);
  assert.ok(ev.some((e) => e.type === 'zenGo'));
  assert.ok(Math.abs(Math.hypot(ball.vx, ball.vy) - DODGE.zenSpeed) < 1);
  const hit = until(m, 'hit', 1).find((e) => e.type === 'hit');
  assert.ok(hit && hit.id === b1.id, '衝向偏旁邊的對手也打得中');
});

test('必殺球（浣熊）催眠枕頭：打中時旁邊的對手睡著，睡著不能動也不能接', () => {
  const { m, b1, b2 } = special('raccoon', (d) => {
    Object.assign(d.b2, { x: MID_X + 260, y: MID_Y + 90 });
  });
  const ev = until(m, 'sleep', 2);
  const sl = ev.find((e) => e.type === 'sleep');
  assert.ok(ev.some((e) => e.type === 'hit' && e.id === b1.id));
  assert.ok(sl && sl.ids.includes(b2.id));
  assert.ok(b2.sleepT > 0);
  const x = b2.x, y = b2.y;
  m.setInput(b2.id, { mx: -1, my: 0, k: 0, d: 1 });
  steps(m, 0.5);
  assert.ok(Math.hypot(b2.x - x, b2.y - y) < 2, '睡著不能動');
  assert.equal(b2.catchT, 0, '睡著不能擺接球架式');
  steps(m, DODGE.sleepTime);
  assert.equal(b2.sleepT, 0);
});

test('必殺球（羊駝）崩潰亂竄：球左右亂竄，還是往前飛', () => {
  const { m, ball, b1 } = special('alpaca', (d) => { d.b1.x = MID_X + 520; d.b1.y = COURT.t + 60; });
  let maxDev = 0, x0 = ball.x;
  for (let i = 0; i < 30 && ball.live; i++) { m.step(1 / 60); maxDev = Math.max(maxDev, Math.abs(ball.y - MID_Y)); }
  assert.ok(maxDev > 25, `左右亂竄（偏了 ${maxDev.toFixed(0)}）`);
  assert.ok(ball.x > x0 + 250, '還是往前飛');
  assert.ok(!b1.out);
});

test('必殺球：接住對手的必殺球，自己的必殺氣直接集滿', () => {
  const { m, b1, ball } = special('cat', (d) => { d.b1.sp = 0; });
  const ev = catchWhenNear(m, b1, ball, 0.1 * DODGE.homingSpeed + 34);
  const c = ev.find((e) => e.type === 'catch');
  assert.ok(c && c.special === 'homing');
  assert.equal(b1.sp, 1);
});

test('必殺球：電腦也會丟必殺球；六種角色一起打完整場不出錯', () => {
  const charas = Object.keys(SPECIALS);
  const entries = Array.from({ length: 8 }, (_, i) => ({ id: 'b' + i, name: 'B' + i, color: '#f00', chara: charas[i % 6], bot: true }));
  const kinds = new Set();
  let specials = 0, done = false;
  for (let seed = 1; seed <= 3; seed++) {
    const m = new DodgeMatch(entries, 5, { rand: rng(seed), balls: 3 });
    for (let t = 0; t < 900 && m.state !== 'done'; t += 1 / 30) {
      m.step(1 / 30);
      for (const e of m.drainEvents()) if (e.type === 'special') { specials++; kinds.add(e.kind); }
      for (const b of m.balls) assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y), '球的位置正常');
    }
    done = done || m.state === 'done';
  }
  assert.ok(done, '比賽打得完');
  assert.ok(specials >= 6, `電腦丟了 ${specials} 次必殺球`);
  assert.ok(kinds.size >= 4, `出現過 ${[...kinds].join('、')}`);
});

const runTo = (g, state, max = 20) => { for (let t = 0; t < max && g.state !== state; t += 1 / 60) g.step(1 / 60); };

test('快槍手：還沒喊「開槍」就按算犯規；假口令按下去也是犯規', () => {
  const g = new DrawGame(people(3), { rounds: 5, fakes: false, rand: rng(2) });
  runTo(g, 'ready');
  assert.equal(g.shoot('p0'), 'foul');
  assert.equal(g.shoot('p0'), null, '同一回合只能開一槍');
  runTo(g, 'fire');
  assert.equal(g.cue.text, CUE);
  steps(g, 0.3);
  const t1 = g.shoot('p1');
  steps(g, 0.1);
  const t2 = g.shoot('p2');
  assert.ok(t1 > 0.25 && t1 < 0.35, `反應時間 ${t1}`);
  assert.ok(t2 > t1);
  runTo(g, 'result');
  const r = g.lastResult;
  assert.equal(r.winner, 'p1');
  const pts = Object.fromEntries(g.players.map((p) => [p.id, p.pts]));
  assert.deepEqual(pts, { p0: -1, p1: 2, p2: 1 }, '3 人：2、1 分，犯規扣 1');
  // 假口令
  let fooled = false;
  for (let seed = 1; seed < 40 && !fooled; seed++) {
    const f = new DrawGame(people(2), { rounds: 5, fakes: true, rand: rng(seed) });
    runTo(f, 'ready');
    for (let t = 0; t < 8 && f.state === 'ready'; t += 1 / 60) {
      f.step(1 / 60);
      if (f.cue && f.cue.fake) {
        assert.ok(FAKES.includes(f.cue.text));
        assert.equal(f.shoot('p0'), 'foul');
        const ev = f.drainEvents();
        assert.ok(ev.some((e) => e.type === 'foul' && e.fake));
        fooled = true;
        break;
      }
    }
  }
  assert.ok(fooled, '有出現假口令');
});

test('快槍手：網路延遲補償——晚到的訊息往回推，但不會推到開槍之前（最多補 0.25 秒）', () => {
  const g = new DrawGame(people(2), { rounds: 5, fakes: false, rand: rng(3) });
  runTo(g, 'fire');
  steps(g, 0.4);
  const t = g.shoot('p0', 0.1);
  assert.ok(Math.abs(t - 0.3) < 0.03, `補償後 ${t}`);
  const g2 = new DrawGame(people(2), { rounds: 5, fakes: false, rand: rng(3) });
  runTo(g2, 'fire');
  steps(g2, 0.1);
  assert.equal(g2.shoot('p0', DRAW.maxLag), 'foul', '補償後早於開槍＝犯規');
  const g3 = new DrawGame(people(2), { rounds: 5, fakes: false, rand: rng(3) });
  runTo(g3, 'fire');
  steps(g3, 1);
  const t3 = g3.shoot('p0', 5);
  assert.ok(Math.abs(t3 - (1 - DRAW.maxLag)) < 0.03, '延遲上限');
});

test('快槍手：大亂鬥打完設定回合；電腦反應時間在範圍內', () => {
  const g = new DrawGame(people(5, true), { rounds: 8, fakes: true, rand: rng(9) });
  const times = [];
  let t = 0;
  while (g.state !== 'done' && t < 400) {
    g.step(1 / 60); t += 1 / 60;
    for (const e of g.drainEvents()) if (e.type === 'shot') times.push(e.t);
  }
  assert.equal(g.state, 'done');
  assert.equal(g.round, 8);
  assert.ok(times.length > 20);
  for (const x of times) assert.ok(x >= DRAW.botReact[1][0] - 0.02 && x <= DRAW.botReact[1][1] + 0.02, `電腦反應 ${x}`);
  const res = g.results();
  assert.equal(res[0].place, 1);
  for (let i = 1; i < res.length; i++) assert.ok(res[i].pts <= res[i - 1].pts);
});

test('快槍手：淘汰賽——一對一、先拿 2 分晉級，單數有人輪空，一路打出冠軍', () => {
  for (const n of [2, 3, 5, 8]) {
    const g = new DrawGame(people(n, true), { mode: 'duel', fakes: true, rand: rng(n + 20) });
    let t = 0;
    while (g.state !== 'done' && t < 1500) {
      const d = g.duel;
      if (d) assert.ok(g.shooters().length === 2, '每次只有兩個人比');
      g.step(1 / 60); t += 1 / 60;
    }
    assert.equal(g.state, 'done', `${n} 人淘汰賽打得完`);
    const res = g.results();
    assert.equal(res.filter((r) => r.place === 1).length, 1, '只有一個冠軍');
    const champ = g.players.find((p) => p.alive);
    assert.equal(res[0].id, champ.id);
    assert.equal(g.players.filter((p) => p.alive).length, 1);
  }
});

test('快槍手：淘汰賽對手犯規，你就得分', () => {
  const g = new DrawGame(people(2), { mode: 'duel', fakes: false, rand: rng(5) });
  runTo(g, 'ready');
  const d = g.duel;
  g.shoot(d.a);
  runTo(g, 'result');
  assert.equal(g.lastResult.winner, d.b);
  assert.equal(g.duel.sb, 1);
});

// ── 德州撲克 ─────────────────────────────────────────

const H = (str) => str.split(' ').map((t) => card(t.slice(0, -1), '♠♥♦♣'.indexOf(t.slice(-1))));
const ev = (s) => evaluate(H(s));

test('德州撲克：牌型判斷（七張選最好的五張）', () => {
  const cases = [
    ['A♠ K♠ Q♠ J♠ 10♠ 2♥ 3♦', 8, '皇家同花順'],
    ['9♥ 8♥ 7♥ 6♥ 5♥ A♠ A♦', 8, '同花順（5～9）'],
    ['A♣ 2♣ 3♣ 4♣ 5♣ K♦ K♥', 8, '同花順（A～5）'],
    ['Q♣ Q♦ Q♥ Q♠ 3♦ 3♣ 3♥', 7, '四條 Q'],
    ['K♠ K♥ K♦ 2♣ 2♦ 9♠ 9♥', 6, '葫蘆（三張 K＋一對 9）'],
    ['K♠ K♥ K♦ 9♣ 9♦ 9♠ 2♥', 6, '葫蘆（三張 K＋一對 9）'],
    ['2♥ 7♥ 9♥ J♥ K♥ A♥ 3♠', 5, '同花（A 最大）'],
    ['A♠ 2♦ 3♣ 4♥ 5♠ K♦ K♣', 4, '順子（A～5）'],
    ['10♠ J♦ Q♣ K♥ A♠ 2♦ 2♣', 4, '順子（10～A）'],
    ['6♠ 6♦ 6♣ A♥ K♣ 2♦ 3♥', 3, '三條 6'],
    ['J♠ J♦ 4♣ 4♦ 9♥ 9♣ A♠', 2, '兩對（J 和 9）'],
    ['A♥ A♣ 9♠ 6♦ 3♣ 2♥ 7♠', 1, '一對 A'],
    ['A♠ K♦ 8♣ 7♦ 4♥ 3♣ 2♠', 0, '高牌 A'],
  ];
  for (const [s, cat, name] of cases) {
    const e = ev(s);
    assert.equal(e.cat, cat, s);
    assert.equal(e.name, name, s);
    assert.equal(e.best.length, 5, s);
    assert.equal(new Set(e.best).size, 5);
    for (const c of e.best) assert.ok(H(s).includes(c));
  }
  assert.equal(CAT_NAMES.length, 9);
});

test('德州撲克：牌型大小與踢腳牌、平手', () => {
  const order = ['A♠ K♠ Q♠ J♠ 10♠', '9♥ 8♥ 7♥ 6♥ 5♥', 'A♣ 2♣ 3♣ 4♣ 5♣', '2♠ 2♥ 2♦ 2♣ 3♠', 'K♠ K♥ K♦ 2♣ 2♦', '2♦ 7♦ 9♦ J♦ A♦', '6♣ 7♦ 8♠ 9♥ 10♣', 'A♠ 2♦ 3♣ 4♥ 5♠', '7♠ 7♥ 7♦ K♣ 2♠', 'J♠ J♦ 4♣ 4♥ A♠', 'A♥ A♣ 9♠ 6♦ 3♣', 'A♠ J♦ 8♣ 5♥ 2♠'];
  for (let i = 1; i < order.length; i++) assert.ok(ev(order[i - 1]).score > ev(order[i]).score, `${order[i - 1]} > ${order[i]}`);
  // 同樣一對比踢腳
  assert.ok(ev('A♥ A♣ K♠ 6♦ 3♣').score > ev('A♦ A♠ Q♠ J♦ 10♣').score);
  // 兩對比第二對、再比踢腳
  assert.ok(ev('J♠ J♦ 5♣ 5♥ 2♠').score > ev('J♥ J♣ 4♣ 4♦ A♠').score);
  assert.ok(ev('J♠ J♦ 4♣ 4♥ K♠').score > ev('J♥ J♣ 4♠ 4♦ Q♠').score);
  // 花色不分大小
  assert.equal(ev('A♠ K♦ 8♣ 7♦ 4♥').score, ev('A♥ K♣ 8♦ 7♠ 4♣').score);
  // 公牌比較大就用公牌（兩人平手）
  const board = H('A♠ K♠ Q♦ J♣ 10♥');
  assert.equal(evaluate([...H('2♣ 3♦'), ...board]).score, evaluate([...H('4♣ 5♦'), ...board]).score);
  assert.equal(holeName(H('K♠ K♦')), '口袋對子 K');
  assert.equal(holeName(H('7♣ A♣')), 'A 7（同花色）');
});

test('德州撲克：勝率估計大致正確（AA 對一人約八成五、72 雜色約三成多）', () => {
  const aa = equity(H('A♠ A♦'), [], 1, 3000, rng(1));
  assert.ok(aa > 0.8 && aa < 0.9, `AA ${aa}`);
  const bad = equity(H('7♠ 2♦'), [], 1, 3000, rng(2));
  assert.ok(bad > 0.28 && bad < 0.4, `72o ${bad}`);
  const nuts = equity(H('A♠ K♠'), H('Q♠ J♠ 10♠'), 3, 500, rng(3));
  assert.equal(nuts, 1, '皇家同花順穩贏');
  assert.equal(equity(H('2♣ 3♦'), H('A♠ K♠ Q♦ J♣ 10♥'), 1, 200, rng(4)) > 0.4, true, '公牌是順子，大多平分');
});

// 測試用的牌局：不讓電腦自動動作，手動控制
function table(n, opts = {}) {
  const g = new PokerGame(people(n), { rand: rng(opts.seed || 7), hands: opts.hands || 10, turnTime: 30, stack: opts.stack || 1000 });
  steps(g, POKER.dealTime + 0.05);
  return g;
}
const cur = (g) => g.current && g.current.id;
const total = (g) => g.players.reduce((s, p) => s + p.chips + p.total, 0);

test('德州撲克：盲注、說話順序（翻牌前從大盲左邊開始，之後從莊家左邊）', () => {
  const g = table(4);
  const seat = (i) => g.players[i];
  const d = g.dealer;
  const n = 4;
  assert.equal(g.sbSeat, (d + 1) % n);
  assert.equal(g.bbSeat, (d + 2) % n);
  assert.equal(seat(g.sbSeat).bet, 10);
  assert.equal(seat(g.bbSeat).bet, 20);
  assert.equal(g.pot, 30);
  assert.equal(cur(g), seat((d + 3) % n).id, '槍口位先說話');
  for (const p of g.players) assert.equal(p.hole.length, 2);
  // 大家跟注，大盲可以過牌
  assert.equal(g.act(cur(g), { a: 'call' }), null);
  assert.equal(g.act(cur(g), { a: 'call' }), null);
  assert.equal(g.act(cur(g), { a: 'call' }), null);
  assert.equal(cur(g), seat(g.bbSeat).id, '大盲最後說話');
  assert.equal(g.act(cur(g), { a: 'check' }), null);
  assert.equal(g.state, 'street');
  assert.equal(g.board.length, 3);
  assert.equal(g.pot, 80);
  steps(g, POKER.streetPause + 0.9);
  assert.equal(g.state, 'bet');
  assert.equal(cur(g), seat(g.sbSeat).id, '翻牌後從莊家左邊（小盲）開始');
  assert.equal(total(g), 4000);
});

test('德州撲克：兩個人時莊家放小盲、翻牌前先說話', () => {
  const g = table(2);
  assert.equal(g.sbSeat, g.dealer);
  assert.equal(cur(g), g.players[g.dealer].id);
  g.act(cur(g), { a: 'call' });
  g.act(cur(g), { a: 'check' });
  steps(g, POKER.streetPause + 0.9);
  assert.equal(cur(g), g.players[g.bbSeat].id, '翻牌後大盲（非莊家）先說話');
});

test('德州撲克：不合法的動作會被擋；加注至少加上一次加注的量', () => {
  const g = table(3);
  const p = g.current;
  const other = g.players.find((q) => q !== p);
  assert.equal(g.act(other.id, { a: 'call' }), '還沒輪到你');
  assert.match(g.act(p.id, { a: 'check' }), /跟注或棄牌/);
  const b = g.raiseBounds(p);
  assert.equal(b.min, 40, '大盲 20，最少加注到 40');
  assert.equal(b.max, 1000);
  g.act(p.id, { a: 'raise', amt: 25 });            // 太少會自動補到最小
  assert.equal(p.bet, 40);
  assert.equal(g.currentBet, 40);
  const q = g.current;
  assert.equal(g.raiseBounds(q).min, 60, '再加注至少 +20');
  g.act(q.id, { a: 'raise', amt: 140 });
  assert.equal(g.raiseBounds(g.current).min, 240, '加了 100，下一個至少 +100');
  assert.equal(total(g), 3000);
});

test('德州撲克：其他人都棄牌，最後一個人直接拿走底池', () => {
  const g = table(3);
  const start = Object.fromEntries(g.players.map((p) => [p.id, p.chips + p.bet]));
  const raiser = g.current;
  g.act(raiser.id, { a: 'raise', amt: 100 });
  g.act(cur(g), { a: 'fold' });
  g.act(cur(g), { a: 'fold' });
  assert.equal(g.state, 'win');
  assert.equal(g.result.fold, true);
  assert.equal(g.result.pots[0].winners[0], raiser.id);
  assert.equal(raiser.chips, start[raiser.id] + 30, '贏到盲注');
  assert.equal(total(g), 3000);
  steps(g, POKER.foldWinTime + 0.1);
  assert.equal(g.hand, 2, '下一手');
  assert.notEqual(g.dealer, null);
});

test('德州撲克：短碼全下的邊池——只能贏自己跟得到的部分', () => {
  const g = table(3, { seed: 11 });
  const [a, b, c] = g.players;
  // 手動設定籌碼與牌：a 只有 100（最大牌）、b 和 c 各有很多
  g.finish();
  const h = new PokerGame(people(3), { rand: rng(11), hands: 5 });
  const [p0, p1, p2] = h.players;
  // 重新設定這一手：清掉盲注，自己設定投入的金額與牌
  for (const p of h.players) { p.chips += p.total; p.total = 0; p.bet = 0; }
  p0.chips = 100; p1.chips = 500; p2.chips = 500;
  p0.hole = H('A♠ A♦'); p1.hole = H('K♠ K♦'); p2.hole = H('Q♠ Q♦');
  h.board = H('2♣ 7♦ 9♥ J♣ 4♠');
  for (const [p, amt] of [[p0, 100], [p1, 300], [p2, 300]]) { p.chips -= amt; p.total = amt; if (!p.chips) p.allin = true; }
  h.showdown();
  const pots = h.result.pots;
  assert.equal(pots.length, 2, '主池＋邊池');
  assert.equal(pots[0].amount, 300);
  assert.deepEqual(pots[0].winners, [p0.id]);
  assert.equal(pots[1].amount, 400);
  assert.deepEqual(pots[1].winners, [p1.id]);
  assert.equal(p0.chips, 300);
  assert.equal(p1.chips, 200 + 400);
  assert.equal(p2.chips, 200);
  assert.equal(h.pot, 0);
  void a; void b; void c;
});

test('德州撲克：平手平分底池，零頭給莊家左邊最近的人', () => {
  const h = new PokerGame(people(3), { rand: rng(12), hands: 5 });
  for (const p of h.players) { p.chips += p.total; p.total = 0; p.bet = 0; }
  const [p0, p1, p2] = h.players;
  h.board = H('A♠ K♠ Q♦ J♣ 10♥');
  p0.hole = H('2♣ 3♦'); p1.hole = H('4♣ 5♦'); p2.hole = H('6♣ 7♦');
  p2.folded = true;
  for (const [p, amt] of [[p0, 100], [p1, 100], [p2, 1]]) { p.chips -= amt; p.total = amt; }
  h.showdown();
  const pt = h.result.pots;
  assert.equal(pt.reduce((s, x) => s + x.amount, 0), 201);
  assert.ok(pt.every((x) => x.split));
  assert.equal(p0.won + p1.won, 201);
  assert.ok(Math.abs(p0.won - p1.won) === 1, '奇數的零頭只多給一個人');
  assert.equal(total(h), 3000);
});

test('德州撲克：不夠一次完整加注的全下，不會讓已經說過話的人再加注', () => {
  const g = new PokerGame(people(3), { rand: rng(21), hands: 5 });
  steps(g, POKER.dealTime + 0.05);
  // 找出第三個說話的人，讓他籌碼很短
  const first = g.current;
  g.act(first.id, { a: 'raise', amt: 100 });           // 加到 100（+80）
  const second = g.current;
  const third = g.players.find((p) => p !== first && p !== second);
  g.act(second.id, { a: 'call' });
  // third 只剩一點點：全下到 140（只多 40，不到一次完整加注 80）
  third.chips = 140 - third.bet;
  assert.equal(g.current, third);
  g.act(third.id, { a: 'allin' });
  assert.equal(g.currentBet, 140);
  assert.equal(g.current, first, '回到第一個人補 40');
  assert.equal(g.raiseBounds(first), null, '已經說過話，不能再加注');
  assert.equal(g.act(first.id, { a: 'raise', amt: 400 }), '現在只能跟注或棄牌');
  assert.equal(g.act(first.id, { a: 'call' }), null);
});

test('德州撲克：真人想太久，能過牌就過牌、要跟注就棄牌', () => {
  const g = table(3);
  const p = g.current;
  steps(g, 30.2);
  assert.equal(p.folded, true);
  assert.equal(p.timeouts, 1);
});

test('德州撲克：電腦打完整場；籌碼總數不變；輸光的人出局；照籌碼排名', () => {
  for (const n of [2, 4, 6, 8]) {
    const entries = people(n, true);
    const g = new PokerGame(entries, { rand: rng(n * 13), hands: 20 });
    let t = 0, hands = 0, showdowns = 0;
    while (g.state !== 'done' && t < 3000) {
      g.step(1 / 20); t += 1 / 20;
      assert.equal(total(g), n * POKER.stack, '籌碼不會憑空出現或消失');
      for (const p of g.players) assert.ok(p.chips >= 0);
      for (const e of g.drainEvents()) { if (e.type === 'hand') hands++; if (e.type === 'showdown') showdowns++; }
    }
    assert.equal(g.state, 'done', `${n} 人打得完`);
    assert.ok(hands >= 2);
    assert.ok(showdowns >= 1, '有攤牌');
    const res = g.results();
    assert.equal(res[0].place, 1);
    for (let i = 1; i < res.length; i++) {
      const a = res[i - 1], b = res[i];
      assert.ok((a.out ? 1 : 0) <= (b.out ? 1 : 0));
      if (!a.out && !b.out) assert.ok(a.chips >= b.chips);
    }
    for (const r of res) if (r.out) assert.equal(r.chips, 0);
  }
});

test('德州撲克：盲注每幾手升一級', () => {
  const g = new PokerGame(people(3, true), { rand: rng(5), hands: 30 });
  const levels = new Set();
  let t = 0;
  while (g.state !== 'done' && g.hand <= POKER.levelEvery * 2 + 1 && t < 3000) {
    levels.add(`${g.sb}/${g.bb}`);
    g.step(1 / 20); t += 1 / 20;
  }
  assert.ok(levels.has('10/20'));
  if (g.hand > POKER.levelEvery) assert.ok(levels.has(`${POKER.blinds[1][0]}/${POKER.blinds[1][1]}`));
});

test('德州撲克：提早結束時這一手的籌碼退回', () => {
  const g = table(4);
  g.act(cur(g), { a: 'raise', amt: 200 });
  g.finish();
  assert.equal(g.state, 'done');
  assert.equal(g.players.reduce((s, p) => s + p.chips, 0), 4000);
  assert.equal(g.pot, 0);
});

// ── 出招特效（js/moves.js）─────────────────────────────
// 不開瀏覽器：用一個什麼都接受的假畫布，確定六個角色的出招都畫得出來、時間到會消失

function fakeCtx() {
  const calls = { n: 0 };
  const grad = { addColorStop() {} };
  const ctx = new Proxy({}, {
    get(t, k) {
      if (k === 'calls') return calls;
      if (k in t) return t[k];
      if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => grad;
      if (k === 'measureText') return () => ({ width: 10 });
      return () => { calls.n++; };
    },
    set(t, k, v) { t[k] = v; return true; },
  });
  return ctx;
}

test('出招特效：六個角色都有自己的出招，畫得出來、時間到會消失', async () => {
  const { FX } = await import('../js/fx.js');
  const { playMove, MOVE_WORDS } = await import('../js/moves.js');
  const { CHARACTERS } = await import('../js/characters.js');
  for (const c of CHARACTERS) {
    assert.ok(MOVE_WORDS[c.id], `${c.id} 要有出招的狀聲字`);
    for (const big of [false, true]) {
      const fx = new FX();
      const mv = playMove(fx, c.id, 400, 300, big ? Math.PI : 0.3, { scale: 1, big });
      assert.equal(mv.chara, c.id);
      assert.equal(fx.moves.length, 1);
      assert.ok(fx.parts.length > 0, `${c.id} 出招要噴東西出來`);
      const ctx = fakeCtx();
      for (let i = 0; i < 90; i++) {
        fx.update(1 / 60);
        fx.drawGround(ctx);
        fx.drawAir(ctx);
      }
      assert.ok(ctx.calls.n > 50, `${c.id} 出招要有畫東西`);
      assert.equal(fx.moves.length, 0, `${c.id} 出招 1.5 秒內要結束`);
    }
  }
  // 不認得的角色：退回柴柴的出招，不會壞掉
  const fx = new FX();
  assert.equal(playMove(fx, 'nobody', 0, 0, 0).chara, 'dog');
});

test('出招特效：必殺版比較大、比較久', async () => {
  const { FX } = await import('../js/fx.js');
  const { playMove } = await import('../js/moves.js');
  const a = playMove(new FX(), 'rabbit', 0, 0, 0);
  const b = playMove(new FX(), 'rabbit', 0, 0, 0, { big: true });
  assert.ok(b.life > a.life);
  assert.ok(b.z > a.z);
});

test('出招特效：剛出招的角色短時間內換成拿東西的圖', async () => {
  const { markAttack, attacking } = await import('../js/moves.js');
  assert.equal(attacking('test-x'), false);
  markAttack('test-x');
  assert.equal(attacking('test-x'), true);
  assert.equal(attacking('test-x', 0), false);
});

test('躲避球：必殺球出手時送出 special 事件（主機用來播切入畫面）', () => {
  for (const c of Object.keys(SPECIALS)) {
    const d = special(c);
    const ev = d.m.drainEvents();
    const sp = ev.find((e) => e.type === 'special');
    assert.ok(sp, c);
    assert.equal(sp.chara, c);
    assert.equal(sp.name, SPECIALS[c].name);
    assert.ok(Number.isFinite(sp.a));
    const th = ev.find((e) => e.type === 'throw');
    assert.equal(th.special, SPECIALS[c].kind);
  }
});
