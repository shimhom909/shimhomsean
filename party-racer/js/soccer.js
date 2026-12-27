// 三對三足球：俯視小球場，紅隊（左）對藍隊（右）。搖桿跑位、「射門」踢球、「衝刺」加速兼鏟人
// （撞到對手會讓他暈一下、球被撞掉）。時間到時進球多的隊伍贏。
// 純計算、不碰 DOM，主機畫面與 Node 測試共用。

export const WORLD_W = 1600;
export const WORLD_H = 900;
export const FIELD = { l: 70, r: 1530, t: 60, b: 840, corner: 90 };
export const GOAL = { t: 335, b: 565, depth: 52 };
export const MID = { x: (FIELD.l + FIELD.r) / 2, y: (FIELD.t + FIELD.b) / 2 };

export const SOC = {
  pr: 24,              // 球員半徑
  speed: 255,
  dashSpeed: 560,
  dashTime: 0.2,
  dashCd: 2.2,
  br: 14,              // 球半徑
  ballDrag: 0.95,      // 球的滾動阻力（每秒）
  bounce: 0.72,        // 球撞牆反彈
  kickPower: 880,
  kickReach: 22,       // 球離身體多近踢得到
  kickCd: 0.32,
  tackleKnock: 360,
  stun: 0.75,          // 被鏟到暈幾秒
  countdown: 3,
  goalPause: 2.6,      // 進球後停多久
  kickoff: 1.4,        // 重新開球前的準備時間
  fireWindow: 0.35,    // 衝刺後幾秒內射門＝火焰射門
  firePower: 1.38,     // 火焰射門的力道倍率
  fireTime: 1.1,       // 球著火幾秒
  fireStun: 0.55,      // 被火焰球打到暈幾秒
  deflectTime: 1.5,    // 對方射門後幾秒內「擦到」防守球員身體才進：算射門的人進球，不算烏龍
};

// ── 球場 ─────────────────────────────────────────────
// ballDrag：球的滾動阻力  grip：球員抓地（越低越滑）  speedMul：跑速倍率  bounce：球撞牆反彈
export const PITCHES = [
  { id: 'roof', name: '頂樓天台', desc: '午休偷溜上屋頂踢人工草皮，四周有鐵絲網，球滾起來跟草地一樣', ballDrag: 0.95, grip: 11, speedMul: 1, bounce: 0.72, theme: 'roof' },
  { id: 'grass', name: '標準草地', desc: '一般草地球場，球滾得剛剛好', ballDrag: 0.95, grip: 11, speedMul: 1, bounce: 0.72, theme: 'grass' },
  { id: 'ice', name: '冰上球場', desc: '球一踢滑好遠，人也煞不住車', ballDrag: 0.42, grip: 2.8, speedMul: 1.05, bounce: 0.88, theme: 'ice' },
];
export function pitchById(id) { return PITCHES.find((p) => p.id === id) || PITCHES[0]; }
export const TIME_OPTIONS = [2, 3, 5];
export const TEAMS = {
  red: { name: '紅隊', color: '#e23a2c' },
  blue: { name: '藍隊', color: '#2a5db0' },
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// 分隊：真人照加入順序輪流分，電腦補到兩隊人數平均
import { assignTeams } from './teams.js';
import { lvRange } from './botlevel.js';
export { assignTeams };

// 開球站位（紅隊，藍隊左右鏡像）；第 0 個位置最靠近自家球門
const FORMATIONS = {
  1: [[480, 450]],
  2: [[300, 450], [600, 450]],
  3: [[250, 450], [560, 290], [560, 610]],
  4: [[230, 450], [460, 260], [460, 640], [660, 450]],
};
function homeSpot(team, i, n) {
  const f = FORMATIONS[Math.min(4, Math.max(1, n))];
  const [x, y] = f[i % f.length];
  return team === 'red' ? { x, y } : { x: WORLD_W - x, y };
}

// 圓形限制在圓角矩形球場裡；回傳是否撞到牆
function keepIn(o, r, box, bounce, goalOpen) {
  let hit = false;
  const c = box.corner;
  // 四個圓角
  for (const [cx, cy, sx, sy] of [[box.l + c, box.t + c, -1, -1], [box.r - c, box.t + c, 1, -1], [box.l + c, box.b - c, -1, 1], [box.r - c, box.b - c, 1, 1]]) {
    const dx = o.x - cx, dy = o.y - cy;
    if (dx * sx > 0 && dy * sy > 0) {
      const d = Math.hypot(dx, dy);
      if (d > c - r) {
        const nx = dx / d, ny = dy / d;
        o.x = cx + nx * (c - r); o.y = cy + ny * (c - r);
        const vn = o.vx * nx + o.vy * ny;
        if (vn > 0) { o.vx -= (1 + bounce) * vn * nx; o.vy -= (1 + bounce) * vn * ny; }
        hit = true;
      }
    }
  }
  if (o.y < box.t + r) { o.y = box.t + r; if (o.vy < 0) o.vy = -o.vy * bounce; hit = true; }
  if (o.y > box.b - r) { o.y = box.b - r; if (o.vy > 0) o.vy = -o.vy * bounce; hit = true; }
  const inMouth = goalOpen && o.y > GOAL.t + r * 0.6 && o.y < GOAL.b - r * 0.6;
  if (!inMouth) {
    if (o.x < box.l + r) { o.x = box.l + r; if (o.vx < 0) o.vx = -o.vx * bounce; hit = true; }
    if (o.x > box.r - r) { o.x = box.r - r; if (o.vx > 0) o.vx = -o.vx * bounce; hit = true; }
  }
  return hit;
}

export class SoccerMatch {
  // entries: [{ id, name, color, chara, bot }]；teams：Map(id → 'red' | 'blue')
  constructor(entries, minutes, { rand = Math.random, botInput = soccerBot, teams = null, pitch = PITCHES[0] } = {}) {
    this.rand = rand;
    this.pitch = pitch;
    this.botInput = botInput;
    this.duration = minutes * 60;
    this.clock = 0;                      // 已經踢了幾秒（只在比賽進行時走）
    this.score = { red: 0, blue: 0 };
    this.events = [];
    const tm = teams || assignTeams(entries);
    this.players = entries.map((e) => ({
      id: e.id, name: e.name, color: e.color, chara: e.chara, bot: !!e.bot, lv: e.lv, team: tm.get(e.id) || 'red',
      x: MID.x, y: MID.y, vx: 0, vy: 0, face: 0,
      dashT: 0, dashCd: 0, dashHeld: false, dashAge: 9, kickCd: 0, kickHeld: false, stunT: 0,
      goals: 0, own: 0, tackles: 0, slot: 0,
      input: { mx: 0, my: 0, k: 0, d: 0 }, brain: null,
    }));
    for (const team of ['red', 'blue']) {
      const list = this.players.filter((p) => p.team === team);
      list.forEach((p, i) => { p.slot = i; p.teamSize = list.length; });
    }
    this.ball = { x: MID.x, y: MID.y, vx: 0, vy: 0, spin: 0, lastTouch: null, lastTeam: null, lastKick: null, fire: 0 };
    this.state = 'countdown';
    this.stateT = SOC.countdown;
    this.lastCount = SOC.countdown + 1;
    this.resetPositions();
  }

  resetPositions() {
    for (const p of this.players) {
      const h = homeSpot(p.team, p.slot, p.teamSize);
      p.x = h.x; p.y = h.y; p.vx = p.vy = 0;
      p.face = p.team === 'red' ? 0 : Math.PI;
      p.dashT = 0; p.stunT = 0; p.kickHeld = false; p.dashHeld = false;
      p.brain = null;
    }
    Object.assign(this.ball, { x: MID.x, y: MID.y, vx: 0, vy: 0, lastTouch: null, lastTeam: null, lastKick: null, fire: 0 });
  }

  setInput(id, inp) {
    const p = this.players.find((q) => q.id === id);
    if (!p) return;
    const n = (v) => clamp(+v || 0, -1, 1);
    p.input = { mx: n(inp.mx), my: n(inp.my), k: inp.k ? 1 : 0, d: inp.d ? 1 : 0 };
  }

  timeLeft() { return Math.max(0, this.duration - this.clock); }

  step(dt) {
    if (this.state === 'done') return;
    if (this.state === 'countdown' || this.state === 'kickoff') {
      this.stateT -= dt;
      if (this.state === 'countdown') {
        const c = Math.ceil(this.stateT);
        if (c < this.lastCount && c > 0) { this.lastCount = c; this.events.push({ type: 'count', n: c }); }
      }
      if (this.stateT <= 0) { this.state = 'play'; this.events.push({ type: 'go' }); }
      return;
    }
    if (this.state === 'goal') {
      // 進球後球員還能跑（慶祝），球不再算分
      this.stateT -= dt;
      this.movePlayers(dt, false);
      this.moveBall(dt, false);
      if (this.stateT <= 0) {
        if (this.timeLeft() <= 0) { this.state = 'done'; this.events.push({ type: 'done' }); return; }
        this.resetPositions();
        this.state = 'kickoff';
        this.stateT = SOC.kickoff;
        this.events.push({ type: 'kickoff' });
      }
      return;
    }
    // play
    this.clock += dt;
    this.movePlayers(dt, true);
    this.moveBall(dt, true);
    if (this.state === 'play' && this.clock >= this.duration) {
      this.clock = this.duration;
      this.state = 'done';
      this.events.push({ type: 'done' });
    }
  }

  movePlayers(dt, live) {
    for (const p of this.players) {
      const inp = live ? (p.bot && this.botInput ? this.botInput(this, p, dt) : p.input) : { mx: 0, my: 0, k: 0, d: 0 };
      if (p.bot && live) p.input = inp;
      this.movePlayer(p, inp, dt, live);
    }
    this.collidePlayers();
  }

  movePlayer(p, inp, dt, live) {
    p.dashCd = Math.max(0, p.dashCd - dt);
    p.kickCd = Math.max(0, p.kickCd - dt);
    p.dashAge += dt;
    let mx = inp.mx, my = inp.my;
    const ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; }
    if (p.frozen) mx = my = 0;   // 老闆回頭看：電腦玩家乖乖站好（frozen 由主機設定）
    if (p.stunT > 0) {
      p.stunT -= dt;
      mx = my = 0;
    } else if (ml > 0.2 && !p.frozen) p.face = Math.atan2(my, mx);
    if (live && p.stunT <= 0 && !p.frozen) {
      // 衝刺（兼鏟球）
      if (inp.d && !p.dashHeld && p.dashCd <= 0) {
        const a = ml > 0.2 ? Math.atan2(my, mx) : p.face;
        p.face = a;
        p.vx = Math.cos(a) * SOC.dashSpeed; p.vy = Math.sin(a) * SOC.dashSpeed;
        p.dashT = SOC.dashTime; p.dashCd = SOC.dashCd; p.dashAge = 0;
        this.events.push({ type: 'dash', id: p.id, x: p.x, y: p.y, a });
      }
      // 射門
      if (inp.k && !p.kickHeld && p.kickCd <= 0) this.tryKick(p, mx, my, ml);
    }
    p.dashHeld = !!inp.d;
    p.kickHeld = !!inp.k;
    if (p.dashT > 0) p.dashT -= dt;
    else {
      const k = Math.min(1, dt * this.pitch.grip);
      const sp = SOC.speed * this.pitch.speedMul;
      p.vx += (mx * sp - p.vx) * k;
      p.vy += (my * sp - p.vy) * k;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    keepIn(p, SOC.pr, FIELD, 0, false);
  }

  tryKick(p, mx, my, ml) {
    const b = this.ball;
    const dx = b.x - p.x, dy = b.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > SOC.pr + SOC.br + SOC.kickReach) { p.kickCd = 0.15; return false; }
    // 往搖桿方向踢；沒推搖桿就往面對的方向
    let a = ml > 0.2 ? Math.atan2(my, mx) : p.face;
    // 球在背後時踢不出漂亮的球：方向往「人→球」那邊修一點
    const toBall = Math.atan2(dy, dx);
    let diff = Math.atan2(Math.sin(a - toBall), Math.cos(a - toBall));
    if (Math.abs(diff) > 1.3) a = toBall + Math.sign(diff) * 1.3;
    // 衝刺中（或剛衝完）射門＝火焰射門：更快，打到對手會讓他暈
    const fire = p.dashAge < SOC.fireWindow;
    const pow = SOC.kickPower * (fire ? SOC.firePower : 1);
    b.vx = Math.cos(a) * pow + p.vx * 0.25;
    b.vy = Math.sin(a) * pow + p.vy * 0.25;
    b.fire = fire ? SOC.fireTime : 0;
    b.lastTouch = p.id; b.lastTeam = p.team;
    b.lastKick = { id: p.id, team: p.team, t: this.clock };   // 最後一個「踢」球的人（身體碰到不算）
    p.kickCd = SOC.kickCd;
    this.events.push({ type: 'kick', id: p.id, x: b.x, y: b.y, fire, a });
    return true;
  }

  collidePlayers() {
    const r = SOC.pr;
    const ps = this.players;
    for (let i = 0; i < ps.length; i++) {
      for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i], b = ps[j];
        let dx = b.x - a.x, dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        if (d >= r * 2) continue;
        if (d < 0.001) { dx = 1; dy = 0; d = 1; }
        const nx = dx / d, ny = dy / d;
        const push = (r * 2 - d) / 2;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        // 衝刺撞到對手＝鏟球：對手被撞飛、暈一下
        for (const [att, vic, s] of [[a, b, 1], [b, a, -1]]) {
          if (att.dashT > 0 && vic.team !== att.team && vic.stunT <= 0) {
            vic.vx = nx * s * SOC.tackleKnock; vic.vy = ny * s * SOC.tackleKnock;
            vic.stunT = SOC.stun;
            att.dashT = 0;
            att.tackles++;
            this.events.push({ type: 'tackle', by: att.id, id: vic.id, x: vic.x, y: vic.y });
          }
        }
      }
    }
  }

  moveBall(dt, live) {
    const b = this.ball;
    const pr = SOC.pr, br = SOC.br;
    // 人碰到球：把球推開（帶球）
    for (const p of this.players) {
      const dx = b.x - p.x, dy = b.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d >= pr + br || d < 0.001) continue;
      const nx = dx / d, ny = dy / d;
      // 火焰球打到對手：對手被撞開、暈一下，球減速、火熄掉
      const bsp = Math.hypot(b.vx, b.vy);
      if (b.fire > 0 && bsp > 650 && p.team !== b.lastTeam && live) {
        p.vx = (b.vx / bsp) * SOC.tackleKnock; p.vy = (b.vy / bsp) * SOC.tackleKnock;
        p.stunT = Math.max(p.stunT, SOC.fireStun);
        p.dashT = 0;
        b.vx *= 0.45; b.vy *= 0.45;
        b.fire = 0;
        this.events.push({ type: 'burn', id: p.id, by: b.lastTouch, x: p.x, y: p.y });
      }
      b.x = p.x + nx * (pr + br);
      b.y = p.y + ny * (pr + br);
      const pn = p.vx * nx + p.vy * ny;
      const bn = b.vx * nx + b.vy * ny;
      const want = Math.max(pn * 1.12 + 30, 40);
      if (bn < want) { b.vx += (want - bn) * nx; b.vy += (want - bn) * ny; }
      if (live) { b.lastTouch = p.id; b.lastTeam = p.team; }
    }
    const drag = Math.exp(-this.pitch.ballDrag * dt);
    b.vx *= drag; b.vy *= drag;
    const sp = Math.hypot(b.vx, b.vy);
    const cap = b.fire > 0 ? 1500 : 1300;
    if (sp > cap) { b.vx *= cap / sp; b.vy *= cap / sp; }
    if (b.fire > 0) b.fire = sp < 420 ? 0 : Math.max(0, b.fire - dt);
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.spin += sp * dt / br;
    // 球門柱
    for (const [px, py] of [[FIELD.l, GOAL.t], [FIELD.l, GOAL.b], [FIELD.r, GOAL.t], [FIELD.r, GOAL.b]]) {
      const dx = b.x - px, dy = b.y - py, d = Math.hypot(dx, dy), m = br + 7;
      if (d < m && d > 0.001) {
        const nx = dx / d, ny = dy / d;
        b.x = px + nx * m; b.y = py + ny * m;
        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0) { b.vx -= 1.7 * vn * nx; b.vy -= 1.7 * vn * ny; }
        this.events.push({ type: 'post', x: px, y: py });
      }
    }
    if (keepIn(b, br, FIELD, this.pitch.bounce, true) && sp > 300) this.events.push({ type: 'wall', x: b.x, y: b.y, p: sp });
    // 球門裡面：上下與後方的網子
    if (b.x < FIELD.l || b.x > FIELD.r) {
      b.y = clamp(b.y, GOAL.t + br, GOAL.b - br);
      if (b.x < FIELD.l - GOAL.depth + br) { b.x = FIELD.l - GOAL.depth + br; b.vx = Math.abs(b.vx) * 0.2; }
      if (b.x > FIELD.r + GOAL.depth - br) { b.x = FIELD.r + GOAL.depth - br; b.vx = -Math.abs(b.vx) * 0.2; }
      // 整顆球過線才算進
      if (live && this.state === 'play') {
        if (b.x < FIELD.l - br) this.goal('blue');
        else if (b.x > FIELD.r + br) this.goal('red');
      }
    }
  }

  goal(team) {
    this.score[team]++;
    const b = this.ball;
    let by = this.players.find((p) => p.id === b.lastTouch);
    let own = false, via = null;
    // 最後碰到球的是防守方，但只是身體擦到（沒有踢）、球是剛剛被進球那隊踢過來的：
    // 算射門的人進球，不算烏龍（守門員撲到但沒擋住也是這樣）
    if (by && by.team !== team) {
      const k = b.lastKick;
      const shooter = k && k.team === team && this.clock - k.t < SOC.deflectTime && this.players.find((p) => p.id === k.id);
      if (shooter) { via = by.id; by = shooter; }
    }
    if (by) {
      if (by.team === team) by.goals++;
      else { by.own++; own = true; }
    }
    this.state = 'goal';
    this.stateT = SOC.goalPause;
    this.events.push({ type: 'goal', team, by: by ? by.id : null, own, via, score: { ...this.score } });
  }

  winner() {
    return this.score.red === this.score.blue ? null : this.score.red > this.score.blue ? 'red' : 'blue';
  }

  results() {
    const w = this.winner();
    const rows = this.players.map((p) => ({
      id: p.id, name: p.name, color: p.color, chara: p.chara, bot: p.bot, team: p.team,
      goals: p.goals, own: p.own, tackles: p.tackles,
      place: !w || p.team === w ? 1 : 2, red: this.score.red, blue: this.score.blue,
    }));
    return rows.sort((a, b) => a.place - b.place || b.goals - a.goals || b.tackles - a.tackles);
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

// ── 電腦球員 ─────────────────────────────────────────
// 隊上離球最近的人去搶球：繞到球後面、對準對方球門再踢；
// 三人以上的隊伍，站位最後面的電腦當守門員；其他人往前卡位接應。
export function soccerBot(m, p, dt) {
  const br = (p.brain = p.brain || { pressK: false, pressD: false, react: lvRange(p, [[0.4, 0.9], [0.2, 0.6], [0, 0.3]], m.rand), skill: lvRange(p, [[0.15, 0.5], [0.35, 0.75], [0.55, 1]], m.rand), side: m.rand() < 0.5 ? -1 : 1 });
  const out = { mx: 0, my: 0, k: 0, d: 0 };
  if (br.pressK) { br.pressK = false; return out; }
  if (br.pressD) br.pressD = false;
  const b = m.ball;
  const dirA = p.team === 'red' ? 1 : -1;                    // 進攻方向
  const goalX = p.team === 'red' ? FIELD.r + 30 : FIELD.l - 30;
  const ownX = p.team === 'red' ? FIELD.l : FIELD.r;
  const mates = m.players.filter((q) => q.team === p.team);
  const foes = m.players.filter((q) => q.team !== p.team);
  const dist = (q) => Math.hypot(b.x - q.x, b.y - q.y);
  const chaser = mates.reduce((best, q) => (q.stunT <= 0 && (!best || dist(q) < dist(best)) ? q : best), null);
  const keeperBot = p.teamSize >= 3 && p.slot === 0 && mates.some((q) => q !== p);
  const go = (tx, ty, slow = 1) => {
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    if (d < 6) return;
    const s = Math.min(1, d / 60) * slow;
    out.mx = (dx / d) * s; out.my = (dy / d) * s;
  };
  // 卡住（想靠近球卻幾乎沒在動）：換一邊繞，並直接衝向球一小段時間
  const myD = dist(p);
  if (myD > SOC.pr + SOC.br + 14 && Math.hypot(p.vx, p.vy) < 60 && p.stunT <= 0) br.stall = (br.stall || 0) + dt;
  else br.stall = 0;
  if (br.stall > 0.7) { br.side = -br.side; br.stall = 0; br.direct = 0.9; }
  br.direct = Math.max(0, (br.direct || 0) - dt);
  // 帶球、射門
  const attack = (aimX, aimY) => {
    const ax = aimX - b.x, ay = aimY - b.y, al = Math.hypot(ax, ay) || 1;
    const ux = ax / al, uy = ay / al;
    const reach = SOC.pr + SOC.br + 6;
    const bx = b.x - ux * reach, by = b.y - uy * reach;          // 球後面的位置
    const toBallX = b.x - p.x, toBallY = b.y - p.y, tb = Math.hypot(toBallX, toBallY) || 1;
    const behind = (toBallX / tb) * ux + (toBallY / tb) * uy;     // 1 = 正好在球後面
    // 被對手逼搶、或球貼著牆：不帶了，直接踢
    const pressured = foes.some((q) => Math.hypot(q.x - b.x, q.y - b.y) < 75);
    const wall = b.y < FIELD.t + 55 || b.y > FIELD.b - 55 || b.x < FIELD.l + 55 || b.x > FIELD.r - 55;
    if (br.direct > 0) {
      if (tb < reach + SOC.kickReach * 0.8 && behind > -0.5) { out.mx = ux; out.my = uy; out.k = 1; br.pressK = true; }
      else go(b.x, b.y);
      return;
    }
    if (tb < reach + SOC.kickReach * 0.8 && (behind > 0.55 || (behind > -0.25 && (pressured || wall)))) {
      out.mx = ux; out.my = uy;
      const far = Math.abs(goalX - b.x);
      if (far < 700 * br.skill + 200 || behind > 0.9 || pressured || wall) {
        out.k = 1; br.pressK = true;
        // 偶爾衝刺接射門（火焰射門）
        if (p.dashCd <= 0 && behind > 0.8 && far < 650 && m.rand() < 0.1 * br.skill) out.d = 1;
      }
      return;
    }
    if (behind < 0.3) {
      // 在球前面或旁邊：先繞到球的側邊，再到後面，免得把球往自家帶
      const sx = -uy * br.side, sy = ux * br.side;
      const side = behind < -0.3 ? 2.2 : 1.5;
      let tx = b.x + sx * reach * side - ux * reach * 0.6, ty = b.y + sy * reach * side - uy * reach * 0.6;
      if (ty < FIELD.t + 30 || ty > FIELD.b - 30) { tx = b.x - sx * reach * side - ux * reach * 0.6; ty = b.y - sy * reach * side - uy * reach * 0.6; br.side = -br.side; }
      go(tx, ty);
    } else go(bx, by);
  };
  if (keeperBot) {
    const near = Math.abs(b.x - ownX) < 300 && dist(p) < Math.min(...foes.map(dist), 9999) + 40;
    if (near) attack(goalX, MID.y + (m.rand() - 0.5) * 300);
    else go(ownX + dirA * 110, clamp(MID.y + (b.y - MID.y) * 0.6, GOAL.t + 20, GOAL.b - 20));
  } else if (chaser === p || dist(p) < 70) {
    // 射門角度：對方球門，偶爾瞄上下角
    attack(goalX, MID.y + (br.side * 60));
    // 對手拿著球就衝過去鏟
    const holder = foes.find((q) => dist(q) < SOC.pr + SOC.br + 12);
    if (holder && p.dashCd <= 0 && Math.hypot(holder.x - p.x, holder.y - p.y) < 130 && m.rand() < 0.015 * br.skill) {
      const dx = holder.x - p.x, dy = holder.y - p.y, d = Math.hypot(dx, dy) || 1;
      out.mx = dx / d; out.my = dy / d; out.d = 1; br.pressD = true;
    }
  } else {
    // 接應：在球的前面、偏一邊
    const lane = p.slot % 2 ? -1 : 1;
    const tx = clamp(b.x + dirA * 220, FIELD.l + 120, FIELD.r - 120);
    const ty = clamp(MID.y + lane * 200 + (b.y - MID.y) * 0.3, FIELD.t + 60, FIELD.b - 60);
    go(tx, ty, 0.85);
  }
  // 反應慢一點，比較像人
  br.react -= dt;
  if (br.react > 0) { out.mx *= 0.4; out.my *= 0.4; }
  else if (m.rand() < 0.02) br.react = lvRange(p, [[0.5, 1], [0.3, 0.7], [0.2, 0.5]], m.rand);
  if (br.pressD && out.d) return out;
  return out;
}
