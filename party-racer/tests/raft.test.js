// 泛舟的規則測試
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RaftMatch, RAFT, RIVER, LEVELS, OBSTACLES, levelById, freeSpans, riverBend } from '../js/raft.js';

function rng(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const people = (n, bot = false) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, color: '#f00', chara: 'cat', bot }));
const steps = (m, seconds, dt = 1 / 60) => { for (let i = 0; i < Math.round(seconds / dt); i++) m.step(dt); };

// 一場沒有隨機障礙物的比賽：倒數完、河上清空，之後自己擺障礙物
function emptyRiver(n = 1, level = 'normal') {
  const m = new RaftMatch(people(n), level, { rand: rng(1) });
  steps(m, RAFT.countdown + 0.05);
  m.obstacles = []; m.stars = []; m.nextRow = Infinity; m.level = { ...m.level, drift: 0 };
  m.drainEvents();
  return m;
}
const put = (m, o) => { const ob = { id: 999 + m.obstacles.length, dz: 0.35, ...o }; m.obstacles.push(ob); return ob; };

test('泛舟：倒數三秒後開漂，前進速度就是難度的水流速度', () => {
  const m = new RaftMatch(people(2), 'easy', { rand: rng(2) });
  assert.equal(m.state, 'countdown');
  steps(m, 1);
  assert.equal(m.dist, 0);
  steps(m, RAFT.countdown);
  assert.equal(m.state, 'run');
  const ev = m.drainEvents().map((e) => e.type);
  assert.ok(ev.includes('count') && ev.includes('go'));
  const d0 = m.dist;
  steps(m, 1);
  assert.ok(Math.abs(m.dist - d0 - LEVELS[0].speed) < 0.5);
});

test('泛舟：難度越高水流越快、河越長', () => {
  for (let i = 1; i < LEVELS.length; i++) {
    assert.ok(LEVELS[i].speed > LEVELS[i - 1].speed);
    assert.ok(LEVELS[i].length > LEVELS[i - 1].length);
  }
  assert.equal(levelById('nope').id, 'normal');
});

test('泛舟：按右往右、按左往左，放開會停，撞到岸邊彈回來', () => {
  const m = emptyRiver();
  const p = m.players[0];
  m.setInput(p.id, { r: 1 });
  steps(m, 0.5);
  assert.ok(p.x > 1);
  m.setInput(p.id, {});
  const x = p.x;
  steps(m, 1);
  assert.ok(p.x - x < 1.5, '放開後會停下來');
  assert.ok(Math.abs(p.vx) < 0.3);
  m.setInput(p.id, { r: 1 });
  steps(m, 3);
  assert.ok(p.x <= RIVER.half - RIVER.raftHalf + 1e-9, '不會划出河道');
  assert.ok(m.drainEvents().some((e) => e.type === 'bank'));
  m.setInput(p.id, { l: 1 });
  steps(m, 1.5);
  assert.ok(p.x < 0);
});

test('泛舟：撞到岩石翻船出局，跳也跳不過岩石', () => {
  const m = emptyRiver(2);
  const [a, b] = m.players;
  put(m, { kind: 'rock', x: a.x, z: m.dist + 8, w: 1, dz: 0.75 });
  // a 一直跳也沒用
  for (let i = 0; i < 60; i++) { m.setInput(a.id, { j: i % 2 }); m.step(1 / 60); }
  assert.equal(a.out, true);
  assert.equal(a.crashKind, 'rock');
  assert.equal(b.out, false);
  const crash = m.drainEvents().find((e) => e.type === 'crash');
  assert.equal(crash.id, a.id);
  // 翻船的人停在原地，不再前進
  const z = a.crashZ;
  steps(m, 1);
  assert.equal(a.crashZ, z);
  assert.ok(m.dist > z + 5);
});

test('泛舟：漂流木、木桶、鱷魚要跳過去，沒跳就翻船', () => {
  for (const kind of ['log', 'barrel', 'croc', 'wall']) {
    // 沒跳：撞上
    const m1 = emptyRiver();
    const p1 = m1.players[0];
    put(m1, { kind, x: p1.x, x0: p1.x, amp: 0, w0: 0, ph: 0, z: m1.dist + 6, w: kind === 'wall' ? RIVER.half : 1, dz: 0.4 });
    steps(m1, 1.2);
    assert.equal(p1.out, true, kind + ' 沒跳要翻');
    // 時機對了跳：過去
    const m2 = emptyRiver();
    const p2 = m2.players[0];
    const o = put(m2, { kind, x: p2.x, x0: p2.x, amp: 0, w0: 0, ph: 0, z: m2.dist + 6, w: kind === 'wall' ? RIVER.half : 1, dz: 0.4 });
    let jumped = false;
    for (let i = 0; i < 90; i++) {
      const t = (o.z - o.dz - RIVER.raftLen - m2.dist) / m2.speed();
      m2.setInput(p2.id, { j: !jumped && t < 0.18 ? 1 : 0 });
      if (t < 0.18) jumped = true;
      m2.step(1 / 60);
    }
    assert.equal(p2.out, false, kind + ' 跳過去不會翻');
    assert.ok(m2.drainEvents().some((e) => e.type === 'hop' && e.id === p2.id), kind + ' 跳過去有「漂亮」');
    assert.ok(OBSTACLES[kind].h < 0.9);
  }
});

test('泛舟：跳要按一下放開才能再跳；落水後才能再跳', () => {
  const m = emptyRiver();
  const p = m.players[0];
  m.setInput(p.id, { j: 1 });
  m.step(1 / 60);
  assert.ok(p.h > 0);
  steps(m, 1.2);
  assert.equal(p.h, 0);
  assert.equal(p.jumps, 1, '按住不會連跳');
  m.setInput(p.id, { j: 0 }); m.step(1 / 60);
  steps(m, 0.2);
  m.setInput(p.id, { j: 1 }); m.step(1 / 60);
  assert.equal(p.jumps, 2);
});

test('泛舟：手機快速點一下跳（按下和放開在同一格送到）也跳得起來；落水前一點點先按也算', () => {
  const m = emptyRiver();
  const p = m.players[0];
  m.setInput(p.id, { j: 1 });
  m.setInput(p.id, { j: 0 });
  m.step(1 / 60);
  assert.ok(p.h > 0, '快速點一下有跳');
  while (p.h > 0) {
    // 快落水時先按
    if (p.vh < 0 && p.h < 0.15 && !p.input.j) { m.setInput(p.id, { j: 1 }); m.setInput(p.id, { j: 0 }); }
    m.step(1 / 60);
  }
  for (let i = 0; i < 20; i++) m.step(1 / 60);
  assert.equal(p.jumps, 2, '落水後馬上又跳');
});

test('泛舟：從岩石旁邊擦過是「好險」，不會翻', () => {
  const m = emptyRiver();
  const p = m.players[0];
  put(m, { kind: 'rock', x: p.x + 1 + RIVER.hitHalf + 0.3, z: m.dist + 6, w: 1, dz: 0.75 });
  steps(m, 1.5);
  assert.equal(p.out, false);
  assert.ok(m.drainEvents().some((e) => e.type === 'close'));
});

test('泛舟：兩艘船互撞會被推開', () => {
  const m = emptyRiver(2);
  const [a, b] = m.players;
  a.x = -0.5; b.x = 2.5;
  m.setInput(a.id, { r: 1 });
  steps(m, 1);
  assert.ok(b.x - a.x >= RIVER.raftHalf * 2 - 0.05);
  const bump = m.drainEvents().find((e) => e.type === 'bump');
  assert.ok(bump);
  assert.equal(bump.by, a.id);
  assert.ok(b.x > 2.5, '被撞的人往旁邊滑');
});

test('泛舟：吃星星；高的星星要跳起來才吃得到', () => {
  const m = emptyRiver();
  const p = m.players[0];
  m.stars.push({ id: 1, x: p.x, z: m.dist + 5, high: false });
  m.stars.push({ id: 2, x: p.x, z: m.dist + 12, high: true });
  steps(m, 1.4);
  assert.equal(p.stars, 1, '高的沒跳吃不到');
  m.stars.push({ id: 3, x: p.x, z: m.dist + 8, high: true });
  for (let i = 0; i < 80; i++) {
    const s3 = m.stars.find((s) => s.id === 3);
    const t = (s3 ? s3.z - m.dist : 0) / m.speed();
    m.setInput(p.id, { j: t > 0 && t < 0.3 ? 1 : 0 });
    m.step(1 / 60);
  }
  assert.equal(p.stars, 2);
});

test('泛舟：每一排障礙物都留一個過得去的空隙，整條河都排得出來', () => {
  for (const lv of LEVELS) {
    for (let seed = 1; seed <= 6; seed++) {
      const m = new RaftMatch(people(1), lv.id, { rand: rng(seed * 7 + lv.speed) });
      // 直接把整條河排完
      m.dist = 0;
      while (m.nextRow < lv.length - 25) { m.dist += 50; m.fill(); }
      const rows = new Map();
      for (const o of m.obstacles) {
        const k = Math.round(o.z / 8);
        if (!rows.has(k)) rows.set(k, []);
        rows.get(k).push(o);
      }
      assert.ok(m.obstacles.length > lv.length / lv.gap * 0.8, `${lv.id} 障礙物夠多`);
      for (const row of rows.values()) assert.ok(freeSpans(row).length > 0, `${lv.id} 每排都有空隙`);
    }
  }
});

test('泛舟：彎道把船往外推', () => {
  const m = emptyRiver();
  m.level = { ...m.level, drift: 0.2 };
  const p = m.players[0];
  // 找一段彎得很厲害的地方
  let z = 0;
  while (Math.abs(riverBend(z, m.seed)) < 0.6) z += 1;
  m.dist = z;
  const bend = riverBend(z, m.seed);
  steps(m, 0.3);
  assert.ok(Math.sign(p.vx) === -Math.sign(bend), '往彎道外側漂');
});

test('泛舟：漂到終點結束，撐到最後的人排前面；翻船的人比漂多遠', () => {
  const m = emptyRiver(3, 'easy');
  const [a, b, c] = m.players;
  b.x = -4; c.x = 4; a.x = 0;
  put(m, { kind: 'rock', x: b.x, z: m.dist + 30, w: 1, dz: 0.75 });
  put(m, { kind: 'rock', x: c.x, z: m.dist + 80, w: 1, dz: 0.75 });
  a.stars = 2;
  steps(m, 200);
  assert.equal(m.state, 'done');
  assert.equal(a.finished, true);
  const res = m.results();
  assert.deepEqual(res.map((r) => r.id), [a.id, c.id, b.id]);
  assert.equal(res[0].place, 1);
  assert.equal(res[0].dist, m.level.length);
  assert.ok(res[1].dist > res[2].dist);
  assert.ok(m.drainEvents().some((e) => e.type === 'finish' && e.ids.includes(a.id)));
});

test('泛舟：全部翻船就提早結束', () => {
  const m = emptyRiver(2);
  for (const p of m.players) put(m, { kind: 'rock', x: p.x, z: m.dist + 5, w: 1, dz: 0.75 });
  steps(m, 1);
  assert.ok(m.players.every((p) => p.out));
  const ev = m.drainEvents();
  assert.ok(ev.some((e) => e.type === 'last'), '剩最後一人時有提示');
  steps(m, RAFT.endDelay + 0.2);
  assert.equal(m.state, 'done');
});

test('泛舟：電腦會閃會跳，簡單難度不少能撐到終點（但不會全部），難度越高翻越多', () => {
  const rate = (lv) => {
    let fin = 0, total = 0, jumps = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const m = new RaftMatch(people(6, true), lv, { rand: rng(seed * 13) });
      let t = 0;
      while (m.state !== 'done' && t < 400) { m.step(1 / 60); t += 1 / 60; }
      assert.equal(m.state, 'done', `${lv} 比賽要結束`);
      for (const p of m.players) { total++; if (p.finished) fin++; jumps += p.jumps; }
    }
    return { rate: fin / total, jumps };
  };
  const easy = rate('easy'), insane = rate('insane');
  assert.ok(easy.rate >= 0.3 && easy.rate < 0.85, `簡單難度電腦完成率 ${easy.rate}`);
  assert.ok(easy.jumps > 10, '電腦會跳');
  assert.ok(insane.rate < easy.rate, `地獄難度比較難（${insane.rate} < ${easy.rate}）`);
});

test('泛舟：電腦強度越高，撐到終點的越多', () => {
  const rate = (lv) => {
    let fin = 0, total = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const m = new RaftMatch(people(6, true).map((p) => ({ ...p, lv })), 'easy', { rand: rng(seed * 7) });
      let t = 0;
      while (m.state !== 'done' && t < 400) { m.step(1 / 60); t += 1 / 60; }
      for (const p of m.players) { total++; if (p.finished) fin++; }
    }
    return fin / total;
  };
  const lo = rate(0), hi = rate(2);
  assert.ok(hi > lo + 0.2, `完成率 低 ${lo}／高 ${hi}`);
});
