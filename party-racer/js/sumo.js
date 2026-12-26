import { lvRange } from './botlevel.js';
// 摔角擂台：俯視的職業摔角大亂鬥。搖桿移動、按「衝撞」往前飛撲。
// 方形擂台四邊有圍繩：一般撞上去會被彈回來（彈繩衝撞，回彈那一下也算衝撞）；
// 被撞得太快就會翻過最上面那條繩子，飛出場外淘汰。最後還在台上的人拿下這一回合。
// 打越久繩子越鬆，翻出去需要的速度越低。打完設定的回合數，拿最多回合的人贏。
// 被逼到繩邊的反制：
//   撐繩：背靠繩子時把搖桿往台中間推＝撐住，變重、比較難被撞出去；貼著你原地衝撞只剩幾成力，
//         要退開助跑才有全力。撐住了還會彈繩衝撞撞回去
//   反摔：背靠繩子時對方衝過來，你也按衝撞迎上去＝反摔，把他摔回去暈一下，自己的衝撞馬上能再用
// 純計算、不碰 DOM，主機畫面與 Node 測試共用。（內部代號沿用 sumo）

export const WORLD_W = 1600;
export const WORLD_H = 900;
export const CENTER = { x: 800, y: 445 };

// 擂台尺寸：half 是圍繩圍起來的正方形半邊長；posts 是角柱離中心多遠；apron 是繩外還有多少台面
export const RING = { half: 290, post: 308, apron: 334, ropeH: [24, 46, 68], postH: 90, skirt: 42 };
// 被丟出去會落在場邊地板上，撞到護欄就停（不會飛出畫面）
export const FLOOR = { x0: 306, x1: 1294, y0: 66, y1: 874 };

export const SUMO = {
  radius: 34,          // 角色碰撞半徑
  accel: 1150,         // 推搖桿的加速度
  maxSpeed: 270,       // 自己走的最快速度（被撞飛可以更快）
  dashSpeed: 600,      // 衝撞瞬間的速度
  dashTime: 0.22,
  dashCd: 1.5,         // 衝撞冷卻
  dashMass: 2.4,       // 衝撞中比較「重」，撞人比較有力
  knock: 170,          // 被衝撞的額外擊退速度
  bounce: 0.85,
  countdown: 3,
  roundEnd: 2.8,       // 一回合結束後停多久
  // 圍繩：撞上去的速度超過 eject 就翻出場外，否則彈回來
  eject0: 470,         // 一開始要多快才會翻出去
  eject1: 300,         // 繩子最鬆時（比自己走路的最快速度高，自己走不會翻出去）
  looseStart: 10,      // 開打幾秒後繩子開始變鬆
  looseTime: 28,       // 鬆到底要幾秒
  ropeBack: 0.9,       // 彈回來保留多少速度
  ropeRunMin: 170,     // 撞繩速度超過這個就會「彈繩衝撞」
  ropeRun: 440,        // 彈繩衝撞的回彈速度
  ropeRunTime: 0.3,    // 回彈後幾秒內算衝撞
  fallTime: 0.8,       // 翻出場外的飛行時間
  creditTime: 3,       // 被撞後幾秒內翻出去，算撞的人丟出場外
  itemFirst: 3,        // 開打幾秒後開始冒道具
  itemEvery: 5.5,      // 幾秒冒一個
  itemMax: 2,          // 台上最多幾個
  giantScale: 1.32,    // 喝了蛋白粉變多大
  giantMass: 2.2,      // 變大後多重
  energyCd: 0.45,      // 能量飲料的衝撞冷卻
  chairKnock: 1.9,     // 拿鐵椅衝撞的擊退倍數
  slipTime: 0.9,       // 踩到香蕉皮滑多久
  // ── 繩邊反制 ──
  braceZone: 40,       // 離繩子多近算「背靠繩子」
  braceIn: 0.35,       // 搖桿往台中間推多少才算撐住
  braceMass: 2.2,      // 撐住時多重
  braceKnock: 0.5,     // 撐住時被衝撞的額外擊退剩幾成
  braceEject: 1.45,    // 撐住時被撞：翻出去要快幾倍（只有被撞的那一下之前就已經撐住才算，從台子中間被撞飛過來不算）
  braceTime: 0.4,      // 撐住被撞後這麼久內都有效
  runUp: 0.1,          // 撞撐住的人：衝撞要先衝幾秒才有全力
  pointBlank: 0.45,    // 撞撐住的人：貼身原地衝撞只有幾成力
  counterZone: 70,     // 從離繩子多近的地方衝出去，迎上對方的衝撞算反摔
  counterSpeed: 600,   // 反摔把對方摔回去的速度
  counterCd: 0.25,     // 反摔成功後自己的衝撞冷卻
  stunTime: 0.6,       // 被反摔暈多久（不能動、不能衝撞）
};

// ── 擂台道具 ─────────────────────────────────────────
// trap：踩到就觸發的陷阱；time：效果幾秒；w：出現機率權重
export const SUMO_ITEMS = {
  protein: { name: '蛋白粉', icon: '💪', desc: '變大變重，撞人更有力', time: 6, w: 0.3 },
  energy: { name: '能量飲料', icon: '⚡', desc: '衝撞冷卻變超短', time: 6, w: 0.28 },
  chair: { name: '鐵椅', icon: '🪑', desc: '下一次衝撞把人打飛兩倍遠', time: 8, w: 0.22 },
  banana: { name: '香蕉皮', icon: '🍌', desc: '踩到會滑一大跤', trap: true, w: 0.2 },
};

export const STAGES = [
  // 辦公室場地（摸魚股份有限公司 1F 宴會廳）：排第一個、預設。手感跟冠軍擂台一樣
  { id: 'banquet', name: '尾牙宴會廳', desc: '尾牙舞台改成擂台，同事圍著圓桌邊吃邊起鬨', drag: 3.4, accelMul: 1, theme: 'banquet' },
  { id: 'arena', name: '冠軍擂台', desc: '聚光燈下的職業摔角擂台，觀眾滿場', drag: 3.4, accelMul: 1, theme: 'arena' },
  // eject：滑溜溜的台子速度掉得慢，翻出去的門檻要比較高，不然一撞就出局
  { id: 'foam', name: '泡泡擂台', desc: '台上鋪滿肥皂泡，滑溜溜煞不住，丟出去掉進泡泡池', drag: 1.15, accelMul: 0.6, theme: 'foam', eject: [720, 420] },
  // 陣風：every 幾秒來一次、warn 先警告幾秒、blow 吹幾秒、force 把人推走的加速度
  {
    id: 'roof', name: '屋頂擂台', desc: '暴風雨夜的大樓頂樓，陣風會把所有人往同一邊吹', drag: 3.0, accelMul: 1, theme: 'roof',
    wind: { first: 4, every: [5, 8], warn: 1.4, blow: 2.8, force: 330 },
  },
];
export function stageById(id) { return STAGES.find((s) => s.id === id) || STAGES[0]; }
export const ROUND_OPTIONS = [3, 5, 7];

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class SumoMatch {
  // entries: [{ id, name, color, chara, bot }]
  constructor(stage, entries, rounds, { rand = Math.random, botInput = sumoBot, items = true } = {}) {
    this.stage = stage;
    this.rounds = rounds;
    this.itemsOn = items;
    this.rand = rand;
    this.botInput = botInput;
    this.round = 0;
    this.events = [];
    this.players = entries.map((e) => ({
      id: e.id, name: e.name, color: e.color, chara: e.chara, bot: !!e.bot, lv: e.lv,
      pts: 0, ko: 0, falls: 0, selfs: 0,
      x: CENTER.x, y: CENTER.y, vx: 0, vy: 0, face: 0,
      alive: true, falling: false, fallT: 0, fallX: 0, fallY: 0,
      dashT: 0, dashCd: 0, dashHeld: false, lastHitBy: null, lastHitAt: -99,
      giantUntil: -99, energyUntil: -99, chairUntil: -99, slipT: 0,
      dashAge: 9, dashAt: -99, fromRope: false, brace: false, braceNx: 0, braceNy: 0, braceT: 0, stunT: 0, braces: 0, counters: 0,
      input: { mx: 0, my: 0, d: 0 }, brain: null,
    }));
    this.startRound();
  }

  startRound() {
    this.round++;
    this.state = 'countdown';
    this.time = -SUMO.countdown;
    this.lastCount = SUMO.countdown + 1;
    this.eject = this.ejectSpeed(0);
    this.loose = 0;
    this.winner = null;
    this.items = [];
    this.itemSeq = this.itemSeq || 0;
    this.nextItem = SUMO.itemFirst;
    const w = this.stage.wind;
    this.wind = w ? { phase: 'calm', t: w.first, a: 0 } : null;
    const n = this.players.length;
    const off = this.rand() * Math.PI * 2;
    this.players.forEach((p, i) => {
      const a = off + (i / n) * Math.PI * 2;
      const d = n === 1 ? 0 : RING.half * 0.58;
      p.x = CENTER.x + Math.cos(a) * d;
      p.y = CENTER.y + Math.sin(a) * d;
      p.vx = p.vy = 0;
      p.face = a + Math.PI;
      p.alive = true; p.falling = false; p.fallT = 0;
      p.dashT = 0; p.dashCd = 0; p.dashHeld = false;
      p.lastHitBy = null; p.lastHitAt = -99;
      p.giantUntil = -99; p.energyUntil = -99; p.chairUntil = -99; p.slipT = 0;
      p.dashAge = 9; p.dashAt = -99; p.fromRope = false; p.brace = false; p.braceT = 0; p.stunT = 0;
      p.brain = null;
    });
    this.events.push({ type: 'round', n: this.round });
  }

  setInput(id, inp) {
    const p = this.players.find((q) => q.id === id);
    if (!p) return;
    const n = (v) => clamp(+v || 0, -1, 1);
    p.input = { mx: n(inp.mx), my: n(inp.my), d: inp.d ? 1 : 0 };   // nb（不撐繩）只有電腦玩家會用
  }

  // 繩子鬆的程度 0～1：開打一陣子後慢慢變鬆
  looseness(t = this.time) {
    return clamp((t - SUMO.looseStart) / SUMO.looseTime, 0, 1);
  }

  // 撞繩要多快才會翻出場外
  ejectSpeed(t = this.time) {
    const [e0, e1] = this.stage.eject || [SUMO.eject0, SUMO.eject1];
    return e0 + (e1 - e0) * this.looseness(t);
  }

  standing() {
    return this.players.filter((p) => p.alive && !p.falling);
  }

  step(dt) {
    if (this.state === 'done') return;
    this.time += dt;
    if (this.state === 'countdown') {
      const c = Math.ceil(-this.time);
      if (c < this.lastCount && c > 0) { this.lastCount = c; this.events.push({ type: 'count', n: c }); }
      if (this.time >= 0) { this.state = 'fight'; this.time = 0; this.events.push({ type: 'go' }); }
      return;
    }
    if (this.state === 'fight') {
      this.eject = this.ejectSpeed();
      const k = this.looseness();
      if (k > 0 && this.loose === 0) this.events.push({ type: 'loose' });
      this.loose = k;
      for (const p of this.standing()) {
        const inp = p.bot && this.botInput ? this.botInput(this, p, dt) : p.input;
        if (p.bot) p.input = inp;
        this.move(p, inp, dt);
      }
      this.updateWind(dt);
      this.updateItems();
    }
    this.collide();
    this.integrate(dt);
    if (this.state === 'fight') this.checkRound();
    else if (this.state === 'roundEnd') {
      this.endT -= dt;
      if (this.endT <= 0) {
        if (this.round >= this.rounds) { this.state = 'done'; this.events.push({ type: 'done' }); }
        else this.startRound();
      }
    }
  }

  move(p, inp, dt) {
    let mx = inp.mx, my = inp.my;
    const ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; }
    if (ml > 0.15) p.face = Math.atan2(my, mx);
    p.dashCd = Math.max(0, p.dashCd - dt);
    p.brace = false;
    // 踩到香蕉皮：滑行中不能控制；被反摔：暈一下不能動
    if (p.slipT > 0) { p.slipT -= dt; p.dashHeld = !!inp.d; return; }
    if (p.stunT > 0) { p.stunT -= dt; p.dashHeld = !!inp.d; return; }
    // 撐繩：背靠繩子、搖桿往台中間推（角落兩條繩子哪條都算）
    if (p.dashT <= 0 && ml > 0.3 && !inp.nb) {
      for (const r of this.ropeNear(p, SUMO.braceZone)) {
        if (-(mx * r.nx + my * r.ny) < SUMO.braceIn) continue;
        p.brace = true; p.braceNx = r.nx; p.braceNy = r.ny;
        break;
      }
    }
    // 衝撞：按下的那一下觸發（按住不會連發）
    if (inp.d && !p.dashHeld && p.dashCd <= 0) {
      const a = ml > 0.2 ? Math.atan2(my, mx) : p.face;
      p.face = a;
      p.vx = Math.cos(a) * SUMO.dashSpeed;
      p.vy = Math.sin(a) * SUMO.dashSpeed;
      p.dashT = SUMO.dashTime;
      p.dashAge = 0;
      p.dashAt = this.time;
      p.fromRope = this.ropeNear(p, SUMO.counterZone).length > 0;
      p.dashCd = this.time < p.energyUntil ? SUMO.energyCd : SUMO.dashCd;
      p.brace = false;
      this.events.push({ type: 'dash', id: p.id, x: p.x, y: p.y, a });
    }
    p.dashHeld = !!inp.d;
    if (p.dashT > 0) return;
    // 推搖桿加速（只在還沒到最快速度的方向上加），被撞飛的速度交給摩擦力慢慢消掉
    const acc = SUMO.accel * this.stage.accelMul;
    const along = p.vx * mx + p.vy * my;
    if (along < SUMO.maxSpeed * Math.min(1, ml)) {
      p.vx += mx * acc * dt;
      p.vy += my * acc * dt;
    }
  }

  // 離哪幾條繩子很近（within 以內）：回傳往繩外的方向
  ropeNear(p, within) {
    const lim = RING.half - this.radiusOf(p), out = [];
    const dx = p.x - CENTER.x, dy = p.y - CENTER.y;
    if (lim - Math.abs(dx) <= within) out.push({ nx: Math.sign(dx) || 1, ny: 0, gap: lim - Math.abs(dx) });
    if (lim - Math.abs(dy) <= within) out.push({ nx: 0, ny: Math.sign(dy) || 1, gap: lim - Math.abs(dy) });
    return out.sort((u, v) => u.gap - v.gap);
  }

  // 衝撞的力道 0～1：對方撐住繩子時，剛衝出去貼著人撞只有幾成，衝一小段才有全力（彈繩衝撞一定是全力）；
  // 對方沒撐住就一律全力
  dashPower(p, target) {
    if (target && !target.brace) return 1;
    return SUMO.pointBlank + (1 - SUMO.pointBlank) * clamp(p.dashAge / SUMO.runUp, 0, 1);
  }

  isGiant(p) { return this.time < p.giantUntil; }
  radiusOf(p) { return SUMO.radius * (this.isGiant(p) ? SUMO.giantScale : 1); }

  collide() {
    const list = this.standing();
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        const rr = this.radiusOf(a) + this.radiusOf(b);
        let dx = b.x - a.x, dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        if (d >= rr) continue;
        if (d < 0.001) { dx = this.rand() - 0.5; dy = this.rand() - 0.5; d = Math.hypot(dx, dy); }
        const nx = dx / d, ny = dy / d;
        const ga = this.isGiant(a) ? SUMO.giantMass : 1, gb = this.isGiant(b) ? SUMO.giantMass : 1;
        // 重的被擠開得少
        const push = rr - d;
        a.x -= nx * push * (gb / (ga + gb)); a.y -= ny * push * (gb / (ga + gb));
        b.x += nx * push * (ga / (ga + gb)); b.y += ny * push * (ga / (ga + gb));
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel >= 0) continue;                  // 已經在分開了
        const ad = a.dashT > 0, bd = b.dashT > 0;
        // 反摔：兩個人對衝，從繩邊衝出去的那個贏
        if (ad && bd && a.fromRope !== b.fromRope) { this.counter(a.fromRope ? a : b, a.fromRope ? b : a); continue; }
        const fa = ad ? this.dashPower(a, b) : 0, fb = bd ? this.dashPower(b, a) : 0;
        const ma = (ad ? 1 + (SUMO.dashMass - 1) * fa : a.brace ? SUMO.braceMass : 1) * ga;
        const mb = (bd ? 1 + (SUMO.dashMass - 1) * fb : b.brace ? SUMO.braceMass : 1) * gb;
        const jimp = (-(1 + SUMO.bounce) * rel) / (1 / ma + 1 / mb);
        a.vx -= (jimp / ma) * nx; a.vy -= (jimp / ma) * ny;
        b.vx += (jimp / mb) * nx; b.vy += (jimp / mb) * ny;
        // 衝撞的額外擊退：變大的撞人更遠、被撞的大個子比較不會飛；拿鐵椅衝撞擊退加倍（用一次就沒了）
        const chairA = ad && this.time < a.chairUntil, chairB = bd && this.time < b.chairUntil;
        const ka = SUMO.knock * (ga / gb) * (chairA ? SUMO.chairKnock : 1) * (ad ? fa : 1) * (b.brace ? SUMO.braceKnock : 1);
        const kb = SUMO.knock * (gb / ga) * (chairB ? SUMO.chairKnock : 1) * (bd ? fb : 1) * (a.brace ? SUMO.braceKnock : 1);
        // 撐住了被衝撞：回報一下（畫面上跳「撐住！」）
        if (ad && !bd && b.brace) { b.braces++; b.braceT = SUMO.braceTime; this.events.push({ type: 'brace', id: b.id, by: a.id, x: b.x, y: b.y }); }
        if (bd && !ad && a.brace) { a.braces++; a.braceT = SUMO.braceTime; this.events.push({ type: 'brace', id: a.id, by: b.id, x: a.x, y: a.y }); }
        if (chairA || chairB) {
          const w = chairA ? a : b, v = chairA ? b : a;
          w.chairUntil = -99;
          // 鐵椅：連同碰撞本身的力道一起放大
          v.vx += nx * (chairA ? 1 : -1) * SUMO.knock; v.vy += ny * (chairA ? 1 : -1) * SUMO.knock;
          this.events.push({ type: 'chair', id: w.id, v: v.id, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        }
        if (ad && !bd) { b.vx += nx * ka; b.vy += ny * ka; a.dashT = 0; }
        else if (bd && !ad) { a.vx -= nx * kb; a.vy -= ny * kb; b.dashT = 0; }
        else if (ad && bd) {
          a.vx -= nx * kb * 0.6; a.vy -= ny * kb * 0.6;
          b.vx += nx * ka * 0.6; b.vy += ny * ka * 0.6;
          a.dashT = b.dashT = 0;
        }
        // 誰撞誰：衝撞的人、或是撞過來比較快的人
        const sa = a.vx * nx + a.vy * ny, sb = -(b.vx * nx + b.vy * ny);
        if (ad || (!bd && sa >= sb)) { b.lastHitBy = a.id; b.lastHitAt = this.time; }
        if (bd || (!ad && sb > sa)) { a.lastHitBy = b.id; a.lastHitAt = this.time; }
        this.events.push({ type: 'bump', a: a.id, b: b.id, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, p: Math.round(-rel), dash: ad || bd });
      }
    }
  }

  // 反摔成功：w 把衝過來的 l 摔回去，l 暈一下；w 停住，衝撞冷卻幾乎歸零可以追擊
  counter(w, l) {
    let nx = l.x - w.x, ny = l.y - w.y;
    const d = Math.hypot(nx, ny) || 1;
    nx /= d; ny /= d;
    l.vx = nx * SUMO.counterSpeed; l.vy = ny * SUMO.counterSpeed;
    l.dashT = 0; l.stunT = SUMO.stunTime; l.brace = false;
    l.lastHitBy = w.id; l.lastHitAt = this.time;
    w.vx *= 0.15; w.vy *= 0.15; w.dashT = 0;
    w.dashCd = Math.min(w.dashCd, SUMO.counterCd);
    w.counters++;
    this.events.push({ type: 'counter', id: w.id, v: l.id, x: (w.x + l.x) / 2, y: (w.y + l.y) / 2 });
  }

  integrate(dt) {
    const drag = Math.exp(-this.stage.drag * dt);
    const slipDrag = Math.exp(-this.stage.drag * 0.2 * dt);
    for (const p of this.players) {
      if (!p.alive) continue;
      p.dashAge += dt;
      if (p.braceT > 0) p.braceT -= dt;
      if (p.dashT > 0) p.dashT -= dt;
      else if (p.slipT > 0) { p.vx *= slipDrag; p.vy *= slipDrag; }
      else { p.vx *= drag; p.vy *= drag; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.falling) {
        // 翻出場外：往外飛，撞到場邊護欄就停在那裡
        p.fallT += dt;
        p.vx *= Math.exp(-1.2 * dt); p.vy *= Math.exp(-1.2 * dt);
        if (p.x < FLOOR.x0 || p.x > FLOOR.x1) { p.x = clamp(p.x, FLOOR.x0, FLOOR.x1); p.vx = 0; }
        if (p.y < FLOOR.y0 || p.y > FLOOR.y1) { p.y = clamp(p.y, FLOOR.y0, FLOOR.y1); p.vy = 0; }
        if (p.fallT >= SUMO.fallTime) { p.alive = false; p.vx = p.vy = 0; this.events.push({ type: 'land', id: p.id, x: p.x, y: p.y }); }
        continue;
      }
      this.ropes(p);
    }
  }

  // 四邊的圍繩：太快就翻過去淘汰，不然彈回來（夠快的話變成彈繩衝撞）
  ropes(p) {
    const lim = RING.half - this.radiusOf(p);
    for (const axis of ['x', 'y']) {
      const c = axis === 'x' ? CENTER.x : CENTER.y;
      const d = p[axis] - c;
      if (Math.abs(d) <= lim) continue;
      const sgn = Math.sign(d);
      const vk = axis === 'x' ? 'vx' : 'vy';
      const vn = p[vk] * sgn;                        // 往繩子外面的速度
      const side = axis === 'x' ? (sgn > 0 ? 'e' : 'w') : (sgn > 0 ? 's' : 'n');
      if (vn > this.eject * (p.braceT > 0 ? SUMO.braceEject : 1)) {
        this.ejectOut(p, side, vn);
        return;
      }
      p[axis] = c + sgn * lim;
      if (vn <= 0) continue;
      const run = vn > SUMO.ropeRunMin && p.slipT <= 0;
      p[vk] = -sgn * (run ? Math.max(vn * SUMO.ropeBack, SUMO.ropeRun) : vn * 0.5);
      if (run) {
        p.dashT = SUMO.ropeRunTime;
        p.dashAge = SUMO.runUp;          // 彈繩衝撞一定是全力
        p.fromRope = false;
        p.face = Math.atan2(p.vy, p.vx);
      }
      if (vn > 60) this.events.push({ type: 'rope', id: p.id, side, x: p.x, y: p.y, v: Math.round(vn), run });
    }
  }

  ejectOut(p, side, vn) {
    p.falling = true;
    p.fallT = 0;
    p.falls++;
    p.dashT = 0;
    p.slipT = 0;
    p.stunT = 0;
    p.brace = false;
    p.braceT = 0;
    // 翻過繩子至少要飛過台邊，落到場邊地板
    const sp = Math.hypot(p.vx, p.vy) || 1;
    const k = Math.max(1, 340 / sp);
    p.vx *= k; p.vy *= k;
    p.side = side;
    const by = p.lastHitBy && this.time - p.lastHitAt < SUMO.creditTime ? p.lastHitBy : null;
    const killer = by && this.players.find((q) => q.id === by);
    if (killer) killer.ko++;
    else p.selfs++;                    // 自己翻出去（頒獎的「自爆王」）
    this.events.push({ type: 'out', id: p.id, by: killer ? killer.id : null, x: p.x, y: p.y, side, v: Math.round(vn) });
  }

  // 陣風：平靜 → 警告（顯示風向）→ 吹（所有站著的人被往同一邊推）→ 平靜
  updateWind(dt) {
    const w = this.wind, cfg = this.stage.wind;
    if (!w) return;
    w.t -= dt;
    if (w.phase === 'blow') {
      for (const p of this.standing()) {
        const k = this.isGiant(p) ? 0.45 : 1;
        p.vx += Math.cos(w.a) * cfg.force * k * dt;
        p.vy += Math.sin(w.a) * cfg.force * k * dt;
      }
    }
    if (w.t > 0) return;
    if (w.phase === 'calm') {
      w.phase = 'warn';
      w.t = cfg.warn;
      w.a = this.rand() * Math.PI * 2;
      this.events.push({ type: 'windWarn', a: w.a });
    } else if (w.phase === 'warn') {
      w.phase = 'blow';
      w.t = cfg.blow;
      this.events.push({ type: 'wind', a: w.a });
    } else {
      w.phase = 'calm';
      w.t = cfg.every[0] + this.rand() * (cfg.every[1] - cfg.every[0]);
      this.events.push({ type: 'windEnd' });
    }
  }

  // 擂台道具：每隔一陣子在台子中間附近冒一個，走過去就吃到（香蕉皮是踩到滑一跤）
  updateItems() {
    if (!this.itemsOn) return;
    if (this.time >= this.nextItem) {
      this.nextItem = this.time + SUMO.itemEvery;
      if (this.items.length < SUMO.itemMax) this.spawnItem();
    }
    for (const it of this.items) {
      if (it.taken) continue;
      for (const p of this.standing()) {
        if (Math.hypot(p.x - it.x, p.y - it.y) > this.radiusOf(p) * 0.7 + 16) continue;
        it.taken = true;
        this.useItem(p, it);
        break;
      }
    }
    this.items = this.items.filter((it) => !it.taken);
  }

  spawnItem() {
    const kinds = Object.keys(SUMO_ITEMS);
    let r = this.rand(), kind = kinds[0];
    for (const k of kinds) { r -= SUMO_ITEMS[k].w; if (r <= 0) { kind = k; break; } }
    for (let tries = 0; tries < 30; tries++) {
      const x = CENTER.x + (this.rand() * 2 - 1) * RING.half * 0.62, y = CENTER.y + (this.rand() * 2 - 1) * RING.half * 0.62;
      if (this.standing().some((p) => Math.hypot(p.x - x, p.y - y) < 90)) continue;
      if (this.items.some((q) => Math.hypot(q.x - x, q.y - y) < 120)) continue;
      const it = { id: ++this.itemSeq, kind, x, y, born: this.time };
      this.items.push(it);
      this.events.push({ type: 'itemSpawn', kind, x, y });
      return it;
    }
    return null;
  }

  useItem(p, it) {
    const def = SUMO_ITEMS[it.kind];
    if (it.kind === 'protein') p.giantUntil = this.time + def.time;
    else if (it.kind === 'energy') { p.energyUntil = this.time + def.time; p.dashCd = Math.min(p.dashCd, SUMO.energyCd); }
    else if (it.kind === 'chair') p.chairUntil = this.time + def.time;
    else if (it.kind === 'banana') {
      p.slipT = SUMO.slipTime;
      p.dashT = 0;
      // 往原本走的方向滑出去（站著不動就隨便一個方向）
      let sp = Math.hypot(p.vx, p.vy), ux, uy;
      if (sp > 30) { ux = p.vx / sp; uy = p.vy / sp; } else { const a = this.rand() * Math.PI * 2; ux = Math.cos(a); uy = Math.sin(a); }
      sp = Math.max(sp, 240);
      p.vx = ux * sp * 1.15; p.vy = uy * sp * 1.15;
    }
    this.events.push({ type: 'item', id: p.id, kind: it.kind, x: it.x, y: it.y });
  }

  checkRound() {
    const st = this.standing();
    const single = this.players.length === 1;
    if (single ? st.length === 0 : st.length > 1) return;
    const w = single ? null : st[0] || null;
    this.winner = w ? w.id : null;
    if (w) w.pts++;
    this.state = 'roundEnd';
    this.endT = SUMO.roundEnd;
    if (this.wind && this.wind.phase !== 'calm') { this.wind.phase = 'calm'; this.events.push({ type: 'windEnd' }); }
    this.events.push({ type: 'roundWin', id: this.winner, n: this.round });
  }

  // 名次：拿下的回合多的在前；一樣比擊落數，再比掉下去的次數少
  standings() {
    return [...this.players].sort((a, b) => b.pts - a.pts || b.ko - a.ko || a.falls - b.falls);
  }

  results() {
    let place = 0, prev = null;
    return this.standings().map((p, i) => {
      if (!prev || p.pts !== prev.pts || p.ko !== prev.ko || p.falls !== prev.falls) place = i + 1;
      prev = p;
      return { id: p.id, name: p.name, color: p.color, chara: p.chara, bot: p.bot, pts: p.pts, ko: p.ko, falls: p.falls, selfs: p.selfs, place };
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
// 挑一個靠近圍繩或離自己近的對手，繞到他和擂台中心之間，對準了就衝撞把他往繩外推；
// 自己太靠邊時先往中間退。
export function sumoBot(m, p, dt) {
  const b = p.brain || (p.brain = {
    t: 0, target: null, pressed: false, seen: '',
    skill: lvRange(p, [[0.15, 0.5], [0.35, 0.75], [0.6, 1]], m.rand),
    wait: lvRange(p, [[0.4, 1.2], [0.2, 0.8], [0, 0.4]], m.rand),
    counter: lvRange(p, [[0.08, 0.2], [0.2, 0.4], [0.4, 0.65]], m.rand),   // 被逼到繩邊時反摔的機率
    braceOdds: lvRange(p, [[0.15, 0.35], [0.35, 0.55], [0.55, 0.8]], m.rand), // 靠繩時記得撐住的機率
    braceT: 0, braceOn: false,
  });
  // 每隔一陣子重新決定這次靠繩有沒有記得撐住（電腦不會每次都撐得剛剛好）
  b.braceT -= dt;
  if (b.braceT <= 0) { b.braceT = 0.8 + m.rand() * 0.8; b.braceOn = m.rand() < b.braceOdds; }
  const nb = b.braceOn ? 0 : 1;
  if (b.pressed) { b.pressed = false; return { mx: 0, my: 0, d: 0 }; }
  const others = m.standing().filter((q) => q !== p);
  if (!others.length) return { mx: 0, my: 0, d: 0, nb };
  // 背靠繩子、有人衝過來：看程度有機會迎上去反摔（每一次衝撞只決定一次）
  if (p.dashCd <= 0 && p.stunT <= 0 && p.slipT <= 0 && m.ropeNear(p, SUMO.counterZone).length) {
    for (const q of others) {
      if (q.dashT <= 0) continue;
      const key = q.id + '@' + q.dashAt;
      if (b.seen === key) continue;
      const dx = p.x - q.x, dy = p.y - q.y, dd = Math.hypot(dx, dy) || 1, sp = Math.hypot(q.vx, q.vy) || 1;
      if (dd > 190 || (q.vx * dx + q.vy * dy) / (sp * dd) < 0.7) continue;
      b.seen = key;
      if (m.rand() < b.counter) { b.pressed = true; return { mx: -dx / dd, my: -dy / dd, d: 1 }; }
    }
  }
  b.t -= dt;
  b.wait -= dt;
  if (b.t <= 0 || !b.target || !others.includes(b.target)) {
    b.t = 0.3 + m.rand() * 0.3;
    let best = null, bestScore = Infinity;
    for (const q of others) {
      const edge = edgeOf(q);
      const s = Math.hypot(q.x - p.x, q.y - p.y) - edge * 260 + m.rand() * 80;
      if (s < bestScore) { bestScore = s; best = q; }
    }
    b.target = best;
  }
  const q = b.target;
  const rx = p.x - CENTER.x, ry = p.y - CENTER.y, rd = Math.hypot(rx, ry) || 1;
  // 對手往外的方向：往離他最近的那條繩子推（加一點從中心往外的方向）
  const qx = q.x - CENTER.x, qy = q.y - CENTER.y;
  const near = Math.abs(qx) > Math.abs(qy) ? [Math.sign(qx) || 1, 0] : [0, Math.sign(qy) || 1];
  const qd = Math.hypot(qx, qy) || 1;
  const ox = near[0] + (qx / qd) * 0.5, oy = near[1] + (qy / qd) * 0.5, od = Math.hypot(ox, oy) || 1;
  // 站位：對手內側（靠中心那邊）一點點
  const gx = q.x - (ox / od) * SUMO.radius * 2.2, gy = q.y - (oy / od) * SUMO.radius * 2.2;
  let mx = gx - p.x, my = gy - p.y;
  const gl = Math.hypot(mx, my) || 1;
  mx /= gl; my /= gl;
  // 附近有好道具（不是香蕉皮）就先去吃
  let goItem = null;
  for (const it of m.items || []) {
    if (SUMO_ITEMS[it.kind].trap) continue;
    const di = Math.hypot(it.x - p.x, it.y - p.y);
    if (di < 240 && di < Math.hypot(q.x - p.x, q.y - p.y) + 60 && (!goItem || di < goItem.d)) goItem = { it, d: di };
  }
  if (goItem) { mx = (goItem.it.x - p.x) / (goItem.d || 1); my = (goItem.it.y - p.y) / (goItem.d || 1); }
  // 避開香蕉皮
  for (const it of m.items || []) {
    if (!SUMO_ITEMS[it.kind].trap) continue;
    const bx = it.x - p.x, by = it.y - p.y, bd = Math.hypot(bx, by) || 1;
    if (bd < 110 && (bx * mx + by * my) / bd > 0.3) { mx -= (bx / bd) * 1.2; my -= (by / bd) * 1.2; }
  }
  // 太靠邊：往中間拉
  const edge = edgeOf(p);
  const danger = clamp((edge - 0.62) / 0.3, 0, 1);
  mx = mx * (1 - danger) - (rx / rd) * danger;
  my = my * (1 - danger) - (ry / rd) * danger;
  // 起風了：逆著風站穩（離邊越近越用力）
  if (m.wind && m.wind.phase !== 'calm') {
    const wx = Math.cos(m.wind.a), wy = Math.sin(m.wind.a);
    const out = ((rx / rd) * wx + (ry / rd) * wy);
    const k = (m.wind.phase === 'blow' ? 0.9 : 0.4) * clamp(edge + out * 0.5, 0.2, 1.2) * b.skill;
    mx -= wx * k; my -= wy * k;
  }
  // 冰上要提早煞車：速度太快就反向推
  const sp = Math.hypot(p.vx, p.vy);
  if (m.stage.drag < 1.5 && sp > 220) { mx -= (p.vx / sp) * 0.6; my -= (p.vy / sp) * 0.6; }
  // 衝撞時機：對手在前面、方向是把他往外推、自己不在邊上
  const tx = q.x - p.x, ty = q.y - p.y, td = Math.hypot(tx, ty) || 1;
  const outward = (tx / td) * (ox / od) + (ty / td) * (oy / od);
  let d = 0;
  if (p.dashCd <= 0 && b.wait <= 0 && td < 150 + 60 * b.skill && outward > 0.15 && edge < 0.8 && m.rand() < 0.08 + b.skill * 0.1) {
    d = 1;
    b.pressed = true;
    b.wait = 0.4 + m.rand() * 0.6;
    return { mx: tx / td, my: ty / td, d, nb };
  }
  return { mx, my, d, nb };
}

// 離圍繩多近：0 在正中間、1 貼著繩子（方形擂台用 x、y 比較大的那個）
export function edgeOf(p) {
  return Math.max(Math.abs(p.x - CENTER.x), Math.abs(p.y - CENTER.y)) / RING.half;
}
