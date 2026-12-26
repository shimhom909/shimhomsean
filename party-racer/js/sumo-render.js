// 摔角擂台的繪圖（美漫線稿風、斜俯視）：方形擂台、三條圍繩、四根角柱、台裙；
// 高度一律往畫面上方畫，所以後面的繩子畫在角色後面、前面的繩子畫在角色前面，看起來是立體的。
// 四個場地：尾牙宴會廳（辦公室場地，預設：紅毯、圓桌、摸彩舞台）、冠軍擂台（觀眾席＋入場舞台＋聚光燈）、泡泡擂台（泡泡池派對）、屋頂擂台（暴風雨的大樓頂樓）。
// 角色用 Q 版圖；翻出場外會飛一個弧線，落地後躺在場邊。

import { WORLD_W, WORLD_H, CENTER, SUMO, RING, FLOOR } from './sumo.js';
import { INK, drawChibi, chibiGrip, drawNameTag, drawSpeedLines, seeded, hatchArea } from './sprites.js';
import { drawBirdsCircle, drawWhiteFlag, drawLifeRing } from './gags.js';
import { attacking } from './moves.js';
import { TILT, toGround, tiltY, upright } from './oblique.js';

const SCALE = 0.34;          // Q 版圖縮放（世界單位／像素）
const FONT = 'system-ui, "PingFang TC", "Noto Sans TC", "Noto Sans CJK TC", sans-serif';
const COMIC = '"Bangers", ' + FONT;
const C = CENTER;
const P = RING.post, A = RING.apron;
// 護欄：左右兩道、後面一道（前面沒有，免得擋住畫面）
const WALL = { x0: FLOOR.x0 - 18, x1: FLOOR.x1 + 18, y: FLOOR.y0 - 20 };
const POSTS = { nw: [C.x - P, C.y - P], ne: [C.x + P, C.y - P], sw: [C.x - P, C.y + P], se: [C.x + P, C.y + P] };
// 2.5D：地板往後倒（oblique.js）。高度（柱子、繩子、台裙）要除以 TILT 才會是原本的高度；站著的東西用 up() 拉回直立
const HK = 1 / TILT;
const up = (ctx, x, y, fn) => upright(ctx, x, y, TILT, fn);
const BACK_Y = WALL.y - 40;   // 地板到這條線為止，再後面是後牆（畫面座標畫）

export const THEMES = {
  banquet: {
    floor: '#8e1f24', floorLine: 'rgba(60,8,12,0.45)', mat: '#f4ecd8', matShade: 'rgba(120,80,40,0.16)', apron: '#d8c9a6',
    skirt: '#b3202a', skirtText: '#ffd76a', skirtAccent: '#5a0c10', logo: '#b3202a', logo2: '#ffcf33',
    ropes: ['#ffcf33', '#fbf1d8', '#e23a2c'], post: '#d9b44a', pads: { nw: '#e23a2c', ne: '#ffcf33', sw: '#ffcf33', se: '#e23a2c' },
    night: true,
  },
  arena: {
    floor: '#2b2840', floorLine: 'rgba(10,8,20,0.55)', mat: '#ece8df', matShade: 'rgba(80,70,60,0.16)', apron: '#cfc9bb',
    skirt: '#1b1a1f', skirtText: '#fbf1d8', skirtAccent: '#e23a2c', logo: '#2a5db0', logo2: '#e23a2c',
    ropes: ['#2a5db0', '#fbf1d8', '#e23a2c'], post: '#c3c6cf', pads: { nw: '#e23a2c', ne: '#fbf1d8', sw: '#fbf1d8', se: '#2a5db0' },
    night: true,
  },
  foam: {
    floor: '#3bb5dc', floorLine: 'rgba(255,255,255,0.35)', mat: '#e4f6fc', matShade: 'rgba(40,120,160,0.16)', apron: '#b3e1f0',
    skirt: '#ff70a6', skirtText: '#fff', skirtAccent: '#ffcf33', logo: '#ff70a6', logo2: '#3cc6e8',
    ropes: ['#3cc6e8', '#fbf1d8', '#ff70a6'], post: '#fbf1d8', pads: { nw: '#ffcf33', ne: '#3fa34d', sw: '#ff70a6', se: '#3cc6e8' },
    night: false,
  },
  roof: {
    floor: '#4b505c', floorLine: 'rgba(20,22,30,0.5)', mat: '#c9cdd6', matShade: 'rgba(30,40,60,0.2)', apron: '#a5abb8',
    skirt: '#ffcf33', skirtText: '#1b1a1f', skirtAccent: '#1b1a1f', logo: '#1b1a1f', logo2: '#ffcf33',
    ropes: ['#ffcf33', '#fbf1d8', '#ffcf33'], post: '#8e939f', pads: { nw: '#1b1a1f', ne: '#1b1a1f', sw: '#1b1a1f', se: '#1b1a1f' },
    night: true,
  },
};
const themeOf = (stage) => THEMES[stage.theme] || THEMES.arena;

// ── 靜態背景（畫一次）─────────────────────────────────

// 現在的座標要是畫面座標（跟世界一樣大）：先畫後牆，再換成地板座標畫場地和擂台
export function drawSumoBackground(ctx, stage) {
  const T = themeOf(stage);
  const rand = seeded({ arena: 41, foam: 77, roof: 13, banquet: 29 }[stage.theme] || 41);
  const back = seeded({ arena: 5, foam: 9, roof: 3, banquet: 7 }[stage.theme] || 5);
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (stage.theme === 'foam') drawPoolBack(ctx, T, back);
  else if (stage.theme === 'roof') drawRoofBack(ctx, T, back);
  else if (stage.theme === 'banquet') drawBanquetBack(ctx, T, back);
  else drawArenaBack(ctx, T, back);
  ctx.save();
  toGround(ctx, WORLD_H);
  ctx.save();
  ctx.beginPath(); ctx.rect(-400, BACK_Y, WORLD_W + 800, WORLD_H + 600); ctx.clip();
  if (stage.theme === 'foam') drawPoolSide(ctx, T, rand);
  else if (stage.theme === 'roof') drawRooftop(ctx, T, rand);
  else if (stage.theme === 'banquet') drawBanquetHall(ctx, T, rand);
  else drawArenaHall(ctx, T, rand);
  // 後牆腳的陰影
  const ao = ctx.createLinearGradient(0, BACK_Y, 0, BACK_Y + 90);
  ao.addColorStop(0, 'rgba(8,6,16,0.45)'); ao.addColorStop(1, 'rgba(8,6,16,0)');
  ctx.fillStyle = ao; ctx.fillRect(-400, BACK_Y, WORLD_W + 800, 90);
  ctx.restore();
  if (stage.theme === 'roof') roofProps(ctx);
  drawRingBody(ctx, stage, T, rand);
  // 打光：擂台最亮，越往外越暗（夜景更明顯）
  const g = ctx.createRadialGradient(C.x, C.y, A * 0.9, C.x, C.y, 1050);
  g.addColorStop(0, 'rgba(10,8,20,0)');
  g.addColorStop(1, T.night ? 'rgba(10,8,20,0.55)' : 'rgba(20,40,60,0.2)');
  ctx.fillStyle = g;
  ctx.fillRect(-400, -500, WORLD_W + 800, WORLD_H + 900);
  ctx.restore();
  ctx.restore();
}

// ── 後牆（畫面座標，y 從 0 到 tiltY(BACK_Y)）─────────────

const backBase = () => tiltY(BACK_Y, WORLD_H);

// 看台：一排一排往上退，越上面越小、越暗
function tierCrowd(ctx, rand, x0, x1, y0, y1, rows, skip) {
  const rowY = (i) => y0 + (y1 - y0) * (i / rows);
  for (let i = 0; i < rows; i++) {
    const ya = rowY(i), yb = rowY(i + 1), h = yb - ya;
    const k = 0.62 + 0.38 * (i / rows);
    ctx.fillStyle = i % 2 ? '#25223a' : '#2d2a46';
    ctx.fillRect(x0, ya, x1 - x0, h);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(x0, yb - h * 0.22, x1 - x0, h * 0.22);
    const step = 34 * k;
    for (let x = x0 + (i % 2) * step * 0.5; x < x1; x += step) {
      if (skip && x > skip[0] && x < skip[1]) continue;
      if (rand() < 0.07) continue;
      fan(ctx, x + (rand() - 0.5) * 5, yb - h * 0.22 - 12 * k, rand, k, Math.max(0, rows - 1 - i) + 1);
    }
  }
}

// 冠軍擂台：兩邊看台坐滿觀眾，中間是入場舞台（桁架、大螢幕、煙火柱）
function drawArenaBack(ctx, T, rand) {
  const yb = backBase();
  ctx.fillStyle = '#16141f';
  ctx.fillRect(-300, -300, WORLD_W + 600, yb + 300);
  const sx0 = C.x - 270, sx1 = C.x + 270;
  tierCrowd(ctx, rand, -300, WORLD_W + 300, -8, yb - 18, 6, [sx0 - 20, sx1 + 20]);
  // 看台前的廣告看板
  ctx.fillStyle = '#0f0e18';
  ctx.fillRect(-300, yb - 20, WORLD_W + 600, 20);
  ctx.font = `900 14px ${COMIC}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ['PARTY ★ RUMBLE', 'NO MERCY', '加班到天亮', 'PARTY ★ RUMBLE', '今晚誰倒下'].forEach((t, i) => {
    const x = 120 + i * 340;
    if (x > sx0 - 40 && x < sx1 + 40) return;
    ctx.fillStyle = i % 2 ? '#7ef0ff' : '#ffcf33'; ctx.fillText(t, x, yb - 9);
  });
  // 舞台：桁架塔
  ctx.save();
  for (const x of [sx0 - 22, sx1 + 22]) truss(ctx, x - 12, -20, 24, yb - 4, true);
  truss(ctx, sx0 - 34, 2, sx1 - sx0 + 68, 20, false);
  // 大螢幕
  const y0 = 26, y1 = yb - 54;
  ctx.fillStyle = '#0f0e18'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.rect(sx0, y0, sx1 - sx0, y1 - y0); ctx.fill(); ctx.stroke();
  const sg = ctx.createLinearGradient(0, y0, 0, y1);
  sg.addColorStop(0, '#3a1f6b'); sg.addColorStop(0.55, '#c2306b'); sg.addColorStop(1, '#ff8a3c');
  ctx.fillStyle = sg; ctx.globalAlpha = 0.85;
  ctx.fillRect(sx0 + 6, y0 + 6, sx1 - sx0 - 12, y1 - y0 - 12);
  ctx.globalAlpha = 1;
  // 螢幕上的放射線
  ctx.save();
  ctx.beginPath(); ctx.rect(sx0 + 6, y0 + 6, sx1 - sx0 - 12, y1 - y0 - 12); ctx.clip();
  ctx.fillStyle = 'rgba(255,220,120,0.18)';
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(C.x, (y0 + y1) / 2);
    ctx.lineTo(C.x + Math.cos(a) * 600, (y0 + y1) / 2 + Math.sin(a) * 600);
    ctx.lineTo(C.x + Math.cos(a + 0.12) * 600, (y0 + y1) / 2 + Math.sin(a + 0.12) * 600);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  for (let y = y0 + 6; y < y1; y += 4) ctx.fillRect(sx0 + 6, y, sx1 - sx0 - 12, 1.5);
  ctx.restore();
  ctx.font = `900 44px ${COMIC}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 9; ctx.strokeStyle = INK; ctx.strokeText('PARTY RUMBLE', C.x, (y0 + y1) / 2 + 2);
  ctx.fillStyle = '#ffcf33'; ctx.fillText('PARTY RUMBLE', C.x, (y0 + y1) / 2 + 2);
  ctx.font = `900 15px ${FONT}`; ctx.fillStyle = '#fbf1d8';
  ctx.fillText('★ 派對摔角之夜 ★', C.x, y1 - 16);
  // 舞台平台（正面看得到）＋入場口
  const p0 = y1 + 6;
  ctx.fillStyle = '#2b2838'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.rect(sx0 - 50, p0, sx1 - sx0 + 100, yb - p0); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#3a3654';
  ctx.fillRect(sx0 - 50, p0, sx1 - sx0 + 100, 8);
  for (let x = sx0 - 40; x < sx1 + 50; x += 26) {
    ctx.fillStyle = (x / 26) % 2 < 1 ? '#ffcf33' : '#fbf1d8';
    ctx.beginPath(); ctx.arc(x, yb - 8, 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#0f0e18';
  ctx.beginPath(); ctx.rect(C.x - 62, p0 + 8, 124, yb - p0 - 8); ctx.fill();
  const lg = ctx.createLinearGradient(0, p0, 0, yb);
  lg.addColorStop(0, 'rgba(255,200,120,0.5)'); lg.addColorStop(1, 'rgba(255,200,120,0)');
  ctx.fillStyle = lg; ctx.fillRect(C.x - 62, p0 + 8, 124, yb - p0 - 8);
  // 煙火柱
  for (const x of [sx0 - 70, sx1 + 70]) {
    ctx.fillStyle = '#3a3654'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.rect(x - 12, yb - 30, 24, 30); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ff8a3c';
    ctx.beginPath(); ctx.moveTo(x - 10, yb - 30); ctx.quadraticCurveTo(x - 16, yb - 70, x, yb - 96); ctx.quadraticCurveTo(x + 16, yb - 70, x + 10, yb - 30); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffcf33';
    ctx.beginPath(); ctx.moveTo(x - 5, yb - 30); ctx.quadraticCurveTo(x - 7, yb - 54, x, yb - 70); ctx.quadraticCurveTo(x + 7, yb - 54, x + 5, yb - 30); ctx.closePath(); ctx.fill();
  }
  // 桁架上的燈
  for (let i = 0; i < 9; i++) {
    const x = sx0 - 20 + i * ((sx1 - sx0 + 40) / 8);
    const c = ['#ff70a6', '#7ef0ff', '#ffcf33'][i % 3];
    const g = ctx.createRadialGradient(x, 24, 1, x, 24, 22);
    g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - 22, 2, 44, 44);
    ctx.fillStyle = '#1b1a1f'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(x - 6, 16, 12, 10, 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, 26, 3.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // 兩邊的直立布條
  for (const [x, c, t] of [[150, '#e23a2c', 'RUMBLE'], [WORLD_W - 150, '#2a5db0', 'RUMBLE']]) {
    ctx.save();
    ctx.translate(x, -4);
    ctx.fillStyle = c; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(26, 0); ctx.lineTo(26, 120); ctx.lineTo(0, 136); ctx.lineTo(-26, 120); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fbf1d8'; ctx.font = `900 17px ${COMIC}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    t.split('').forEach((ch, i) => ctx.fillText(ch, 0, 16 + i * 18));
    ctx.restore();
  }
}

// 尾牙宴會廳的後牆：紅色布幕舞台、「摸魚股份有限公司 年終尾牙」紅布條、摸彩箱、獎品看板、燈籠、春聯
function drawBanquetBack(ctx, T, rand) {
  const yb = backBase();
  // 牆：深紅＋金色雲紋
  const wall = ctx.createLinearGradient(0, -40, 0, yb);
  wall.addColorStop(0, '#4a0c12'); wall.addColorStop(1, '#6e141b');
  ctx.fillStyle = wall; ctx.fillRect(-300, -300, WORLD_W + 600, yb + 300);
  ctx.strokeStyle = 'rgba(255,207,51,0.18)'; ctx.lineWidth = 2;
  for (let y = 10; y < yb; y += 46) for (let x = (y / 46 % 2) * 40; x < WORLD_W; x += 80) {
    ctx.beginPath(); ctx.arc(x, y, 10, Math.PI, Math.PI * 2); ctx.arc(x + 14, y, 6, Math.PI, Math.PI * 2); ctx.stroke();
  }
  // 中央舞台：布幕＋布條
  const sx0 = C.x - 300, sx1 = C.x + 300, top = 4;
  ctx.fillStyle = '#2b0a0d'; ctx.fillRect(sx0, top, sx1 - sx0, yb - top);
  const cur = (x0, x1, dir) => {
    for (let x = x0, k = 0; x < x1; x += 22, k++) {
      ctx.fillStyle = k % 2 ? '#a8141f' : '#c41e2a';
      ctx.fillRect(x, top, 22, yb - top);
    }
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.strokeRect(x0, top, x1 - x0, yb - top);
    ctx.fillStyle = '#ffcf33';
    ctx.beginPath(); ctx.ellipse(dir < 0 ? x1 - 10 : x0 + 10, yb * 0.6, 8, 14, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  };
  cur(sx0, sx0 + 120, -1); cur(sx1 - 120, sx1, 1);
  // 上方的垂幔（一段段弧形）
  ctx.fillStyle = '#d42a35'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  for (let x = sx0; x < sx1; x += 100) {
    ctx.beginPath(); ctx.moveTo(x, top); ctx.quadraticCurveTo(x + 50, top + 46, x + 100, top); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#ffcf33';
  for (let x = sx0; x <= sx1; x += 100) { ctx.beginPath(); ctx.arc(x, top + 4, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  // 紅布條
  const by = 54;
  ctx.fillStyle = '#e02a34'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.rect(sx0 + 130, by, sx1 - sx0 - 260, 62); ctx.fill(); ctx.stroke();
  ctx.font = `900 30px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 6; ctx.strokeStyle = '#5a0c10'; ctx.strokeText('摸魚股份有限公司', C.x, by + 22);
  ctx.fillStyle = '#ffd76a'; ctx.fillText('摸魚股份有限公司', C.x, by + 22);
  ctx.font = `900 18px ${FONT}`; ctx.fillStyle = '#fbf1d8';
  ctx.fillText('★ 年終尾牙・摔角大賽 ★', C.x, by + 48);
  // 舞台台面＋摸彩箱
  const p0 = yb - 34;
  ctx.fillStyle = '#5a1a1e'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.rect(sx0 + 100, p0, sx1 - sx0 - 200, yb - p0); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#7a2a2e'; ctx.fillRect(sx0 + 100, p0, sx1 - sx0 - 200, 6);
  ctx.fillStyle = '#e02a34'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.rect(C.x + 120, p0 - 46, 60, 46); ctx.fill(); ctx.stroke();
  ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(C.x + 150, p0 - 46, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd76a'; ctx.font = `900 13px ${FONT}`; ctx.fillText('摸彩箱', C.x + 150, p0 - 22);
  // 講台＋麥克風
  ctx.fillStyle = '#8a5a2b'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(C.x - 190, p0); ctx.lineTo(C.x - 196, p0 - 50); ctx.lineTo(C.x - 134, p0 - 50); ctx.lineTo(C.x - 140, p0); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(C.x - 165, p0 - 50); ctx.lineTo(C.x - 158, p0 - 70); ctx.stroke();
  ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(C.x - 157, p0 - 73, 5, 0, Math.PI * 2); ctx.fill();
  // 左：獎品看板；右：春聯
  const board = (x, w, title, lines) => {
    ctx.fillStyle = '#fbf1d8'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.rect(x, 26, w, yb - 60); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e02a34'; ctx.fillRect(x, 26, w, 30); ctx.strokeRect(x, 26, w, 30);
    ctx.fillStyle = '#ffd76a'; ctx.font = `900 18px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText(title, x + w / 2, 42);
    ctx.textAlign = 'left'; ctx.font = `700 15px ${FONT}`; ctx.fillStyle = INK;
    lines.forEach((t, i) => ctx.fillText(t, x + 12, 74 + i * 24));
  };
  board(110, 250, '摸彩獎品', ['頭獎：年假三天', '二獎：免加班券', '三獎：老闆簽名照', '安慰獎：衛生紙一串']);
  for (const [x, t] of [[1240, '業績長紅'], [1300, '年年有魚']]) {
    ctx.fillStyle = '#d42a35'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.rect(x - 22, 20, 44, yb - 50); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffd76a'; ctx.font = `900 22px ${FONT}`; ctx.textAlign = 'center';
    t.split('').forEach((ch, i) => ctx.fillText(ch, x, 44 + i * 30));
  }
  // 大圓桌那邊的同事（遠處，只看得到頭）
  for (const [x0, x1] of [[-300, 90], [380, sx0 - 10], [sx1 + 10, 1200], [1340, WORLD_W + 300]]) {
    for (let x = x0 + 14; x < x1; x += 30 + rand() * 10) fan(ctx, x, yb - 8, rand, 0.7, 2);
  }
  // 燈籠
  for (let x = 60; x < WORLD_W; x += 190) {
    if (x > sx0 - 20 && x < sx1 + 20) continue;
    ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, -10); ctx.lineTo(x, 8); ctx.stroke();
    ctx.fillStyle = '#e02a34'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(x, 24, 18, 16, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffcf33'; ctx.fillRect(x - 10, 6, 20, 4); ctx.fillRect(x - 10, 38, 20, 4);
    ctx.strokeStyle = '#ffcf33'; ctx.beginPath(); ctx.moveTo(x, 42); ctx.lineTo(x, 54); ctx.stroke();
    const g = ctx.createRadialGradient(x, 24, 4, x, 24, 50);
    g.addColorStop(0, 'rgba(255,170,90,0.35)'); g.addColorStop(1, 'rgba(255,170,90,0)');
    ctx.fillStyle = g; ctx.fillRect(x - 50, -26, 100, 100);
  }
}

// 尾牙宴會廳的地板：紅地毯、兩邊一桌桌圓桌（紅桌巾、轉盤、菜、啤酒），同事圍著坐
function drawBanquetHall(ctx, T, rand) {
  ctx.fillStyle = '#3a0c10';
  ctx.fillRect(-200, -200, WORLD_W + 400, WORLD_H + 400);
  // 地毯花紋
  ctx.fillStyle = T.floor;
  ctx.fillRect(WALL.x0, WALL.y, WALL.x1 - WALL.x0, WORLD_H + 200);
  ctx.strokeStyle = 'rgba(255,207,51,0.18)'; ctx.lineWidth = 2;
  for (let y = WALL.y + 30; y < WORLD_H + 200; y += 60) for (let x = WALL.x0 + 30 + ((y / 60) % 2) * 30; x < WALL.x1; x += 60) {
    ctx.beginPath(); ctx.moveTo(x, y - 10); ctx.lineTo(x + 10, y); ctx.lineTo(x, y + 10); ctx.lineTo(x - 10, y); ctx.closePath(); ctx.stroke();
  }
  // 走道（舞台到擂台）：金邊紅毯
  const rx0 = C.x - 62, rx1 = C.x + 62;
  ctx.fillStyle = '#c41e2a'; ctx.fillRect(rx0, -40, rx1 - rx0, C.y - A + 40);
  ctx.strokeStyle = '#ffcf33'; ctx.lineWidth = 4; ctx.strokeRect(rx0 + 4, -40, rx1 - rx0 - 8, C.y - A + 40);
  ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.strokeRect(rx0, -40, rx1 - rx0, C.y - A + 40);
  // 兩邊的圓桌
  for (const [x0, x1] of [[-200, WALL.x0 - 12], [WALL.x1 + 12, WORLD_W + 200]]) {
    for (let y = 60, row = 0; y < WORLD_H + 80; y += 230, row++) {
      for (let x = x0 + 110 + (row % 2) * 40; x < x1 - 60; x += 230) banquetTable(ctx, x, y, rand);
    }
  }
  barricades(ctx, '#d9b44a', '#8e1f24', [rx0, rx1]);
  announceTable(ctx, FLOOR.x0 + 16, C.y - 120);
  bellTable(ctx, FLOOR.x1 - 70, C.y + 40);
  ringSteps(ctx, C.x - A - 2, C.y + A - 70, -1);
  ringSteps(ctx, C.x + A + 2, C.y - A + 10, 1);
}

// 一張圓桌（地板座標）：後半圈的人 → 桌子 → 前半圈的人
function banquetTable(ctx, x, y, rand) {
  const R = 70, n = 8;
  const seats = [];
  for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + 0.2; seats.push([x + Math.cos(a) * (R + 22), y + Math.sin(a) * (R + 22)]); }
  const sit = (sx, sy) => up(ctx, sx, sy, () => fan(ctx, sx, sy, rand, 0.95, 1));
  seats.filter(([, sy]) => sy < y).forEach(([sx, sy]) => sit(sx, sy));
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.arc(x + 8, y + 12, R + 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d42a35'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, R + 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fbf1d8';
  ctx.beginPath(); ctx.arc(x, y, R - 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(180,140,90,0.5)';
  ctx.beginPath(); ctx.arc(x, y, R * 0.45, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // 菜：魚（年年有魚）、雞、湯
  ctx.fillStyle = '#e8a04a';
  ctx.beginPath(); ctx.ellipse(x - 8, y - 4, 20, 9, 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 10, y - 2); ctx.lineTo(x + 20, y - 10); ctx.lineTo(x + 20, y + 6); ctx.closePath(); ctx.fill(); ctx.stroke();
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.5, px = x + Math.cos(a) * (R - 18), py = y + Math.sin(a) * (R - 18);
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(px, py, 8, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 1.5; ctx.stroke();
    if (k % 2 === 0) { ctx.fillStyle = '#ffcf33'; ctx.beginPath(); ctx.arc(px + 10, py - 6, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  }
  // 啤酒瓶
  for (const [dx, dy] of [[-30, 24], [26, 22]]) { ctx.fillStyle = '#3f8f4a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x + dx, y + dy, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  ctx.lineWidth = 3;
  seats.filter(([, sy]) => sy >= y).forEach(([sx, sy]) => sit(sx, sy));
}

// 桁架：鐵管＋之字形斜撐
function truss(ctx, x, y, w, h, vertical) {
  ctx.save();
  ctx.strokeStyle = INK; ctx.lineWidth = 5;
  ctx.strokeRect(x, y, w, h);
  ctx.strokeStyle = '#9aa0ad'; ctx.lineWidth = 2.5;
  ctx.strokeRect(x, y, w, h);
  ctx.lineWidth = 1.6; ctx.strokeStyle = '#7d8392';
  ctx.beginPath();
  if (vertical) for (let yy = y, k = 0; yy < y + h; yy += w, k++) { ctx.moveTo(x + (k % 2 ? w : 0), yy); ctx.lineTo(x + (k % 2 ? 0 : w), Math.min(y + h, yy + w)); }
  else for (let xx = x, k = 0; xx < x + w; xx += h, k++) { ctx.moveTo(xx, y + (k % 2 ? h : 0)); ctx.lineTo(Math.min(x + w, xx + h), y + (k % 2 ? 0 : h)); }
  ctx.stroke();
  ctx.restore();
}

// 泡泡擂台：海邊的大白天，藍天白雲、海平線、DJ 舞台、彩旗、充氣溜滑梯
function drawPoolBack(ctx, T, rand) {
  const yb = backBase();
  const sea = 92, deck = 128;
  const sky = ctx.createLinearGradient(0, -40, 0, sea);
  sky.addColorStop(0, '#5bc0f0'); sky.addColorStop(1, '#bfeaff');
  ctx.fillStyle = sky; ctx.fillRect(-300, -300, WORLD_W + 600, sea + 300);
  // 太陽、雲
  const sun = ctx.createRadialGradient(240, 20, 10, 240, 20, 130);
  sun.addColorStop(0, 'rgba(255,250,210,1)'); sun.addColorStop(0.25, 'rgba(255,240,170,0.9)'); sun.addColorStop(1, 'rgba(255,240,170,0)');
  ctx.fillStyle = sun; ctx.fillRect(110, -110, 260, 260);
  for (const [x, y, s] of [[520, 26, 1], [980, 14, 1.3], [1380, 40, 0.9], [60, 60, 0.8]]) cloud(ctx, x, y, s);
  // 海
  ctx.fillStyle = '#2aa3d8'; ctx.fillRect(-300, sea, WORLD_W + 600, deck - sea);
  ctx.fillStyle = '#5cc5ec'; ctx.fillRect(-300, sea, WORLD_W + 600, 5);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
  for (let i = 0; i < 40; i++) {
    const x = rand() * WORLD_W, y = sea + 8 + rand() * (deck - sea - 12), w = 10 + rand() * 26;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.stroke();
  }
  // 遠方的小島
  ctx.fillStyle = '#3b8a5a';
  ctx.beginPath(); ctx.ellipse(1240, sea + 2, 110, 18, 0, Math.PI, 0); ctx.fill();
  for (const x of [1200, 1260]) { ctx.strokeStyle = '#2f6b47'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, sea - 8); ctx.lineTo(x + 4, sea - 34); ctx.stroke(); ctx.fillStyle = '#2f6b47'; ctx.beginPath(); ctx.ellipse(x + 4, sea - 36, 16, 6, 0, 0, Math.PI * 2); ctx.fill(); }
  // 池邊步道
  ctx.fillStyle = '#f3e6c6'; ctx.fillRect(-300, deck, WORLD_W + 600, yb - deck);
  ctx.strokeStyle = 'rgba(160,130,80,0.35)'; ctx.lineWidth = 2;
  for (let x = -300; x < WORLD_W + 300; x += 44) { ctx.beginPath(); ctx.moveTo(x, deck); ctx.lineTo(x, yb); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(-300, (deck + yb) / 2); ctx.lineTo(WORLD_W + 300, (deck + yb) / 2); ctx.stroke();
  // 彩旗（兩條）
  for (const [y0, sag] of [[6, 46], [20, 38]]) {
    ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = -20; x <= WORLD_W + 20; x += 20) { const u = (x % 400) / 400; const y = y0 + Math.sin(u * Math.PI) * sag; x === -20 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
    ctx.stroke();
    for (let x = 0, k = 0; x <= WORLD_W; x += 40, k++) {
      const u = (x % 400) / 400, y = y0 + Math.sin(u * Math.PI) * sag;
      ctx.fillStyle = SHIRTS[k % 7]; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x - 9, y); ctx.lineTo(x + 9, y); ctx.lineTo(x, y + 18); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
  // 充氣溜滑梯（左）
  ctx.save();
  ctx.translate(250, yb);
  ctx.fillStyle = '#ffcf33'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.roundRect(-70, -120, 50, 120, 14); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ff70a6';
  ctx.beginPath(); ctx.moveTo(-30, -118); ctx.quadraticCurveTo(40, -110, 70, -8); ctx.lineTo(110, -8); ctx.lineTo(110, 0); ctx.lineTo(40, 0); ctx.quadraticCurveTo(10, -80, -30, -86); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-20, -108); ctx.quadraticCurveTo(36, -98, 58, -12); ctx.stroke();
  ctx.restore();
  // DJ 舞台：拱門招牌、DJ 台、兩邊大喇叭、泡泡砲
  const dx0 = C.x - 190, dx1 = C.x + 190;
  ctx.fillStyle = '#ff70a6'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(dx0, yb); ctx.lineTo(dx0, 40); ctx.quadraticCurveTo(C.x, -8, dx1, 40); ctx.lineTo(dx1, yb); ctx.lineTo(dx1 - 22, yb); ctx.lineTo(dx1 - 22, 52); ctx.quadraticCurveTo(C.x, 16, dx0 + 22, 52); ctx.lineTo(dx0 + 22, yb); ctx.closePath(); ctx.fill(); ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const u = i / 11, x = dx0 + 11 + u * (dx1 - dx0 - 22), y = 46 - Math.sin(u * Math.PI) * 30;
    ctx.fillStyle = i % 2 ? '#7ef0ff' : '#ffcf33';
    ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.font = `900 30px ${COMIC}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.strokeText('FOAM PARTY', C.x, 64);
  ctx.fillStyle = '#7ef0ff'; ctx.fillText('FOAM PARTY', C.x, 64);
  ctx.fillStyle = '#1b1a1f'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.rect(C.x - 110, yb - 52, 220, 52); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#3a3654';
  for (const x of [C.x - 60, C.x + 60]) { ctx.beginPath(); ctx.arc(x, yb - 40, 16, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#7ef0ff'; ctx.beginPath(); ctx.arc(x, yb - 40, 4, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#3a3654'; }
  for (let i = 0; i < 9; i++) { ctx.fillStyle = ['#ff70a6', '#ffcf33', '#7ef0ff'][i % 3]; ctx.fillRect(C.x - 36 + i * 8, yb - 22, 5, 10 - (i % 3) * 3); }
  for (const x of [dx0 - 44, dx1 + 44]) {
    ctx.fillStyle = '#2b2a30'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.rect(x - 30, yb - 96, 60, 96); ctx.fill(); ctx.stroke();
    for (const [yy, r] of [[yb - 66, 20], [yb - 24, 12]]) {
      ctx.fillStyle = '#4b4a52'; ctx.beginPath(); ctx.arc(x, yy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x, yy, r * 0.35, 0, Math.PI * 2); ctx.fill();
    }
  }
  // 泡泡砲噴出來的泡泡
  for (const [x, dir] of [[dx0 - 110, 1], [dx1 + 110, -1]]) {
    ctx.fillStyle = '#9aa0ad'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.save(); ctx.translate(x, yb - 20); ctx.rotate(-dir * 0.5);
    ctx.beginPath(); ctx.roundRect(-14, -40, 28, 50, 6); ctx.fill(); ctx.stroke();
    ctx.restore();
    for (let i = 0; i < 9; i++) foamBlob(ctx, x + dir * (20 + i * 16) + (rand() - 0.5) * 20, yb - 70 - i * 9 + (rand() - 0.5) * 20, 12 + rand() * 12, rand);
  }
  // 椰子樹
  for (const x of [70, 470, 1130, 1530]) up(ctx, x, yb - 4, () => palm(ctx, x, yb - 4, rand));
  // 跳舞的人
  for (let x = 560; x < dx0 - 60; x += 38) fan(ctx, x + (rand() - 0.5) * 8, yb - 14, rand, 0.8, 1);
  for (let x = dx1 + 70; x < 1060; x += 38) fan(ctx, x + (rand() - 0.5) * 8, yb - 14, rand, 0.8, 1);
  for (const [x, y, c] of [[700, 40, '#e23a2c'], [930, 70, '#ffcf33']]) beachBall(ctx, x, y, c);
}

function cloud(ctx, x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = 'rgba(27,26,31,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath();
  for (const [dx, dy, r] of [[-40, 6, 20], [-14, -6, 28], [18, 0, 24], [44, 8, 17]]) { ctx.moveTo(dx + r, dy); ctx.arc(dx, dy, r, 0, Math.PI * 2); }
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(160,210,240,0.45)';
  ctx.beginPath(); ctx.ellipse(0, 18, 58, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function beachBall(ctx, x, y, c) {
  ctx.save(); ctx.translate(x, y);
  ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  for (let k = 0; k < 6; k++) {
    ctx.fillStyle = k % 2 ? '#fbf1d8' : [c, '#2a5db0', '#3fa34d'][k / 2];
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 16, (k / 6) * Math.PI * 2, ((k + 1) / 6) * Math.PI * 2); ctx.closePath(); ctx.fill();
  }
  ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.ellipse(-6, -7, 5, 3, -0.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// 屋頂擂台：暴風雨的夜空、遠近兩層大樓、霓虹看板、頂樓的女兒牆
function drawRoofBack(ctx, T, rand) {
  const yb = backBase();
  const sky = ctx.createLinearGradient(0, -60, 0, yb);
  sky.addColorStop(0, '#0b0f24'); sky.addColorStop(0.6, '#1f2650'); sky.addColorStop(1, '#3a2f5c');
  ctx.fillStyle = sky; ctx.fillRect(-300, -300, WORLD_W + 600, yb + 300);
  // 月亮被雲遮一半
  const mg = ctx.createRadialGradient(1290, 34, 8, 1290, 34, 90);
  mg.addColorStop(0, 'rgba(230,235,255,0.5)'); mg.addColorStop(1, 'rgba(230,235,255,0)');
  ctx.fillStyle = mg; ctx.fillRect(1200, -56, 180, 180);
  ctx.fillStyle = '#e9ecf7'; ctx.beginPath(); ctx.arc(1290, 34, 24, 0, Math.PI * 2); ctx.fill();
  // 烏雲
  for (let i = 0; i < 16; i++) {
    const x = rand() * WORLD_W, y = -10 + rand() * 50, w = 90 + rand() * 140;
    ctx.fillStyle = i % 3 ? 'rgba(40,44,72,0.92)' : 'rgba(58,62,96,0.92)';
    ctx.beginPath(); ctx.ellipse(x, y, w, 22 + rand() * 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(160,170,220,0.25)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x, y, w, 22, 0, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
  }
  // 遠的一層大樓（小、偏藍）
  const skyline = (y0, hMin, hMax, wMin, wMax, col, winA, far) => {
    for (let x = -60; x < WORLD_W + 60;) {
      const w = wMin + rand() * (wMax - wMin), h = hMin + rand() * (hMax - hMin);
      ctx.fillStyle = col;
      ctx.fillRect(x, y0 - h, w, h + 200);
      if (!far && rand() < 0.3) { ctx.fillRect(x + w * 0.4, y0 - h - 18, w * 0.2, 18); }
      ctx.fillStyle = `rgba(255,214,120,${winA})`;
      for (let wy = y0 - h + 8; wy < y0 + 4; wy += far ? 9 : 12) for (let wx = x + 5; wx < x + w - 5; wx += far ? 7 : 10) if (rand() < 0.32) ctx.fillRect(wx, wy, far ? 2.5 : 4, far ? 3 : 5);
      x += w + rand() * 8;
    }
  };
  skyline(yb - 34, 30, 80, 30, 60, '#1a2142', 0.45, true);
  skyline(yb - 18, 50, 120, 50, 110, '#12172f', 0.7, false);
  // 尖塔＋紅燈
  ctx.strokeStyle = '#0c1024'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(420, yb - 20); ctx.lineTo(420, -2); ctx.stroke();
  ctx.fillStyle = '#ff4a3a'; ctx.beginPath(); ctx.arc(420, -4, 5, 0, Math.PI * 2); ctx.fill();
  // 霓虹看板
  const neon = (x, y, w, h, t, c) => {
    ctx.fillStyle = '#0d0b18'; ctx.strokeStyle = c; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 6); ctx.fill(); ctx.stroke();
    ctx.shadowColor = c; ctx.shadowBlur = 14;
    ctx.font = `900 ${Math.round(h * 0.58)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = c; ctx.fillText(t, x, y + 1);
    ctx.shadowBlur = 0;
  };
  neon(C.x, yb - 112, 300, 48, '屋頂決鬥 RUMBLE', '#ff5ec4');
  neon(230, yb - 92, 150, 34, '加班到天亮', '#7ef0ff');
  neon(1360, yb - 86, 130, 32, '今晚不收工', '#ffcf33');
  // 女兒牆（頂樓的邊，看得到正面）
  ctx.fillStyle = '#555b69'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.fillRect(-300, yb - 22, WORLD_W + 600, 22);
  ctx.beginPath(); ctx.moveTo(-300, yb - 22); ctx.lineTo(WORLD_W + 300, yb - 22); ctx.stroke();
  ctx.fillStyle = '#6b7180'; ctx.fillRect(-300, yb - 22, WORLD_W + 600, 5);
  ctx.strokeStyle = 'rgba(20,22,30,0.5)'; ctx.lineWidth = 2;
  for (let x = 0; x < WORLD_W; x += 90) { ctx.beginPath(); ctx.moveTo(x, yb - 17); ctx.lineTo(x, yb); ctx.stroke(); }
}

// 冠軍擂台：深色場館、場邊墊、鐵護欄、兩側看台的觀眾、後面的入場舞台與大螢幕
function drawArenaHall(ctx, T, rand) {
  ctx.fillStyle = '#16141f';
  ctx.fillRect(-200, -200, WORLD_W + 400, WORLD_H + 400);
  // 場邊地板：一塊塊黑色軟墊
  ctx.fillStyle = T.floor;
  ctx.fillRect(WALL.x0, WALL.y, WALL.x1 - WALL.x0, WORLD_H + 200);
  ctx.strokeStyle = T.floorLine; ctx.lineWidth = 2;
  for (let x = WALL.x0; x < WALL.x1; x += 96) { ctx.beginPath(); ctx.moveTo(x, WALL.y); ctx.lineTo(x, WORLD_H + 200); ctx.stroke(); }
  for (let y = WALL.y; y < WORLD_H + 200; y += 96) { ctx.beginPath(); ctx.moveTo(WALL.x0, y); ctx.lineTo(WALL.x1, y); ctx.stroke(); }
  // 入場走道（後面護欄的缺口到擂台）
  const rx0 = C.x - 62, rx1 = C.x + 62;
  ctx.fillStyle = '#3a3654'; ctx.fillRect(rx0, -40, rx1 - rx0, C.y - A + 40);
  ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.strokeRect(rx0, -40, rx1 - rx0, C.y - A + 40);
  for (let y = -30; y < C.y - A; y += 22) {
    for (const x of [rx0 + 8, rx1 - 8]) {
      ctx.fillStyle = (y / 22) % 2 ? '#ffcf33' : '#fbf1d8';
      ctx.beginPath(); ctx.arc(x, y, 3.2, 0, Math.PI * 2); ctx.fill();
    }
  }
  // 兩側看台：一排排往外升高的座位，坐滿觀眾
  stands(ctx, rand, -220, WALL.x0 - 8, 'left');
  stands(ctx, rand, WALL.x1 + 8, WORLD_W + 220, 'right');
  barricades(ctx, '#9aa0ad', '#1b1a1f', [rx0, rx1]);
  announceTable(ctx, FLOOR.x0 + 16, C.y - 120);
  bellTable(ctx, FLOOR.x1 - 70, C.y + 40);
  ringSteps(ctx, C.x - A - 2, C.y + A - 70, -1);
  ringSteps(ctx, C.x + A + 2, C.y - A + 10, 1);
}

// 看台：side 決定往哪邊升高
function stands(ctx, rand, x0, x1, side) {
  const rows = 6, w = (x1 - x0) / rows;
  for (let r = 0; r < rows; r++) {
    // r = 0 是最靠場內的一排
    const xa = side === 'left' ? x1 - (r + 1) * w : x0 + r * w;
    const lift = r * 7;
    ctx.fillStyle = r % 2 ? '#25223a' : '#2d2a46';
    ctx.fillRect(xa, -200, w, WORLD_H + 400);
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(side === 'left' ? xa : xa + w, -200); ctx.lineTo(side === 'left' ? xa : xa + w, WORLD_H + 200); ctx.stroke();
    for (let y = -10 + (r % 2) * 17; y < WORLD_H + 40; y += 34) {
      if (rand() < 0.06) continue;
      const fx0 = xa + w / 2 + (rand() - 0.5) * 8, fy = y - lift;
      up(ctx, fx0, fy, () => fan(ctx, fx0, fy, rand, 1 - r * 0.05, r));
    }
  }
}

const SHIRTS = ['#e23a2c', '#2a5db0', '#ffcf33', '#3fa34d', '#f5891f', '#ff70a6', '#fbf1d8', '#8d5bd1', '#1b1a1f'];
const SKIN = ['#f3c9a0', '#d9a27a', '#a86f4c', '#f7dcc0', '#7a4a32'];
const SIGNS = ['POW!', 'GO!', 'WOW', 'KO!', '★', '♥', '#1', 'BAM!'];

// 一個觀眾：衣服＋頭，有的舉手、拿牌子、比加油手指或螢光棒
function fan(ctx, x, y, rand, s, row) {
  const shirt = SHIRTS[Math.floor(rand() * SHIRTS.length)];
  const skin = SKIN[Math.floor(rand() * SKIN.length)];
  const dim = Math.min(0.45, 0.08 + row * 0.06);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  const pose = rand();
  if (pose < 0.22) {
    // 舉雙手
    ctx.strokeStyle = INK; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(-8, 2); ctx.lineTo(-14, -22); ctx.moveTo(8, 2); ctx.lineTo(14, -22); ctx.stroke();
    ctx.strokeStyle = skin; ctx.lineWidth = 3.4; ctx.stroke();
  }
  ctx.fillStyle = shirt; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(0, 10, 13, 10, 0, Math.PI, 0); ctx.lineTo(13, 14); ctx.lineTo(-13, 14); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(0, -4, 8.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  if (rand() < 0.4) {
    // 頭髮或帽子
    ctx.fillStyle = rand() < 0.5 ? INK : SHIRTS[Math.floor(rand() * SHIRTS.length)];
    ctx.beginPath(); ctx.arc(0, -6, 8.5, Math.PI * 1.05, Math.PI * 1.95); ctx.closePath(); ctx.fill();
  }
  if (pose >= 0.22 && pose < 0.34) {
    // 牌子
    const t = SIGNS[Math.floor(rand() * SIGNS.length)];
    ctx.fillStyle = '#fbf1d8';
    ctx.beginPath(); ctx.rect(-17, -38, 34, 20); ctx.fill(); ctx.stroke();
    ctx.fillStyle = rand() < 0.5 ? '#e23a2c' : '#2a5db0';
    ctx.font = `900 13px ${COMIC}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(t, 0, -27);
  } else if (pose >= 0.34 && pose < 0.42) {
    // 加油大手指
    ctx.fillStyle = '#ffcf33';
    ctx.beginPath(); ctx.rect(8, -30, 9, 22); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.rect(10, -40, 5, 12); ctx.fill(); ctx.stroke();
  } else if (pose >= 0.42 && pose < 0.5) {
    // 螢光棒
    ctx.strokeStyle = rand() < 0.5 ? '#7ef0ff' : '#ff9ad5'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(9, 2); ctx.lineTo(16, -22); ctx.stroke();
  }
  // 越後面越暗
  if (dim > 0) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = `rgba(16,14,30,${dim})`;
    ctx.fillRect(-30, -50, 60, 70);
  }
  ctx.restore();
}

// 鐵護欄：上緣是黑色軟墊，gap 是入場走道的缺口
function barricades(ctx, metal, pad, gap) {
  const H = 24;
  // 後面那道看得到正面
  const back = (xa, xb) => {
    ctx.fillStyle = metal; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.rect(xa, WALL.y - H, xb - xa, H); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(27,26,31,0.45)'; ctx.lineWidth = 2;
    for (let x = xa + 10; x < xb; x += 12) { ctx.beginPath(); ctx.moveTo(x, WALL.y - H + 6); ctx.lineTo(x, WALL.y - 2); ctx.stroke(); }
    ctx.fillStyle = pad; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.rect(xa, WALL.y - H - 7, xb - xa, 8); ctx.fill(); ctx.stroke();
  };
  up(ctx, 0, WALL.y, () => { if (gap) { back(WALL.x0, gap[0]); back(gap[1], WALL.x1); } else back(WALL.x0, WALL.x1); });
  // 左右兩道是從上面看下去的長條
  for (const x of [WALL.x0, WALL.x1]) {
    ctx.fillStyle = metal; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.rect(x - 7, WALL.y - H, 14, WORLD_H + 200); ctx.fill(); ctx.stroke();
    ctx.fillStyle = pad;
    ctx.beginPath(); ctx.rect(x - 4, WALL.y - H, 8, WORLD_H + 200); ctx.fill();
    ctx.fillStyle = metal;
    for (let y = WALL.y + 30; y < WORLD_H + 20; y += 70) { ctx.beginPath(); ctx.rect(x - 8, y, 16, 8); ctx.fill(); ctx.stroke(); }
  }
}

// 主播台：桌子、兩台螢幕、耳機
function announceTable(ctx, x, y) {
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.rect(x + 8, y + 10, 64, 200); ctx.fill();
  ctx.fillStyle = '#1b1a1f'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.rect(x, y, 62, 196); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e23a2c';
  ctx.beginPath(); ctx.rect(x + 4, y + 4, 54, 10); ctx.fill();
  for (const yy of [y + 36, y + 120]) {
    ctx.fillStyle = '#3a3654'; ctx.beginPath(); ctx.rect(x + 10, yy, 42, 30); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7ef0ff'; ctx.beginPath(); ctx.rect(x + 14, yy + 4, 34, 18); ctx.fill();
    ctx.strokeStyle = '#fbf1d8'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x + 31, yy + 48, 8, Math.PI, 0); ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = 3;
  }
  ctx.save();
  ctx.translate(x + 31, y + 98); ctx.rotate(-Math.PI / 2);
  ctx.font = `900 15px ${COMIC}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fbf1d8'; ctx.fillText('LIVE', 0, 0);
  ctx.restore();
}

// 計時員的桌子和鐘
function bellTable(ctx, x, y) {
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.rect(x + 8, y + 10, 56, 80); ctx.fill();
  ctx.fillStyle = '#1b1a1f'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.rect(x, y, 54, 78); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffcf33';
  ctx.beginPath(); ctx.arc(x + 27, y + 32, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fbf1d8'; ctx.beginPath(); ctx.arc(x + 23, y + 28, 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a5a2b'; ctx.beginPath(); ctx.rect(x + 16, y + 54, 22, 8); ctx.fill(); ctx.stroke();
}

// 上擂台的鐵梯（貼在台角旁邊）
function ringSteps(ctx, x, y, dir) {
  for (let k = 0; k < 3; k++) {
    const w = 46 - k * 10;
    const xx = dir < 0 ? x - w : x;
    ctx.fillStyle = k % 2 ? '#aeb2bd' : '#c3c6cf'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.rect(xx, y + k * 4, w, 60 - k * 8); ctx.fill(); ctx.stroke();
  }
}

// 泡泡擂台：泳池的泡泡池、池邊的磁磚步道、棕櫚樹、遮陽傘、游泳圈
function drawPoolSide(ctx, T, rand) {
  // 池邊磁磚
  ctx.fillStyle = '#f3e6c6';
  ctx.fillRect(-200, -200, WORLD_W + 400, WORLD_H + 400);
  ctx.strokeStyle = 'rgba(160,130,80,0.35)'; ctx.lineWidth = 2;
  for (let x = -200; x < WORLD_W + 200; x += 44) { ctx.beginPath(); ctx.moveTo(x, -200); ctx.lineTo(x, WORLD_H + 200); ctx.stroke(); }
  for (let y = -200; y < WORLD_H + 200; y += 44) { ctx.beginPath(); ctx.moveTo(-200, y); ctx.lineTo(WORLD_W + 200, y); ctx.stroke(); }
  // 池子：場邊地板就是泡泡池
  ctx.fillStyle = T.floor; ctx.strokeStyle = INK; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.roundRect(WALL.x0, WALL.y, WALL.x1 - WALL.x0, WORLD_H + 200, 30); ctx.fill(); ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.roundRect(WALL.x0, WALL.y, WALL.x1 - WALL.x0, WORLD_H + 200, 30); ctx.clip();
  // 水波光紋
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 3;
  for (let i = 0; i < 70; i++) {
    const x = WALL.x0 + rand() * (WALL.x1 - WALL.x0), y = WALL.y + rand() * (WORLD_H - WALL.y), w = 18 + rand() * 30;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + w / 2, y - 6, x + w, y); ctx.stroke();
  }
  // 一團一團的泡泡（擂台下方的不畫，會被台子擋住）
  for (let i = 0; i < 150; i++) {
    const x = WALL.x0 + rand() * (WALL.x1 - WALL.x0), y = WALL.y + rand() * (WORLD_H - WALL.y + 40);
    if (Math.abs(x - C.x) < A - 10 && Math.abs(y - C.y) < A - 10) continue;
    foamBlob(ctx, x, y, 14 + rand() * 26, rand);
  }
  ctx.restore();
  // 兩側：遮陽傘、躺椅、棕櫚樹、游泳圈
  for (const side of [-1, 1]) {
    const xs = side < 0 ? (WALL.x0 - 10) / 2 - 40 : (WALL.x1 + WORLD_W + 10) / 2 + 40;
    for (let k = 0; k < 4; k++) {
      const y = 120 + k * 210 + (side > 0 ? 90 : 0);
      if (k % 2) up(ctx, xs + side * 30, y, () => palm(ctx, xs + side * 30, y, rand));
      else { lounger(ctx, xs - 50, y + 40, rand); up(ctx, xs + 40, y, () => umbrella(ctx, xs + 40, y, SHIRTS[(k + (side > 0 ? 3 : 0)) % 6])); }
    }
  }
  for (const [x, y, c] of [[WALL.x0 + 90, 160, '#ff70a6'], [WALL.x1 - 90, 820, '#ffcf33'], [WALL.x0 + 120, 790, '#3fa34d'], [WALL.x1 - 70, 230, '#f5891f']]) swimRing(ctx, x, y, c);
  // 池子邊的充氣圍欄（粉藍條紋）
  for (const x of [WALL.x0, WALL.x1]) inflatable(ctx, x, WALL.y - 6, x, WORLD_H + 60);
  inflatable(ctx, WALL.x0, WALL.y, WALL.x1, WALL.y);
}

export function foamBlob(ctx, x, y, r, rand) {
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = 'rgba(27,26,31,0.55)'; ctx.lineWidth = 2;
  const n = 4 + Math.floor(rand() * 3);
  const pts = [];
  for (let k = 0; k < n; k++) pts.push([x + (rand() - 0.5) * r * 1.4, y + (rand() - 0.5) * r * 0.7, r * (0.45 + rand() * 0.35)]);
  ctx.beginPath();
  for (const [bx, by, br] of pts) { ctx.moveTo(bx + br, by); ctx.arc(bx, by, br, 0, Math.PI * 2); }
  ctx.stroke(); ctx.fill();
  ctx.fillStyle = 'rgba(160,220,240,0.5)';
  for (const [bx, by, br] of pts) { ctx.beginPath(); ctx.arc(bx + br * 0.2, by + br * 0.3, br * 0.5, 0, Math.PI); ctx.fill(); }
}

function inflatable(ctx, x0, y0, x1, y1) {
  const len = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / len, uy = (y1 - y0) / len;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK; ctx.lineWidth = 22;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.lineCap = 'butt';
  for (let d = 0, k = 0; d < len; d += 40, k++) {
    ctx.strokeStyle = k % 2 ? '#ff70a6' : '#7ef0ff'; ctx.lineWidth = 16;
    ctx.beginPath(); ctx.moveTo(x0 + ux * d, y0 + uy * d); ctx.lineTo(x0 + ux * Math.min(len, d + 40), y0 + uy * Math.min(len, d + 40)); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x0 - uy * 4, y0 - 4 + ux * 0); ctx.lineTo(x1 - uy * 4, y1 - 4); ctx.stroke();
  ctx.restore();
}

function palm(ctx, x, y, rand) {
  ctx.fillStyle = 'rgba(60,40,10,0.2)';
  ctx.beginPath(); ctx.ellipse(x + 20, y + 10, 60, 18, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 12;
  ctx.beginPath(); ctx.moveTo(x, y + 10); ctx.quadraticCurveTo(x + 10, y - 40, x - 4, y - 90); ctx.stroke();
  ctx.strokeStyle = '#a8703f'; ctx.lineWidth = 7; ctx.stroke();
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + rand() * 0.3;
    const ex = x - 4 + Math.cos(a) * 62, ey = y - 90 + Math.sin(a) * 34;
    ctx.fillStyle = k % 2 ? '#3fa34d' : '#5cbf5a'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(x - 4, y - 90);
    ctx.quadraticCurveTo((x - 4 + ex) / 2 - Math.sin(a) * 18, (y - 90 + ey) / 2 - 18, ex, ey);
    ctx.quadraticCurveTo((x - 4 + ex) / 2 + Math.sin(a) * 6, (y - 90 + ey) / 2 + 4, x - 4, y - 90);
    ctx.fill(); ctx.stroke();
  }
}

function umbrella(ctx, x, y, c) {
  ctx.fillStyle = 'rgba(60,40,10,0.2)';
  ctx.beginPath(); ctx.ellipse(x + 16, y + 14, 56, 20, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x, y + 10); ctx.lineTo(x, y - 60); ctx.stroke();
  ctx.lineWidth = 3;
  for (let k = 0; k < 8; k++) {
    const a0 = (k / 8) * Math.PI * 2, a1 = ((k + 1) / 8) * Math.PI * 2;
    ctx.fillStyle = k % 2 ? '#fbf1d8' : c;
    ctx.beginPath(); ctx.moveTo(x, y - 64);
    ctx.lineTo(x + Math.cos(a0) * 54, y - 54 + Math.sin(a0) * 22);
    ctx.lineTo(x + Math.cos(a1) * 54, y - 54 + Math.sin(a1) * 22);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}

function lounger(ctx, x, y, rand) {
  ctx.fillStyle = '#fbf1d8'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.rect(x - 18, y - 40, 36, 80); ctx.fill(); ctx.stroke();
  ctx.fillStyle = SHIRTS[Math.floor(rand() * 6)];
  for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.rect(x - 14, y - 36 + k * 19, 28, 12); ctx.fill(); }
  ctx.beginPath(); ctx.rect(x - 18, y - 40, 36, 80); ctx.stroke();
}

function swimRing(ctx, x, y, c) {
  ctx.lineWidth = 16; ctx.strokeStyle = INK;
  ctx.beginPath(); ctx.ellipse(x, y, 30, 18, 0, 0, Math.PI * 2); ctx.stroke();
  for (let k = 0; k < 8; k++) {
    ctx.strokeStyle = k % 2 ? '#fbf1d8' : c; ctx.lineWidth = 11;
    ctx.beginPath(); ctx.ellipse(x, y, 30, 18, 0, (k / 8) * Math.PI * 2, ((k + 1) / 8) * Math.PI * 2); ctx.stroke();
  }
}

// 屋頂擂台：濕的水泥頂樓、兩側欄杆外是遠遠的夜景城市、後面是水塔和冷氣機
function drawRooftop(ctx, T, rand) {
  // 遠方的城市（在樓下，很小、很暗）
  ctx.fillStyle = '#0f1630';
  ctx.fillRect(-200, -200, WORLD_W + 400, WORLD_H + 400);
  const cityPart = (x0, x1) => {
    for (let x = x0; x < x1; x += 26 + rand() * 30) {
      const w = 22 + rand() * 40, h = 40 + rand() * 80;
      for (let y = -200; y < WORLD_H + 200; y += 90 + rand() * 60) {
        ctx.fillStyle = rand() < 0.5 ? '#1d2747' : '#18213d';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = 'rgba(255,214,120,0.75)';
        for (let wy = y + 6; wy < y + h - 6; wy += 10) for (let wx = x + 4; wx < x + w - 4; wx += 8) if (rand() < 0.3) ctx.fillRect(wx, wy, 3, 4);
      }
    }
    // 樓下的馬路車燈
    ctx.strokeStyle = 'rgba(255,90,60,0.6)'; ctx.lineWidth = 2; ctx.setLineDash([6, 10]);
    const rx = (x0 + x1) / 2;
    ctx.beginPath(); ctx.moveTo(rx, -200); ctx.lineTo(rx, WORLD_H + 200); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,240,200,0.6)';
    ctx.beginPath(); ctx.moveTo(rx + 8, -200); ctx.lineTo(rx + 8, WORLD_H + 200); ctx.stroke();
    ctx.setLineDash([]);
  };
  cityPart(-220, WALL.x0 - 40);
  cityPart(WALL.x1 + 40, WORLD_W + 220);
  // 頂樓的邊（有厚度）
  ctx.fillStyle = '#2b2e38'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.rect(WALL.x0 - 30, -200, WALL.x1 - WALL.x0 + 60, WORLD_H + 400); ctx.fill(); ctx.stroke();
  ctx.fillStyle = T.floor;
  ctx.beginPath(); ctx.rect(WALL.x0 - 16, -200, WALL.x1 - WALL.x0 + 32, WORLD_H + 400); ctx.fill(); ctx.stroke();
  // 水泥板、積水
  ctx.strokeStyle = T.floorLine; ctx.lineWidth = 2;
  for (let x = WALL.x0 - 16; x < WALL.x1 + 16; x += 120) { ctx.beginPath(); ctx.moveTo(x, -200); ctx.lineTo(x, WORLD_H + 200); ctx.stroke(); }
  for (let y = -200; y < WORLD_H + 200; y += 120) { ctx.beginPath(); ctx.moveTo(WALL.x0 - 16, y); ctx.lineTo(WALL.x1 + 16, y); ctx.stroke(); }
  hatchArea(ctx, WALL.x0 - 16, -200, WALL.x1 - WALL.x0 + 32, WORLD_H + 400, { color: 'rgba(20,22,30,0.18)', gap: 9, width: 1.2 });
  for (let i = 0; i < 14; i++) {
    const x = WALL.x0 + 20 + rand() * (WALL.x1 - WALL.x0 - 40), y = 60 + rand() * (WORLD_H - 80);
    if (Math.abs(x - C.x) < A + 30 && Math.abs(y - C.y) < A + 30) continue;
    const w = 30 + rand() * 50;
    ctx.fillStyle = 'rgba(120,150,190,0.45)'; ctx.strokeStyle = 'rgba(27,26,31,0.4)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - w * 0.5, y - w * 0.1); ctx.lineTo(x - w * 0.15, y - w * 0.2); ctx.stroke();
  }
  // 停機坪的 H（左下）
  ctx.strokeStyle = 'rgba(255,207,51,0.85)'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.arc(FLOOR.x0 + 70, FLOOR.y1 - 90, 64, 0, Math.PI * 2); ctx.stroke();
  ctx.font = `900 70px ${COMIC}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,207,51,0.85)'; ctx.fillText('H', FLOOR.x0 + 70, FLOOR.y1 - 86);
  // 欄杆
  railings(ctx);
}

// 頂樓後面的水塔、冷氣機、天線（比後牆的線高，要畫在裁切範圍外面）
function roofProps(ctx) {
  up(ctx, C.x - 470, WALL.y - 10, () => waterTower(ctx, C.x - 470, WALL.y - 10));
  for (const [x, y] of [[C.x - 300, WALL.y - 2], [C.x + 260, WALL.y - 2], [C.x + 400, WALL.y - 2]]) up(ctx, x, y, () => acUnit(ctx, x, y));
  up(ctx, C.x + 520, WALL.y, () => antenna(ctx, C.x + 520, WALL.y));
}

function waterTower(ctx, x, y) {
  ctx.strokeStyle = INK; ctx.lineWidth = 4;
  for (const dx of [-30, 30]) { ctx.beginPath(); ctx.moveTo(x + dx, y); ctx.lineTo(x + dx * 0.7, y - 40); ctx.stroke(); }
  ctx.fillStyle = '#8a5a2b';
  ctx.beginPath(); ctx.rect(x - 36, y - 100, 72, 62); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(27,26,31,0.5)'; ctx.lineWidth = 2;
  for (let k = 1; k < 3; k++) { ctx.beginPath(); ctx.moveTo(x - 36, y - 100 + k * 20); ctx.lineTo(x + 36, y - 100 + k * 20); ctx.stroke(); }
  ctx.fillStyle = '#5a3a1c'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x - 42, y - 100); ctx.lineTo(x, y - 130); ctx.lineTo(x + 42, y - 100); ctx.closePath(); ctx.fill(); ctx.stroke();
}

function acUnit(ctx, x, y) {
  ctx.fillStyle = '#9aa0ad'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.rect(x - 34, y - 34, 68, 34); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#c3c6cf';
  ctx.beginPath(); ctx.rect(x - 34, y - 46, 68, 12); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#5c6170'; ctx.beginPath(); ctx.arc(x - 10, y - 17, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  for (let k = 0; k < 3; k++) { const a = k * 2.1; ctx.beginPath(); ctx.moveTo(x - 10, y - 17); ctx.lineTo(x - 10 + Math.cos(a) * 10, y - 17 + Math.sin(a) * 10); ctx.stroke(); }
}

function antenna(ctx, x, y) {
  ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 120); ctx.stroke();
  ctx.lineWidth = 3;
  for (const h of [90, 64]) { ctx.beginPath(); ctx.moveTo(x - 22, y - h); ctx.lineTo(x + 22, y - h); ctx.stroke(); }
  ctx.fillStyle = '#e23a2c';
  ctx.beginPath(); ctx.arc(x, y - 122, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}

function railings(ctx) {
  const H = 30;
  ctx.strokeStyle = INK; ctx.lineWidth = 5;
  for (const x of [WALL.x0 - 8, WALL.x1 + 8]) {
    ctx.beginPath(); ctx.moveTo(x, -200); ctx.lineTo(x, WORLD_H + 200); ctx.stroke();
    ctx.strokeStyle = '#c3c6cf'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = 5;
    for (let y = 0; y < WORLD_H + 40; y += 46) {
      ctx.fillStyle = '#c3c6cf'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 5;
    }
  }
  // 後面那道欄杆：看得到正面
  up(ctx, 0, WALL.y, () => {
    ctx.strokeStyle = INK; ctx.lineWidth = 3;
    for (let x = WALL.x0; x <= WALL.x1; x += 28) { ctx.beginPath(); ctx.moveTo(x, WALL.y); ctx.lineTo(x, WALL.y - H); ctx.stroke(); }
    for (const h of [H, H * 0.5]) {
      ctx.strokeStyle = INK; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(WALL.x0, WALL.y - h); ctx.lineTo(WALL.x1, WALL.y - h); ctx.stroke();
      ctx.strokeStyle = '#c3c6cf'; ctx.lineWidth = 2.5; ctx.stroke();
    }
  });
}

// 擂台本體：地上的影子、台面、中央標誌、台裙
function drawRingBody(ctx, stage, T, rand) {
  const x0 = C.x - A, y0 = C.y - A, S = A * 2;
  const skirtH = RING.skirt * HK;
  // 影子
  ctx.fillStyle = 'rgba(8,6,16,0.45)';
  ctx.beginPath(); ctx.rect(x0 + 18, y0 + 22, S, S + skirtH); ctx.fill();
  // 台裙（正面）
  ctx.fillStyle = T.skirt; ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.rect(x0, y0 + S, S, skirtH); ctx.fill(); ctx.stroke();
  if (stage.theme === 'roof') {
    // 黃黑警示斜紋
    ctx.save();
    ctx.beginPath(); ctx.rect(x0, y0 + S, S, skirtH); ctx.clip();
    ctx.fillStyle = INK;
    for (let x = x0 - skirtH; x < x0 + S; x += 36) {
      ctx.beginPath(); ctx.moveTo(x, y0 + S + skirtH); ctx.lineTo(x + 18, y0 + S + skirtH); ctx.lineTo(x + 18 + skirtH, y0 + S); ctx.lineTo(x + skirtH, y0 + S); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    ctx.beginPath(); ctx.rect(x0, y0 + S, S, skirtH); ctx.stroke();
  } else {
    ctx.save();
    ctx.translate(0, y0 + S); ctx.scale(1, HK); ctx.translate(0, -(y0 + S));   // 台裙上的字拉回直立
    const skirtH = RING.skirt;
    ctx.font = `900 30px ${COMIC}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const label = stage.theme === 'foam' ? 'FOAM ★ RUMBLE' : stage.theme === 'banquet' ? '尾牙 ★ 摔角大賽' : 'PARTY ★ RUMBLE';
    ctx.lineWidth = 6; ctx.strokeStyle = T.skirtAccent; ctx.strokeText(label, C.x, y0 + S + skirtH / 2 + 2);
    ctx.fillStyle = T.skirtText; ctx.fillText(label, C.x, y0 + S + skirtH / 2 + 2);
    ctx.fillStyle = T.skirtAccent;
    for (const dx of [-1, 1]) for (let k = 0; k < 4; k++) star(ctx, C.x + dx * (200 + k * 34), y0 + S + skirtH / 2, 8, T.skirtAccent);
    ctx.restore();
  }
  // 台裙下緣的皺褶
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2;
  for (let x = x0 + 20; x < x0 + S; x += 40) { ctx.beginPath(); ctx.moveTo(x, y0 + S + skirtH - 12); ctx.lineTo(x, y0 + S + skirtH - 2); ctx.stroke(); }
  // 台面
  ctx.fillStyle = T.apron; ctx.strokeStyle = INK; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.rect(x0, y0, S, S); ctx.fill(); ctx.stroke();
  const H = RING.half;
  ctx.fillStyle = T.mat;
  ctx.beginPath(); ctx.rect(C.x - H - 8, C.y - H - 8, (H + 8) * 2, (H + 8) * 2); ctx.fill();
  // 帆布的接縫與磨損
  ctx.strokeStyle = T.matShade; ctx.lineWidth = 2;
  for (const d of [-H / 2, H / 2]) {
    ctx.beginPath(); ctx.moveTo(C.x + d, C.y - H); ctx.lineTo(C.x + d, C.y + H); ctx.stroke();
  }
  for (let i = 0; i < 70; i++) {
    const x = C.x + (rand() - 0.5) * H * 1.9, y = C.y + (rand() - 0.5) * H * 1.9;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 8 + rand() * 22, y + (rand() - 0.5) * 6); ctx.stroke();
  }
  if (stage.theme === 'foam') {
    // 台上的泡泡和水漬
    for (let i = 0; i < 26; i++) {
      const x = C.x + (rand() - 0.5) * H * 1.9, y = C.y + (rand() - 0.5) * H * 1.9, r = 4 + rand() * 10;
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.strokeStyle = 'rgba(60,160,200,0.6)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  } else if (stage.theme === 'roof') {
    ctx.fillStyle = 'rgba(120,150,190,0.35)';
    for (const [dx, dy, w] of [[-120, -90, 60], [140, 120, 80], [-40, 170, 40]]) { ctx.beginPath(); ctx.ellipse(C.x + dx, C.y + dy, w, w * 0.4, 0.2, 0, Math.PI * 2); ctx.fill(); }
  }
  // 中央標誌：圓章＋星星
  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = T.logo; ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(C.x, C.y, 92, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = T.logo2; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.arc(C.x, C.y, 78, 0, Math.PI * 2); ctx.stroke();
  star(ctx, C.x, C.y - 6, 46, stage.theme === 'roof' ? '#ffcf33' : '#ffcf33');
  ctx.font = `900 24px ${COMIC}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fbf1d8'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
  const word = stage.theme === 'banquet' ? '年年有魚' : 'RUMBLE';
  ctx.strokeText(word, C.x, C.y + 52); ctx.fillText(word, C.x, C.y + 52);
  ctx.restore();
  // 台面邊緣比較暗（立體感）
  const g = ctx.createLinearGradient(0, y0, 0, y0 + S);
  g.addColorStop(0, 'rgba(0,0,0,0.12)'); g.addColorStop(0.15, 'rgba(0,0,0,0)'); g.addColorStop(0.85, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.1)');
  ctx.fillStyle = g; ctx.fillRect(x0, y0, S, S);
  ctx.strokeStyle = INK; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.rect(x0, y0, S, S); ctx.stroke();
  // 台邊的白色包邊
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.rect(x0 + 5, y0 + 5, S - 10, S - 10); ctx.stroke();
}

function star(ctx, x, y, r, color) {
  ctx.fillStyle = color; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.5, r / 10);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2; const rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill(); ctx.stroke();
}

// ── 圍繩與角柱（每個畫面畫）──────────────────────────
// layer 'back'：後面兩根柱子、後繩、左右兩側的繩（畫在角色後面）
// layer 'front'：前繩、前面兩根柱子（畫在角色前面）
// o.loose 0～1（越鬆繩子越垂）、o.wobble [{ side, x, y, t0, amp }]、o.time
export function drawRopes(ctx, stage, layer, o = {}) {
  const T = themeOf(stage);
  const loose = o.loose || 0, time = o.time || 0, wob = o.wobble || [];
  const [nw, ne, sw, se] = [POSTS.nw, POSTS.ne, POSTS.sw, POSTS.se];
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (layer === 'back') {
    drawPost(ctx, nw, T.pads.nw, T, stage, time, 0);
    drawPost(ctx, ne, T.pads.ne, T, stage, time, 1);
    for (let i = RING.ropeH.length - 1; i >= 0; i--) {
      const h = RING.ropeH[i];
      rope(ctx, nw, ne, h, T.ropes[i], 'n', loose, wob, time, i);
      rope(ctx, nw, sw, h, T.ropes[i], 'w', loose, wob, time, i);
      rope(ctx, ne, se, h, T.ropes[i], 'e', loose, wob, time, i);
    }
  } else {
    for (let i = RING.ropeH.length - 1; i >= 0; i--) rope(ctx, sw, se, RING.ropeH[i], T.ropes[i], 's', loose, wob, time, i);
    drawPost(ctx, sw, T.pads.sw, T, stage, time, 2);
    drawPost(ctx, se, T.pads.se, T, stage, time, 3);
  }
  ctx.restore();
}

function rope(ctx, a, b, h, color, side, loose, wob, time, idx) {
  const N = 24;
  const horiz = side === 'n' || side === 's';
  const out = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] }[side];
  // 越鬆越垂：前後的繩子往下垂、左右的繩子往外鼓
  const sag = 3 + loose * 16;
  const sagV = horiz ? [0, sag] : [out[0] * sag * 0.8, sag * 0.3];
  const hits = wob.filter((w) => w.side === side && time - w.t0 < 1.4);
  const pts = [];
  for (let k = 0; k <= N; k++) {
    const s = k / N;
    let x = a[0] + (b[0] - a[0]) * s, y = a[1] + (b[1] - a[1]) * s - h * HK;
    const bow = 4 * s * (1 - s);
    x += sagV[0] * bow; y += sagV[1] * bow;
    for (const w of hits) {
      const u = horiz ? (w.x - a[0]) / (b[0] - a[0]) : (w.y - a[1]) / (b[1] - a[1]);
      const fall = Math.max(0, 1 - Math.abs(s - u) / 0.42);
      if (!fall) continue;
      const dt = time - w.t0;
      const d = w.amp * Math.pow(fall, 1.4) * Math.exp(-dt * 4) * Math.cos(dt * 24) * (1 - idx * 0.12);
      x += out[0] * d; y += out[1] * d;
    }
    pts.push([x, y]);
  }
  const path = () => { ctx.beginPath(); pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); };
  ctx.strokeStyle = INK; ctx.lineWidth = 8; path(); ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = 4.6; path(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y - 1.5) : ctx.moveTo(x, y - 1.5))); ctx.stroke();
}

function drawPost(ctx, [x, y], pad, T, stage, time, k) {
  up(ctx, x, y, () => postShape(ctx, x, y, pad, T));
}

function postShape(ctx, x, y, pad, T) {
  const H = RING.postH, w = 15;
  ctx.fillStyle = 'rgba(8,6,16,0.35)';
  ctx.beginPath(); ctx.ellipse(x + 8, y + 4, 16, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = T.post; ctx.strokeStyle = INK; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.rect(x - w / 2, y - H, w, H); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x - 3, y - H + 4); ctx.lineTo(x - 3, y - 4); ctx.stroke();
  // 繩子綁在柱子上的護墊
  for (const h of RING.ropeH) {
    ctx.fillStyle = pad; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.roundRect(x - 13, y - h - 8, 26, 16, 5); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = T.post; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(x, y - H, w / 2 + 2, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}

// 屋頂擂台：四根柱子頂上的旗子，跟著風向飄
export function drawPostFlags(ctx, stage, wind, time) {
  const blowing = wind && wind.phase === 'blow';
  const wa = blowing ? wind.a : 0;
  const flags = ['#e23a2c', '#ffcf33', '#2a5db0', '#3fa34d'];
  ['nw', 'ne', 'sw', 'se'].forEach((key, k) => up(ctx, POSTS[key][0], POSTS[key][1], () => {
    const [x, py] = POSTS[key];
    const y = py - RING.postH;
    ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 46); ctx.stroke();
    ctx.fillStyle = flags[k]; ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
    ctx.beginPath();
    if (!blowing) {
      const sway = Math.sin(time * 2 + k) * 4;
      ctx.moveTo(x, y - 46); ctx.lineTo(x + 24, y - 42 + sway * 0.3);
      ctx.quadraticCurveTo(x + 26 + sway, y - 34, x + 22 + sway, y - 24);
      ctx.lineTo(x, y - 26);
    } else {
      const ux = Math.cos(wa), uy = Math.sin(wa) * 0.5;
      const ul = Math.hypot(ux, uy) || 1, dx = ux / ul, dy = uy / ul;
      const wave = Math.sin(time * 22 + k) * 5;
      const tx = x + dx * 52, ty = y - 36 + dy * 52;
      ctx.moveTo(x, y - 46);
      ctx.quadraticCurveTo((x + tx) / 2 - dy * wave, (y - 46 + ty) / 2 + dx * wave, tx, ty - 3);
      ctx.lineTo(tx, ty + 4);
      ctx.quadraticCurveTo((x + tx) / 2 - dy * wave, (y - 26 + ty) / 2 + dx * wave, x, y - 26);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }));
}

// ── 打光（畫在最上面）────────────────────────────────
// 冠軍擂台：三道會掃來掃去的聚光燈＋觀眾席的閃光燈；屋頂擂台：探照燈＋偶爾的閃電；泡泡擂台：陽光反射
// 回傳閃電亮度（主機可以拿來閃畫面）
export function drawLights(ctx, stage, time) {
  ctx.save();
  let flash = 0;
  if (stage.theme === 'arena' || stage.theme === 'banquet') {
    ctx.globalCompositeOperation = 'lighter';
    const beams = stage.theme === 'banquet'
      ? [[260, -140, '255,220,150'], [800, -190, '255,190,120'], [1340, -140, '255,220,150']]
      : [[260, -140, '255,236,190'], [800, -190, '255,120,220'], [1340, -140, '120,220,255']];
    beams.forEach(([ox, oy, rgb], i) => {
      const tx = C.x + Math.sin(time * 0.45 + i * 2.1) * 480, ty = C.y + Math.cos(time * 0.33 + i * 1.3) * 250;
      beam(ctx, ox, oy, tx, ty, 120, rgb, 0.13);
    });
    // 觀眾席的閃光燈：每一小段時間隨機幾個位置亮一下
    const bucket = Math.floor(time * 7);
    for (let i = 0; i < 40; i++) {
      const r = hash(i * 7.31 + bucket * 1.7);
      if (r < 0.86) continue;
      const left = i % 2 === 0;
      const x = left ? hash(i * 3.1 + bucket) * (WALL.x0 - 30) : WALL.x1 + 30 + hash(i * 3.1 + bucket) * (WORLD_W - WALL.x1 - 30);
      const y = 20 + hash(i * 5.7 + bucket * 0.3) * (WORLD_H - 40);
      sparkle(ctx, x, y, 9 + r * 8);
    }
  } else if (stage.theme === 'roof') {
    ctx.globalCompositeOperation = 'lighter';
    const tx = C.x + Math.sin(time * 0.6) * 520, ty = C.y + Math.sin(time * 0.37) * 280;
    beam(ctx, -200, -260, tx, ty, 110, '220,235,255', 0.12);
    // 閃電：每 7 秒的某個時間點閃兩下
    const cyc = 7, b = Math.floor(time / cyc), at = b * cyc + 1 + hash(b * 9.1) * 4.5, dt = time - at;
    if (dt > 0 && dt < 0.5) {
      flash = dt < 0.08 ? 1 : dt > 0.18 && dt < 0.26 ? 0.7 : 0;
      if (flash) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = `rgba(230,240,255,${0.35 * flash})`;
        ctx.fillRect(-200, -200, WORLD_W + 400, WORLD_H + 400);
        bolt(ctx, (hash(b * 3.3) < 0.5 ? 120 : WORLD_W - 140) + hash(b) * 60, b);
      }
    }
  } else {
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 18; i++) {
      const ph = (time * 0.6 + hash(i * 4.4)) % 1;
      const x = WALL.x0 + hash(i * 2.2) * (WALL.x1 - WALL.x0), y = WALL.y + hash(i * 6.6) * (WORLD_H - WALL.y);
      if (Math.abs(x - C.x) < A && Math.abs(y - C.y) < A) continue;
      ctx.globalAlpha = Math.sin(ph * Math.PI) * 0.7;
      sparkle(ctx, x, y, 8);
    }
  }
  ctx.restore();
  return flash;
}

function beam(ctx, ox, oy, tx, ty, w, rgb, alpha) {
  const dx = tx - ox, dy = ty - oy, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  const g = ctx.createLinearGradient(ox, oy, tx, ty);
  g.addColorStop(0, `rgba(${rgb},0)`);
  g.addColorStop(1, `rgba(${rgb},${alpha})`);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(ox - nx * 10, oy - ny * 10); ctx.lineTo(ox + nx * 10, oy + ny * 10);
  ctx.lineTo(tx + nx * w, ty + ny * w * 0.5); ctx.lineTo(tx - nx * w, ty - ny * w * 0.5); ctx.closePath(); ctx.fill();
  const p = ctx.createRadialGradient(tx, ty, 0, tx, ty, w);
  p.addColorStop(0, `rgba(${rgb},${alpha * 1.4})`); p.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = p;
  ctx.beginPath(); ctx.ellipse(tx, ty, w, w * 0.55, 0, 0, Math.PI * 2); ctx.fill();
}

function sparkle(ctx, x, y, r) {
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const rr = i % 2 ? r * 0.22 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill();
}

function bolt(ctx, x, seed) {
  ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 5; ctx.lineJoin = 'miter';
  ctx.beginPath(); ctx.moveTo(x, -20);
  let y = -20, xx = x;
  for (let k = 0; k < 6; k++) { xx += (hash(seed * 13 + k) - 0.5) * 70; y += 40; ctx.lineTo(xx, y); }
  ctx.stroke();
}

const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// ── 角色 ─────────────────────────────────────────────
// 依位置分三層：layerOf 回傳 'back'（在擂台後面的場邊）、'ring'、'front'（在擂台前面的場邊）
export function layerOf(p) {
  if (p.y < C.y - P) return 'back';
  if (p.y > C.y + P) return 'front';
  return 'ring';
}

// fx：squash 被撞壓扁、giant／energy／chair 剩幾秒、water（泡泡池）
export function drawSumoFighter(ctx, p, time, fx = {}) {
  if (!p.alive) return drawDowned(ctx, p, time, fx);
  const big = fx.giant > 0 ? SUMO.giantScale : 1;
  let rot = 0, s = SCALE * big, z = 0;
  if (p.falling) {
    // 翻過圍繩：拋物線飛出去，在空中翻滾
    const k = Math.min(1, p.fallT / SUMO.fallTime);
    z = Math.sin(k * Math.PI) * 120;
    const dir = p.vx >= 0 ? 1 : -1;
    rot = dir * k * Math.PI * 1.6;
    const sh = Math.max(0.3, 1 - z / 160);
    ctx.fillStyle = `rgba(8,6,16,${0.35 * sh})`;
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 12, 34 * sh, 12 * sh, 0, 0, Math.PI * 2); ctx.fill();
    drawSpeedLines(ctx, p.x, p.y - 30 - z, p.vx, p.vy, 60, 3, 22);
  } else if (p.slipT > 0) {
    rot = Math.sin(time * 26) * 0.5;               // 踩到香蕉皮：手腳亂揮
  } else if (p.stunT > 0) {
    rot = Math.sin(time * 18) * 0.28;              // 被反摔：暈頭轉向
  } else if (p.brace) {
    rot = -p.braceNx * 0.16;                       // 撐繩：身體往台中間壓
  }
  if (p.brace && !p.falling) braceMarks(ctx, p, time, big);
  if (p.dashT > 0 && !p.falling) drawSpeedLines(ctx, p.x, p.y - 30 * big, p.vx, p.vy, 54 * big, 3, 20 * big);
  // 蛋白粉快結束時閃一閃
  const blink = fx.giant > 0 && fx.giant < 1.2 && Math.sin(time * 30) > 0;
  if (blink) s = SCALE * (1 + (big - 1) * 0.5);
  const moving = Math.hypot(p.vx, p.vy) > 40 && !p.falling;
  const bob = moving ? Math.abs(Math.sin(time * 13 + p.x * 0.01)) * 3 : 0;
  if (fx.energy > 0 && !p.falling) energyAura(ctx, p, time, big);
  // 有道具在身上（鐵椅、蛋白粉、能量飲料）：換成手上拿東西的圖
  const holding = !p.falling && (fx.chair > 0 || fx.giant > 0 || fx.energy > 0 || attacking('sumo' + p.id));
  const H = drawChibi(ctx, {
    x: p.x, y: p.y + 12 - z, chara: p.chara, color: p.color, scale: s, faceLeft: Math.cos(p.face) < -0.1,
    rot, squash: fx.squash || 0, ringW: p.falling ? 0.1 : 38 * big, bob, ring: p.falling ? null : p.color,
    pose: holding ? 'hold' : 'sprite', key: 'sumo' + p.id,
  });
  if (!p.falling && fx.chair > 0) heldChair(ctx, p.x, p.y - H * 0.98 - 6, time, Math.cos(p.face) < -0.1);
  if (!p.falling && (p.slipT > 0 || p.stunT > 0)) {
    for (let k = 0; k < 3; k++) {
      const a = time * 7 + (k / 3) * Math.PI * 2;
      star(ctx, p.x + Math.cos(a) * 26, p.y - H * 0.95 + Math.sin(a) * 7, 7, '#ffcf33');
    }
  }
  return H;
}

// 撐繩：背後（繩子那一側）兩道黃色的用力弧線＋腳邊的小煙塵，表示抓著繩子撐住
function braceMarks(ctx, p, time, big) {
  const nx = p.braceNx, ny = p.braceNy;
  const cx = p.x + nx * 30 * big, cy = p.y - 22 * big + ny * 14 * big;
  const a = Math.atan2(ny * 0.5, nx);
  const w = 1 + Math.sin(time * 20) * 0.08;
  ctx.save();
  ctx.lineCap = 'round';
  for (let k = 0; k < 2; k++) {
    const r = (20 + k * 13) * big * w;
    ctx.strokeStyle = '#1b1a1f'; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.arc(cx, cy, r, a - 0.8, a + 0.8); ctx.stroke();
    ctx.strokeStyle = '#ffcf33'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(cx, cy, r, a - 0.8, a + 0.8); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(200,190,170,.55)';
  for (let k = 0; k < 3; k++) {
    const t = (time * 3 + k / 3) % 1;
    ctx.beginPath(); ctx.arc(p.x - nx * (10 + t * 26) + (k - 1) * 9, p.y + 12 - t * 6, 4 + t * 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// 被丟出場外：躺在場邊，頭上小鳥轉圈、腳邊插一支投降白旗（泡泡池裡套著救生圈、只露出上半身）
function drawDowned(ctx, p, time, fx) {
  const dir = p.side === 'w' ? -1 : 1;
  const rot = dir * Math.PI * 0.5;
  ctx.save();
  if (fx.water) {
    const bob = Math.sin(time * 3 + p.x) * 3;
    drawLifeRing(ctx, p.x, p.y - 14 + bob, 30, 11, { w: 9, part: 'back' });
    drawChibi(ctx, { x: p.x, y: p.y + 4 + bob, chara: p.chara, color: p.color, scale: SCALE * 0.9, rot: Math.sin(time * 3 + p.x) * 0.15, ring: null, ringW: 0.1, alpha: 0.95 });
    drawLifeRing(ctx, p.x, p.y - 14 + bob, 30, 11, { w: 9, part: 'front' });
    const rand = seeded(Math.round(p.x + p.y));
    foamBlob(ctx, p.x, p.y + 4, 40, rand);
    foamBlob(ctx, p.x - 26, p.y - 2, 26, rand);
    foamBlob(ctx, p.x + 28, p.y + 2, 24, rand);
  } else {
    drawWhiteFlag(ctx, p.x - dir * 52, p.y + 6, time + p.x * 0.01, { scale: 1.1 });
    const H = drawChibi(ctx, { x: p.x - dir * 30, y: p.y + 8, chara: p.chara, color: p.color, scale: SCALE * 0.92, rot, ring: null, ringW: 0.1, alpha: 0.95 });
    drawBirdsCircle(ctx, p.x - dir * 30 + dir * H * 0.78, p.y - 22, time + p.x * 0.01, { r: 22, ry: 7, n: 3, scale: 0.95 });
  }
  ctx.restore();
}

function energyAura(ctx, p, time, big) {
  ctx.save();
  ctx.strokeStyle = '#7ef0ff'; ctx.lineWidth = 3; ctx.lineJoin = 'miter';
  for (let k = 0; k < 3; k++) {
    const a = time * 4 + (k / 3) * Math.PI * 2;
    const x = p.x + Math.cos(a) * 34 * big, y = p.y - 40 * big + Math.sin(a) * 30 * big;
    ctx.beginPath(); ctx.moveTo(x, y - 9); ctx.lineTo(x + 5, y - 2); ctx.lineTo(x - 3, y + 1); ctx.lineTo(x + 3, y + 9); ctx.stroke();
  }
  ctx.restore();
}

// 鐵椅（拿在頭上）
function heldChair(ctx, x, y, time, left) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((left ? -1 : 1) * (0.25 + Math.sin(time * 6) * 0.08));
  chairShape(ctx, 0.8);
  ctx.restore();
}

function chairShape(ctx, k) {
  ctx.scale(k, k);
  ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineJoin = 'round';
  ctx.fillStyle = '#aeb2bd';
  // 椅背、椅面、椅腳
  ctx.beginPath(); ctx.roundRect(-16, -30, 32, 16, 3); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-18, -2); ctx.lineTo(18, -2); ctx.lineTo(14, 6); ctx.lineTo(-14, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-14, -30); ctx.lineTo(-14, 20); ctx.moveTo(14, -30); ctx.lineTo(14, 20); ctx.stroke();
  ctx.strokeStyle = '#c3c6cf'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-14, -28); ctx.lineTo(-14, 18); ctx.moveTo(14, -28); ctx.lineTo(14, 18); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-10, -26); ctx.lineTo(8, -26); ctx.stroke();
}

// 名牌：領先的人（拿最多回合）頭上有冠軍腰帶
// 出招時手的位置（出招特效從這裡開始）
export function wrestlerGrip(p, a, big = 1) {
  return chibiGrip({ x: p.x, y: p.y + 12, chara: p.chara, scale: SCALE * big, faceLeft: Math.cos(a) < -0.1 });
}

export function drawSumoTag(ctx, p, rank, big = 1, champ = false) {
  if (p.falling || !p.alive) return;
  const y = p.y - 122 * big;
  drawNameTag(ctx, p.x, y, p.name, p.color, p.pts > 0 ? '★' + p.pts : rank);
  if (champ) belt(ctx, p.x, y - 20);
}

function belt(ctx, x, y) {
  ctx.save();
  ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
  ctx.fillStyle = '#1b1a1f';
  ctx.beginPath(); ctx.roundRect(x - 24, y - 4, 48, 8, 3); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffcf33';
  ctx.beginPath(); ctx.ellipse(x, y, 13, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  for (const dx of [-18, 18]) { ctx.beginPath(); ctx.ellipse(x + dx, y, 4, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  ctx.fillStyle = '#e23a2c';
  ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// ── 擂台道具：蛋白粉、能量飲料、鐵椅、香蕉皮（香蕉皮平躺在地上，不會浮）──
export function drawSumoItem(ctx, it, time) {
  const trap = it.kind === 'banana';
  const born = Math.min(1, (time - it.born) / 0.35);
  const pop = born < 1 ? 0.4 + born * 0.75 : 1 + Math.sin(time * 4 + it.id) * 0.04;
  const hover = trap ? 0 : 10 + Math.sin(time * 3 + it.id) * 5;
  ctx.save();
  ctx.translate(it.x, it.y);
  ctx.fillStyle = 'rgba(27,26,31,0.25)';
  ctx.beginPath(); ctx.ellipse(0, 6, 26 - hover * 0.6, 9, 0, 0, Math.PI * 2); ctx.fill();
  if (!trap) {
    ctx.strokeStyle = 'rgba(255,207,51,0.9)'; ctx.lineWidth = 3;
    ctx.setLineDash([8, 8]); ctx.lineDashOffset = -time * 30;
    ctx.beginPath(); ctx.ellipse(0, 6, 34, 13, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.translate(0, -hover);
  ctx.scale(pop, pop);
  ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineJoin = 'round';
  if (it.kind === 'protein') {
    // 蛋白粉桶：白桶、紅蓋、標籤
    ctx.fillStyle = '#fbf8ef';
    ctx.beginPath(); ctx.moveTo(-17, -16); ctx.lineTo(17, -16); ctx.lineTo(15, 18); ctx.quadraticCurveTo(0, 22, -15, 18); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e23a2c';
    ctx.beginPath(); ctx.ellipse(0, -18, 19, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2a5db0';
    ctx.beginPath(); ctx.rect(-14, -4, 28, 13); ctx.fill(); ctx.stroke();
    ctx.font = `900 11px ${COMIC}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffcf33'; ctx.fillText('PRO', 0, 3);
  } else if (it.kind === 'energy') {
    // 能量飲料罐：黑罐、閃電
    ctx.fillStyle = '#1b1a1f';
    ctx.beginPath(); ctx.roundRect(-12, -20, 24, 40, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c3c6cf';
    ctx.beginPath(); ctx.ellipse(0, -20, 12, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7ef0ff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(3, -13); ctx.lineTo(-7, 3); ctx.lineTo(0, 3); ctx.lineTo(-3, 15); ctx.lineTo(8, -2); ctx.lineTo(1, -2); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (it.kind === 'chair') {
    chairShape(ctx, 1);
  } else {
    // 香蕉皮：三片攤開的皮
    ctx.fillStyle = '#ffd23f';
    for (const a of [-0.4, 1.7, 3.6]) {
      ctx.save(); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(-4, 0); ctx.quadraticCurveTo(10, -10, 24, -2); ctx.quadraticCurveTo(12, 6, -4, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#6b4a1f'; ctx.beginPath(); ctx.arc(22, -2, 2, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#ffd23f';
      ctx.restore();
    }
    ctx.fillStyle = '#f0c02a';
    ctx.beginPath(); ctx.ellipse(0, 2, 8, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#6b4a1f'; ctx.beginPath(); ctx.rect(-3, -8, 6, 6); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

// 風向警告：擂台中央的大箭頭（警告時閃爍、吹的時候變淡）
export function drawWindArrow(ctx, wind, time) {
  if (!wind || wind.phase === 'calm') return;
  const warn = wind.phase === 'warn';
  if (warn && Math.sin(time * 18) < -0.2) return;
  ctx.save();
  ctx.translate(C.x, C.y);
  ctx.rotate(wind.a);
  ctx.globalAlpha = warn ? 0.9 : 0.55;
  const L = 150, W = 34;
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(-L, -W * 0.5); ctx.lineTo(L * 0.4, -W * 0.5); ctx.lineTo(L * 0.4, -W * 1.2);
    ctx.lineTo(L, 0); ctx.lineTo(L * 0.4, W * 1.2); ctx.lineTo(L * 0.4, W * 0.5); ctx.lineTo(-L, W * 0.5);
    ctx.closePath();
  };
  ctx.translate(5, 6); ctx.fillStyle = INK; path(); ctx.fill(); ctx.translate(-5, -6);
  ctx.fillStyle = warn ? '#ffcf33' : '#fbf1d8';
  path(); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.lineJoin = 'round'; path(); ctx.stroke();
  ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    const x = -L * 0.8 + k * 40 + ((time * (warn ? 60 : 160)) % 40);
    ctx.beginPath(); ctx.moveTo(x, -W * 0.22); ctx.lineTo(x + 22, -W * 0.22); ctx.moveTo(x - 10, W * 0.22); ctx.lineTo(x + 12, W * 0.22); ctx.stroke();
  }
  ctx.restore();
}

// 首頁、等候室用的縮圖：擂台放大置中，台上站幾個角色
export function drawStageThumb(canvas, stage, { chibis = [] } = {}) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return false;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  const s = Math.max(w / WORLD_W, h / WORLD_H) * 1.18;
  const cy = tiltY(C.y + 20, WORLD_H) - 40;
  ctx.setTransform(s * dpr, 0, 0, s * dpr, (w / 2 - C.x * s) * dpr, (h / 2 - cy * s) * dpr);
  drawSumoBackground(ctx, stage);
  toGround(ctx, WORLD_H);
  drawRopes(ctx, stage, 'back', { time: 0 });
  chibis.forEach((id, i) => {
    const x = C.x + (chibis.length === 1 ? 0 : (i / (chibis.length - 1) - 0.5) * 300);
    up(ctx, x, C.y + 110, () => drawChibi(ctx, { x, y: C.y + 110, chara: id, color: '#ffcf33', scale: SCALE * 2, ring: '#ffcf33', ringW: 62, faceLeft: x > C.x }));
  });
  drawRopes(ctx, stage, 'front', { time: 0 });
  if (stage.theme === 'roof') drawPostFlags(ctx, stage, { phase: 'blow', a: 0.3 }, 0.4);
  return true;
}
