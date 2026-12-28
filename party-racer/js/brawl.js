// 彩彈大亂鬥：俯視射擊的完整規則（移動、射擊、衝刺、道具、必殺技、場地機關、擊倒與復活、計分）。
// 純計算、不碰 DOM，主機畫面與 Node 測試共用。
// 兩種模式：
//   ffa  混戰：各自為戰，擊倒一人 1 分；領先的人會被「懸賞」，打倒他多拿分
//   turf 塗地：紅藍兩隊，比誰把地板塗得多；自己隊的漆上跑得快、對方的漆上變慢；隊友打不到隊友
//        領先那隊塗最多的人會被懸賞，打倒他就在那裡潑一大灘自己隊的漆

import { assignTeams, TEAMS } from './teams.js';

export const ARENA_W = 1600;
export const ARENA_H = 900;

export const BRAWL = {
  radius: 20,          // 角色碰撞半徑
  speed: 235,          // 移動速度
  hp: 100,
  respawn: 3,          // 被擊倒後幾秒復活
  protect: 1.6,        // 復活後無敵幾秒
  dashSpeed: 780,
  dashTime: 0.17,      // 衝刺時間（期間子彈打不到）
  dashCd: 2.4,         // 衝刺冷卻
  powerEvery: 7,       // 幾秒冒一個道具
  powerMax: 3,
  countdown: 3,
  tripleSpread: 0.26,  // 三向彈：左右兩發偏多少
  bombRadius: 170,     // 彩漆炸彈的範圍
  bombDmg: 46,         // 正中心的傷害（邊緣剩一半）
  buffTime: 7,         // 連射加速、加速鞋、三向彈持續幾秒
  knock: 6,            // 被打中往後退：每點傷害給多少速度
  knockMax: 320,
  // 必殺技集氣（滿 100 可以放）
  spMax: 100,
  spDeal: 0.18,        // 打中對手：每點傷害
  spTake: 0.12,        // 被打中：每點傷害（越被打越快集滿，比較好翻盤）
  spKo: 8,             // 擊倒一人
  spRegen: 0.7,        // 每秒自然增加
  // 場地機關
  crateHp: 60,         // 木箱耐久
  crateBack: 18,       // 打破後幾秒長回來
  padR: 28,            // 彈跳板大小
  padTime: 0.62,       // 彈跳飛行時間（期間子彈打不到）
  padHeight: 120,      // 飛多高（畫面用）
  padCd: 1,            // 落地後多久才能再踩
  stompR: 64,          // 落地踩踏範圍
  stompDmg: 14,
  poolSlow: 0.55,      // 踩在油漆池裡的速度倍率
  // 搞笑突發事件（等候室可以關掉）
  bossEvery: [22, 34],  // 老闆多久來巡視一次（秒，隨機）
  bossFirst: [14, 20],  // 開打後第一次來
  bossSpeed: 125,
  bossWalk: 2.3,        // 走幾秒
  bossLook: 1.3,        // 停下來回頭看幾秒
  bossRange: 380,       // 視線距離
  bossCone: 0.55,       // 視線半角（弧度）
  bossIdle: 70,         // 速度低於這個＝在摸魚
  bossCatch: 3,         // 被抓到後變慢幾秒
  bossSlow: 0.6,
  chickenEvery: [16, 26],
  chickenFirst: [8, 14],
  chickenSpeed: 250,
  chickenR: 22,
  chickenLife: 10,      // 幾秒後一定往外跑
  chickenSp: 35,        // 打中雞：必殺氣 +35
  bananaEvery: [8, 14],
  bananaMax: 3,
  bananaR: 22,
  slipTime: 0.9,        // 踩到香蕉皮滑多久（不能控制、不能開槍）
  slipSpeed: 330,
  // 塗地模式
  turfCell: 16,         // 地板切成幾 px 一格來算塗了多少
  turfOwn: 1.18,        // 走在自己隊的漆上：速度倍率
  turfFoe: 0.74,        // 走在對方的漆上
  turfKo: 64,           // 擊倒對手：倒下的地方潑一灘自己隊的漆（半徑）
  turfBounty: 150,      // 打倒懸賞目標：潑一大灘
  turfBountyLead: 0.04, // 領先幾成（4%）才開始懸賞
  // 懸賞（混戰）：領先的人頭上有懸賞，打倒他多拿分
  bountyMin: 3,         // 至少拿到幾分才會被懸賞
  bountyMax: 3,         // 懸賞最多加幾分（領先越多加越多）
};
// 每種子彈塗地的大小：[落點半徑, 飛多遠在路上滴一次（0＝不滴）, 路上那滴的半徑]
export const INK = {
  blaster: [30, 80, 14], shotgun: [22, 0, 0], sniper: [28, 40, 15],
  homing: [28, 90, 13], barrage: [20, 80, 12], pierce: [44, 34, 24], nova: [24, 0, 0],
};
export const MODES = [
  { id: 'ffa', name: '混戰', desc: '各自為戰，擊倒最多人的贏；領先的人會被懸賞，打倒他多拿分' },
  { id: 'turf', name: '塗地', desc: '紅藍兩隊比誰把地板塗得多；自己隊的漆上跑得快、對方的漆上變慢' },
];
const between = (rand, [a, b]) => a + rand() * (b - a);

// ── 武器 ─────────────────────────────────────────────
// rate：兩發之間的秒數  dmg：每顆傷害  pellets：一次幾顆  spread：散布角度
// range：射程  prefRange：電腦玩家喜歡保持的距離  moveMul：拿著它的移動速度倍率
export const WEAPONS = [
  {
    id: 'blaster', name: '連射槍', type: '連射型', desc: '射速快、好上手，中距離最穩',
    rate: 0.12, dmg: 9, speed: 800, spread: 0.07, pellets: 1, range: 640, radius: 5, moveMul: 1.0, prefRange: 360,
    stats: { power: 2, rate: 5, range: 3, mobility: 4 },
  },
  {
    id: 'shotgun', name: '霰彈槍', type: '近戰型', desc: '一次噴 5 顆，貼身超痛，衝刺接近是關鍵',
    rate: 0.62, dmg: 10, speed: 680, spread: 0.34, pellets: 5, range: 340, radius: 5, moveMul: 1.08, prefRange: 170,
    stats: { power: 5, rate: 2, range: 1, mobility: 5 },
  },
  {
    id: 'sniper', name: '狙擊槍', type: '遠距型', desc: '又快又痛，三發擊倒，但射得慢',
    rate: 0.95, dmg: 36, speed: 1500, spread: 0, pellets: 1, range: 1400, radius: 6, moveMul: 0.92, prefRange: 620,
    stats: { power: 5, rate: 1, range: 5, mobility: 2 },
  },
];
export const WEAPON_STAT_LABELS = { power: '威力', rate: '射速', range: '射程', mobility: '機動' };
export function weaponById(id) { return WEAPONS.find((w) => w.id === id) || WEAPONS[0]; }

// ── 道具 ─────────────────────────────────────────────
export const POWERS = {
  heal: { name: '補血', color: '#5fbf5a' },
  shield: { name: '護盾', color: '#2ec4d0' },
  rapid: { name: '連射加速', color: '#f07b22' },
  speed: { name: '加速鞋', color: '#1f5fae' },
  triple: { name: '三向彈', color: '#a259ff' },
  bomb: { name: '彩漆炸彈', color: '#e23a2c' },
};

// 連殺播報：連續擊倒幾人（中間沒被擊倒）時的稱號
export const STREAKS = { 2: '雙殺！', 3: '三連殺！', 4: '四連殺！', 5: '無人能擋！', 7: '傳說級！' };

// ── 必殺技：每個角色一招 ─────────────────────────────
export const SPECIALS = {
  cat: { kind: 'homing', name: '死線追擊', desc: '一次射出 6 發會轉彎的追蹤彩彈', color: '#c8702a' },
  dog: { kind: 'barrage', name: '連發掃射', desc: '2.5 秒超高速連射，又快又準', color: '#ffcf33' },
  rabbit: { kind: 'pierce', name: '全壘打', desc: '一顆超大彩漆球，一路打穿所有對手', color: '#fbf1d8' },
  capybara: { kind: 'zen', name: '佛系結界', desc: '張開結界：子彈進來就停住、對手變慢、自己回血', color: '#ffd86b' },
  raccoon: { kind: 'sleep', name: '催眠枕頭', desc: '往前丟出枕頭炸彈，炸到的對手當場睡著', color: '#9c63c9' },
  alpaca: { kind: 'nova', name: '崩潰亂射', desc: '往四面八方連噴三圈彩彈', color: '#f4efe2' },
};
export const specialOf = (chara) => SPECIALS[chara] || SPECIALS.dog;

// 各招的數值
export const SP = {
  homing: { n: 6, dmg: 16, speed: 560, turn: 5, range: 1100, r: 7, fan: 1.8 },
  barrage: { id: 'barrage', time: 2.5, rate: 0.055, dmg: 7, speed: 1050, spread: 0.06, pellets: 1, range: 780, radius: 5 },
  pierce: { dmg: 50, speed: 1000, range: 1500, r: 16 },
  zen: { time: 4, r: 200, heal: 12, shield: 30, slow: 0.5 },
  sleep: { range: 420, flight: 0.65, r: 170, dmg: 22, time: 1.8 },
  nova: { waves: 3, n: 14, gap: 0.22, dmg: 11, speed: 700, range: 520, r: 6 },
};

// ── 場地 ─────────────────────────────────────────────
// 障礙物以場地中心點對稱擺放，兩邊公平。r：圓形、w/h：方形

function mirrorPlace(list) {
  const out = [];
  for (const o of list) {
    out.push(o);
    if (o.single) continue;
    if (o.r) out.push({ ...o, x: ARENA_W - o.x, y: ARENA_H - o.y, flip: true });
    else out.push({ ...o, x: ARENA_W - o.x - o.w, y: ARENA_H - o.y - o.h, flip: true });
  }
  return out;
}

// 彈跳板（x, y → 落點 tx, ty）與油漆池（圓形，會變慢）也一樣對稱
function mirrorPads(list) {
  return list.flatMap((p) => [p, { x: ARENA_W - p.x, y: ARENA_H - p.y, tx: ARENA_W - p.tx, ty: ARENA_H - p.ty }]);
}
function mirrorPools(list) {
  return list.flatMap((p) => (p.single ? [p] : [p, { ...p, x: ARENA_W - p.x, y: ARENA_H - p.y, seed: (p.seed || 1) + 7 }]));
}

// breakable：打得破的木箱（打破會掉道具，過一陣子長回來）
export const ARENAS = [
  // 辦公室場地（摸魚股份有限公司 10F 開放辦公區）：排第一個、預設
  {
    id: 'office', name: '開放辦公區', desc: '老闆出差，整層辦公桌變戰場：隔間桌、影印機、檔案櫃當掩護；矮隔板子彈打得過，影印紙箱打得破', theme: 'office',
    spawns: [[90, 450], [1510, 450], [400, 820], [1200, 80], [80, 820], [1520, 80], [1000, 830], [600, 70]],
    obstacles: mirrorPlace([
      { x: 150, y: 130, w: 230, h: 110, kind: 'cubicle' },
      { x: 570, y: 150, w: 110, h: 200, kind: 'cubicle' },
      { x: 150, y: 600, w: 230, h: 110, kind: 'cubicle' },
      { x: 880, y: 120, w: 76, h: 58, kind: 'printer' },
      { x: 1250, y: 330, r: 24, kind: 'cooler' },
      { x: 430, y: 380, w: 56, h: 120, kind: 'cabinet' },
      { x: 250, y: 330, w: 150, h: 10, kind: 'partition', see: true },
      { x: 1000, y: 300, w: 48, h: 44, kind: 'paperbox', breakable: true },
      { x: 560, y: 780, r: 26, kind: 'plant' },
      { x: 720, y: 400, w: 160, h: 100, kind: 'meeting', single: true },
    ]),
    pads: mirrorPads([{ x: 90, y: 300, tx: 600, ty: 450 }]),
    pools: mirrorPools([{ x: 300, y: 470, r: 46, seed: 3 }]),
  },
  {
    id: 'ruins', name: '古城廢墟', desc: '斷牆、石柱和碎石堆，中間是倒塌的塔；陶罐打得破，鐵柵欄子彈穿得過', theme: 'ruins',
    spawns: [[90, 450], [1510, 450], [400, 820], [1200, 80], [80, 820], [1520, 80], [1000, 830], [600, 70]],
    obstacles: mirrorPlace([
      { x: 170, y: 150, w: 210, h: 34, kind: 'ruinwall' },
      { x: 660, y: 90, w: 34, h: 180, kind: 'ruinwall' },
      { x: 200, y: 600, w: 34, h: 130, kind: 'ruinwall' },
      { x: 430, y: 330, r: 22, kind: 'column' },
      { x: 430, y: 570, r: 22, kind: 'column' },
      { x: 300, y: 450, r: 24, kind: 'colbase' },
      { x: 560, y: 720, r: 34, kind: 'rubble' },
      { x: 700, y: 350, r: 16, kind: 'urn', breakable: true },
      { x: 540, y: 450, r: 16, kind: 'urn', breakable: true },
      { x: 300, y: 700, w: 44, h: 44, kind: 'crate', breakable: true },
      { x: 640, y: 560, w: 10, h: 120, kind: 'fence', see: true },
      { x: 800, y: 450, r: 70, kind: 'tower', single: true },
    ]),
    pads: mirrorPads([{ x: 110, y: 280, tx: 560, ty: 600 }]),
    pools: mirrorPools([{ x: 250, y: 330, r: 50, seed: 6 }]),
  },
  {
    id: 'jungle', name: '熱帶叢林', desc: '大樹的樹冠會遮住人，石頭、倒木、樹叢到處都能躲；竹籬笆子彈穿得過', theme: 'jungle',
    spawns: [[90, 450], [1510, 450], [400, 820], [1200, 80], [80, 820], [1520, 80], [1000, 830], [600, 70]],
    obstacles: mirrorPlace([
      { x: 330, y: 230, r: 44, kind: 'jtree' },
      { x: 210, y: 650, r: 40, kind: 'jtree' },
      { x: 640, y: 660, r: 42, kind: 'jtree' },
      { x: 560, y: 330, r: 30, kind: 'rock' },
      { x: 470, y: 520, r: 24, kind: 'rock' },
      { x: 120, y: 330, w: 130, h: 30, kind: 'log' },
      { x: 700, y: 110, w: 120, h: 40, kind: 'bush' },
      { x: 380, y: 690, w: 140, h: 10, kind: 'bamboo', see: true },
      { x: 540, y: 180, w: 44, h: 44, kind: 'crate', breakable: true },
      { x: 800, y: 450, r: 56, kind: 'jtree', single: true },
    ]),
    pads: mirrorPads([{ x: 100, y: 180, tx: 520, ty: 440 }]),
    pools: mirrorPools([{ x: 330, y: 470, r: 52, seed: 8 }]),
  },
];
export function arenaById(id) { return ARENAS.find((a) => a.id === id) || ARENAS[0]; }


// ── 幾何 ─────────────────────────────────────────────

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// 圓形（角色）被障礙物推開
function pushOut(o, p, r) {
  if (o.r) {
    const dx = p.x - o.x, dy = p.y - o.y;
    const d = Math.hypot(dx, dy), min = o.r + r;
    if (d < min && d > 0.0001) { p.x = o.x + (dx / d) * min; p.y = o.y + (dy / d) * min; return true; }
    return false;
  }
  const cx = clamp(p.x, o.x, o.x + o.w), cy = clamp(p.y, o.y, o.y + o.h);
  const dx = p.x - cx, dy = p.y - cy;
  const d = Math.hypot(dx, dy);
  if (d >= r) return false;
  if (d > 0.0001) { p.x = cx + (dx / d) * r; p.y = cy + (dy / d) * r; return true; }
  // 圓心整個在方塊裡：往最近的邊推出去
  const left = p.x - o.x, right = o.x + o.w - p.x, top = p.y - o.y, bottom = o.y + o.h - p.y;
  const m = Math.min(left, right, top, bottom);
  if (m === left) p.x = o.x - r; else if (m === right) p.x = o.x + o.w + r; else if (m === top) p.y = o.y - r; else p.y = o.y + o.h + r;
  return true;
}

// field：場地（arena）或比賽（Match，木箱打破後就不擋）——兩者都有 obstacles
export function pointBlocked(field, x, y, r = 0) {
  if (x < r || y < r || x > ARENA_W - r || y > ARENA_H - r) return true;
  for (const o of field.obstacles) {
    if (o.broken) continue;
    if (o.r) { if (Math.hypot(x - o.x, y - o.y) < o.r + r) return true; }
    else if (x > o.x - r && x < o.x + o.w + r && y > o.y - r && y < o.y + o.h + r) {
      const cx = clamp(x, o.x, o.x + o.w), cy = clamp(y, o.y, o.y + o.h);
      if (Math.hypot(x - cx, y - cy) < r || (x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h)) return true;
    }
  }
  return false;
}

// 兩點之間有沒有被障礙物擋住（視線）
function segHitsRect(x1, y1, x2, y2, o, pad) {
  let t0 = 0, t1 = 1;
  const dx = x2 - x1, dy = y2 - y1;
  const p = [-dx, dx, -dy, dy];
  const q = [x1 - (o.x - pad), o.x + o.w + pad - x1, y1 - (o.y - pad), o.y + o.h + pad - y1];
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) { if (q[i] < 0) return false; continue; }
    const t = q[i] / p[i];
    if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
    else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return true;
}
function segHitsCircle(x1, y1, x2, y2, o, pad) {
  const dx = x2 - x1, dy = y2 - y1;
  const l2 = dx * dx + dy * dy || 1;
  const t = clamp(((o.x - x1) * dx + (o.y - y1) * dy) / l2, 0, 1);
  return Math.hypot(x1 + dx * t - o.x, y1 + dy * t - o.y) < o.r + pad;
}
export function lineOfSight(field, x1, y1, x2, y2, pad = 0, ignore = null) {
  for (const o of field.obstacles) {
    if (o.broken || o.see || o === ignore) continue;
    if (o.r ? segHitsCircle(x1, y1, x2, y2, o, pad) : segHitsRect(x1, y1, x2, y2, o, pad)) return false;
  }
  return true;
}

// 這個點在哪個障礙物裡（子彈打中誰；鐵絲網 see 子彈穿得過）
export function obstacleAt(field, x, y) {
  for (const o of field.obstacles) {
    if (o.broken || o.see) continue;
    if (o.r ? Math.hypot(x - o.x, y - o.y) < o.r : x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h) return o;
  }
  return null;
}

// 點到障礙物邊緣的距離（爆炸波及木箱用）
export function distToObstacle(o, x, y) {
  if (o.r) return Math.max(0, Math.hypot(x - o.x, y - o.y) - o.r);
  const cx = clamp(x, o.x, o.x + o.w), cy = clamp(y, o.y, o.y + o.h);
  return Math.hypot(x - cx, y - cy);
}

export const obstacleCenter = (o) => (o.r ? [o.x, o.y] : [o.x + o.w / 2, o.y + o.h / 2]);

// ── 一場比賽 ─────────────────────────────────────────

const NO_INPUT = { mx: 0, my: 0, ax: 0, ay: 0, d: 0, k: 0 };
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Match {
  // entries: [{ id, name, color, chara, weapon, bot, lv }]   chara：角色 id（characters.js）
  // mode：'ffa' 混戰｜'turf' 塗地；teams：Map(id → 'red' | 'blue')（塗地才用，沒給就自動平均分）
  constructor(arena, entries, duration, { rand = Math.random, botInput = null, gags = false, mode = 'ffa', teams = null } = {}) {
    this.arena = arena;
    this.mode = mode === 'turf' ? 'turf' : 'ffa';
    this.teamMode = this.mode === 'turf';
    this.bounty = null;          // 懸賞目標 { id, bonus }（塗地：bonus 0，改成潑大漆）
    this.bountyAt = 0;
    this.duration = duration;
    this.rand = rand;
    this.botInput = botInput;
    this.time = -BRAWL.countdown;
    this.state = 'countdown';
    this.lastCount = BRAWL.countdown + 1;
    this.events = [];
    this.bullets = [];
    this.powers = [];
    this.lobs = [];             // 飛在空中的東西（催眠枕頭）
    this.nextPower = 4;
    this.powerSeq = 0;
    // 這場比賽自己的障礙物（木箱會被打破、再長回來）
    this.obstacles = arena.obstacles.map((o, i) => ({ ...o, idx: i, hp: o.breakable ? BRAWL.crateHp : 0, broken: false, backAt: 0, hitAt: -9 }));
    this.pads = (arena.pads || []).map((p, i) => ({ ...p, id: i, usedAt: -9 }));
    this.pools = arena.pools || [];
    // 搞笑突發事件：老闆巡視、雞亂跑、香蕉皮
    this.gags = !!gags;
    this.boss = null;
    this.chicken = null;
    this.bananas = [];
    this.bananaSeq = 0;
    this.nextBoss = this.gags ? between(rand, BRAWL.bossFirst) : Infinity;
    this.nextChicken = this.gags ? between(rand, BRAWL.chickenFirst) : Infinity;
    this.nextBanana = this.gags ? between(rand, BRAWL.bananaEvery) * 0.6 : Infinity;
    const tm = this.teamMode ? teams || assignTeams(entries) : null;
    const nth = { red: 0, blue: 0 };
    this.players = entries.map((e, i) => {
      const team = tm ? tm.get(e.id) || 'red' : null;
      // 塗地：紅隊從左半邊出發、藍隊從右半邊
      const spots = team ? this.teamSpawns(team) : arena.spawns;
      const [x, y] = spots[(team ? nth[team]++ : i) % spots.length];
      return {
        id: e.id, name: e.name, chara: e.chara, bot: !!e.bot, lv: e.lv, team,
        // 塗地模式：顏色（名牌、腳下的圈、子彈、漆）都用隊伍顏色
        color: team ? TEAMS[team].color : e.color, ownColor: e.color,
        pts: 0, painted: 0, bounties: 0,
        weapon: weaponById(e.weapon), brain: null,
        x, y, vx: 0, vy: 0, z: 0, aim: Math.atan2(ARENA_H / 2 - y, ARENA_W / 2 - x),
        hp: BRAWL.hp, shield: 0, alive: true, respawnAt: 0, protectUntil: 0,
        ko: 0, deaths: 0, lastHitBy: null, lastHitAt: -99, cd: 0,
        dashT: 0, dashCd: 0, dashX: 1, dashY: 0, dashHeld: false,
        rapidUntil: 0, speedUntil: 0, tripleUntil: 0, firing: false, streak: 0, best: 0,
        sp: 0, spHeld: false, specials: 0,
        barrageUntil: 0, zenUntil: 0, sleepUntil: 0, novaLeft: 0, novaAt: 0,
        jump: null, padCd: 0,
        slipT: 0, caughtUntil: 0, caught: 0, slips: 0, chickens: 0,
        input: { ...NO_INPUT },
      };
    });
    this.turf = this.teamMode ? this.makeTurf() : null;
  }

  teamSpawns(team) {
    const list = this.arena.spawns.filter(([x]) => (team === 'red' ? x < ARENA_W / 2 : x >= ARENA_W / 2));
    return list.length ? list : this.arena.spawns;
  }

  // 兩個人是不是敵人（塗地模式隊友不算）
  foe(a, b) {
    return !!a && !!b && a !== b && !(this.teamMode && a.team === b.team);
  }

  // ── 塗地 ──

  // 地板格子：0 沒塗、1 紅、2 藍、255 不能塗（障礙物、油漆池底下）
  makeTurf() {
    const cs = BRAWL.turfCell;
    const cols = Math.ceil(ARENA_W / cs), rows = Math.ceil(ARENA_H / cs);
    const cells = new Uint8Array(cols * rows);
    let open = 0;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const x = (i + 0.5) * cs, y = (j + 0.5) * cs;
        const blocked = this.obstacles.some((o) => (o.r ? Math.hypot(x - o.x, y - o.y) < o.r : x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h)) ||
          this.pools.some((q) => Math.hypot(x - q.x, y - q.y) < q.r);
        if (blocked) cells[j * cols + i] = 255;
        else open++;
      }
    }
    // owner：這一格現在的漆是誰塗的（players 的索引＋1；0＝沒人／不知道），被蓋掉就不算他的了
    return { cs, cols, rows, cells, owner: new Uint8Array(cols * rows), open, n: { red: 0, blue: 0 } };
  }

  // 在 (x, y) 塗一圈半徑 r 的漆（team 隊的顏色）；by：誰塗的
  // 每個人的 painted＝地上現在還是他塗的格子數（被對方蓋掉就扣回去），所以同一隊加起來＝這隊塗了多少
  ink(x, y, r, team, by = null) {
    const t = this.turf;
    if (!t || !team || r <= 0) return;
    const v = team === 'red' ? 1 : 2, old = team === 'red' ? 'blue' : 'red';
    const cs = t.cs;
    const i0 = Math.max(0, Math.floor((x - r) / cs)), i1 = Math.min(t.cols - 1, Math.floor((x + r) / cs));
    const j0 = Math.max(0, Math.floor((y - r) / cs)), j1 = Math.min(t.rows - 1, Math.floor((y + r) / cs));
    const who = by ? this.players.findIndex((q) => q.id === by) + 1 : 0;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const k = j * t.cols + i, c = t.cells[k];
        if (c === 255 || c === v) continue;
        if (Math.hypot((i + 0.5) * cs - x, (j + 0.5) * cs - y) > r) continue;
        if (c) t.n[old]--;
        const o = t.owner[k];
        if (o) this.players[o - 1].painted--;
        t.cells[k] = v;
        t.owner[k] = who;
        if (who) this.players[who - 1].painted++;
        t.n[team]++;
      }
    }
    this.events.push({ type: 'ink', x, y, r, team });
  }

  // 這個點的地板是誰的漆：'red'｜'blue'｜null
  turfAt(x, y) {
    const t = this.turf;
    if (!t) return null;
    const i = Math.floor(x / t.cs), j = Math.floor(y / t.cs);
    if (i < 0 || j < 0 || i >= t.cols || j >= t.rows) return null;
    const c = t.cells[j * t.cols + i];
    return c === 1 ? 'red' : c === 2 ? 'blue' : null;
  }

  // 兩隊各塗了幾成（0～1）
  coverage() {
    const t = this.turf;
    if (!t) return { red: 0, blue: 0 };
    return { red: t.n.red / t.open, blue: t.n.blue / t.open };
  }

  // 塗地：塗比較多的那隊；一樣多＝平手（null）
  winner() {
    if (!this.turf) return null;
    const { red, blue } = this.turf.n;
    return red === blue ? null : red > blue ? 'red' : 'blue';
  }

  // ── 懸賞 ──

  // 混戰：唯一領先、至少 bountyMin 分的人；領先越多懸賞越高（+1～+3）
  // 塗地：領先那隊（至少領先 4%）裡塗最多的人
  // 被打倒躺在地上的人不掛懸賞（復活後再掛回去）
  updateBounty() {
    let next = null;
    if (this.teamMode) {
      const c = this.coverage();
      const lead = c.red - c.blue;
      if (Math.abs(lead) >= BRAWL.turfBountyLead) {
        const team = lead > 0 ? 'red' : 'blue';
        const mvp = this.players.filter((p) => p.team === team && p.alive).sort((a, b) => b.painted - a.painted)[0];
        if (mvp) next = { id: mvp.id, bonus: 0 };
      }
    } else {
      const [a, b] = this.standings();
      if (a && a.alive && a.pts >= BRAWL.bountyMin && (!b || a.pts > b.pts)) {
        const lead = a.pts - (b ? b.pts : 0);
        next = { id: a.id, bonus: clamp(1 + Math.floor((lead - 1) / 2), 1, BRAWL.bountyMax) };
      }
    }
    const cur = this.bounty;
    if (!next) { if (cur) this.events.push({ type: 'bounty', id: null, prev: cur.id }); this.bounty = null; return; }
    if (!cur || cur.id !== next.id || next.bonus > cur.bonus) this.events.push({ type: 'bounty', id: next.id, bonus: next.bonus, prev: cur ? cur.id : null, up: !!cur && cur.id === next.id });
    this.bounty = next;
  }

  setInput(id, inp) {
    const p = this.players.find((q) => q.id === id);
    if (!p) return;
    const n = (v) => clamp(+v || 0, -1, 1);
    p.input = { mx: n(inp.mx), my: n(inp.my), ax: n(inp.ax), ay: n(inp.ay), d: inp.d ? 1 : 0, k: inp.k ? 1 : 0 };
  }

  timeLeft() {
    return Math.max(0, this.duration - Math.max(0, this.time));
  }

  step(dt) {
    if (this.state === 'done') return;
    this.time += dt;
    if (this.state === 'countdown') {
      const c = Math.ceil(-this.time);
      if (c < this.lastCount && c > 0) { this.lastCount = c; this.events.push({ type: 'count', n: c }); }
      if (this.time >= 0) { this.state = 'running'; this.time = 0; this.events.push({ type: 'go' }); }
      return;
    }

    for (const p of this.players) {
      if (!p.alive) {
        if (this.time >= p.respawnAt) this.respawn(p);
        continue;
      }
      const inp = p.bot && this.botInput ? this.botInput(this, p, dt) : p.input;
      if (p.bot) p.input = inp;
      p.sp = Math.min(BRAWL.spMax, p.sp + BRAWL.spRegen * dt);
      if (this.time < p.sleepUntil) {
        // 睡著了：不能動、不能開槍（還是會被打退）
        this.movePlayer(p, NO_INPUT, dt);
        p.firing = false;
        p.dashHeld = !!inp.d; p.spHeld = !!inp.k;
        continue;
      }
      if (p.slipT > 0 && !p.jump) {
        // 踩到香蕉皮：滑出去、手腳亂揮，不能控制也不能開槍
        this.slide(p, dt);
        p.firing = false;
        p.dashHeld = !!inp.d; p.spHeld = !!inp.k;
        continue;
      }
      if (p.jump) this.updateJump(p, dt);
      else this.movePlayer(p, inp, dt);
      if (!p.alive) continue;
      this.aimAndFire(p, inp, dt);
      this.trySpecial(p, inp);
      this.updateNova(p);
      if (this.time < p.zenUntil) p.hp = Math.min(BRAWL.hp, p.hp + SP.zen.heal * dt);
      if (!p.jump) this.checkPads(p);
    }
    this.separatePlayers();
    this.updateBullets(dt);
    this.updateLobs(dt);
    this.updateCrates();
    this.updatePowers(dt);
    if (this.gags) this.updateGags(dt);
    if (this.time >= this.bountyAt) { this.bountyAt = this.time + 0.5; this.updateBounty(); }

    if (this.time >= this.duration) {
      this.state = 'done';
      this.events.push({ type: 'done' });
    }
  }

  // ── 搞笑突發事件 ──────────────────────────────────

  updateGags(dt) {
    if (!this.boss && this.time >= this.nextBoss) this.spawnBoss();
    if (this.boss) this.updateBoss(dt);
    if (!this.chicken && this.time >= this.nextChicken) this.spawnChicken();
    if (this.chicken) this.updateChicken(dt);
    if (this.time >= this.nextBanana) {
      this.nextBanana = this.time + between(this.rand, BRAWL.bananaEvery);
      if (this.bananas.length < BRAWL.bananaMax) this.spawnBanana();
    }
    this.checkBananas();
  }

  // 老闆巡視：從一邊走到另一邊，走一段就停下來回頭看；視線裡站著不動的人＝摸魚被抓（變慢一陣子）
  spawnBoss() {
    const dir = this.rand() < 0.5 ? 1 : -1;
    const lanes = [260, 450, 640];
    const y = lanes[Math.floor(this.rand() * lanes.length)];
    this.boss = { x: dir > 0 ? -70 : ARENA_W + 70, y, dir, face: dir, mode: 'walk', modeT: BRAWL.bossWalk, seen: [], t: 0 };
    this.events.push({ type: 'boss', dir, y });
  }

  updateBoss(dt) {
    const b = this.boss;
    b.t += dt;
    b.modeT -= dt;
    if (b.modeT <= 0) {
      if (b.mode === 'walk' && b.x > 140 && b.x < ARENA_W - 140) {
        b.mode = 'look'; b.modeT = BRAWL.bossLook; b.face = -b.dir;
        this.events.push({ type: 'bossLook', x: b.x, y: b.y });
      } else { b.mode = 'walk'; b.modeT = BRAWL.bossWalk; b.face = b.dir; }
    }
    if (b.mode === 'walk') b.x += b.dir * BRAWL.bossSpeed * dt;
    for (const p of this.players) {
      if (!p.alive || p.jump || b.seen.includes(p.id) || !this.bossSees(b, p)) continue;
      const still = Math.hypot(p.vx, p.vy) < BRAWL.bossIdle || this.time < p.sleepUntil;
      if (!still) continue;
      b.seen.push(p.id);
      p.caughtUntil = this.time + BRAWL.bossCatch;
      p.caught++;
      this.events.push({ type: 'caught', id: p.id, x: p.x, y: p.y });
    }
    if ((b.dir > 0 && b.x > ARENA_W + 80) || (b.dir < 0 && b.x < -80)) {
      this.boss = null;
      this.nextBoss = this.time + between(this.rand, BRAWL.bossEvery);
      this.events.push({ type: 'bossLeave' });
    }
  }

  bossSees(b, p) {
    const dx = p.x - b.x, dy = p.y - b.y;
    if (dx * b.face <= 0) return false;
    if (Math.hypot(dx, dy) > BRAWL.bossRange) return false;
    return Math.abs(Math.atan2(dy, Math.abs(dx))) < BRAWL.bossCone;
  }

  // 一隻雞跑進來亂竄：打中牠必殺氣大增
  spawnChicken() {
    const dir = this.rand() < 0.5 ? 1 : -1;
    const y = 200 + this.rand() * (ARENA_H - 400);
    this.chicken = { x: dir > 0 ? -24 : ARENA_W + 24, y, vx: dir * BRAWL.chickenSpeed, vy: 0, dir, t: 0, turnAt: 0.6 };
    this.events.push({ type: 'chickenIn', dir, y });
  }

  updateChicken(dt) {
    const c = this.chicken;
    c.t += dt;
    if (c.t >= c.turnAt) {
      c.turnAt = c.t + 0.35 + this.rand() * 0.5;
      c.vy = (this.rand() * 2 - 1) * BRAWL.chickenSpeed * 0.9;
      if (c.t > BRAWL.chickenLife) c.dir = c.x < ARENA_W / 2 ? -1 : 1;          // 時間到了往最近的邊跑走
      else if (c.t > 1.5 && this.rand() < 0.22) c.dir = -c.dir;                  // 慌張掉頭
      c.vx = c.dir * BRAWL.chickenSpeed * (0.7 + this.rand() * 0.5);
    }
    c.x += c.vx * dt; c.y += c.vy * dt;
    if (c.y < 70 || c.y > ARENA_H - 70) { c.vy = -c.vy; c.y = clamp(c.y, 70, ARENA_H - 70); }
    if (c.x > 0 && c.x < ARENA_W) for (const o of this.obstacles) if (!o.broken) pushOut(o, c, BRAWL.chickenR);
    for (const b of this.bullets) {
      if (b.left <= 0 || Math.hypot(b.x - c.x, b.y - c.y) > BRAWL.chickenR + b.r) continue;
      b.left = 0;                                    // 這顆子彈下一格就消失
      const owner = this.players.find((q) => q.id === b.owner);
      if (owner) { owner.sp = Math.min(BRAWL.spMax, owner.sp + BRAWL.chickenSp); owner.chickens++; }
      this.events.push({ type: 'chicken', by: b.owner, x: c.x, y: c.y });
      this.chicken = null;
      this.nextChicken = this.time + between(this.rand, BRAWL.chickenEvery);
      return;
    }
    if (c.t > 1 && (c.x < -50 || c.x > ARENA_W + 50)) {
      this.chicken = null;
      this.nextChicken = this.time + between(this.rand, BRAWL.chickenEvery);
      this.events.push({ type: 'chickenOut' });
    }
  }

  // 香蕉皮：隨機出現在空地上，踩到就滑出去
  spawnBanana() {
    for (let k = 0; k < 24; k++) {
      const x = 120 + this.rand() * (ARENA_W - 240), y = 110 + this.rand() * (ARENA_H - 220);
      if (pointBlocked(this, x, y, 30)) continue;
      if (this.pads.some((q) => Math.hypot(q.x - x, q.y - y) < 70)) continue;
      if (this.bananas.some((q) => Math.hypot(q.x - x, q.y - y) < 120)) continue;
      if (this.players.some((p) => p.alive && Math.hypot(p.x - x, p.y - y) < 90)) continue;
      const b = { id: ++this.bananaSeq, x, y, a: this.rand() * Math.PI * 2 };
      this.bananas.push(b);
      this.events.push({ type: 'banana', id: b.id, x, y });
      return b;
    }
    return null;
  }

  checkBananas() {
    for (const p of this.players) {
      if (!p.alive || p.jump || p.slipT > 0 || !this.bananas.length) continue;
      const i = this.bananas.findIndex((b) => Math.hypot(b.x - p.x, b.y - p.y) < BRAWL.radius + BRAWL.bananaR * 0.6);
      if (i < 0) continue;
      const b = this.bananas.splice(i, 1)[0];
      const sp = Math.hypot(p.vx, p.vy);
      const a = sp > 20 ? Math.atan2(p.vy, p.vx) : this.rand() * Math.PI * 2;
      p.vx = Math.cos(a) * BRAWL.slipSpeed; p.vy = Math.sin(a) * BRAWL.slipSpeed;
      p.slipT = BRAWL.slipTime; p.dashT = 0;
      p.slips++;
      this.events.push({ type: 'slip', id: p.id, x: b.x, y: b.y, banana: b.id });
    }
  }

  slide(p, dt) {
    p.slipT = Math.max(0, p.slipT - dt);
    p.x += p.vx * dt; p.y += p.vy * dt;
    const k = Math.max(0, 1 - dt * 1.6);
    p.vx *= k; p.vy *= k;
    this.keepOut(p);
  }

  inPool(p) {
    return this.pools.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < q.r);
  }

  // 移動速度倍率：武器、加速鞋、油漆池、對手的佛系結界
  speedMul(p) {
    let k = p.weapon.moveMul * (this.time < p.speedUntil ? 1.32 : 1);
    if (this.inPool(p)) k *= BRAWL.poolSlow;
    if (this.time < p.caughtUntil) k *= BRAWL.bossSlow;       // 摸魚被老闆抓到
    if (this.players.some((q) => this.foe(q, p) && q.alive && this.time < q.zenUntil && Math.hypot(q.x - p.x, q.y - p.y) < SP.zen.r)) k *= SP.zen.slow;
    if (this.turf) {
      const t = this.turfAt(p.x, p.y);
      if (t) k *= t === p.team ? BRAWL.turfOwn : BRAWL.turfFoe;
    }
    return k;
  }

  movePlayer(p, inp, dt) {
    let mx = inp.mx, my = inp.my;
    const ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; }
    p.dashCd = Math.max(0, p.dashCd - dt);
    // 衝刺：按下的那一下觸發（按住不會連發）
    if (inp.d && !p.dashHeld && p.dashCd <= 0 && p.dashT <= 0) {
      const l = Math.hypot(mx, my);
      if (l > 0.2) { p.dashX = mx / l; p.dashY = my / l; }
      else { p.dashX = Math.cos(p.aim); p.dashY = Math.sin(p.aim); }
      p.dashT = BRAWL.dashTime;
      p.dashCd = BRAWL.dashCd;
      this.events.push({ type: 'dash', id: p.id });
    }
    p.dashHeld = !!inp.d;
    if (p.dashT > 0) {
      p.dashT -= dt;
      p.vx = p.dashX * BRAWL.dashSpeed;
      p.vy = p.dashY * BRAWL.dashSpeed;
    } else {
      const sp = BRAWL.speed * this.speedMul(p);
      const k = Math.min(1, dt * 14);
      p.vx += (mx * sp - p.vx) * k;
      p.vy += (my * sp - p.vy) * k;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    this.keepOut(p);
  }

  keepOut(p) {
    const r = BRAWL.radius;
    for (let pass = 0; pass < 2; pass++) for (const o of this.obstacles) if (!o.broken) pushOut(o, p, r);
    p.x = clamp(p.x, r, ARENA_W - r);
    p.y = clamp(p.y, r, ARENA_H - r);
  }

  // ── 彈跳板 ──

  checkPads(p) {
    if (this.time < p.padCd) return;
    for (const pad of this.pads) {
      if (Math.hypot(p.x - pad.x, p.y - pad.y) > BRAWL.padR) continue;
      p.jump = { x0: p.x, y0: p.y, x1: pad.tx, y1: pad.ty, t: 0 };
      p.dashT = 0;
      pad.usedAt = this.time;
      this.events.push({ type: 'jump', id: p.id, pad: pad.id, x: pad.x, y: pad.y, tx: pad.tx, ty: pad.ty });
      return;
    }
  }

  updateJump(p, dt) {
    const j = p.jump;
    j.t += dt;
    const u = Math.min(1, j.t / BRAWL.padTime);
    const e = u * u * (3 - 2 * u);
    p.x = j.x0 + (j.x1 - j.x0) * e;
    p.y = j.y0 + (j.y1 - j.y0) * e;
    p.vx = (j.x1 - j.x0) / BRAWL.padTime;
    p.vy = (j.y1 - j.y0) / BRAWL.padTime;
    p.z = Math.sin(u * Math.PI) * BRAWL.padHeight;
    if (u < 1) return;
    p.jump = null;
    p.z = 0;
    p.vx = p.vy = 0;
    p.padCd = this.time + BRAWL.padCd;
    this.keepOut(p);
    this.events.push({ type: 'land', id: p.id, x: p.x, y: p.y, color: p.color });
    // 落地踩踏：旁邊的對手受一點傷、被彈開（塗地：落地的地方塗一圈）
    this.ink(p.x, p.y, BRAWL.stompR, p.team, p.id);
    for (const q of this.players) {
      if (!this.foe(p, q) || !q.alive || q.jump) continue;
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d < BRAWL.stompR + BRAWL.radius) this.damage(q, BRAWL.stompDmg, p.id, q.x - p.x || 1, q.y - p.y);
    }
  }

  // ── 射擊 ──

  aimAndFire(p, inp, dt) {
    const al = Math.hypot(inp.ax, inp.ay);
    const barrage = this.time < p.barrageUntil;
    p.firing = al > 0.35 || barrage;
    if (al > 0.35) p.aim = Math.atan2(inp.ay, inp.ax);
    else if (Math.hypot(inp.mx, inp.my) > 0.25) p.aim = Math.atan2(inp.my, inp.mx);
    p.cd -= dt;
    if (!p.firing || p.cd > 0 || p.dashT > 0) return;
    const w = barrage ? SP.barrage : p.weapon;
    p.cd = w.rate * (this.time < p.rapidUntil ? 0.55 : 1);
    const angles = [];
    for (let k = 0; k < w.pellets; k++) {
      const spreadPos = w.pellets > 1 ? (k / (w.pellets - 1) - 0.5) * w.spread : 0;
      angles.push(p.aim + spreadPos + (this.rand() - 0.5) * (w.pellets > 1 ? 0.06 : w.spread));
    }
    // 三向彈：左右各多一發
    if (this.time < p.tripleUntil) {
      const side = BRAWL.tripleSpread + (w.pellets > 1 ? w.spread / 2 : 0);
      angles.push(p.aim - side, p.aim + side);
    }
    for (const a of angles) {
      const spd = w.speed * (w.pellets > 1 ? 0.9 + this.rand() * 0.2 : 1);
      this.shoot(p, a, { speed: spd, dmg: w.dmg, r: w.radius, range: w.range, weapon: w.id });
    }
    this.events.push({ type: 'shot', id: p.id, weapon: w.id });
  }

  shoot(p, a, { speed, dmg, r, range, weapon, ...extra }) {
    const muzzle = BRAWL.radius + 10;
    const b = {
      x: p.x + Math.cos(a) * muzzle, y: p.y + Math.sin(a) * muzzle,
      vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
      owner: p.id, team: p.team, color: p.color, dmg, r, left: range, weapon, ...extra,
    };
    const ink = this.turf && INK[weapon];
    if (ink && ink[1]) b.drip = ink[1] * 0.6;
    this.bullets.push(b);
    return b;
  }

  // ── 必殺技 ──

  trySpecial(p, inp) {
    const press = inp.k && !p.spHeld;
    p.spHeld = !!inp.k;
    if (!press || p.sp < BRAWL.spMax) return false;
    p.sp = 0;
    p.specials += 1;
    const sp = specialOf(p.chara);
    this.events.push({ type: 'special', id: p.id, chara: p.chara, kind: sp.kind, name: sp.name, x: p.x, y: p.y, a: p.aim, color: p.color });
    if (sp.kind === 'homing') {
      const c = SP.homing;
      const foes = this.players.filter((q) => this.foe(p, q) && q.alive).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
      for (let k = 0; k < c.n; k++) {
        const a = p.aim + (k / (c.n - 1) - 0.5) * c.fan;
        this.shoot(p, a, { speed: c.speed, dmg: c.dmg, r: c.r, range: c.range, weapon: 'homing', homing: true, target: foes.length ? foes[k % Math.min(foes.length, 3)].id : null });
      }
    } else if (sp.kind === 'barrage') {
      p.barrageUntil = this.time + SP.barrage.time;
      p.cd = 0;
    } else if (sp.kind === 'pierce') {
      const c = SP.pierce;
      this.shoot(p, p.aim, { speed: c.speed, dmg: c.dmg, r: c.r, range: c.range, weapon: 'pierce', pierce: true, hitIds: [] });
    } else if (sp.kind === 'zen') {
      p.zenUntil = this.time + SP.zen.time;
      p.shield = Math.max(p.shield, SP.zen.shield);
    } else if (sp.kind === 'sleep') {
      const c = SP.sleep;
      const al = Math.hypot(inp.ax, inp.ay);
      const d = al > 0.35 ? clamp(al, 0.4, 1) * c.range : c.range * 0.75;
      const r = BRAWL.radius;
      this.lobs.push({
        owner: p.id, color: p.color, kind: 'sleep', t: 0, T: c.flight, x0: p.x, y0: p.y,
        x1: clamp(p.x + Math.cos(p.aim) * d, r, ARENA_W - r), y1: clamp(p.y + Math.sin(p.aim) * d, r, ARENA_H - r),
      });
    } else if (sp.kind === 'nova') {
      p.novaLeft = SP.nova.waves;
      p.novaAt = this.time;
    }
    return true;
  }

  updateNova(p) {
    if (p.novaLeft <= 0 || this.time < p.novaAt) return;
    const c = SP.nova;
    const wave = c.waves - p.novaLeft;
    for (let k = 0; k < c.n; k++) {
      const a = (k / c.n) * Math.PI * 2 + wave * (Math.PI / c.n);
      this.shoot(p, a, { speed: c.speed, dmg: c.dmg, r: c.r, range: c.range, weapon: 'nova' });
    }
    this.events.push({ type: 'nova', id: p.id, x: p.x, y: p.y, wave });
    p.novaLeft -= 1;
    p.novaAt = this.time + c.gap;
  }

  updateLobs(dt) {
    const keep = [];
    for (const l of this.lobs) {
      l.t += dt;
      if (l.t < l.T) { keep.push(l); continue; }
      this.sleepBomb(l);
    }
    this.lobs = keep;
  }

  // 催眠枕頭落地：範圍內的對手受傷並睡著
  sleepBomb(l) {
    const c = SP.sleep;
    this.events.push({ type: 'sleepBomb', id: l.owner, x: l.x1, y: l.y1, r: c.r, color: l.color });
    const owner = this.players.find((q) => q.id === l.owner);
    if (owner) this.ink(l.x1, l.y1, c.r * 0.75, owner.team, owner.id);
    for (const q of this.players) {
      if (q.id === l.owner || !q.alive || q.jump || (owner && !this.foe(owner, q))) continue;
      const d = Math.hypot(q.x - l.x1, q.y - l.y1);
      if (d > c.r + BRAWL.radius) continue;
      const prot = this.isProtected(q);
      this.damage(q, Math.round(c.dmg * (1 - 0.4 * Math.min(1, d / c.r))), l.owner, q.x - l.x1 || 1, q.y - l.y1);
      if (!prot && q.alive) {
        q.sleepUntil = this.time + c.time;
        q.dashT = 0; q.barrageUntil = 0; q.novaLeft = 0;
        this.events.push({ type: 'sleep', id: q.id, by: l.owner, x: q.x, y: q.y });
      }
    }
    this.blastCrates(l.x1, l.y1, c.r, c.dmg * 2, l.owner);
  }

  separatePlayers() {
    const ps = this.players.filter((p) => p.alive && !p.jump);
    const R = BRAWL.radius * 2;
    for (let i = 0; i < ps.length; i++) {
      for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i], b = ps[j];
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d < R && d > 0.001) {
          const push = (R - d) / 2;
          a.x -= (dx / d) * push; a.y -= (dy / d) * push;
          b.x += (dx / d) * push; b.y += (dy / d) * push;
        }
      }
    }
    // 互推之後可能被擠進障礙物，再推出來一次
    for (const p of ps) this.keepOut(p);
  }

  updateBullets(dt) {
    const keep = [];
    const zens = this.players.filter((p) => p.alive && this.time < p.zenUntil);
    for (const b of this.bullets) {
      if (b.homing) this.steerHoming(b, dt);
      const steps = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * dt) / 12));
      const ink = this.turf && INK[b.weapon];
      let dead = false;
      for (let s = 0; s < steps && !dead; s++) {
        const sx = (b.vx * dt) / steps, sy = (b.vy * dt) / steps;
        b.x += sx; b.y += sy;
        b.left -= Math.hypot(sx, sy);
        // 塗地：飛的路上滴漆
        if (ink && ink[1]) {
          b.drip -= Math.hypot(sx, sy);
          if (b.drip <= 0) { b.drip += ink[1]; this.ink(b.x, b.y, ink[2], b.team, b.owner); }
        }
        const a = Math.atan2(b.vy, b.vx);
        if (b.left <= 0) { dead = true; this.events.push({ type: 'splat', x: b.x, y: b.y, color: b.color, size: b.pierce ? 2 : 0.6, a }); break; }
        if (b.x < 0 || b.y < 0 || b.x > ARENA_W || b.y > ARENA_H) {
          dead = true;
          this.events.push({ type: 'splat', x: clamp(b.x, 2, ARENA_W - 2), y: clamp(b.y, 2, ARENA_H - 2), color: b.color, size: 0.8, wall: true, a });
          break;
        }
        const o = obstacleAt(this, b.x, b.y);
        if (o) {
          dead = true;
          this.events.push({ type: 'splat', x: b.x - sx, y: b.y - sy, color: b.color, size: b.pierce ? 2.2 : 0.8, wall: true, a });
          if (o.breakable) this.hitCrate(o, b.pierce ? BRAWL.crateHp : b.dmg, b.owner);
          break;
        }
        // 佛系結界：別人（塗地：敵隊）的子彈進來就停住
        if (zens.some((z) => z.id !== b.owner && !(this.teamMode && z.team === b.team) && Math.hypot(z.x - b.x, z.y - b.y) < SP.zen.r)) {
          dead = true;
          this.events.push({ type: 'splat', x: b.x, y: b.y, color: b.color, size: 0.4, zen: true, a });
          break;
        }
        for (const p of this.players) {
          if (!p.alive || p.jump || p.id === b.owner) continue;
          if (this.teamMode && p.team === b.team) continue;          // 隊友打不到隊友（子彈直接穿過去）
          if (b.pierce && b.hitIds.includes(p.id)) continue;
          if (Math.hypot(p.x - b.x, p.y - b.y) > BRAWL.radius + b.r) continue;
          this.hit(p, b);
          if (b.pierce) { b.hitIds.push(p.id); continue; }
          dead = true;
          break;
        }
      }
      if (!dead) keep.push(b);
      else if (ink) this.ink(clamp(b.x, 0, ARENA_W), clamp(b.y, 0, ARENA_H), ink[0], b.team, b.owner);   // 落點潑一灘
    }
    this.bullets = keep;
  }

  // 追蹤彩彈：慢慢轉向目標（目標倒了就換最近的對手）
  steerHoming(b, dt) {
    let t = this.players.find((q) => q.id === b.target && q.alive && !q.jump);
    if (!t) {
      let best = 700;
      t = null;
      for (const q of this.players) {
        if (q.id === b.owner || !q.alive || q.jump || (this.teamMode && q.team === b.team)) continue;
        const d = Math.hypot(q.x - b.x, q.y - b.y);
        if (d < best) { best = d; t = q; }
      }
      b.target = t ? t.id : null;
    }
    if (!t) return;
    const cur = Math.atan2(b.vy, b.vx);
    const diff = wrapAngle(Math.atan2(t.y - b.y, t.x - b.x) - cur);
    const turn = clamp(diff, -SP.homing.turn * dt, SP.homing.turn * dt);
    const sp = Math.hypot(b.vx, b.vy);
    b.vx = Math.cos(cur + turn) * sp;
    b.vy = Math.sin(cur + turn) * sp;
  }

  isProtected(p) {
    return this.time < p.protectUntil || p.dashT > 0 || !!p.jump;
  }

  hit(p, b) {
    this.events.push({ type: 'splat', x: b.x, y: b.y, color: b.color, size: b.pierce ? 1.8 : 1, a: Math.atan2(b.vy, b.vx) });
    this.damage(p, b.dmg, b.owner, b.vx, b.vy, b.weapon);
  }

  damage(p, amount, ownerId, vx = 0, vy = 0, weapon = null) {
    if (this.isProtected(p)) { this.events.push({ type: 'block', id: p.id }); return; }
    let dmg = amount;
    if (p.shield > 0) {
      const s = Math.min(p.shield, dmg);
      p.shield -= s;
      dmg -= s;
    }
    p.hp -= dmg;
    p.lastHitBy = ownerId;
    p.lastHitAt = this.time;
    // 被打退
    if (vx || vy) {
      const a = Math.atan2(vy, vx), kb = Math.min(BRAWL.knockMax, amount * BRAWL.knock);
      p.vx += Math.cos(a) * kb;
      p.vy += Math.sin(a) * kb;
    }
    // 集氣：打人的、被打的都加
    const att = this.players.find((q) => q.id === ownerId);
    if (att && att !== p) att.sp = Math.min(BRAWL.spMax, att.sp + amount * BRAWL.spDeal);
    p.sp = Math.min(BRAWL.spMax, p.sp + amount * BRAWL.spTake);
    this.events.push({ type: 'hit', id: p.id, by: ownerId, dmg: amount, x: p.x, y: p.y, a: Math.atan2(vy, vx), weapon });
    if (p.hp <= 0) this.knockOut(p, ownerId, Math.atan2(vy, vx), weapon);
  }

  // 彩漆炸彈：撿到的人身邊炸開，範圍內的對手受傷（越靠近越痛）
  explode(p) {
    this.events.push({ type: 'bomb', id: p.id, x: p.x, y: p.y, color: p.color, r: BRAWL.bombRadius });
    this.ink(p.x, p.y, BRAWL.bombRadius * 0.85, p.team, p.id);
    for (const q of this.players) {
      if (!this.foe(p, q) || !q.alive) continue;
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d > BRAWL.bombRadius + BRAWL.radius) continue;
      const k = 1 - 0.5 * Math.min(1, d / BRAWL.bombRadius);
      this.damage(q, Math.round(BRAWL.bombDmg * k), p.id, q.x - p.x, q.y - p.y);
    }
    this.blastCrates(p.x, p.y, BRAWL.bombRadius, BRAWL.bombDmg, p.id);
  }

  // ── 木箱 ──

  blastCrates(x, y, r, dmg, ownerId) {
    for (const o of this.obstacles) if (o.breakable && !o.broken && distToObstacle(o, x, y) < r) this.hitCrate(o, dmg, ownerId);
  }

  hitCrate(o, dmg, ownerId) {
    if (o.broken) return;
    o.hp -= dmg;
    o.hitAt = this.time;
    if (o.hp > 0) return;
    o.broken = true;
    o.hp = 0;
    o.backAt = this.time + BRAWL.crateBack;
    const [x, y] = obstacleCenter(o);
    this.events.push({ type: 'crate', idx: o.idx, x, y, w: o.w || o.r * 2, h: o.h || o.r * 2, by: ownerId });
    // 打破了掉一個道具
    const kinds = Object.keys(POWERS);
    this.powers.push({ id: ++this.powerSeq, kind: kinds[Math.floor(this.rand() * kinds.length)], x, y, born: this.time, crate: true });
  }

  updateCrates() {
    for (const o of this.obstacles) {
      if (!o.broken || this.time < o.backAt) continue;
      // 有人或道具在原地就晚一點再長回來（不會把人卡住）
      const busy = this.players.some((p) => p.alive && distToObstacle(o, p.x, p.y) < BRAWL.radius + 6) ||
        this.powers.some((pw) => distToObstacle(o, pw.x, pw.y) < 24);
      if (busy) { o.backAt = this.time + 1; continue; }
      o.broken = false;
      o.hp = BRAWL.crateHp;
      const [x, y] = obstacleCenter(o);
      this.events.push({ type: 'crateBack', idx: o.idx, x, y });
    }
  }

  knockOut(p, killerId, a = 0, weapon = null) {
    p.alive = false;
    p.hp = 0;
    p.shield = 0;
    p.deaths += 1;
    p.respawnAt = this.time + BRAWL.respawn;
    p.vx = p.vy = 0;
    p.dashT = 0;
    p.rapidUntil = p.speedUntil = p.tripleUntil = 0;     // 被擊倒就失去所有效果
    p.barrageUntil = p.zenUntil = p.sleepUntil = 0;
    p.novaLeft = 0;
    p.jump = null; p.z = 0;
    const ended = p.streak;
    p.streak = 0;
    const killer = this.players.find((q) => q.id === killerId);
    const byFoe = this.foe(killer, p);
    // 懸賞目標被打倒：混戰多拿分，塗地在倒下的地方潑一大灘
    const bounty = byFoe && this.bounty && this.bounty.id === p.id ? this.bounty : null;
    if (byFoe) {
      killer.ko += 1;
      killer.pts += 1 + (bounty && !this.teamMode ? bounty.bonus : 0);
      killer.sp = Math.min(BRAWL.spMax, killer.sp + BRAWL.spKo);
      this.ink(p.x, p.y, bounty ? BRAWL.turfBounty : BRAWL.turfKo, killer.team, killer.id);
    }
    this.events.push({ type: 'ko', id: p.id, by: killerId, x: p.x, y: p.y, color: killer ? killer.color : p.color, a, weapon, chara: p.chara, bounty: bounty ? bounty.bonus || 1 : 0 });
    if (bounty) {
      killer.bounties += 1;
      this.events.push({ type: 'bountyKo', id: killer.id, victim: p.id, bonus: bounty.bonus, x: p.x, y: p.y, paint: this.teamMode });
      this.bounty = null;
    }
    if (byFoe) {
      killer.streak += 1;
      killer.best = Math.max(killer.best, killer.streak);
      if (ended >= 3) this.events.push({ type: 'shutdown', id: killer.id, victim: p.id, n: ended });
      if (STREAKS[killer.streak]) this.events.push({ type: 'streak', id: killer.id, n: killer.streak, text: STREAKS[killer.streak] });
    }
    this.updateBounty();
  }

  // 復活點：選離所有對手最遠的
  respawn(p) {
    let best = null, bestD = -1;
    for (const [x, y] of p.team ? this.teamSpawns(p.team) : this.arena.spawns) {
      let d = Infinity;
      for (const q of this.players) if (this.foe(q, p) && q.alive) d = Math.min(d, Math.hypot(q.x - x, q.y - y));
      if (d > bestD) { bestD = d; best = [x, y]; }
    }
    p.x = best[0]; p.y = best[1];
    p.alive = true;
    p.hp = BRAWL.hp;
    p.shield = 0;
    p.protectUntil = this.time + BRAWL.protect;
    p.cd = 0.3;
    p.sleepUntil = 0;
    p.slipT = 0; p.caughtUntil = 0;
    this.events.push({ type: 'respawn', id: p.id });
  }

  updatePowers() {
    if (this.time >= this.nextPower) {
      this.nextPower = this.time + BRAWL.powerEvery;
      if (this.powers.length < BRAWL.powerMax) {
        for (let tries = 0; tries < 40; tries++) {
          const x = 80 + this.rand() * (ARENA_W - 160), y = 80 + this.rand() * (ARENA_H - 160);
          if (pointBlocked(this, x, y, 34)) continue;
          if (this.players.some((p) => p.alive && Math.hypot(p.x - x, p.y - y) < 120)) continue;
          if (this.powers.some((q) => Math.hypot(q.x - x, q.y - y) < 200)) continue;
          if (this.pads.some((q) => Math.hypot(q.x - x, q.y - y) < 60)) continue;
          if (this.obstacles.some((o) => o.breakable && distToObstacle(o, x, y) < 40)) continue;
          const kinds = Object.keys(POWERS);
          this.powers.push({ id: ++this.powerSeq, kind: kinds[Math.floor(this.rand() * kinds.length)], x, y, born: this.time });
          break;
        }
      }
    }
    for (const p of this.players) {
      if (!p.alive || p.jump) continue;
      for (const pw of this.powers) {
        if (pw.taken || Math.hypot(p.x - pw.x, p.y - pw.y) > BRAWL.radius + 18) continue;
        pw.taken = true;
        if (pw.kind === 'heal') p.hp = Math.min(BRAWL.hp, p.hp + 45);
        else if (pw.kind === 'shield') p.shield = 50;
        else if (pw.kind === 'rapid') p.rapidUntil = this.time + BRAWL.buffTime;
        else if (pw.kind === 'speed') p.speedUntil = this.time + BRAWL.buffTime;
        else if (pw.kind === 'triple') p.tripleUntil = this.time + BRAWL.buffTime;
        this.events.push({ type: 'power', id: p.id, kind: pw.kind, x: pw.x, y: pw.y });
        if (pw.kind === 'bomb') this.explode(p);
      }
    }
    this.powers = this.powers.filter((q) => !q.taken);
  }

  // 名次：混戰看分數（擊倒＋懸賞），一樣的話被擊倒少的在前；塗地看個人塗了多少
  standings() {
    if (this.teamMode) return [...this.players].sort((a, b) => b.painted - a.painted || b.ko - a.ko);
    return [...this.players].sort((a, b) => b.pts - a.pts || a.deaths - b.deaths);
  }

  // 地上現在有全場的幾 % 是他塗的（一位小數；同一隊加起來＝這隊塗了幾 %）
  paintPct(p) {
    return this.turf ? Math.round((p.painted / this.turf.open) * 1000) / 10 : 0;
  }

  results() {
    let place = 0, prev = null;
    const base = (p) => ({
      id: p.id, name: p.name, color: p.color, chara: p.chara, weapon: p.weapon.id, bot: p.bot, ko: p.ko, pts: p.pts, deaths: p.deaths,
      best: p.best, specials: p.specials, caught: p.caught, slips: p.slips, chickens: p.chickens, bounties: p.bounties,
    });
    if (this.teamMode) {
      // 塗地：贏的那隊都是第 1 名（平手大家都第 1），附上兩隊塗了幾 %
      const w = this.winner(), c = this.coverage();
      const red = Math.round(c.red * 1000) / 10, blue = Math.round(c.blue * 1000) / 10;
      return this.standings().map((p) => ({ ...base(p), team: p.team, paint: this.paintPct(p), red, blue, win: w, place: !w || p.team === w ? 1 : 2 }));
    }
    return this.standings().map((p, i) => {
      if (!prev || p.pts !== prev.pts || p.deaths !== prev.deaths) place = i + 1;
      prev = p;
      return { ...base(p), place };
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
