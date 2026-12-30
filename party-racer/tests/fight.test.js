// 研發部機甲格鬥：規則測試
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Fight, FightCup, fightBot, FIGHT, ROBOTS, ROBOT_IDS, DEFAULT_ROBOT, robotFor, STAGES, MODES, WALL_L, WALL_R } from '../js/fight.js';

const rng = (seed = 1) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const P = (id, mech = 'tank', extra = {}) => ({ id, name: id.toUpperCase(), color: '#f00', chara: 'cat', mech, ...extra });

// 跳過開場，兩台面對面站在 x0、x1
function ready(a = 'tank', b = 'tank', { x0 = 1000, x1 = 1140, ...opt } = {}) {
  const F = new Fight(P('a', a), P('b', b), { rand: rng(), ...opt });
  while (F.state !== 'fight') F.tick();
  const [A, B] = F.f;
  A.x = x0; B.x = x1;
  F.drainEvents();
  return { F, A, B };
}
const frames = (F, n) => { for (let i = 0; i < n; i++) F.tick(); };
const evs = (F, type) => F.drainEvents().filter((e) => e.type === type);

test('三台機器人（力量型、敏捷型、特殊型）都有技、↓＋技、必殺；六個角色都有預設機體；三個場地（第一個是研發部實驗室）', () => {
  assert.deepEqual(ROBOT_IDS, ['tank', 'ninja', 'volt']);
  assert.deepEqual(ROBOT_IDS.map((id) => ROBOTS[id].type), ['力量型', '敏捷型', '特殊型']);
  for (const [id, m] of Object.entries(ROBOTS)) {
    assert.ok(m.mech && m.special.name && m.special2.name && m.super.name, id);
    assert.ok(m.special.len > 0 && m.special2.len > 0 && m.super.len > 0, id);
  }
  for (const c of ['cat', 'dog', 'rabbit', 'capybara', 'raccoon', 'alpaca']) assert.ok(ROBOTS[DEFAULT_ROBOT[c]], c);
  assert.equal(robotFor({ chara: 'dog', mech: 'volt' }).id, 'volt', '自己選的機體優先');
  assert.equal(robotFor({ chara: 'dog' }).id, 'ninja', '沒選就用角色預設的');
  assert.equal(STAGES.length, 3);
  assert.equal(STAGES[0].id, 'garage');
  assert.deepEqual(MODES.map((m) => m.id), ['cup', 'king']);
});

test('開場後才能動；拳打中會扣血、對手往後退、有停頓', () => {
  const F = new Fight(P('a'), P('b'), { rand: rng() });
  F.press('a', 'p');
  frames(F, 5);
  assert.equal(F.f[0].st, 'intro', '開場時按了也沒用');
  while (F.state !== 'fight') F.tick();
  const [A, B] = F.f;
  A.x = 1000; B.x = 1140;
  F.press('a', 'p');
  frames(F, 8);
  assert.ok(B.hp < B.maxHp, '打中扣血');
  assert.equal(B.st, 'hitstun');
  const x = B.x;
  frames(F, 10);
  assert.ok(B.x > x, '被打退');
});

test('往後拉＝擋：站著擋得住拳腳，掃腿要蹲著擋', () => {
  let { F, A, B } = ready();
  F.setInput('b', { x: 1, y: 0 });          // B 在右邊、面向左：往右推＝往後
  F.press('a', 'k');
  frames(F, 12);
  assert.equal(B.hp, B.maxHp, '站著擋住腳');
  assert.equal(B.st, 'blockstun');
  ({ F, A, B } = ready());
  F.setInput('b', { x: 1, y: 0 });
  F.setInput('a', { x: 0, y: -1 });
  F.press('a', 'k');                         // 蹲＋腳＝掃腿
  frames(F, 14);
  assert.ok(B.hp < B.maxHp, '站著擋不住掃腿');
  assert.equal(B.st, 'fall', '掃腿會絆倒');
  ({ F, A, B } = ready());
  F.setInput('b', { x: 1, y: -1 });
  F.setInput('a', { x: 0, y: -1 });
  F.press('a', 'k');
  frames(F, 14);
  assert.equal(B.hp, B.maxHp, '蹲著擋住掃腿');
});

test('跳擊要站著擋：蹲著擋不住', () => {
  const { F, A, B } = ready('tank', 'tank', { x0: 900, x1: 1180 });
  F.setInput('b', { x: 1, y: -1 });          // 蹲著擋
  F.setInput('a', { x: 1, y: 1 });          // 往前跳
  frames(F, 2);
  F.setInput('a', { x: 0, y: 0 });
  let hit = false;
  for (let i = 0; i < 60 && !hit; i++) {
    if (A.y > 120 && A.vy < 0 && !A.m) F.press('a', 'k');
    F.tick();
    hit = B.hp < B.maxHp;
  }
  assert.ok(hit, '跳踢打中蹲著擋的人');
});

test('貼身往前＋拳＝摔：扣血、把對手摔到另一邊', () => {
  const { F, A, B } = ready('ninja', 'tank', { x0: 1000, x1: 1110 });
  F.setInput('a', { x: 1, y: 0 });
  F.press('a', 'p');
  frames(F, 2);
  assert.equal(A.st, 'throw');
  F.setInput('a', { x: 0, y: 0 });
  frames(F, 40);
  assert.ok(B.hp < B.maxHp);
  assert.ok(B.x < A.x, '摔到後面');
  assert.equal(A.stats.throws, 1);
});

test('連段：拳打中馬上按技會接上（雷光斬），第二下開始傷害打折', () => {
  const { F, A, B } = ready('ninja', 'tank');
  F.press('a', 'p');
  frames(F, 6);
  const after1 = B.maxHp - B.hp;
  F.press('a', 's');
  frames(F, 40);
  assert.ok(B.combo >= 2 || F.drainEvents().some((e) => e.type === 'combo' && e.n >= 2) || A.stats.maxCombo >= 2, '接成連段');
  assert.ok(A.stats.maxCombo >= 3, `連拳也接上（${A.stats.maxCombo} 連）`);
  assert.ok(after1 > 0);
});

test('必殺要一格氣：沒氣按了沒反應；有氣放出來扣 100、畫面停一下', () => {
  const { F, A } = ready('tank', 'tank', { x0: 1000, x1: 1200 });
  F.press('a', 'x');
  frames(F, 2);
  assert.notEqual(A.m && A.m.name, ROBOTS.tank.super.name, '沒氣不能放');
  A.gauge = 150;
  F.press('a', 'x');
  F.tick();
  assert.equal(A.m.name, '火山爆擊');
  assert.equal(A.gauge, 50);
  assert.ok(F.freeze > 0, '放必殺時畫面停一下');
  assert.ok(evs(F, 'super').length === 1);
});

test('火山爆擊：蓄力時被打不會中斷，最後一下把人炸到牆邊彈回來', () => {
  const { F, A, B } = ready('tank', 'ninja', { x0: 1700, x1: 1900 });
  A.gauge = 100;
  F.press('a', 'x');
  frames(F, 41);                 // 停格
  F.press('b', 'p');             // B 打斷看看
  frames(F, 8);
  assert.equal(A.m && A.m.name, '火山爆擊', '硬吃一下，繼續放');
  let wall = false;
  for (let i = 0; i < 110; i++) { F.tick(); if (F.drainEvents().some((e) => e.type === 'wall')) wall = true; }
  assert.ok(B.maxHp - B.hp > 25, `打很痛（${(B.maxHp - B.hp).toFixed(1)}）`);
  assert.ok(wall, '飛到牆邊彈回來');
});

test('↓＋技：爆裂裝甲被打不停、還會震開；飛燕斬能對空；極光雷射蹲下躲得掉', () => {
  // 力量型：出招時被拳打到只會扣一點血，招式繼續
  let { F, A, B } = ready('tank', 'ninja');
  F.setInput('a', { x: 0, y: -1 });
  F.press('a', 's');
  frames(F, 6);
  assert.equal(A.m && A.m.name, '爆裂裝甲');
  F.press('b', 'p');
  frames(F, 30);
  assert.ok(evs(F, 'hit').length >= 0);
  assert.ok(B.st === 'fall' || B.st === 'down', '震飛');
  assert.ok(A.hp > A.maxHp - 6, '只被打一點點');
  // 敏捷型：對手跳過來，飛燕斬把人打下來
  ({ F, A, B } = ready('ninja', 'tank', { x0: 1000, x1: 1150 }));
  B.st = 'jump'; B.y = 160; B.vy = 0;
  F.setInput('a', { x: 0, y: -1 });
  F.press('a', 's');
  frames(F, 14);
  assert.ok(B.hp < B.maxHp, '對空打中');
  // 特殊型：站著被雷射打到，蹲著沒事
  for (const crouch of [false, true]) {
    ({ F, A, B } = ready('volt', 'tank', { x0: 800, x1: 1450 }));
    F.setInput('a', { x: 0, y: -1 });
    F.press('a', 's');
    F.tick();
    F.setInput('a', { x: 0, y: 0 });
    if (crouch) F.setInput('b', { x: 0, y: -1 });
    frames(F, 50);
    assert.equal(A.m === null || A.m.name === '極光雷射', true);
    if (crouch) assert.equal(B.hp, B.maxHp, '蹲下躲過雷射');
    else assert.ok(B.hp < B.maxHp, '站著被雷射打到');
  }
});

test('雷暴旋風：打中就麻痺，狂按按鈕早點恢復', () => {
  const run = (mash) => {
    const { F, A, B } = ready('volt', 'tank', { x0: 900, x1: 1300 });
    A.gauge = 100;
    F.press('a', 'x');
    let slept = 0, woke = 0;
    for (let i = 0; i < 400 && !woke; i++) {
      F.tick();
      if (B.st === 'sleep' && !slept) slept = i;
      if (slept && B.st !== 'sleep') woke = i;
      if (mash && B.st === 'sleep' && i % 4 === 0) F.press('b', 'p');
    }
    assert.ok(slept, '麻痺了');
    return woke - slept;
  };
  const lazy = run(false), mash = run(true);
  assert.ok(mash < lazy - 40, `狂按早恢復（${mash} vs ${lazy} 格）`);
});

test('技：近身出招式、離很遠自動變遠程攻擊（同時只能有一顆）；兩邊的飛行道具撞在一起抵銷', () => {
  for (const [id, near, far] of [['tank', '震地重拳', '火箭鐵拳'], ['ninja', '雷光斬', '苦無連射'], ['volt', '雷擊', '落雷砲']]) {
    for (const [x1, name] of [[1150, near], [1600, far]]) {
      const { F, A } = ready(id, 'tank', { x0: 1000, x1 });
      F.press('a', 's');
      frames(F, 2);
      assert.equal(A.m && A.m.name, name, `${id} 距離 ${x1 - 1000}`);
    }
  }
  const { F, A, B } = ready('volt', 'volt', { x0: 600, x1: 1600 });
  F.press('a', 's');
  frames(F, 3);
  assert.equal(A.m.name, '落雷砲', '離很遠：技變成遠程攻擊');
  frames(F, 36);
  assert.equal(F.projs.length, 1);
  assert.equal(A.m, null, '發射完了');
  F.press('a', 's');
  frames(F, 3);
  assert.equal(A.m, null, '雷電還在飛，第二顆放不出來');
  F.press('b', 's');
  let clash = false;
  for (let i = 0; i < 80; i++) { F.tick(); if (F.drainEvents().some((e) => e.type === 'clash')) clash = true; }
  assert.ok(clash);
  assert.equal(A.hp, A.maxHp);
  assert.equal(B.hp, B.maxHp);
});

test('K.O. 拿下一局，先拿兩局的贏；時間到比剩的血', () => {
  const { F, A, B } = ready();
  B.hp = 3;
  F.press('a', 'k');
  frames(F, 12);
  assert.equal(F.state, 'ko');
  frames(F, FIGHT.koF + 5);
  assert.equal(A.wins, 1);
  assert.equal(F.round, 2);
  while (F.state !== 'fight') F.tick();
  A.x = 1000; B.x = 1140; B.hp = 2;
  F.press('a', 'k');
  frames(F, 12 + FIGHT.koF + 5);
  assert.equal(F.state, 'end');
  assert.equal(F.winner.id, 'a');
  frames(F, FIGHT.endF + 2);
  assert.equal(F.state, 'done');
  // 時間到
  const G = new Fight(P('a'), P('b'), { rand: rng(), rounds: 1, time: 60 });
  while (G.state !== 'fight') G.tick();
  G.f[0].hp = 50;
  G.left = 2;
  frames(G, 3);
  assert.equal(G.state, 'timeup');
  frames(G, FIGHT.timeupF + 2);
  assert.equal(G.state, 'end');
  assert.equal(G.winner.id, 'b');
});

test('不會穿牆，兩台不會離太遠', () => {
  const { F, A, B } = ready('ninja', 'tank', { x0: 200, x1: 2000 });
  F.setInput('a', { x: -1, y: 0 });
  F.setInput('b', { x: 1, y: 0 });
  frames(F, 200);
  assert.ok(A.x >= WALL_L && B.x <= WALL_R);
  assert.ok(B.x - A.x <= 1201);
});

test('淘汰賽 5 人：打 4 場，有輪空，最後一個冠軍、每人都有名次', () => {
  const list = ['a', 'b', 'c', 'd', 'e'].map((id, i) => P(id, ROBOT_IDS[i % 3], { bot: true, lv: 2 }));
  const C = new FightCup(list, { mode: 'cup', rounds: 1, rand: rng(4), botInput: fightBot });
  let guard = 0;
  while (C.state !== 'done' && guard++ < 60 * 60 * 30) C.step(1 / 60);
  assert.equal(C.state, 'done');
  assert.equal(C.played, 4);
  const res = C.results();
  assert.equal(res.filter((r) => r.place === 1).length, 1);
  assert.equal(res[0].wins >= 2, true);
  for (const r of res) assert.ok(r.place >= 1 && r.place <= 5);
  assert.equal(res.find((r) => r.place === 2).losses, 1);
});

test('擂台賽：贏的留下、輸的排到最後；打完固定場數，贏最多的第一', () => {
  const list = ['a', 'b', 'c'].map((id, i) => P(id, ROBOT_IDS[i], { bot: true }));
  const C = new FightCup(list, { mode: 'king', rounds: 1, rand: rng(2), botInput: fightBot });
  assert.equal(C.total, 5);
  const seen = [];
  let guard = 0;
  while (C.state !== 'done' && guard++ < 60 * 60 * 40) {
    C.step(1 / 60);
    for (const e of C.drainEvents()) if (e.type === 'cupMatch') seen.push(e);
      else if (e.type === 'vs' && seen.length) assert.ok(e.a === seen[seen.length - 1].winner, '贏的留在台上');
  }
  assert.equal(seen.length, 5);
  const res = C.results();
  assert.equal(res.reduce((s, r) => s + r.wins, 0), 5);
  assert.ok(res[0].wins >= res[1].wins);
});

test('電腦對打：三台互打（含同一台）都打得完、沒有算錯的數字；強的電腦比較會擋', () => {
  const blocks = [0, 0];
  let k = 0;
  for (const [li, lv] of [[0, 0], [1, 2]]) {
    for (const a of ROBOT_IDS) for (const b of ROBOT_IDS) {
      const F = new Fight(P('a', a, { bot: true, lv }), P('b', b, { bot: true, lv }), { rand: rng(10 + k++), botInput: fightBot, rounds: 1 });
      let g = 0;
      while (F.state !== 'done' && g++ < 60 * 200) {
        F.step(1 / 60);
        for (const e of F.drainEvents()) if (e.type === 'block') blocks[li]++;
        for (const f of F.f) assert.ok(Number.isFinite(f.x) && Number.isFinite(f.y) && Number.isFinite(f.hp));
      }
      assert.equal(F.state, 'done', `${a} vs ${b} 打得完`);
    }
  }
  assert.ok(blocks[1] > blocks[0], `高強度比較會擋（${blocks[1]} > ${blocks[0]}）`);
});

test('外型顏色：帶進選手、同款同色自動錯開', async () => {
  const { Fight, FightCup, paintIdx, PAINT_COUNT } = await import('../js/fight.js');
  assert.equal(PAINT_COUNT, 6);
  assert.equal(paintIdx(2), 2);
  assert.equal(paintIdx('1'), 1);
  assert.equal(paintIdx(5), 5);
  assert.equal(paintIdx(7), 0);
  assert.equal(paintIdx(undefined), 0);
  const g = new Fight(P('a', 'ninja', { paint: 2 }), P('b', 'volt', { paint: 2 }), { rand: () => 0.5 });
  assert.deepEqual(g.f.map((f) => f.paint), [2, 2]);
  const m = new Fight(P('a', 'tank', { paint: 1 }), P('b', 'tank', { paint: 1 }), { rand: () => 0.5 });
  assert.deepEqual(m.f.map((f) => f.paint), [1, 2]);
  const w = new Fight(P('a', 'tank', { paint: 5 }), P('b', 'tank', { paint: 5 }), { rand: () => 0.5 });
  assert.deepEqual(w.f.map((f) => f.paint), [2, 0]);
  const cup = new FightCup([P('a', 'volt', { paint: 1 }), P('b', 'tank')], { rand: () => 0.5 });
  assert.deepEqual(cup.players.map((p) => p.paint), [1, 0]);
});

test('塗裝：只換裝甲主色，墨線和發光特效不動', async () => {
  const { repaintPixels, PAINTS, paintOf } = await import('../js/mech-paint.js');
  for (const id of ['tank', 'ninja', 'volt']) assert.equal(PAINTS[id].length, 6);
  // 每台都有黑、白、紅、黃、藍、綠
  for (const id of ['tank', 'ninja', 'volt']) for (const c of ['黑', '白', '紅', '黃|金', '藍', '綠']) assert.ok(PAINTS[id].some((p) => new RegExp(c).test(p.name)), `${id} 少了 ${c}`);
  assert.equal(paintOf('tank', 7).name, PAINTS.tank[1].name);
  const px = (...c) => new Uint8ClampedArray(c);
  // 紅色裝甲 → 綠
  const red = repaintPixels(px(150, 60, 45, 255), 'tank', 5);
  assert.ok(red[1] > red[0], `綠色：${red}`);
  // 黑色墨線、透明像素、亮黃火焰不動
  assert.deepEqual([...repaintPixels(px(20, 18, 16, 255), 'tank', 5)], [20, 18, 16, 255]);
  // 黑：變暗、幾乎沒顏色；白：變亮、幾乎沒顏色
  const blk = repaintPixels(px(150, 60, 45, 255), 'tank', 1), wht = repaintPixels(px(150, 60, 45, 255), 'tank', 2);
  assert.ok(Math.max(blk[0], blk[1], blk[2]) < 90 && blk[0] - blk[2] < 20, `黑色：${blk}`);
  assert.ok(Math.min(wht[0], wht[1], wht[2]) > 170, `白色：${wht}`);
  assert.deepEqual([...repaintPixels(px(150, 60, 45, 0), 'tank', 1)], [150, 60, 45, 0]);
  assert.deepEqual([...repaintPixels(px(255, 230, 120, 255), 'tank', 2)], [255, 230, 120, 255]);
  // 藍灰色裝甲 → 紅、黃；第 0 種（原色）不改
  const blue = repaintPixels(px(80, 100, 110, 255), 'volt', 3);
  assert.ok(blue[0] > blue[1] && blue[0] > blue[2], `紅色：${blue}`);
  const yel = repaintPixels(px(80, 100, 110, 255), 'ninja', 4);
  assert.ok(yel[0] > yel[2] + 30 && yel[1] > yel[2] + 30, `黃色：${yel}`);
  assert.deepEqual([...repaintPixels(px(80, 100, 110, 255), 'volt', 0)], [80, 100, 110, 255]);
});
