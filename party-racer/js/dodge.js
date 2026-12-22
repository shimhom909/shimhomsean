// 躲避球：紅隊（左）對藍隊（右），國小體育課的內場／外場規則。
// 搖桿跑位、碰到地上的球就撿起來；按住「丟球」蓄力、放開丟出去；「接球」擺好架式接住飛來的球。
// 被丟中（沒接住）的人到外場（對方場地的外圍），外場的人丟中對手就能回內場；
// 接住對方的球＝丟的人出局，自己隊上一位外場的人回到內場。把對方內場全部打光拿下這一局。
// 必殺球：每個人有一條「必殺氣」（時間、打中人、接住球都會漲），集滿後蓄滿力丟出去就是自己角色的必殺球。
// 純計算、不碰 DOM，主機畫面與 Node 測試共用。

export const WORLD_W = 1600;
export const WORLD_H = 900;
export const COURT = { l: 230, r: 1370, t: 170, b: 760 };
export const MID_X = (COURT.l + COURT.r) / 2;
export const MID_Y = (COURT.t + COURT.b) / 2;
// 外場的外框（體育館的牆）
export const GYM = { l: 70, r: 1530, t: 62, b: 858 };

export const DODGE = {
  pr: 24,               // 球員半徑
  br: 15,               // 球半徑
  speed: 265,
  carrySpeed: 235,      // 拿著球跑比較慢
  catchSpeed: 0.35,     // 接球架式時的移動速度倍率
  grip: 12,
  reach: 12,            // 球離身體多近撿得到
  throwSpeed: 800,      // 輕丟
  powerSpeed: 1180,     // 蓄滿力
  chargeTime: 0.7,      // 按多久蓄滿
  throwCd: 0.35,
  liveMin: 430,         // 球速低於這個就不算「活球」（打到人不算）
  liveMaxDist: 1250,    // 丟出去飛這麼遠還沒打到人就落地
  liveDrag: 0.12,
  deadDrag: 2.3,        // 落地滾動的阻力
  wallBounce: 0.55,
  catchWindow: 0.42,    // 按下接球後幾秒內接得住
  catchCd: 1.0,
  catchPowerWindow: 0.26, // 蓄滿力的球比較難接：接球架式要擺得更準
  hitKnock: 260,
  hitStun: 0.5,         // 被打中愣住一下（才走去外場）
  countdown: 3,
  roundTime: 80,        // 一局最多幾秒；時間到內場人多的贏
  roundEnd: 3,
  midGap: 6,            // 內場的人離中線至少多遠
  // 必殺氣
  spFill: 1 / 38,       // 每秒自己漲多少（大約 38 秒集滿）
  spHit: 0.34,          // 打中人
  spCatch: 0.5,         // 接住球（接住必殺球直接集滿）
  spHurt: 0.2,          // 被打中
  // 必殺球
  homingTurn: 4.2,      // 死線追擊：每秒最多轉幾弧度
  homingSpeed: 980,
  homingDist: 1900,     // 會轉彎，飛得比較遠才落地
  bulletSpeed: 1680,    // 連發子彈球
  bulletWindow: 0.15,   // 接子彈球的時機要非常準
  pierceMax: 3,         // 全壘打：最多打穿幾個人
  zenSlow: 430,         // 佛系一停：先慢慢飄
  zenHold: 0.6,         // 停在半空多久
  zenSpeed: 1520,       // 然後突然衝出去
  sleepR: 150,          // 催眠枕頭：打中的地方多大範圍的對手會睡著
  sleepTime: 1.7,
  zigSpeed: 1000,       // 崩潰亂竄：往前的速度
  zigAmp: 62,           // 左右亂竄的幅度
  zigFreq: 12,          // 每秒擺動（弧度）
};

// 每個角色的必殺球
export const SPECIALS = {
  cat: { kind: 'homing', name: '死線追擊', desc: '球會轉彎，一路追著最近的對手', color: '#c8702a' },
  dog: { kind: 'bullet', name: '連發子彈球', desc: '超高速直球，接球時機要非常準', color: '#ffcf33' },
  rabbit: { kind: 'pierce', name: '全壘打', desc: '一棒打穿，路上最多打中三個人', color: '#fbf1d8' },
  capybara: { kind: 'zen', name: '佛系一停', desc: '球停在半空一下，再突然衝向對手', color: '#ffd86b' },
  raccoon: { kind: 'sleep', name: '催眠枕頭', desc: '打中時，旁邊的對手也會睡著一下', color: '#9c63c9' },
  alpaca: { kind: 'zigzag', name: '崩潰亂竄', desc: '球左右亂竄，很難抓準接球時機', color: '#f4efe2' },
};
export const specialOf = (chara) => SPECIALS[chara] || SPECIALS.dog;
export const ROUND_OPTIONS = [3, 5, 7];
export const BALL_OPTIONS = [1, 3, 5];
export const TEAMS = {
  red: { name: '紅隊', color: '#e23a2c' },
  blue: { name: '藍隊', color: '#2a5db0' },
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const other = (t) => (t === 'red' ? 'blue' : 'red');

// 分隊：真人照加入順序輪流分，電腦補到兩隊人數平均（和足球一樣）
export const maxBalls = (n) => Math.max(1, Math.floor(n / 2));

export function assignTeams(entries) {
  const out = new Map();
  let red = 0, blue = 0;
  for (const e of [...entries.filter((x) => !x.bot), ...entries.filter((x) => x.bot)]) {
    const t = red <= blue ? 'red' : 'blue';
    out.set(e.id, t);
    if (t === 'red') red++; else blue++;
  }
  return out;
}

// 內場：自己那半邊（不能過中線）
export function innerBox(team) {
  const r = DODGE.pr;
  return team === 'red'
    ? { l: COURT.l + r, r: MID_X - DODGE.midGap - r, t: COURT.t + r, b: COURT.b - r }
    : { l: MID_X + DODGE.midGap + r, r: COURT.r - r, t: COURT.t + r, b: COURT.b - r };
}

// 外場：對方那半邊的外圍（ㄈ字形：後面一條＋上下兩條）
export function outerBoxes(team) {
  const r = DODGE.pr, g = 8;
  if (team === 'red') {
    return [
      { l: COURT.r + g + r, r: GYM.r - r, t: GYM.t + r, b: GYM.b - r },
      { l: MID_X + r, r: GYM.r - r, t: GYM.t + r, b: COURT.t - g - r },
      { l: MID_X + r, r: GYM.r - r, t: COURT.b + g + r, b: GYM.b - r },
    ];
  }
  return [
    { l: GYM.l + r, r: COURT.l - g - r, t: GYM.t + r, b: GYM.b - r },
    { l: GYM.l + r, r: MID_X - r, t: GYM.t + r, b: COURT.t - g - r },
    { l: GYM.l + r, r: MID_X - r, t: COURT.b + g + r, b: GYM.b - r },
  ];
}

const inBox = (b, x, y) => x >= b.l && x <= b.r && y >= b.t && y <= b.b;
// 把點限制在幾個方框的聯集裡（選最近的那個框）
function clampToBoxes(o, boxes) {
  for (const b of boxes) if (inBox(b, o.x, o.y)) return;
  let best = null, bd = Infinity;
  for (const b of boxes) {
    const x = clamp(o.x, b.l, b.r), y = clamp(o.y, b.t, b.b);
    const d = (x - o.x) ** 2 + (y - o.y) ** 2;
    if (d < bd) { bd = d; best = { x, y }; }
  }
  if (best) {
    if (best.x !== o.x) o.vx = 0;
    if (best.y !== o.y) o.vy = 0;
    o.x = best.x; o.y = best.y;
  }
}

// 某個位置屬於哪個區域：'red' 內場、'blue' 內場、'outRed'＝紅隊外場（藍隊那邊的外圍）…
export function zoneOf(x, y) {
  const inside = x >= COURT.l && x <= COURT.r && y >= COURT.t && y <= COURT.b;
  if (inside) return x < MID_X ? 'red' : 'blue';
  return x >= MID_X ? 'outRed' : 'outBlue';
}

// 開局站位（紅隊；藍隊左右鏡像）
const SPOTS = [[430, 465], [560, 300], [560, 630], [330, 260], [330, 670], [660, 465], [440, 360], [440, 570]];
function startSpot(team, i) {
  const [x, y] = SPOTS[i % SPOTS.length];
  return team === 'red' ? { x, y } : { x: WORLD_W - x, y };
}

export class DodgeMatch {
  // entries: [{ id, name, color, chara, bot }]；teams：Map(id → 'red' | 'blue')
  constructor(entries, rounds, { rand = Math.random, botInput = dodgeBot, teams = null, balls = 3 } = {}) {
    this.rand = rand;
    this.botInput = botInput;
    this.rounds = rounds;
    // 人少時球太多會一下就打完：最多大約兩個人一顆
    this.ballCount = clamp(Math.round(balls) || 3, 1, maxBalls(entries.length));
    this.need = Math.floor(rounds / 2) + 1;     // 先拿到幾局贏
    this.wins = { red: 0, blue: 0 };
    this.round = 0;
    this.events = [];
    const tm = teams || assignTeams(entries);
    this.players = entries.map((e) => ({
      id: e.id, name: e.name, color: e.color, chara: e.chara, bot: !!e.bot, team: tm.get(e.id) || 'red',
      x: 0, y: 0, vx: 0, vy: 0, face: 0, slot: 0,
      out: false, outAt: 0, ball: null, charge: 0, kHeld: false, dHeld: false,
      catchT: 0, catchCd: 0, throwCd: 0, stunT: 0, sleepT: 0, sp: 0,
      hits: 0, catches: 0, outs: 0, saves: 0, revives: 0, specials: 0,
      input: { mx: 0, my: 0, k: 0, d: 0 }, brain: null,
    }));
    for (const t of ['red', 'blue']) this.players.filter((p) => p.team === t).forEach((p, i) => { p.slot = i; });
    this.balls = [];
    this.extraBall = rand() < 0.5 ? 'red' : 'blue';   // 球數是單數時，哪一隊多拿一顆（之後給輸的那隊）
    this.startRound();
  }

  team(t) { return this.players.filter((p) => p.team === t); }
  inner(t) { return this.players.filter((p) => p.team === t && !p.out); }
  outer(t) { return this.players.filter((p) => p.team === t && p.out); }

  startRound() {
    this.round++;
    this.state = 'countdown';
    this.stateT = DODGE.countdown;
    this.lastCount = DODGE.countdown + 1;
    this.clock = 0;
    this.roundWinner = null;
    this.outSeq = 0;
    for (const p of this.players) {
      const s = startSpot(p.team, p.slot);
      Object.assign(p, { x: s.x, y: s.y, vx: 0, vy: 0, face: p.team === 'red' ? 0 : Math.PI, out: false, ball: null, charge: 0, kHeld: false, dHeld: false, catchT: 0, catchCd: 0, throwCd: 0, stunT: 0, sleepT: 0, brain: null });
    }
    // 四人以上的隊伍，最後一位從外場開始（國小規則：開局就有外場）
    for (const t of ['red', 'blue']) {
      const list = this.team(t);
      if (list.length >= 4) {
        const p = list[list.length - 1];
        p.out = true;
        p.outAt = 0;
        p.x = t === 'red' ? COURT.r + 70 : COURT.l - 70;
        p.y = MID_Y;
        this.keepIn(p);
      }
    }
    // 球放在兩隊各自的場地裡（不搶中線，免得開場就近距離互砸）；單數那顆給上一局輸的隊
    this.balls = [];
    const n = this.ballCount;
    const extra = this.extraBall;
    const counts = { red: Math.floor(n / 2), blue: Math.floor(n / 2) };
    if (n % 2) counts[extra]++;
    let id = 0;
    for (const t of ['red', 'blue']) {
      const k = counts[t];
      for (let i = 0; i < k; i++) {
        const y = MID_Y + (k === 1 ? 0 : (i / (k - 1) - 0.5) * Math.min(420, k * 150));
        const x = t === 'red' ? MID_X - 210 : MID_X + 210;
        this.balls.push({ id: id++, x, y, vx: 0, vy: 0, z: 0, holder: null, live: false, team: null, by: null, power: false, dist: 0, spin: 0, idle: 0, special: null });
      }
    }
    this.events.push({ type: 'round', n: this.round });
  }

  setInput(id, inp) {
    const p = this.players.find((q) => q.id === id);
    if (!p) return;
    const n = (v) => clamp(+v || 0, -1, 1);
    // 按下又馬上放開（兩個訊息在同一格畫面之間到）也要算到：先記住「按過」
    if (inp.k && !p.input.k) p.kLatch = true;
    if (inp.d && !p.input.d) p.dLatch = true;
    p.input = { mx: n(inp.mx), my: n(inp.my), k: inp.k ? 1 : 0, d: inp.d ? 1 : 0 };
  }

  timeLeft() { return Math.max(0, DODGE.roundTime - this.clock); }

  step(dt) {
    if (this.state === 'done') return;
    if (this.state === 'countdown') {
      this.stateT -= dt;
      const c = Math.ceil(this.stateT);
      if (c < this.lastCount && c > 0) { this.lastCount = c; this.events.push({ type: 'count', n: c }); }
      if (this.stateT <= 0) { this.state = 'play'; this.events.push({ type: 'go' }); }
      return;
    }
    if (this.state === 'roundEnd') {
      this.stateT -= dt;
      this.movePlayers(dt, false);
      this.moveBalls(dt, false);
      if (this.stateT <= 0) {
        if (this.wins.red >= this.need || this.wins.blue >= this.need || this.round >= this.rounds) {
          this.state = 'done';
          this.events.push({ type: 'done' });
        } else this.startRound();
      }
      return;
    }
    this.clock += dt;
    this.movePlayers(dt, true);
    this.moveBalls(dt, true);
    if (this.state !== 'play') return;
    const r = this.inner('red').length, b = this.inner('blue').length;
    if (!r || !b) this.endRound(r ? 'red' : b ? 'blue' : null);
    else if (this.clock >= DODGE.roundTime) this.endRound(r === b ? null : r > b ? 'red' : 'blue', true);
  }

  endRound(team, timeUp = false) {
    this.state = 'roundEnd';
    this.stateT = DODGE.roundEnd;
    this.roundWinner = team;
    if (team) { this.wins[team]++; this.extraBall = other(team); }
    this.events.push({ type: 'roundWin', team, timeUp, wins: { ...this.wins } });
  }

  movePlayers(dt, live) {
    for (const p of this.players) {
      let inp = live ? (p.bot && this.botInput ? this.botInput(this, p, dt) : p.input) : { mx: 0, my: 0, k: 0, d: 0 };
      if (p.bot && live) p.input = inp;
      if (p.kLatch || p.dLatch) {
        inp = { ...inp, k: inp.k || (p.kLatch ? 1 : 0), d: inp.d || (p.dLatch ? 1 : 0) };
        p.kLatch = p.dLatch = false;
      }
      this.movePlayer(p, inp, dt, live);
    }
    // 同一區的人互相推開
    const ps = this.players, rr = DODGE.pr * 2;
    for (let i = 0; i < ps.length; i++) {
      for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i], b = ps[j];
        let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d >= rr) continue;
        if (d < 0.001) { dx = 1; dy = 0; d = 1; }
        const push = (rr - d) / 2, nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
      }
    }
    for (const p of ps) this.keepIn(p);
  }

  keepIn(p) {
    if (p.out) clampToBoxes(p, outerBoxes(p.team));
    else clampToBoxes(p, [innerBox(p.team)]);
  }

  // 必殺氣：集滿時發一個事件（只發一次）
  addSp(p, v) {
    if (p.sp >= 1) return;
    p.sp = Math.min(1, p.sp + v);
    if (p.sp >= 1) this.events.push({ type: 'spReady', id: p.id });
  }

  movePlayer(p, inp, dt, live) {
    if (live && this.state === 'play') this.addSp(p, DODGE.spFill * dt);
    p.sleepT = Math.max(0, p.sleepT - dt);
    p.throwCd = Math.max(0, p.throwCd - dt);
    p.catchCd = Math.max(0, p.catchCd - dt);
    p.catchT = Math.max(0, p.catchT - dt);
    let mx = inp.mx, my = inp.my;
    const ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; }
    if (p.stunT > 0) { p.stunT -= dt; mx = my = 0; }
    else if (ml > 0.2) p.face = Math.atan2(my, mx);
    if (live && p.stunT <= 0) {
      // 接球：按下的瞬間擺出架式（手上有球時不用接）
      if (inp.d && !p.dHeld && p.catchCd <= 0 && !p.ball) {
        p.catchT = DODGE.catchWindow;
        p.catchCd = DODGE.catchCd;
        this.events.push({ type: 'stance', id: p.id });
      }
      // 丟球：按住蓄力，放開丟出去
      if (p.ball !== null) {
        if (inp.k) p.charge = Math.min(DODGE.chargeTime, p.charge + (p.kHeld || p.charge > 0 ? dt : 0.0001));
        if (!inp.k && p.kHeld && p.throwCd <= 0) this.throwBall(p, mx, my, ml);
      } else p.charge = 0;
    }
    p.kHeld = !!inp.k;
    p.dHeld = !!inp.d;
    const base = p.ball !== null ? DODGE.carrySpeed : DODGE.speed;
    const sp = base * (p.catchT > 0 ? DODGE.catchSpeed : 1) * (p.charge > 0 ? 0.75 : 1);
    const k = Math.min(1, dt * DODGE.grip);
    p.vx += (mx * sp - p.vx) * k;
    p.vy += (my * sp - p.vy) * k;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    this.keepIn(p);
    if (p.ball !== null) {
      const b = this.balls[p.ball];
      b.x = p.x + Math.cos(p.face) * (DODGE.pr * 0.7);
      b.y = p.y - 6 + Math.sin(p.face) * (DODGE.pr * 0.5);
      b.vx = b.vy = 0;
    }
  }

  // 瞄準輔助：往搖桿方向（沒推就往前）找最近的對手，角度差不多就對準他，並預判一點移動
  aim(p, mx, my, ml) {
    const foes = this.inner(other(p.team));
    const want = ml > 0.25 ? Math.atan2(my, mx) : null;
    let best = null, bestScore = Infinity;
    for (const f of foes) {
      const a = Math.atan2(f.y - p.y, f.x - p.x);
      const diff = want === null ? 0 : Math.abs(Math.atan2(Math.sin(a - want), Math.cos(a - want)));
      if (want !== null && diff > 0.6) continue;
      const score = Math.hypot(f.x - p.x, f.y - p.y) * (1 + diff * 1.5);
      if (score < bestScore) { bestScore = score; best = f; }
    }
    this.aimTarget = best;
    if (!best) {
      if (want !== null) return want;
      const box = innerBox(other(p.team));
      return Math.atan2(MID_Y - p.y, (box.l + box.r) / 2 - p.x);
    }
    const d = Math.hypot(best.x - p.x, best.y - p.y);
    const t = d / DODGE.throwSpeed;
    // 電腦每次預判的準度不一樣，還會手滑偏一點
    const lead = p.bot ? this.rand() * 0.9 : 0.6;
    const err = p.bot && p.brain ? (this.rand() - 0.5) * 2 * p.brain.err : 0;
    return Math.atan2(best.y + best.vy * t * lead - p.y, best.x + best.vx * t * lead - p.x) + err;
  }

  throwBall(p, mx, my, ml) {
    const b = this.balls[p.ball];
    const full = p.charge >= DODGE.chargeTime - 0.001;
    const k = clamp(p.charge / DODGE.chargeTime, 0, 1);
    // 必殺氣滿了＋蓄滿力＝必殺球
    const sp = full && p.sp >= 1 ? specialOf(p.chara) : null;
    let speed = DODGE.throwSpeed + (DODGE.powerSpeed - DODGE.throwSpeed) * k;
    const a = this.aim(p, mx, my, ml);
    p.face = a;
    b.holder = null;
    b.x = p.x + Math.cos(a) * (DODGE.pr + DODGE.br + 2);
    b.y = p.y + Math.sin(a) * (DODGE.pr + DODGE.br + 2);
    b.live = true; b.team = p.team; b.by = p.id; b.power = full; b.dist = 0; b.z = 1;
    b.special = null; b.t = 0;
    if (sp) {
      p.sp = 0;
      p.specials++;
      b.special = sp.kind;
      b.hitIds = [];
      b.target = this.aimTarget ? this.aimTarget.id : null;
      speed = { homing: DODGE.homingSpeed, bullet: DODGE.bulletSpeed, zen: DODGE.zenSlow, zigzag: DODGE.zigSpeed }[sp.kind] || DODGE.powerSpeed;
    }
    b.vx = Math.cos(a) * speed;
    b.vy = Math.sin(a) * speed;
    if (b.special === 'zigzag') { b.bvx = b.vx; b.bvy = b.vy; }
    p.ball = null;
    p.charge = 0;
    p.throwCd = DODGE.throwCd;
    this.events.push({ type: 'throw', id: p.id, x: b.x, y: b.y, a, power: full, special: b.special });
    if (sp) this.events.push({ type: 'special', id: p.id, chara: p.chara, kind: sp.kind, name: sp.name, team: p.team, x: b.x, y: b.y, a });
  }

  // 必殺球在空中的特殊動作；回傳這一格往前飛的速度（算飛多遠用）
  steerSpecial(b, dt) {
    b.t += dt;
    const foes = this.inner(other(b.team));
    const nearest = () => foes.reduce((best, f) => (!best || Math.hypot(f.x - b.x, f.y - b.y) < Math.hypot(best.x - b.x, best.y - b.y) ? f : best), null);
    const sp = Math.hypot(b.vx, b.vy) || 1;
    if (b.special === 'homing') {
      // 死線追擊：轉向目標（目標沒了就找最近的）
      let tg = foes.find((f) => f.id === b.target);
      if (!tg) { tg = nearest(); b.target = tg ? tg.id : null; }
      if (tg) {
        const cur = Math.atan2(b.vy, b.vx);
        const want = Math.atan2(tg.y - b.y, tg.x - b.x);
        const diff = Math.atan2(Math.sin(want - cur), Math.cos(want - cur));
        const turn = clamp(diff, -DODGE.homingTurn * dt, DODGE.homingTurn * dt);
        b.vx = Math.cos(cur + turn) * DODGE.homingSpeed;
        b.vy = Math.sin(cur + turn) * DODGE.homingSpeed;
      }
      return DODGE.homingSpeed;
    }
    if (b.special === 'zen') {
      if (!b.go) {
        // 佛系一停：越飄越慢，停在半空
        const k = Math.exp(-5 * dt);
        b.vx *= k; b.vy *= k;
        if (b.t >= DODGE.zenHold) {
          b.go = true;
          const tg = nearest();
          const a = tg ? Math.atan2(tg.y - b.y, tg.x - b.x) : Math.atan2(b.vy, b.vx);
          b.vx = Math.cos(a) * DODGE.zenSpeed; b.vy = Math.sin(a) * DODGE.zenSpeed;
          this.events.push({ type: 'zenGo', x: b.x, y: b.y, a });
        }
        return 0;
      }
      return sp;
    }
    if (b.special === 'zigzag') {
      // 崩潰亂竄：往前的速度不變，左右的速度照正弦擺動
      const bs = Math.hypot(b.bvx, b.bvy) || 1;
      const nx = -b.bvy / bs, ny = b.bvx / bs;
      const lat = DODGE.zigAmp * DODGE.zigFreq * Math.cos(DODGE.zigFreq * b.t);
      b.vx = b.bvx + nx * lat; b.vy = b.bvy + ny * lat;
      return bs;
    }
    return sp;
  }

  moveBalls(dt, live) {
    for (const b of this.balls) {
      if (b.holder !== null) { b.spin += dt * 2; continue; }
      const sp = Math.hypot(b.vx, b.vy);
      if (b.live && b.special) {
        // 必殺球：不會因為阻力慢下來
        const fwd = this.steerSpecial(b, dt);
        b.dist += fwd * dt;
        const maxD = b.special === 'homing' ? DODGE.homingDist : DODGE.liveMaxDist;
        b.z = Math.max(0.15, 1 - b.dist / maxD);
        if (b.dist > maxD || (fwd > 0 && fwd < DODGE.liveMin)) this.deaden(b, 'floor');
      } else if (b.live) {
        const drag = Math.exp(-DODGE.liveDrag * dt);
        b.vx *= drag; b.vy *= drag;
        b.dist += sp * dt;
        b.z = Math.max(0, 1 - b.dist / DODGE.liveMaxDist);
        if (sp < DODGE.liveMin || b.dist > DODGE.liveMaxDist) this.deaden(b, 'floor');
      } else {
        const drag = Math.exp(-DODGE.deadDrag * dt);
        b.vx *= drag; b.vy *= drag;
        if (sp < 8) { b.vx = b.vy = 0; }
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.spin += sp * dt / DODGE.br;
      // 體育館的牆
      let wall = false;
      if (b.x < GYM.l + DODGE.br) { b.x = GYM.l + DODGE.br; b.vx = Math.abs(b.vx) * DODGE.wallBounce; wall = true; }
      if (b.x > GYM.r - DODGE.br) { b.x = GYM.r - DODGE.br; b.vx = -Math.abs(b.vx) * DODGE.wallBounce; wall = true; }
      if (b.y < GYM.t + DODGE.br) { b.y = GYM.t + DODGE.br; b.vy = Math.abs(b.vy) * DODGE.wallBounce; wall = true; }
      if (b.y > GYM.b - DODGE.br) { b.y = GYM.b - DODGE.br; b.vy = -Math.abs(b.vy) * DODGE.wallBounce; wall = true; }
      if (wall && b.live) { this.events.push({ type: 'wall', x: b.x, y: b.y }); this.deaden(b, 'wall'); }
      if (b.live && live) this.ballHits(b);
      if (!b.live && live) { this.pickups(b); this.unattended(b, dt); }
    }
  }

  // 球停在沒人能撿的地方（例如那一隊還沒有外場）：滾回對面那隊的內場
  unattended(b, dt) {
    if (b.holder !== null) { b.idle = 0; return; }
    const z = zoneOf(b.x, b.y);
    const owner = z === 'red' || z === 'outRed' ? 'red' : 'blue';
    const outside = z === 'outRed' || z === 'outBlue';
    const near = Math.abs(b.x - MID_X) < DODGE.pr + DODGE.br + DODGE.reach + DODGE.midGap;
    const can = outside ? this.outer(owner).length > 0 || (near && this.outer(other(owner)).length > 0) : this.inner(owner).length > 0;
    if (can) { b.idle = 0; return; }
    b.idle += dt;
    if (b.idle < 1.2) return;
    b.idle = 0;
    const to = outside ? other(owner) : owner;
    const box = innerBox(to);
    const fx = b.x, fy = b.y;
    b.x = clamp(b.x, box.l + 30, box.r - 30);
    b.y = clamp(b.y, box.t + 30, box.b - 30);
    b.vx = b.vy = 0;
    this.events.push({ type: 'return', from: { x: fx, y: fy }, x: b.x, y: b.y, team: to });
  }

  deaden(b) {
    b.live = false; b.z = 0; b.power = false; b.special = null; b.go = false;
  }

  // 活球碰到人：對手內場＝打中（或被接住）；隊友＝傳球接到
  ballHits(b) {
    for (const p of this.players) {
      // 剛被打中、剛復活的人一下下打不到；睡著的人照樣會被打中
      if (p.id === b.by || (p.stunT > 0 && p.sleepT <= 0)) continue;
      if (b.hitIds && b.hitIds.includes(p.id)) continue;
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d > DODGE.pr * 0.8 + DODGE.br) continue;
      const thrower = this.players.find((q) => q.id === b.by);
      if (p.team === b.team) {
        // 傳球：手上沒球的隊友接住
        if (p.ball === null) { this.give(p, b); this.events.push({ type: 'pass', id: p.id, by: b.by }); return; }
        continue;
      }
      if (p.out) continue;                    // 外場的人不會被打
      const win = b.special === 'bullet' ? DODGE.bulletWindow : b.power ? DODGE.catchPowerWindow : DODGE.catchWindow;
      if (p.catchT > 0 && DODGE.catchWindow - p.catchT <= win && p.ball === null && p.sleepT <= 0) {
        this.caught(p, b, thrower);
      } else {
        this.hit(p, b, thrower);
      }
      return;
    }
  }

  give(p, b) {
    b.holder = p.id; b.live = false; b.team = p.team; b.by = p.id; b.z = 0; b.power = false; b.special = null; b.go = false;
    b.vx = b.vy = 0;
    p.ball = b.id;
    p.charge = 0;
  }

  hit(p, b, thrower) {
    const sp = Math.hypot(b.vx, b.vy) || 1;
    const special = b.special;
    p.vx = (b.vx / sp) * DODGE.hitKnock * (special ? 1.5 : 1); p.vy = (b.vy / sp) * DODGE.hitKnock * (special ? 1.5 : 1);
    p.stunT = DODGE.hitStun;
    p.sleepT = 0;
    if (special === 'pierce' && b.hitIds.length + 1 < DODGE.pierceMax) {
      // 全壘打：打穿過去繼續飛（慢一點）
      b.hitIds.push(p.id);
      b.vx *= 0.88; b.vy *= 0.88;
    } else {
      // 球彈開落地
      b.vx = -b.vx * 0.25 + (this.rand() - 0.5) * 120; b.vy = -b.vy * 0.25 + (this.rand() - 0.5) * 120;
      this.deaden(b);
    }
    if (p.ball !== null) this.drop(p);
    if (thrower) { thrower.hits++; this.addSp(thrower, DODGE.spHit); }
    this.addSp(p, DODGE.spHurt);
    const x = p.x, y = p.y;
    this.sendOut(p);
    this.events.push({ type: 'hit', id: p.id, by: thrower ? thrower.id : null, x, y, power: b.power || !!special, special });
    // 催眠枕頭：旁邊的對手睡著
    if (special === 'sleep') {
      const ids = [];
      for (const q of this.inner(p.team)) {
        if (Math.hypot(q.x - x, q.y - y) > DODGE.sleepR) continue;
        q.sleepT = q.stunT = DODGE.sleepTime;
        q.catchT = 0; q.charge = 0;
        q.vx = q.vy = 0;
        ids.push(q.id);
      }
      this.events.push({ type: 'sleep', ids, x, y });
    }
    // 外場的人打中對手：回到內場
    if (thrower && thrower.out && this.state === 'play') this.revive(thrower, 'hit');
  }

  caught(p, b, thrower) {
    const special = b.special;
    this.give(p, b);
    p.catches++;
    p.catchT = 0;
    // 接住必殺球：必殺氣直接集滿
    this.addSp(p, special ? 1 : DODGE.spCatch);
    this.events.push({ type: 'catch', id: p.id, by: thrower ? thrower.id : null, x: p.x, y: p.y, special });
    // 接住內場丟的球：丟的人出局；自己隊上最早出局的外場回內場
    if (thrower && !thrower.out) {
      this.sendOut(thrower);
      this.events.push({ type: 'caughtOut', id: thrower.id, by: p.id, x: thrower.x, y: thrower.y });
    }
    const back = this.outer(p.team).sort((a, c) => a.outAt - c.outAt)[0];
    if (back && this.state === 'play') { p.saves++; this.revive(back, 'catch', p.id); }
  }

  drop(p) {
    const b = this.balls[p.ball];
    b.holder = null; b.live = false;
    b.vx = (this.rand() - 0.5) * 160; b.vy = (this.rand() - 0.5) * 160;
    p.ball = null;
    p.charge = 0;
  }

  sendOut(p) {
    if (p.ball !== null) this.drop(p);
    p.out = true;
    p.outs++;
    p.outAt = ++this.outSeq;
    p.catchT = 0;
    // 走到外場最近的位置（瞬間移過去，免得穿越對方場地太久）
    const boxes = outerBoxes(p.team);
    const sx = p.team === 'red' ? COURT.r + 60 : COURT.l - 60;
    p.x = sx; p.y = clamp(p.y, GYM.t + 40, GYM.b - 40);
    clampToBoxes(p, boxes);
  }

  revive(p, how, by = null) {
    p.out = false;
    p.revives++;
    if (p.ball !== null) this.drop(p);
    const s = startSpot(p.team, p.slot);
    p.x = p.team === 'red' ? COURT.l + 70 : COURT.r - 70;
    p.y = clamp(s.y, COURT.t + 60, COURT.b - 60);
    p.vx = p.vy = 0;
    p.stunT = 0.3;
    this.keepIn(p);
    this.events.push({ type: 'revive', id: p.id, how, by, x: p.x, y: p.y });
  }

  // 地上的球：誰先碰到誰撿（手上已經有球的不能再撿）
  pickups(b) {
    if (b.holder !== null) return;
    let best = null, bd = Infinity;
    for (const p of this.players) {
      if (p.ball !== null || p.stunT > 0) continue;
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d < DODGE.pr + DODGE.br + DODGE.reach && d < bd) { bd = d; best = p; }
    }
    if (best) {
      this.give(best, b);
      this.events.push({ type: 'pick', id: best.id, x: b.x, y: b.y });
    }
  }

  results() {
    const w = this.winner();
    const rows = this.players.map((p) => ({
      id: p.id, name: p.name, color: p.color, chara: p.chara, bot: p.bot, team: p.team,
      hits: p.hits, catches: p.catches, outs: p.outs, saves: p.saves, specials: p.specials,
      place: !w || p.team === w ? 1 : 2, red: this.wins.red, blue: this.wins.blue,
    }));
    return rows.sort((a, b) => a.place - b.place || (b.hits + b.catches * 2) - (a.hits + a.catches * 2) || a.outs - b.outs);
  }

  winner() {
    return this.wins.red === this.wins.blue ? null : this.wins.red > this.wins.blue ? 'red' : 'blue';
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
// 拿到球：走到前面一點、瞄準最近的對手丟（偶爾蓄力）；
// 沒球：去撿自己這邊的球；有球朝自己飛來時，看反應決定閃開還是擺架式接；
// 不然就遠離拿著球的對手。外場的人在外圍撿球、從後面偷襲。
export function dodgeBot(m, p, dt) {
  const br = (p.brain = p.brain || {
    skill: 0.45 + m.rand() * 0.5, hold: 0, strafe: m.rand() < 0.5 ? 1 : -1, strafeT: 0, wantCharge: 0, jitter: m.rand() * Math.PI * 2, release: false, catchPress: false,
    wander: { x: p.x, y: p.y, t: 0 },
  });
  if (br.err === undefined) br.err = 0.07 + (1 - br.skill) * 0.2;
  const out = { mx: 0, my: 0, k: 0, d: 0 };
  const go = (tx, ty, slow = 1) => {
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    if (d < 6) return;
    const s = Math.min(1, d / 50) * slow;
    out.mx = (dx / d) * s; out.my = (dy / d) * s;
  };
  if (br.catchPress) { br.catchPress = false; }
  const foeTeam = other(p.team);
  const foes = m.inner(foeTeam);
  // 1) 有球朝自己飛來
  if (!p.out && p.ball === null) {
    for (const b of m.balls) {
      if (!b.live || b.team === p.team) continue;
      const rx = p.x - b.x, ry = p.y - b.y;
      const sp2 = b.vx * b.vx + b.vy * b.vy;
      const t = (rx * b.vx + ry * b.vy) / (sp2 || 1);
      if (t < 0 || t > 0.75) continue;
      const cx = b.x + b.vx * t - p.x, cy = b.y + b.vy * t - p.y;
      const miss = Math.hypot(cx, cy);
      if (miss > DODGE.pr + DODGE.br + 14) continue;
      if (br.decide === undefined || br.decideBall !== b.id + ':' + b.by) {
        br.decideBall = b.id + ':' + b.by;
        // 會不會接：技術好的比較敢接；蓄滿的球比較少接
        br.decide = m.rand() < br.skill * (b.power ? 0.38 : 0.55) ? 'catch' : m.rand() < 0.5 + br.skill * 0.45 ? 'dodge' : 'none';
        br.react = 0.08 + (1 - br.skill) * 0.22 + m.rand() * 0.1;
      }
      br.react -= dt;
      if (br.react > 0) break;
      if (br.decide === 'catch' && t < 0.16 && p.catchCd <= 0) { out.d = 1; br.catchPress = true; return out; }
      if (br.decide === 'dodge') {
        // 往垂直球路的方向閃
        const sp = Math.sqrt(sp2) || 1;
        let nx = -b.vy / sp, ny = b.vx / sp;
        if (nx * -cx + ny * -cy < 0) { nx = -nx; ny = -ny; }
        out.mx = nx; out.my = ny;
        return out;
      }
      break;
    }
  }
  // 2) 拿著球：瞄準、丟
  if (p.ball !== null) {
    br.hold += dt;
    if (br.release) { br.release = false; br.hold = 0; br.wait = undefined; return out; }
    // 必殺氣滿了一定蓄滿力（丟必殺球）
    if (p.sp >= 1) br.wantCharge = DODGE.chargeTime;
    else if (!br.wantCharge) br.wantCharge = m.rand() < 0.35 * br.skill ? DODGE.chargeTime : 0.01 + m.rand() * 0.25;
    const target = foes.reduce((best, f) => (!best || Math.hypot(f.x - p.x, f.y - p.y) < Math.hypot(best.x - p.x, best.y - p.y) ? f : best), null);
    if (!p.out) {
      // 往中線靠近一點再丟
      const fx = p.team === 'red' ? MID_X - 150 - (1 - br.skill) * 140 : MID_X + 150 + (1 - br.skill) * 140;
      go(fx, target ? clamp(target.y, COURT.t + 60, COURT.b - 60) : MID_Y, 0.8);
    } else if (target) {
      go(target.x + (p.team === 'red' ? 80 : -80), target.y, 0.5);
    }
    if (br.wait === undefined) br.wait = 0.7 + (1 - br.skill) * 0.8 + m.rand() * 0.7;
    const ready = br.hold > br.wait;
    if (ready && target) {
      const a = Math.atan2(target.y - p.y, target.x - p.x);
      out.mx = Math.cos(a) * 0.5; out.my = Math.sin(a) * 0.5;
      out.k = 1;
      if (p.charge >= br.wantCharge) { out.k = 0; br.release = true; br.wantCharge = 0; }
    }
    return out;
  }
  br.hold = 0;
  // 3) 撿球：選自己區域內、離自己最近，而且隊友沒有更近的球
  const myBox = p.out ? outerBoxes(p.team) : [innerBox(p.team)];
  const reachable = (b) => myBox.some((bx) => b.x >= bx.l - 30 && b.x <= bx.r + 30 && b.y >= bx.t - 30 && b.y <= bx.b + 30);
  const mates = m.players.filter((q) => q.team === p.team && q !== p && q.ball === null && q.out === p.out);
  let target = null, td = Infinity;
  for (const b of m.balls) {
    if (b.holder !== null || b.live || !reachable(b)) continue;
    const d = Math.hypot(b.x - p.x, b.y - p.y);
    const closerMate = mates.some((q) => Math.hypot(b.x - q.x, b.y - q.y) < d - 20);
    if (!closerMate && d < td) { td = d; target = b; }
  }
  if (target) { go(target.x, target.y); return out; }
  // 4) 沒事做：遠離拿球的對手，在自己區域裡晃
  if (!p.out) {
    const threats = m.players.filter((q) => q.team === foeTeam && q.ball !== null);
    const box = innerBox(p.team);
    let tx = p.team === 'red' ? box.l + (box.r - box.l) * 0.3 : box.r - (box.r - box.l) * 0.3;
    let ty = MID_Y + Math.sin(m.clock * 0.7 + br.jitter) * 180;
    let near = null, nd = Infinity;
    for (const q of threats) {
      const d = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      if (d < nd) { nd = d; near = q; }
      if (d < 520) { tx += ((p.x - q.x) / d) * 160; ty += ((p.y - q.y) / d) * 160; }
    }
    go(clamp(tx, box.l, box.r), clamp(ty, box.t, box.b), 0.7);
    // 對手拿著球瞄過來：左右橫移，不要站著當靶
    if (near && nd < 700) {
      br.strafeT -= dt;
      if (br.strafeT <= 0 || p.y < box.t + 30 || p.y > box.b - 30) {
        br.strafe = p.y < box.t + 30 ? 1 : p.y > box.b - 30 ? -1 : (m.rand() < 0.6 ? -br.strafe : br.strafe);
        br.strafeT = 0.35 + m.rand() * 0.8;
      }
      const a = Math.atan2(p.y - near.y, p.x - near.x);
      const s = 0.4 + br.skill * 0.6;
      out.mx = out.mx * 0.4 + -Math.sin(a) * br.strafe * s;
      out.my = out.my * 0.4 + Math.cos(a) * br.strafe * s;
    }
  } else {
    // 外場：在對手後面等球
    const bx = p.team === 'red' ? COURT.r + 80 : COURT.l - 80;
    go(bx, MID_Y + Math.sin(m.clock * 0.6 + br.jitter) * 300, 0.6);
  }
  return out;
}
