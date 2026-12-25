import { lvRange } from './botlevel.js';
// 泛舟：每個人坐自己的橡皮艇，一起順著同一條河往下漂。大家在河上的前後位置一樣（都跟著水流走），
// 只能左右移動和跳：手機上只有 ◀ ▶ 和「跳」。
//   岩石：很高，跳不過去，只能左右閃開
//   漂流木、木桶、鱷魚：矮的，可以跳過去（也可以繞開）；整條河橫著的大木頭一定要跳
// 撞到障礙物就翻船出局（卡在石頭上，看著大家漂走）。橡皮艇之間可以互撞，把別人擠去撞石頭。
// 河上漂著星星，吃到加分（有的要跳起來才吃得到）。漂到終點、或全部翻船就結束：
// 撐到終點的人排前面（比星星），翻船的人比漂多遠。
// 主機選難度：水流速度、障礙物多寡、彎道把船往外推的力道都不一樣。
// 純計算、不碰 DOM，主機畫面與 Node 測試共用。所有長度單位是公尺。

export const RIVER = {
  half: 7,              // 河的一半寬（河寬 14 公尺）
  raftHalf: 0.85,       // 橡皮艇的一半寬
  raftLen: 1.2,         // 橡皮艇的一半長
  hitHalf: 0.68,        // 撞障礙物時用的一半寬（邊邊擦到不算，比較不會覺得冤）
};

export const RAFT = {
  countdown: 3,
  accel: 26,            // 按住左右的加速度
  maxSide: 5.5,         // 左右最快多快
  drag: 5,              // 放開按鈕後停下來的快慢
  airSteer: 0.55,       // 跳在空中時左右的操控打折
  jumpH: 1.3,           // 跳多高（公尺）
  jumpDist: 9,          // 跳一次在空中漂多遠：水流越快在空中越短，跳的時機也越要準
  airMin: 0.4, airMax: 1.0,
  jumpCd: 0.12,         // 落水後多久才能再跳
  jumpBuf: 0.15,        // 按跳的那一下會記住多久（快速點一下、或落水前一點點先按，都跳得起來）
  bankBounce: 0.35,     // 撞到岸邊彈回來
  bumpPush: 1.6,        // 兩艘船互撞時額外推開的速度
  rankGap: 3.4,         // 人多時船排成前後幾排（交錯排），排和排之間隔多遠
  view: 170,            // 前面先排好多遠的障礙物
  first: 42,            // 開場第一排障礙物在多遠
  starR: 1.15,          // 吃星星的距離
  endDelay: 1.6,        // 最後一個人翻船後多久結束
};

// 難度：speed 水流速度（公尺／秒）、ramp 漂到終點時快多少、gap 每排障礙物隔多遠、
// length 河多長、drift 彎道把船往外推的力道、mix 各種障礙物的機率
export const LEVELS = [
  {
    id: 'easy', name: '悠閒漂流', desc: '水流慢、障礙少，第一次玩選這個',
    speed: 8, ramp: 0.25, gap: 21, length: 700, drift: 0.05,
    mix: { rock1: 5, rock2: 3, log: 3, barrels: 2, croc: 1, wall: 0, rock3: 0, rockLog: 0 },
  },
  {
    id: 'normal', name: '湍急溪流', desc: '水流變快，開始有整排的大木頭要跳',
    speed: 11, ramp: 0.3, gap: 18, length: 950, drift: 0.08,
    mix: { rock1: 3, rock2: 4, log: 3, barrels: 2, croc: 2, wall: 1, rock3: 1, rockLog: 2 },
  },
  {
    id: 'hard', name: '激流勇進', desc: '又快又密，邊閃邊跳',
    speed: 15, ramp: 0.32, gap: 19, length: 1300, drift: 0.11,
    mix: { rock1: 2, rock2: 4, log: 2, barrels: 2, croc: 2, wall: 2, rock3: 3, rockLog: 3 },
  },
  {
    id: 'insane', name: '地獄激流', desc: '水流超快，眨眼就撞上，撐到終點就是傳說',
    speed: 20, ramp: 0.35, gap: 22, length: 1700, drift: 0.14,
    mix: { rock1: 1, rock2: 3, log: 2, barrels: 2, croc: 2, wall: 2, rock3: 4, rockLog: 4 },
  },
];
export const levelById = (id) => LEVELS.find((l) => l.id === id) || LEVELS[1];

// 障礙物：tall 跳不過；h 是高度（跳得比它高就過得去）
export const OBSTACLES = {
  rock: { name: '岩石', tall: true, h: 9 },
  log: { name: '漂流木', tall: false, h: 0.38 },
  wall: { name: '大木頭', tall: false, h: 0.38 },
  barrel: { name: '木桶', tall: false, h: 0.42 },
  croc: { name: '鱷魚', tall: false, h: 0.32 },
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// 河的彎：河道中心線的左右位置（公尺），用幾個慢慢變化的正弦波疊起來。
// 主機畫面用它畫彎道；規則用它的彎曲程度算「彎道把船往外推」。
export function riverX(z, seed = 0) {
  return 26 * Math.sin(z / 95 + seed) + 14 * Math.sin(z / 47 + seed * 2.3) + 6 * Math.sin(z / 23 + seed * 0.7);
}
// 彎曲程度：中心線的二次微分，換成 -1～1
export function riverBend(z, seed = 0) {
  const c = -(26 / 95 ** 2) * Math.sin(z / 95 + seed) - (14 / 47 ** 2) * Math.sin(z / 47 + seed * 2.3) - (6 / 23 ** 2) * Math.sin(z / 23 + seed * 0.7);
  return clamp(c / 0.0185, -1, 1);
}

export class RaftMatch {
  // entries: [{ id, name, color, chara, bot }]
  constructor(entries, levelId = 'normal', { rand = Math.random, botInput = raftBot } = {}) {
    this.level = levelById(levelId);
    this.rand = rand;
    this.botInput = botInput;
    this.seed = rand() * 100;
    this.state = 'countdown';
    this.time = -RAFT.countdown;
    this.lastCount = RAFT.countdown + 1;
    this.dist = 0;
    this.endT = 0;
    this.events = [];
    this.obstacles = [];
    this.stars = [];
    this.seq = 0;
    this.nextRow = RAFT.first;
    this.prevFree = null;
    this.faster = 0;
    this.bumpCd = new Map();
    // 人多時排成前後交錯的幾排：同一排的人才會左右互撞，不同排可以左右重疊
    const n = entries.length;
    this.ranks = n <= 3 ? 1 : n <= 6 ? 2 : 3;
    const W = RIVER.half - RIVER.raftHalf;
    this.players = entries.map((e, i) => ({
      id: e.id, name: e.name, color: e.color, chara: e.chara, bot: !!e.bot, lv: e.lv,
      rank: i % this.ranks, zo: -(i % this.ranks) * RAFT.rankGap,
      x: n === 1 ? 0 : -W + (2 * W * (i + 0.5)) / n, vx: 0, h: 0, vh: 0, g: 10, jumpCd: 0, jHeld: false, jumpQ: 0,
      out: false, finished: false, crashZ: 0, crashD: 0, crashKind: null, crashX: 0, outAt: 0,
      stars: 0, jumps: 0, hops: 0, closes: 0, bumps: 0,
      input: { l: 0, r: 0, j: 0 }, brain: null,
    }));
    this.fill();
  }

  get length() { return this.level.length; }

  speed() {
    return this.level.speed * (1 + this.level.ramp * clamp(this.dist / this.level.length, 0, 1));
  }

  alive() { return this.players.filter((p) => !p.out); }

  // 這艘船在河上的前後位置（前排的人比後排前面幾公尺）
  zOf(p) { return this.dist + p.zo; }

  setInput(id, inp) {
    const p = this.players.find((q) => q.id === id);
    if (!p) return;
    if (inp.j && !p.input.j) p.jumpQ = RAFT.jumpBuf;
    p.input = { l: inp.l ? 1 : 0, r: inp.r ? 1 : 0, j: inp.j ? 1 : 0 };
  }

  timeLeft() { return Math.max(0, (this.level.length - this.dist) / this.speed()); }

  step(dt) {
    if (this.state === 'done') return;
    this.time += dt;
    if (this.state === 'countdown') {
      const c = Math.ceil(-this.time);
      if (c < this.lastCount && c > 0) { this.lastCount = c; this.events.push({ type: 'count', n: c }); }
      if (this.time >= 0) { this.state = 'run'; this.time = 0; this.events.push({ type: 'go' }); }
      return;
    }
    if (this.state === 'end') {
      this.endT -= dt;
      this.moveObstacles(dt);
      if (this.endT <= 0) this.finish();
      return;
    }
    const v = this.speed();
    this.dist += v * dt;
    this.moveObstacles(dt);
    for (const p of this.players) {
      if (p.out) continue;
      const inp = p.bot ? this.botInput(this, p, dt) : p.input;
      this.movePlayer(p, inp, dt, v);
    }
    this.bumps(dt);
    for (const p of this.players) if (!p.out) this.collide(p);
    this.passObstacles();
    this.grabStars();
    this.fill();
    // 水流變急的提示（三分之一、三分之二）
    const prog = this.dist / this.level.length;
    if (this.faster < 2 && prog >= (this.faster + 1) / 3) { this.faster++; this.events.push({ type: 'faster', n: this.faster }); }
    if (this.dist >= this.level.length) {
      const ids = this.alive().map((p) => p.id);
      for (const p of this.alive()) p.finished = true;
      this.events.push({ type: 'finish', ids });
      this.finish();
      return;
    }
    if (!this.alive().length) { this.state = 'end'; this.endT = RAFT.endDelay; }
  }

  movePlayer(p, inp, dt, v) {
    // 左右：按住加速，放開被水拖慢；跳在空中比較難轉
    const s = (inp.r ? 1 : 0) - (inp.l ? 1 : 0);
    const k = p.h > 0 ? RAFT.airSteer : 1;
    if (s) p.vx += s * RAFT.accel * k * dt;
    else p.vx *= Math.exp(-RAFT.drag * dt);
    // 彎道：水流把船往彎的外側推
    p.vx += -riverBend(this.dist, this.seed) * this.level.drift * v * 2.2 * dt;
    p.vx = clamp(p.vx, -RAFT.maxSide, RAFT.maxSide);
    p.x += p.vx * dt;
    const W = RIVER.half - RIVER.raftHalf;
    if (Math.abs(p.x) > W) {
      const side = Math.sign(p.x);
      p.x = side * W;
      if (p.vx * side > 1.5) this.events.push({ type: 'bank', id: p.id, side, x: p.x });
      if (p.vx * side > 0) p.vx = -p.vx * RAFT.bankBounce;
    }
    // 跳：按下去的那一下才跳（按住不會連跳）
    p.jumpCd = Math.max(0, p.jumpCd - dt);
    const press = (inp.j && !p.jHeld) || p.jumpQ > 0;
    p.jumpQ = Math.max(0, p.jumpQ - dt);
    if (press && p.h <= 0 && p.jumpCd <= 0) {
      p.jumpQ = 0;
      const T = airTime(v);
      p.g = (8 * RAFT.jumpH) / (T * T);
      p.vh = (4 * RAFT.jumpH) / T; p.h = 0.001; p.jumps++;
      this.events.push({ type: 'jump', id: p.id, x: p.x });
    }
    p.jHeld = !!inp.j;
    if (p.h > 0) {
      p.vh -= p.g * dt;
      p.h += p.vh * dt;
      if (p.h <= 0) { p.h = 0; p.vh = 0; p.jumpCd = RAFT.jumpCd; this.events.push({ type: 'land', id: p.id, x: p.x }); }
    }
  }

  // 兩艘船左右碰到：互相推開（跳起來的人從別人頭上過去）
  bumps(dt) {
    for (const [k, t] of this.bumpCd) { if (t - dt <= 0) this.bumpCd.delete(k); else this.bumpCd.set(k, t - dt); }
    const live = this.alive();
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i], b = live[j];
        if (a.rank !== b.rank) continue;
        const dx = b.x - a.x;
        const min = RIVER.raftHalf * 2;
        if (Math.abs(dx) >= min || Math.abs(a.h - b.h) > 0.45) continue;
        const n = dx >= 0 ? 1 : -1;
        // 誰撞誰：往對方衝比較快的那個
        const by = a.vx * n >= -b.vx * n ? a : b;
        const push = (min - Math.abs(dx)) / 2;
        a.x -= n * push; b.x += n * push;
        const rel = (b.vx - a.vx) * n;
        if (rel < 0) {
          const imp = -rel * 0.9;
          a.vx -= n * imp / 2; b.vx += n * imp / 2;
        }
        a.vx -= n * RAFT.bumpPush * 0.5; b.vx += n * RAFT.bumpPush * 0.5;
        const key = a.id < b.id ? a.id + '|' + b.id : b.id + '|' + a.id;
        if (!this.bumpCd.has(key)) {
          this.bumpCd.set(key, 0.35);
          by.bumps++;
          this.events.push({ type: 'bump', a: a.id, b: b.id, by: by.id, x: (a.x + b.x) / 2, p: Math.round(Math.abs(rel) * 10) / 10 });
        }
      }
    }
  }

  // 撞到障礙物：岩石一定翻；矮的障礙物要跳得比它高才過得去
  collide(p) {
    const z = this.zOf(p);
    for (const o of this.obstacles) {
      if (Math.abs(o.z - z) >= o.dz + RIVER.raftLen) continue;
      if (Math.abs(p.x - o.x) >= o.w + RIVER.hitHalf) continue;
      const def = OBSTACLES[o.kind];
      if (!def.tall && p.h >= def.h) continue;
      this.crash(p, o);
      return;
    }
  }

  crash(p, o) {
    p.out = true;
    p.crashZ = this.zOf(p);
    p.crashD = this.dist;
    p.crashX = p.x;
    p.crashKind = o.kind;
    p.outAt = this.time;
    p.vx = 0;
    const left = this.alive().length;
    this.events.push({ type: 'crash', id: p.id, kind: o.kind, x: p.x, z: o.z, left });
    if (left === 1 && this.players.length > 1) this.events.push({ type: 'last', id: this.alive()[0].id });
  }

  // 障礙物過了船的那一刻：擦身而過的「好險」、跳過去的「漂亮」
  passObstacles() {
    for (const o of this.obstacles) {
      if (o.passed || o.z > this.dist - o.dz - RIVER.raftLen) continue;
      const def = OBSTACLES[o.kind];
      o.by = o.by || new Set();
      for (const p of this.alive()) {
        if (o.by.has(p.id) || o.z > this.zOf(p) - o.dz - RIVER.raftLen) continue;
        o.by.add(p.id);
        const gap = Math.abs(p.x - o.x) - o.w - RIVER.hitHalf;
        if (def.tall) {
          if (gap < 0.55) { p.closes++; this.events.push({ type: 'close', id: p.id, x: p.x }); }
        } else if (gap < 0) {
          p.hops++;
          this.events.push({ type: 'hop', id: p.id, x: p.x, kind: o.kind });
        }
      }
      // 最後一排也過了
      if (o.z <= this.dist + (1 - this.ranks) * RAFT.rankGap - o.dz - RIVER.raftLen) o.passed = true;
    }
    this.obstacles = this.obstacles.filter((o) => o.z > this.dist - 40);
  }

  grabStars() {
    for (const s of this.stars) {
      if (s.taken) continue;
      for (const p of this.alive()) {
        if (Math.abs(s.z - this.zOf(p)) > RIVER.raftLen + 0.4) continue;
        if (Math.abs(p.x - s.x) > RAFT.starR) continue;
        if (s.high ? p.h < 0.45 : p.h > 0.7) continue;
        s.taken = true;
        p.stars++;
        this.events.push({ type: 'star', id: p.id, x: s.x, high: s.high, n: p.stars });
        break;
      }
    }
    this.stars = this.stars.filter((s) => s.z > this.dist - 20 && !s.taken);
  }

  // 鱷魚會左右游
  moveObstacles() {
    for (const o of this.obstacles) {
      if (o.kind !== 'croc') continue;
      o.x = clamp(o.x0 + Math.sin(this.time * o.w0 + o.ph) * o.amp, -RIVER.half + o.w, RIVER.half - o.w);
    }
  }

  // ── 排障礙物 ─────────────────────────────────────
  // 一排一排往前排到看得到的地方。每排保證有一個船過得去的空隙（矮的障礙物可以跳），
  // 而且跟上一排的空隙不會隔太遠（來得及划過去）。

  fill() {
    while (this.nextRow < Math.min(this.dist + RAFT.view, this.level.length - 25)) {
      this.addRow(this.nextRow);
      const g = this.level.gap * (0.85 + this.rand() * 0.3);
      // 星星排在兩排障礙物中間
      if (this.rand() < 0.55) this.addStars(this.nextRow + g / 2);
      this.nextRow += g;
    }
  }

  addRow(z) {
    const v = this.level.speed * (1 + this.level.ramp * clamp(z / this.level.length, 0, 1));
    const reach = RAFT.maxSide * (this.level.gap * 0.85 / v) * 0.55;
    for (let tries = 0; tries < 12; tries++) {
      const pat = tries < 10 ? this.pickPattern() : 'barrels';
      const row = this.pattern(pat, z);
      const free = freeSpans(row);
      if (!free.length) continue;
      if (this.prevFree && !reachable(this.prevFree, free, reach)) continue;
      for (const o of row) { o.id = ++this.seq; this.obstacles.push(o); }
      this.prevFree = free;
      return;
    }
    this.prevFree = [[-RIVER.half, RIVER.half]];
  }

  pickPattern() {
    const mix = this.level.mix;
    const total = Object.values(mix).reduce((a, b) => a + b, 0);
    let r = this.rand() * total;
    for (const [k, w] of Object.entries(mix)) { r -= w; if (r < 0) return k; }
    return 'rock1';
  }

  pattern(pat, z) {
    const R = this.rand, W = RIVER.half;
    const rock = (x, r) => ({ kind: 'rock', x, z: z + (R() - 0.5) * 2, w: r, dz: r * 0.75, r });
    const along = (w) => -W + w + R() * (2 * W - 2 * w);
    switch (pat) {
      case 'rock1': { const r = 0.9 + R() * 0.7; return [rock(along(r), r)]; }
      case 'rock2':
      case 'rock3': {
        const n = pat === 'rock2' ? 2 : 3;
        const out = [];
        for (let i = 0; i < n; i++) { const r = 0.8 + R() * 0.6; out.push(rock(along(r), r)); }
        return out;
      }
      case 'log': {
        const w = 2 + R() * 2.2;
        const side = R();
        const x = side < 0.35 ? -W + w : side < 0.7 ? W - w : (R() - 0.5) * 4;
        return [{ kind: 'log', x, z, w, dz: 0.35, tilt: (R() - 0.5) * 0.25 }];
      }
      case 'wall': return [{ kind: 'wall', x: 0, z, w: W, dz: 0.35, tilt: (R() - 0.5) * 0.1 }];
      case 'barrels': {
        const n = 2 + Math.floor(R() * 2);
        const out = [];
        for (let i = 0; i < n; i++) out.push({ kind: 'barrel', x: along(0.55), z: z + (R() - 0.5) * 3, w: 0.55, dz: 0.55, spin: R() * 6 });
        return out;
      }
      case 'croc': {
        const amp = 2 + R() * 2.5;
        const x0 = (R() - 0.5) * (2 * W - 2 * amp - 2.4);
        return [{ kind: 'croc', x: x0, x0, z, w: 1.2, dz: 0.45, amp, w0: 1.3 + R() * 0.8, ph: R() * 6 }];
      }
      case 'rockLog': {
        const r = 0.9 + R() * 0.5;
        const left = R() < 0.5;
        const lw = 1.8 + R() * 1.4;
        return [rock(left ? -W + r + R() * 2 : W - r - R() * 2, r), { kind: 'log', x: left ? W - lw - R() * 1.5 : -W + lw + R() * 1.5, z: z + 6, w: lw, dz: 0.35, tilt: (R() - 0.5) * 0.25 }];
      }
      default: return [];
    }
  }

  addStars(z) {
    const R = this.rand;
    const high = R() < 0.3;
    const n = 1 + Math.floor(R() * 3);
    const x = (R() - 0.5) * (RIVER.half * 2 - 3);
    const dx = (R() - 0.5) * 2.4;
    for (let i = 0; i < n; i++) {
      const sx = clamp(x + dx * i, -RIVER.half + 1, RIVER.half - 1);
      const sz = z + i * 2.2;
      // 星星不要藏在岩石裡
      if (this.obstacles.some((o) => OBSTACLES[o.kind].tall && Math.abs(o.z - sz) < o.dz + 1.5 && Math.abs(o.x - sx) < o.w + 1)) continue;
      this.stars.push({ id: ++this.seq, x: sx, z: sz, high });
    }
  }

  // ── 結果 ─────────────────────────────────────────
  // 撐到終點的排前面（比星星），翻船的比漂多遠，再比星星
  standings() {
    return [...this.players].sort((a, b) => {
      if (a.out !== b.out) return a.out ? 1 : -1;
      if (a.out && Math.abs(a.crashD - b.crashD) > 0.01) return b.crashD - a.crashD;
      if (b.stars !== a.stars) return b.stars - a.stars;
      return 0;
    });
  }

  distOf(p) { return Math.floor(p.out ? p.crashD : Math.min(this.dist, this.level.length)); }

  results() {
    let place = 0, prev = null;
    return this.standings().map((p, i) => {
      const d = this.distOf(p);
      if (!prev || p.out !== prev.out || (p.out && d !== this.distOf(prev)) || p.stars !== prev.stars) place = i + 1;
      prev = p;
      return {
        id: p.id, name: p.name, color: p.color, chara: p.chara, bot: p.bot, place,
        dist: d, stars: p.stars, finished: p.finished, out: p.out, kind: p.crashKind,
        jumps: p.jumps, hops: p.hops, closes: p.closes,
      };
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

// 一排障礙物留下的空隙：船的中心可以待的範圍（矮的障礙物不擋，因為可以跳）
export function freeSpans(row) {
  const W = RIVER.half - RIVER.raftHalf;
  const blocks = row.filter((o) => OBSTACLES[o.kind].tall)
    .map((o) => [o.x - o.w - RIVER.hitHalf - 0.15, o.x + o.w + RIVER.hitHalf + 0.15])
    .sort((a, b) => a[0] - b[0]);
  const out = [];
  let x = -W;
  for (const [a, b] of blocks) {
    if (a - x >= 0.5) out.push([x, Math.min(a, W)]);
    x = Math.max(x, b);
  }
  if (W - x >= 0.5) out.push([x, W]);
  return out.filter(([a, b]) => b - a >= 0.5);
}

// 上一排的每個空隙，都至少能在 reach 公尺內划到這一排的某個空隙
function reachable(prev, next, reach) {
  return prev.every(([a, b]) => next.some(([c, d]) => Math.max(0, c - b, a - d) <= reach));
}

// 水流速度 v 時跳一次在空中多久（秒）
export function airTime(v) { return clamp(RAFT.jumpDist / v, RAFT.airMin, RAFT.airMax); }
// 起跳後多久會比 h 高、多久會掉回 h 以下（秒）
export function airWindow(h, v) {
  const T = airTime(v);
  const k = Math.sqrt(Math.max(0, 1 - h / RAFT.jumpH));
  return [T * (1 - k) / 2, T * (1 + k) / 2];
}

// ── 電腦玩家 ─────────────────────────────────────────
// 看前面一小段：找一個不會撞到岩石、離自己近的位置划過去；矮的障礙物快到了就跳。
// 每台電腦的反應和跳的時機準度不一樣，難度越高越容易出錯。
export function raftBot(m, p, dt = 1 / 60) {
  const b = p.brain || (p.brain = {
    skill: lvRange(p, [[0.15, 0.55], [0.4, 0.8], [0.75, 1]], m.rand), target: p.x, think: 0,
  });
  const v = m.speed();
  const look = v * (1.1 + b.skill * 0.9);
  // 鱷魚會游：算牠 t 秒後在哪
  const xAt = (o, t) => (o.kind === 'croc' ? clamp(o.x0 + Math.sin((m.time + t) * o.w0 + o.ph) * o.amp, -RIVER.half + o.w, RIVER.half - o.w) : o.x);
  b.think -= dt;
  if (b.think <= 0) {
    b.think = 0.16 + (1 - b.skill) * 0.4;
    const z0 = m.zOf(p);
    const ahead = m.obstacles.filter((o) => o.z > z0 - o.dz - RIVER.raftLen && o.z < z0 + look);
    const others = m.alive().filter((q) => q !== p && q.rank === p.rank);
    const W = RIVER.half - RIVER.raftHalf;
    let best = p.x, bestCost = Infinity;
    const sp = RAFT.maxSide * 0.7;
    for (let x = -W; x <= W + 1e-6; x += 0.35) {
      let cost = Math.abs(x - p.x) * 0.5;
      for (const o of ahead) {
        // 往 x 划過去的路上，船和這個障礙物並排的那段時間（t0～t1）船會在哪一段
        const t0 = Math.max(0, (o.z - o.dz - RIVER.raftLen - z0) / v);
        const t1 = Math.max(0, (o.z + o.dz + RIVER.raftLen - z0) / v);
        const near = 1 - clamp(t0 * v / look, 0, 1);
        const a = p.x + clamp(x - p.x, -sp * t0, sp * t0), c = p.x + clamp(x - p.x, -sp * t1, sp * t1);
        const ox = xAt(o, (t0 + t1) / 2), reach = o.w + RIVER.hitHalf;
        const clear = Math.max(ox - reach - Math.max(a, c), Math.min(a, c) - ox - reach);
        // 越近越要緊：遠的之後還來得及閃，近的撞上就完了
        if (OBSTACLES[o.kind].tall) { if (clear < 0.7) cost += (10 + 200 * near * near) * (1 + Math.min(1.5, 0.7 - clear)); }
        else if (clear < 0.3 && o.kind !== 'wall') cost += 2 + 4 * near;
      }
      for (const s of m.stars) if (s.z > z0 && s.z < z0 + look && !s.high && Math.abs(s.x - x) < 0.8) cost -= 1.5;
      for (const q of others) {
        if (Math.abs(q.x - x) < RIVER.raftHalf * 2) cost += 2.5;
        if (q.brain && Math.abs(q.brain.target - x) < RIVER.raftHalf * 2) cost += 1.5;
        // 中間隔著別人的船：過不去
        if ((q.x - p.x) * (q.x - x) < 0 && Math.abs(q.x - p.x) < Math.abs(x - p.x)) cost += 4;
      }
      if (cost < bestCost) { bestCost = cost; best = x; }
    }
    // 偶爾看錯
    b.target = best + (m.rand() - 0.5) * (1 - b.skill) * 2.4;
  }
  const dx = b.target - p.x;
  // 快到了就先放開，用水的阻力停下來
  const stop = (p.vx * p.vx) / (2 * RAFT.accel);
  let l = 0, r = 0;
  if (dx > 0.2 && !(p.vx > 0 && stop > dx)) r = 1;
  else if (dx < -0.2 && !(p.vx < 0 && stop > -dx)) l = 1;
  // 跳：矮的障礙物就在正前方、時機到了
  let j = 0;
  if (p.h <= 0) {
    for (const o of m.obstacles) {
      const def = OBSTACLES[o.kind];
      if (def.tall || o.passed) continue;
      const t = (o.z - o.dz - RIVER.raftLen - m.zOf(p)) / v;
      const mid = Math.max(0, t) + (o.dz + RIVER.raftLen) / v;
      // 有可能擦到就跳（跳不用錢）；會游的鱷魚看牠並排時游到哪
      if (Math.abs(p.x + p.vx * 0.2 - xAt(o, mid)) >= o.w + RIVER.hitHalf + 0.8) continue;
      // 最好的起跳時機：讓「跳得比它高」的那段時間剛好蓋住和它並排的那段
      const [ta, tb] = airWindow(def.h, v);
      const best = (ta + tb - 2 * (o.dz + RIVER.raftLen) / v) / 2;
      const lead = Math.max(0.05, best) + (m.rand() - 0.5) * (1 - b.skill) * 0.7;
      if (t > 0 && t < lead) { j = 1; break; }
    }
    // 高的星星：跳起來吃
    if (!j && b.skill > 0.7) {
      for (const s of m.stars) {
        if (!s.high || Math.abs(s.x - p.x) > 0.9) continue;
        const t = (s.z - m.zOf(p)) / v;
        if (t > 0.18 && t < 0.3) { j = 1; break; }
      }
    }
  }
  return { l, r, j };
}
