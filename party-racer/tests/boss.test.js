import test from 'node:test';
import assert from 'node:assert/strict';
import { BossPatrol, PATROL } from '../js/boss.js';

const rng = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const run = (p, secs, dt = 1 / 30) => { for (let t = 0; t < secs; t += dt) p.step(dt); };

test('老闆巡視：先腳步聲預告，再出現，最後走掉、隔一段時間再來', () => {
  const p = new BossPatrol(['a', 'b'], { rand: rng(1), first: [5, 5], every: [10, 10] });
  run(p, 4.9);
  assert.equal(p.state, 'idle');
  run(p, 0.2);
  assert.equal(p.state, 'warn');
  run(p, PATROL.warn);
  assert.equal(p.state, 'on');
  run(p, PATROL.hide + 0.1);
  assert.equal(p.state, 'leave');
  run(p, PATROL.leave + 0.1);
  assert.equal(p.state, 'idle');
  const types = p.drainEvents().map((e) => e.type);
  assert.deepEqual(types, ['warn', 'arrive', 'caught', 'gone']);
  assert.ok(p.next > 9 && p.next <= 10);
});

test('老闆巡視（藏牌）：沒按「藏！」的被抓；大家都藏好時最慢的被抓', () => {
  const p = new BossPatrol(['a', 'b', 'c'], { rand: rng(2), first: [0, 0] });
  run(p, PATROL.warn + 0.05);
  assert.equal(p.state, 'on');
  assert.equal(p.hide('zzz'), false, '不在名單的人不算');
  assert.ok(p.hide('a'));
  assert.equal(p.hide('a'), false, '按兩次不算');
  run(p, 0.3);
  assert.ok(p.hide('b'));
  run(p, PATROL.hide);
  assert.deepEqual(p.caught, ['c']);

  const q = new BossPatrol(['a', 'b'], { rand: rng(3), first: [0, 0] });
  run(q, PATROL.warn + 0.05);
  q.hide('b');
  run(q, 0.5);
  q.hide('a');
  q.step(0.01);
  assert.equal(q.state, 'leave', '大家都藏好就提早結束');
  assert.deepEqual(q.caught, ['a']);
  assert.equal(q.count.get('a'), 1);
});

test('老闆巡視（藏牌）：電腦會自己按藏；只有一個人時藏好就沒事', () => {
  const p = new BossPatrol(['bot', 'me'], { rand: rng(4), first: [0, 0], bots: { bot: 2 } });
  run(p, PATROL.warn + PATROL.hide + 0.1);
  assert.ok(p.drainEvents().some((e) => e.type === 'hid' && e.id === 'bot'), '電腦有按藏');
  assert.deepEqual(p.caught, ['me']);

  const solo = new BossPatrol(['me'], { rand: rng(5), first: [0, 0] });
  run(solo, PATROL.warn + 0.05);
  solo.hide('me');
  solo.step(0.01);
  assert.deepEqual(solo.caught, []);
});

test('老闆巡視（木頭人）：回頭看的時候還在動的被抓', () => {
  const p = new BossPatrol(['a', 'b'], { mode: 'freeze', rand: rng(6), first: [0, 0] });
  run(p, PATROL.warn + 0.05);
  p.watch('a', 200);
  p.watch('b', 10);
  run(p, PATROL.look);
  assert.deepEqual(p.caught, ['a']);
  p.watch('b', 300);
  assert.deepEqual(p.caught, ['a'], '走掉之後動就沒事');
});

test('老闆巡視：暫停時不會來；可以馬上叫來；退出的人不算', () => {
  const p = new BossPatrol(['a', 'b'], { rand: rng(7), first: [1, 1] });
  p.setPaused(true);
  run(p, 3);
  assert.equal(p.state, 'idle');
  p.setPaused(false);
  p.remove('b');
  run(p, 1.05);
  assert.equal(p.state, 'warn', '暫停的時間不算，恢復後再等 1 秒才來');
  run(p, PATROL.warn + PATROL.hide + 0.1);
  assert.deepEqual(p.caught, ['a']);
  run(p, PATROL.leave + 0.1);
  assert.ok(p.call());
  p.step(0.01);
  assert.equal(p.state, 'warn');
});
