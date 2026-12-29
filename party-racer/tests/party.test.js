// 摔角擂台、三對三足球、吹牛骰、找臥底的規則測試：node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SumoMatch, STAGES, SUMO, SUMO_ITEMS, CENTER, RING, FLOOR, stageById } from '../js/sumo.js';
import { SoccerMatch, SOC, FIELD, GOAL, MID, PITCHES, assignTeams, pitchById } from '../js/soccer.js';
import { DiceGame, bidHigher, countFace, minQtyFor, diceBot, dieHTML, DICE } from '../js/dice.js';
import { SpyGame, WORD_PAIRS, SPY, spyCount, BLANK_LINES, BLANK_MIN } from '../js/spy.js';

function rng(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const people = (n, bot = false) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, color: '#f00', chara: 'cat', bot }));
const steps = (g, seconds, dt = 1 / 60) => { for (let i = 0; i < Math.round(seconds / dt); i++) g.step(dt); };

// ── 摔角擂台 ─────────────────────────────────────────

test('摔角：倒數後才能動，衝撞把人撞得翻過圍繩飛出場外，最後還在台上的人拿下回合', () => {
  const m = new SumoMatch(STAGES[0], people(2), 3, { rand: rng(1), items: false });
  const [a, b] = m.players;
  m.setInput('p0', { mx: 1, my: 0 });
  steps(m, 1);
  assert.equal(m.state, 'countdown');
  assert.equal(Math.round(a.vx), 0, '倒數時不能動');
  steps(m, SUMO.countdown);
  assert.equal(m.state, 'fight');
  // A 在中間偏右、B 在 A 右邊靠圍繩：A 往右衝撞
  a.x = CENTER.x + 60; a.y = CENTER.y; b.x = CENTER.x + 150; b.y = CENTER.y;
  a.vx = a.vy = b.vx = b.vy = 0;
  m.setInput('p1', { mx: 0, my: 0 });
  m.setInput('p0', { mx: 1, my: 0, d: 1 });
  let out = null;
  for (let i = 0; i < 240 && !out; i++) {
    m.step(1 / 60);
    if (i === 2) m.setInput('p0', { mx: 0, my: 0, d: 0 });
    for (const e of m.drainEvents()) if (e.type === 'out') out = e;
  }
  assert.ok(out, 'B 應該被丟出場外');
  assert.equal(out.id, 'p1');
  assert.equal(out.by, 'p0', '算 A 丟的');
  assert.equal(out.side, 'e', '從右邊的圍繩翻出去');
  steps(m, SUMO.fallTime + 0.1);
  assert.ok(!b.alive && b.x > CENTER.x + RING.apron, '落在擂台外面的場邊');
  assert.ok(b.x <= FLOOR.x1 && b.y >= FLOOR.y0 && b.y <= FLOOR.y1, '不會飛出畫面');
  assert.equal(m.state, 'roundEnd');
  assert.equal(a.pts, 1);
  assert.equal(a.ko, 1);
  assert.equal(b.falls, 1);
  steps(m, SUMO.roundEnd + 0.1);
  assert.equal(m.round, 2, '進入下一回合');
  assert.ok(m.players.every((p) => p.alive && !p.falling), '下一回合大家都回到台上');
});

test('摔角：慢慢撞上圍繩會被彈回來，撞得快一點會「彈繩衝撞」回彈加速', () => {
  const m = new SumoMatch(STAGES[0], people(2), 3, { rand: rng(2), items: false });
  steps(m, SUMO.countdown + 0.05);
  const [a, b] = m.players;
  b.x = CENTER.x - 200; b.y = CENTER.y + 200;
  // 慢慢靠過去：被擋住、往回推一點，不會翻出去
  a.x = CENTER.x + RING.half - SUMO.radius - 1; a.y = CENTER.y; a.vx = 120; a.vy = 0;
  m.step(1 / 60);
  assert.ok(a.alive && !a.falling, '慢的不會翻出去');
  assert.ok(a.x <= CENTER.x + RING.half - SUMO.radius + 1e-6, '被圍繩擋住');
  assert.ok(a.vx < 0 && a.vx > -120, '往回彈一點');
  assert.equal(a.dashT, 0, '慢的不算彈繩衝撞');
  // 用走路的最快速度撞上去：彈回來而且變成衝撞
  a.x = CENTER.x; a.y = CENTER.y - RING.half + SUMO.radius + 1; a.vx = 0; a.vy = -SUMO.maxSpeed;
  m.drainEvents();
  const evs = [];
  m.step(1 / 60);
  evs.push(...m.drainEvents());
  assert.ok(!a.falling, '自己走路撞繩不會翻出去');
  assert.ok(a.vy >= SUMO.ropeRun * 0.95, `彈回來而且更快（${a.vy.toFixed(0)}）`);
  assert.ok(a.dashT > 0, '回彈算衝撞');
  const rope = evs.find((e) => e.type === 'rope');
  assert.ok(rope && rope.side === 'n' && rope.run, '回報撞到哪一邊的繩子');
});

// 擺好兩個人：B 背靠右邊的繩子，A 在 B 左邊 gap 的地方往右衝撞（貼身 gap 小、助跑 gap 大）
function ropeHit(m, { gap, brace }) {
  const [a, b] = m.players;
  const lim = RING.half - SUMO.radius;
  b.x = CENTER.x + lim - 1; b.y = CENTER.y; b.vx = b.vy = 0;
  a.x = b.x - SUMO.radius * 2 - gap; a.y = CENTER.y; a.vx = a.vy = 0;
  a.dashCd = 0; a.dashHeld = false; b.dashCd = 0; b.dashHeld = false;
  m.setInput('p1', brace ? { mx: -1, my: 0 } : { mx: 0, my: 0 });
  m.setInput('p0', { mx: 1, my: 0, d: 1 });
  m.drainEvents();
  const evs = [];
  for (let i = 0; i < 90; i++) {
    m.step(1 / 60);
    if (i === 1) m.setInput('p0', { mx: 0, my: 0, d: 0 });
    evs.push(...m.drainEvents());
    if (evs.some((e) => e.type === 'out')) break;
  }
  return evs;
}

test('摔角：被逼到繩邊時把搖桿往中間推＝撐住，貼身衝撞撞不出去，還會彈繩衝撞撞回去', () => {
  const m = new SumoMatch(STAGES[0], people(2), 3, { rand: rng(11), items: false });
  steps(m, SUMO.countdown + 0.05);
  const [, b] = m.players;
  // 沒撐：貼身衝撞也會被撞出去
  const loose = ropeHit(m, { gap: 2, brace: false });
  assert.ok(loose.some((e) => e.type === 'out' && e.id === 'p1'), '沒撐住會被撞出場外');
  // 新的一回合、繩子還很緊：撐住就撐得住
  steps(m, SUMO.fallTime + SUMO.roundEnd + SUMO.countdown + 0.2);
  assert.equal(m.state, 'fight');
  m.setInput('p1', { mx: -1, my: 0 });
  b.x = CENTER.x + RING.half - SUMO.radius - 1; b.y = CENTER.y;
  m.step(1 / 60);
  assert.ok(b.brace, '背靠繩子、搖桿往中間推＝撐住');
  const held = ropeHit(m, { gap: 2, brace: true });
  assert.ok(!held.some((e) => e.type === 'out'), '撐住了，貼身衝撞撞不出去');
  assert.ok(held.some((e) => e.type === 'brace' && e.id === 'p1'), '有「撐住」事件');
  assert.ok(held.some((e) => e.type === 'rope' && e.id === 'p1' && e.run), '撐住後彈繩衝撞撞回去');
  assert.ok(b.alive && !b.falling);
  assert.ok(b.braces >= 1);
});

test('摔角：撞撐住的人要助跑才有全力，貼身原地衝撞力道比較小；沒撐住就是全力', () => {
  const m = new SumoMatch(STAGES[0], people(2), 3, { rand: rng(12), items: false });
  steps(m, SUMO.countdown + 0.05);
  const [a, b] = m.players;
  const lim = RING.half - SUMO.radius;
  let braced = true;
  const push = (age, bx = CENTER.x + lim - 5) => {
    a.x = bx - 60; a.y = CENTER.y; b.x = bx; b.y = CENTER.y;
    a.vx = SUMO.dashSpeed; a.vy = 0; b.vx = b.vy = 0; a.dashT = 0.1; b.dashT = 0; a.dashAge = age; a.fromRope = false;
    b.brace = braced; a.chairUntil = -99;
    m.collide();
    return b.vx;
  };
  const near = push(0), far = push(SUMO.runUp);
  assert.ok(far > near + 100, `助跑撞得比較遠（${near.toFixed(0)} → ${far.toFixed(0)}）`);
  braced = false;
  const farLoose = push(SUMO.runUp), nearLoose = push(0);
  assert.ok(Math.abs(nearLoose - farLoose) < 1, `沒撐住：貼身衝撞一樣是全力（${nearLoose.toFixed(0)}）`);
  assert.ok(nearLoose > far, '沒撐住比撐住飛得遠');
  assert.equal(m.dashPower({ dashAge: 0 }), SUMO.pointBlank);
  assert.equal(m.dashPower({ dashAge: 1 }), 1);
});

test('摔角：背靠繩子時對方衝過來，你也衝撞迎上去＝反摔，把他摔回去暈一下', () => {
  const m = new SumoMatch(STAGES[0], people(2), 3, { rand: rng(13), items: false });
  steps(m, SUMO.countdown + 0.05);
  const [a, b] = m.players;
  const lim = RING.half - SUMO.radius;
  b.x = CENTER.x + lim - 10; b.y = CENTER.y; b.vx = b.vy = 0;
  a.x = b.x - 190; a.y = CENTER.y; a.vx = a.vy = 0;
  a.dashCd = b.dashCd = 0;
  m.setInput('p0', { mx: 1, my: 0, d: 1 });       // A 衝過去
  m.step(1 / 60);
  m.setInput('p0', { mx: 0, my: 0, d: 0 });
  m.setInput('p1', { mx: -1, my: 0, d: 1 });      // B 從繩邊迎上去
  const evs = [];
  for (let i = 0; i < 20; i++) { m.step(1 / 60); evs.push(...m.drainEvents()); if (i === 1) m.setInput('p1', { mx: 0, my: 0, d: 0 }); }
  const c = evs.find((e) => e.type === 'counter');
  assert.ok(c && c.id === 'p1' && c.v === 'p0', '反摔成功');
  assert.ok(a.stunT > 0, 'A 被摔得暈頭轉向');
  assert.ok(a.vx < -200, `A 往回飛（${a.vx.toFixed(0)}）`);
  assert.ok(b.alive && !b.falling, 'B 沒被撞出去');
  assert.ok(b.dashCd <= SUMO.counterCd, 'B 的衝撞馬上可以再用');
  assert.equal(b.counters, 1);
  // 暈的時候推搖桿、按衝撞都沒用
  m.setInput('p0', { mx: 1, my: 0, d: 1 });
  const before = a.dashT;
  m.step(1 / 60);
  assert.equal(a.dashT, before, '暈的時候不能衝撞');
});

test('摔角：打越久繩子越鬆，翻出去需要的速度越低，但永遠比走路快', () => {
  const m = new SumoMatch(STAGES[0], people(2), 3, { rand: rng(3) });
  assert.equal(m.ejectSpeed(0), SUMO.eject0);
  assert.equal(m.ejectSpeed(SUMO.looseStart), SUMO.eject0);
  assert.ok(m.ejectSpeed(SUMO.looseStart + SUMO.looseTime / 2) < SUMO.eject0);
  assert.equal(m.ejectSpeed(999), SUMO.eject1);
  for (const st of STAGES) {
    const mm = new SumoMatch(st, people(2), 3, { rand: rng(3) });
    assert.ok(mm.ejectSpeed(999) > SUMO.maxSpeed, `${st.name}：自己走不會翻出去`);
  }
  // 開始變鬆時會通知一次
  const mm = new SumoMatch(STAGES[0], people(2), 3, { rand: rng(3), items: false });
  const seen = [];
  for (let i = 0; i < 60 * (SUMO.countdown + SUMO.looseStart + 2); i++) {
    for (const p of mm.players) { p.x = CENTER.x + (p.id === 'p0' ? -80 : 80); p.y = CENTER.y; p.vx = p.vy = 0; }
    mm.step(1 / 60);
    seen.push(...mm.drainEvents().map((e) => e.type));
  }
  assert.equal(seen.filter((t) => t === 'loose').length, 1);
});

test('摔角：屋頂擂台會先警告再起風，風把站著的人往同一邊吹', () => {
  const st = stageById('roof');
  const m = new SumoMatch(st, people(2), 3, { rand: rng(3), items: false });
  steps(m, SUMO.countdown + 0.05);
  const [a, b] = m.players;
  const seen = [];
  let blowAt = null;
  for (let i = 0; i < 60 * 12 && !blowAt; i++) {
    a.x = CENTER.x - 80; a.y = CENTER.y; b.x = CENTER.x + 80; b.y = CENTER.y;
    a.vx = a.vy = b.vx = b.vy = 0;
    m.step(1 / 60);
    for (const e of m.drainEvents()) { seen.push(e.type); if (e.type === 'wind') blowAt = e; }
  }
  assert.ok(blowAt, '開打後幾秒內要起風');
  assert.ok(seen.indexOf('windWarn') >= 0 && seen.indexOf('windWarn') < seen.indexOf('wind'), '先警告再吹');
  assert.equal(m.wind.phase, 'blow');
  a.vx = a.vy = b.vx = b.vy = 0;
  m.step(1 / 60);
  const ux = Math.cos(m.wind.a), uy = Math.sin(m.wind.a);
  assert.ok(a.vx * ux + a.vy * uy > 0 && b.vx * ux + b.vy * uy > 0, '兩個人都被往風的方向推');
  steps(m, st.wind.blow + 0.1);
  assert.equal(m.wind.phase, 'calm', '吹一陣子就停');
});

test('摔角：道具會冒出來；蛋白粉變大變重、能量飲料縮短衝撞冷卻、鐵椅讓下一撞加倍、香蕉皮讓人滑走', () => {
  const m = new SumoMatch(STAGES[0], people(2), 3, { rand: rng(4) });
  steps(m, SUMO.countdown + SUMO.itemFirst + 0.1);
  assert.ok(m.items.length >= 1, '開打幾秒後台上有道具');
  const [a, b] = m.players;
  const place = (kind) => { m.items = [{ id: 99, kind, x: a.x, y: a.y, born: m.time }]; m.step(1 / 60); };
  place('protein');
  assert.ok(m.time < a.giantUntil, '喝到蛋白粉');
  assert.ok(m.radiusOf(a) > SUMO.radius, '變大');
  // 大的撞小的：小的飛得比較遠
  a.x = CENTER.x - 60; a.y = CENTER.y; b.x = CENTER.x + 10; b.y = CENTER.y;
  a.vx = 300; a.vy = 0; b.vx = -300; b.vy = 0;
  m.items = [];
  m.collide();
  assert.ok(b.vx > 0 && Math.abs(b.vx) > Math.abs(a.vx), '大的把小的撞回去');
  a.giantUntil = -99;
  place('energy');
  m.setInput('p0', { mx: 1, my: 0, d: 1 });
  m.step(1 / 60);
  assert.ok(a.dashCd <= SUMO.energyCd + 1e-9, '能量飲料：衝撞冷卻變短');
  m.setInput('p0', { mx: 0, my: 0, d: 0 });
  steps(m, 0.5);
  // 鐵椅：同樣的衝撞，拿鐵椅的把人撞得比較快；用一次就沒了
  const hit = (chair) => {
    a.x = CENTER.x - 60; a.y = CENTER.y; b.x = CENTER.x; b.y = CENTER.y;
    a.vx = SUMO.dashSpeed; a.vy = 0; b.vx = b.vy = 0; a.dashT = 0.1; b.dashT = 0;
    a.chairUntil = chair ? m.time + 5 : -99;
    m.drainEvents();
    m.collide();
    return { v: b.vx, evs: m.drainEvents() };
  };
  const plain = hit(false), withChair = hit(true);
  assert.ok(withChair.v > plain.v + 100, `鐵椅撞得更遠（${plain.v.toFixed(0)} → ${withChair.v.toFixed(0)}）`);
  assert.ok(withChair.evs.some((e) => e.type === 'chair'), '有鐵椅的音效事件');
  assert.ok(a.chairUntil < m.time, '鐵椅用一次就沒了');
  place('chair');
  assert.ok(m.time < a.chairUntil, '撿到鐵椅');
  place('banana');
  assert.ok(a.slipT > 0, '踩到香蕉皮');
  const v0 = Math.hypot(a.vx, a.vy);
  assert.ok(v0 >= 240, '滑出去');
  m.setInput('p0', { mx: -1, my: 0, d: 1 });
  m.step(1 / 60);
  assert.equal(a.dashT, 0, '滑行中不能衝撞');
  assert.ok(Object.keys(SUMO_ITEMS).every((k) => SUMO_ITEMS[k].name && SUMO_ITEMS[k].icon));
});

test('摔角：關掉道具就不會冒道具', () => {
  const m = new SumoMatch(STAGES[0], people(3, true), 3, { rand: rng(5), items: false });
  steps(m, SUMO.countdown + 20);
  assert.equal(m.items.length, 0);
});

test('摔角：電腦玩家打完整場（每種擂台），名次照回合數排，丟出去的人都落在場邊', () => {
  for (const st of STAGES) {
    const m = new SumoMatch(st, people(5, true), 3, { rand: rng(7) });
    let lands = 0;
    for (let i = 0; i < 400 * 60 && m.state !== 'done'; i++) {
      m.step(1 / 60);
      for (const e of m.drainEvents()) {
        if (e.type !== 'land') continue;
        lands++;
        const out = Math.abs(e.x - CENTER.x) > RING.half || Math.abs(e.y - CENTER.y) > RING.half;
        assert.ok(out, `${st.name}：落點要在圍繩外`);
        assert.ok(e.x >= FLOOR.x0 && e.x <= FLOOR.x1 && e.y >= FLOOR.y0 && e.y <= FLOOR.y1, `${st.name}：落點在場內`);
      }
    }
    assert.equal(m.state, 'done', `${st.name} 要打完`);
    assert.ok(lands >= 3 * 4, `${st.name}：每回合有 4 個人被丟出去`);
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

// 擺好一個射門：shooter 站在球後面往 dir 踢；回傳進球事件（沒進回傳 null）
function soccerShot(m, shooter, x, y, dir) {
  shooter.x = x; shooter.y = y; shooter.vx = shooter.vy = 0; shooter.kickCd = 0;
  Object.assign(m.ball, { x: x + dir * (SOC.pr + SOC.br + 4), y, vx: 0, vy: 0 });
  m.setInput(shooter.id, { mx: dir, my: 0, k: 1 });
  m.step(1 / 60);
  m.setInput(shooter.id, { mx: 0, my: 0, k: 0 });
  let goal = null;
  for (let i = 0; i < 180 && !goal; i++) { m.step(1 / 60); for (const e of m.drainEvents()) if (e.type === 'goal') goal = e; }
  return goal;
}

test('足球：對方射門擦到防守球員身體才進，算射門的人進球（不算烏龍）', () => {
  const m = new SoccerMatch(people(2), 3, { rand: rng(11), botInput: null });
  steps(m, SOC.countdown + 0.05);
  const red = m.players.find((p) => p.team === 'red');
  const blue = m.players.find((p) => p.team === 'blue');
  // 藍隊往左（紅隊球門）射，紅隊球員站在球路上偏一點：球擦到他身上還是進了
  red.x = FIELD.l + 120; red.y = MID.y + 30; red.vx = red.vy = 0;
  const goal = soccerShot(m, blue, FIELD.l + 380, MID.y, -1);
  assert.ok(goal, '要進球');
  assert.equal(goal.team, 'blue');
  assert.equal(goal.by, blue.id, '算射門的藍隊球員進球');
  assert.equal(goal.own, false);
  assert.equal(goal.via, red.id, '記下擦到誰');
  assert.equal(blue.goals, 1);
  assert.equal(red.own, 0);
});

test('足球：自己踢進自家球門、或自己把球帶進自家球門，還是烏龍球', () => {
  const m = new SoccerMatch(people(2), 3, { rand: rng(12), botInput: null });
  steps(m, SOC.countdown + 0.05);
  const red = m.players.find((p) => p.team === 'red');
  const blue = m.players.find((p) => p.team === 'blue');
  blue.x = FIELD.r - 100; blue.y = 150;
  // 紅隊球員往左踢進自家（左邊）球門
  const g1 = soccerShot(m, red, FIELD.l + 300, MID.y, -1);
  assert.ok(g1 && g1.team === 'blue' && g1.own && g1.by === red.id, '自己踢進去＝烏龍');
  assert.equal(red.own, 1);
  steps(m, SOC.goalPause + SOC.kickoff + 0.2);
  // 藍隊很久以前踢過球，紅隊球員自己用身體把球帶進自家球門：也是烏龍
  m.ball.lastKick = { id: blue.id, team: 'blue', t: m.clock - SOC.deflectTime - 1 };
  red.x = FIELD.l + 60; red.y = MID.y; red.vx = -200; red.vy = 0;
  Object.assign(m.ball, { x: FIELD.l + 60 - SOC.pr - SOC.br + 2, y: MID.y, vx: -150, vy: 0, lastTouch: red.id, lastTeam: 'red' });
  let g2 = null;
  for (let i = 0; i < 120 && !g2; i++) { m.setInput(red.id, { mx: -1, my: 0 }); m.step(1 / 60); for (const e of m.drainEvents()) if (e.type === 'goal') g2 = e; }
  assert.ok(g2 && g2.own && g2.by === red.id, '自己帶進去＝烏龍');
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
  steps(m, 2 * 60 + 120);  // 每次進球會暫停約 4 秒（不算比賽時間）
  assert.equal(m.state, 'done');
  assert.ok(m.score.red + m.score.blue > 0, '電腦要會進球');
  const res = m.results();
  assert.equal(res.length, 6);
  const w = m.winner();
  if (w) assert.ok(res.filter((r) => r.place === 1).every((r) => r.team === w));
});

test('足球：球場的球滾的距離不一樣（冰面最長），頂樓跟草地一樣', () => {
  const roll = (id) => {
    const m = new SoccerMatch(people(2), 3, { rand: rng(8), pitch: pitchById(id) });
    m.state = 'play';
    for (const p of m.players) { p.x = MID.x; p.y = FIELD.t + 40; }
    Object.assign(m.ball, { x: 300, y: MID.y, vx: 600, vy: 0 });
    for (let i = 0; i < 60; i++) m.step(1 / 60);
    return m.ball.x - 300;
  };
  const [g, i, r] = ['grass', 'ice', 'roof'].map(roll);
  assert.ok(g < i, `草地 ${g.toFixed(0)} < 冰面 ${i.toFixed(0)}`);
  assert.equal(PITCHES.length, 3, '場地最多三個');
  assert.equal(PITCHES[0].id, 'roof', '辦公室場地（頂樓天台）排第一個、是預設');
  assert.equal(Math.round(r), Math.round(g), '頂樓的人工草皮跟草地一樣好踢');
});

test('足球：衝刺接射門是火焰射門，球比較快，打到對手會讓他暈', () => {
  const m = new SoccerMatch(people(2), 3, { rand: rng(9), teams: new Map([['p0', 'red'], ['p1', 'blue']]) });
  m.state = 'play';
  const [a, v] = m.players;
  // 普通射門
  a.x = 600; a.y = MID.y; Object.assign(m.ball, { x: 600 + SOC.pr + SOC.br + 2, y: MID.y, vx: 0, vy: 0 });
  v.x = 200; v.y = 200;
  m.setInput('p0', { mx: 1, my: 0, k: 1 });
  m.step(1 / 60);
  const normal = Math.hypot(m.ball.vx, m.ball.vy);
  assert.equal(m.ball.fire, 0, '普通射門不會著火');
  // 衝刺＋射門
  m.setInput('p0', { mx: 0, my: 0, k: 0, d: 0 });
  for (let i = 0; i < 30; i++) m.step(1 / 60);
  a.x = 600; a.y = MID.y; a.vx = a.vy = 0; a.kickCd = 0; a.dashCd = 0;
  Object.assign(m.ball, { x: 600 + SOC.pr + SOC.br + 2, y: MID.y, vx: 0, vy: 0 });
  m.setInput('p0', { mx: 1, my: 0, k: 1, d: 1 });
  m.step(1 / 60);
  assert.ok(m.ball.fire > 0, '火焰射門');
  assert.ok(Math.hypot(m.ball.vx, m.ball.vy) > normal * 1.2, '比普通射門快');
  // 對手站在球路上
  m.setInput('p0', { mx: 0, my: 0, k: 0, d: 0 });
  v.x = m.ball.x + 120; v.y = MID.y; v.vx = v.vy = 0;
  let burn = null;
  for (let i = 0; i < 20 && !burn; i++) { m.step(1 / 60); for (const e of m.drainEvents()) if (e.type === 'burn') burn = e; }
  assert.ok(burn, '火焰球打到對手');
  assert.equal(burn.id, 'p1');
  assert.ok(v.stunT > 0, '對手暈了');
  assert.equal(m.ball.fire, 0, '火熄掉');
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

test('吹牛骰：開骰停一下就直接下一局，不再有懲罰卡', () => {
  const g = new DiceGame([...people(1), ...people(3, true).map((p, i) => ({ ...p, id: 'b' + i }))], 4, { rand: rng(37), turnTime: 5 });
  const states = new Set();
  for (let t = 0; t < 1500 && g.state !== 'done'; t += 0.1) {
    g.step(0.1);
    states.add(g.state);
    for (const e of g.drainEvents()) assert.ok(e.type !== 'punish' && e.type !== 'card', '不會跳出懲罰卡');
  }
  assert.equal(g.state, 'done');
  assert.deepEqual([...states].sort(), ['bid', 'done', 'reveal', 'roll']);
  assert.equal(g.players.reduce((s, p) => s + p.pen, 0), 4, '每局罰一杯照算');
  assert.equal(g.act('a0', { a: 'pick', k: 'truth' }) !== null, true, '舊的選卡指令不會被接受');
});

// ── 找臥底 ───────────────────────────────────────────

test('找臥底：白板——5 人以上才有、沒有詞、跟臥底同一隊；開票紀錄照投票順序', () => {
  const small = new SpyGame(people(5), { rand: rng(41), blank: true });
  assert.ok(!small.players.some((p) => p.role === 'blank'), `${BLANK_MIN} 人以下不會有白板`);
  const g = new SpyGame(people(6), { rand: rng(43), blank: true, pairIndex: 0 });
  const blanks = g.players.filter((p) => p.role === 'blank');
  assert.equal(blanks.length, 1);
  assert.equal(blanks[0].word, '');
  assert.equal(g.players.filter((p) => p.role === 'spy').length, 1);
  assert.ok(g.hasBlank);
  const g8 = new SpyGame(people(8), { rand: rng(45), blank: true });
  assert.deepEqual(['spy', 'blank'].map((r) => g8.players.filter((p) => p.role === r).length), [1, 1], '8 人有白板時只有 1 個臥底');
  const blank = blanks[0], spy = g.players.find((p) => p.role === 'spy');
  const civs = g.players.filter((p) => p.role === 'civ');
  g.skip();
  while (g.state === 'talk') g.skip();
  assert.equal(g.state, 'vote');
  // 大家投白板出局：還沒贏，臥底還在
  const order = [civs[0], civs[1], spy, civs[2], blank, civs[3]];
  for (const p of order) g.act(p.id, { a: 'vote', id: p === blank ? civs[0].id : blank.id });
  assert.equal(g.lastReveal.out, blank.id);
  assert.equal(g.lastReveal.role, 'blank');
  assert.equal(g.lastReveal.spy, true, '抓到白板也算抓到壞人');
  assert.deepEqual(g.lastReveal.votes.map((v) => v.from), order.map((p) => p.id));
  assert.equal(g.winner, null, '臥底還在，遊戲繼續');
  // 白板 + 臥底 都出局才算平民贏；白板算在臥底隊
  for (let t = 0; t < SPY.revealTime + 1; t += 0.5) g.step(0.5);
  while (g.state === 'talk') g.skip();
  for (const p of g.alive()) g.act(p.id, { a: 'vote', id: p === spy ? civs[0].id : spy.id });
  assert.equal(g.winner, 'civ');
  const res = g.results();
  assert.equal(res.find((r) => r.id === blank.id).place, 2);
  assert.ok(res.filter((r) => r.role === 'civ').every((r) => r.place === 1));
});

test('找臥底：電腦白板只講空話，壞人人數（臥底＋白板）追上平民就臥底贏', () => {
  const g = new SpyGame(people(6, true), { rand: rng(47), blank: true });
  const blank = g.players.find((p) => p.role === 'blank');
  g.skip();
  let said = null;
  for (let t = 0; t < 120 && g.state === 'talk'; t += 0.1) {
    g.step(0.1);
    for (const e of g.drainEvents()) if (e.type === 'say' && e.id === blank.id) said = e.text;
  }
  assert.ok(BLANK_LINES.includes(said), said);
  // 手動：剩 2 平民 + 臥底 + 白板 → 臥底贏
  const civs = g.players.filter((p) => p.role === 'civ');
  for (const c of civs.slice(2)) c.alive = false;
  assert.equal(g.check(), 'spy');
});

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

test('網站部署會帶上每一個遊戲頁面（漏掉的話線上會 404）', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const here = new URL('.', import.meta.url).pathname;
  const yml = readFileSync(here + '../../.github/workflows/daily.yml', 'utf8');
  const pages = readdirSync(here + '..').filter((f) => f.endsWith('.html'));
  assert.ok(pages.includes('raft.html') && pages.length >= 12);
  const globbed = /cp -r party-racer\/\*\.html/.test(yml);
  for (const f of pages) assert.ok(globbed || yml.includes('party-racer/' + f), `部署設定沒有帶上 ${f}`);
});

test('分隊：選了隊的照選的，其餘平均分；大家都選同一隊時另一隊至少留一人', () => {
  const P = (id, bot = false) => ({ id, bot });
  const es = [P('a'), P('b'), P('c'), P('bot-0', true), P('bot-1', true), P('bot-2', true)];
  // 沒選：真人輪流，電腦補平
  const t0 = assignTeams(es);
  assert.deepEqual(['a', 'b', 'c'].map((id) => t0.get(id)), ['red', 'blue', 'red']);
  assert.equal([...t0.values()].filter((t) => t === 'red').length, 3);
  // a、b 都選藍：c 和電腦先補紅隊
  const t1 = assignTeams(es, new Map([['a', 'blue'], ['b', 'blue']]));
  assert.equal(t1.get('a'), 'blue');
  assert.equal(t1.get('b'), 'blue');
  assert.equal(t1.get('c'), 'red');
  assert.equal([...t1.values()].filter((t) => t === 'red').length, 3);
  // 物件形式也可以，亂填的值不算
  const t2 = assignTeams(es, { c: 'blue', a: 'green' });
  assert.equal(t2.get('c'), 'blue');
  // 全部選紅：最後一台電腦被換去藍隊
  const all = Object.fromEntries(es.map((e) => [e.id, 'red']));
  const t3 = assignTeams(es, all);
  assert.equal(t3.get('bot-2'), 'blue');
  assert.equal([...t3.values()].filter((t) => t === 'blue').length, 1);
  // 只有真人、都選紅：最後一位真人去藍隊
  const t4 = assignTeams([P('a'), P('b')], { a: 'red', b: 'red' });
  assert.deepEqual([t4.get('a'), t4.get('b')], ['red', 'blue']);
  // 比賽照傳進去的分隊
  const m = new SoccerMatch(es.map((e) => ({ ...e, name: e.id, color: '#fff', chara: 'cat' })), 1, { teams: t1, rand: () => 0.5 });
  assert.deepEqual(m.players.filter((p) => p.team === 'blue').map((p) => p.id).slice(0, 2), ['a', 'b']);
});

// ── 角色吐槽泡泡 ─────────────────────────────────────

import { QUIPS, QUIP_EVENTS, Quips, quipFor } from '../js/quips.js';
import { CHARACTERS as QUIP_CHARAS } from '../js/characters.js';

test('吐槽泡泡：六個角色每種事件都有台詞，而且夠短放得進泡泡', () => {
  for (const c of QUIP_CHARAS) {
    const set = QUIPS[c.id];
    assert.ok(set, `${c.id} 沒有台詞`);
    for (const ev of QUIP_EVENTS) {
      assert.ok(Array.isArray(set[ev]) && set[ev].length >= 1, `${c.id} 缺少 ${ev}`);
      for (const line of set[ev]) assert.ok(line.length > 0 && line.length <= 12, `${c.id}/${ev}「${line}」太長`);
    }
  }
});

test('吐槽泡泡：同一個角色同一種事件不會連續講同一句', () => {
  let prev = null;
  let seq = 0;
  const rand = () => [0.01, 0.02, 0.6, 0.61, 0.3][seq++ % 5];
  for (let i = 0; i < 20; i++) {
    const q = quipFor('cat', 'ko', rand);
    assert.notEqual(q, prev);
    prev = q;
  }
});

test('吐槽泡泡：同一個人要冷卻、畫面最多幾個泡泡，進球這種 force 不受限制', () => {
  const q = new Quips({ cd: 3, max: 2, life: 2, rand: () => 0 });
  assert.ok(q.say('a', 'cat', 'ko'));
  assert.equal(q.say('a', 'cat', 'ko'), null, '剛講完要冷卻');
  assert.ok(q.say('b', 'dog', 'hit'));
  assert.equal(q.say('c', 'rabbit', 'out'), null, '畫面上已經兩個泡泡');
  assert.ok(q.say('c', 'rabbit', 'goal', { force: true }), 'force 不受限制');
  q.update(3.5);
  assert.equal(q.list.length, 0, '泡泡會消失');
  assert.ok(q.say('a', 'cat', 'ko'), '冷卻過了可以再講');
});

test('吐槽泡泡：機率沒中就不講；開場挑幾個人講開場白', () => {
  const q = new Quips({ rand: () => 0.99 });
  assert.equal(q.say('a', 'cat', 'hit'), null);
  const q2 = new Quips({ rand: () => 0.4 });
  q2.opening([{ id: 'a', chara: 'cat' }, { id: 'b', chara: 'dog' }, { id: 'c', chara: 'alpaca' }], 2);
  assert.equal(q2.list.length, 2);
  for (const b of q2.list) assert.ok(QUIPS[{ a: 'cat', b: 'dog', c: 'alpaca' }[b.id]].start.includes(b.text));
});

// ── 頒獎台搞笑稱號 ─────────────────────────────────────

import { giveAwards, CHARA_AWARDS, AWARD_GAMES } from '../js/awards.js';

test('搞笑稱號：每個人都有一個稱號，同一個數據稱號只給一個人', () => {
  const rows = [
    { id: 'a', chara: 'cat', ko: 8, deaths: 1, best: 4, specials: 3, place: 1 },
    { id: 'b', chara: 'dog', ko: 2, deaths: 7, best: 1, specials: 0, place: 2 },
    { id: 'c', chara: 'rabbit', ko: 0, deaths: 2, best: 0, specials: 0, place: 3 },
    { id: 'd', chara: 'raccoon', ko: 1, deaths: 2, best: 1, specials: 0, place: 4 },
  ];
  giveAwards('brawl', rows);
  const t = Object.fromEntries(rows.map((r) => [r.id, r.award.title]));
  assert.equal(t.a, '加班狂');
  assert.equal(t.b, '最佳沙包獎');
  assert.equal(t.c, '和平主義者');
  assert.equal(t.d, CHARA_AWARDS.raccoon.title, '沒拿到數據稱號的人拿角色安慰獎');
  assert.equal(new Set(rows.map((r) => r.award.title)).size, rows.length);
});

test('搞笑稱號：賽車、摔角、足球、躲避球、泛舟都有自己的稱號', () => {
  assert.deepEqual(AWARD_GAMES.sort(), ['brawl', 'dodge', 'fight', 'race', 'raft', 'soccer', 'sumo']);
  const race = giveAwards('race', [
    { id: 'a', chara: 'cat', place: 1, finished: true, best: 20, bumps: 1, walls: 0, spins: 0, itemHits: 0 },
    { id: 'b', chara: 'dog', place: 2, finished: true, best: 21, bumps: 9, walls: 1, spins: 0, itemHits: 0 },
    { id: 'c', chara: 'alpaca', place: 3, finished: false, best: 25, bumps: 0, walls: 2, spins: 4, itemHits: 0 },
  ]);
  assert.deepEqual(race.map((r) => r.award.title), ['準時下班獎', '碰碰車之王', '天旋地轉獎']);
  const sumo = giveAwards('sumo', [
    { id: 'a', chara: 'cat', pts: 3, ko: 4, falls: 0, selfs: 0, place: 1 },
    { id: 'b', chara: 'dog', pts: 0, ko: 0, falls: 4, selfs: 3, place: 2 },
  ]);
  assert.deepEqual(sumo.map((r) => r.award.title), ['人肉推土機', '自爆王']);
  const soc = giveAwards('soccer', [
    { id: 'a', chara: 'cat', goals: 3, own: 0, tackles: 0, place: 1 },
    { id: 'b', chara: 'dog', goals: 0, own: 1, tackles: 0, place: 2 },
    { id: 'c', chara: 'capybara', goals: 0, own: 0, tackles: 0, place: 2 },
  ]);
  assert.deepEqual(soc.map((r) => r.award.title), ['業績達標獎', '烏龍王', '散步獎']);
});

test('搞笑稱號：摔角會記自己翻出場外的次數', () => {
  const m = new SumoMatch(STAGES[0], people(2), 3, { rand: rng(9), items: false });
  const p = m.players[0];
  m.ejectOut(p, 'left', 300);
  assert.equal(p.selfs, 1);
  assert.equal(m.results().find((r) => r.id === p.id).selfs, 1);
});
