// 賽道場景：地下停車場（辦公室場地）、草原、遊樂園、埃及沙漠、夜景城市五種主題的地面、護欄配色與裝飾物，
// 以及每條賽道都有的「賽道圖」細節：編號彎道牌、彎道外側的箭頭板、路面箭頭、起跑格編號。
// 只影響畫面，不影響操控（出界減速、護欄位置在每種主題都一樣）。

import { WORLD } from './config.js';
import { cornersOf } from './track.js';
import { toGround, upright, TILT } from './oblique.js';

// 2.5D：地板壓扁的比例（1 = 平面俯視）。drawTrackScene(…, { tilt }) 時暫時設定，樹、大樓、金字塔等就改畫成立體的
let K = 1;
const up = (ctx, x, y, fn) => upright(ctx, x, y, K, fn);

const INK = '#1d1c22';

// ── 主題設定 ─────────────────────────────────────────
// wall：護欄的顏色（多個顏色會輪流出現）  runoff：柏油外的緩衝區
// curb：路緣石兩色  asphalt：路面  edge：路面白邊  center：中線虛線  letterbox：畫面外圍底色
const THEMES = {
  // 地下停車場（摸魚股份有限公司 B1）：水泥地、停車格、一根根柱子、黃黑警示護欄；天花板的燈照在路上（ceiling：沒有路燈桿）
  garage: {
    label: '地下停車場', night: true, ceiling: true,
    wall: ['#f3c93e', '#1d1c22'], runoff: '#5a5d66', curb: ['#f3c93e', '#1d1c22'],
    asphalt: '#80858f', edge: 'rgba(255,207,51,0.95)', center: 'rgba(255,255,255,0.8)',
    letterbox: '#24262d',
  },
  meadow: {
    label: '海岸草原',
    wall: ['#c8372a', '#f4efe4'], runoff: '#ebe0c4', curb: ['#c8372a', '#f4efe4'],
    asphalt: '#5d5e63', edge: 'rgba(246,239,223,0.9)', center: 'rgba(246,239,223,0.92)',
    letterbox: '#7f9e45',
  },
  park: {
    label: '彩繪樂園',
    wall: ['#e8452c', '#2ec4d0', '#f3c93e'], runoff: '#f6efdf', curb: ['#f07b22', '#f6efdf'],
    asphalt: '#57555c', edge: 'rgba(246,239,223,0.9)', center: 'rgba(243,201,62,0.85)',
    letterbox: '#4fb6c6',
  },
  desert: {
    label: '沙漠',
    wall: ['#c0502a', '#f0c27a'], runoff: '#f5dfb0', curb: ['#1f5fae', '#f3c93e'],
    asphalt: '#6a6058', edge: 'rgba(255,240,205,0.85)', center: 'rgba(243,201,62,0.85)',
    letterbox: '#d9ad62',
  },
  // 夜景城市：深藍的街區、淺灰的賽道（像桌遊的城市賽道圖），黃色邊線、路燈照出一圈一圈的光
  city: {
    label: '夜景城市', night: true,
    wall: ['#e8452c', '#f4efe4'], runoff: '#56607e', curb: ['#e8452c', '#f4efe4'],
    asphalt: '#9ea3b3', edge: 'rgba(255,207,51,0.95)', center: 'rgba(255,255,255,0.85)',
    letterbox: '#141a30',
  },
};

export function themeOf(track) {
  return THEMES[track.def && track.def.theme] || THEMES.meadow;
}

// ── 小工具 ───────────────────────────────────────────

function seeded(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function hashStr(s) {
  return s.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
}

function tracePath(ctx, track) {
  const p = track.pts;
  ctx.beginPath();
  ctx.moveTo(p[0].x, p[0].y);
  for (let i = 1; i < p.length; i++) ctx.lineTo(p[i].x, p[i].y);
  ctx.closePath();
}

// 柏油路面：碎石顆粒、磨亮的路面、彎道上的胎痕
function asphaltTexture(ctx, track) {
  const rand = seeded(hashStr(track.id) + 11);
  const at = (i, d) => [track.pts[i].x + track.nx[i] * d, track.pts[i].y + track.ny[i] * d];
  for (let k = 0; k < 2600; k++) {
    const i = Math.floor(rand() * track.n);
    const [x, y] = at(i, (rand() - 0.5) * (track.width - 16));
    ctx.fillStyle = k % 3 ? 'rgba(20,20,24,0.35)' : 'rgba(255,255,255,0.18)';
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.lineCap = 'round';
  // 彎道上的胎痕：兩條平行線
  const curvy = [];
  for (let i = 0; i < track.n; i += 4) if (Math.abs(track.curv[i]) > 0.004) curvy.push(i);
  for (let m = 0; m < Math.min(10, curvy.length); m++) {
    const i0 = curvy[Math.floor(rand() * curvy.length)];
    const len = 20 + Math.floor(rand() * 30);
    const off0 = (rand() - 0.5) * track.width * 0.5, drift = (rand() - 0.5) * track.width * 0.4;
    ctx.strokeStyle = `rgba(20,20,24,${0.18 + rand() * 0.12})`;
    ctx.lineWidth = 3;
    for (const w of [-7, 7]) {
      ctx.beginPath();
      for (let k = 0; k <= len; k++) {
        const i = (i0 + k) % track.n;
        const [x, y] = at(i, off0 + drift * Math.sin((k / len) * Math.PI) + w);
        if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
  }
}

function wallDist(track) {
  return track.half + track.runoff + 12;
}

function farFromTrack(track, x, y, minD) {
  for (let i = 0; i < track.n; i += 2) {
    const dx = x - track.pts[i].x, dy = y - track.pts[i].y;
    if (dx * dx + dy * dy < minD * minD) return false;
  }
  return true;
}

// 空地地圖：每 20 單位一格，記錄「離護欄、離畫面邊緣還有多遠」，用來找空曠處擺大型地標
function clearField(track) {
  if (track._field) return track._field;
  const cell = 20;
  const cols = Math.ceil(WORLD.w / cell), rows = Math.ceil(WORLD.h / cell);
  const f = new Float32Array(cols * rows);
  const wall = wallDist(track);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = (c + 0.5) * cell, y = (r + 0.5) * cell;
      let m = Infinity;
      for (let i = 0; i < track.n; i += 2) {
        const dx = x - track.pts[i].x, dy = y - track.pts[i].y;
        const d = dx * dx + dy * dy;
        if (d < m) m = d;
      }
      const edge = Math.min(x, y, WORLD.w - x, WORLD.h - y);
      f[r * cols + c] = Math.min(Math.sqrt(m) - wall, edge + 8);
    }
  }
  track._field = { cell, cols, rows, f };
  return track._field;
}

// 主機畫面左上角（圈數）和右上角（排名）會蓋住這兩塊，地標不要擺在那裡
function underHud(x, y, r) {
  return (x - r < 300 && y - r < 210) || (x + r > WORLD.w - 330 && y - r < 330);
}

// 依序替每個地標找位置：越空曠、離其他地標越遠越好；找不到就縮小一點再找
function placeBig(track, rand, wishes, pre = []) {
  const F = clearField(track);
  const placed = [];
  for (const w of wishes) {
    let r = w.r;
    let spot = null;
    while (!spot && r >= w.min) {
      let best = -Infinity;
      for (let k = 0; k < F.f.length; k++) {
        const c = F.f[k];
        if (c < r) continue;
        const x = ((k % F.cols) + 0.5) * F.cell, y = (Math.floor(k / F.cols) + 0.5) * F.cell;
        if (underHud(x, y, r)) continue;
        let gap = 400;
        for (const p of placed) gap = Math.min(gap, Math.hypot(p.x - x, p.y - y) - p.r - r - 16);
        for (const p of pre) gap = Math.min(gap, Math.hypot(p.x - x, p.y - y) - p.r - r - 8);
        if (gap < 0) continue;
        const score = Math.min(c - r, 160) + gap * 0.35 + rand() * 8;
        if (score > best) { best = score; spot = { x, y }; }
      }
      if (!spot) r *= 0.86;
    }
    if (spot) placed.push({ ...w, ...spot, r });
  }
  return placed;
}

// 隨機撒小型裝飾（樹、攤販、石頭…），避開賽道和已經擺好的東西
function scatter(track, rand, count, size, avoid, tries = 2500) {
  const out = [];
  const wall = wallDist(track);
  for (let k = 0; k < tries && out.length < count; k++) {
    const x = 24 + rand() * (WORLD.w - 48), y = 24 + rand() * (WORLD.h - 48);
    const r = size * (0.8 + rand() * 0.45);
    if (avoid.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + r + 10)) continue;
    if (out.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + r + 8)) continue;
    if (!farFromTrack(track, x, y, wall + r)) continue;
    out.push({ x, y, r });
  }
  return out;
}

// 急彎外側的位置（擺輪胎堆／氣球／石塊）
function cornerSpots(track) {
  const spots = [];
  const wall = track.half + track.runoff;
  for (let i = 0; i < track.n; i += 9) {
    if (track.curv[i] < 0.0055) continue;
    const a = (i - 3 + track.n) % track.n, b = (i + 3) % track.n;
    let d = Math.atan2(track.ty[b], track.tx[b]) - Math.atan2(track.ty[a], track.tx[a]);
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const side = d > 0 ? -1 : 1;                    // 右彎的外側在左邊
    const off = side * (wall + 22);
    const x = track.pts[i].x + track.nx[i] * off, y = track.pts[i].y + track.ny[i] * off;
    if (x < 20 || y < 20 || x > WORLD.w - 20 || y > WORLD.h - 20) continue;
    if (!farFromTrack(track, x, y, wall + 14)) continue;
    if (spots.some((t) => Math.hypot(t.x - x, t.y - y) < 40)) continue;
    spots.push({ x, y, r: 20, a: Math.atan2(track.ty[i], track.tx[i]) });
  }
  return spots;
}

const pick = (rand, arr) => arr[Math.floor(rand() * arr.length)];

// ── 賽道圖細節：彎道編號牌、箭頭板、路面箭頭、路燈 ──

const TAG_H = 34;
function fieldAt(F, x, y) {
  const c = Math.floor(x / F.cell), r = Math.floor(y / F.cell);
  if (c < 0 || r < 0 || c >= F.cols || r >= F.rows) return -1;
  return F.f[r * F.cols + c];
}

// 像桌遊賽道圖的黃色彎道牌：「① 燈塔大彎」，擺在彎道外側（擺不下就放內側），用一條細線指向彎心
function cornerTags(track) {
  const F = clearField(track);
  const wall = wallDist(track);
  const tags = [];
  for (const c of cornersOf(track)) {
    let tw = 0;
    for (const ch of c.name) tw += /[ -~]/.test(ch) ? 0.56 : 1;
    const h = TAG_H, w = Math.round(h + 12 + tw * h * 0.52);
    const fits = (x, y) => {
      for (let i = 0; i <= 4; i++) {
        for (let j = 0; j <= 2; j++) {
          const px = x - w / 2 + (w * i) / 4, py = y - h / 2 + (h * j) / 2;
          if (px < 8 || py < 8 || px > WORLD.w - 8 || py > WORLD.h - 8 || fieldAt(F, px, py) < 12) return false;
        }
      }
      return !underHud(x, y, w / 2) && !tags.some((t) => Math.abs(t.x - x) < (t.w + w) / 2 + 10 && Math.abs(t.y - y) < (t.h + h) / 2 + 10);
    };
    let spot = null;
    search: for (const side of [c.side, -c.side]) {
      for (const di of [0, -5, 5, -10, 10, -15, 15]) {
        const i = (c.i + di + track.n) % track.n;
        const nx = track.nx[i] * side, ny = track.ny[i] * side;
        const ext = Math.abs(nx) * w / 2 + Math.abs(ny) * h / 2;
        for (const extra of [16, 36, 60, 90]) {
          const d = wall + extra + ext;
          const x = track.pts[i].x + nx * d, y = track.pts[i].y + ny * d;
          if (!fits(x, y)) continue;
          const ad = track.half + track.runoff + 18;
          spot = { kind: 'tag', x, y, w, h, r: Math.hypot(w, h) / 2, num: c.num, name: c.name, ax: track.pts[i].x + nx * ad, ay: track.pts[i].y + ny * ad };
          break search;
        }
      }
    }
    if (spot) tags.push(spot);
  }
  return tags;
}

// 急彎外側一整排黃底黑箭頭的板子（指向行進方向）
function chevronBoards(track) {
  const out = [];
  const { n } = track;
  const d0 = track.half + track.runoff + 8;
  for (const c of cornersOf(track)) {
    if (Math.abs(c.deg) < 70 && c.r > 115) continue;
    const len = (c.to - c.from + n) % n;
    for (let q = 0; q <= len; q += 3) {
      const i = (c.from + q) % n;
      const di = Math.abs(i - c.i);
      if (Math.min(di, n - di) > 16) continue;
      const x = track.pts[i].x + track.nx[i] * c.side * d0, y = track.pts[i].y + track.ny[i] * c.side * d0;
      if (x < 12 || y < 12 || x > WORLD.w - 12 || y > WORLD.h - 12) continue;
      if (!farFromTrack(track, x, y, track.half + track.runoff + 2)) continue;
      out.push({ x, y, a: Math.atan2(track.ty[i], track.tx[i]) });
    }
  }
  return out;
}

// 直線中段漆在路面上的黃色箭頭 >>>（避開起跑格）
function roadArrows(track) {
  const { n } = track;
  const cs = cornersOf(track);
  const out = [];
  const nearStart = (i) => i > n - Math.ceil(200 / track.ds) || i < Math.ceil(60 / track.ds);
  for (let j = 0; j < cs.length; j++) {
    const a = cs[j].to, b = cs[(j + 1) % cs.length].from;
    const len = (b - a + n) % n;
    if (len < 22) continue;
    for (const f of [0.5, 0.3, 0.72]) {
      const i = (a + Math.round(len * f)) % n;
      if (!nearStart(i)) { out.push(i); break; }
    }
  }
  if (!cs.length) for (const f of [0.22, 0.47, 0.72]) out.push(Math.floor(n * f));
  return out;
}

// 夜景：沿著賽道外側每隔一段立一支路燈（左右交錯）
function lampPosts(track) {
  const out = [];
  const d = track.half + track.runoff + 26;
  const step = Math.round(118 / track.ds);
  for (let i = 0, k = 0; i < track.n; i += step, k++) {
    const pref = k % 2 ? 1 : -1;
    for (const side of [pref, -pref]) {
      const x = track.pts[i].x + track.nx[i] * side * d, y = track.pts[i].y + track.ny[i] * side * d;
      if (x < 10 || y < 10 || x > WORLD.w - 10 || y > WORLD.h - 10) continue;
      if (!farFromTrack(track, x, y, track.half + track.runoff + 18)) continue;
      out.push({ x, y, r: 10, i, side });
      break;
    }
  }
  return out;
}

// 夜景城市的街區：棋盤狀的道路，空出來的街區蓋大樓或小公園
const CITY = { pitch: 150, road: 30, ox: -42, oy: -58 };
const ROOFS = [['#3d4a7a', '#5b6aa3'], ['#4a3d6e', '#6c5c99'], ['#2f5d6e', '#4c8296'], ['#5b4766', '#86699a'], ['#3b5a52', '#5a8274'], ['#444c66', '#6a7392']];
function cityLots(track, rand, avoid) {
  const wall = wallDist(track);
  const inner = CITY.pitch - CITY.road;
  const clear = (x, y, w, h) => {
    if (avoid.some((a) => {
      const cx = Math.max(x, Math.min(a.x, x + w)), cy = Math.max(y, Math.min(a.y, y + h));
      return Math.hypot(a.x - cx, a.y - cy) < a.r + 6;
    })) return false;
    const sx = Math.max(1, Math.ceil(w / 22)), sy = Math.max(1, Math.ceil(h / 22));
    for (let i = 0; i <= sx; i++) {
      for (let j = 0; j <= sy; j++) {
        const px = x + (w * i) / sx, py = y + (h * j) / sy;
        if (px < -40 || py < -40 || px > WORLD.w + 40 || py > WORLD.h + 40) continue;
        if (!farFromTrack(track, px, py, wall + 10)) return false;
      }
    }
    return true;
  };
  const lots = [];
  const bld = (x, y, w, h, lv) => ({ kind: 'bldg', x, y, w, h, lv, c: pick(rand, ROOFS), seed: rand(), cx: x + w / 2, cy: y + h / 2 });
  const cols = Math.ceil((WORLD.w - CITY.ox) / CITY.pitch) + 1, rows = Math.ceil((WORLD.h - CITY.oy) / CITY.pitch) + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = CITY.ox + c * CITY.pitch + CITY.road / 2, y = CITY.oy + r * CITY.pitch + CITY.road / 2;
      if (x > WORLD.w || y > WORLD.h || x + inner < 0 || y + inner < 0) continue;
      if (clear(x, y, inner, inner)) {
        const u = rand();
        if (u < 0.14) lots.push({ kind: 'citypark', x, y, w: inner, h: inner, seed: rand(), cx: x + inner / 2, cy: y + inner / 2 });
        else if (u < 0.55) {
          const g = 10, k = Math.round(inner * (0.38 + rand() * 0.24));
          if (rand() < 0.5) { lots.push(bld(x + 6, y + 6, k - g / 2 - 6, inner - 12, 1 + Math.floor(rand() * 3))); lots.push(bld(x + k + g / 2, y + 6, inner - k - g / 2 - 6, inner - 12, 1 + Math.floor(rand() * 4))); }
          else { lots.push(bld(x + 6, y + 6, inner - 12, k - g / 2 - 6, 1 + Math.floor(rand() * 3))); lots.push(bld(x + 6, y + k + g / 2, inner - 12, inner - k - g / 2 - 6, 1 + Math.floor(rand() * 4))); }
        } else lots.push(bld(x + 7, y + 7, inner - 14, inner - 14, 2 + Math.floor(rand() * 4)));
      } else {
        const q = inner / 2;
        for (const [qx, qy] of [[0, 0], [q, 0], [0, q], [q, q]]) {
          const bx = x + qx + 5, by = y + qy + 5, bw = q - 10;
          if (!clear(bx, by, bw, bw)) continue;
          lots.push(rand() < 0.3
            ? { kind: 'citypark', x: bx, y: by, w: bw, h: bw, seed: rand(), cx: bx + bw / 2, cy: by + bw / 2 }
            : bld(bx, by, bw, bw, 1 + Math.floor(rand() * 2)));
        }
      }
    }
  }
  // 最大的一棟頂樓畫停機坪
  let top = null;
  for (const l of lots) if (l.kind === 'bldg' && (!top || l.w * l.h > top.w * top.h)) top = l;
  if (top) { top.helipad = true; top.lv = 5; }
  return lots;
}

// 每條賽道的裝飾只算一次
function decorFor(track) {
  if (track._decor) return track._decor;
  const theme = (track.def && track.def.theme) || 'meadow';
  const rand = seeded(hashStr(track.id));
  const tags = cornerTags(track);
  const night = !!(THEMES[theme] && THEMES[theme].night);
  const lamps = night ? lampPosts(track) : [];
  const corners = cornerSpots(track).filter((c) => !tags.some((t) => Math.abs(t.x - c.x) < t.w / 2 + 24 && Math.abs(t.y - c.y) < t.h / 2 + 24));
  const keep = [...tags, ...lamps];
  let big = [], small = [], dots = [];

  if (theme === 'garage') {
    // 柱子照停車場的格線排（A1、B2…），避開賽道
    const wall = wallDist(track);
    for (let gx = 100, c = 0; gx < WORLD.w; gx += 200, c++) {
      for (let gy = 110, r = 0; gy < WORLD.h; gy += 230, r++) {
        const pr = 22;
        if (gx - pr < 0 || gy - pr < 0 || gx + pr > WORLD.w || gy + pr > WORLD.h) continue;
        if (farFromTrack(track, gx, gy, wall + pr + 6)) big.push({ kind: 'pillar', x: gx, y: gy, r: pr, label: 'ABCDEFGH'[c] + (r + 1) });
      }
    }
    // 停好的車（停車格裡，有空有滿）
    const avoid = [...big, ...corners, ...keep];
    const colors = ['#e8452c', '#f4efe4', '#2a5db0', '#3a3d45', '#f3c93e', '#8fa1b3', '#3fa34d'];
    for (let gy = 60; gy < WORLD.h; gy += 115) {
      for (let gx = 40; gx < WORLD.w; gx += 50) {
        if (rand() < 0.42) continue;
        const r = 26;
        if (gx < 26 || gy < 30 || gx > WORLD.w - 26 || gy > WORLD.h - 30) continue;
        if (avoid.some((p) => Math.hypot(p.x - gx, p.y - gy) < p.r + r + 4)) continue;
        if (!farFromTrack(track, gx, gy, wall + r)) continue;
        small.push({ kind: 'parked', x: gx, y: gy, r, c: pick(rand, colors), flip: rand() < 0.5 });
      }
    }
    for (const c of corners) c.kind = 'cones';
    // 地上的油漬
    for (let k = 0; k < 600 && dots.length < 40; k++) {
      const x = rand() * WORLD.w, y = rand() * WORLD.h;
      if (farFromTrack(track, x, y, track.half + track.runoff + 16)) dots.push({ x, y, c: 'rgba(18,18,28,0.32)', r: 4 + rand() * 9 });
    }
  } else if (theme === 'city') {
    big = placeBig(track, rand, [
      { kind: 'plaza', r: 96, min: 62 },
      { kind: 'neon', r: 58, min: 40 },
    ], keep);
    const lots = cityLots(track, rand, [...big, ...keep, ...corners]);
    big = [...big, ...lots];
    for (const c of corners) c.kind = 'tires';
    // 街上的車燈、霓虹的小光點
    const lc = ['#ffd66b', '#ff7ab0', '#5fe3ff', '#ffd66b'];
    for (let k = 0; k < 900 && dots.length < 70; k++) {
      const x = rand() * WORLD.w, y = rand() * WORLD.h;
      const onRoad = Math.abs(((x - CITY.ox + CITY.pitch * 10) % CITY.pitch)) < 10 || Math.abs(((y - CITY.oy + CITY.pitch * 10) % CITY.pitch)) < 10;
      if (onRoad && farFromTrack(track, x, y, track.half + track.runoff + 20)) dots.push({ x, y, c: lc[k % lc.length], r: 2.2, glow: true });
    }
  } else if (theme === 'park') {
    big = placeBig(track, rand, [
      { kind: 'ferris', r: 100, min: 60 },
      { kind: 'carousel', r: 62, min: 40 },
      { kind: 'tent', r: 48, min: 30, c: ['#e8452c', '#f4ecd0'] },
      { kind: 'tent', r: 42, min: 28, c: ['#2ec4d0', '#f4ecd0'] },
      { kind: 'tent', r: 36, min: 26, c: ['#f3c93e', '#1f5fae'] },
    ], keep);
    const avoid = [...big, ...corners, ...keep];
    const stands = scatter(track, rand, 7, 15, avoid).map((s) => ({ ...s, kind: 'stand', c: pick(rand, ['#e8452c', '#2ec4d0', '#1f5fae', '#f07b22']) }));
    const trees = scatter(track, rand, 34, 15, [...avoid, ...stands]).map((s) => ({ ...s, kind: 'lolly', c: pick(rand, ['pink', 'purple', 'mint']) }));
    small = [...stands, ...trees];
    for (const c of corners) c.kind = 'balloons';
    // 油漆噴點
    const dc = ['#e8452c', '#f3c93e', '#1f5fae', '#f6efdf', '#f07b22'];
    for (let k = 0; k < 900 && dots.length < 160; k++) {
      const x = rand() * WORLD.w, y = rand() * WORLD.h;
      if (farFromTrack(track, x, y, track.half + track.runoff + 16)) dots.push({ x, y, c: dc[k % dc.length], r: 1.5 + rand() * 3 });
    }
  } else if (theme === 'desert') {
    big = placeBig(track, rand, [
      { kind: 'pyramid', r: 130, min: 70 },
      { kind: 'pyramid', r: 95, min: 55 },
      { kind: 'pyramid', r: 70, min: 42 },
      { kind: 'oasis', r: 72, min: 46 },
      { kind: 'obelisk', r: 24, min: 18 },
      { kind: 'obelisk', r: 24, min: 18 },
    ], keep);
    const avoid = [...big, ...corners, ...keep];
    const palms = scatter(track, rand, 16, 17, avoid).map((s) => ({ ...s, kind: 'palm' }));
    const rocks = scatter(track, rand, 22, 9, [...avoid, ...palms]).map((s) => ({ ...s, kind: 'rock', seed: rand() }));
    small = [...rocks, ...palms];
    for (const c of corners) c.kind = 'blocks';
  } else {
    const trees = scatter(track, rand, 60, 20, [...corners, ...keep]).map((s) => ({ ...s, kind: 'tree' }));
    small = trees;
    for (const c of corners) c.kind = 'tires';
    // 草地上的小花
    const fc = ['#f6efdf', '#f3c93e', '#f6efdf', '#e8452c'];
    for (let k = 0; k < 600 && dots.length < 120; k++) {
      const x = rand() * WORLD.w, y = rand() * WORLD.h;
      if (farFromTrack(track, x, y, track.half + track.runoff + 16)) dots.push({ x, y, c: fc[k % fc.length], r: 2.2 + rand() * 1.2 });
    }
  }
  // 由上往下畫，前面的東西蓋住後面的
  big.sort((a, b) => a.y - b.y);
  small.sort((a, b) => a.y - b.y);
  track._decor = { big, small, corners, dots, tags, lamps, chevrons: chevronBoards(track), arrows: roadArrows(track) };
  return track._decor;
}

// ── 地面 ─────────────────────────────────────────────

// 油畫筆觸：許多短而厚的筆刷，方向大致一致（像調色刀抹出來的）
function brushStrokes(ctx, rand, n, colors, { len = [14, 34], width = [6, 12], angle = -0.9, spread = 0.8, alpha = [0.35, 0.6] } = {}) {
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = rand() * WORLD.w, y = rand() * WORLD.h;
    const a = angle + (rand() - 0.5) * spread;
    const l = len[0] + rand() * (len[1] - len[0]);
    ctx.strokeStyle = colors[Math.floor(rand() * colors.length)];
    ctx.globalAlpha = alpha[0] + rand() * (alpha[1] - alpha[0]);
    ctx.lineWidth = width[0] + rand() * (width[1] - width[0]);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (rand() - 0.5) * 6, y + Math.sin(a) * l * 0.5 + (rand() - 0.5) * 6, x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function softBlobs(ctx, rand, n, color, rMin, rMax, alpha) {
  for (let i = 0; i < n; i++) {
    const x = rand() * WORLD.w, y = rand() * WORLD.h, r = rMin + rand() * (rMax - rMin);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color.replace('A', alpha));
    g.addColorStop(1, color.replace('A', 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
}

// 海岸草原：橄欖綠草地＋深淺不一的色塊（漫畫上色）＋草的排線
function groundMeadow(ctx) {
  const rand = seeded(1128);
  ctx.fillStyle = '#86a447';
  ctx.fillRect(0, 0, WORLD.w, WORLD.h);
  softBlobs(ctx, rand, 16, 'rgba(176,168,78,A)', 110, 230, 0.55);
  // 深色的雲影：大塊、邊緣清楚
  ctx.fillStyle = 'rgba(60,90,30,0.2)';
  for (let i = 0; i < 10; i++) {
    const x = rand() * WORLD.w, y = rand() * WORLD.h;
    ctx.beginPath();
    for (let k = 0; k < 4; k++) ctx.ellipse(x + (k - 1.5) * 55, y + Math.sin(k * 2) * 22, 80 + rand() * 40, 44 + rand() * 20, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  brushStrokes(ctx, rand, 1900, ['#7c9a40', '#93ad52', '#6c8a36', '#a5b45a'], { len: [10, 24], width: [4, 8], angle: -1.3, spread: 0.5, alpha: [0.35, 0.6] });
  // 草的排線
  ctx.strokeStyle = 'rgba(45,60,20,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < 1100; i++) {
    const x = rand() * WORLD.w, y = rand() * WORLD.h;
    ctx.moveTo(x, y); ctx.lineTo(x + 1.5, y - 6 - rand() * 5);
    ctx.moveTo(x + 4, y); ctx.lineTo(x + 6.5, y - 4 - rand() * 4);
  }
  ctx.stroke();
}

// 彩繪樂園：土耳其藍與奶油色交錯的木地板，到處是剝落的油漆
function groundPark(ctx) {
  const rand = seeded(77);
  const plank = 46;
  for (let y = 0, r = 0; y < WORLD.h; y += plank, r++) {
    let x = -rand() * 200;
    while (x < WORLD.w) {
      const len = 160 + rand() * 220;
      const c = (r + Math.floor(x / 97)) % 3;
      ctx.fillStyle = c === 0 ? '#4cc3cf' : c === 1 ? '#f2e6cc' : '#3fb0c0';
      ctx.fillRect(x, y, len, plank);
      ctx.strokeStyle = 'rgba(29,28,34,0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, len, plank);
      x += len;
    }
  }
  // 木紋
  ctx.strokeStyle = 'rgba(29,28,34,0.12)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < 500; i++) {
    const x = rand() * WORLD.w, y = Math.floor(rand() * (WORLD.h / plank)) * plank + 8 + rand() * (plank - 16);
    ctx.moveTo(x, y); ctx.lineTo(x + 30 + rand() * 60, y + (rand() - 0.5) * 3);
  }
  ctx.stroke();
  // 剝落的油漆：露出底下的木頭或另一層顏色
  for (let i = 0; i < 160; i++) {
    const x = rand() * WORLD.w, y = rand() * WORLD.h, r = 4 + rand() * 12;
    ctx.fillStyle = rand() < 0.5 ? '#9a6a44' : rand() < 0.5 ? '#e8452c' : '#f6efdf';
    ctx.beginPath();
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2, rr = r * (0.5 + rand() * 0.7);
      if (k) ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.6); else ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.6);
    }
    ctx.closePath(); ctx.fill();
  }
  // 斜斜的日照陰影
  ctx.fillStyle = 'rgba(29,40,60,0.14)';
  for (let i = 0; i < 6; i++) {
    const x = rand() * WORLD.w;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 120, 0); ctx.lineTo(x - 260, WORLD.h); ctx.lineTo(x - 380, WORLD.h); ctx.closePath(); ctx.fill();
  }
}

// 沙漠：暖色沙地＋沙丘波紋
function groundDesert(ctx) {
  ctx.fillStyle = '#efc985';
  ctx.fillRect(0, 0, WORLD.w, WORLD.h);
  ctx.lineCap = 'round';
  for (let y0 = 20; y0 < WORLD.h + 60; y0 += 64) {
    const wave = (shift) => {
      ctx.beginPath();
      for (let x = -20; x <= WORLD.w + 20; x += 20) {
        const y = y0 + shift + 15 * Math.sin(x / 130 + y0 * 0.05) + 6 * Math.sin(x / 47 + y0);
        if (x === -20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };
    ctx.strokeStyle = 'rgba(196,130,60,0.5)';
    ctx.lineWidth = 9;
    wave(0);
    ctx.strokeStyle = 'rgba(255,236,190,0.75)';
    ctx.lineWidth = 3;
    wave(-6);
  }
  brushStrokes(ctx, seeded(5), 900, ['#f3d496', '#d9a85e', '#f6e2b0'], { len: [10, 26], width: [4, 8], angle: 0.15, spread: 0.4, alpha: [0.2, 0.4] });
}

// 夜景城市：深藍色的棋盤街道、人行道、斑馬線、路面的黃色分隔線
function groundCity(ctx) {
  const rand = seeded(5150);
  const P = CITY.pitch, road = CITY.road, inner = P - road;
  ctx.fillStyle = '#1b2240';
  ctx.fillRect(0, 0, WORLD.w, WORLD.h);
  const cols = Math.ceil((WORLD.w - CITY.ox) / P) + 1, rows = Math.ceil((WORLD.h - CITY.oy) / P) + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = CITY.ox + c * P + road / 2, y = CITY.oy + r * P + road / 2;
      ctx.fillStyle = '#323d62';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x - 4, y - 4, inner + 8, inner + 8, 12); else ctx.rect(x - 4, y - 4, inner + 8, inner + 8);
      ctx.fill();
      ctx.fillStyle = '#242c4c';
      ctx.fillRect(x + 3, y + 3, inner - 6, inner - 6);
    }
  }
  // 路中間的黃色虛線
  ctx.strokeStyle = 'rgba(255,207,51,0.32)';
  ctx.lineWidth = 2;
  ctx.setLineDash([12, 14]);
  ctx.beginPath();
  for (let c = 0; c <= cols; c++) { const x = CITY.ox + c * P; ctx.moveTo(x, 0); ctx.lineTo(x, WORLD.h); }
  for (let r = 0; r <= rows; r++) { const y = CITY.oy + r * P; ctx.moveTo(0, y); ctx.lineTo(WORLD.w, y); }
  ctx.stroke();
  ctx.setLineDash([]);
  // 路口的斑馬線
  ctx.fillStyle = 'rgba(230,236,255,0.22)';
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const X = CITY.ox + c * P, Y = CITY.oy + r * P;
      for (let k = -2; k <= 2; k++) {
        ctx.fillRect(X + k * 6 - 2, Y - road / 2 - 14, 3.5, 10);
        ctx.fillRect(X - road / 2 - 14, Y + k * 6 - 2, 10, 3.5);
      }
    }
  }
  // 柏油上的反光
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = i % 3 ? 'rgba(0,0,10,0.28)' : 'rgba(160,180,255,0.1)';
    ctx.fillRect(rand() * WORLD.w, rand() * WORLD.h, 2, 2);
  }
}

// 地下停車場：水泥板、停車格白線與格號、黃色行人通道、白色箭頭
function groundGarage(ctx) {
  const rand = seeded(4242);
  ctx.fillStyle = '#3e4148'; ctx.fillRect(0, 0, WORLD.w, WORLD.h);
  for (let y = 0; y < WORLD.h; y += 100) {
    for (let x = 0; x < WORLD.w; x += 100) {
      const v = Math.round((rand() - 0.5) * 10);
      ctx.fillStyle = `rgb(${82 + v},${86 + v},${94 + v})`;
      ctx.fillRect(x + 1, y + 1, 98, 98);
    }
  }
  for (let i = 0; i < 1500; i++) { ctx.fillStyle = i % 3 ? 'rgba(20,20,30,0.25)' : 'rgba(255,255,255,0.08)'; ctx.fillRect(rand() * WORLD.w, rand() * WORLD.h, 2, 2); }
  // 停車格
  ctx.strokeStyle = 'rgba(240,240,232,0.75)'; ctx.lineWidth = 3;
  ctx.beginPath();
  for (let gy = 60; gy < WORLD.h + 60; gy += 115) {
    for (let x = 15; x < WORLD.w; x += 50) { ctx.moveTo(x, gy - 33); ctx.lineTo(x, gy + 33); }
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(240,240,232,0.45)';
  ctx.font = '900 10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let n = 1;
  for (let gy = 60; gy < WORLD.h; gy += 115) for (let x = 40; x < WORLD.w; x += 50) ctx.fillText(String(n++).padStart(3, '0'), x, gy + 27);
  // 行人通道（黃色斜線）
  for (const y of [117, 462, 807]) {
    ctx.save(); ctx.beginPath(); ctx.rect(0, y - 9, WORLD.w, 18); ctx.clip();
    ctx.fillStyle = 'rgba(243,201,62,0.35)';
    for (let x = -20; x < WORLD.w; x += 22) { ctx.beginPath(); ctx.moveTo(x, y + 9); ctx.lineTo(x + 10, y + 9); ctx.lineTo(x + 28, y - 9); ctx.lineTo(x + 18, y - 9); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }
}

const GROUNDS = { garage: groundGarage, meadow: groundMeadow, park: groundPark, desert: groundDesert, city: groundCity };

function drawDots(ctx, dots) {
  for (const d of dots) {
    if (d.glow) {
      const g = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.r * 4);
      g.addColorStop(0, d.c);
      g.addColorStop(0.35, d.c + '88');
      g.addColorStop(1, d.c + '00');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r * 4, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = d.c;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// ── 裝飾物（俯視卡通風，深藍描邊） ───────────────────

function shadowEllipse(ctx, x, y, rx, ry, a = 0.22) {
  ctx.fillStyle = `rgba(40,20,0,${a})`;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
}

function drawTree(ctx, t, base, light, { shadow = true } = {}) {
  const rand = seeded(Math.round(t.x * 13 + t.y * 7));
  const n = 7 + Math.floor(rand() * 3);
  const lumps = [[0, 0, t.r * 0.78]];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + rand() * 0.4;
    lumps.push([Math.cos(a) * t.r * 0.62, Math.sin(a) * t.r * 0.62, t.r * (0.36 + rand() * 0.12)]);
  }
  const each = (fn) => { for (const [dx, dy, r] of lumps) { ctx.beginPath(); ctx.arc(t.x + dx, t.y + dy, r, 0, Math.PI * 2); fn(); } };
  // 地上的斜線影子
  if (shadow) {
    ctx.save();
    ctx.translate(t.r * 0.28, t.r * 0.34);
    ctx.fillStyle = 'rgba(30,45,15,0.3)';
    each(() => ctx.fill());
    ctx.restore();
  }
  // 外圈墨線（先畫粗線，再用底色蓋掉裡面）
  ctx.strokeStyle = INK; ctx.lineWidth = Math.max(3, t.r * 0.14);
  each(() => ctx.stroke());
  ctx.fillStyle = base;
  each(() => ctx.fill());
  // 背光面（右下）
  ctx.save();
  ctx.beginPath();
  for (const [dx, dy, r] of lumps) { ctx.moveTo(t.x + dx + r, t.y + dy); ctx.arc(t.x + dx, t.y + dy, r, 0, Math.PI * 2); }
  ctx.clip();
  ctx.fillStyle = 'rgba(20,40,15,0.32)';
  ctx.beginPath(); ctx.arc(t.x + t.r * 0.42, t.y + t.r * 0.48, t.r * 0.9, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // 受光的小團（左上）
  ctx.fillStyle = light;
  for (const [dx, dy, r] of lumps) {
    if (dx + dy > t.r * 0.2) continue;
    ctx.beginPath(); ctx.arc(t.x + dx - r * 0.18, t.y + dy - r * 0.2, r * 0.55, 0, Math.PI * 2); ctx.fill();
  }
  // 葉子的小捲線
  ctx.strokeStyle = 'rgba(29,28,34,0.55)'; ctx.lineWidth = Math.max(1.2, t.r * 0.06); ctx.lineCap = 'round';
  for (let k = 0; k < 4; k++) {
    const a = rand() * Math.PI * 2, d = rand() * t.r * 0.6;
    const x = t.x + Math.cos(a) * d, y = t.y + Math.sin(a) * d;
    ctx.beginPath(); ctx.arc(x, y, t.r * 0.16, Math.PI * 0.1, Math.PI * 0.9); ctx.stroke();
  }
}

const LOLLY = { pink: ['#2ec4d0', '#bff2f4'], purple: ['#e8452c', '#ffb59a'], mint: ['#5f9e3a', '#c8e47a'] };

function drawTires(ctx, t) {
  for (const [ox, oy] of [[-9, 0], [9, 0], [0, -11]]) {
    const x = t.x + ox * Math.cos(t.a) - oy * Math.sin(t.a), y = t.y + ox * Math.sin(t.a) + oy * Math.cos(t.a);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.arc(x + 3, y + 4, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2b2f3a';
    ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#8a93a8';
    ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill();
  }
}

// 三角錐（彎道外側）
function drawCones(ctx, t) {
  for (const [ox, oy] of [[-10, 2], [10, 2], [0, -12]]) {
    const x = t.x + ox, y = t.y + oy;
    if (K !== 1) {
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(x + 4, y + 2, 9, 4, 0, 0, Math.PI * 2); ctx.fill();
      up(ctx, x, y, () => {
        ctx.fillStyle = '#2b2f3a'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
        ctx.fillRect(x - 9, y - 3, 18, 4); ctx.strokeRect(x - 9, y - 3, 18, 4);
        ctx.fillStyle = '#f07b22'; ctx.beginPath(); ctx.moveTo(x - 7, y - 3); ctx.lineTo(x, y - 24); ctx.lineTo(x + 7, y - 3); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#f4efe4'; ctx.fillRect(x - 4.5, y - 13, 9, 3.5);
      });
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.arc(x + 3, y + 4, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2b2f3a'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.fillRect(x - 8, y - 8, 16, 16); ctx.strokeRect(x - 8, y - 8, 16, 16);
      ctx.fillStyle = '#f07b22'; ctx.beginPath(); ctx.arc(x, y, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#f4efe4'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.stroke();
    }
  }
}

// 停好的車（俯視）：車身、擋風玻璃、車頂、車燈
function drawParked(ctx, c) {
  ctx.save();
  ctx.translate(c.x, c.y); if (c.flip) ctx.rotate(Math.PI);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.roundRect(-12, -22, 28, 52, 8); ctx.fill();
  ctx.fillStyle = c.c; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(-14, -26, 28, 52, 8); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#2b3a55';
  ctx.beginPath(); ctx.roundRect(-11, -14, 22, 9, 3); ctx.fill();
  ctx.beginPath(); ctx.roundRect(-11, 13, 22, 6, 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.roundRect(-10, -4, 20, 16, 3); ctx.fill();
  ctx.strokeStyle = 'rgba(29,28,34,0.5)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(-10, -4, 20, 16, 3); ctx.stroke();
  ctx.fillStyle = '#fff3c4'; ctx.fillRect(-12, -26, 6, 3); ctx.fillRect(6, -26, 6, 3);
  ctx.fillStyle = '#c8372a'; ctx.fillRect(-12, 23, 6, 3); ctx.fillRect(6, 23, 6, 3);
  ctx.restore();
}

// 水泥柱（俯視）：方形、四角黃黑
function drawPillar(ctx, p) {
  const s = p.r;
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(p.x - s + 6, p.y - s + 8, s * 2, s * 2);
  ctx.fillStyle = '#b8b5ae'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.fillRect(p.x - s, p.y - s, s * 2, s * 2); ctx.strokeRect(p.x - s, p.y - s, s * 2, s * 2);
  ctx.fillStyle = '#f3c93e';
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) ctx.fillRect(p.x + dx * s - (dx > 0 ? 9 : 0), p.y + dy * s - (dy > 0 ? 9 : 0), 9, 9);
  ctx.fillStyle = INK; ctx.font = `900 ${Math.round(s * 0.7)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(p.label || '', p.x, p.y + 1);
}

// 水泥柱（2.5D）：正面一面牆，底下黃黑警示條、柱號；高度不擋到後面的賽道
function drawPillar3D(ctx, p) {
  const s = p.r;
  const room = curTrack ? liftRoom(curTrack, { x: p.x - s, y: p.y - s, w: s * 2, h: s * 2 }) * K : Infinity;
  const H = Math.max(16, Math.min(96, room)), L = H / K;
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.moveTo(p.x + s, p.y - s); ctx.lineTo(p.x + s + H * 0.5, p.y - s + H * 0.2); ctx.lineTo(p.x + s + H * 0.5, p.y + s + H * 0.2); ctx.lineTo(p.x - s + H * 0.2, p.y + s + H * 0.2); ctx.lineTo(p.x - s, p.y + s); ctx.closePath(); ctx.fill();
  up(ctx, 0, p.y + s, () => {
    const y1 = p.y + s, y0 = y1 - H;
    const g = ctx.createLinearGradient(p.x - s, 0, p.x + s, 0);
    g.addColorStop(0, '#d4d1ca'); g.addColorStop(1, '#a29f98');
    ctx.fillStyle = g; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.fillRect(p.x - s, y0, s * 2, H); ctx.strokeRect(p.x - s, y0, s * 2, H);
    ctx.save(); ctx.beginPath(); ctx.rect(p.x - s, y1 - 16, s * 2, 16); ctx.clip();
    ctx.fillStyle = '#f3c93e'; ctx.fillRect(p.x - s, y1 - 16, s * 2, 16);
    ctx.fillStyle = INK;
    for (let x = p.x - s - 16; x < p.x + s; x += 14) { ctx.beginPath(); ctx.moveTo(x, y1); ctx.lineTo(x + 7, y1); ctx.lineTo(x + 23, y1 - 16); ctx.lineTo(x + 16, y1 - 16); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    ctx.strokeRect(p.x - s, y1 - 16, s * 2, 16);
    if (H > 40) {
      ctx.fillStyle = '#2a5db0'; ctx.fillRect(p.x - s + 5, y0 + 8, s * 2 - 10, 18); ctx.strokeRect(p.x - s + 5, y0 + 8, s * 2 - 10, 18);
      ctx.fillStyle = '#fff'; ctx.font = '900 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(p.label || '', p.x, y0 + 17);
    }
  });
  ctx.fillStyle = '#c9c6bf'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  ctx.fillRect(p.x - s, p.y - s - L, s * 2, s * 2); ctx.strokeRect(p.x - s, p.y - s - L, s * 2, s * 2);
}

function drawBalloons(ctx, t) {
  const cols = ['#e8452c', '#f3c93e', '#2ec4d0', '#1f5fae', '#f07b22'];
  const k0 = Math.floor((t.x + t.y) % cols.length);
  const pos = [[-10, -12], [8, -15], [0, -26]];
  ctx.strokeStyle = INK; ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (const [ox, oy] of pos) { ctx.moveTo(t.x, t.y + 6); ctx.lineTo(t.x + ox, t.y + oy + 8); }
  ctx.stroke();
  shadowEllipse(ctx, t.x + 6, t.y + 8, 10, 4, 0.18);
  pos.forEach(([ox, oy], i) => {
    ctx.fillStyle = cols[(k0 + i) % cols.length];
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(t.x + ox, t.y + oy, 8, 9.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath(); ctx.arc(t.x + ox - 3, t.y + oy - 3.5, 2.2, 0, Math.PI * 2); ctx.fill();
  });
}

function drawBlocks(ctx, t) {
  for (const [ox, oy] of [[-9, 2], [8, 2], [0, -11]]) {
    const x = t.x + ox * Math.cos(t.a) - oy * Math.sin(t.a), y = t.y + ox * Math.sin(t.a) + oy * Math.cos(t.a);
    ctx.fillStyle = 'rgba(90,50,10,0.25)';
    ctx.fillRect(x - 7 + 4, y - 7 + 4, 14, 14);
    ctx.fillStyle = '#d9a866';
    ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.fillRect(x - 7, y - 7, 14, 14); ctx.strokeRect(x - 7, y - 7, 14, 14);
    ctx.fillStyle = 'rgba(255,240,200,0.6)';
    ctx.fillRect(x - 5, y - 5, 10, 3);
  }
}

function drawStand(ctx, s) {
  const w = s.r * 1.8, h = s.r * 1.3;
  ctx.fillStyle = 'rgba(80,0,40,0.2)';
  ctx.fillRect(s.x - w / 2 + 4, s.y - h / 2 + 5, w, h);
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  const n = 5;
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = i % 2 ? '#ffffff' : s.c;
    ctx.fillRect(s.x - w / 2 + (w / n) * i, s.y - h / 2, w / n + 0.5, h);
  }
  ctx.strokeRect(s.x - w / 2, s.y - h / 2, w, h);
  ctx.fillStyle = '#f3c93e';
  ctx.beginPath(); ctx.arc(s.x + w / 2 + 5, s.y + h / 2 - 2, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}

function drawRock(ctx, s) {
  const rnd = seeded(Math.floor(s.seed * 1e6) + 1);
  const pts = [];
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2, rr = s.r * (0.75 + rnd() * 0.4);
    pts.push([s.x + Math.cos(a) * rr, s.y + Math.sin(a) * rr * 0.8]);
  }
  shadowEllipse(ctx, s.x + 4, s.y + 5, s.r, s.r * 0.6, 0.2);
  ctx.fillStyle = '#c4a173';
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,240,210,0.55)';
  ctx.beginPath(); ctx.arc(s.x - s.r * 0.3, s.y - s.r * 0.3, s.r * 0.3, 0, Math.PI * 2); ctx.fill();
}

function drawPalm(ctx, s, { shadow = true } = {}) {
  if (K !== 1 && shadow) return drawPalm3D(ctx, s);
  const n = 7, L = s.r * 1.25;
  // 影子
  if (shadow) {
    ctx.fillStyle = 'rgba(80,50,0,0.2)';
    ctx.beginPath(); ctx.arc(s.x + 7, s.y + 9, s.r * 0.95, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + s.x * 0.01;
    const tx = s.x + Math.cos(a) * L, ty = s.y + Math.sin(a) * L;
    const nx = -Math.sin(a) * s.r * 0.32, ny = Math.cos(a) * s.r * 0.32;
    const mx = s.x + Math.cos(a) * L * 0.5, my = s.y + Math.sin(a) * L * 0.5;
    ctx.fillStyle = k % 2 ? '#3f8f4a' : '#6fb85a';
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.quadraticCurveTo(mx + nx, my + ny, tx, ty);
    ctx.quadraticCurveTo(mx - nx, my - ny, s.x, s.y);
    ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#8a5a2b';
  for (const [ox, oy] of [[-2.5, -1.5], [2.5, -1.5], [0, 2.5]]) {
    ctx.beginPath(); ctx.arc(s.x + ox, s.y + oy, 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
}

function drawPyramid(ctx, p) {
  const s = p.r * 0.72;
  const x0 = p.x - s, x1 = p.x + s, y0 = p.y - s, y1 = p.y + s;
  const ax = p.x, ay = p.y;
  // 影子（往右下）
  ctx.fillStyle = 'rgba(110,60,10,0.28)';
  ctx.beginPath();
  ctx.moveTo(x1, y0); ctx.lineTo(x1 + s * 0.55, y0 + s * 0.75); ctx.lineTo(x1 + s * 0.55, y1 + s * 0.55);
  ctx.lineTo(x0 + s * 0.75, y1 + s * 0.55); ctx.lineTo(x0, y1); ctx.closePath(); ctx.fill();
  const face = (pts, color) => {
    ctx.fillStyle = color;
    ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill();
  };
  face([[x0, y0], [x1, y0], [ax, ay]], '#f7d995');   // 上（受光）
  face([[x1, y0], [x1, y1], [ax, ay]], '#d9a355');   // 右
  face([[x1, y1], [x0, y1], [ax, ay]], '#bf8640');   // 下
  face([[x0, y1], [x0, y0], [ax, ay]], '#ecc073');   // 左
  // 階梯紋路
  ctx.strokeStyle = 'rgba(110,65,20,0.28)';
  ctx.lineWidth = 2;
  for (const t of [0.25, 0.5, 0.75]) {
    const k = s * t;
    ctx.strokeRect(p.x - k, p.y - k, k * 2, k * 2);
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.moveTo(x1, y0); ctx.lineTo(x0, y1);
  ctx.stroke();
  ctx.strokeRect(x0, y0, s * 2, s * 2);
  // 金色塔尖
  const c = s * 0.12;
  ctx.fillStyle = '#ffd23f';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(ax, ay - c); ctx.lineTo(ax + c, ay); ctx.lineTo(ax, ay + c); ctx.lineTo(ax - c, ay); ctx.closePath();
  ctx.fill(); ctx.stroke();
}

function drawObelisk(ctx, o) {
  const a = o.r * 0.42;
  // 長長的影子
  ctx.fillStyle = 'rgba(110,60,10,0.28)';
  ctx.beginPath();
  ctx.moveTo(o.x + a, o.y - a); ctx.lineTo(o.x + a + o.r * 2.4, o.y - a + o.r * 1.6);
  ctx.lineTo(o.x - a + o.r * 2.4, o.y + a + o.r * 1.6); ctx.lineTo(o.x - a, o.y + a); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  ctx.fillStyle = '#e8bd73';
  ctx.fillRect(o.x - a, o.y - a, a * 2, a * 2); ctx.strokeRect(o.x - a, o.y - a, a * 2, a * 2);
  const b = a * 0.62;
  const tri = (pts, color) => {
    ctx.fillStyle = color;
    ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill();
  };
  tri([[o.x - b, o.y - b], [o.x + b, o.y - b], [o.x, o.y]], '#ffe27a');
  tri([[o.x + b, o.y - b], [o.x + b, o.y + b], [o.x, o.y]], '#f2b92e');
  tri([[o.x + b, o.y + b], [o.x - b, o.y + b], [o.x, o.y]], '#d99a1c');
  tri([[o.x - b, o.y + b], [o.x - b, o.y - b], [o.x, o.y]], '#ffd23f');
  ctx.lineWidth = 1.5;
  ctx.strokeRect(o.x - b, o.y - b, b * 2, b * 2);
}

function drawOasis(ctx, o) {
  const rx = o.r * 0.78, ry = o.r * 0.55;
  ctx.fillStyle = '#8cc25e';
  ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(o.x, o.y, rx + 14, ry + 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#2ec4d0';
  ctx.beginPath(); ctx.ellipse(o.x, o.y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (const [ox, oy, w] of [[-0.3, -0.25, 0.35], [0.15, 0.1, 0.4], [-0.1, 0.4, 0.25]]) {
    ctx.beginPath(); ctx.moveTo(o.x + rx * ox, o.y + ry * oy); ctx.lineTo(o.x + rx * (ox + w), o.y + ry * oy); ctx.stroke();
  }
  for (const a of [-2.4, -0.5, 0.9, 2.6]) {
    drawPalm(ctx, { x: o.x + Math.cos(a) * (rx + 4), y: o.y + Math.sin(a) * (ry + 6), r: 15 });
  }
}

function drawTopTent(ctx, t, colors, wedges, scallop) {
  shadowEllipse(ctx, t.x + 8, t.y + 10, t.r, t.r * 0.95, 0.2);
  ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  for (let k = 0; k < wedges; k++) {
    const a0 = (k / wedges) * Math.PI * 2 - Math.PI / 2, a1 = ((k + 1) / wedges) * Math.PI * 2 - Math.PI / 2;
    ctx.fillStyle = colors[k % colors.length];
    ctx.beginPath();
    ctx.moveTo(t.x, t.y);
    if (scallop) ctx.arc(t.x, t.y, t.r, a0, a1);
    else { ctx.lineTo(t.x + Math.cos(a0) * t.r, t.y + Math.sin(a0) * t.r); ctx.lineTo(t.x + Math.cos(a1) * t.r, t.y + Math.sin(a1) * t.r); }
    ctx.closePath(); ctx.fill();
  }
  ctx.beginPath();
  if (scallop) ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
  else for (let k = 0; k <= wedges; k++) {
    const a = (k / wedges) * Math.PI * 2 - Math.PI / 2;
    if (k) ctx.lineTo(t.x + Math.cos(a) * t.r, t.y + Math.sin(a) * t.r); else ctx.moveTo(t.x + Math.cos(a) * t.r, t.y + Math.sin(a) * t.r);
  }
  ctx.stroke();
  if (scallop) {
    // 旋轉木馬屋簷的金色花邊
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * Math.PI * 2;
      ctx.fillStyle = '#f3c93e';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(t.x + Math.cos(a) * t.r, t.y + Math.sin(a) * t.r, t.r * 0.09, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }
  ctx.lineWidth = 2;
  ctx.fillStyle = '#f3c93e';
  ctx.beginPath(); ctx.arc(t.x, t.y, t.r * 0.13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // 小旗子
  ctx.fillStyle = colors[0] === '#f4ecd0' ? '#e8452c' : colors[0];
  ctx.beginPath(); ctx.moveTo(t.x, t.y); ctx.lineTo(t.x + t.r * 0.32, t.y - t.r * 0.12); ctx.lineTo(t.x, t.y - t.r * 0.24); ctx.closePath();
  ctx.fill(); ctx.stroke();
}

function drawFerris(ctx, f) {
  // 摩天輪用「正面」的地標圖示呈現，影子表示它立在地上
  const R = f.r * 0.72;
  const cx = f.x, cy = f.y - f.r * 0.18;
  const footY = f.y + f.r * 0.82;
  shadowEllipse(ctx, cx + 14, footY + 2, f.r * 0.75, f.r * 0.16, 0.22);
  // 支架
  ctx.strokeStyle = INK; ctx.lineCap = 'round';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(cx, cy); ctx.lineTo(cx - f.r * 0.5, footY);
  ctx.moveTo(cx, cy); ctx.lineTo(cx + f.r * 0.5, footY);
  ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.5;
  ctx.stroke();
  // 輪框
  ctx.strokeStyle = INK; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#e8452c'; ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(23,36,74,0.55)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.82, 0, Math.PI * 2); ctx.stroke();
  // 輪輻
  const n = 8;
  ctx.beginPath();
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
  }
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.stroke();
  // 車廂
  const cabin = ['#e8452c', '#f3c93e', '#2ec4d0', '#f07b22', '#1f5fae', '#f6efdf', '#e8452c', '#2ec4d0'];
  const cw = R * 0.26, ch = R * 0.22;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + Math.PI / 8;
    const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
    ctx.fillStyle = cabin[k];
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x - cw / 2, y - ch * 0.2, cw, ch, 4); else ctx.rect(x - cw / 2, y - ch * 0.2, cw, ch);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(x - cw / 2 + 3, y - ch * 0.2 + 3, cw - 6, ch * 0.3);
  }
  // 軸心
  ctx.fillStyle = '#f3c93e'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // 底座
  ctx.fillStyle = '#1f5fae';
  ctx.fillRect(cx - f.r * 0.62, footY - 5, f.r * 1.24, 10);
  ctx.strokeRect(cx - f.r * 0.62, footY - 5, f.r * 1.24, 10);
}

// ── 夜景城市的建築 ───────────────────────────────────

// 大樓（俯視的屋頂）：越高影子越長；屋頂有女兒牆、冷氣機、水塔、天窗，最高那棟有停機坪
function drawBuilding(ctx, b, { shadow = true } = {}) {
  if (K !== 1 && shadow) return drawBuilding3D(ctx, b);
  const rnd = seeded(Math.floor(b.seed * 1e6) + 7);
  const sh = 4 + b.lv * 5;
  if (shadow) {
    ctx.fillStyle = 'rgba(4,6,18,0.5)';
    ctx.beginPath();
    ctx.moveTo(b.x + b.w, b.y); ctx.lineTo(b.x + b.w + sh, b.y + sh); ctx.lineTo(b.x + b.w + sh, b.y + b.h + sh);
    ctx.lineTo(b.x + sh, b.y + b.h + sh); ctx.lineTo(b.x, b.y + b.h); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = b.c[0];
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.fillRect(b.x, b.y, b.w, b.h); ctx.strokeRect(b.x, b.y, b.w, b.h);
  // 屋頂受光的左上半邊
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x + b.w, b.y); ctx.lineTo(b.x, b.y + b.h); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = b.c[1]; ctx.lineWidth = 2;
  ctx.strokeRect(b.x + 5, b.y + 5, b.w - 10, b.h - 10);
  // 窗戶透出的燈光（屋簷下一排小亮點）
  ctx.fillStyle = 'rgba(255,214,107,0.75)';
  for (let x = b.x + 8; x < b.x + b.w - 6; x += 9) if (rnd() < 0.55) ctx.fillRect(x, b.y + b.h - 4, 4, 2.5);
  for (let y = b.y + 8; y < b.y + b.h - 6; y += 9) if (rnd() < 0.55) ctx.fillRect(b.x + b.w - 4, y, 2.5, 4);
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  if (b.helipad && b.w > 50 && b.h > 50) {
    const r = Math.min(b.w, b.h) * 0.34;
    ctx.fillStyle = '#2b3150'; ctx.strokeStyle = '#ffcf33'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffcf33';
    const k = r * 0.42;
    ctx.fillRect(cx - k, cy - k, k * 0.36, k * 2); ctx.fillRect(cx + k * 0.64, cy - k, k * 0.36, k * 2); ctx.fillRect(cx - k, cy - k * 0.16, k * 2, k * 0.32);
  } else {
    const items = 1 + Math.floor(rnd() * 3);
    for (let k = 0; k < items; k++) {
      const ux = b.x + 10 + rnd() * Math.max(1, b.w - 34), uy = b.y + 10 + rnd() * Math.max(1, b.h - 30);
      const t = rnd();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
      if (t < 0.45) {                       // 冷氣機
        ctx.fillStyle = '#8f98b5'; ctx.fillRect(ux, uy, 16, 12); ctx.strokeRect(ux, uy, 16, 12);
        ctx.beginPath(); ctx.arc(ux + 8, uy + 6, 4, 0, Math.PI * 2); ctx.stroke();
      } else if (t < 0.7) {                 // 水塔
        ctx.fillStyle = '#6f7896'; ctx.beginPath(); ctx.arc(ux + 8, uy + 8, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.arc(ux + 6, uy + 6, 3, 0, Math.PI * 2); ctx.fill();
      } else {                              // 亮著的天窗
        ctx.fillStyle = '#ffd66b'; ctx.fillRect(ux, uy, 18, 10); ctx.strokeRect(ux, uy, 18, 10);
        ctx.beginPath(); ctx.moveTo(ux + 9, uy); ctx.lineTo(ux + 9, uy + 10); ctx.stroke();
      }
    }
  }
  // 高樓頂的紅色航空警示燈
  if (b.lv >= 4) {
    for (const [x, y] of [[b.x + 4, b.y + 4], [b.x + b.w - 4, b.y + b.h - 4]]) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, 9);
      g.addColorStop(0, 'rgba(255,80,70,0.9)'); g.addColorStop(1, 'rgba(255,80,70,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// 街區裡的小公園：深綠草地、步道、幾棵樹
function drawCityPark(ctx, p) {
  const rnd = seeded(Math.floor(p.seed * 1e6) + 3);
  ctx.fillStyle = '#24452f'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  ctx.fillRect(p.x, p.y, p.w, p.h); ctx.strokeRect(p.x, p.y, p.w, p.h);
  ctx.strokeStyle = 'rgba(210,200,170,0.35)'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(p.x, p.y + p.h * 0.5); ctx.quadraticCurveTo(p.x + p.w * 0.5, p.y + p.h * 0.2, p.x + p.w, p.y + p.h * 0.6); ctx.stroke();
  const n = Math.max(2, Math.round((p.w * p.h) / 2600));
  for (let k = 0; k < n; k++) {
    const r = 9 + rnd() * 6;
    const t = { x: p.x + r + rnd() * (p.w - 2 * r), y: p.y + r + rnd() * (p.h - 2 * r), r };
    if (K !== 1) drawTree3D(ctx, t, '#2f6a3c', '#4f8f55'); else drawTree(ctx, t, '#2f6a3c', '#4f8f55');
  }
}

// 圓環廣場（像桌遊地圖上的雕像圓環）：鋪石、花圃、噴水池、雕像、一圈路燈
function drawPlaza(ctx, p) {
  const r = p.r;
  ctx.fillStyle = 'rgba(4,6,18,0.45)';
  ctx.beginPath(); ctx.arc(p.x + 6, p.y + 7, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#46507a'; ctx.strokeStyle = INK; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 2;
  for (const k of [0.84, 0.66]) { ctx.beginPath(); ctx.arc(p.x, p.y, r * k, 0, Math.PI * 2); ctx.stroke(); }
  ctx.beginPath();
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    ctx.moveTo(p.x + Math.cos(a) * r * 0.45, p.y + Math.sin(a) * r * 0.45);
    ctx.lineTo(p.x + Math.cos(a) * r * 0.95, p.y + Math.sin(a) * r * 0.95);
  }
  ctx.stroke();
  // 四塊花圃
  for (let k = 0; k < 4; k++) {
    const a0 = (k / 4) * Math.PI * 2 + 0.25, a1 = a0 + Math.PI / 2 - 0.5;
    ctx.fillStyle = '#2f6a3c'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.8, a0, a1); ctx.arc(p.x, p.y, r * 0.58, a1, a0, true); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = ['#ff7ab0', '#ffd66b', '#f4efe4', '#ff7ab0'][k];
    for (let j = 0; j < 5; j++) {
      const a = a0 + ((a1 - a0) * (j + 0.5)) / 5;
      ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * r * 0.69, p.y + Math.sin(a) * r * 0.69, 2.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  // 噴水池
  const fr = r * 0.4;
  ctx.fillStyle = '#8b93ad'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(p.x, p.y, fr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  const wg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, fr * 0.85);
  wg.addColorStop(0, '#9fe6ff'); wg.addColorStop(1, '#2a7fb8');
  ctx.fillStyle = wg;
  ctx.beginPath(); ctx.arc(p.x, p.y, fr * 0.85, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.5;
  for (const k of [0.38, 0.62]) { ctx.beginPath(); ctx.arc(p.x, p.y, fr * k, 0.3, Math.PI * 1.6); ctx.stroke(); }
  // 雕像底座＋金色星星
  ctx.fillStyle = '#d8d2c0'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.fillRect(p.x - 9, p.y - 9, 18, 18); ctx.strokeRect(p.x - 9, p.y - 9, 18, 18);
  ctx.fillStyle = '#ffcf33';
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? 4 : 9;
    ctx.lineTo(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // 一圈路燈
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    lampGlow(ctx, p.x + Math.cos(a) * r * 0.93, p.y + Math.sin(a) * r * 0.93, 20);
  }
}

// 頂樓有霓虹招牌的大樓（招牌永遠正著擺）
function drawNeon(ctx, b, iconAngle) {
  const w = b.r * 2, h = b.r * 1.25;
  const bb = { x: b.x - w / 2, y: b.y - h / 2, w, h, lv: 4, c: ['#2a2546', '#4a3f78'], seed: 0.37 };
  drawBuilding(ctx, bb);
  ctx.save();
  if (K !== 1) {
    // 2.5D：招牌立在升高的屋頂上，正對鏡頭
    const L = bb._lift || 0;
    ctx.translate(b.x, b.y + h / 2 - L);
    ctx.scale(1, 1 / K);
    ctx.translate(0, -h * K * 0.5 - h * 0.36);
  } else ctx.translate(b.x, b.y);
  ctx.rotate(iconAngle);
  const tw = w * 0.84, th = h * 0.62;
  ctx.fillStyle = '#120f24'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  ctx.fillRect(-tw / 2, -th / 2, tw, th); ctx.strokeRect(-tw / 2, -th / 2, tw, th);
  ctx.shadowColor = '#5fe3ff'; ctx.shadowBlur = 10;
  ctx.strokeStyle = '#5fe3ff'; ctx.lineWidth = 2;
  ctx.strokeRect(-tw / 2 + 5, -th / 2 + 5, tw - 10, th - 10);
  ctx.shadowColor = '#ff5fa2'; ctx.shadowBlur = 14;
  ctx.fillStyle = '#ffd0e6';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `${Math.round(th * 0.34)}px Bangers, Impact, system-ui, sans-serif`;
  ctx.fillText('NIGHT', 0, -th * 0.17, tw - 16);
  ctx.fillText('RACE', 0, th * 0.2, tw - 16);
  ctx.restore();
}

// 路燈的光暈
function lampGlow(ctx, x, y, r) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, 'rgba(255,240,190,0.95)');
  g.addColorStop(0.25, 'rgba(255,214,120,0.5)');
  g.addColorStop(1, 'rgba(255,214,120,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

// 路燈：柱子在護欄外，燈罩伸到路肩上方，地上照出一圈光
function drawLampLight(ctx, track, l) {
  const i = l.i, d = track.half * 0.35;
  const x = track.pts[i].x + track.nx[i] * l.side * d, y = track.pts[i].y + track.ny[i] * l.side * d;
  const g = ctx.createRadialGradient(x, y, 0, x, y, 88);
  g.addColorStop(0, 'rgba(255,226,150,0.34)');
  g.addColorStop(0.6, 'rgba(255,214,120,0.12)');
  g.addColorStop(1, 'rgba(255,214,120,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, 88, 0, Math.PI * 2); ctx.fill();
}
function drawLampPost(ctx, track, l) {
  const i = l.i;
  const hx = l.x - track.nx[i] * l.side * 22, hy = l.y - track.ny[i] * l.side * 22;
  if (K !== 1) {
    // 2.5D：柱子立起來，燈頭在路肩上方
    const L = 46 / K;
    ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(l.x, l.y - L); ctx.lineTo(hx, hy - L); ctx.stroke();
    ctx.strokeStyle = '#7d86a6'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = '#59617f'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(l.x, l.y, 5, 5 * K, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    up(ctx, hx, hy - L, () => {
      lampGlow(ctx, hx, hy - L, 20);
      ctx.fillStyle = '#fff6d6'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(hx, hy - L, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    });
    return;
  }
  ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(hx, hy); ctx.stroke();
  ctx.strokeStyle = '#7d86a6'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(hx, hy); ctx.stroke();
  ctx.fillStyle = '#59617f'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(l.x, l.y, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  lampGlow(ctx, hx, hy, 18);
  ctx.fillStyle = '#fff6d6'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(hx, hy, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}

// 急彎外側的黃色箭頭板
function drawChevronBoard(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.a);
  ctx.fillStyle = '#ffcf33'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.fillRect(-10, -8, 20, 16); ctx.strokeRect(-10, -8, 20, 16);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.moveTo(-6, -6); ctx.lineTo(0, -6); ctx.lineTo(6, 0); ctx.lineTo(0, 6); ctx.lineTo(-6, 6); ctx.lineTo(0, 0); ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// 路面上漆的黃色箭頭 >>>
function drawRoadArrow(ctx, track, i) {
  const p = track.pts[i];
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.atan2(track.ty[i], track.tx[i]));
  ctx.fillStyle = 'rgba(255,207,51,0.8)';
  const w = Math.min(15, track.width * 0.16);
  for (const dx of [-20, -2, 16]) {
    ctx.beginPath();
    ctx.moveTo(dx - 6, -w); ctx.lineTo(dx + 1, -w); ctx.lineTo(dx + 11, 0); ctx.lineTo(dx + 1, w); ctx.lineTo(dx - 6, w); ctx.lineTo(dx + 4, 0);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// 彎道編號牌：黃底、黑色號碼格、彎道名；牌子永遠正著擺，一條虛線指到彎道
function drawCornerTag(ctx, t, iconAngle = 0) {
  ctx.save();
  ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
  ctx.beginPath(); ctx.moveTo(t.x, t.y); ctx.lineTo(t.ax, t.ay); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#ffcf33';
  ctx.beginPath(); ctx.arc(t.ax, t.ay, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  if (K !== 1) {
    // 2.5D：牌子插在一根柱子上，正對鏡頭
    ctx.translate(t.x, t.y);
    ctx.scale(1, 1 / K);
    ctx.strokeStyle = INK; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -22); ctx.stroke();
    ctx.strokeStyle = '#c9ced8'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(4, 1, 8, 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.translate(0, -22 - t.h / 2);
  } else ctx.translate(t.x, t.y);
  ctx.rotate(iconAngle);
  const { w, h } = t;
  const rr = (x, y, ww, hh, r) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, ww, hh, r); else ctx.rect(x, y, ww, hh); };
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  rr(-w / 2 + 4, -h / 2 + 5, w, h, 7); ctx.fill();
  ctx.fillStyle = '#ffcf33'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  rr(-w / 2, -h / 2, w, h, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = INK;
  rr(-w / 2 + 4, -h / 2 + 4, h - 8, h - 8, 5); ctx.fill();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.font = `${Math.round(h * 0.66)}px Bangers, Impact, system-ui, sans-serif`;
  ctx.fillText(String(t.num), -w / 2 + h / 2, h * 0.04);
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.font = `900 ${Math.round(h * 0.5)}px system-ui, "PingFang TC", "Noto Sans TC", sans-serif`;
  ctx.fillText(t.name, -w / 2 + h + 3, h * 0.03, w - h - 10);
  ctx.restore();
}

function drawItem(ctx, it, iconAngle = 0) {
  if (K !== 1) {
    switch (it.kind) {
      case 'tree': return drawTree3D(ctx, it, '#557d2e', '#86a83f');
      case 'lolly': return drawTree3D(ctx, it, LOLLY[it.c][0], LOLLY[it.c][1]);
      case 'stand': return drawStand3D(ctx, it);
      case 'pyramid': return drawPyramid3D(ctx, it);
      case 'obelisk': return drawObelisk3D(ctx, it);
      case 'carousel': return drawTent3D(ctx, it, ['#e8452c', '#f6efdf'], 12, true);
      case 'tent': return drawTent3D(ctx, it, it.c, 8, false);
      case 'balloons': return up(ctx, it.x, it.y + 6, () => drawBalloons(ctx, it));
      case 'pillar': return drawPillar3D(ctx, it);
      case 'ferris': {
        const fy = it.y + it.r * 0.82;
        return up(ctx, it.x, fy, () => drawFerris(ctx, it));
      }
      default: break;
    }
  }
  switch (it.kind) {
    case 'bldg': drawBuilding(ctx, it); break;
    case 'citypark': drawCityPark(ctx, it); break;
    case 'plaza': drawPlaza(ctx, it); break;
    case 'neon': drawNeon(ctx, it, iconAngle); break;
    case 'tree': drawTree(ctx, it, '#557d2e', '#86a83f'); break;
    case 'lolly': drawTree(ctx, it, LOLLY[it.c][0], LOLLY[it.c][1]); break;
    case 'tires': drawTires(ctx, it); break;
    case 'cones': drawCones(ctx, it); break;
    case 'parked': drawParked(ctx, it); break;
    case 'pillar': drawPillar(ctx, it); break;
    case 'balloons': drawBalloons(ctx, it); break;
    case 'blocks': drawBlocks(ctx, it); break;
    case 'stand': drawStand(ctx, it); break;
    case 'rock': drawRock(ctx, it); break;
    case 'palm': drawPalm(ctx, it); break;
    case 'pyramid': drawPyramid(ctx, it); break;
    case 'obelisk': drawObelisk(ctx, it); break;
    case 'oasis': drawOasis(ctx, it); break;
    case 'carousel': drawTopTent(ctx, it, ['#e8452c', '#f6efdf'], 12, true); break;
    case 'tent': drawTopTent(ctx, it, it.c, 8, false); break;
    case 'ferris':
      // 正面圖示：畫面轉 90 度（直立手機當主機）時把它轉回來，才不會躺著
      ctx.save();
      ctx.translate(it.x, it.y); ctx.rotate(iconAngle); ctx.translate(-it.x, -it.y);
      drawFerris(ctx, it);
      ctx.restore();
      break;
    default: break;
  }
}

// ── 2.5D 立體版的場景物件（K < 1 時用；高度一律「往畫面上方」畫）───────

// 樹：地上一塊影子、樹幹、樹冠抬高
function drawTree3D(ctx, t, base, light) {
  const h = t.r * 0.9;
  shadowEllipse(ctx, t.x + t.r * 0.55, t.y + t.r * 0.2, t.r * 1.05, t.r * 0.72, 0.28);
  up(ctx, t.x, t.y, () => {
    ctx.fillStyle = '#7a5230'; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(2, t.r * 0.1);
    ctx.beginPath(); ctx.roundRect(t.x - t.r * 0.15, t.y - h - t.r * 0.3, t.r * 0.3, h + t.r * 0.3, 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(t.x + t.r * 0.02, t.y - h - t.r * 0.25, t.r * 0.1, h + t.r * 0.2);
    drawTree(ctx, { x: t.x, y: t.y - h - t.r * 0.45, r: t.r }, base, light, { shadow: false });
  });
}

// 椰子樹：彎彎的樹幹、葉子在上面（從斜上方看是扁的一圈）
function drawPalm3D(ctx, s) {
  const h = s.r * 2.2;
  shadowEllipse(ctx, s.x + s.r * 1.1, s.y + s.r * 0.3, s.r * 1.1, s.r * 0.5, 0.22);
  up(ctx, s.x, s.y, () => {
    const tx = s.x + s.r * 0.25, ty = s.y - h;
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK; ctx.lineWidth = s.r * 0.34 + 4;
    ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.quadraticCurveTo(s.x + s.r * 0.7, s.y - h * 0.5, tx, ty); ctx.stroke();
    ctx.strokeStyle = '#a8703f'; ctx.lineWidth = s.r * 0.34; ctx.stroke();
    ctx.strokeStyle = 'rgba(80,45,15,0.5)'; ctx.lineWidth = 1.5;
    for (let k = 1; k < 6; k++) {
      const u = k / 6, x = (1 - u) * (1 - u) * s.x + 2 * u * (1 - u) * (s.x + s.r * 0.7) + u * u * tx, y = (1 - u) * (1 - u) * s.y + 2 * u * (1 - u) * (s.y - h * 0.5) + u * u * ty;
      ctx.beginPath(); ctx.moveTo(x - s.r * 0.17, y); ctx.lineTo(x + s.r * 0.17, y - 2); ctx.stroke();
    }
    ctx.save();
    ctx.translate(tx, ty); ctx.scale(1, 0.62);
    drawPalm(ctx, { x: 0, y: 0, r: s.r }, { shadow: false });
    ctx.restore();
  });
}

// 小攤子：正面是櫃台，上面是條紋遮雨棚
function drawStand3D(ctx, s) {
  const w = s.r * 1.8, d = s.r * 1.3, H = s.r * 0.95;
  ctx.fillStyle = 'rgba(80,0,40,0.22)';
  ctx.fillRect(s.x - w / 2 + 8, s.y - d / 2 + 6, w, d);
  up(ctx, s.x, s.y + d / 2, () => {
    const y1 = s.y + d / 2, y0 = y1 - H, top = y0 - d * K;
    ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.fillStyle = '#f6efdf';
    ctx.fillRect(s.x - w / 2, y0, w, H); ctx.strokeRect(s.x - w / 2, y0, w, H);
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(s.x - w / 2, y0, w, H * 0.3);
    const n = 5;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i % 2 ? '#ffffff' : s.c;
      ctx.fillRect(s.x - w / 2 + (w / n) * i, top, w / n + 0.5, d * K);
    }
    ctx.strokeRect(s.x - w / 2, top, w, d * K);
    // 遮雨棚的波浪邊
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i % 2 ? '#ffffff' : s.c;
      ctx.beginPath(); ctx.arc(s.x - w / 2 + (w / n) * (i + 0.5), y0, w / n / 2, 0, Math.PI); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#f3c93e';
    ctx.beginPath(); ctx.arc(s.x + w / 2 + 6, y1 - 12, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  });
}

// 大樓：屋頂抬高、正面一整片亮著的窗戶。抬多高要看北邊的賽道（不要整棟蓋到賽道上）
function liftRoom(track, b) {
  const m = track.half + track.runoff + 26;
  let gap = Infinity;
  for (const p of track.pts) {
    if (p.x < b.x - m || p.x > b.x + b.w + m || p.y > b.y + b.h) continue;
    gap = Math.min(gap, b.y - (p.y + m));
  }
  return gap;
}
let curTrack = null;
function drawBuilding3D(ctx, b) {
  const want = 16 + b.lv * 16;
  const room = curTrack ? liftRoom(curTrack, b) * K : Infinity;
  const H = Math.max(8, Math.min(want, room));
  const L = H / K;
  b._lift = L;
  // 地上的影子（往右下拉長）
  const sh = 6 + H * 0.45;
  ctx.fillStyle = 'rgba(4,6,18,0.5)';
  ctx.beginPath();
  ctx.moveTo(b.x + b.w, b.y + b.h - 4); ctx.lineTo(b.x + b.w + sh, b.y + b.h - 4 + sh * 0.25); ctx.lineTo(b.x + b.w + sh, b.y + b.h + sh * 0.55);
  ctx.lineTo(b.x + sh * 0.4, b.y + b.h + sh * 0.55); ctx.lineTo(b.x, b.y + b.h); ctx.closePath(); ctx.fill();
  // 正面的牆＋窗戶
  up(ctx, 0, b.y + b.h, () => {
    const y1 = b.y + b.h, y0 = y1 - H;
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, b.c[1]); g.addColorStop(1, b.c[0]);
    ctx.fillStyle = g; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.fillRect(b.x, y0, b.w, H); ctx.strokeRect(b.x, y0, b.w, H);
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(b.x, y0, b.w, H);
    const rnd = seeded(Math.floor(b.seed * 1e6) + 11);
    for (let y = y0 + 6; y < y1 - 6; y += 9) {
      for (let x = b.x + 5; x < b.x + b.w - 6; x += 8) {
        const lit = rnd() < 0.5;
        ctx.fillStyle = lit ? (rnd() < 0.85 ? 'rgba(255,214,107,0.9)' : 'rgba(127,212,255,0.85)') : 'rgba(10,12,30,0.55)';
        ctx.fillRect(x, y, 4, 5);
      }
    }
    // 一樓的店面
    ctx.fillStyle = 'rgba(255,214,107,0.35)'; ctx.fillRect(b.x + 3, y1 - 7, b.w - 6, 5);
  });
  ctx.save();
  ctx.translate(0, -L);
  drawBuilding(ctx, b, { shadow: false });
  ctx.restore();
}

// 金字塔：菱形底座（角朝前），看得到亮暗兩個斜面；塔尖抬高，影子往右下
function drawPyramid3D(ctx, p) {
  const s = p.r * 0.8, H = s * 1.35, L = H / K;
  const F = [p.x, p.y + s * 0.8], B = [p.x, p.y - s * 0.8], Lc = [p.x - s, p.y], R = [p.x + s, p.y];
  const A = [p.x, p.y - L];
  ctx.fillStyle = 'rgba(110,60,10,0.3)';
  ctx.beginPath(); ctx.moveTo(...B); ctx.lineTo(p.x + s + L * 0.85, p.y + L * 0.12); ctx.lineTo(...F); ctx.lineTo(...R); ctx.closePath(); ctx.fill();
  const face = (a, b, color, steps) => {
    ctx.fillStyle = color; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.lineTo(...A); ctx.closePath(); ctx.fill(); ctx.stroke();
    // 一層一層的石階
    ctx.strokeStyle = steps; ctx.lineWidth = 2;
    for (let k = 1; k < 7; k++) {
      const t = k / 7;
      ctx.beginPath();
      ctx.moveTo(a[0] + (A[0] - a[0]) * t, a[1] + (A[1] - a[1]) * t);
      ctx.lineTo(b[0] + (A[0] - b[0]) * t, b[1] + (A[1] - b[1]) * t);
      ctx.stroke();
    }
  };
  face(Lc, B, '#e8b866', 'rgba(110,65,20,0.25)');
  face(B, R, '#c48a45', 'rgba(80,45,15,0.3)');
  face(Lc, F, '#f7d995', 'rgba(150,95,35,0.3)');   // 受光面
  face(F, R, '#d39a50', 'rgba(90,50,15,0.3)');     // 背光面
  ctx.strokeStyle = 'rgba(255,248,220,0.7)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(F[0] - 2, F[1] - 4); ctx.lineTo(A[0] - 1, A[1] + 10); ctx.stroke();
  const c = s * 0.16;
  ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(...A); ctx.lineTo(A[0] + c, A[1] + c * 1.1); ctx.lineTo(A[0], A[1] + c * 1.5); ctx.lineTo(A[0] - c, A[1] + c * 1.1); ctx.closePath(); ctx.fill(); ctx.stroke();
}

// 方尖碑：細長的四方柱＋金色尖頂
function drawObelisk3D(ctx, o) {
  const a = o.r * 0.42, H = o.r * 2.8;
  ctx.fillStyle = 'rgba(110,60,10,0.28)';
  ctx.beginPath();
  ctx.moveTo(o.x + a, o.y - a); ctx.lineTo(o.x + a + o.r * 2.6, o.y + o.r * 0.6);
  ctx.lineTo(o.x + o.r * 2.6 - a, o.y + o.r * 0.6 + a * 1.4); ctx.lineTo(o.x - a, o.y + a); ctx.closePath(); ctx.fill();
  up(ctx, o.x, o.y + a, () => {
    const y1 = o.y + a, top = y1 - H;
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
    ctx.fillStyle = '#e8bd73';
    ctx.beginPath(); ctx.moveTo(o.x - a, y1); ctx.lineTo(o.x - a * 0.7, top); ctx.lineTo(o.x + a * 0.7, top); ctx.lineTo(o.x + a, y1); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(120,70,20,0.25)';
    ctx.beginPath(); ctx.moveTo(o.x, y1); ctx.lineTo(o.x, top); ctx.lineTo(o.x + a * 0.7, top); ctx.lineTo(o.x + a, y1); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(120,70,20,0.5)'; ctx.lineWidth = 1.5;
    for (let k = 1; k < 4; k++) { const y = top + (H * k) / 4; ctx.beginPath(); ctx.moveTo(o.x - a * 0.45, y); ctx.lineTo(o.x + a * 0.15, y); ctx.stroke(); }
    ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(o.x - a * 0.7, top); ctx.lineTo(o.x, top - a * 1.4); ctx.lineTo(o.x + a * 0.7, top); ctx.closePath(); ctx.fill(); ctx.stroke();
  });
}

// 帳篷、旋轉木馬：圓柱形的牆＋圓錐屋頂
function drawTent3D(ctx, t, colors, wedges, scallop) {
  shadowEllipse(ctx, t.x + t.r * 0.45, t.y + t.r * 0.25, t.r * 1.05, t.r * 0.9, 0.22);
  up(ctx, t.x, t.y, () => {
    const r = t.r, ry = t.r * K, hw = t.r * 0.42, ha = t.r * 0.78;
    const cy = t.y - hw, apex = cy - ha;
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
    // 牆（前半圈）：直條紋
    const nW = wedges * 2;
    for (let k = 0; k < nW; k++) {
      const a0 = (k / nW) * Math.PI, a1 = ((k + 1) / nW) * Math.PI;
      ctx.fillStyle = k % 2 ? '#f6efdf' : colors[0];
      ctx.beginPath();
      ctx.moveTo(t.x + Math.cos(a0) * r, t.y + Math.sin(a0) * ry);
      ctx.lineTo(t.x + Math.cos(a1) * r, t.y + Math.sin(a1) * ry);
      ctx.lineTo(t.x + Math.cos(a1) * r, cy + Math.sin(a1) * ry);
      ctx.lineTo(t.x + Math.cos(a0) * r, cy + Math.sin(a0) * ry);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(t.x, t.y, r, ry, 0, 0, Math.PI); ctx.lineTo(t.x - r, cy); ctx.ellipse(t.x, cy, r, ry, 0, Math.PI, 0, true); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(t.x, t.y, r, ry, 0, 0, Math.PI); ctx.lineTo(t.x - r, cy); ctx.moveTo(t.x + r, cy); ctx.lineTo(t.x + r, t.y); ctx.stroke();
    // 門
    ctx.fillStyle = '#3a2a1c';
    ctx.beginPath(); ctx.moveTo(t.x - r * 0.16, t.y + ry); ctx.lineTo(t.x - r * 0.16, cy + ry + 4); ctx.quadraticCurveTo(t.x, cy + ry - 4, t.x + r * 0.16, cy + ry + 4); ctx.lineTo(t.x + r * 0.16, t.y + ry); ctx.closePath(); ctx.fill(); ctx.stroke();
    // 屋頂：先畫後面的瓣、再畫前面的
    const seg = (k) => {
      const a0 = (k / wedges) * Math.PI * 2, a1 = ((k + 1) / wedges) * Math.PI * 2;
      ctx.fillStyle = colors[k % colors.length];
      ctx.beginPath(); ctx.moveTo(t.x, apex);
      ctx.lineTo(t.x + Math.cos(a0) * r * 1.08, cy + Math.sin(a0) * ry * 1.08);
      if (scallop) ctx.quadraticCurveTo(t.x + Math.cos((a0 + a1) / 2) * r * 1.2, cy + Math.sin((a0 + a1) / 2) * ry * 1.2 + 4, t.x + Math.cos(a1) * r * 1.08, cy + Math.sin(a1) * ry * 1.08);
      else ctx.lineTo(t.x + Math.cos(a1) * r * 1.08, cy + Math.sin(a1) * ry * 1.08);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    };
    const order = [...Array(wedges).keys()].sort((a, b) => Math.sin(((a + 0.5) / wedges) * Math.PI * 2) - Math.sin(((b + 0.5) / wedges) * Math.PI * 2));
    for (const k of order) seg(k);
    // 受光（左邊亮一點）
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.moveTo(t.x, apex); ctx.lineTo(t.x - r * 1.08, cy); ctx.lineTo(t.x - r * 0.3, cy + ry); ctx.closePath(); ctx.fill();
    if (scallop) {
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI;
        ctx.fillStyle = '#f3c93e'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(t.x + Math.cos(a) * r * 1.08, cy + Math.sin(a) * ry * 1.08 + 3, r * 0.07, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
    // 頂上的小旗
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(t.x, apex); ctx.lineTo(t.x, apex - 16); ctx.stroke();
    ctx.fillStyle = colors[0] === '#f4ecd0' ? '#e8452c' : colors[0];
    ctx.beginPath(); ctx.moveTo(t.x, apex - 16); ctx.lineTo(t.x + 14, apex - 12); ctx.lineTo(t.x, apex - 8); ctx.closePath(); ctx.fill(); ctx.stroke();
  });
}

// ── 2.5D 的遠景（畫面座標，賽道地面的後面）──────────────
// h：遠景的高度（= 世界 y=0 在畫面上的位置）

function farCloud(ctx, x, y, s, color = '#ffffff') {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = color; ctx.strokeStyle = 'rgba(29,28,34,0.3)'; ctx.lineWidth = 2;
  ctx.beginPath();
  for (const [dx, dy, r] of [[-38, 6, 18], [-12, -6, 26], [18, 0, 22], [42, 7, 15]]) { ctx.moveTo(dx + r, dy); ctx.arc(dx, dy, r, 0, Math.PI * 2); }
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

function backdropMeadow(ctx, h) {
  const rand = seeded(311);
  const sky = ctx.createLinearGradient(0, -20, 0, h * 0.62);
  sky.addColorStop(0, '#6cc4ee'); sky.addColorStop(1, '#d6f0fb');
  ctx.fillStyle = sky; ctx.fillRect(-400, -400, WORLD.w + 800, h + 400);
  for (const [x, y, s] of [[180, 30, 1], [620, 18, 1.2], [1060, 34, 0.9], [1420, 20, 1.1]]) farCloud(ctx, x, y, s);
  // 海
  const sea = h * 0.6;
  ctx.fillStyle = '#2f8fc8'; ctx.fillRect(-400, sea, WORLD.w + 800, h - sea);
  ctx.fillStyle = '#7fcbec'; ctx.fillRect(-400, sea, WORLD.w + 800, 3);
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2;
  for (let i = 0; i < 40; i++) { const x = rand() * WORLD.w, y = sea + 6 + rand() * (h - sea - 10); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 8 + rand() * 18, y); ctx.stroke(); }
  // 帆船
  for (const [x, y] of [[420, sea + 10], [980, sea + 16]]) {
    ctx.fillStyle = '#fbf8ef'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x, y - 2); ctx.lineTo(x, y - 26); ctx.lineTo(x + 14, y - 4); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c8372a'; ctx.beginPath(); ctx.moveTo(x - 10, y - 2); ctx.lineTo(x + 16, y - 2); ctx.lineTo(x + 12, y + 3); ctx.lineTo(x - 7, y + 3); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // 海岸的山丘＋燈塔
  ctx.fillStyle = '#6f9a3e'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(-400, h); ctx.lineTo(-400, h * 0.7); ctx.quadraticCurveTo(120, h * 0.38, 360, h * 0.72); ctx.quadraticCurveTo(460, h * 0.86, 560, h); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(1100, h); ctx.quadraticCurveTo(1300, h * 0.42, 1500, h * 0.5); ctx.quadraticCurveTo(1700, h * 0.56, WORLD.w + 400, h * 0.62); ctx.lineTo(WORLD.w + 400, h); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.beginPath(); ctx.moveTo(-400, h * 0.72); ctx.quadraticCurveTo(120, h * 0.4, 300, h * 0.62); ctx.lineTo(-400, h * 0.85); ctx.closePath(); ctx.fill();
  const lx = 1420, ly = h * 0.52;
  ctx.fillStyle = '#f4efe4'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(lx - 12, ly); ctx.lineTo(lx - 8, ly - 64); ctx.lineTo(lx + 8, ly - 64); ctx.lineTo(lx + 12, ly); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#c8372a';
  for (const k of [0.2, 0.55]) ctx.fillRect(lx - 11 + k * 3, ly - 64 * (k + 0.2), 22 - k * 6, 10);
  ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.rect(lx - 8, ly - 78, 16, 14); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#c8372a'; ctx.beginPath(); ctx.moveTo(lx - 11, ly - 78); ctx.lineTo(lx, ly - 90); ctx.lineTo(lx + 11, ly - 78); ctx.closePath(); ctx.fill(); ctx.stroke();
  const beam = ctx.createLinearGradient(lx, 0, lx - 260, 0);
  beam.addColorStop(0, 'rgba(255,240,180,0.5)'); beam.addColorStop(1, 'rgba(255,240,180,0)');
  ctx.fillStyle = beam; ctx.beginPath(); ctx.moveTo(lx, ly - 71); ctx.lineTo(lx - 260, ly - 100); ctx.lineTo(lx - 260, ly - 50); ctx.closePath(); ctx.fill();
  // 海鷗
  ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (const [x, y] of [[760, 50], [790, 40], [1240, 64]]) { ctx.beginPath(); ctx.moveTo(x - 8, y); ctx.quadraticCurveTo(x - 4, y - 5, x, y); ctx.quadraticCurveTo(x + 4, y - 5, x + 8, y); ctx.stroke(); }
}

function backdropPark(ctx, h) {
  const sky = ctx.createLinearGradient(0, -20, 0, h);
  sky.addColorStop(0, '#8fd3f0'); sky.addColorStop(1, '#fde7c8');
  ctx.fillStyle = sky; ctx.fillRect(-400, -400, WORLD.w + 800, h + 400);
  for (const [x, y, s] of [[300, 26, 1], [900, 16, 1.3], [1380, 34, 0.9]]) farCloud(ctx, x, y, s);
  // 雲霄飛車的軌道（有一個大迴圈）
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const track = () => {
    ctx.beginPath();
    ctx.moveTo(-40, h * 0.86);
    ctx.bezierCurveTo(120, h * 0.1, 260, h * 0.1, 360, h * 0.7);
    ctx.bezierCurveTo(420, h * 0.95, 520, h * 0.6, 560, h * 0.45);
    ctx.arc(620, h * 0.45, 60, Math.PI, Math.PI * 3);
    ctx.bezierCurveTo(720, h * 0.6, 800, h * 0.9, 880, h * 0.82);
  };
  ctx.strokeStyle = '#7d4bb0';
  for (let x = 0; x < 880; x += 38) { ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x, h * 0.55 + Math.sin(x * 0.02) * 20); ctx.stroke(); }
  ctx.strokeStyle = INK; ctx.lineWidth = 9; track(); ctx.stroke();
  ctx.strokeStyle = '#e8452c'; ctx.lineWidth = 5; track(); ctx.stroke();
  // 車廂
  for (const [x, y, c] of [[150, h * 0.28, '#f3c93e'], [176, h * 0.24, '#2ec4d0'], [202, h * 0.22, '#f3c93e']]) {
    ctx.fillStyle = c; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(x - 11, y - 9, 22, 12, 3); ctx.fill(); ctx.stroke();
  }
  // 馬戲團大帳篷
  const tx = 1220, ty = h;
  ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  for (let k = 0; k < 8; k++) {
    ctx.fillStyle = k % 2 ? '#f6efdf' : '#e8452c';
    ctx.beginPath(); ctx.moveTo(tx - 150 + k * 37.5, ty); ctx.lineTo(tx - 150 + (k + 1) * 37.5, ty); ctx.lineTo(tx - 130 + (k + 1) * 32.5, ty - 50); ctx.lineTo(tx - 130 + k * 32.5, ty - 50); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  for (let k = 0; k < 8; k++) {
    ctx.fillStyle = k % 2 ? '#2ec4d0' : '#f3c93e';
    ctx.beginPath(); ctx.moveTo(tx, ty - 118); ctx.lineTo(tx - 130 + k * 32.5, ty - 50); ctx.lineTo(tx - 130 + (k + 1) * 32.5, ty - 50); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(tx, ty - 118); ctx.lineTo(tx, ty - 140); ctx.stroke();
  ctx.fillStyle = '#e8452c'; ctx.beginPath(); ctx.moveTo(tx, ty - 140); ctx.lineTo(tx + 20, ty - 134); ctx.lineTo(tx, ty - 128); ctx.closePath(); ctx.fill(); ctx.stroke();
  // 飄上天的氣球
  const cols = ['#e8452c', '#f3c93e', '#2ec4d0', '#1f5fae', '#f07b22'];
  for (let i = 0; i < 9; i++) {
    const x = 900 + i * 37 + Math.sin(i * 2.3) * 14, y = 18 + (i % 3) * 22 + Math.cos(i) * 8;
    ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y + 10); ctx.lineTo(x + 3, y + 26); ctx.stroke();
    ctx.fillStyle = cols[i % 5]; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.ellipse(x, y, 8, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  // 遊樂園的圍牆＋彩旗
  ctx.fillStyle = '#f3c93e'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  ctx.fillRect(-400, h - 16, WORLD.w + 800, 16); ctx.strokeRect(-400, h - 16, WORLD.w + 800, 16);
  for (let x = -20; x < WORLD.w + 20; x += 40) { ctx.fillStyle = (x / 40) % 2 ? '#e8452c' : '#2ec4d0'; ctx.fillRect(x, h - 16, 20, 16); }
}

function backdropDesert(ctx, h) {
  const sky = ctx.createLinearGradient(0, -20, 0, h);
  sky.addColorStop(0, '#f6a85a'); sky.addColorStop(0.6, '#fbd38a'); sky.addColorStop(1, '#ffe9b8');
  ctx.fillStyle = sky; ctx.fillRect(-400, -400, WORLD.w + 800, h + 400);
  const sun = ctx.createRadialGradient(1160, h * 0.36, 10, 1160, h * 0.36, 160);
  sun.addColorStop(0, 'rgba(255,250,220,1)'); sun.addColorStop(0.3, 'rgba(255,230,150,0.9)'); sun.addColorStop(1, 'rgba(255,230,150,0)');
  ctx.fillStyle = sun; ctx.fillRect(1000, h * 0.36 - 160, 320, 320);
  // 遠方的台地
  ctx.fillStyle = '#d98a52'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  for (const [x, w, top] of [[150, 220, 0.45], [520, 140, 0.55], [1350, 260, 0.4]]) {
    ctx.beginPath(); ctx.moveTo(x - w / 2 - 30, h); ctx.lineTo(x - w / 2, h * top); ctx.lineTo(x + w / 2, h * top); ctx.lineTo(x + w / 2 + 30, h); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(120,50,20,0.25)';
    ctx.fillRect(x + w * 0.1, h * top, w * 0.4, h * (1 - top));
    ctx.fillStyle = '#d98a52';
  }
  // 沙丘
  for (const [y, c] of [[0.72, '#efc47a'], [0.86, '#f5d79a']]) {
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.moveTo(-400, h);
    for (let x = -400; x <= WORLD.w + 400; x += 80) ctx.lineTo(x, h * y + Math.sin(x * 0.006 + y * 9) * 14);
    ctx.lineTo(WORLD.w + 400, h); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(29,28,34,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  }
  // 駱駝商隊的剪影
  ctx.fillStyle = '#6b3f22';
  for (let i = 0; i < 4; i++) {
    const x = 760 + i * 40, y = h * 0.74;
    ctx.beginPath(); ctx.ellipse(x, y - 12, 13, 7, 0, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x - 4, y - 18, 5, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(x + 10, y - 22, 3, 12); ctx.fillRect(x + 10, y - 24, 8, 4);
    for (const dx of [-9, -4, 4, 9]) ctx.fillRect(x + dx, y - 12, 2, 12);
  }
  // 熱浪
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) { const y = h * 0.9 + i * 3; ctx.beginPath(); for (let x = 0; x < WORLD.w; x += 20) ctx.lineTo(x, y + Math.sin(x * 0.05 + i) * 2); ctx.stroke(); }
}

function backdropCity(ctx, h) {
  const rand = seeded(733);
  const sky = ctx.createLinearGradient(0, -20, 0, h);
  sky.addColorStop(0, '#0a0e24'); sky.addColorStop(0.7, '#1d2350'); sky.addColorStop(1, '#3b2a5e');
  ctx.fillStyle = sky; ctx.fillRect(-400, -400, WORLD.w + 800, h + 400);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 60; i++) ctx.fillRect(rand() * WORLD.w, rand() * h * 0.5, 1.5, 1.5);
  ctx.fillStyle = '#f2f0e0'; ctx.beginPath(); ctx.arc(260, 34, 18, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0a0e24'; ctx.beginPath(); ctx.arc(268, 30, 16, 0, Math.PI * 2); ctx.fill();
  // 探照燈
  for (const [x, a] of [[520, -0.3], [1180, 0.35]]) {
    const g = ctx.createLinearGradient(x, h, x + Math.sin(a) * 300, 0);
    g.addColorStop(0, 'rgba(200,220,255,0.28)'); g.addColorStop(1, 'rgba(200,220,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(x - 6, h); ctx.lineTo(x + Math.sin(a) * 300 - 40, -20); ctx.lineTo(x + Math.sin(a) * 300 + 40, -20); ctx.lineTo(x + 6, h); ctx.closePath(); ctx.fill();
  }
  const skyline = (y0, hMin, hMax, col, winA, far) => {
    for (let x = -60; x < WORLD.w + 60;) {
      const w = (far ? 30 : 46) + rand() * (far ? 40 : 70), bh = hMin + rand() * (hMax - hMin);
      ctx.fillStyle = col;
      ctx.fillRect(x, y0 - bh, w, bh + 60);
      if (!far && rand() < 0.25) { ctx.fillRect(x + w * 0.42, y0 - bh - 16, w * 0.16, 16); ctx.fillStyle = '#ff4a3a'; ctx.fillRect(x + w * 0.48, y0 - bh - 19, 3, 3); ctx.fillStyle = col; }
      ctx.fillStyle = `rgba(255,214,120,${winA})`;
      for (let wy = y0 - bh + 6; wy < y0; wy += far ? 8 : 10) for (let wx = x + 4; wx < x + w - 4; wx += far ? 6 : 8) if (rand() < 0.3) ctx.fillRect(wx, wy, far ? 2 : 3, far ? 3 : 4);
      x += w + rand() * 6;
    }
  };
  skyline(h - 10, h * 0.3, h * 0.6, '#1a2142', 0.4, true);
  skyline(h, h * 0.35, h * 0.85, '#121731', 0.75, false);
  // 跨河大橋
  ctx.strokeStyle = '#ffd66b'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-40, h - 20); ctx.quadraticCurveTo(400, h - 70, 800, h - 20); ctx.stroke();
  ctx.fillStyle = 'rgba(255,214,107,0.9)';
  for (let x = 0; x < 800; x += 30) ctx.fillRect(x, h - 22 - Math.sin((x / 800) * Math.PI) * 25, 3, 3);
  // 飛在夜空的廣告飛船
  const bx = 1010, by = 34;
  ctx.fillStyle = '#d8dbe8'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(bx + 58, by - 4); ctx.lineTo(bx + 80, by - 18); ctx.lineTo(bx + 82, by + 12); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(bx, by, 72, 20, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(bx, by + 8, 66, 10, 0, 0, Math.PI); ctx.fill();
  ctx.fillStyle = '#59617f'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(bx - 14, by + 18, 28, 8, 3); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#120f24'; ctx.fillRect(bx - 48, by - 10, 96, 20);
  ctx.shadowColor = '#ff5fa2'; ctx.shadowBlur = 10;
  ctx.font = '17px Bangers, Impact, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd0e6'; ctx.fillText('NIGHT RACE GP', bx, by + 1, 90);
  ctx.shadowBlur = 0;
  const beam = ctx.createLinearGradient(0, by + 26, 0, by + 110);
  beam.addColorStop(0, 'rgba(255,240,180,0.28)'); beam.addColorStop(1, 'rgba(255,240,180,0)');
  ctx.fillStyle = beam; ctx.beginPath(); ctx.moveTo(bx - 4, by + 26); ctx.lineTo(bx - 40, by + 110); ctx.lineTo(bx + 40, by + 110); ctx.lineTo(bx + 4, by + 26); ctx.closePath(); ctx.fill();
}

// 地下停車場的遠景：天花板的管線與日光燈、水泥牆、B1 大字、出口與電梯指示牌、出口坡道的光
function backdropGarage(ctx, h) {
  const rand = seeded(919);
  const g = ctx.createLinearGradient(0, -40, 0, h);
  g.addColorStop(0, '#24262d'); g.addColorStop(0.35, '#3a3d45'); g.addColorStop(1, '#5d616b');
  ctx.fillStyle = g; ctx.fillRect(-400, -400, WORLD.w + 800, h + 400);
  // 牆面：水泥板＋底下的黃黑警示條
  const wy = h * 0.38;
  ctx.fillStyle = '#6b6f78'; ctx.fillRect(-400, wy, WORLD.w + 800, h - wy);
  ctx.strokeStyle = 'rgba(20,20,30,0.35)'; ctx.lineWidth = 2;
  for (let x = 0; x < WORLD.w; x += 160) { ctx.beginPath(); ctx.moveTo(x, wy); ctx.lineTo(x, h); ctx.stroke(); }
  ctx.save(); ctx.beginPath(); ctx.rect(-400, h - 16, WORLD.w + 800, 16); ctx.clip();
  ctx.fillStyle = '#f3c93e'; ctx.fillRect(-400, h - 16, WORLD.w + 800, 16);
  ctx.fillStyle = INK;
  for (let x = -400; x < WORLD.w + 400; x += 28) { ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + 14, h); ctx.lineTo(x + 30, h - 16); ctx.lineTo(x + 16, h - 16); ctx.closePath(); ctx.fill(); }
  ctx.restore();
  // 天花板管線
  ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.moveTo(-400, 14); ctx.lineTo(WORLD.w + 400, 14); ctx.stroke();
  ctx.strokeStyle = '#c8372a'; ctx.lineWidth = 6; ctx.stroke();
  ctx.fillStyle = '#8a8f99'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  ctx.fillRect(-400, 26, WORLD.w + 800, 16); ctx.strokeRect(-400, 26, WORLD.w + 800, 16);
  for (let x = 40; x < WORLD.w; x += 120) { ctx.fillStyle = '#6f747e'; ctx.fillRect(x, 24, 8, 20); }
  // 日光燈＋光暈
  for (let x = 110; x < WORLD.w; x += 230) {
    const lg = ctx.createRadialGradient(x, 54, 4, x, 54, 120);
    lg.addColorStop(0, 'rgba(230,245,255,0.35)'); lg.addColorStop(1, 'rgba(230,245,255,0)');
    ctx.fillStyle = lg; ctx.fillRect(x - 120, -60, 240, 240);
    ctx.fillStyle = '#eef8ff'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.fillRect(x - 46, 48, 92, 9); ctx.strokeRect(x - 46, 48, 92, 9);
  }
  // 牌子
  const sign = (x, y, w, hh, bg, fg, text, size = 20) => {
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x - w / 2 + 4, y + 4, w, hh);
    ctx.fillStyle = bg; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.fillRect(x - w / 2, y, w, hh); ctx.strokeRect(x - w / 2, y, w, hh);
    ctx.fillStyle = fg; ctx.font = `900 ${size}px system-ui, "PingFang TC", "Noto Sans TC", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + hh / 2 + 1, w - 10);
  };
  // B1 大圓牌
  ctx.fillStyle = '#f3c93e'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(170, wy + 40, 34, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = INK; ctx.font = '40px Bangers, Impact, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('B1', 170, wy + 42);
  sign(440, wy + 18, 170, 34, '#1f7a45', '#fff', '↑ 出口 EXIT');
  sign(800, wy + 12, 330, 44, '#2a5db0', '#fff', '摸魚股份有限公司・員工停車場', 21);
  sign(1150, wy + 18, 190, 34, '#f4efe4', INK, '電梯 → 1F 大廳');
  sign(1360, wy + 70, 120, 30, '#c8372a', '#fff', '主管專用', 17);
  // 出口坡道的光（右邊）
  const rg = ctx.createLinearGradient(1480, 0, 1600, 0);
  rg.addColorStop(0, 'rgba(255,240,200,0)'); rg.addColorStop(1, 'rgba(255,240,200,0.45)');
  ctx.fillStyle = rg; ctx.beginPath(); ctx.moveTo(1480, h); ctx.lineTo(1540, wy); ctx.lineTo(WORLD.w + 400, wy - 30); ctx.lineTo(WORLD.w + 400, h); ctx.closePath(); ctx.fill();
  // 靠牆停的車（側面）
  for (const x of [320, 600, 980, 1260]) {
    const c = ['#e8452c', '#f4efe4', '#2a5db0', '#3a3d45'][Math.floor(rand() * 4)];
    ctx.fillStyle = c; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(x - 46, h - 18); ctx.lineTo(x - 46, h - 34); ctx.lineTo(x - 26, h - 36); ctx.lineTo(x - 14, h - 52); ctx.lineTo(x + 20, h - 52); ctx.lineTo(x + 34, h - 36); ctx.lineTo(x + 46, h - 34); ctx.lineTo(x + 46, h - 18); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2b3a55'; ctx.fillRect(x - 10, h - 48, 26, 11);
    ctx.fillStyle = INK; for (const wx of [x - 26, x + 26]) { ctx.beginPath(); ctx.arc(wx, h - 18, 8, 0, Math.PI * 2); ctx.fill(); }
  }
}

const BACKDROPS = { garage: backdropGarage, meadow: backdropMeadow, park: backdropPark, desert: backdropDesert, city: backdropCity };

// ── 整個賽道場景 ─────────────────────────────────────

// 在 ctx 目前的「世界座標」變換下畫出整個賽道（背景層，畫一次快取起來）
// iconAngle：正面圖示（摩天輪）要轉的角度，讓它在旋轉後的畫面上仍然是正的
export function drawTrackScene(ctx, track, opts = {}) {
  const tilt = opts.tilt || 1;
  if (tilt === 1) return drawScene(ctx, track, opts);
  // 2.5D：現在的座標要是畫面座標（跟世界一樣大）。先畫遠景，再換成地板座標畫賽道
  const themeId = (track.def && track.def.theme) || 'meadow';
  ctx.save();
  (BACKDROPS[themeId] || backdropMeadow)(ctx, WORLD.h * (1 - tilt));
  toGround(ctx, WORLD.h, tilt);
  K = tilt; curTrack = track;
  try { drawScene(ctx, track, { ...opts, iconAngle: 0 }); } finally { K = 1; curTrack = null; }
  ctx.restore();
}

function drawScene(ctx, track, { detail = true, iconAngle = 0 } = {}) {
  const th = themeOf(track);
  const themeId = (track.def && track.def.theme) || 'meadow';
  const deco = decorFor(track);
  const paintGround = () => {
    (GROUNDS[themeId] || groundMeadow)(ctx);
    if (detail) drawDots(ctx, deco.dots);
  };
  paintGround();

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const outer = track.width + track.runoff * 2;

  // 紅白路緣石（墨線框起來，一格一格）
  tracePath(ctx, track);
  ctx.lineWidth = outer + 40;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.lineWidth = outer + 32;
  ctx.strokeStyle = th.wall[0];
  ctx.stroke();
  const seg = 20, n = th.wall.length;
  ctx.lineCap = 'butt';
  for (let k = 1; k < n; k++) {
    ctx.setLineDash([seg, seg * (n - 1)]);
    ctx.lineDashOffset = -seg * k;
    ctx.strokeStyle = th.wall[k];
    ctx.stroke();
  }
  ctx.setLineDash([2, seg - 2]);
  ctx.lineDashOffset = 0;
  ctx.strokeStyle = 'rgba(29,28,34,0.7)';
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineCap = 'round';
  // 只有外圈有路緣石：把賽道圍起來的內側重畫一次地面蓋掉
  ctx.save();
  tracePath(ctx, track);
  ctx.clip();
  paintGround();
  ctx.restore();

  // 路肩外緣的墨線
  tracePath(ctx, track);
  ctx.lineWidth = outer + 8;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // 路肩
  tracePath(ctx, track);
  ctx.lineWidth = outer;
  ctx.strokeStyle = th.runoff;
  ctx.stroke();
  if (detail) {
    // 路肩上的髒污
    const rand = seeded(hashStr(track.id) + 3);
    for (let k = 0; k < 500; k++) {
      const i = Math.floor(rand() * track.n), sgn = rand() < 0.5 ? -1 : 1;
      const d = sgn * (track.half + 6 + rand() * (track.runoff - 10));
      ctx.fillStyle = k % 3 ? 'rgba(140,120,80,0.28)' : 'rgba(255,255,255,0.5)';
      ctx.fillRect(track.pts[i].x + track.nx[i] * d, track.pts[i].y + track.ny[i] * d, 2.5, 2.5);
    }
  }

  // 柏油（墨線邊）
  tracePath(ctx, track);
  ctx.lineWidth = track.width + 6;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.lineWidth = track.width;
  ctx.strokeStyle = th.asphalt;
  ctx.stroke();
  if (detail) {
    ctx.lineWidth = track.width - 10;
    ctx.strokeStyle = th.edge;
    ctx.stroke();
    ctx.lineWidth = track.width - 15;
    ctx.strokeStyle = th.asphalt;
    ctx.stroke();
    asphaltTexture(ctx, track);
    tracePath(ctx, track);
    ctx.lineWidth = 4;
    ctx.strokeStyle = th.center;
    ctx.setLineDash([24, 26]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 起終點方格線
  const p0 = track.pts[0];
  ctx.save();
  ctx.translate(p0.x, p0.y);
  ctx.rotate(Math.atan2(track.ty[0], track.tx[0]));
  const cells = 10, cw = track.width / cells;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < cells; c++) {
      ctx.fillStyle = (r + c) % 2 ? INK : '#fff';
      ctx.fillRect(-cw + r * cw, -track.half + c * cw, cw, cw);
    }
  }
  ctx.restore();

  if (detail) {
    // 起跑格
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.5;
    for (let slot = 0; slot < 8; slot++) {
      const back = 34 + Math.floor(slot / 2) * 44;
      const idx = (track.n - Math.round(back / track.ds) + track.n) % track.n;
      const off = (slot % 2 === 0 ? -1 : 1) * track.width * 0.22;
      const p = track.pts[idx];
      ctx.save();
      ctx.translate(p.x + track.nx[idx] * off, p.y + track.ny[idx] * off);
      ctx.rotate(Math.atan2(track.ty[idx], track.tx[idx]));
      ctx.beginPath();
      ctx.moveTo(10, -12); ctx.lineTo(22, -12); ctx.lineTo(22, 12); ctx.lineTo(10, 12);
      ctx.stroke();
      // 格位編號（漆在路面上）
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.font = '900 13px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.translate(-30, 0); ctx.rotate(Math.PI / 2);
      ctx.fillText(String(slot + 1), 0, 0);
      ctx.restore();
    }

    // 直線上的行進方向箭頭
    for (const i of deco.arrows) drawRoadArrow(ctx, track, i);
    // 急彎外側的箭頭板
    for (const b of deco.chevrons) drawChevronBoard(ctx, b);
    // 夜景：路燈照在路上的光
    for (const l of deco.lamps) drawLampLight(ctx, track, l);

    if (K === 1) {
      for (const c of deco.corners) drawItem(ctx, c);
      for (const s of deco.small) drawItem(ctx, s);
    }
  }
  // 大型地標連縮圖都畫，一眼就認得是哪個場景
  ctx.lineCap = 'round';
  if (K !== 1) {
    // 2.5D：大大小小的東西一起照「腳底」的 y 排序，前面的蓋住後面的
    const foot = (it) => (it.w ? it.y + it.h : it.kind === 'ferris' ? it.y + it.r * 0.82 : it.y);
    const all = [...deco.big, ...(detail ? [...deco.corners, ...deco.small] : [])].sort((a, b) => foot(a) - foot(b));
    for (const it of all) { ctx.lineCap = 'round'; drawItem(ctx, it, iconAngle); }
  } else for (const b of deco.big) drawItem(ctx, b, iconAngle);
  if (detail) {
    if (!th.ceiling) for (const l of deco.lamps) drawLampPost(ctx, track, l);
    // 彎道編號牌放在最上層
    for (const t of deco.tags) drawCornerTag(ctx, t, iconAngle);
  }
}

// 賽道縮圖（大廳選賽道用）
export function drawTrackThumb(canvas, track) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return false;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  const s = Math.min(w / WORLD.w, h / WORLD.h) * dpr;
  ctx.setTransform(s, 0, 0, s, (canvas.width - WORLD.w * s) / 2, (canvas.height - WORLD.h * s) / 2);
  drawTrackScene(ctx, track, { detail: false, tilt: TILT });
  return true;
}

// 測試用：彎道牌擺在哪裡
export function cornerTagsOf(track) {
  return decorFor(track).tags.map((t) => ({ num: t.num, name: t.name, x: Math.round(t.x), y: Math.round(t.y), w: t.w, h: t.h }));
}

// 測試用：看看每條賽道擺了哪些大型地標
// 街區的大樓、小公園是方的（x, y 是左上角），換成中心點＋內切半徑，並標成 lot（可以被畫面邊緣切掉）
export function landmarksOf(track) {
  return decorFor(track).big.map((b) => (b.w
    ? { kind: b.kind, x: Math.round(b.cx), y: Math.round(b.cy), r: Math.round(Math.min(b.w, b.h) / 2), lot: true }
    : { kind: b.kind, x: Math.round(b.x), y: Math.round(b.y), r: Math.round(b.r) }));
}
