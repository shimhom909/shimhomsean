import { byLv } from './botlevel.js';
// 停車場機器人對決：側面的一對一格鬥。六位角色在 B1 停車場拿遙控器，操控研發部做的三種機器人（力量型、敏捷型、特殊型）對打。
// 搖桿左右走、往上跳、往下蹲，往後拉（背對對手的方向）＝防禦；按鈕：拳、腳、技（角色招式）、必殺（集滿一格氣才能用）。
//   往前＋拳（貼身）＝摔；往前＋腳＝重踢；蹲＋拳＝蹲拳；蹲＋腳＝掃腿（要蹲著擋）；跳起來按拳／腳＝跳擊（要站著擋）
//   搖桿往前快推兩下＝衝刺，往後兩下＝後跳（一開始打不到）
//   技：離很近＝近身招、離很遠＝遠程攻擊；↓＋技＝第二招
//   拳、腳打中或被擋時可以馬上接「技」或「必殺」（連段）
// 一場比賽打三戰兩勝（或一局決勝），每局限時；人多時用淘汰賽（抽籤一路打到冠軍）或擂台賽（贏的留下）。
// 純計算、不碰 DOM，主機畫面與 Node 測試共用。時間用「格」（1/60 秒）算。

export const FPS = 60;
export const VIEW_W = 1600;
export const VIEW_H = 900;
export const STAGE_W = 2200;          // 場地比畫面寬，鏡頭跟著兩台機甲
export const GROUND = 800;            // 地面在畫面上的 y
export const WALL_L = 90;
export const WALL_R = STAGE_W - 90;
export const MAX_SEP = 1200;          // 兩台最多離多遠（才不會跑出畫面）

export const FIGHT = {
  hp: 100,
  walk: 300, back: 235,
  jumpV: 1620, jumpG: 3850, gravity: 3500, jumpX: 380,   // 跳躍：最高約 340（力量型低一點、敏捷型高一點），滯空約 0.84 秒；被打飛用 gravity
  dashV: 780, dashF: 16, backV: 640, backF: 15, backInv: 9, tapGap: 13,
  friction: 2800,
  bodyW: 112, standH: 300, crouchH: 190, airH: 250,
  throwRange: 175, throwDmg: 13,
  buffer: 8,                // 按鈕在幾格內還算數（硬直中先按，一能動就出招）
  rangedDist: 430,          // 離對手這麼遠時，技自動變成遠程攻擊
  gaugeMax: 200, superCost: 100,
  scale: 0.86, scaleMin: 0.42,      // 連段越後面傷害越低
  chip: 0.22,               // 擋必殺、招式也會掉一點血
  downF: 42, getupF: 22,
  wakeMash: 9,              // 睡著時每按一下早醒幾格
  introF: 110, koF: 200, timeupF: 150, endF: 170, drawF: 130,
  timeOptions: [60, 99],
  roundOptions: [2, 1],     // 先拿幾局：三戰兩勝、一局決勝
  vsF: 170,                 // 每場開始前的 VS 畫面（淘汰賽／擂台賽）
};

// ── 招式 ─────────────────────────────────────────────
// hits：打擊判定。from～to 是第幾格有判定；hb＝[往前 x0, 高 y0, 往前 x1, 高 y1]（以機甲中心、腳底為原點；空中招式以目前高度為原點）
//   h：high/mid 站蹲都能擋、low 要蹲著擋、over 要站著擋；hs／bs：被打中／被擋下的硬直；push：退多遠；stop：打中時停頓幾格
//   kd：打倒（vx 往後飛、vy 往上飛、wall 撞牆彈回）；chip：被擋也掉血；juggle：打得到倒地中的人；g：打中加多少氣
// cancel：打中或被擋時，這段時間內可以接哪些按鍵（p＝再一下拳、s＝技、x＝必殺）
const N = {
  jab: { name: '拳', len: 15, hits: [{ from: 4, to: 6, hb: [30, 175, 150, 238], dmg: 5, h: 'high', hs: 14, bs: 10, push: 55, stop: 6, g: 5 }], cancel: { from: 4, to: 12, into: 'psx' } },
  kick: { name: '腳', len: 25, hits: [{ from: 7, to: 10, hb: [30, 95, 188, 178], dmg: 9, h: 'mid', hs: 18, bs: 13, push: 80, stop: 8, g: 8 }], cancel: { from: 7, to: 15, into: 'sx' } },
  heavy: { name: '重踢', len: 32, hits: [{ from: 12, to: 16, hb: [40, 140, 210, 245], dmg: 13, h: 'mid', hs: 22, bs: 15, push: 120, stop: 10, g: 11 }], vx: [{ from: 3, to: 12, v: 240 }], cancel: { from: 12, to: 20, into: 'sx' } },
  cjab: { name: '蹲拳', len: 14, crouch: true, hits: [{ from: 4, to: 6, hb: [30, 60, 145, 122], dmg: 4, h: 'mid', hs: 12, bs: 9, push: 45, stop: 5, g: 4 }], cancel: { from: 4, to: 11, into: 'psx' } },
  sweep: { name: '掃腿', len: 36, crouch: true, hits: [{ from: 9, to: 12, hb: [30, 0, 210, 50], dmg: 9, h: 'low', kd: { vx: 140, vy: 320 }, bs: 14, push: 60, stop: 8, g: 9 }], cancel: { from: 9, to: 16, into: 'x' } },
  jP: { name: '跳拳', len: 40, air: true, hits: [{ from: 5, to: 12, hb: [10, 30, 132, 150], dmg: 7, h: 'over', hs: 16, bs: 11, push: 50, stop: 7, g: 6 }] },
  jK: { name: '跳踢', len: 40, air: true, hits: [{ from: 6, to: 15, hb: [0, -15, 152, 92], dmg: 9, h: 'over', hs: 18, bs: 12, push: 60, stop: 8, g: 8 }] },
  throwWhiff: { name: '摔', len: 26, throwAt: 3 },
};

// 三種機器人（六個角色當駕駛，每個人自己挑機體）：數值＋招式＋必殺技
//   pow 傷害倍率、reach 攻擊距離倍率、spd 走路速度倍率、jump 跳躍倍率、hp 血量、hover 浮在空中多高（畫的時候）
//   special：技（近身的招）、ranged：技（離很遠時自動變成遠程攻擊）、special2：↓＋技、super：必殺（要一格氣）
//   anim：用哪段動畫（js/mech-anims.js）
//   ai：電腦怎麼用招 range 喜歡站多遠、anti 對空用哪招、zoner 遠距離丟飛行道具
const kunai = (f, dmg, extra = {}) => ({ f, proj: { kind: 'kunai', vx: 1450, y: 160, w: 56, h: 22, dmg, hs: 15, bs: 8, push: 26, life: 40, chip: true, g: 0, ...extra } });
export const ROBOTS = {
  tank: {
    id: 'tank', mech: '重裝課長 BULL-01', type: '力量型', style: '力量型・重拳', hp: 108, pow: 1.0, reach: 1.02, spd: 0.84, jump: 0.92,
    desc: '血厚拳重，招式帶霸體（被打也不會停），近身一拳翻盤',
    ai: { range: 200, anti: 's', zoner: false },
    ranged: { id: 'rocket', name: '火箭鐵拳', anim: 'ranged', desc: '把拳頭當火箭射出去（離很遠時按技）', len: 50, shots: [{ f: 19, proj: { kind: 'fist', vx: 860, y: 170, w: 96, h: 72, dmg: 9, hs: 22, bs: 15, push: 110, life: 80, chip: true, kd: { vx: 380, vy: 520 }, g: 8 } }] },
    special: { id: 'quake', name: '震地重拳', anim: 'atk1', desc: '舉拳往地上砸，把人震飛', len: 46, hits: [{ from: 16, to: 20, hb: [20, 0, 250, 300], dmg: 12, h: 'mid', kd: { vx: 380, vy: 950 }, bs: 16, push: 120, stop: 12, chip: true, g: 10 }] },
    special2: { id: 'burst', name: '爆裂裝甲', anim: 'atk2', desc: '裝甲爆開震退四周，出招時被打不會停', len: 50, armor: [4, 14], hits: [{ from: 17, to: 22, hb: [-215, 0, 235, 330], dmg: 9, h: 'mid', kd: { vx: 520, vy: 700 }, bs: 16, push: 120, stop: 12, chip: true, g: 9 }] },
    super: {
      id: 'volcano', name: '火山爆擊', anim: 'super', desc: '雙拳起火、原地噴發，蓄力時打不倒', len: 76, armor: [0, 26],
      hits: [
        { from: 27, to: 31, hb: [-340, 0, 340, 430], dmg: 12, h: 'mid', hs: 34, bs: 14, push: 30, stop: 10, chip: true, juggle: true, g: 0 },
        { from: 39, to: 43, hb: [-340, 0, 340, 430], dmg: 8, h: 'mid', hs: 30, bs: 12, push: 30, stop: 8, chip: true, juggle: true, g: 0 },
        { from: 50, to: 55, hb: [-340, 0, 340, 430], dmg: 14, h: 'mid', kd: { vx: 1300, vy: 900, wall: true }, bs: 20, push: 160, stop: 18, chip: true, juggle: true, g: 0 },
      ],
    },
  },
  ninja: {
    id: 'ninja', mech: '影子特助 NIN-7', type: '敏捷型', style: '敏捷型・雙刀', hp: 96, pow: 0.95, reach: 0.98, spd: 1.16, jump: 1.08,
    desc: '跑得快跳得高，衝刺連斬、升空斬對空，一套接一套',
    ai: { range: 160, anti: 's2', zoner: false },
    ranged: { id: 'fan', name: '苦無連射', anim: 'ranged', desc: '一口氣丟出三支苦無（離很遠時按技）', len: 40, shots: [12, 15, 18].map((f) => kunai(f, 3, { hs: 14, g: 3 })) },
    special: {
      id: 'flash', name: '雷光斬', anim: 'atk1', desc: '帶電衝過去連斬四刀', len: 44, vx: [{ from: 5, to: 22, v: 680 }],
      hits: [8, 13, 18].map((f) => ({ from: f, to: f + 2, hb: [20, 100, 165, 260], dmg: 3.5, h: 'mid', hs: 16, bs: 10, push: 20, stop: 4, chip: true, g: 4 }))
        .concat([{ from: 23, to: 26, hb: [20, 100, 185, 265], dmg: 6, h: 'mid', kd: { vx: 420, vy: 520 }, bs: 14, push: 90, stop: 10, chip: true, g: 6 }]),
    },
    special2: {
      id: 'swallow', name: '飛燕斬', anim: 'atk2', desc: '往上翻身一刀（對空），再丟一支苦無', len: 46, inv: [0, 7],
      hits: [{ from: 7, to: 13, hb: [10, 60, 195, 345], dmg: 9, h: 'mid', kd: { vx: 300, vy: 900 }, bs: 15, push: 80, stop: 10, chip: true, juggle: true, g: 9 }],
      shots: [kunai(22, 4, { hs: 14, g: 4 })],
    },
    super: {
      id: 'blades', name: '千刃旋風', anim: 'super', desc: '刀刃捲成旋風，再射出一整排苦無', len: 86, inv: [0, 12],
      hits: [14, 20, 26, 32, 38].map((f) => ({ from: f, to: f + 3, hb: [-200, 0, 240, 330], dmg: 3.2, h: 'mid', hs: 22, bs: 8, push: 16, stop: 4, chip: true, juggle: true, g: 0 })),
      shots: Array.from({ length: 8 }, (_, i) => kunai(44 + i * 4, 2.4, { juggle: true, kd: i === 7 ? { vx: 500, vy: 600 } : null })),
    },
  },
  volt: {
    id: 'volt', mech: '雷電經理 VOLT-3', type: '特殊型', style: '特殊型・電擊', hp: 100, pow: 1, reach: 1, spd: 0.98, jump: 1, hover: 34,
    desc: '浮在空中放電，遠距離落雷砲、雷射，必殺打中會麻痺',
    ai: { range: 520, anti: 'k', zoner: true },
    ranged: { id: 'bolt', name: '落雷砲', anim: 'ranged', desc: '往前發射一團雷電（離很遠時按技）', len: 36, shots: [{ f: 13, proj: { kind: 'bolt', vx: 820, y: 150, w: 92, h: 64, dmg: 9, hs: 18, bs: 13, push: 70, life: 90, chip: true, g: 7 } }] },
    special: {
      id: 'zap', name: '雷擊', anim: 'atk1', desc: '往前下方放出一道電流，連電兩下', len: 40,
      hits: [{ from: 11, to: 14, hb: [40, 0, 290, 230], dmg: 5, h: 'mid', hs: 20, bs: 11, push: 30, stop: 6, chip: true, g: 5 },
        { from: 18, to: 21, hb: [40, 0, 300, 230], dmg: 6, h: 'mid', kd: { vx: 400, vy: 560 }, bs: 13, push: 90, stop: 9, chip: true, g: 6 }],
    },
    special2: {
      id: 'laser', name: '極光雷射', anim: 'atk2', desc: '射出一道很長的雷射（蹲下躲得掉）', len: 54,
      hits: [16, 21, 26, 31].map((f, i) => ({ from: f, to: f + 2, hb: [70, 196, 1000, 262], dmg: 2.6, h: 'high', hs: 16, bs: 9, push: 18, stop: 3, chip: true, g: 3, kd: i === 3 ? { vx: 360, vy: 520 } : null })),
    },
    super: {
      id: 'storm', name: '雷暴旋風', anim: 'super', desc: '捲起電流旋風，再丟出雷暴球：打中就麻痺（狂按按鈕早點恢復）', len: 60, inv: [0, 12],
      hits: [12, 20, 28].map((f) => ({ from: f, to: f + 3, hb: [-220, 0, 220, 320], dmg: 4, h: 'mid', hs: 24, bs: 10, push: 20, stop: 5, chip: true, juggle: true, g: 0 })),
      shots: [{ f: 36, proj: { kind: 'storm', vx: 950, y: 175, w: 130, h: 120, dmg: 10, sleep: 150, bs: 20, push: 60, life: 120, chip: true, g: 0 } }],
    },
  },
};
export const ROBOT_IDS = Object.keys(ROBOTS);
// 沒選機體時，每個角色預設開哪一台
export const DEFAULT_ROBOT = { cat: 'volt', dog: 'ninja', rabbit: 'tank', capybara: 'tank', raccoon: 'volt', alpaca: 'ninja' };
export const robotById = (id) => ROBOTS[id] || null;
// 外型顏色：每台三種（顏色本身在 mech-paint.js；這裡只管編號）
export const PAINT_COUNT = 6;     // 每台六種塗裝（黑白紅黃藍綠，第一種是原廠色）
export const paintIdx = (v) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= 0 && n < PAINT_COUNT ? n : 0; };
export const robotFor = (e) => ROBOTS[e && e.mech] || ROBOTS[DEFAULT_ROBOT[e && e.chara]] || ROBOTS.tank;

// 場地（每個場地只有背景不同，規則一樣）；第一個是公司的 B1 地下停車場
export const STAGES = [
  { id: 'garage', name: 'B1 地下停車場', desc: '下班後的地下停車場，大家站在車子旁邊拿遙控器，操控研發部的機器人對決' },
  { id: 'roof', name: '頂樓停機坪', desc: '把遙控機器人搬上頂樓，夕陽下的停機坪，背景是整片城市天際線' },
  { id: 'dock', name: '夜港貨櫃場', desc: '貨櫃堆成的港口，探照燈和吊車，海面映著燈光' },
];
export const stageById = (id) => STAGES.find((s) => s.id === id) || STAGES[0];

export const MODES = [
  { id: 'cup', name: '淘汰賽', desc: '抽籤一對一，贏的晉級，一路打到冠軍' },
  { id: 'king', name: '擂台賽', desc: '贏的留在台上，輸的排到最後；打完固定場數，贏最多場的是擂台王' },
];

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sgn = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
const NEUTRAL = new Set(['idle', 'walk', 'crouch']);
const speedFrom = (d) => Math.sqrt(2 * FIGHT.friction * Math.max(0, d));
const overlap = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

// 打擊判定換成場地座標（x0 < x1、y0 < y1，y 是離地高度）
function worldBox(f, hb, baseY) {
  const xa = f.x + hb[0] * f.dir, xb = f.x + hb[2] * f.dir;
  return [Math.min(xa, xb), baseY + hb[1], Math.max(xa, xb), baseY + hb[3]];
}

// ── 一場比賽（兩個人，打好幾局）────────────────────────
export class Fight {
  // a、b：{ id, name, color, chara, bot, lv }
  constructor(a, b, { rounds = 2, time = 60, rand = Math.random, botInput = null } = {}) {
    this.rand = rand;
    this.need = rounds === 1 ? 1 : 2;
    this.maxRounds = this.need * 2 + 1;
    this.time = time;
    this.botInput = botInput;
    this.frame = 0;
    this.events = [];
    this.projs = [];
    this.stop = 0;
    this.freeze = 0;
    this.round = 0;
    this.f = [this.makeFighter(a, 0), this.makeFighter(b, 1)];
    // 同款同色對打：第二台自動換下一種顏色，才分得出誰是誰
    if (this.f[0].mech === this.f[1].mech && this.f[0].paint === this.f[1].paint) this.f[1].paint = (this.f[1].paint + 1) % PAINT_COUNT;
    this.acc = 0;
    this.winner = null;
    this.state = 'intro';
    this.startRound();
  }

  makeFighter(e, side) {
    const M = robotFor(e);
    return {
      id: e.id, name: e.name, color: e.color, chara: e.chara, mech: M.id, paint: paintIdx(e.paint), bot: !!e.bot, lv: e.lv, side, M,
      maxHp: M.hp, hp: M.hp, gauge: 0, wins: 0,
      x: 0, y: 0, vx: 0, vy: 0, push: 0, dir: side ? -1 : 1,
      st: 'intro', t: 0, m: null, mf: 0, used: null, connected: false, airUsed: false,
      combo: 0, comboDmg: 0, scaleN: 0, inv: 0, armorUsed: false, sleep: 0, wall: false, hitstun: 0,
      input: { x: 0, y: 0 }, presses: [], prevX: 0, tapF: -99, tapDir: 0, brain: { next: 0, hold: { x: 0, y: 0 }, blockF: 0 },
      st0: null, flash: 0,
      stats: { dmg: 0, hits: 0, maxCombo: 0, supers: 0, specials: 0, blocks: 0, throws: 0, perfects: 0, rounds: 0, sleeps: 0 },
    };
  }

  other(f) { return f === this.f[0] ? this.f[1] : this.f[0]; }
  byId(id) { return this.f.find((x) => x.id === id) || null; }

  startRound() {
    this.round++;
    this.state = 'intro';
    this.pt = 0;
    this.left = this.time * FPS;
    this.projs = [];
    this.stop = this.freeze = 0;
    const mid = STAGE_W / 2;
    for (const f of this.f) {
      f.hp = f.maxHp;
      f.x = mid + (f.side ? 300 : -300);
      f.y = 0; f.vx = f.vy = f.push = 0;
      f.dir = f.side ? -1 : 1;
      f.st = 'intro'; f.t = 0; f.m = null; f.mf = 0;
      f.combo = 0; f.comboDmg = 0; f.scaleN = 0; f.inv = 0; f.sleep = 0; f.wall = false; f.presses = [];
      f.hitRound = 0;
    }
    const final = this.f[0].wins === this.need - 1 && this.f[1].wins === this.need - 1;
    this.events.push({ type: 'round', n: this.round, final });
  }

  // 手機的搖桿：x 往右為正、y 往上為正（-1 蹲）
  setInput(id, inp) {
    const f = this.byId(id);
    if (!f) return;
    f.input.x = clamp(Math.round(inp.x || 0), -1, 1);
    f.input.y = clamp(Math.round(inp.y || 0), -1, 1);
  }
  // 按鈕：p 拳、k 腳、s 技、x 必殺
  press(id, b) {
    const f = this.byId(id);
    if (!f || !'pksx'.includes(b) || b.length !== 1) return;
    if (f.st === 'sleep') { f.sleep = Math.max(0, f.sleep - FIGHT.wakeMash); return; }
    f.presses.push({ b, f: this.frame });
    if (f.presses.length > 4) f.presses.shift();
  }

  step(dt) {
    if (this.state === 'done') return;
    this.acc += dt;
    while (this.acc >= 1 / FPS - 1e-9 && this.state !== 'done') {
      this.acc -= 1 / FPS;
      this.tick();
    }
  }

  tick() {
    this.frame++;
    this.pt++;
    if (this.freeze > 0) { this.freeze--; return; }
    if (this.stop > 0) { this.stop--; for (const f of this.f) if (f.flash > 0) f.flash--; return; }
    const S = this.state;
    if (S === 'intro') {
      if (this.pt >= FIGHT.introF) {
        this.state = 'fight';
        this.pt = 0;
        for (const f of this.f) { f.st = 'idle'; f.t = 0; }
        this.events.push({ type: 'fight' });
      }
    } else if (S === 'fight') {
      this.left--;
      if (this.left <= 0) this.timeUp();
    }
    // 電腦
    if (this.state === 'fight' && this.botInput) {
      for (const f of this.f) if (f.bot) this.botInput(this, f, f.brain, this.rand);
    }
    for (const f of this.f) this.tickFighter(f, this.other(f));
    this.tickProjs();
    this.collide();
    for (const f of this.f) this.checkHits(f, this.other(f));
    for (const f of this.f) {
      f.presses = f.presses.filter((p) => this.frame - p.f <= FIGHT.buffer);
      if (f.flash > 0) f.flash--;
    }
    if (S === 'ko' || S === 'timeup' || S === 'draw') {
      // 贏的那台落地站好就擺勝利姿勢
      const w = this.roundWinner;
      if (this.pt >= 80 && w && w.hp > 0 && NEUTRAL.has(w.st)) { w.st = 'win'; w.t = 0; w.m = null; }
      const len = S === 'ko' ? FIGHT.koF : S === 'timeup' ? FIGHT.timeupF : FIGHT.drawF;
      if (this.pt >= len) this.endRound();
    } else if (S === 'end') {
      if (this.pt >= FIGHT.endF) { this.state = 'done'; this.events.push({ type: 'done', winner: this.winner.id }); }
    }
  }

  // ── 單台機甲的一格 ──
  take(f, set) {
    const i = f.presses.findIndex((p) => set.includes(p.b));
    if (i < 0) return null;
    return f.presses.splice(i, 1)[0].b;
  }

  canAct() { return this.state === 'fight'; }

  startMove(f, m, kind = 'normal') {
    f.m = m; f.mf = 0; f.used = new Set(); f.connected = false; f.armorUsed = false;
    f.mkind = kind;
    f.st = m.air ? 'jump' : 'attack';
    f.t = 0;
    if (!m.air) f.vx = 0;
    if (kind === 'special') { f.stats.specials++; this.events.push({ type: 'special', id: f.id, move: m.id, name: m.name, mech: f.mech, x: f.x }); }
    if (kind === 'super') {
      f.gauge -= FIGHT.superCost;
      f.stats.supers++;
      this.freeze = 40;
      this.events.push({ type: 'super', id: f.id, move: m.id, name: m.name, chara: f.chara, mech: f.mech, x: f.x, y: 200 });
    }
  }

  // 技（↓＋技）：會丟飛行道具的招，同時只能有一顆自己的飛行道具
  specialFor(f) {
    if (f.input.y < 0 && f.M.special2) return f.M.special2;
    const o = this.other(f);
    if (f.M.ranged && Math.abs(o.x - f.x) >= FIGHT.rangedDist) return f.M.ranged;
    return f.M.special;
  }
  canSpecial(f, m = f.M.special) {
    return !(m.shots && this.projs.some((p) => p.owner === f.id && !p.dead));
  }

  tryButtons(f, o, onGround) {
    if (!this.canAct()) return false;
    const fwd = f.input.x * f.dir > 0, down = f.input.y < 0;
    const b = this.take(f, 'xspk');
    if (!b) return false;
    if (b === 'x') {
      if (f.gauge >= FIGHT.superCost && onGround) { this.startMove(f, f.M.super, 'super'); return true; }
      return false;
    }
    if (b === 's') {
      const sp = this.specialFor(f);
      if (onGround && this.canSpecial(f, sp)) { this.startMove(f, sp, 'special'); return true; }
      return false;
    }
    if (!onGround) {
      if (f.airUsed) return false;
      f.airUsed = true;
      f.m = b === 'p' ? N.jP : N.jK; f.mf = 0; f.used = new Set(); f.connected = false; f.mkind = 'normal';
      return true;
    }
    if (b === 'p') {
      if (fwd && Math.abs(o.x - f.x) <= FIGHT.throwRange && this.throwable(o)) { this.doThrow(f, o); return true; }
      this.startMove(f, down ? N.cjab : N.jab);
      return true;
    }
    this.startMove(f, down ? N.sweep : fwd ? N.heavy : N.kick);
    return true;
  }

  throwable(o) {
    return o.y === 0 && NEUTRAL.has(o.st) && o.inv <= 0 && o.st !== 'getup' && o.hp > 0;
  }

  doThrow(f, o) {
    f.st = 'throw'; f.t = 0; f.m = null; f.vx = 0;
    o.st = 'thrown'; o.t = 0; o.m = null; o.vx = 0; o.push = 0;
    f.stats.throws++;
    this.throwPair = { a: f, v: o };
    this.events.push({ type: 'throw', id: f.id, v: o.id, x: (f.x + o.x) / 2 });
  }

  tickFighter(f, o) {
    f.t++;
    if (f.inv > 0) f.inv--;
    const dt = 1 / FPS;
    const onGround = f.y <= 0 && f.vy <= 0;
    const fwd = f.input.x * f.dir > 0, back = f.input.x * f.dir < 0;
    const down = f.input.y < 0, up = f.input.y > 0;
    // 兩下前／兩下後＝衝刺／後跳
    let tap = 0;
    if (f.input.x !== 0 && f.prevX !== f.input.x) {
      if (f.tapDir === f.input.x && this.frame - f.tapF <= FIGHT.tapGap) tap = f.input.x * f.dir;
      f.tapDir = f.input.x; f.tapF = this.frame;
      if (tap) f.tapF = -99;
    }
    f.prevX = f.input.x;

    switch (f.st) {
      case 'intro': case 'win': case 'lose':
        f.vx = 0;
        break;
      case 'idle': case 'walk': case 'crouch': {
        f.airUsed = false;
        if (this.canAct()) {
          if (o.x !== f.x) f.dir = sgn(o.x - f.x) || f.dir;
          if (this.tryButtons(f, o, true)) break;
          if (up) { f.st = 'jump'; f.t = 0; f.vy = FIGHT.jumpV * f.M.jump; f.vx = f.input.x * FIGHT.jumpX * f.M.spd; f.m = null; this.events.push({ type: 'jump', id: f.id }); break; }
          if (tap > 0) { f.st = 'dash'; f.t = 0; break; }
          if (tap < 0) { f.st = 'backdash'; f.t = 0; f.inv = FIGHT.backInv; f.vy = 380; break; }
          if (down) { f.st = 'crouch'; f.vx = 0; break; }
          if (f.input.x) { f.st = 'walk'; f.vx = (fwd ? FIGHT.walk : -FIGHT.back) * f.M.spd * f.dir; break; }
        }
        f.st = 'idle'; f.vx = 0;
        break;
      }
      case 'dash':
        f.vx = FIGHT.dashV * f.M.spd * f.dir * (1 - f.t / (FIGHT.dashF + 6));
        if (this.tryButtons(f, o, true)) { f.vx *= 0.5; break; }
        if (f.t >= FIGHT.dashF) { f.st = 'idle'; f.t = 0; }
        break;
      case 'backdash':
        f.vx = -FIGHT.backV * f.dir * (1 - f.t / (FIGHT.backF + 4));
        if (f.t >= FIGHT.backF && f.y <= 0) { f.st = 'idle'; f.t = 0; f.vx = 0; }
        break;
      case 'jump':
        if (!f.m) this.tryButtons(f, o, false);
        else this.advanceMove(f, o);
        break;
      case 'attack':
        this.advanceMove(f, o);
        break;
      case 'hitstun': case 'blockstun':
        f.vx = 0;
        if (f.t >= f.hitstun) {
          f.st = down ? 'crouch' : 'idle'; f.t = 0;
          if (f.combo) this.endCombo(f);
        }
        break;
      case 'sleep':
        f.vx = 0;
        f.sleep--;
        if (f.sleep <= 0) { f.st = 'idle'; f.t = 0; this.events.push({ type: 'wake', id: f.id }); if (f.combo) this.endCombo(f); }
        break;
      case 'fall': case 'ko':
        break;
      case 'down':
        f.vx = 0;
        if (f.hp <= 0) break;
        if (f.t >= FIGHT.downF) { f.st = 'getup'; f.t = 0; f.inv = FIGHT.getupF + 4; if (f.combo) this.endCombo(f); }
        break;
      case 'getup':
        f.vx = 0;
        if (f.t >= FIGHT.getupF) { f.st = 'idle'; f.t = 0; }
        break;
      case 'land':
        f.vx = 0;
        if (f.t >= 4) { f.st = 'idle'; f.t = 0; }
        break;
      case 'throw': {
        f.vx = 0;
        const v = o;
        if (v.st === 'thrown') {
          // 把對手抓起來往後摔
          const k = Math.min(1, f.t / 24);
          v.x = f.x + f.dir * (120 - 240 * k);
          v.y = Math.sin(k * Math.PI) * 150;
          if (f.t === 24) {
            v.dir = -f.dir;
            this.applyDamage(f, v, FIGHT.throwDmg * f.M.pow, { kd: { vx: 380, vy: 520 }, stop: 10, g: 10 }, { kind: 'throw', x: v.x, y: 120, dirOut: -f.dir });
          }
        }
        if (f.t >= 34) { f.st = 'idle'; f.t = 0; }
        break;
      }
      case 'thrown':
        if (o.st !== 'throw' && f.st === 'thrown') { f.st = 'idle'; f.t = 0; f.y = 0; }
        break;
      default: break;
    }

    // 移動
    if (f.st === 'thrown') return;
    const air = f.st === 'jump' || f.st === 'fall' || f.st === 'ko' || f.st === 'backdash' || f.y > 0;
    if (air) {
      f.vy -= (f.st === 'jump' ? FIGHT.jumpG : FIGHT.gravity) * dt;
      f.y += f.vy * dt;
      if (f.y <= 0) {
        f.y = 0; f.vy = 0;
        if (f.st === 'jump') { f.st = 'land'; f.t = 0; f.m = null; f.vx = 0; }
        else if (f.st === 'fall' || f.st === 'ko') {
          f.st = 'down'; f.t = 0; f.vx = 0; f.wall = false;
          this.events.push({ type: 'land', id: f.id, x: f.x, hard: f.hp <= 0 });
        }
      }
    }
    f.x += (f.vx + f.push) * dt;
    if (f.push) {
      const p = Math.abs(f.push) - FIGHT.friction * dt;
      f.push = p <= 0 ? 0 : p * sgn(f.push);
    }
    // 牆
    if (f.x < WALL_L || f.x > WALL_R) {
      const side = f.x < WALL_L ? -1 : 1;
      f.x = clamp(f.x, WALL_L, WALL_R);
      if (f.wall && (f.st === 'fall' || f.st === 'ko')) {
        // 火山爆擊：撞到牆彈回來
        f.wall = false;
        f.vx = -f.vx * 0.35;
        f.vy = Math.max(f.vy, 520);
        this.events.push({ type: 'wall', id: f.id, x: f.x, y: f.y + 150, side });
      } else if (f.st === 'fall' || f.st === 'ko') f.vx = 0;
      f.push = 0;
    }
  }

  advanceMove(f, o) {
    const m = f.m;
    f.mf++;
    const mf = f.mf;
    if (m.vx) {
      let v = 0;
      for (const s of m.vx) if (mf >= s.from && mf <= s.to) v = s.v;
      f.vx = v * f.M.spd * f.dir;
    } else if (!m.air) f.vx = 0;
    if (m.inv && mf >= m.inv[0] && mf <= m.inv[1]) f.inv = Math.max(f.inv, 1);
    if (m.shots) {
      for (const s of m.shots) if (s.f === mf) this.spawn(f, o, s.proj);
    }
    // 連段：打中或被擋時，取消成技／必殺／再一拳
    if (m.cancel && f.connected && mf >= m.cancel.from && mf <= m.cancel.to) {
      const b = this.take(f, m.cancel.into);
      if (b === 'x' && f.gauge >= FIGHT.superCost) { this.startMove(f, f.M.super, 'super'); return; }
      if (b === 's' && this.canSpecial(f, this.specialFor(f))) { this.startMove(f, this.specialFor(f), 'special'); return; }
      if (b === 'p') { this.startMove(f, f.input.y < 0 ? N.cjab : N.jab); return; }
    }
    if (m.air) return;      // 空中招式：落地才結束
    if (mf >= m.len) {
      f.m = null; f.st = f.input.y < 0 ? 'crouch' : 'idle'; f.t = 0;
    }
  }

  spawn(f, o, P) {
    const dir = f.dir;
    const p = {
      owner: f.id, kind: P.kind, x: f.x + dir * 90, y: P.y, vx: P.vx * dir, vy: P.vy || 0, grav: P.grav || 0, w: P.w, h: P.h,
      dmg: P.dmg * f.M.pow, hs: P.hs || 16, bs: P.bs || 10, push: P.push || 50, life: P.life, chip: !!P.chip, juggle: !!P.juggle, kd: P.kd || null,
      sleep: P.sleep || 0, g: P.g || 0, dir, age: 0, dead: false,
    };
    this.projs.push(p);
    this.events.push({ type: 'shot', id: f.id, kind: p.kind, x: p.x, y: p.y });
  }

  tickProjs() {
    const dt = 1 / FPS;
    for (const p of this.projs) {
      if (p.dead) continue;
      p.age++;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.age >= p.life || p.x < WALL_L - 60 || p.x > WALL_R + 60) p.dead = true;
    }
    // 兩邊的飛行道具撞在一起就抵銷（雷暴球不會被小的抵銷）
    const live = this.projs.filter((p) => !p.dead);
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i], b = live[j];
        if (a.owner === b.owner || a.dead || b.dead) continue;
        if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2) {
          const big = (p) => p.kind === 'storm';
          if (!big(a)) a.dead = true;
          if (!big(b)) b.dead = true;
          this.events.push({ type: 'clash', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        }
      }
    }
    for (const p of this.projs) {
      if (p.dead || this.state !== 'fight') continue;
      const v = this.f.find((x) => x.id !== p.owner);
      const a = this.byId(p.owner);
      if (!v || !this.hittable(v, p.juggle)) continue;
      const box = [p.x - p.w / 2, p.y - p.h / 2, p.x + p.w / 2, p.y + p.h / 2];
      if (!overlap(box, this.hurtbox(v))) continue;
      p.dead = true;
      this.resolveHit(a, v, { dmg: p.dmg, h: 'mid', hs: p.hs, bs: p.bs, push: p.push, kd: p.kd, chip: p.chip, sleep: p.sleep, stop: p.sleep ? 14 : 6, g: p.g, juggle: p.juggle }, { kind: p.kind, x: p.x, y: p.y, proj: true, dirOut: sgn(p.vx) || p.dir });
    }
    this.projs = this.projs.filter((p) => !p.dead);
  }

  hurtbox(f) {
    const w = FIGHT.bodyW / 2;
    if (f.st === 'down' || f.st === 'getup') return [f.x - 150, 0, f.x + 150, 70];
    if (f.st === 'crouch' || (f.st === 'attack' && f.m && f.m.crouch) || (f.st === 'blockstun' && f.crouchBlock)) return [f.x - w - 6, 0, f.x + w + 6, FIGHT.crouchH];
    if (f.y > 0 || f.st === 'fall' || f.st === 'ko') return [f.x - w, f.y, f.x + w, f.y + FIGHT.airH];
    return [f.x - w, 0, f.x + w, FIGHT.standH];
  }

  hittable(v, juggle = false) {
    if (v.hp <= 0 && v.st !== 'sleep') return false;
    if (v.inv > 0) return false;
    if (v.st === 'down' || v.st === 'getup' || v.st === 'thrown' || v.st === 'intro' || v.st === 'win') return false;
    if (v.st === 'fall' && !juggle) return false;
    return true;
  }

  checkHits(f, o) {
    if (this.state !== 'fight') return;      // K.O. 之後、時間到之後都不算
    const m = f.m;
    if (!m || !m.hits || (f.st !== 'attack' && f.st !== 'jump')) return;
    for (let i = 0; i < m.hits.length; i++) {
      const h = m.hits[i];
      if (f.used.has(i) || f.mf < h.from || f.mf > h.to) continue;
      if (!this.hittable(o, h.juggle)) continue;
      const hb = [h.hb[0] * f.M.reach, h.hb[1], h.hb[2] * f.M.reach, h.hb[3]];
      const box = worldBox(f, hb, m.air ? f.y : 0);
      if (!overlap(box, this.hurtbox(o))) continue;
      f.used.add(i);
      const cx = (Math.max(box[0], o.x - 60) + Math.min(box[2], o.x + 60)) / 2;
      const cy = clamp((box[1] + box[3]) / 2, o.y + 30, o.y + 270);
      const kind = m === f.M.super ? 'super' : m === f.M.special || m === f.M.special2 || m === f.M.ranged ? 'special' : 'normal';
      this.resolveHit(f, o, { ...h, dmg: h.dmg * f.M.pow }, { kind, move: m.name, x: cx, y: cy, dirOut: f.dir });
    }
  }

  canBlock(v, h) {
    if (!(NEUTRAL.has(v.st) || v.st === 'blockstun') || v.y > 0) return false;
    if (v.input.x * v.dir >= 0) return false;            // 沒有往後拉
    const crouch = v.input.y < 0;
    if (h === 'low' && !crouch) return false;
    if (h === 'over' && crouch) return false;
    return true;
  }

  resolveHit(a, v, h, info) {
    const dirOut = info.dirOut || sgn(v.x - a.x) || 1;
    // 霸體（重裝課長出招中）：打不倒，硬吃一下
    if (v.m && v.m.armor && v.mf >= v.m.armor[0] && v.mf <= v.m.armor[1] && !v.armorUsed && v.st === 'attack') {
      v.armorUsed = true;
      const d = h.dmg * 0.6;
      v.hp = Math.max(1, v.hp - d);
      a.stats.dmg += d;
      a.connected = true;
      this.stop = 6;
      this.events.push({ type: 'armor', id: v.id, by: a.id, x: info.x, y: info.y, dmg: d });
      return;
    }
    if (v.st !== 'sleep' && this.canBlock(v, h.h)) {
      v.st = 'blockstun'; v.t = 0; v.hitstun = h.bs || 10; v.crouchBlock = v.input.y < 0; v.m = null;
      v.stats.blocks++;
      a.connected = true;
      if (h.chip) {
        const d = h.dmg * FIGHT.chip;
        v.hp = Math.max(v.hp > 1 ? 1 : 0, v.hp - d);
        if (v.hp <= 0) { this.applyDamage(a, v, 0.01, { kd: { vx: 300, vy: 600 } }, { ...info, dirOut }); return; }
      }
      this.pushBack(a, v, (h.push || 50) * 0.8, dirOut);
      a.gauge = Math.min(FIGHT.gaugeMax, a.gauge + (h.g || 0) * 0.5);
      v.gauge = Math.min(FIGHT.gaugeMax, v.gauge + (h.g || 0) * 0.4);
      this.stop = Math.max(this.stop, Math.round((h.stop || 6) * 0.7));
      this.events.push({ type: 'block', id: v.id, by: a.id, x: info.x, y: info.y, kind: info.kind, low: h.h === 'low' });
      return;
    }
    a.connected = true;
    this.applyDamage(a, v, h.dmg, h, { ...info, dirOut });
  }

  pushBack(a, v, dist, dirOut) {
    const nearWall = (dirOut > 0 && v.x > WALL_R - 30) || (dirOut < 0 && v.x < WALL_L + 30);
    const sp = speedFrom(dist);
    if (nearWall && a.y <= 0) a.push = -dirOut * sp;
    else v.push = dirOut * sp;
  }

  applyDamage(a, v, dmg0, h, info) {
    const scale = Math.max(FIGHT.scaleMin, Math.pow(FIGHT.scale, v.scaleN));
    const d = Math.min(v.hp, dmg0 * (v.combo ? scale : 1));
    v.hp -= d;
    v.hitRound = (v.hitRound || 0) + 1;
    v.combo++;
    v.scaleN++;
    v.comboDmg += d;
    v.comboBy = a.id;
    a.stats.dmg += d;
    a.stats.hits++;
    a.gauge = Math.min(FIGHT.gaugeMax, a.gauge + (h.g || 0));
    v.gauge = Math.min(FIGHT.gaugeMax, v.gauge + d * 0.7);
    v.flash = 8;
    v.m = null;
    const dirOut = info.dirOut || sgn(v.x - a.x) || 1;
    this.stop = Math.max(this.stop, h.stop || 7);
    const dead = v.hp <= 0.001;
    if (dead) v.hp = 0;
    const wasAir = v.y > 0 || v.st === 'fall' || v.st === 'jump';
    if (h.sleep && !dead) {      // 麻痺（程式裡叫 sleep）
      v.st = 'sleep'; v.t = 0; v.sleep = h.sleep; v.vx = 0; v.y = 0; v.vy = 0;
      v.stats.sleeps++;
      this.events.push({ type: 'sleep', id: v.id, x: v.x });
    } else if (v.st === 'sleep' && !dead && !h.kd) {
      // 麻痺中被打：還是動不了，只是早一點恢復
      v.sleep = Math.max(0, v.sleep - 40);
      v.t = 0;
    } else if (h.kd || dead || wasAir) {
      const kd = h.kd || { vx: 260, vy: 520 };
      v.st = dead ? 'ko' : 'fall'; v.t = 0;
      v.vx = dirOut * kd.vx;
      v.vy = Math.max(kd.vy, dead ? 620 : 0);
      v.y = Math.max(v.y, 1);
      v.wall = !!kd.wall;
      v.push = 0;
    } else {
      v.st = 'hitstun'; v.t = 0; v.hitstun = h.hs || 14; v.vx = 0;
      this.pushBack(a, v, h.push || 50, dirOut);
    }
    if (v.combo > a.stats.maxCombo) a.stats.maxCombo = v.combo;
    this.events.push({
      type: 'hit', id: v.id, by: a.id, dmg: d, x: info.x, y: info.y, kind: info.kind, move: info.move || '', combo: v.combo,
      kd: !!(h.kd || dead), heavy: d >= 12 || info.kind === 'super', dir: dirOut,
    });
    if (dead) this.ko(a, v);
  }

  endCombo(v) {
    if (v.combo >= 2) this.events.push({ type: 'combo', id: v.comboBy, v: v.id, n: v.combo, dmg: Math.round(v.comboDmg) });
    v.combo = 0; v.comboDmg = 0; v.scaleN = 0;
  }

  collide() {
    const [a, b] = this.f;
    if (a.st === 'thrown' || b.st === 'thrown') return;
    // 跳得夠高就能從對手頭上跳過去（換邊）
    const vert = a.y < 110 && b.y < 110;
    const dx = b.x - a.x;
    const minD = FIGHT.bodyW * 0.92;
    if (vert && Math.abs(dx) < minD && a.st !== 'down' && b.st !== 'down') {
      const s = dx === 0 ? (a.dir > 0 ? 1 : -1) : sgn(dx);
      const over = (minD - Math.abs(dx)) / 2;
      a.x -= s * over; b.x += s * over;
      for (const f of this.f) {
        if (f.x < WALL_L) { const o = this.other(f); o.x += WALL_L - f.x; f.x = WALL_L; }
        if (f.x > WALL_R) { const o = this.other(f); o.x -= f.x - WALL_R; f.x = WALL_R; }
      }
    }
    // 兩台不能離太遠（鏡頭裝不下）
    const sep = b.x - a.x;
    if (Math.abs(sep) > MAX_SEP) {
      const ex = (Math.abs(sep) - MAX_SEP) / 2 * sgn(sep);
      a.x += ex; b.x -= ex;
    }
  }

  // ── 一局結束 ──
  ko(a, v) {
    if (this.state !== 'fight') return;
    this.state = 'ko';
    this.pt = 0;
    this.roundWinner = a;
    this.roundLoser = v;
    const perfect = a.hp >= a.maxHp - 0.01;
    if (perfect) a.stats.perfects++;
    this.events.push({ type: 'ko', id: a.id, v: v.id, perfect, x: v.x, y: v.y + 150, last: this.matchPoint(a) });
  }

  matchPoint(f) { return f.wins + 1 >= this.need; }

  timeUp() {
    const [a, b] = this.f;
    const ra = a.hp / a.maxHp, rb = b.hp / b.maxHp;
    this.pt = 0;
    if (Math.abs(ra - rb) < 0.005) {
      this.state = 'draw';
      this.roundWinner = null;
      this.events.push({ type: 'timeup', id: null });
    } else {
      this.state = 'timeup';
      this.roundWinner = ra > rb ? a : b;
      this.roundLoser = ra > rb ? b : a;
      this.events.push({ type: 'timeup', id: this.roundWinner.id });
    }
    for (const f of this.f) if (NEUTRAL.has(f.st) || f.st === 'attack') { f.m = null; f.st = 'idle'; }
  }

  endRound() {
    const w = this.roundWinner;
    if (w) { w.wins++; w.stats.rounds++; }
    for (const f of this.f) if (f.combo) this.endCombo(f);
    this.events.push({ type: 'roundEnd', id: w ? w.id : null, n: this.round, wins: this.f.map((f) => f.wins) });
    const champ = this.f.find((f) => f.wins >= this.need);
    if (champ || this.round >= this.maxRounds) {
      let win = champ;
      if (!win) {
        // 打滿局數還平手：比這一局剩的血，再平手抽籤
        const [a, b] = this.f;
        win = a.wins !== b.wins ? (a.wins > b.wins ? a : b) : a.hp / a.maxHp !== b.hp / b.maxHp ? (a.hp / a.maxHp > b.hp / b.maxHp ? a : b) : this.rand() < 0.5 ? a : b;
      }
      this.winner = win;
      this.loser = this.other(win);
      this.state = 'end';
      this.pt = 0;
      if (win.st !== 'win' && win.hp > 0) { win.st = 'win'; win.t = 0; win.m = null; }
      const l = this.loser;
      if (l.hp > 0 && (NEUTRAL.has(l.st) || l.st === 'blockstun' || l.st === 'hitstun')) { l.st = 'lose'; l.t = 0; }
      this.events.push({ type: 'matchEnd', id: win.id, v: this.loser.id, wins: this.f.map((f) => f.wins) });
      return;
    }
    this.startRound();
  }

  finish() {
    if (this.state === 'done') return;
    if (!this.winner) {
      const [a, b] = this.f;
      const sa = a.wins * 2 + a.hp / a.maxHp, sb = b.wins * 2 + b.hp / b.maxHp;
      this.winner = sa >= sb ? a : b;
      this.loser = this.other(this.winner);
    }
    this.state = 'done';
    this.events.push({ type: 'done', winner: this.winner.id });
  }

  drainEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }
}

// ── 好幾個人：淘汰賽、擂台賽 ───────────────────────────
const shuffle = (arr, rand) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

export class FightCup {
  // entries：[{ id, name, color, chara, bot, lv }]
  constructor(entries, { mode = 'cup', rounds = 2, time = 60, rand = Math.random, botInput = null, kingMatches = null } = {}) {
    this.rand = rand;
    this.mode = mode === 'king' ? 'king' : 'cup';
    this.rounds = rounds === 1 ? 1 : 2;
    this.timeLimit = FIGHT.timeOptions.includes(time) ? time : 60;
    this.botInput = botInput;
    this.events = [];
    this.players = entries.map((e) => ({
      id: e.id, name: e.name, color: e.color, chara: e.chara, mech: robotFor(e).id, paint: paintIdx(e.paint), bot: !!e.bot, lv: e.lv,
      wins: 0, losses: 0, streak: 0, best: 0, place: 0, alive: true, elim: 0,
      stats: { dmg: 0, hits: 0, maxCombo: 0, supers: 0, specials: 0, blocks: 0, throws: 0, perfects: 0, rounds: 0, sleeps: 0 },
    }));
    this.played = 0;
    this.fight = null;
    this.next = null;
    if (this.mode === 'cup') this.setupBracket(this.players);
    else {
      this.queue = shuffle(this.players, rand).map((p) => p.id);
      this.total = kingMatches || clamp(this.players.length * 2 - 1, 3, 9);
    }
    this.state = 'vs';
    this.prepareNext();
  }

  byId(id) { return this.players.find((p) => p.id === id) || null; }

  setupBracket(list) {
    const order = shuffle(list, this.rand);
    this.bracket = { level: (this.bracket ? this.bracket.level : 0) + 1, size: order.length, pairs: [], idx: 0, next: [] };
    for (let i = 0; i + 1 < order.length; i += 2) this.bracket.pairs.push({ a: order[i].id, b: order[i + 1].id, winner: null });
    this.bracket.bye = order.length % 2 ? order[order.length - 1].id : null;
    if (this.bracket.bye) this.bracket.next.push(this.bracket.bye);
  }

  // 下一場是誰對誰
  prepareNext() {
    let a, b;
    if (this.mode === 'cup') {
      const br = this.bracket;
      if (br.idx >= br.pairs.length) {
        if (br.next.length <= 1) return this.end();
        this.setupBracket(br.next.map((id) => this.byId(id)));
        this.events.push({ type: 'bracket', level: this.bracket.level, size: this.bracket.size });
      }
      const pr = this.bracket.pairs[this.bracket.idx];
      a = pr.a; b = pr.b;
    } else {
      if (this.played >= this.total) return this.end();
      a = this.queue[0]; b = this.queue[1];
    }
    this.next = { a, b, n: this.played + 1 };
    this.state = 'vs';
    this.timer = FIGHT.vsF;
    this.fight = null;
    this.events.push({ type: 'vs', a, b, n: this.played + 1, total: this.matchCount(), stage: this.stageLabel() });
  }

  stageLabel() {
    if (this.mode === 'king') return `第 ${this.played + 1}／${this.total} 場`;
    const br = this.bracket;
    const left = br.size;
    if (left <= 2) return '決賽';
    if (left <= 4) return '準決賽';
    return `${left} 強賽`;
  }

  matchCount() {
    if (this.mode === 'king') return this.total;
    return Math.max(1, this.players.length - 1);
  }

  fighting(id) { return !!(this.fight && this.fight.byId(id)); }

  setInput(id, inp) { if (this.fight) this.fight.setInput(id, inp); }
  press(id, b) { if (this.fight) this.fight.press(id, b); }

  step(dt) {
    if (this.state === 'done') return;
    if (this.state === 'vs') {
      this.timer -= dt * FPS;
      if (this.timer <= 0) this.startFight();
      return;
    }
    if (this.state === 'fight' && this.fight) {
      this.fight.step(dt);
      for (const e of this.fight.drainEvents()) this.events.push(e);
      if (this.fight.state === 'done') this.endFight();
    }
  }

  startFight() {
    const { a, b } = this.next;
    this.fight = new Fight(this.byId(a), this.byId(b), { rounds: this.rounds, time: this.timeLimit, rand: this.rand, botInput: this.botInput });
    this.state = 'fight';
    for (const e of this.fight.drainEvents()) this.events.push(e);
    this.events.push({ type: 'matchStart', a, b });
  }

  endFight() {
    const F = this.fight;
    const w = this.byId(F.winner.id), l = this.byId(F.loser.id);
    for (const f of F.f) {
      const p = this.byId(f.id);
      for (const k of Object.keys(p.stats)) p.stats[k] = k === 'maxCombo' ? Math.max(p.stats[k], f.stats[k]) : p.stats[k] + f.stats[k];
    }
    w.wins++; l.losses++;
    w.streak++; l.streak = 0;
    w.best = Math.max(w.best, w.streak);
    this.played++;
    this.last = { winner: w.id, loser: l.id, score: F.f.map((f) => ({ id: f.id, wins: f.wins })) };
    if (this.mode === 'cup') {
      const br = this.bracket;
      const pr = br.pairs[br.idx];
      pr.winner = w.id;
      const advancing = br.pairs.length + (br.bye ? 1 : 0);
      l.alive = false;
      l.place = advancing + 1;
      l.elim = br.level;
      br.next.push(w.id);
      br.idx++;
    } else {
      this.queue = [w.id, ...this.queue.filter((id) => id !== w.id && id !== l.id), l.id];
    }
    this.events.push({ type: 'cupMatch', winner: w.id, loser: l.id, n: this.played });
    this.prepareNext();
  }

  end() {
    if (this.mode === 'cup') {
      const champ = this.players.find((p) => p.alive);
      if (champ) champ.place = 1;
    }
    this.state = 'done';
    this.fight = null;
    this.events.push({ type: 'cupDone' });
  }

  finish() {
    if (this.state === 'done') return;
    if (this.fight && this.fight.state !== 'done') {
      this.fight.finish();
      for (const e of this.fight.drainEvents()) this.events.push(e);
    }
    if (this.mode === 'cup') for (const p of this.players) if (p.alive) p.place = 1;
    this.state = 'done';
    this.fight = null;
    this.events.push({ type: 'cupDone' });
  }

  standings() {
    if (this.mode === 'cup') {
      return [...this.players].sort((a, b) => (a.place || 1) - (b.place || 1) || b.wins - a.wins || b.stats.dmg - a.stats.dmg);
    }
    return [...this.players].sort((a, b) => b.wins - a.wins || a.losses - b.losses || b.best - a.best || b.stats.dmg - a.stats.dmg);
  }

  results() {
    let place = 0, prev = null;
    return this.standings().map((p, i) => {
      if (this.mode === 'cup') place = p.place || 1;
      else {
        if (!prev || p.wins !== prev.wins || p.losses !== prev.losses) place = i + 1;
        prev = p;
      }
      const s = p.stats;
      return {
        id: p.id, name: p.name, color: p.color, chara: p.chara, mech: p.mech, paint: p.paint, bot: p.bot, place, mode: this.mode,
        wins: p.wins, losses: p.losses, best: p.best, dmg: Math.round(s.dmg), combo: s.maxCombo, supers: s.supers,
        perfects: s.perfects, throws: s.throws, blocks: s.blocks, sleeps: s.sleeps, rounds: s.rounds,
      };
    });
  }

  drainEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }
}

// ── 電腦 ─────────────────────────────────────────────
// 依強度［低, 中, 高］：反應（格）、擋的機率、接連段的機率、對空、放必殺
const BOT = {
  react: [[17, 26], [11, 18], [7, 12]],
  block: [0.22, 0.45, 0.66],
  combo: [0.12, 0.38, 0.68],
  antiAir: [0.15, 0.4, 0.65],
  superUse: [0.25, 0.55, 0.85],
  aggro: [0.45, 0.6, 0.75],
};
export const FIGHT_BOT = BOT;

export function fightBot(fight, me, br, rand = Math.random) {
  const o = fight.other(me);
  const d = Math.abs(o.x - me.x);
  const to = sgn(o.x - me.x) || me.dir;
  const fr = fight.frame;
  // 打中了：接連段（反應快一點的電腦才接得上）
  if (me.st === 'attack' && me.connected && me.m && me.m.cancel && !br.comboTried && (o.st === 'hitstun' || o.st === 'blockstun')) {
    if (me.mf >= me.m.cancel.from + Math.round(byLv(me, BOT.react)[0] / 3)) {
      br.comboTried = true;
      if (rand() < byLv(me, BOT.combo)) {
        if (me.gauge >= FIGHT.superCost && rand() < byLv(me, BOT.superUse) * 0.5 && me.m.cancel.into.includes('x')) fight.press(me.id, 'x');
        else if (me.m.cancel.into.includes('s')) fight.press(me.id, 's');
        else if (me.m.cancel.into.includes('p')) fight.press(me.id, 'p');
      }
    }
  }
  if (me.st !== 'attack') br.comboTried = false;
  if (fr < br.next) { fight.setInput(me.id, br.hold); return; }
  const [r0, r1] = byLv(me, BOT.react);
  br.next = fr + r0 + Math.floor(rand() * (r1 - r0 + 1));
  const hold = { x: 0, y: 0 };
  const ai = me.M.ai;
  const range = ai.range;
  const press = (b, y = 0, x = 0) => { hold.x = x; hold.y = y; fight.setInput(me.id, hold); fight.press(me.id, b); br.hold = hold; };
  // 對手在出招：擋
  const threat = o.st === 'attack' && o.m && o.m.hits && o.m.hits.some((h) => o.mf <= h.to) && d < 330 * (o.M.reach || 1);
  const incoming = fight.projs.some((p) => p.owner === o.id && sgn(p.vx) === to * -1 && Math.abs(p.x - me.x) < 520);
  const airIn = o.y > 40 && d < 360;
  // 重裝課長被壓著打：爆裂裝甲（霸體）震開
  if (threat && me.mech === 'tank' && d < 240 && NEUTRAL.has(me.st) && rand() < byLv(me, BOT.block) * 0.35) { press('s', -1); return; }
  if ((threat || incoming || o.st === 'jump' && d < 260) && rand() < byLv(me, BOT.block)) {
    const low = threat && o.m.hits.some((h) => h.h === 'low');
    const high = threat && o.m.hits.every((h) => h.h === 'high');
    hold.x = -to;
    hold.y = low || high ? -1 : 0;        // 雷射蹲下就躲掉了
    br.hold = hold;
    br.next = fr + 16;
    fight.setInput(me.id, hold);
    return;
  }
  // 對空
  if (airIn && o.y > 60 && rand() < byLv(me, BOT.antiAir)) {
    if (ai.anti === 's2') press('s', -1);
    else press(ai.anti);
    return;
  }
  // 睡著、倒地的對手：衝過去打
  const open = o.st === 'sleep' || o.st === 'getup' || o.st === 'down';
  // 必殺：氣滿、距離對
  if (me.gauge >= FIGHT.superCost && !open && rand() < byLv(me, BOT.superUse) * 0.12) {
    const reachOk = me.mech === 'tank' ? d < 300 : d < 760;
    if (reachOk) { press('x'); return; }
  }
  if (o.st === 'sleep' && d < 200) {
    fight.press(me.id, rand() < 0.5 ? 'k' : 'p');
  } else if (d < 175 && rand() < byLv(me, BOT.aggro)) {
    // 貼身：拳、腳、掃腿、摔
    const r = rand();
    if (r < 0.12 && fight.throwable(o)) { hold.x = to; fight.setInput(me.id, hold); fight.press(me.id, 'p'); br.hold = hold; return; }
    if (r < 0.42) fight.press(me.id, 'p');
    else if (r < 0.64) fight.press(me.id, 'k');
    else if (r < 0.8) { hold.y = -1; fight.setInput(me.id, hold); fight.press(me.id, 'k'); br.hold = hold; return; }
    else if (r < 0.9) { hold.x = to; fight.setInput(me.id, hold); fight.press(me.id, 'k'); br.hold = hold; return; }
    else hold.x = -to;
  } else if (d > range + 70) {
    // 遠：丟飛行道具、雷射、走過去、偶爾跳過去
    const r = rand();
    if (d >= FIGHT.rangedDist && d < range + 520 && r < (ai.zoner ? 0.3 : 0.1) && fight.canSpecial(me, me.M.ranged)) { press('s'); return; }
    if (ai.zoner && d < 980 && r < 0.4 && o.st !== 'crouch') { press('s', -1); return; }
    if (rand() < 0.07) { hold.x = to; hold.y = 1; }
    else hold.x = to;
  } else if (d < range - 80 && ai.zoner) {
    hold.x = rand() < 0.6 ? -to : 0;
  } else {
    const r = rand();
    if (r < 0.15 && !ai.zoner && d < 280) { press('s'); return; }
    if (r < 0.25 && ai.zoner && d < 300) { press('s'); return; }
    if (r < 0.32 && ai.zoner && d >= FIGHT.rangedDist && fight.canSpecial(me, me.M.ranged)) { press('s'); return; }
    if (r < 0.55) hold.x = to;
    else if (r < 0.62) { hold.x = to; hold.y = 1; }
    else if (r < 0.75) hold.x = -to;
  }
  br.hold = hold;
  fight.setInput(me.id, hold);
}
