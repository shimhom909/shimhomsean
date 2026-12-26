// 躲避球的繪圖（美漫線稿風）：頂樓天台（預設，辦公室場地）或木頭地板的體育館、紅藍兩半的內場、外場、牆邊的軟墊與籃球架、看台，
// 紅色橡膠躲避球（飛行中有影子、蓄滿力會冒火）、Q 版球員（拿球、蓄力、接球架式、被打中轉圈）。

import { WORLD_W, WORLD_H, COURT, GYM, MID_X, MID_Y, DODGE, TEAMS, SPECIALS } from './dodge.js';
import { INK, drawChibi, chibiGrip, flipFor, drawNameTag, drawSpeedLines, seeded, hatchArea, walkAnim, hurtAnim } from './sprites.js';
import { charaImage, charaById } from './characters.js';
import { toGround, tiltY, upright, TILT } from './oblique.js';

export const SCALE = 0.27;
const FONT = 'system-ui, "PingFang TC", "Noto Sans TC", "Noto Sans CJK TC", sans-serif';
const COMIC = '"Bangers", ' + FONT;

// ── 2.5D 體育館 ─────────────────────────────────────
// 地板往後倒（見 oblique.js），畫面上方是後牆：兩隊的啦啦隊看台、LED 廣告板、藍色牆墊。
// 籃球架是站著的東西，跟人一起排前後（drawHoop）。

const WALL_Y = 8;                        // 後牆在世界座標的哪條線（地板從這裡開始）
export const HOOPS = [{ side: -1, x: GYM.l - 6, y: MID_Y }, { side: 1, x: GYM.r + 6, y: MID_Y }];

// 場地：第一個（預設）是辦公室的頂樓天台，再來是原本的體育館
export const VENUES = [
  { id: 'rooftop', name: '頂樓天台', look: 'sunny' },
  { id: 'gym', name: '熱血體育館', look: 'gym' },
];

// 整個背景（不會變，畫一次）：現在的座標要是畫面座標（跟世界一樣大）
export function drawGymScene(ctx, venue = 'gym') {
  const roof = venue === 'rooftop';
  if (roof) drawRoofWall(ctx); else drawGymWall(ctx);
  ctx.save();
  toGround(ctx, WORLD_H);
  if (roof) drawRoofCourt(ctx); else drawGym(ctx);
  ctx.restore();
}

// ── 頂樓天台（摸魚股份有限公司 RF）────────────────────
// 後面是藍天、城市天際線、公司招牌鐵架、水塔；地上是綠色壓克力球場，四周水泥地＋鐵絲網

function drawRoofWall(ctx) {
  const rand = seeded(63);
  const base = tiltY(WALL_Y, WORLD_H);
  ctx.save();
  const sky = ctx.createLinearGradient(0, -300, 0, base);
  sky.addColorStop(0, '#5fb6e8'); sky.addColorStop(0.7, '#a9dcf3'); sky.addColorStop(1, '#e4f4f8');
  ctx.fillStyle = sky; ctx.fillRect(-300, -300, WORLD_W + 600, base + 300);
  // 雲
  ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.strokeStyle = 'rgba(27,26,31,0.35)'; ctx.lineWidth = 2;
  for (const [cx, cy, k] of [[220, 20, 1], [760, 6, 0.8], [1300, 30, 1.1]]) {
    ctx.beginPath();
    for (const [dx, dy, r] of [[-40, 6, 22], [-12, -6, 30], [22, 0, 26], [48, 8, 18]]) ctx.arc(cx + dx * k, cy + dy * k, r * k, 0, Math.PI * 2);
    ctx.fill();
  }
  // 遠近兩層大樓
  const layer = (col, win, h0, h1, y0) => {
    for (let x = -300; x < WORLD_W + 300;) {
      const w = 60 + rand() * 90, h = h0 + rand() * (h1 - h0);
      ctx.fillStyle = col; ctx.fillRect(x, y0 - h, w, h + 4);
      ctx.fillStyle = win;
      for (let wy = y0 - h + 8; wy < y0 - 6; wy += 13) for (let wx = x + 6; wx < x + w - 8; wx += 12) if (rand() < 0.55) ctx.fillRect(wx, wy, 6, 7);
      if (rand() < 0.3) { ctx.fillStyle = col; ctx.fillRect(x + w / 2 - 2, y0 - h - 22, 4, 22); }
      x += w + 2 + rand() * 6;
    }
  };
  layer('#9bb6cc', 'rgba(255,255,255,0.35)', 60, 150, base - 40);
  layer('#6f8aa6', 'rgba(220,240,255,0.5)', 30, 100, base - 30);
  // 水塔（左）
  ctx.save(); ctx.translate(250, base - 30);
  ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.fillStyle = '#8a8f99';
  for (const lx of [-34, 34]) { ctx.fillRect(lx - 3, -60, 6, 60); ctx.strokeRect(lx - 3, -60, 6, 60); }
  ctx.fillStyle = '#4f8fc0';
  ctx.beginPath(); ctx.roundRect(-52, -150, 104, 92, 10); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(-42, -144, 10, 80);
  ctx.fillStyle = INK; ctx.font = `900 18px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fbf1d8'; ctx.fillText('飲用水', 0, -104);
  ctx.restore();
  // 公司招牌鐵架（右）
  ctx.save(); ctx.translate(1180, base - 30);
  ctx.strokeStyle = '#5a5f68'; ctx.lineWidth = 4;
  for (let x = -200; x <= 200; x += 50) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, -70); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(-200, -35); ctx.lineTo(200, -35); ctx.stroke();
  for (let x = -200; x < 200; x += 50) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 50, -70); ctx.stroke(); }
  ctx.fillStyle = '#e23a2c'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.fillRect(-220, -130, 440, 64); ctx.strokeRect(-220, -130, 440, 64);
  ctx.fillStyle = '#fbf1d8'; ctx.font = `900 40px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('摸魚股份有限公司', 0, -97);
  ctx.restore();
  // 女兒牆（矮牆）＋鐵絲網
  const wall0 = base - 30;
  ctx.fillStyle = '#b8b4ac'; ctx.fillRect(-300, wall0, WORLD_W + 600, base - wall0);
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(-300, wall0, WORLD_W + 600, 4);
  ctx.strokeStyle = 'rgba(60,60,60,0.3)'; ctx.lineWidth = 2;
  for (let x = 0; x < WORLD_W; x += 90) { ctx.beginPath(); ctx.moveTo(x, wall0 + 4); ctx.lineTo(x, base); ctx.stroke(); }
  const net0 = wall0 - 120;
  ctx.save();
  ctx.beginPath(); ctx.rect(-300, net0, WORLD_W + 600, wall0 - net0); ctx.clip();
  ctx.strokeStyle = 'rgba(90,95,104,0.55)'; ctx.lineWidth = 1.4;
  for (let k = -400; k < WORLD_W + 400; k += 14) {
    ctx.beginPath(); ctx.moveTo(k, net0); ctx.lineTo(k + 120, wall0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(k + 120, net0); ctx.lineTo(k, wall0); ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#7d838d';
  for (let x = 30; x < WORLD_W; x += 190) { ctx.fillRect(x - 3, net0 - 4, 6, wall0 - net0 + 4); }
  ctx.fillRect(-300, net0 - 4, WORLD_W + 600, 4);
  // 鐵絲網上掛的告示（被貼了一張「下午茶」）
  ctx.save(); ctx.translate(560, net0 + 60); ctx.rotate(-0.03);
  ctx.fillStyle = '#fbf8ef'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.fillRect(-120, -28, 240, 56); ctx.strokeRect(-120, -28, 240, 56);
  ctx.fillStyle = '#e23a2c'; ctx.font = `900 22px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('頂樓禁止打球', 0, -6);
  ctx.fillStyle = INK; ctx.font = `700 13px ${FONT}`; ctx.fillText('— 總務處', 60, 16);
  ctx.fillStyle = '#ffe07a'; ctx.rotate(0.2); ctx.fillRect(60, -46, 70, 40); ctx.strokeRect(60, -46, 70, 40);
  ctx.fillStyle = INK; ctx.font = `900 14px ${FONT}`; ctx.fillText('下午茶', 95, -26);
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-300, wall0); ctx.lineTo(WORLD_W + 300, wall0); ctx.moveTo(-300, base); ctx.lineTo(WORLD_W + 300, base); ctx.stroke();
  ctx.restore();
}

function drawRoofCourt(ctx) {
  const rand = seeded(44);
  ctx.save();
  // 外圍水泥地磚
  ctx.fillStyle = '#a19d96';
  ctx.fillRect(-300, WALL_Y, WORLD_W + 600, WORLD_H + 300);
  ctx.strokeStyle = 'rgba(60,60,60,0.22)'; ctx.lineWidth = 2;
  for (let x = -300; x < WORLD_W + 300; x += 70) { ctx.beginPath(); ctx.moveTo(x, WALL_Y); ctx.lineTo(x, WORLD_H + 300); ctx.stroke(); }
  for (let y = WALL_Y; y < WORLD_H + 300; y += 70) { ctx.beginPath(); ctx.moveTo(-300, y); ctx.lineTo(WORLD_W + 300, y); ctx.stroke(); }
  // 冷氣室外機、便當、拖鞋（兩邊）
  const ac = (x, y) => {
    ctx.fillStyle = '#d5d8dc'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(x - 40, y - 30, 80, 60, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3a3f47'; ctx.beginPath(); ctx.arc(x - 8, y, 20, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  };
  ac(20, 150); ac(20, 720); ac(WORLD_W - 20, 150); ac(WORLD_W - 20, 720);
  // 綠色壓克力球場
  ctx.save();
  ctx.beginPath(); ctx.rect(GYM.l - 26, WALL_Y, GYM.r - GYM.l + 52, GYM.b + 26 - WALL_Y); ctx.clip();
  ctx.fillStyle = '#3f8f6b'; ctx.fillRect(GYM.l - 26, WALL_Y, GYM.r - GYM.l + 52, GYM.b + 26 - WALL_Y);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 1400; i++) ctx.fillRect(GYM.l + rand() * (GYM.r - GYM.l), WALL_Y + rand() * (GYM.b - WALL_Y), 2, 2);
  // 內場：紅藍兩半
  ctx.fillStyle = '#3c6fae'; ctx.fillRect(MID_X, COURT.t, COURT.r - MID_X, COURT.b - COURT.t);
  ctx.fillStyle = '#b9574c'; ctx.fillRect(COURT.l, COURT.t, MID_X - COURT.l, COURT.b - COURT.t);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let i = 0; i < 700; i++) ctx.fillRect(COURT.l + rand() * (COURT.r - COURT.l), COURT.t + rand() * (COURT.b - COURT.t), 2, 2);
  // 外場地上的字
  ctx.font = `900 34px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const [x, t, c] of [[(GYM.l + COURT.l) / 2, '藍隊外場', '#9cc3ff'], [(GYM.r + COURT.r) / 2, '紅隊外場', '#ffb0a6']]) {
    ctx.save(); ctx.translate(x, MID_Y + 150); ctx.rotate(x < MID_X ? -Math.PI / 2 : Math.PI / 2);
    ctx.globalAlpha = 0.55; ctx.fillStyle = c; ctx.fillText(t, 0, 0);
    ctx.restore();
  }
  ctx.save(); ctx.translate(MID_X, MID_Y);
  ctx.globalAlpha = 0.18; ctx.fillStyle = '#fbf1d8'; ctx.font = `900 60px ${FONT}`;
  ctx.fillText('摸魚', 0, 4);
  ctx.restore();
  // 場線
  ctx.strokeStyle = '#fbf1d8'; ctx.lineWidth = 8;
  ctx.strokeRect(COURT.l, COURT.t, COURT.r - COURT.l, COURT.b - COURT.t);
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.strokeRect(COURT.l - 4, COURT.t - 4, COURT.r - COURT.l + 8, COURT.b - COURT.t + 8);
  ctx.strokeRect(COURT.l + 4, COURT.t + 4, COURT.r - COURT.l - 8, COURT.b - COURT.t - 8);
  ctx.strokeStyle = '#ffcf33'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(MID_X, COURT.t); ctx.lineTo(MID_X, COURT.b); ctx.stroke();
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(MID_X - 5, COURT.t); ctx.lineTo(MID_X - 5, COURT.b); ctx.moveTo(MID_X + 5, COURT.t); ctx.lineTo(MID_X + 5, COURT.b); ctx.stroke();
  ctx.strokeStyle = '#fbf1d8'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(MID_X, MID_Y, 90, 0, Math.PI * 2); ctx.stroke();
  // 陽光：水塔、招牌的大片影子斜斜落在場上
  ctx.fillStyle = 'rgba(20,40,60,0.16)';
  ctx.beginPath(); ctx.moveTo(GYM.l - 26, WALL_Y); ctx.lineTo(GYM.l + 300, WALL_Y); ctx.lineTo(GYM.l + 120, WALL_Y + 200); ctx.lineTo(GYM.l - 26, WALL_Y + 230); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(GYM.r - 500, WALL_Y); ctx.lineTo(GYM.r - 60, WALL_Y); ctx.lineTo(GYM.r - 180, WALL_Y + 90); ctx.lineTo(GYM.r - 620, WALL_Y + 90); ctx.closePath(); ctx.fill();
  ctx.globalCompositeOperation = 'lighter';
  const sun = ctx.createRadialGradient(MID_X + 200, MID_Y + 120, 20, MID_X + 200, MID_Y + 120, 700);
  sun.addColorStop(0, 'rgba(255,240,200,0.14)'); sun.addColorStop(1, 'rgba(255,240,200,0)');
  ctx.fillStyle = sun; ctx.fillRect(GYM.l - 26, WALL_Y, GYM.r - GYM.l + 52, GYM.b + 26 - WALL_Y);
  ctx.globalCompositeOperation = 'source-over';
  for (const h of HOOPS) {
    ctx.fillStyle = 'rgba(20,40,60,0.22)';
    ctx.beginPath(); ctx.ellipse(h.x - h.side * 26 + 18, h.y + 16, 44, 15, 0.15, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // 球場邊：矮矮的水泥邊＋鐵絲網
  for (const [x, y, w, hh] of [[GYM.l - 26, WALL_Y, 26, GYM.b + 26 - WALL_Y], [GYM.r, WALL_Y, 26, GYM.b + 26 - WALL_Y], [GYM.l - 26, GYM.b, GYM.r - GYM.l + 52, 26]]) {
    ctx.fillStyle = '#c4c0b8'; ctx.fillRect(x, y, w, hh);
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, hh); ctx.clip();
    ctx.strokeStyle = 'rgba(90,95,104,0.6)'; ctx.lineWidth = 1.2;
    for (let k = -WORLD_H; k < WORLD_W + WORLD_H; k += 10) {
      ctx.beginPath(); ctx.moveTo(k, y); ctx.lineTo(k + hh, y + hh); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(k + hh, y); ctx.lineTo(k, y + hh); ctx.stroke();
    }
    ctx.restore();
  }
  ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.strokeRect(GYM.l - 26, WALL_Y, GYM.r - GYM.l + 52, GYM.b + 26 - WALL_Y);
  ctx.lineWidth = 2.5;
  ctx.strokeRect(GYM.l, GYM.t, GYM.r - GYM.l, GYM.b - GYM.t);
  ctx.restore();
}

// 後牆（畫面座標）
function drawGymWall(ctx) {
  const rand = seeded(57);
  const base = tiltY(WALL_Y, WORLD_H);
  ctx.save();
  // 看台：一排一排往上退，越上面越小、越暗
  const rows = 7, top = -6, rail = base - 74;
  const rowY = (i) => top + (rail - top) * Math.pow(i / rows, 0.9);
  ctx.fillStyle = '#1f1d27';
  ctx.fillRect(-300, -300, WORLD_W + 600, base + 300);
  const skins = ['#f2c6a0', '#e8b48a', '#c98f62', '#f6d3b3', '#a8754e'];
  for (let i = 0; i < rows; i++) {
    const y0 = rowY(i), y1 = rowY(i + 1), h = y1 - y0;
    const dark = 0.55 + 0.45 * (i / rows);
    // 階梯：座位面＋立面
    ctx.fillStyle = shade('#3a3846', dark);
    ctx.fillRect(-300, y0, WORLD_W + 600, h);
    ctx.fillStyle = shade('#2a2833', dark);
    ctx.fillRect(-300, y1 - h * 0.28, WORLD_W + 600, h * 0.28);
    // 觀眾：左半紅隊、右半藍隊的球迷，偶爾舉牌、舉手
    const sz = 5 + h * 0.36, step = sz * 2.05;
    for (let x = -10 + (i % 2) * step * 0.5; x < WORLD_W + 10; x += step * (0.85 + rand() * 0.4)) {
      if (rand() < 0.08) continue;
      const red = x < MID_X + (rand() - 0.5) * 160;
      const shirt = rand() < 0.7 ? (red ? '#e23a2c' : '#2a5db0') : ['#ffcf33', '#fbf1d8', '#3fa34d', '#f5891f'][Math.floor(rand() * 4)];
      const hy = y1 - h * 0.28 - sz * 1.35 + rand() * 2;
      ctx.globalAlpha = dark;
      // 身體
      ctx.fillStyle = shirt;
      ctx.beginPath(); ctx.roundRect(x - sz * 0.95, hy + sz * 0.7, sz * 1.9, sz * 1.5, sz * 0.5); ctx.fill();
      // 舉手
      if (rand() < 0.22) {
        ctx.strokeStyle = shirt; ctx.lineWidth = sz * 0.5; ctx.lineCap = 'round';
        const side = rand() < 0.5 ? -1 : 1;
        ctx.beginPath(); ctx.moveTo(x + side * sz * 0.7, hy + sz); ctx.lineTo(x + side * sz * 1.2, hy - sz * 0.9); ctx.stroke();
      }
      // 頭
      ctx.fillStyle = skins[Math.floor(rand() * skins.length)];
      ctx.beginPath(); ctx.arc(x, hy, sz * 0.72, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = ['#2b2018', '#4a3426', '#1b1a1f', '#7a4a20'][Math.floor(rand() * 4)];
      ctx.beginPath(); ctx.arc(x, hy - sz * 0.18, sz * 0.72, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
      // 加油牌
      if (i > 1 && rand() < 0.07) {
        const words = red ? ['紅隊加油', 'GO!', '必勝'] : ['藍隊加油', 'GO!', '衝啊'];
        const w = words[Math.floor(rand() * words.length)];
        const bw = sz * (w.length > 2 ? 5.2 : 3.4), bh = sz * 1.8;
        ctx.globalAlpha = Math.min(1, dark + 0.1);
        ctx.save(); ctx.translate(x, hy - sz * 1.2); ctx.rotate((rand() - 0.5) * 0.25);
        ctx.fillStyle = '#fbf1d8'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
        ctx.fillRect(-bw / 2, -bh / 2, bw, bh); ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
        ctx.fillStyle = red ? '#e23a2c' : '#2a5db0';
        ctx.font = `900 ${Math.round(bh * 0.62)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(w, 0, 1);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }
  // 兩隊的大旗子掛在看台前
  for (const [x, c, t] of [[MID_X - 470, '#e23a2c', '紅'], [MID_X + 470, '#2a5db0', '藍']]) {
    ctx.save();
    ctx.translate(x, rail - 92);
    ctx.scale(0.9, 0.9);
    ctx.fillStyle = 'rgba(27,26,31,0.35)';
    ctx.beginPath(); ctx.moveTo(-52, 4); ctx.lineTo(58, 4); ctx.lineTo(58, 62); ctx.lineTo(4, 82); ctx.lineTo(-52, 62); ctx.closePath(); ctx.fill();
    ctx.fillStyle = c; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-56, 0); ctx.lineTo(56, 0); ctx.lineTo(56, 58); ctx.lineTo(0, 78); ctx.lineTo(-56, 58); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fbf1d8';
    ctx.font = `900 40px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(t, 0, 32);
    ctx.restore();
  }
  // 欄杆
  ctx.fillStyle = '#9aa3b2';
  ctx.fillRect(-300, rail - 6, WORLD_W + 600, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.fillRect(-300, rail - 6, WORLD_W + 600, 1.5);
  for (let x = 20; x < WORLD_W; x += 80) { ctx.fillStyle = '#7d8695'; ctx.fillRect(x, rail - 6, 3, 10); }
  // LED 廣告板
  const ad0 = rail, ad1 = rail + 30;
  ctx.fillStyle = '#15141b';
  ctx.fillRect(-300, ad0, WORLD_W + 600, ad1 - ad0);
  const ads = [['PARTY ★ DODGE', '#ffcf33'], ['熱血體育館', '#fbf1d8'], ['加班也要贏', '#ff8a3d'], ['今晚不下班', '#7fd4ff']];
  ctx.font = `900 19px ${COMIC}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i = 0, x = 120; x < WORLD_W; i++, x += 300) {
    const [t, c] = ads[i % ads.length];
    ctx.fillStyle = c; ctx.globalAlpha = 0.92;
    ctx.fillText(t, x, (ad0 + ad1) / 2 + 1);
    ctx.globalAlpha = 0.18;
    ctx.fillRect(x - 140, ad0 + 3, 280, ad1 - ad0 - 6);
  }
  ctx.globalAlpha = 1;
  // LED 點點的紋路
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  for (let y = ad0 + 2; y < ad1; y += 3) ctx.fillRect(-300, y, WORLD_W + 600, 1);
  // 藍色牆墊（一塊一塊，上緣亮、下緣暗）
  const pad0 = ad1;
  const g = ctx.createLinearGradient(0, pad0, 0, base);
  g.addColorStop(0, '#3b72c8'); g.addColorStop(0.5, '#2a5db0'); g.addColorStop(1, '#1d468a');
  ctx.fillStyle = g;
  ctx.fillRect(-300, pad0, WORLD_W + 600, base - pad0);
  ctx.strokeStyle = 'rgba(15,25,50,0.55)'; ctx.lineWidth = 2;
  for (let x = 40; x < WORLD_W; x += 120) { ctx.beginPath(); ctx.moveTo(x, pad0 + 3); ctx.lineTo(x, base); ctx.stroke(); }
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(-300, pad0, WORLD_W + 600, 3);
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-300, pad0); ctx.lineTo(WORLD_W + 300, pad0); ctx.moveTo(-300, base); ctx.lineTo(WORLD_W + 300, base); ctx.stroke();
  // 牆上的掛鐘
  ctx.save();
  ctx.translate(MID_X, pad0 + (base - pad0) * 0.5);
  ctx.fillStyle = '#fbf1d8'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.lineWidth = 2.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -10); ctx.moveTo(0, 0); ctx.lineTo(7, 3); ctx.stroke();
  ctx.restore();
  // 天花板的燈照在看台上
  for (const x of [260, 800, 1340]) {
    const lg = ctx.createRadialGradient(x, rail - 30, 10, x, rail - 30, 260);
    lg.addColorStop(0, 'rgba(255,240,200,0.28)'); lg.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(x - 260, -10, 520, rail + 10);
  }
  ctx.restore();
}

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * k), g = Math.round(((n >> 8) & 255) * k), b = Math.round((n & 255) * k);
  return `rgb(${r},${g},${b})`;
}

// 地板（世界座標）
export function drawGym(ctx) {
  const rand = seeded(41);
  ctx.save();
  // 兩邊的看台（從上往下看的階梯，越外面越高）
  ctx.fillStyle = '#24222c';
  ctx.fillRect(-300, WALL_Y, WORLD_W + 600, WORLD_H + 300);
  const crowd = ['#e23a2c', '#2a5db0', '#ffcf33', '#fbf1d8', '#3fa34d', '#f5891f'];
  for (let y = WALL_Y + 10; y < WORLD_H + 280; y += 17) {
    for (let x = -280 + ((y / 17) % 2) * 8; x < WORLD_W + 280; x += 16) {
      if (x > GYM.l - 34 && x < GYM.r + 34) continue;
      const c = crowd[Math.floor(rand() * crowd.length)];
      ctx.fillStyle = c; ctx.globalAlpha = 0.45 + rand() * 0.4;
      ctx.beginPath(); ctx.ellipse(x + rand() * 3, y + rand() * 3, 5 + rand() * 2.5, 6 + rand() * 2, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // 地板（後牆到前面）：木頭
  ctx.save();
  ctx.beginPath(); ctx.rect(GYM.l - 26, WALL_Y, GYM.r - GYM.l + 52, GYM.b + 26 - WALL_Y); ctx.clip();
  const woods = ['#e9b877', '#e2ad69', '#eec084', '#dca462', '#e6b26f'];
  for (let y = WALL_Y, i = 0; y < GYM.b + 26; y += 26, i++) {
    let x = GYM.l - 26 - rand() * 200;
    while (x < GYM.r + 26) {
      const w = 160 + rand() * 200;
      ctx.fillStyle = woods[Math.floor(rand() * woods.length)];
      ctx.fillRect(x, y, w, 26);
      ctx.strokeStyle = 'rgba(120,70,20,0.35)'; ctx.lineWidth = 1.2;
      ctx.strokeRect(x, y, w, 26);
      ctx.strokeStyle = 'rgba(120,70,20,0.18)';
      ctx.beginPath(); ctx.moveTo(x + 10, y + 8 + rand() * 10); ctx.quadraticCurveTo(x + w / 2, y + rand() * 26, x + w - 10, y + 8 + rand() * 10); ctx.stroke();
      if (rand() < 0.15) { ctx.fillStyle = 'rgba(120,70,20,0.2)'; ctx.beginPath(); ctx.ellipse(x + rand() * w, y + 13, 4, 2.5, 0, 0, Math.PI * 2); ctx.fill(); }
      x += w;
    }
  }
  // 外場（場線外）：顏色深一點
  ctx.fillStyle = 'rgba(120,70,20,0.16)';
  ctx.beginPath();
  ctx.rect(GYM.l - 26, WALL_Y, GYM.r - GYM.l + 52, GYM.b + 26 - WALL_Y);
  ctx.rect(COURT.r, COURT.t, -(COURT.r - COURT.l), COURT.b - COURT.t);
  ctx.fill('evenodd');
  // 內場：紅藍兩半淡淡的顏色
  ctx.fillStyle = 'rgba(226,58,44,0.18)';
  ctx.fillRect(COURT.l, COURT.t, MID_X - COURT.l, COURT.b - COURT.t);
  ctx.fillStyle = 'rgba(42,93,176,0.18)';
  ctx.fillRect(MID_X, COURT.t, COURT.r - MID_X, COURT.b - COURT.t);
  // 外場地上的字
  ctx.font = `900 34px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const [x, t, c] of [[(GYM.l + COURT.l) / 2, '藍隊外場', '#2a5db0'], [(GYM.r + COURT.r) / 2, '紅隊外場', '#e23a2c']]) {
    ctx.save(); ctx.translate(x, MID_Y + 150); ctx.rotate(x < MID_X ? -Math.PI / 2 : Math.PI / 2);
    ctx.globalAlpha = 0.45; ctx.fillStyle = c; ctx.fillText(t, 0, 0);
    ctx.restore();
  }
  // 中圈裡的大字
  ctx.save();
  ctx.translate(MID_X, MID_Y);
  ctx.globalAlpha = 0.16; ctx.fillStyle = '#7a3a10';
  ctx.font = `900 64px ${COMIC}`;
  ctx.fillText('DODGE', 0, 4);
  ctx.restore();
  // 場線（白漆，有點磨損）
  ctx.strokeStyle = '#fbf1d8'; ctx.lineWidth = 8;
  ctx.strokeRect(COURT.l, COURT.t, COURT.r - COURT.l, COURT.b - COURT.t);
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.strokeRect(COURT.l - 4, COURT.t - 4, COURT.r - COURT.l + 8, COURT.b - COURT.t + 8);
  ctx.strokeRect(COURT.l + 4, COURT.t + 4, COURT.r - COURT.l - 8, COURT.b - COURT.t - 8);
  ctx.strokeStyle = '#ffcf33'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(MID_X, COURT.t); ctx.lineTo(MID_X, COURT.b); ctx.stroke();
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(MID_X - 5, COURT.t); ctx.lineTo(MID_X - 5, COURT.b); ctx.moveTo(MID_X + 5, COURT.t); ctx.lineTo(MID_X + 5, COURT.b); ctx.stroke();
  ctx.strokeStyle = '#fbf1d8'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(MID_X, MID_Y, 90, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(233,184,119,0.7)'; ctx.lineWidth = 3;
  for (let i = 0; i < 26; i++) {
    const t = rand();
    const side = Math.floor(rand() * 4);
    const x = side < 2 ? COURT.l + t * (COURT.r - COURT.l) : side === 2 ? COURT.l : COURT.r;
    const y = side === 0 ? COURT.t : side === 1 ? COURT.b : COURT.t + t * (COURT.b - COURT.t);
    ctx.beginPath(); ctx.moveTo(x - 3, y - 2); ctx.lineTo(x + 4, y + 2); ctx.stroke();
  }
  // 天花板的燈：地上一圈一圈亮的地方＋亮光漆拉長的倒影
  ctx.globalCompositeOperation = 'lighter';
  for (const lx of [260, 800, 1340]) {
    for (const ly of [260, 640]) {
      const g = ctx.createRadialGradient(lx, ly, 10, lx, ly, 300);
      g.addColorStop(0, 'rgba(255,236,190,0.16)'); g.addColorStop(1, 'rgba(255,236,190,0)');
      ctx.fillStyle = g;
      ctx.fillRect(lx - 300, ly - 300, 600, 600);
    }
    const rg = ctx.createLinearGradient(0, WALL_Y, 0, WALL_Y + 520);
    rg.addColorStop(0, 'rgba(255,250,230,0.17)'); rg.addColorStop(1, 'rgba(255,250,230,0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.ellipse(lx, WALL_Y + 160, 46, 300, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  // 牆腳的陰影（後牆＋兩邊）
  const ao = ctx.createLinearGradient(0, WALL_Y, 0, WALL_Y + 110);
  ao.addColorStop(0, 'rgba(40,20,10,0.42)'); ao.addColorStop(1, 'rgba(40,20,10,0)');
  ctx.fillStyle = ao;
  ctx.fillRect(GYM.l - 26, WALL_Y, GYM.r - GYM.l + 52, 110);
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? GYM.l - 26 : GYM.r + 26;
    const sg = ctx.createLinearGradient(x0, 0, x0 - side * 90, 0);
    sg.addColorStop(0, 'rgba(40,20,10,0.32)'); sg.addColorStop(1, 'rgba(40,20,10,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(Math.min(x0, x0 - side * 90), WALL_Y, 90, GYM.b + 26 - WALL_Y);
  }
  // 籃球架在地上的影子（往右下）
  for (const h of HOOPS) {
    ctx.fillStyle = 'rgba(40,20,10,0.22)';
    ctx.beginPath();
    ctx.ellipse(h.x - h.side * 26 + 18, h.y + 16, 44, 15, 0.15, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // 兩邊、前面的牆墊（矮矮一圈，上面亮）
  for (const [x, y, w, hh] of [[GYM.l - 26, WALL_Y, 26, GYM.b + 26 - WALL_Y], [GYM.r, WALL_Y, 26, GYM.b + 26 - WALL_Y], [GYM.l - 26, GYM.b, GYM.r - GYM.l + 52, 26]]) {
    ctx.fillStyle = '#2a5db0';
    ctx.fillRect(x, y, w, hh);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    if (w < hh) ctx.fillRect(x + (x < MID_X ? w - 5 : 0), y, 5, hh); else ctx.fillRect(x, y, w, 5);
  }
  ctx.strokeStyle = 'rgba(15,25,50,0.5)'; ctx.lineWidth = 2;
  for (let x = GYM.l; x < GYM.r; x += 120) { ctx.beginPath(); ctx.moveTo(x, GYM.b); ctx.lineTo(x, GYM.b + 26); ctx.stroke(); }
  for (let y = GYM.t + 60; y < GYM.b; y += 120) {
    ctx.beginPath(); ctx.moveTo(GYM.l - 26, y); ctx.lineTo(GYM.l, y); ctx.moveTo(GYM.r, y); ctx.lineTo(GYM.r + 26, y); ctx.stroke();
  }
  ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.strokeRect(GYM.l - 26, WALL_Y, GYM.r - GYM.l + 52, GYM.b + 26 - WALL_Y);
  ctx.lineWidth = 2.5;
  ctx.strokeRect(GYM.l, GYM.t, GYM.r - GYM.l, GYM.b - GYM.t);
  ctx.restore();
}

// 籃球架（站著的：要在地板座標裡用 upright 包起來畫，腳底在 (h.x, h.y)）
export function drawHoop(ctx, h) {
  const { side } = h;
  const x = h.x, y = h.y;
  const pole = 150, board = { h: 92, w: 14, y: pole + 34 };
  const rx = x - side * 46;
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // 底座（墊子包起來）
  ctx.fillStyle = '#2a5db0'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(x - 18, y - 22, 36, 28, 6); ctx.fill(); ctx.stroke();
  // 柱子
  ctx.fillStyle = '#d9dde4';
  ctx.beginPath(); ctx.roundRect(x - 5, y - pole, 10, pole - 18, 3); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillRect(x - 3, y - pole + 4, 2.5, pole - 26);
  // 手臂伸到籃板
  ctx.strokeStyle = INK; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(x, y - pole + 8); ctx.lineTo(x - side * 18, y - board.y + 30); ctx.stroke();
  ctx.strokeStyle = '#d9dde4'; ctx.lineWidth = 4;
  ctx.stroke();
  // 籃板（側面看是一塊厚板子，往前後各伸出一點）
  const bx = x - side * 18;
  ctx.fillStyle = 'rgba(230,244,255,0.92)'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(bx - board.w / 2 - 6, y - board.y - board.h / 2 - 34, board.w + 12, board.h + 46, 4); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#e23a2c'; ctx.lineWidth = 2.5;
  ctx.strokeRect(bx - board.w / 2 - 1, y - board.y - 18, board.w + 2, 26);
  // 籃框（水平的圈，看起來是扁的橢圓）＋網子
  const ry = y - board.y + 12;
  ctx.strokeStyle = INK; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.ellipse(rx, ry, 24, 9, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#f5891f'; ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(251,241,216,0.9)'; ctx.lineWidth = 1.4;
  for (let i = 0; i <= 6; i++) {
    const u = -1 + (i / 6) * 2;
    ctx.beginPath(); ctx.moveTo(rx + u * 22, ry + 4); ctx.lineTo(rx + u * 13, ry + 34); ctx.stroke();
  }
  for (const d of [14, 26]) {
    const w = 22 - (d / 34) * 9;
    ctx.beginPath(); ctx.ellipse(rx, ry + d, w, 4, 0, 0, Math.PI); ctx.stroke();
  }
  ctx.restore();
}

// 躲避球：紅色橡膠球＋白色縫線。飛行中（z）影子拉開、球變大一點。
// at：拿在手上時畫在哪（角色的手；不畫地上的影子）
export function drawDodgeball(ctx, b, time = 0, at = null) {
  const r = DODGE.br;
  const z = b.holder === null ? (b.z || 0) : 0;
  const lift = z * 26;
  ctx.save();
  if (!at) {
    ctx.fillStyle = 'rgba(27,26,31,0.3)';
    ctx.beginPath(); ctx.ellipse(b.x + 3 + lift * 0.3, b.y + r * 0.8 + lift * 0.4, r * (1 - z * 0.25), r * 0.42 * (1 - z * 0.25), 0, 0, Math.PI * 2); ctx.fill();
  }
  const x = at ? at.x : b.x, y = at ? at.y : b.y - lift;
  if (b.live && b.special) specialAura(ctx, b, x, y, time);
  const sp = Math.hypot(b.vx, b.vy);
  if (b.live && sp > 1) {
    if (b.special) {
      // 必殺球：拖一條角色顏色的光（外面墨線）
      const ux = b.vx / sp, uy = b.vy / sp;
      const col = (Object.values(SPECIALS).find((v) => v.kind === b.special) || {}).color || '#ffcf33';
      const l = Math.min(120, sp * 0.09);
      for (const [c, w, ll] of [[INK, 1.25, l + 6], [col, 1.0, l], ['#ffffff', 0.45, l * 0.7]]) {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.moveTo(x - uy * r * w, y + ux * r * w);
        ctx.lineTo(x - ux * ll, y - uy * ll);
        ctx.lineTo(x + uy * r * w, y - ux * r * w);
        ctx.closePath(); ctx.fill();
      }
    } else if (b.power) {
      // 蓄滿力：後面拖著火
      const ux = b.vx / sp, uy = b.vy / sp;
      const flick = 1 + Math.sin(time * 25) * 0.15;
      for (const [c, w, l] of [['#e23a2c', 1.3, 70], ['#f5891f', 1.0, 54], ['#ffcf33', 0.62, 36]]) {
        ctx.fillStyle = c; ctx.strokeStyle = INK; ctx.lineWidth = c === '#e23a2c' ? 2.5 : 0;
        ctx.beginPath();
        ctx.moveTo(x - uy * r * w, y + ux * r * w);
        ctx.lineTo(x - ux * l * flick, y - uy * l * flick);
        ctx.lineTo(x + uy * r * w, y - ux * r * w);
        ctx.closePath(); ctx.fill();
        if (ctx.lineWidth) ctx.stroke();
      }
    } else drawSpeedLines(ctx, x, y, b.vx, b.vy, 34, 3, 9);
  }
  const rr = r * (1 + z * 0.18);
  ctx.translate(x, y);
  ctx.fillStyle = '#e8503a'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(0, 0, rr, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.rotate(b.spin * 0.3);
  ctx.strokeStyle = '#fbf1d8'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(-rr * 1.3, 0, rr * 1.1, -0.9, 0.9); ctx.stroke();
  ctx.beginPath(); ctx.arc(rr * 1.3, 0, rr * 1.1, Math.PI - 0.9, Math.PI + 0.9); ctx.stroke();
  ctx.fillStyle = 'rgba(27,26,31,0.25)';
  ctx.beginPath(); ctx.arc(rr * 0.35, rr * 0.35, rr, 0, Math.PI * 2); ctx.arc(rr * 0.15, rr * 0.15, rr * 0.95, 0, Math.PI * 2, true); ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(-rr * 0.35, -rr * 0.4, rr * 0.3, rr * 0.18, -0.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, rr, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

// 回傳手的位置（拿著球時球畫在這裡；沒拿球時是 null）
export function drawDodger(ctx, p, m, time) {
  const team = TEAMS[p.team];
  const speed = Math.hypot(p.vx, p.vy);
  const moving = speed > 40;
  // 動畫：被球打中 → 被打中接暈頭轉向；有在跑 → 走路（睡著、蓄力時站著）
  const anim = hurtAnim('dodge' + p.id, p.stunT > 0, time)
    || (moving && !(p.sleepT > 0) && !(p.charge > 0) ? walkAnim('dodge' + p.id, time, speed, DODGE.speed) : null);
  const bob = moving && !anim ? Math.abs(Math.sin(time * 14 + p.x * 0.01)) * 2.5 : 0;
  const faceLeft = Math.cos(p.face) < -0.1;
  // 拿著球、或剛丟出去的那一下：手上拿東西的樣子（出招）
  const holding = p.ball !== null || p.throwCd > DODGE.throwCd * 0.25;
  // 外場的人：腳下的圈改虛線、整個人淡一點
  if (p.out) {
    ctx.save();
    ctx.setLineDash([7, 6]); ctx.strokeStyle = team.color; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 10, 30, 11, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  // 必殺氣滿了：腳下一圈金色的光、往上冒的火花
  if (p.sp >= 1 && !p.out) readyAura(ctx, p, time);
  // 拿著球：換成手上拿東西的圖（球畫在前面那隻手上）
  const pose = holding ? 'hold' : 'sprite';
  const body = { x: p.x, y: p.y + 10, chara: p.chara, scale: SCALE, faceLeft, bob };
  drawChibi(ctx, {
    ...body, color: team.color, pose, key: 'dodge' + p.id, anim,
    ring: p.out ? null : team.color, ringW: 28, alpha: p.out ? 0.82 : 1,
    rot: p.stunT > 0 ? Math.sin(time * 26) * (anim ? 0.12 : 0.35) : 0, squash: p.charge > 0 ? Math.min(0.12, p.charge * 0.18) : 0,
  });
  // 蓄力時球往後拉
  if (p.sleepT > 0) sleepBubble(ctx, p, time);
  let grip = null;
  if (p.ball !== null) {
    grip = chibiGrip(body);
    if (p.charge > 0) grip.x -= (faceLeft ? -1 : 1) * Math.min(1, p.charge / DODGE.chargeTime) * 10;
  }
  // 蓄力：腳下一圈慢慢填滿的光環
  if (p.ball !== null && p.charge > 0) {
    const k = Math.min(1, p.charge / DODGE.chargeTime);
    ctx.save();
    ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.strokeStyle = INK;
    ctx.beginPath(); ctx.arc(p.x, p.y - 30, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.stroke();
    ctx.strokeStyle = k >= 1 ? '#f5891f' : '#ffcf33'; ctx.lineWidth = 3.5;
    ctx.stroke();
    if (k >= 1) {
      ctx.font = `20px ${COMIC}`; ctx.textAlign = 'center';
      ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.strokeText('MAX!', p.x, p.y - 72 + Math.sin(time * 18) * 2);
      ctx.fillStyle = '#ffcf33'; ctx.fillText('MAX!', p.x, p.y - 72 + Math.sin(time * 18) * 2);
    }
    ctx.restore();
  }
  // 接球架式：面前一個黃色的大括弧
  if (p.catchT > 0) {
    const a = p.face;
    const cx = p.x + Math.cos(a) * 26, cy = p.y - 26 + Math.sin(a) * 20;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.arc(cx, cy, 26, a - 1.1, a + 1.1); ctx.stroke();
    ctx.strokeStyle = '#ffcf33'; ctx.lineWidth = 5;
    ctx.stroke();
    ctx.restore();
  }
  if (p.stunT > 0) {
    for (let k = 0; k < 3; k++) {
      const a = time * 6 + (k / 3) * Math.PI * 2;
      const sx = p.x + Math.cos(a) * 20, sy = p.y - 80 + Math.sin(a) * 6;
      ctx.fillStyle = '#ffcf33'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) { const aa = (i / 10) * Math.PI * 2; const rr = i % 2 ? 3 : 7; ctx.lineTo(sx + Math.cos(aa) * rr, sy + Math.sin(aa) * rr); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
  return grip;
}

export function drawDodgerTag(ctx, p, time = 0) {
  const y = p.y - 100;
  drawNameTag(ctx, p.x, y, p.name, TEAMS[p.team].color, p.out ? '外' : p.hits > 0 ? String(p.hits) : '');
  // 必殺氣：名字下面一條細細的槽，滿了變成閃爍的「必殺」
  const w = 46, h = 6, x0 = p.x - w / 2, y0 = y + 12;
  ctx.save();
  if (p.sp >= 1) {
    const pulse = 1 + Math.sin(time * 10) * 0.08;
    ctx.translate(p.x, y0 + 4); ctx.scale(pulse, pulse);
    ctx.font = `900 13px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e23a2c'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(-24, -9, 48, 18, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffcf33'; ctx.fillText('必殺OK', 0, 1);
  } else {
    ctx.fillStyle = 'rgba(27,26,31,0.55)'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(x0, y0, w, h, 3); ctx.fill();
    ctx.fillStyle = '#ffcf33';
    if (p.sp > 0.02) { ctx.beginPath(); ctx.roundRect(x0, y0, w * p.sp, h, 3); ctx.fill(); }
    ctx.beginPath(); ctx.roundRect(x0, y0, w, h, 3); ctx.stroke();
  }
  ctx.restore();
}

// 拿球時球畫在哪（出招特效從這裡開始）
export function dodgerGrip(p, faceLeft = Math.cos(p.face) < -0.1) {
  return chibiGrip({ x: p.x, y: p.y + 10, chara: p.chara, scale: SCALE, faceLeft });
}

function readyAura(ctx, p, time) {
  ctx.save();
  const k = (time * 1.6) % 1;
  ctx.globalAlpha = 0.85 * (1 - k);
  ctx.strokeStyle = '#ffcf33'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 10, 30 + k * 16, 11 + k * 6, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.globalAlpha = 1;
  // 往上冒的火花
  for (let i = 0; i < 4; i++) {
    const t = (time * 1.4 + i / 4) % 1;
    const x = p.x + Math.sin(i * 2.4 + time * 3) * 22, y = p.y + 4 - t * 70;
    ctx.globalAlpha = 1 - t;
    ctx.fillStyle = i % 2 ? '#ffcf33' : '#f5891f'; ctx.strokeStyle = INK; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x + 3.5, y); ctx.lineTo(x, y + 6); ctx.lineTo(x - 3.5, y); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

function sleepBubble(ctx, p, time) {
  ctx.save();
  ctx.font = `900 18px ${COMIC}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i = 0; i < 3; i++) {
    const t = (time * 0.9 + i / 3) % 1;
    ctx.globalAlpha = 1 - t;
    const x = p.x + 16 + t * 22 + Math.sin(time * 4 + i) * 3, y = p.y - 70 - t * 40;
    ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.strokeText('Z', x, y);
    ctx.fillStyle = '#9fc7ff'; ctx.fillText('Z', x, y);
  }
  ctx.restore();
}

// 必殺球：球外面一圈角色代表的光，各自加一點裝飾
function specialAura(ctx, b, x, y, time) {
  const sp = Object.values(SPECIALS).find((v) => v.kind === b.special);
  const color = sp ? sp.color : '#ffcf33';
  const r = DODGE.br;
  ctx.save();
  const pulse = 1 + Math.sin(time * 24) * 0.12;
  const g = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 2.6 * pulse);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.globalAlpha = 0.75;
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r * 2.6 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  if (b.special === 'zen' && !b.go) {
    // 停在半空：金色光圈＋轉動的光芒
    ctx.strokeStyle = '#ffcf33'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(x, y - r * 1.6, r * 1.2, r * 0.4, 0, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + time * 2;
      ctx.strokeStyle = 'rgba(255,216,107,0.9)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r * 1.6, y + Math.sin(a) * r * 1.6); ctx.lineTo(x + Math.cos(a) * r * 3.2, y + Math.sin(a) * r * 3.2); ctx.stroke();
    }
  } else if (b.special === 'bullet') {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, r * 1.5, 0, Math.PI * 2); ctx.stroke();
  } else if (b.special === 'sleep') {
    ctx.font = `900 16px ${COMIC}`; ctx.textAlign = 'center';
    ctx.lineWidth = 3.5; ctx.strokeStyle = INK; ctx.strokeText('Z', x + r * 1.4, y - r * 1.5);
    ctx.fillStyle = '#c9a6ff'; ctx.fillText('Z', x + r * 1.4, y - r * 1.5);
  }
  ctx.restore();
}

// 必殺技的切入畫面：斜的一條色帶從旁邊衝進來，上面是角色拿東西的大圖＋招式名稱
export function drawCutIn(ctx, c, t) {
  if (t < 0 || t > 0.95) return false;
  const team = TEAMS[c.team] || TEAMS.red;
  const from = c.team === 'blue' ? 1 : -1;            // 紅隊從左邊進來，藍隊從右邊
  const kin = 1 - (1 - Math.min(1, t / 0.16)) ** 3;
  const kout = t > 0.72 ? Math.min(1, (t - 0.72) / 0.23) : 0;
  const off = (1 - kin) * 1900 * from - kout * 1900 * from;
  ctx.save();
  ctx.globalAlpha = 0.72;                              // 必殺字卡半透明，看得到後面的球場
  ctx.fillStyle = `rgba(20,18,26,${0.2 * (1 - kout) * kin})`;
  ctx.fillRect(-200, -200, WORLD_W + 400, WORLD_H + 400);
  ctx.translate(off, 0);
  const y0 = 300, y1 = 580, sk = 90;
  const band = () => { ctx.beginPath(); ctx.moveTo(-300, y0 + sk); ctx.lineTo(WORLD_W + 300, y0 - sk); ctx.lineTo(WORLD_W + 300, y1 - sk); ctx.lineTo(-300, y1 + sk); ctx.closePath(); };
  // 黑邊＋隊伍色
  ctx.save(); ctx.translate(0, 0); band(); ctx.lineWidth = 22; ctx.strokeStyle = INK; ctx.stroke(); ctx.restore();
  band(); ctx.fillStyle = team.color; ctx.fill();
  ctx.save();
  band(); ctx.clip();
  // 網點
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  for (let yy = y0 - sk; yy < y1 + sk; yy += 14) for (let xx = -300; xx < WORLD_W + 300; xx += 14) { ctx.beginPath(); ctx.arc(xx + (yy % 28 ? 7 : 0), yy, 3.2, 0, Math.PI * 2); ctx.fill(); }
  // 速度線
  const rand = seeded(Math.floor(t * 30) + 7);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 26; i++) {
    const yy = y0 - sk + rand() * (y1 - y0 + sk * 2), xx = rand() * WORLD_W, len = 120 + rand() * 360;
    ctx.lineWidth = 1 + rand() * 4;
    ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx + len * -from, yy - len * 0.16 * from); ctx.stroke();
  }
  ctx.restore();
  // 角色（拿東西的大圖，頭超出色帶）
  const img = charaImage(c.chara, 'hold');
  const cx = c.team === 'blue' ? WORLD_W - 430 : 430;
  if (img && img.complete && img.naturalWidth) {
    const H = 470, W = img.naturalWidth * (H / img.naturalHeight);
    ctx.save();
    ctx.translate(cx + Math.sin(t * 40) * 2 * (1 - kin), y1 + 40);
    if (flipFor(c.chara, 'hold', c.team === 'blue')) ctx.scale(-1, 1);
    ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowOffsetX = 10; ctx.shadowOffsetY = 10;
    ctx.drawImage(img, -W / 2, -H, W, H);
    ctx.restore();
  }
  // 招式名稱
  const tx = c.team === 'blue' ? 560 : WORLD_W - 560;
  ctx.save();
  ctx.translate(tx, 440); ctx.rotate(-0.06);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.font = `900 34px ${FONT}`;
  ctx.lineWidth = 8; ctx.strokeStyle = INK;
  const who = `${charaById(c.chara).name}・必殺球`;
  ctx.strokeText(who, 0, -78); ctx.fillStyle = '#fbf1d8'; ctx.fillText(who, 0, -78);
  const pop = t < 0.22 ? 0.6 + (t / 0.22) * 0.5 : 1.1 - Math.min(0.1, (t - 0.22) * 0.3);
  ctx.scale(pop, pop);
  ctx.font = `900 112px ${FONT}`;
  ctx.lineWidth = 22; ctx.strokeStyle = INK; ctx.strokeText(c.name, 0, 20);
  ctx.fillStyle = '#e23a2c'; ctx.fillText(c.name, 5, 26);
  ctx.lineWidth = 6; ctx.strokeText(c.name, 0, 20);
  ctx.fillStyle = '#ffcf33'; ctx.fillText(c.name, 0, 20);
  ctx.restore();
  ctx.restore();
  return true;
}

export function drawDodgeThumb(canvas, { chibis = [], venue = 'rooftop' } = {}) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return false;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  const s = Math.max(w / WORLD_W, h / WORLD_H) * 1.05;
  ctx.setTransform(s * dpr, 0, 0, s * dpr, (w / 2 - MID_X * s) * dpr, (h / 2 - WORLD_H / 2 * s) * dpr);
  drawGymScene(ctx, venue);
  toGround(ctx, WORLD_H);
  chibis.forEach((c, i) => {
    const team = i % 2 ? 'blue' : 'red';
    const x = team === 'red' ? MID_X - 260 - (i >> 1) * 150 : MID_X + 260 + (i >> 1) * 150;
    const y = MID_Y + 150 - (i >> 1) * 40;
    upright(ctx, x, y, TILT, () => drawChibi(ctx, { x, y, chara: c, color: TEAMS[team].color, ring: TEAMS[team].color, scale: SCALE * 2.4, ringW: 62, faceLeft: team === 'blue' }));
  });
  upright(ctx, MID_X - 40, MID_Y - 40, TILT, () => drawDodgeball(ctx, { x: MID_X - 40, y: MID_Y - 40, vx: 900, vy: 120, z: 0.8, holder: null, live: true, power: true, spin: 1 }, 0.3));
  upright(ctx, MID_X + 160, MID_Y + 220, TILT, () => drawDodgeball(ctx, { x: MID_X + 160, y: MID_Y + 220, vx: 0, vy: 0, z: 0, holder: null, live: false, spin: 0 }));
  return true;
}
