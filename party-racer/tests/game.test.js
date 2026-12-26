// 遊戲邏輯測試：node --test tests/   （不需要安裝任何套件）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS, CARS, WORLD, COLORS, MAX_PLAYERS } from '../js/config.js';
// 規則測試照原本的賽道寫（辦公室的 B1 停車場排第一個之後，TRACKS[0] 不再是陽光環道）
const T = (id) => TRACKS.find((t) => t.id === id);
import { buildTrack, minSeparation, bounds, locate, cornersOf } from '../js/track.js';
import { Race } from '../js/race.js';
import { makeCar, stepCar, collideCars, speedOf } from '../js/physics.js';
import { botInput } from '../js/ai.js';
import { landmarksOf, cornerTagsOf } from '../js/scenery.js';
import { tiltSteer, Tilt } from '../js/tilt.js';
import { ITEMS, ITEM, ITEM_KINDS, placeBoxes, rollItem, trackPoint, useItem } from '../js/items.js';

function rng(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function runToEnd(race, limit = 400) {
  while (race.state !== 'done' && race.time < limit) race.step(1 / 60);
}

test('設定：至少 3 款車、顏色數量夠 8 人用', () => {
  assert.ok(CARS.length >= 3);
  assert.ok(COLORS.length >= MAX_PLAYERS);
  assert.equal(new Set(CARS.map((c) => c.id)).size, CARS.length);
  for (const c of CARS) for (const k of ['maxSpeed', 'accel', 'handling', 'grip', 'mass', 'offroad']) assert.ok(c[k] > 0, `${c.id}.${k}`);
});

for (const def of TRACKS) {
  const tr = buildTrack(def);

  test(`賽道 ${def.id}：不同路段距離夠遠，不能穿越捷徑`, () => {
    const need = tr.width + 2 * tr.runoff + 10;
    const sep = minSeparation(tr);
    assert.ok(sep.dist >= need, `最近距離 ${sep.dist.toFixed(0)} < ${need}`);
  });

  test(`賽道 ${def.id}：護欄完整落在畫面內`, () => {
    const b = bounds(tr);
    const m = tr.half + tr.runoff;
    assert.ok(b.x0 - m >= 0 && b.y0 - m >= 0, JSON.stringify(b));
    assert.ok(b.x1 + m <= WORLD.w && b.y1 + m <= WORLD.h, JSON.stringify(b));
  });

  test(`賽道 ${def.id}：起跑線後方至少 200 單位是直線（8 台車的起跑格）`, () => {
    for (let k = 0; k < Math.round(200 / tr.ds); k++) {
      const i = (tr.n - k) % tr.n;
      assert.ok(tr.curv[i] < 0.004, `起跑格附近彎度太大 i=${i} curv=${tr.curv[i]}`);
    }
  });

  test(`賽道 ${def.id}：每款車的電腦都能跑完，而且差距不會太大`, () => {
    const times = {};
    for (const car of CARS) {
      const race = new Race(tr, [{ id: 'a', name: 'a', color: '#fff', car: car.id, bot: true, skill: 0.95 }], 2, { rand: rng(3) });
      runToEnd(race);
      assert.ok(race.cars[0].finished, `${car.id} 沒跑完`);
      times[car.id] = race.cars[0].finishTime;
    }
    const v = Object.values(times);
    const spread = Math.max(...v) / Math.min(...v) - 1;
    assert.ok(spread < 0.12, `車款差距 ${(spread * 100).toFixed(1)}% 太大：${JSON.stringify(times)}`);
  });
}

test('8 台車完整比賽：名次 1~8 不重複、狀態結束', () => {
  const tr = buildTrack(T('crown'));
  const entries = Array.from({ length: 8 }, (_, i) => ({ id: 'b' + i, name: 'b' + i, color: COLORS[i].hex, car: CARS[i % CARS.length].id, bot: true }));
  const race = new Race(tr, entries, 2, { rand: rng(11) });
  runToEnd(race);
  assert.equal(race.state, 'done');
  const res = race.results();
  assert.deepEqual(res.map((r) => r.place), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.ok(res.every((r) => r.finished));
  for (let i = 1; i < res.length; i++) assert.ok(res[i].time >= res[i - 1].time);
});

test('倒數 3 秒期間車子不能動', () => {
  const tr = buildTrack(T('sunny'));
  const race = new Race(tr, [{ id: 'p', name: 'p', color: '#fff', car: 'comet' }], 1);
  race.setInput('p', { s: 0, g: 1, b: 0, n: 1 });
  const x0 = race.cars[0].x;
  for (let i = 0; i < 170; i++) race.step(1 / 60);
  assert.equal(race.state, 'countdown');
  assert.equal(race.cars[0].x, x0);
  const kinds = race.drainEvents().map((e) => e.type + (e.n || ''));
  assert.deepEqual(kinds, ['count3', 'count2', 'count1']);
  for (let i = 0; i < 20; i++) race.step(1 / 60);
  assert.equal(race.state, 'running');
  assert.ok(race.cars[0].x !== x0);
});

test('只按氮氣（沒按油門）也會加速噴射：手機右手只能按一顆按鈕', () => {
  const tr = buildTrack(T('sunny'));
  const race = new Race(tr, [{ id: 'p', name: 'p', color: '#fff', car: 'comet' }, { id: 'q', name: 'q', color: '#000', car: 'comet' }], 1);
  for (let i = 0; i < 200; i++) race.step(1 / 60);         // 倒數結束
  race.setInput('p', { s: 0, g: 0, b: 0, n: 1 });
  race.setInput('q', { s: 0, g: 1, b: 0, n: 0 });
  const [p, q] = race.cars;
  let boosted = false;
  for (let i = 0; i < 90; i++) { race.step(1 / 60); boosted ||= p.boosting; }
  assert.ok(boosted, '按氮氣要噴');
  assert.ok(p.nitro < 0.8, '氮氣有消耗');
  assert.ok(Math.hypot(p.vx, p.vy) > Math.hypot(q.vx, q.vy) + 5, '比只踩油門的車快');
  // 煞車優先：按煞車＋氮氣不會往前衝
  race.setInput('p', { s: 0, g: 0, b: 1, n: 1 });
  for (let i = 0; i < 30; i++) race.step(1 / 60);
  assert.equal(p.boosting, false);
});

test('倒車來回穿越終點線不會被算成一圈', () => {
  const tr = buildTrack(T('sunny'));
  const race = new Race(tr, [{ id: 'p', name: 'p', color: '#fff', car: 'comet' }], 3);
  for (let i = 0; i < 200; i++) race.step(1 / 60);         // 倒數結束
  const car = race.cars[0];
  let crossings = 0;
  for (let round = 0; round < 3; round++) {
    race.setInput('p', { g: 1 });
    for (let i = 0; i < 600 && car.prog < 15; i++) race.step(1 / 60);   // 往前過線
    if (car.prog >= 15) crossings++;
    race.setInput('p', { b: 1 });
    for (let i = 0; i < 600 && car.prog > -15; i++) race.step(1 / 60);  // 煞停再倒車退回線後
    assert.ok(car.prog <= -15, '有倒車退回線後');
  }
  assert.equal(crossings, 3, '確實往前穿越終點線 3 次');
  assert.equal(car.lapsDone, 0);
  assert.equal(race.lap(car), 1);
});

test('逆向行駛會被偵測', () => {
  const tr = buildTrack(T('sunny'));
  const race = new Race(tr, [{ id: 'p', name: 'p', color: '#fff', car: 'comet' }], 3);
  for (let i = 0; i < 200; i++) race.step(1 / 60);
  const car = race.cars[0];
  car.a += Math.PI;                                          // 掉頭
  race.setInput('p', { g: 1 });
  for (let i = 0; i < 120; i++) race.step(1 / 60);
  assert.ok(car.wrongWay);
  assert.ok(car.prog < 0);
});

test('一直打方向盤也衝不出護欄', () => {
  const tr = buildTrack(T('city'));
  const race = new Race(tr, [{ id: 'p', name: 'p', color: '#fff', car: 'bolt' }], 3);
  for (let i = 0; i < 200; i++) race.step(1 / 60);
  race.setInput('p', { g: 1, n: 1, s: 0.15 });
  let worst = 0;
  for (let i = 0; i < 60 * 20; i++) {
    race.step(1 / 60);
    const c = race.cars[0];
    worst = Math.max(worst, Math.abs(locate(tr, c.x, c.y, c.idx).lat));
  }
  assert.ok(worst <= tr.half + tr.runoff + 2, `最遠偏離 ${worst.toFixed(1)}`);
});

test('草地上會減速，重量型車減得比較少', () => {
  const top = {};
  for (const id of ['bolt', 'bull']) {
    const def = CARS.find((c) => c.id === id);
    const car = makeCar(def, { x: 0, y: 0, a: 0 });
    car.offroad = true;
    for (let i = 0; i < 600; i++) stepCar(car, { g: 1 }, 1 / 60);
    top[id] = speedOf(car) / def.maxSpeed;
  }
  assert.ok(top.bolt < 0.6);
  assert.ok(top.bull > top.bolt + 0.25);
});

test('碰撞：重的車把輕的車推得比較遠', () => {
  const bull = makeCar(CARS.find((c) => c.id === 'bull'), { x: 0, y: 0, a: 0 });
  const pixie = makeCar(CARS.find((c) => c.id === 'pixie'), { x: 20, y: 0, a: Math.PI });
  bull.vx = 150; pixie.vx = -150;
  const hits = collideCars([bull, pixie]);
  assert.equal(hits.length, 1);
  assert.ok(pixie.vx > 0, '輕的車被反彈');
  assert.ok(Math.abs(bull.vx) < Math.abs(pixie.vx));
});

test('真人都到終點就結束，不用等電腦', () => {
  const tr = buildTrack(T('sunny'));
  const race = new Race(tr, [
    { id: 'p', name: 'p', color: '#fff', car: 'comet' },
    { id: 'b', name: 'b', color: '#000', car: 'comet', bot: true, skill: 0.5 },
  ], 1, { rand: rng(5) });
  // 讓真人用電腦的邏輯開（模擬一位很會開的玩家）
  race.cars[0].bot = true;
  race.cars[0].brain = { ...race.cars[1].brain, skill: 1, rand: rng(9) };
  race.step(1 / 60);
  race.cars[0].bot = false;
  while (race.state !== 'done' && race.time < 120) {
    race.setInput('p', botInput(tr, race.cars[0], race.cars[0].brain, 1 / 60));
    race.step(1 / 60);
  }
  assert.equal(race.state, 'done');
  assert.ok(race.cars[0].finished);
  assert.ok(!race.cars[1].finished, '慢的電腦還沒到也結束了');
});

test('主題賽道：遊樂園有摩天輪和旋轉木馬，沙漠有金字塔', () => {
  const kinds = (id) => landmarksOf(buildTrack(TRACKS.find((t) => t.id === id))).map((l) => l.kind);
  const park = kinds('park'), desert = kinds('desert');
  assert.ok(park.includes('ferris') && park.includes('carousel'), JSON.stringify(park));
  assert.ok(desert.filter((k) => k === 'pyramid').length >= 2, JSON.stringify(desert));
});

for (const def of TRACKS) {
  test(`賽道 ${def.id}：地標不會壓到賽道或護欄，也不會跑出畫面`, () => {
    const tr = buildTrack(def);
    for (const l of landmarksOf(tr)) {
      let min = Infinity;
      for (const p of tr.pts) min = Math.min(min, Math.hypot(p.x - l.x, p.y - l.y));
      assert.ok(min >= tr.half + tr.runoff + l.r - 4, `${l.kind} 離賽道太近：${min.toFixed(0)}`);
      if (!l.lot) assert.ok(l.x - l.r > -10 && l.y - l.r > -10 && l.x + l.r < WORLD.w + 10 && l.y + l.r < WORLD.h + 10, `${l.kind} 超出畫面`);
    }
  });
}

// ── 道具賽 ─────────────────────────────────────────

function itemRace(n = 2, opts = {}) {
  const tr = buildTrack(T('sunny'));
  const entries = Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'p' + i, color: '#e23a2c', car: 'comet' }));
  const race = new Race(tr, entries, 2, { rand: rng(5), items: true, ...opts });
  while (race.state === 'countdown') race.step(1 / 60);
  race.drainEvents();
  return { tr, race };
}

test('道具賽：每條賽道兩排、每排三個道具箱，都在柏油路面上', () => {
  for (const def of TRACKS) {
    const tr = buildTrack(def);
    const boxes = placeBoxes(tr);
    assert.equal(boxes.length, 6);
    for (const b of boxes) assert.ok(Math.abs(locate(tr, b.x, b.y).lat) < tr.half - 8, `${def.id} 箱子離路邊太近`);
  }
  // 沒開道具賽就沒有箱子
  const plain = new Race(buildTrack(T('sunny')), [{ id: 'a', name: 'a', color: '#fff', car: 'comet' }], 1);
  assert.equal(plain.boxes.length, 0);
});

test('道具賽：trackPoint 沿著賽道中心線，lat 往右偏', () => {
  const tr = buildTrack(T('crown'));
  for (const along of [0, 123.4, tr.length * 0.5, tr.length - 1, tr.length + 50]) {
    const p = trackPoint(tr, along, 20);
    const loc = locate(tr, p.x, p.y);
    assert.ok(Math.abs(loc.lat - 20) < 3, `lat ${loc.lat}`);
    const a = ((along % tr.length) + tr.length) % tr.length;
    const d = Math.abs(loc.along - a);
    assert.ok(Math.min(d, tr.length - d) < 6, `along ${loc.along} vs ${a}`);
  }
});

test('道具賽：落後的人比較容易抽到渦輪和彩彈砲，領先的人比較常拿到油漬', () => {
  const count = (frac) => {
    const r = rng(42), c = Object.fromEntries(ITEM_KINDS.map((k) => [k, 0]));
    for (let i = 0; i < 4000; i++) c[rollItem(r, frac)]++;
    return c;
  };
  const first = count(0), last = count(1);
  assert.ok(last.turbo > first.turbo * 2, JSON.stringify({ first, last }));
  assert.ok(last.paint > first.paint * 2);
  assert.ok(first.oil > last.oil * 2);
  for (const k of ITEM_KINDS) assert.ok(first[k] > 0 && last[k] > 0, k);
});

test('道具賽：開過道具箱就拿到道具，轉盤轉完才能用；箱子過一下會長回來', () => {
  const { race } = itemRace(1);
  const car = race.cars[0];
  const b = race.boxes[1];
  car.x = b.x; car.y = b.y;
  race.step(1 / 60);
  const ev = race.drainEvents();
  assert.ok(ev.some((e) => e.type === 'box' && e.kind && e.id === car.id));
  assert.ok(ITEMS[car.item]);
  assert.ok(b.respawn > 0);
  assert.equal(useItem(race, car), false, '轉盤還在轉就不能用');
  car.x += 200; car.vx = car.vy = 0;   // 離開箱子，免得停在上面一直吃
  for (let t = 0; t < ITEM.rollTime + 0.1; t += 1 / 60) race.step(1 / 60);
  assert.ok(race.drainEvents().some((e) => e.type === 'itemReady'));
  for (let t = 0; t < ITEM.boxRespawn; t += 1 / 60) race.step(1 / 60);
  assert.equal(b.respawn, 0);
});

test('道具賽：按道具鍵只用一次（按住不會連發），渦輪比平常快', () => {
  const { race } = itemRace(2);
  const [a, b] = race.cars;
  // 兩台車並排、同一條直線上；a 用渦輪，b 不用
  for (const c of race.cars) { c.input = { s: 0, g: 1, b: 0, n: 0, it: 0 }; }
  a.item = 'turbo'; a.itemRoll = 0;
  race.setInput(a.id, { g: 1, it: 1 });
  race.setInput(b.id, { g: 1 });
  race.step(1 / 60);
  assert.equal(a.item, null);
  assert.ok(a.turboT > 0);
  assert.ok(race.drainEvents().some((e) => e.type === 'use' && e.kind === 'turbo'));
  a.item = 'shield';
  race.setInput(a.id, { g: 1, it: 1 });   // 還按著
  race.step(1 / 60);
  assert.equal(a.item, 'shield', '按住不放不會再用掉下一個道具');
  let maxA = 0, maxB = 0;
  for (let i = 0; i < 90; i++) { race.step(1 / 60); maxA = Math.max(maxA, speedOf(a)); maxB = Math.max(maxB, speedOf(b)); }
  assert.ok(maxA > maxB * 1.15, `渦輪 ${maxA.toFixed(0)} vs 一般 ${maxB.toFixed(0)}`);
  assert.equal(a.nitro, 1, '渦輪不耗氮氣');
});

test('道具賽：踩到油漬會轉兩圈、變慢，轉完車頭方向不變；丟油的人自己一秒內不會滑', () => {
  const { race } = itemRace(2);
  const [a, b] = race.cars;
  a.item = 'oil'; a.itemRoll = 0;
  useItem(race, a);
  assert.equal(race.slicks.length, 1);
  const s = race.slicks[0];
  a.x = s.x; a.y = s.y;
  race.step(1 / 60);
  assert.equal(a.spinT, 0, '自己的油剛丟下來不會滑');
  // b 開過去
  b.x = s.x; b.y = s.y; b.vx = 200; b.vy = 0; b.a = 0.3;
  race.step(1 / 60);
  assert.ok(b.spinT > 0);
  assert.ok(Math.hypot(b.vx, b.vy) < 120);
  const ev = race.drainEvents();
  assert.ok(ev.some((e) => e.type === 'spin' && e.id === b.id && e.by === a.id && e.cause === 'oil'));
  assert.equal(race.slicks.length, 0, '油漬被踩過就沒了');
  let turned = 0, prev = b.a;
  while (b.spinT > 0) {
    race.step(1 / 60);
    let d = b.a - prev; while (d < -Math.PI) d += Math.PI * 2; while (d > Math.PI) d -= Math.PI * 2;
    turned += d; prev = b.a;
  }
  assert.ok(Math.abs(turned - Math.PI * 4) < 0.3, `轉了 ${(turned / Math.PI).toFixed(2)}π`);
  assert.ok(Math.abs(b.a - 0.3) < 1e-6);
});

test('道具賽：彩彈沿著賽道追上前面的車；護盾擋得住一次', () => {
  const { tr, race } = itemRace(3);
  const [a, b, c] = race.cars;
  const put = (car, along, lat) => {
    const p = trackPoint(tr, along, lat);
    const loc = locate(tr, p.x, p.y);
    Object.assign(car, { x: p.x, y: p.y, vx: 0, vy: 0, idx: loc.i, lastAlong: loc.along, a: Math.atan2(tr.ty[loc.i], tr.tx[loc.i]) });
    car.input = { s: 0, g: 0, b: 0, n: 0, it: 0 };
  };
  put(a, 300, -20); put(b, 520, 25); put(c, 1400, 0);
  a.item = 'paint'; a.itemRoll = 0;
  useItem(race, a);
  let hit = null;
  for (let i = 0; i < 120 && !hit; i++) {
    race.step(1 / 60);
    hit = race.drainEvents().find((e) => e.type === 'spin');
  }
  assert.ok(hit && hit.id === b.id && hit.by === a.id && hit.cause === 'paint', JSON.stringify(hit));
  // 再打一次，這次 b 有護盾
  while (b.spinT > 0) race.step(1 / 60);
  put(a, 300, -20); put(b, 520, 25);
  b.shieldT = ITEM.shieldTime;
  a.item = 'paint'; a.itemRoll = 0;
  useItem(race, a);
  let ev = [];
  for (let i = 0; i < 120; i++) { race.step(1 / 60); ev = ev.concat(race.drainEvents()); if (ev.some((e) => e.type === 'block')) break; }
  assert.ok(ev.some((e) => e.type === 'block' && e.id === b.id));
  assert.equal(b.spinT, 0);
  assert.equal(b.shieldT, 0, '護盾擋一次就破');
});

test('道具賽：電腦車整場會吃箱子、用道具，比賽照樣跑得完', () => {
  const tr = buildTrack(T('sunny'));
  const entries = Array.from({ length: 6 }, (_, i) => ({ id: 'b' + i, name: 'b' + i, color: '#fff', car: CARS[i % CARS.length].id, bot: true, skill: 0.93 }));
  const race = new Race(tr, entries, 2, { rand: rng(17), items: true });
  const seen = {};
  while (race.state !== 'done' && race.time < 300) {
    race.step(1 / 60);
    for (const e of race.drainEvents()) seen[e.type === 'use' ? 'use:' + e.kind : e.type] = (seen[e.type === 'use' ? 'use:' + e.kind : e.type] || 0) + 1;
  }
  assert.equal(race.state, 'done');
  assert.ok(race.cars.every((c) => c.finished), '全部電腦車都到終點');
  assert.ok((seen.box || 0) >= 6, JSON.stringify(seen));
  const kinds = Object.keys(seen).filter((k) => k.startsWith('use:'));
  assert.ok(kinds.length >= 3, `用過的道具種類太少：${JSON.stringify(seen)}`);
  assert.ok((seen.spin || 0) >= 1, JSON.stringify(seen));
});

test('夜景城市：有圓環廣場、霓虹招牌和一整片街區大樓（最高那棟有停機坪）', () => {
  const list = landmarksOf(buildTrack(TRACKS.find((t) => t.id === 'city')));
  const kinds = list.map((l) => l.kind);
  assert.ok(kinds.includes('plaza') && kinds.includes('neon'), JSON.stringify(kinds));
  assert.ok(kinds.filter((k) => k === 'bldg').length >= 20, `大樓只有 ${kinds.filter((k) => k === 'bldg').length} 棟`);
});

for (const def of TRACKS) {
  test(`賽道 ${def.id}：找得到彎道，依行進順序編號、用設定的彎道名`, () => {
    const tr = buildTrack(def);
    const cs = cornersOf(tr);
    assert.ok(cs.length >= 3, `只找到 ${cs.length} 個彎`);
    cs.forEach((c, j) => {
      assert.equal(c.num, j + 1);
      if (j) assert.ok(c.i > cs[j - 1].i, '編號沒有照行進順序');
      assert.ok(Math.abs(c.deg) >= 40);
      assert.equal(c.side, c.deg > 0 ? -1 : 1);
      if (def.corners && def.corners[j]) assert.equal(c.name, def.corners[j]);
    });
    // 整圈下來大致轉一圈（直線上的微彎不算，所以不會剛好 360 度）
    const total = Math.abs(cs.reduce((a, c) => a + c.deg, 0));
    assert.ok(total > 200 && total < 470, `彎道總轉角 ${total}`);
  });

  test(`賽道 ${def.id}：每個彎都有編號牌，牌子不壓到賽道、不互相重疊、不跑出畫面`, () => {
    const tr = buildTrack(def);
    const tags = cornerTagsOf(tr);
    assert.equal(tags.length, cornersOf(tr).length, '有彎道沒有牌子');
    for (const t of tags) {
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) {
        const x = t.x + (dx * t.w) / 2, y = t.y + (dy * t.h) / 2;
        assert.ok(x >= 0 && y >= 0 && x <= WORLD.w && y <= WORLD.h, `${t.name} 超出畫面`);
        let min = Infinity;
        for (const p of tr.pts) min = Math.min(min, Math.hypot(p.x - x, p.y - y));
        assert.ok(min > tr.half + tr.runoff, `${t.name} 壓到賽道（${min.toFixed(0)}）`);
      }
    }
    for (let i = 0; i < tags.length; i++) {
      for (let j = i + 1; j < tags.length; j++) {
        const a = tags[i], b = tags[j];
        assert.ok(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2, `${a.name} 和 ${b.name} 重疊`);
      }
    }
  });
}

test('體感方向盤：放平不轉；直拿往右傾＝右轉；橫拿左邊放低＝左轉；手機立起來超過垂直也不會反向', () => {
  assert.equal(tiltSteer(0, 0, 0), 0);
  assert.equal(tiltSteer(null, 3, 0), null);
  assert.ok(tiltSteer(30, 15, 0) > 0.4, '直拿右邊放低要右轉');
  assert.ok(tiltSteer(30, -15, 0) < -0.4, '直拿左邊放低要左轉');
  // 橫拿（手機頂端在左邊，螢幕角度 90）：平放時左邊放低＝beta 變負
  assert.ok(tiltSteer(-15, 0, 90) < -0.4);
  assert.ok(tiltSteer(15, 0, 90) > 0.4);
  // 另一個方向橫拿（角度 270）：左右相反
  assert.ok(tiltSteer(15, 0, 270) < -0.4);
  // 橫拿、手機立起來（gamma 接近 -90）時在螢幕平面上轉 15 度
  assert.ok(tiltSteer(-15, -88, 90) < -0.4);
  // 往後仰超過垂直：同一個姿勢會變成 beta±180、gamma 換號，結果要一樣
  assert.ok(Math.abs(tiltSteer(-15, -80, 90) - tiltSteer(-165, 80, 90)) < 1e-9);
  // 傾斜很小在死區內；傾斜很大就打滿
  assert.equal(tiltSteer(1, 0, 90), 0);
  assert.equal(tiltSteer(60, 0, 90), 1);
});

test('體感方向盤：手機鎖定直向、遊戲畫面被轉成橫向時，照橫拿的方向算', () => {
  const read = (extra) => { const t = new Tilt(() => {}, () => extra); t.read({ beta: 15, gamma: 0 }); return t.v; };
  assert.equal(read(0), 0, '直向畫面：前後傾不會轉');
  assert.ok(read(90) > 0.15, '畫面轉 90° 後，橫拿右邊放低＝右轉');
});

test('電腦強度：高的比中的快、中的比低的快；沒指定就是中', async () => {
  const { lvOf, byLv, lvRange } = await import('../js/botlevel.js');
  assert.equal(lvOf({}), 1);
  assert.equal(lvOf({ lv: 7 }), 1);
  assert.equal(byLv({ lv: 2 }, ['a', 'b', 'c']), 'c');
  const v = lvRange({ lv: 0 }, [[1, 2], [3, 4], [5, 6]], () => 0.5);
  assert.equal(v, 1.5);
  const time = (lv) => {
    let tot = 0;
    for (let s = 1; s <= 2; s++) {
      const race = new Race(buildTrack(T('sunny')), [{ id: 'a', name: 'a', color: '#fff', car: CARS[0].id, bot: true, lv }], 2, { rand: rng(s) });
      for (let i = 0; i < 60 * 300 && !race.cars[0].finished; i++) race.step(1 / 60);
      assert.ok(race.cars[0].finished, `強度 ${lv} 要跑完`);
      tot += race.cars[0].finishTime;
    }
    return tot / 2;
  };
  const lo = time(0), mid = time(1), hi = time(2);
  assert.ok(hi < mid && mid < lo, `兩圈時間 低 ${lo.toFixed(1)}／中 ${mid.toFixed(1)}／高 ${hi.toFixed(1)}`);
  assert.ok(lo - hi > 2, '差距要感覺得出來');
});

test('搞笑稱號用：賽車會記撞車、撞牆、被道具打轉與用道具打中人的次數', () => {
  const tr = buildTrack(T('sunny'));
  const race = new Race(tr, [
    { id: 'a', name: 'a', color: '#fff', car: CARS[0].id, bot: true, skill: 0.9 },
    { id: 'b', name: 'b', color: '#000', car: CARS[0].id, bot: true, skill: 0.9 },
  ], 2, { rand: rng(5) });
  const r0 = race.results()[0];
  for (const k of ['bumps', 'walls', 'spins', 'itemHits']) assert.equal(typeof r0[k], 'number', k);
});
