// 彩彈大亂鬥規則測試：node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, WEAPONS, BRAWL, POWERS, STREAKS, ARENA_W, ARENA_H, Match, pointBlocked, lineOfSight, weaponById, SPECIALS, SP, specialOf } from '../js/brawl.js';
// 規則測試用學園頂樓的配置（辦公室場地排第一個之後，ARENAS[0] 不再是頂樓）
const ROOF = ARENAS.find((a) => a.id === 'office');   // 預設場地（測試沿用舊名字）
// 同一個場地拿掉障礙物和水池：測射擊用，中間不會被檔案櫃擋到
const OPEN = { ...ROOF, obstacles: [], pools: [], pads: [] };
import { brawlBotInput } from '../js/brawl-ai.js';
import { existsSync, readFileSync } from 'node:fs';
import { CHARACTERS, charaById, isChara, randomChara, charaImg, charaCard } from '../js/characters.js';
import { flipFor, chibiGrip } from '../js/sprites.js';

function rng(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const two = (weaponA = 'blaster', weaponB = 'blaster') => [
  { id: 'a', name: 'A', color: '#f00', weapon: weaponA },
  { id: 'b', name: 'B', color: '#00f', weapon: weaponB },
];

function run(m, seconds, each) {
  for (let i = 0; i < Math.round(seconds * 60); i++) { if (each) each(); m.step(1 / 60); }
}

// 把 A 放在 B 左邊 200 的地方、中間沒有障礙物，並跳過倒數
function faceOff(m) {
  run(m, BRAWL.countdown + 0.05);
  const [a, b] = m.players;
  a.x = 400; a.y = 450; b.x = 600; b.y = 450;
  a.protectUntil = b.protectUntil = 0;
  return [a, b];
}

test('辦公室場地（開放辦公區）排第一個、是預設', () => {
  assert.equal(ARENAS[0].id, 'office');
});

test('武器至少 3 種，數值合理', () => {
  assert.ok(WEAPONS.length >= 3);
  for (const w of WEAPONS) for (const k of ['rate', 'dmg', 'speed', 'pellets', 'range']) assert.ok(w[k] > 0, `${w.id}.${k}`);
  assert.equal(weaponById('nope').id, WEAPONS[0].id);
});

for (const arena of ARENAS) {
  test(`場地 ${arena.id}：復活點都是空地，障礙物都在場內`, () => {
    for (const [x, y] of arena.spawns) assert.ok(!pointBlocked(arena, x, y, BRAWL.radius + 2), `復活點 ${x},${y} 被擋住`);
    for (const o of arena.obstacles) {
      const x0 = o.r ? o.x - o.r : o.x, x1 = o.r ? o.x + o.r : o.x + o.w;
      const y0 = o.r ? o.y - o.r : o.y, y1 = o.r ? o.y + o.r : o.y + o.h;
      assert.ok(x0 >= 0 && y0 >= 0 && x1 <= ARENA_W && y1 <= ARENA_H, `${o.kind} 超出場地`);
      // 離牆不是貼齊就是留出走得過的縫，避免卡人
      for (const gap of [x0, y0, ARENA_W - x1, ARENA_H - y1]) {
        assert.ok(gap === 0 || gap >= BRAWL.radius * 2 + 4, `${o.kind} 跟邊界的縫 ${gap} 太窄`);
      }
    }
  });
}

test('倒數期間不能動也不能開槍', () => {
  const m = new Match(ROOF, two(), 60);
  m.setInput('a', { mx: 1, ax: 1 });
  const x0 = m.players[0].x;
  run(m, 2.5);
  assert.equal(m.state, 'countdown');
  assert.equal(m.players[0].x, x0);
  assert.equal(m.bullets.length, 0);
});

test('射中會扣血，打倒會加分、3 秒後在別處復活並有無敵時間', () => {
  const m = new Match(OPEN, two(), 60, { rand: rng(1) });
  const [a, b] = faceOff(m);
  let kos = 0;
  run(m, 3, () => {
    m.setInput('a', { ax: 1, ay: 0 });
    b.x = 600; b.y = 450; b.vx = b.vy = 0;
    for (const e of m.drainEvents()) if (e.type === 'ko') kos++;
  });
  assert.ok(kos >= 1, '應該打倒對方');
  assert.ok(a.ko >= 1);
  assert.ok(b.deaths >= 1);
  // 停火後等復活
  m.setInput('a', {});
  run(m, BRAWL.respawn + 0.1);
  assert.ok(b.alive);
  assert.equal(b.hp, BRAWL.hp);
  assert.ok(m.time < b.protectUntil, '剛復活要有無敵時間');
});

test('衝刺期間子彈打不到', () => {
  const m = new Match(ROOF, two(), 60, { rand: rng(2) });
  const [a, b] = faceOff(m);
  b.dashT = 10;      // 假裝一直在衝刺
  const hp0 = b.hp;
  m.bullets.push({ x: 560, y: 450, vx: 800, vy: 0, owner: 'a', color: '#f00', dmg: 30, r: 5, left: 500 });
  run(m, 0.2);
  assert.equal(b.hp, hp0);
  assert.ok(a.alive);
});

test('衝刺：按一下衝一次，有冷卻時間', () => {
  const m = new Match(ROOF, two(), 60);
  const [a] = faceOff(m);
  let dashes = 0;
  run(m, 1, () => { m.setInput('a', { mx: 1, d: 1 }); for (const e of m.drainEvents()) if (e.type === 'dash') dashes++; });
  assert.equal(dashes, 1, '按住不放只衝一次');
  assert.ok(a.dashCd > 0);
});

test('護盾先吸收傷害', () => {
  const m = new Match(ROOF, two(), 60);
  const [, b] = faceOff(m);
  b.shield = 50;
  m.bullets.push({ x: 570, y: 450, vx: 800, vy: 0, owner: 'a', color: '#f00', dmg: 30, r: 5, left: 500 });
  run(m, 0.1);
  assert.equal(b.hp, BRAWL.hp);
  assert.equal(b.shield, 20);
});

test('障礙物會擋子彈和視線', () => {
  const arena = ROOF;
  const box = arena.obstacles.find((o) => o.w >= 60 && o.h >= 60 && !o.breakable && !o.see);
  const y = box.y + box.h / 2;
  assert.ok(!lineOfSight(arena, box.x - 60, y, box.x + box.w + 60, y));
  assert.ok(lineOfSight(arena, 400, 330, 420, 330));
  const m = new Match(arena, two(), 60);
  const [a, b] = faceOff(m);
  a.x = box.x - 40; a.y = y; b.x = box.x + box.w + 40; b.y = y;
  run(m, 1, () => { m.setInput('a', { ax: 1 }); b.x = box.x + box.w + 40; b.y = y; });
  assert.equal(b.hp, BRAWL.hp);
});

test('三向彈：一次多射兩發；被擊倒就失去效果', () => {
  const m = new Match(OPEN, two(), 60, { rand: rng(11) });
  const [a, b] = faceOff(m);
  b.x = 1400; b.y = 820;
  m.setInput('a', { ax: 1, ay: 0 });
  m.step(1 / 60);
  const normal = m.bullets.filter((x) => x.owner === 'a').length;
  m.bullets = [];
  a.tripleUntil = m.time + 5; a.cd = 0;
  m.step(1 / 60);
  const triple = m.bullets.filter((x) => x.owner === 'a').length;
  assert.equal(triple, normal + 2);
  a.hp = 1; m.damage(a, 50, 'b');
  assert.ok(!a.alive);
  assert.equal(a.tripleUntil, 0, '效果消失');
});

test('彩漆炸彈：撿到就在身邊炸開，越近越痛、不會炸到自己', () => {
  const m = new Match(ROOF, [...two(), { id: 'c', name: 'C', color: '#0f0', weapon: 'blaster' }], 60, { rand: rng(12) });
  const [a, b] = faceOff(m);
  const c = m.players[2];
  c.protectUntil = 0;
  a.x = 400; a.y = 450; b.x = 460; b.y = 450; c.x = 400 + BRAWL.bombRadius - 10; c.y = 520;
  m.powers = [{ id: 1, kind: 'bomb', x: a.x, y: a.y, born: m.time }];
  m.setInput('a', {});
  m.step(1 / 60);
  assert.equal(a.hp, BRAWL.hp, '自己不受傷');
  assert.ok(b.hp < BRAWL.hp && c.hp < BRAWL.hp, '旁邊的人受傷');
  assert.ok(BRAWL.hp - b.hp > BRAWL.hp - c.hp, '越近越痛');
  assert.equal(b.lastHitBy, 'a');
  assert.ok(POWERS.bomb && POWERS.triple);
});

test('連殺：連續擊倒會播報，被擊倒就歸零；終結 3 連殺以上會另外播報', () => {
  const m = new Match(ROOF, [...two(), { id: 'c', name: 'C', color: '#0f0', weapon: 'blaster' }, { id: 'd', name: 'D', color: '#ff0', weapon: 'blaster' }], 60, { rand: rng(13) });
  run(m, BRAWL.countdown + 0.05);
  const [a, b, c, d] = m.players;
  for (const q of m.players) q.protectUntil = 0;
  const kill = (v, by) => { v.protectUntil = 0; v.hp = 1; m.damage(v, 10, by.id); };
  kill(b, a); kill(c, a); kill(d, a);
  const ev = m.drainEvents();
  const st = ev.filter((e) => e.type === 'streak');
  assert.deepEqual(st.map((e) => e.n), [2, 3]);
  assert.equal(st[0].text, STREAKS[2]);
  assert.equal(a.streak, 3);
  // B 復活後擊倒 A：A 歸零、B 終結連殺
  b.alive = true; b.hp = BRAWL.hp;
  kill(a, b);
  const ev2 = m.drainEvents();
  assert.equal(a.streak, 0);
  assert.ok(ev2.some((e) => e.type === 'shutdown' && e.id === 'b' && e.n === 3));
  assert.equal(m.results().find((r) => r.id === 'a').best, 3);
});

test('時間到比賽結束；名次依分數（擊倒＋懸賞）、同分同名次', () => {
  const m = new Match(ARENAS[1], [
    { id: 'a', name: 'A', color: '#f00', weapon: 'blaster' },
    { id: 'b', name: 'B', color: '#0f0', weapon: 'blaster' },
    { id: 'c', name: 'C', color: '#00f', weapon: 'blaster' },
  ], 5);
  run(m, BRAWL.countdown + 5.1);
  assert.equal(m.state, 'done');
  m.players[1].ko = m.players[1].pts = 3; m.players[2].ko = m.players[2].pts = 3; m.players[2].deaths = 1;
  const res = m.results();
  assert.deepEqual(res.map((r) => r.id), ['b', 'c', 'a']);
  m.players[2].deaths = 0;
  assert.deepEqual(m.results().map((r) => r.place), [1, 1, 3]);
});

for (const arena of ARENAS) {
  test(`場地 ${arena.id}：8 台電腦打滿 2 分鐘，沒人卡進障礙物，三種武器實力接近`, () => {
    const kd = {};
    let specials = 0;
    for (let seed = 1; seed <= 3; seed++) {
      const entries = Array.from({ length: 8 }, (_, i) => ({ id: 'b' + i, name: 'b' + i, color: '#f00', weapon: WEAPONS[i % 3].id, bot: true }));
      const m = new Match(arena, entries, 120, { rand: rng(seed), botInput: brawlBotInput });
      while (m.state !== 'done') {
        m.step(1 / 60);
        m.drainEvents();
        for (const p of m.players) {
          assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
          if (p.alive && !p.jump) assert.ok(!pointBlocked(m, p.x, p.y, BRAWL.radius - 3), `${p.id} 卡在障礙物裡 ${p.x},${p.y}`);
        }
      }
      for (const r of m.results()) {
        specials += r.specials;
        kd[r.weapon] = kd[r.weapon] || { ko: 0, d: 0 };
        kd[r.weapon].ko += r.ko; kd[r.weapon].d += r.deaths;
      }
    }
    for (const [w, v] of Object.entries(kd)) {
      const ratio = v.ko / Math.max(1, v.d);
      assert.ok(ratio > 0.7 && ratio < 1.45, `${w} 擊倒/被擊倒比 ${ratio.toFixed(2)} 不平衡`);
      assert.ok(v.ko > 20, `${w} 擊倒太少：${v.ko}`);
    }
    assert.ok(specials >= 6, `電腦要會放必殺技（${specials} 次）`);
  });

  test(`場地 ${arena.id}：出生點、彈跳板落點都是空地，油漆池不壓在障礙物上`, () => {
    const r = BRAWL.radius;
    for (const [x, y] of arena.spawns) assert.ok(!pointBlocked(arena, x, y, r), `出生點 ${x},${y} 被擋住`);
    for (const p of arena.pads || []) {
      assert.ok(!pointBlocked(arena, p.x, p.y, r), `彈跳板 ${p.x},${p.y} 被擋住`);
      assert.ok(!pointBlocked(arena, p.tx, p.ty, r), `彈跳板落點 ${p.tx},${p.ty} 被擋住`);
      assert.ok(p.tx > r && p.tx < ARENA_W - r && p.ty > r && p.ty < ARENA_H - r);
    }
    for (const q of arena.pools || []) assert.ok(!pointBlocked(arena, q.x, q.y, 10), `油漆池 ${q.x},${q.y} 壓在障礙物上`);
  });
}

// ── 必殺技、場地機關 ──

const EMPTY = { id: 'empty', name: '空地', theme: 'office', spawns: [[400, 450], [600, 450], [800, 450], [1000, 450]], obstacles: [], pads: [], pools: [] };
function duel(charaA = 'cat', more = {}, charaB = 'dog') {
  const m = new Match({ ...EMPTY, ...more }, [
    { id: 'a', name: 'A', color: '#f00', weapon: 'blaster', chara: charaA },
    { id: 'b', name: 'B', color: '#00f', weapon: 'blaster', chara: charaB },
  ], 60, { rand: rng(3) });
  const [a, b] = faceOff(m);
  a.aim = 0;
  return [m, a, b];
}
const evs = (m, list) => { for (const e of m.drainEvents()) list.push(e); return list; };

test('必殺技：六個角色各有不同招式', () => {
  assert.equal(Object.keys(SPECIALS).length, 6);
  assert.equal(new Set(Object.values(SPECIALS).map((s) => s.kind)).size, 6);
  for (const c of CHARACTERS) assert.ok(SPECIALS[c.id] && SPECIALS[c.id].name && SPECIALS[c.id].desc, `${c.id} 要有必殺技`);
  assert.equal(specialOf('???').kind, specialOf('dog').kind, '不認識的角色退回預設');
});

test('必殺技：打人、被打都會集氣；沒集滿按不出來，集滿按一下放一次', () => {
  const [m, a, b] = duel('rabbit');
  run(m, 1.2, () => m.setInput('a', { ax: 1 }));
  assert.ok(a.sp > 0 && b.sp > 0, '雙方都要有氣');
  assert.ok(a.sp > b.sp, '打人的集得比較快');
  const got = [];
  m.drainEvents();
  run(m, 0.2, () => m.setInput('a', { k: 1 }));
  evs(m, got);
  assert.ok(!got.some((e) => e.type === 'special'), '沒集滿不能放');
  m.setInput('a', {});
  m.step(1 / 60);
  a.sp = BRAWL.spMax;
  run(m, 0.5, () => m.setInput('a', { k: 1 }));
  evs(m, got);
  assert.equal(got.filter((e) => e.type === 'special').length, 1, '按住只會放一次');
  assert.ok(a.sp < BRAWL.spMax / 4, '放完氣就從頭集');
  assert.equal(a.specials, 1);
});

for (const [chara, sp] of Object.entries(SPECIALS)) {
  test(`必殺技 ${sp.name}（${chara}）：放得出來而且有效`, () => {
    const [m, a, b] = duel(chara);
    a.sp = BRAWL.spMax;
    const got = [];
    m.setInput('a', { k: 1 });
    m.step(1 / 60);
    m.setInput('a', {});
    evs(m, got);
    assert.equal(got.find((e) => e.type === 'special')?.kind, sp.kind);
    if (sp.kind === 'zen') {
      // 結界裡：對手的子彈被吸掉，自己不掉血
      assert.ok(a.zenUntil > m.time && a.shield >= SP.zen.shield);
      run(m, 2, () => m.setInput('b', { ax: -1 }));
      evs(m, got);
      assert.equal(a.hp, BRAWL.hp, '佛系結界要擋住子彈');
      assert.ok(got.some((e) => e.type === 'splat' && e.zen), '子彈被結界吸掉');
      return;
    }
    run(m, 2.6);
    evs(m, got);
    const hits = got.filter((e) => e.type === 'hit' && e.by === 'a' && e.id === 'b');
    if (sp.kind === 'sleep') {
      assert.ok(got.some((e) => e.type === 'sleep' && e.id === 'b'), '對手被催眠');
      assert.ok(hits.length > 0);
    } else if (sp.kind === 'nova') {
      assert.equal(got.filter((e) => e.type === 'nova').length, SP.nova.waves, '亂射要分好幾波');
    } else {
      assert.ok(hits.length > 0, `${sp.name} 要打得到人`);
      assert.ok(hits.some((e) => e.weapon === sp.kind || e.weapon === 'barrage'), '傷害記在必殺技上');
    }
    for (const p of m.players) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.hp));
  });
}

test('被催眠的人不能動也不能射', () => {
  const [m, a, b] = duel('raccoon');
  b.sleepUntil = m.time + 1;
  const x0 = b.x;
  run(m, 0.5, () => m.setInput('b', { mx: 1, ax: 1 }));
  assert.ok(Math.abs(b.x - x0) < 2, '睡著不能走');
  assert.equal(m.bullets.filter((q) => q.owner === 'b').length, 0, '睡著不能射');
});

test('被打中會往後退', () => {
  const [m, a, b] = duel();
  const got = [];
  for (let i = 0; i < 120 && !got.some((e) => e.type === 'hit'); i++) { m.setInput('a', { ax: 1 }); m.step(1 / 60); evs(m, got); }
  m.setInput('a', {});
  assert.ok(b.vx > 0, '被打退的方向跟子彈一樣');
  run(m, 0.25);
  assert.ok(b.x > 600, `要被打退（${b.x.toFixed(1)}）`);
});

test('木箱：擋子彈、打破會掉道具、沒人站在那裡時會長回來', () => {
  const crate = { x: 480, y: 425, w: 40, h: 50, kind: 'crate', breakable: true };
  const [m, a, b] = duel('cat', { obstacles: [crate] });
  assert.ok(!lineOfSight(m, 400, 450, 600, 450));
  const got = [];
  run(m, 6, () => { m.setInput('a', { ax: 1 }); evs(m, got); if (!got.some((e) => e.type === 'crate')) assert.equal(b.hp, BRAWL.hp, '木箱還在時打不到人'); });
  assert.ok(got.some((e) => e.type === 'crate'), '木箱要打得破');
  assert.ok(lineOfSight(m, 400, 450, 600, 450), '打破後就看得到');
  assert.ok(b.hp < BRAWL.hp || b.deaths > 0, '打破後子彈打得到人');
  assert.ok(got.some((e) => e.type === 'crate') && m.obstacles[0].broken);
  m.setInput('a', {});
  m.powers = [];
  run(m, BRAWL.crateBack + 1.5, () => { m.powers = []; for (const p of m.players) p.x = Math.min(p.x, 420) === p.x ? p.x : 640; });
  evs(m, got);
  assert.ok(got.some((e) => e.type === 'crateBack'), '木箱會長回來');
  assert.equal(m.obstacles[0].broken, false);
});

test('打破木箱一定掉道具', () => {
  const crate = { x: 480, y: 425, w: 40, h: 50, kind: 'crate', breakable: true };
  const [m] = duel('cat', { obstacles: [crate] });
  m.hitCrate(m.obstacles[0], 999, 'a');
  assert.ok(m.powers.some((p) => p.crate && POWERS[p.kind]));
});

test('彈跳板：飛到落點、空中無敵、落地踩到旁邊的人', () => {
  const pads = [{ x: 400, y: 450, tx: 900, ty: 300 }];
  const [m, a, b] = duel('cat', { pads });
  a.x = 330; a.y = 450;
  b.x = 940; b.y = 300;
  const got = [];
  let maxZ = 0;
  run(m, 1.4, () => { m.setInput('a', { mx: 1 }); m.setInput('b', {}); b.x = 940; b.y = 300; maxZ = Math.max(maxZ, a.z); if (a.jump) assert.ok(m.isProtected(a)); evs(m, got); });
  assert.ok(got.some((e) => e.type === 'jump' && e.id === 'a'), '踩到要彈起來');
  assert.ok(maxZ > BRAWL.padHeight * 0.8, '要飛得夠高');
  assert.ok(got.some((e) => e.type === 'land' && e.id === 'a'));
  const land = got.find((e) => e.type === 'land');
  assert.ok(Math.hypot(land.x - 900, land.y - 300) < 30, '落在目標附近');
  assert.ok(got.some((e) => e.type === 'hit' && e.id === 'b' && e.by === 'a' && e.dmg === BRAWL.stompDmg), '落地踩踏');
});

test('油漆池會讓人變慢', () => {
  const pools = [{ x: 400, y: 450, r: 60 }];
  const [m, a, b] = duel('cat', { pools });
  assert.ok(m.inPool(a) && !m.inPool(b));
  assert.ok(Math.abs(m.speedMul(a) / m.speedMul(b) - BRAWL.poolSlow) < 1e-9);
});

test('鐵絲網：擋人不擋子彈', () => {
  const fence = { x: 495, y: 380, w: 10, h: 140, kind: 'fence', see: true };
  const [m, a, b] = duel('cat', { obstacles: [fence] });
  assert.ok(lineOfSight(m, 400, 450, 600, 450), '看得到對面');
  assert.ok(pointBlocked(m, 500, 450, BRAWL.radius), '人過不去');
  run(m, 1.5, () => m.setInput('a', { ax: 1 }));
  assert.ok(b.hp < BRAWL.hp || b.deaths > 0, '子彈穿過鐵絲網');
  a.x = 440;
  run(m, 1.5, () => m.setInput('a', { mx: 1 }));
  assert.ok(a.x < 500 - BRAWL.radius + 1, `走不過去（${a.x.toFixed(1)}）`);
});

test('六位角色：資料完整、圖檔都在、不合法的 id 會退回預設角色', () => {
  assert.equal(CHARACTERS.length, 6);
  assert.equal(new Set(CHARACTERS.map((c) => c.id)).size, 6, 'id 不能重複');
  for (const c of CHARACTERS) {
    assert.match(c.color, /^#[0-9a-f]{6}$/i, `${c.id} 的代表色格式`);
    assert.ok(c.name && c.desc, `${c.id} 要有名字和介紹`);
    for (const kind of ['art', 'sprite', 'face', 'hold', 'holdFace']) {
      const file = new URL('../' + c[kind], import.meta.url);
      assert.ok(existsSync(file), `${c.id} 缺少圖檔 ${c[kind]}`);
      const head = readFileSync(file).subarray(0, 12).toString('latin1');
      assert.ok(head.startsWith('RIFF') && head.endsWith('WEBP'), `${c[kind]} 要是 WebP`);
    }
    assert.ok(isChara(c.id));
    assert.ok(charaImg(c.id, 'sprite').includes(c.sprite));
    assert.ok(charaCard(c.id).includes(c.name) && charaCard(c.id).includes(c.color));
  }
  assert.equal(charaById('<script>').id, CHARACTERS[0].id);
  assert.ok(charaCard('cat', { kind: 'hold' }).includes(charaById('cat').hold), '冠軍卡片可以用拿東西的圖');
  assert.ok(!isChara('fox') && !isChara(undefined));
  const r = rng(4);
  for (let k = 0; k < 20; k++) assert.ok(isChara(randomChara(r)));
});

test('拿東西的圖：每個角色都有手上的東西、面向、手的位置；翻面和手的位置算得對', () => {
  for (const c of CHARACTERS) {
    assert.ok(c.prop, `${c.id} 要寫手上拿什麼`);
    assert.ok([-1, 0, 1].includes(c.facing), `${c.id} 的面向`);
    const [gx, gy] = c.grip;
    assert.ok(gx >= 0 && gx <= 0.5 && gy > 0.2 && gy < 0.7, `${c.id} 的手要在身體前面、腰到胸口的高度`);
    // 平常的圖：要面向左就翻
    assert.equal(flipFor(c.id, 'sprite', true), true);
    assert.equal(flipFor(c.id, 'sprite', false), false);
    // 拿東西的圖：本來面向哪邊，決定要不要翻
    const want = (left) => (c.facing === 0 ? left : left ? c.facing > 0 : c.facing < 0);
    assert.equal(flipFor(c.id, 'hold', true), want(true), `${c.id} 面向左`);
    assert.equal(flipFor(c.id, 'hold', false), want(false), `${c.id} 面向右`);
    // 手在面向的那一邊、在腳的上面
    const right = chibiGrip({ x: 500, y: 400, chara: c.id, scale: 0.2 });
    const left = chibiGrip({ x: 500, y: 400, chara: c.id, scale: 0.2, faceLeft: true });
    assert.ok(right.x >= 500 && left.x <= 500 && right.y < 400 && left.y === right.y, `${c.id} 手的位置`);
    assert.ok(Math.abs((right.x - 500) + (left.x - 500)) < 1e-9, '左右對稱');
  }
  // 橘貓的圖本來往左跑：要面向右時要翻過來
  assert.equal(flipFor('cat', 'hold', false), true);
  assert.equal(flipFor('dog', 'hold', true), true);
});

// ── 搞笑突發事件 ─────────────────────────────────────

function gagDuel() {
  const m = new Match(EMPTY, [
    { id: 'a', name: 'A', color: '#f00', weapon: 'blaster', chara: 'cat' },
    { id: 'b', name: 'B', color: '#00f', weapon: 'blaster', chara: 'dog' },
  ], 120, { rand: rng(5), gags: true });
  const [a, b] = faceOff(m);
  m.nextBoss = m.nextChicken = m.nextBanana = Infinity;    // 測試自己叫出來
  m.bananas = [];
  return [m, a, b];
}

test('搞笑事件：預設關閉，開了才會有老闆、雞、香蕉皮', () => {
  const off = new Match(EMPTY, [{ id: 'a', name: 'A', color: '#f00', weapon: 'blaster', chara: 'cat' }], 120, { rand: rng(1) });
  run(off, 100);
  assert.ok(!off.boss && !off.chicken && off.bananas.length === 0);
  const on = new Match(EMPTY, [{ id: 'a', name: 'A', color: '#f00', weapon: 'blaster', chara: 'cat' }], 120, { rand: rng(1), gags: true });
  const seen = new Set();
  for (let t = 0; t < 100; t += 1 / 60) {
    on.step(1 / 60);
    for (const e of on.drainEvents()) seen.add(e.type);
  }
  for (const k of ['boss', 'chickenIn', 'banana']) assert.ok(seen.has(k), `沒有出現 ${k}`);
  assert.ok(on.bananas.length <= BRAWL.bananaMax);
});

test('搞笑事件：老闆看到站著不動的人＝摸魚被抓、變慢；在動的人沒事', () => {
  const [m, a, b] = gagDuel();
  m.boss = { x: 200, y: 450, dir: 1, face: 1, mode: 'look', modeT: 9, seen: [], t: 0 };
  a.x = 400; a.y = 450;                                     // 站著不動
  b.x = 500; b.y = 460; b.input = { ...b.input, mx: 0, my: 1 };   // 一直在動
  b.vy = BRAWL.speed;
  const list = [];
  for (let i = 0; i < 20; i++) { m.step(1 / 60); evs(m, list); }
  assert.ok(list.some((e) => e.type === 'caught' && e.id === 'a'));
  assert.ok(!list.some((e) => e.type === 'caught' && e.id === 'b'));
  assert.equal(a.caught, 1);
  assert.ok(m.speedMul(a) < m.speedMul(b) + 1e-9 && m.time < a.caughtUntil);
  // 背對老闆的人不會被抓
  const [m2, c] = gagDuel();
  m2.boss = { x: 600, y: 450, dir: 1, face: 1, mode: 'look', modeT: 9, seen: [], t: 0 };
  c.x = 400; c.y = 450;
  for (let i = 0; i < 20; i++) m2.step(1 / 60);
  assert.equal(c.caught, 0);
});

test('搞笑事件：老闆從一邊走到另一邊就離開，之後會再來', () => {
  const [m] = gagDuel();
  m.spawnBoss();
  const list = [];
  for (let t = 0; t < 40 && m.boss; t += 1 / 60) { m.step(1 / 60); evs(m, list); }
  assert.equal(m.boss, null);
  assert.ok(list.some((e) => e.type === 'bossLook'), '中途會停下來回頭看');
  assert.ok(list.some((e) => e.type === 'bossLeave'));
  assert.ok(Number.isFinite(m.nextBoss) && m.nextBoss > m.time);
});

test('搞笑事件：打中亂跑的雞，必殺氣大增', () => {
  const [m, a] = gagDuel();
  a.sp = 0;
  m.spawnChicken();
  const c = m.chicken;
  c.x = 470; c.y = 450; c.vx = 0; c.vy = 0; c.turnAt = 99;
  a.x = 400; a.y = 450; a.aim = 0;
  a.input = { ...a.input, ax: 1, ay: 0 };
  const list = [];
  for (let i = 0; i < 60 && m.chicken; i++) { m.step(1 / 60); evs(m, list); }
  assert.equal(m.chicken, null);
  const hit = list.find((e) => e.type === 'chicken');
  assert.ok(hit && hit.by === 'a');
  assert.ok(a.sp >= BRAWL.chickenSp);
  assert.equal(a.chickens, 1);
});

test('搞笑事件：踩到香蕉皮會滑出去，滑的時候不能控制也不能開槍', () => {
  const [m, a] = gagDuel();
  m.bananas.push({ id: 99, x: 400, y: 450, a: 0 });
  a.x = 400; a.y = 450; a.vx = 200; a.vy = 0;
  a.input = { ...a.input, mx: -1, my: 0, ax: 1, ay: 0 };
  const list = [];
  m.step(1 / 60); evs(m, list);
  assert.ok(list.some((e) => e.type === 'slip' && e.id === 'a'));
  assert.equal(m.bananas.length, 0);
  assert.ok(a.slipT > 0);
  const x0 = a.x;
  const after = [];
  for (let i = 0; i < 20; i++) { m.step(1 / 60); evs(m, after); }
  assert.ok(a.x > x0 + 30, '照原本的方向滑出去（不理會往左的搖桿）');
  assert.ok(!after.some((e) => e.type === 'shot' && (e.id === 'a' || e.owner === 'a')), '滑的時候不能開槍');
  for (let i = 0; i < 60; i++) m.step(1 / 60);
  assert.equal(a.slipT, 0);
  assert.equal(a.slips, 1);
  assert.equal(m.results().find((r) => r.id === 'a').slips, 1);
});

test('搞笑事件：香蕉皮不會長在障礙物、彈跳板或人的腳下', () => {
  for (const arena of ARENAS) {
    const m = new Match(arena, [{ id: 'a', name: 'A', color: '#f00', weapon: 'blaster', chara: 'cat' }], 60, { rand: rng(8), gags: true });
    for (let i = 0; i < 30; i++) {
      m.bananas = [];
      const b = m.spawnBanana();
      if (!b) continue;
      assert.ok(!pointBlocked(m, b.x, b.y, 20), `${arena.id} 香蕉皮在障礙物裡`);
      assert.ok(m.pads.every((q) => Math.hypot(q.x - b.x, q.y - b.y) >= 70));
    }
  }
});

// ── 塗地模式（紅藍兩隊比塗地）────────────────────────

const four = () => [
  { id: 'r1', name: 'R1', color: '#f0f', weapon: 'blaster' },
  { id: 'r2', name: 'R2', color: '#0ff', weapon: 'blaster' },
  { id: 'b1', name: 'B1', color: '#ff0', weapon: 'blaster' },
  { id: 'b2', name: 'B2', color: '#888', weapon: 'blaster' },
];
const TEAM4 = new Map([['r1', 'red'], ['r2', 'red'], ['b1', 'blue'], ['b2', 'blue']]);

test('塗地：照分隊、紅隊從左半邊出發、藍隊從右半邊；顏色換成隊伍顏色', () => {
  const m = new Match(OPEN, four(), 60, { mode: 'turf', teams: TEAM4 });
  for (const p of m.players) {
    assert.equal(p.team, TEAM4.get(p.id));
    assert.ok(p.team === 'red' ? p.x < ARENA_W / 2 : p.x >= ARENA_W / 2, `${p.id} 在自己那半邊`);
    assert.equal(p.color, p.team === 'red' ? '#e23a2c' : '#2a5db0');
  }
});

test('塗地：隊友的子彈穿過隊友不會受傷，打得到敵人', () => {
  const m = new Match(OPEN, four(), 60, { mode: 'turf', teams: TEAM4 });
  run(m, BRAWL.countdown + 0.05);
  const [r1, r2, b1, b2] = m.players;
  r1.x = 400; r1.y = 450; r2.x = 480; r2.y = 450; b1.x = 620; b1.y = 450; b2.x = 1400; b2.y = 100;
  for (const p of m.players) p.protectUntil = 0;
  m.setInput('r1', { ax: 1, ay: 0 });
  run(m, 0.8);
  assert.equal(r2.hp, BRAWL.hp, '隊友沒受傷');
  assert.ok(b1.hp < BRAWL.hp, '敵人中彈');
});

test('塗地：子彈飛過的路上和落點塗成自己隊的顏色；自己的漆上跑得快、對方的漆上變慢', () => {
  const m = new Match(OPEN, four(), 60, { mode: 'turf', teams: TEAM4 });
  run(m, BRAWL.countdown + 0.05);
  const r1 = m.players[0];
  r1.x = 300; r1.y = 200;
  for (const p of m.players.slice(1)) { p.x = 1500; p.y = 850; }
  m.setInput('r1', { ax: 1, ay: 0 });
  run(m, 0.6);
  m.setInput('r1', { ax: 0, ay: 0 });
  run(m, 1);
  assert.ok(m.coverage().red > 0, '有塗到');
  assert.equal(m.coverage().blue, 0);
  assert.ok(r1.painted > 0, '算在 R1 身上');
  // 子彈飛過的路上（往右 100～500 的走廊）有一段一段的紅漆
  let red = 0;
  for (let x = r1.x + 100; x < r1.x + 500; x += 8) for (let y = r1.y - 24; y <= r1.y + 24; y += 8) if (m.turfAt(x, y) === 'red') red++;
  assert.ok(red > 30, `子彈飛過的路上是紅的（${red}）`);
  // 速度
  const base = r1.weapon.moveMul;
  m.ink(800, 600, 80, 'red');
  r1.x = 800; r1.y = 600;
  assert.ok(Math.abs(m.speedMul(r1) - base * BRAWL.turfOwn) < 1e-9, '自己的漆上變快');
  const before = m.coverage().red;
  m.ink(800, 600, 80, 'blue');
  assert.ok(m.coverage().red < before, '被對方蓋過去');
  assert.ok(Math.abs(m.speedMul(r1) - base * BRAWL.turfFoe) < 1e-9, '對方的漆上變慢');
});

test('塗地：時間到塗比較多的那隊贏，結果有兩隊的 %、每個人塗了多少', () => {
  const m = new Match(OPEN, four(), 2, { mode: 'turf', teams: TEAM4 });
  run(m, BRAWL.countdown + 0.05);
  m.ink(1200, 450, 300, 'blue', 'b1');
  m.ink(300, 450, 120, 'red', 'r2');
  run(m, 2.1);
  assert.equal(m.state, 'done');
  assert.equal(m.winner(), 'blue');
  const res = m.results();
  for (const r of res) {
    assert.equal(r.win, 'blue');
    assert.equal(r.place, r.team === 'blue' ? 1 : 2);
    assert.ok(r.blue > r.red && r.red > 0);
  }
  assert.ok(res.find((r) => r.id === 'b1').paint > res.find((r) => r.id === 'r2').paint);
  // 每個人塗的 % 加起來＝那隊塗的 %（被蓋掉的不算）
  const sum = (t) => res.filter((r) => r.team === t).reduce((a, r) => a + r.paint, 0);
  assert.ok(Math.abs(sum('blue') - res[0].blue) < 0.3 && Math.abs(sum('red') - res[0].red) < 0.3, `${sum('red')} ${res[0].red}`);
});

test('塗地：被對方蓋掉的漆就不算原本那個人的', () => {
  const m = new Match(OPEN, four(), 60, { mode: 'turf', teams: TEAM4 });
  m.ink(400, 450, 100, 'red', 'r1');
  const had = m.players[0].painted;
  assert.ok(had > 0);
  m.ink(400, 450, 100, 'blue', 'b1');
  assert.equal(m.players[0].painted, 0);
  assert.equal(m.players[2].painted, had);
});

test('塗地：8 台電腦打滿 2 分鐘，兩隊都有塗地、沒有打到隊友', () => {
  const entries = Array.from({ length: 8 }, (_, i) => ({ id: 'b' + i, name: 'b' + i, color: '#888', chara: 'cat', weapon: WEAPONS[i % 3].id, bot: true }));
  const m = new Match(ROOF, entries, 120, { rand: rng(3), botInput: brawlBotInput, mode: 'turf' });
  let ff = 0;
  while (m.state !== 'done') {
    m.step(1 / 60);
    for (const e of m.drainEvents()) {
      if (e.type !== 'hit') continue;
      const a = m.players.find((q) => q.id === e.by), v = m.players.find((q) => q.id === e.id);
      if (a && v && a.team === v.team) ff++;
    }
  }
  const c = m.coverage();
  assert.equal(ff, 0, '隊友傷害');
  assert.ok(c.red > 0.2 && c.blue > 0.2, `兩隊都塗了不少：紅 ${c.red.toFixed(2)} 藍 ${c.blue.toFixed(2)}`);
  for (const p of m.players) assert.ok(!pointBlocked(m, p.x, p.y, BRAWL.radius - 2), `${p.id} 沒卡進障礙物`);
});

// ── 懸賞 ─────────────────────────────────────────────

test('懸賞（混戰）：唯一領先、至少 3 分的人被懸賞；打倒他多拿分', () => {
  const m = new Match(OPEN, [...two(), { id: 'c', name: 'C', color: '#0f0', weapon: 'blaster' }], 60);
  run(m, BRAWL.countdown + 0.05);
  const [a, b, c] = m.players;
  a.pts = 3; c.pts = 3;
  m.updateBounty();
  assert.equal(m.bounty, null, '同分不懸賞');
  c.pts = 0;
  m.updateBounty();
  assert.deepEqual(m.bounty, { id: 'a', bonus: 2 }, '領先 3 分：懸賞 +2');
  a.pts = 9;
  m.updateBounty();
  assert.equal(m.bounty.bonus, BRAWL.bountyMax, '最多 +3');
  m.drainEvents();
  for (const p of m.players) p.protectUntil = 0;
  a.hp = 5;
  m.damage(a, 20, 'b');
  assert.equal(a.alive, false);
  assert.equal(b.pts, 1 + BRAWL.bountyMax, '一般 1 分＋懸賞');
  assert.equal(b.ko, 1);
  assert.equal(b.bounties, 1);
  const ev = m.drainEvents();
  assert.ok(ev.some((e) => e.type === 'bountyKo' && e.id === 'b' && e.victim === 'a' && e.bonus === BRAWL.bountyMax));
  assert.ok(!m.bounty || m.bounty.id !== 'a', '躺在地上的人不掛懸賞');
  run(m, BRAWL.respawn + 0.6);
  assert.equal(m.bounty && m.bounty.id, 'a', '復活後還是領先，又被懸賞');
});

test('懸賞（塗地）：領先那隊塗最多的人被懸賞；打倒他在那裡潑一大灘自己隊的漆', () => {
  const m = new Match(OPEN, four(), 60, { mode: 'turf', teams: TEAM4 });
  run(m, BRAWL.countdown + 0.05);
  const [r1, , b1] = m.players;
  m.ink(400, 450, 300, 'red', 'r1');
  m.updateBounty();
  assert.deepEqual(m.bounty, { id: 'r1', bonus: 0 });
  for (const p of m.players) p.protectUntil = 0;
  r1.x = 400; r1.y = 450; r1.hp = 5;
  const before = m.coverage().blue;
  m.drainEvents();
  m.damage(r1, 20, 'b1');
  const ev = m.drainEvents();
  assert.ok(ev.some((e) => e.type === 'bountyKo' && e.paint), '懸賞達成');
  assert.equal(m.turfAt(400 + BRAWL.turfBounty - 20, 450), 'blue', '潑了一大灘藍色');
  assert.ok(m.coverage().blue - before > 0.04);
  assert.equal(b1.bounties, 1);
});
