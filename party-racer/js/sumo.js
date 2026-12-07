// 相撲擂台：俯視的推擠對戰。搖桿移動、按「衝撞」往前猛衝，把別人撞出擂台；
// 最後還站在台上的人拿下這一回合，擂台會越縮越小。打完設定的回合數，拿最多回合的人贏。
// 純計算、不碰 DOM，主機畫面與 Node 測試共用。

export const WORLD_W = 1600;
export const WORLD_H = 900;
export const CENTER = { x: 800, y: 465 };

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
  shrinkStart: 12,     // 開打幾秒後擂台開始縮
  shrinkTime: 34,      // 縮到最小要幾秒
  minScale: 0.38,      // 最後剩原本的幾成
  fallTime: 0.8,       // 掉下擂台的動畫
  creditTime: 3,       // 被撞後幾秒內掉下去，算撞的人擊落
};

export const STAGES = [
  { id: 'dohyo', name: '傳統土俵', desc: '黏土擂台，站得穩、撞得準', radius: 390, drag: 3.4, accelMul: 1, theme: 'dohyo' },
  { id: 'ice', name: '冰上擂台', desc: '滑溜溜，煞不住車，掉下去是冰水', radius: 400, drag: 1.15, accelMul: 0.6, theme: 'ice' },
];
export function stageById(id) { return STAGES.find((s) => s.id === id) || STAGES[0]; }
export const ROUND_OPTIONS = [3, 5, 7];

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class SumoMatch {
  // entries: [{ id, name, color, chara, bot }]
  constructor(stage, entries, rounds, { rand = Math.random, botInput = sumoBot } = {}) {
    this.stage = stage;
    this.rounds = rounds;
    this.rand = rand;
    this.botInput = botInput;
    this.round = 0;
    this.events = [];
    this.players = entries.map((e) => ({
      id: e.id, name: e.name, color: e.color, chara: e.chara, bot: !!e.bot,
      pts: 0, ko: 0, falls: 0,
      x: CENTER.x, y: CENTER.y, vx: 0, vy: 0, face: 0,
      alive: true, falling: false, fallT: 0, fallX: 0, fallY: 0,
      dashT: 0, dashCd: 0, dashHeld: false, lastHitBy: null, lastHitAt: -99,
      input: { mx: 0, my: 0, d: 0 }, brain: null,
    }));
    this.startRound();
  }

  startRound() {
    this.round++;
    this.state = 'countdown';
    this.time = -SUMO.countdown;
    this.lastCount = SUMO.countdown + 1;
    this.R = this.stage.radius;
    this.winner = null;
    const n = this.players.length;
    const off = this.rand() * Math.PI * 2;
    this.players.forEach((p, i) => {
      const a = off + (i / n) * Math.PI * 2;
      const d = n === 1 ? 0 : this.R * 0.6;
      p.x = CENTER.x + Math.cos(a) * d;
      p.y = CENTER.y + Math.sin(a) * d;
      p.vx = p.vy = 0;
      p.face = a + Math.PI;
      p.alive = true; p.falling = false; p.fallT = 0;
      p.dashT = 0; p.dashCd = 0; p.dashHeld = false;
      p.lastHitBy = null; p.lastHitAt = -99;
      p.brain = null;
    });
    this.events.push({ type: 'round', n: this.round });
  }

  setInput(id, inp) {
    const p = this.players.find((q) => q.id === id);
    if (!p) return;
    const n = (v) => clamp(+v || 0, -1, 1);
    p.input = { mx: n(inp.mx), my: n(inp.my), d: inp.d ? 1 : 0 };
  }

  // 目前擂台半徑：開打一陣子後慢慢縮小
  ringRadius(t = this.time) {
    const k = clamp((t - SUMO.shrinkStart) / SUMO.shrinkTime, 0, 1);
    return this.stage.radius * (1 - (1 - SUMO.minScale) * k);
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
      this.R = this.ringRadius();
      for (const p of this.standing()) {
        const inp = p.bot && this.botInput ? this.botInput(this, p, dt) : p.input;
        if (p.bot) p.input = inp;
        this.move(p, inp, dt);
      }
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
    // 衝撞：按下的那一下觸發（按住不會連發）
    if (inp.d && !p.dashHeld && p.dashCd <= 0) {
      const a = ml > 0.2 ? Math.atan2(my, mx) : p.face;
      p.face = a;
      p.vx = Math.cos(a) * SUMO.dashSpeed;
      p.vy = Math.sin(a) * SUMO.dashSpeed;
      p.dashT = SUMO.dashTime;
      p.dashCd = SUMO.dashCd;
      this.events.push({ type: 'dash', id: p.id });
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

  collide() {
    const r = SUMO.radius;
    const list = this.standing();
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        let dx = b.x - a.x, dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        if (d >= r * 2) continue;
        if (d < 0.001) { dx = this.rand() - 0.5; dy = this.rand() - 0.5; d = Math.hypot(dx, dy); }
        const nx = dx / d, ny = dy / d;
        const push = (r * 2 - d) / 2;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel >= 0) continue;                  // 已經在分開了
        const ad = a.dashT > 0, bd = b.dashT > 0;
        const ma = ad ? SUMO.dashMass : 1, mb = bd ? SUMO.dashMass : 1;
        const jimp = (-(1 + SUMO.bounce) * rel) / (1 / ma + 1 / mb);
        a.vx -= (jimp / ma) * nx; a.vy -= (jimp / ma) * ny;
        b.vx += (jimp / mb) * nx; b.vy += (jimp / mb) * ny;
        if (ad && !bd) { b.vx += nx * SUMO.knock; b.vy += ny * SUMO.knock; a.dashT = 0; }
        else if (bd && !ad) { a.vx -= nx * SUMO.knock; a.vy -= ny * SUMO.knock; b.dashT = 0; }
        else if (ad && bd) {
          a.vx -= nx * SUMO.knock * 0.6; a.vy -= ny * SUMO.knock * 0.6;
          b.vx += nx * SUMO.knock * 0.6; b.vy += ny * SUMO.knock * 0.6;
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

  integrate(dt) {
    const drag = Math.exp(-this.stage.drag * dt);
    for (const p of this.players) {
      if (!p.alive) continue;
      if (p.dashT > 0) p.dashT -= dt;
      else { p.vx *= drag; p.vy *= drag; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.falling) {
        p.fallT += dt;
        p.vx *= Math.exp(-2 * dt); p.vy *= Math.exp(-2 * dt);
        if (p.fallT >= SUMO.fallTime) p.alive = false;
        continue;
      }
      // 圓心超出擂台邊緣就掉下去
      if (Math.hypot(p.x - CENTER.x, p.y - CENTER.y) > this.R) {
        p.falling = true;
        p.fallT = 0;
        p.falls++;
        p.dashT = 0;
        const by = p.lastHitBy && this.time - p.lastHitAt < SUMO.creditTime ? p.lastHitBy : null;
        const killer = by && this.players.find((q) => q.id === by);
        if (killer) killer.ko++;
        this.events.push({ type: 'out', id: p.id, by: killer ? killer.id : null, x: p.x, y: p.y });
      }
      p.x = clamp(p.x, -200, WORLD_W + 200);
      p.y = clamp(p.y, -200, WORLD_H + 200);
    }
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
      return { id: p.id, name: p.name, color: p.color, chara: p.chara, bot: p.bot, pts: p.pts, ko: p.ko, falls: p.falls, place };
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
// 挑一個靠近邊緣或離自己近的對手，繞到他和擂台中心之間，對準了就衝撞把他往外推；
// 自己太靠邊時先往中間退。
export function sumoBot(m, p, dt) {
  const b = p.brain || (p.brain = { t: 0, target: null, pressed: false, skill: 0.6 + m.rand() * 0.4, wait: m.rand() * 0.4 });
  if (b.pressed) { b.pressed = false; return { mx: 0, my: 0, d: 0 }; }
  const others = m.standing().filter((q) => q !== p);
  if (!others.length) return { mx: 0, my: 0, d: 0 };
  b.t -= dt;
  b.wait -= dt;
  if (b.t <= 0 || !b.target || !others.includes(b.target)) {
    b.t = 0.3 + m.rand() * 0.3;
    let best = null, bestScore = Infinity;
    for (const q of others) {
      const edge = Math.hypot(q.x - CENTER.x, q.y - CENTER.y) / m.R;
      const s = Math.hypot(q.x - p.x, q.y - p.y) - edge * 260 + m.rand() * 80;
      if (s < bestScore) { bestScore = s; best = q; }
    }
    b.target = best;
  }
  const q = b.target;
  const R = m.R;
  const rx = p.x - CENTER.x, ry = p.y - CENTER.y, rd = Math.hypot(rx, ry) || 1;
  // 對手往外的方向
  const ox = q.x - CENTER.x, oy = q.y - CENTER.y, od = Math.hypot(ox, oy) || 1;
  // 站位：對手內側（靠中心那邊）一點點
  const gx = q.x - (ox / od) * SUMO.radius * 2.2, gy = q.y - (oy / od) * SUMO.radius * 2.2;
  let mx = gx - p.x, my = gy - p.y;
  const gl = Math.hypot(mx, my) || 1;
  mx /= gl; my /= gl;
  // 太靠邊：往中間拉
  const danger = clamp((rd / R - 0.62) / 0.3, 0, 1);
  mx = mx * (1 - danger) - (rx / rd) * danger;
  my = my * (1 - danger) - (ry / rd) * danger;
  // 冰上要提早煞車：速度太快就反向推
  const sp = Math.hypot(p.vx, p.vy);
  if (m.stage.drag < 1.5 && sp > 220) { mx -= (p.vx / sp) * 0.6; my -= (p.vy / sp) * 0.6; }
  // 衝撞時機：對手在前面、方向是把他往外推、自己不在邊上
  const tx = q.x - p.x, ty = q.y - p.y, td = Math.hypot(tx, ty) || 1;
  const outward = (tx / td) * (ox / od) + (ty / td) * (oy / od);
  let d = 0;
  if (p.dashCd <= 0 && b.wait <= 0 && td < 150 + 60 * b.skill && outward > 0.15 && rd < R * 0.8 && m.rand() < 0.08 + b.skill * 0.1) {
    d = 1;
    b.pressed = true;
    b.wait = 0.4 + m.rand() * 0.6;
    return { mx: tx / td, my: ty / td, d };
  }
  return { mx, my, d };
}
