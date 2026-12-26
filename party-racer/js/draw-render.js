// 快槍手對決的繪圖（美漫線稿風、側面視角）：夕陽、網點天空、西部小鎮的木屋、仙人掌、滾草，
// 站成一排（或一對一面對面）的 Q 版角色，腰上的左輪槍；開槍時槍口火光、中彈的人帽子飛掉往後倒。

import { INK, drawChibi, drawBurst, seeded } from './sprites.js';
import { charaImage } from './characters.js';

export const SCENE_W = 1600;
export const SCENE_H = 900;
export const GROUND_Y = 690;
const FONT = 'system-ui, "PingFang TC", "Noto Sans TC", "Noto Sans CJK TC", sans-serif';
const COMIC = '"Bangers", ' + FONT;

// 辦公室場景（摸魚股份有限公司 1F 大廳）：夕陽的大窗戶、17:59 的大時鐘、打卡機、電梯、櫃台、EXIT
export function drawOfficeLobby(ctx) {
  const rand = seeded(91);
  ctx.save();
  // 牆
  const wall = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  wall.addColorStop(0, '#e9dcc3'); wall.addColorStop(1, '#d8c7a6');
  ctx.fillStyle = wall; ctx.fillRect(-200, -200, SCENE_W + 400, GROUND_Y + 200);
  // 大窗戶：外面是夕陽和大樓
  const win = (x, w) => {
    const y = 40, h = 400;
    const sky = ctx.createLinearGradient(0, y, 0, y + h);
    sky.addColorStop(0, '#6b4fa0'); sky.addColorStop(0.45, '#f2763a'); sky.addColorStop(1, '#ffd27a');
    ctx.fillStyle = sky; ctx.fillRect(x, y, w, h);
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.fillStyle = 'rgba(255,236,170,0.9)'; ctx.beginPath(); ctx.arc(x + w * 0.5, y + h * 0.82, 60, 0, Math.PI * 2); ctx.fill();
    for (let bx = x - 20; bx < x + w + 20;) {
      const bw = 40 + rand() * 60, bh = 120 + rand() * 220;
      ctx.fillStyle = '#4b3a6a'; ctx.fillRect(bx, y + h - bh, bw, bh);
      ctx.fillStyle = 'rgba(255,214,120,0.75)';
      for (let wy = y + h - bh + 10; wy < y + h - 6; wy += 16) for (let wx = bx + 6; wx < bx + bw - 6; wx += 12) if (rand() < 0.45) ctx.fillRect(wx, wy, 5, 7);
      bx += bw + 4;
    }
    ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.strokeRect(x, y, w, h);
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h); ctx.stroke();
  };
  win(60, 420); win(1120, 420);
  // 天花板的燈條
  ctx.fillStyle = '#fffbe8'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  for (const x of [200, 800, 1400]) { ctx.fillRect(x - 120, -4, 240, 16); ctx.strokeRect(x - 120, -4, 240, 16); }
  // 中間：公司招牌＋大時鐘＋打卡機
  ctx.fillStyle = '#2f3440'; ctx.fillRect(560, 36, 480, 70); ctx.strokeRect(560, 36, 480, 70);
  ctx.fillStyle = '#ffcf33'; ctx.font = `900 40px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('摸魚股份有限公司', 800, 72);
  const cx = 800, cy = 220, cr = 86;
  ctx.fillStyle = '#fff'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.lineWidth = 3;
  for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * cr * 0.8, cy + Math.sin(a) * cr * 0.8); ctx.lineTo(cx + Math.cos(a) * cr * 0.92, cy + Math.sin(a) * cr * 0.92); ctx.stroke(); }
  ctx.lineCap = 'round';
  const ha = ((5 + 59 / 60) / 12) * Math.PI * 2 - Math.PI / 2, ma = (59 / 60) * Math.PI * 2 - Math.PI / 2;
  ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(ha) * cr * 0.5, cy + Math.sin(ha) * cr * 0.5); ctx.stroke();
  ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(ma) * cr * 0.78, cy + Math.sin(ma) * cr * 0.78); ctx.stroke();
  ctx.fillStyle = '#e23a2c'; ctx.beginPath(); ctx.arc(cx, cy, 8, 0, Math.PI * 2); ctx.fill();
  // 打卡機＋卡架
  ctx.fillStyle = '#c9ced8'; ctx.lineWidth = 5; ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.roundRect(730, 340, 140, 170, 10); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#20232b'; ctx.fillRect(748, 358, 104, 40); ctx.strokeRect(748, 358, 104, 40);
  ctx.fillStyle = '#7dff8a'; ctx.font = '26px monospace'; ctx.fillText('17:59', 800, 379);
  ctx.fillStyle = '#20232b'; ctx.fillRect(770, 420, 60, 10);
  ctx.fillStyle = '#e23a2c'; ctx.beginPath(); ctx.arc(800, 470, 18, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 4; ctx.stroke();
  for (const side of [-1, 1]) {
    const rx = side < 0 ? 640 : 890;
    ctx.fillStyle = '#9a7a52'; ctx.fillRect(rx, 330, 70, 200); ctx.strokeRect(rx, 330, 70, 200);
    for (let k = 0; k < 6; k++) {
      ctx.fillStyle = k % 3 === 1 ? '#ffe7a3' : '#fbf8ef';
      ctx.fillRect(rx + 10, 340 + k * 31, 50, 26); ctx.lineWidth = 2; ctx.strokeRect(rx + 10, 340 + k * 31, 50, 26);
      ctx.fillStyle = 'rgba(27,26,31,0.4)'; ctx.fillRect(rx + 16, 348 + k * 31, 30, 3); ctx.lineWidth = 4;
    }
  }
  // 左邊：電梯
  ctx.fillStyle = '#b9c0cc'; ctx.fillRect(250, 300, 240, GROUND_Y - 300); ctx.strokeRect(250, 300, 240, GROUND_Y - 300);
  ctx.fillStyle = '#d9dee6';
  ctx.fillRect(266, 330, 102, GROUND_Y - 330); ctx.strokeRect(266, 330, 102, GROUND_Y - 330);
  ctx.fillRect(372, 330, 102, GROUND_Y - 330); ctx.strokeRect(372, 330, 102, GROUND_Y - 330);
  ctx.fillStyle = '#20232b'; ctx.fillRect(330, 270, 80, 26); ctx.strokeRect(330, 270, 80, 26);
  ctx.fillStyle = '#ff9f43'; ctx.font = '20px monospace'; ctx.fillText('1F ▼', 370, 284);
  // 右邊：櫃台＋EXIT
  ctx.fillStyle = '#1f7a45'; ctx.fillRect(1330, 470, 150, 44); ctx.strokeRect(1330, 470, 150, 44);
  ctx.fillStyle = '#fff'; ctx.font = `900 26px ${FONT}`; ctx.fillText('EXIT 出口', 1405, 493);
  ctx.fillStyle = '#7a4a2a'; ctx.fillRect(1080, 540, 220, GROUND_Y - 540); ctx.strokeRect(1080, 540, 220, GROUND_Y - 540);
  ctx.fillStyle = '#9a6a3a'; ctx.fillRect(1070, 528, 240, 18); ctx.strokeRect(1070, 528, 240, 18);
  ctx.fillStyle = '#ffcf33'; ctx.font = `900 22px ${FONT}`; ctx.fillText('RECEPTION', 1190, 600);
  // 盆栽
  for (const px of [140, 1530]) {
    ctx.fillStyle = '#c0583a'; ctx.beginPath(); ctx.moveTo(px - 34, GROUND_Y - 80); ctx.lineTo(px + 34, GROUND_Y - 80); ctx.lineTo(px + 26, GROUND_Y); ctx.lineTo(px - 26, GROUND_Y); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3fa34d'; ctx.lineWidth = 3;
    for (const [ox, oy, r] of [[0, -150, 34], [-30, -118, 26], [30, -112, 28], [0, -200, 24]]) { ctx.beginPath(); ctx.ellipse(px + ox, GROUND_Y + oy, r * 0.7, r, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    ctx.lineWidth = 5;
  }
  // 地板：亮面磁磚＋倒影
  const gr = ctx.createLinearGradient(0, GROUND_Y, 0, SCENE_H);
  gr.addColorStop(0, '#b8b2a6'); gr.addColorStop(1, '#8f897e');
  ctx.fillStyle = gr; ctx.fillRect(-200, GROUND_Y, SCENE_W + 400, SCENE_H - GROUND_Y + 200);
  ctx.strokeStyle = 'rgba(27,26,31,0.25)'; ctx.lineWidth = 2;
  for (let x = -200; x < SCENE_W + 200; x += 120) { ctx.beginPath(); ctx.moveTo(x, GROUND_Y); ctx.lineTo(SCENE_W / 2 + (x - SCENE_W / 2) * 1.6, SCENE_H + 40); ctx.stroke(); }
  for (const y of [GROUND_Y + 50, GROUND_Y + 120]) { ctx.beginPath(); ctx.moveTo(-200, y); ctx.lineTo(SCENE_W + 200, y); ctx.stroke(); }
  ctx.fillStyle = 'rgba(255,220,150,0.18)';
  ctx.fillRect(60, GROUND_Y + 4, 420, 60); ctx.fillRect(1120, GROUND_Y + 4, 420, 60);
  ctx.strokeStyle = INK; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-200, GROUND_Y); ctx.lineTo(SCENE_W + 200, GROUND_Y); ctx.stroke();
  ctx.restore();
}

// 滾過地上的紙團（辦公室版的滾草）
export function drawPaperBall(ctx, x, y, r, rot) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot);
  ctx.fillStyle = '#f6f4ee'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let k = 0; k < 11; k++) { const a = (k / 11) * Math.PI * 2, rr = r * (k % 2 ? 0.82 : 1); ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(27,26,31,0.4)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(-r * 0.5, -r * 0.2); ctx.lineTo(r * 0.1, r * 0.1); ctx.lineTo(r * 0.4, -r * 0.4); ctx.moveTo(-r * 0.2, r * 0.5); ctx.lineTo(r * 0.3, r * 0.3); ctx.stroke();
  ctx.restore();
}

// 員工識別證（辦公室版的左輪槍）：掛在脖子上，「下班！」時抓起來刷卡
function drawBadge(ctx, x, y, dir, s, raised, color) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(dir * s, s); ctx.rotate(-raised * 0.7);
  ctx.strokeStyle = color; ctx.lineWidth = 4;
  if (!raised) { ctx.beginPath(); ctx.moveTo(-14, -60); ctx.lineTo(4, -4); ctx.moveTo(22, -60); ctx.lineTo(4, -4); ctx.stroke(); }
  ctx.fillStyle = '#fbf8ef'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(-14 + raised * 30, -4, 36, 48, 4); ctx.fill(); ctx.stroke();
  ctx.fillStyle = color; ctx.fillRect(-14 + raised * 30, -4, 36, 12); ctx.strokeRect(-14 + raised * 30, -4, 36, 12);
  ctx.fillStyle = '#c9ced8'; ctx.fillRect(-6 + raised * 30, 12, 20, 16);
  ctx.restore();
}

// 背景（不會變，畫一次）
export function drawTown(ctx) {
  const rand = seeded(77);
  ctx.save();
  // 天空：橘紅漸層＋網點
  const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  sky.addColorStop(0, '#f2763a'); sky.addColorStop(0.55, '#f7b04a'); sky.addColorStop(1, '#fbe3a0');
  ctx.fillStyle = sky;
  ctx.fillRect(-200, -200, SCENE_W + 400, GROUND_Y + 200);
  ctx.fillStyle = 'rgba(176,58,30,0.18)';
  for (let y = -190; y < GROUND_Y; y += 14) {
    const r = Math.max(0.4, 3.6 * (1 - (y + 190) / (GROUND_Y + 190)));
    for (let x = -190 + ((y / 14) % 2) * 7; x < SCENE_W + 200; x += 14) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
  }
  // 太陽＋放射光
  const sx = SCENE_W / 2, sy = GROUND_Y - 40;
  ctx.fillStyle = 'rgba(255,236,170,0.35)';
  for (let k = 0; k < 18; k++) {
    const a0 = Math.PI + (k / 18) * Math.PI, a1 = a0 + Math.PI / 36;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(a0) * 1400, sy + Math.sin(a0) * 1400); ctx.lineTo(sx + Math.cos(a1) * 1400, sy + Math.sin(a1) * 1400); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#ffe58a'; ctx.strokeStyle = INK; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(sx, sy, 150, Math.PI, 0); ctx.fill(); ctx.stroke();
  // 遠山
  ctx.fillStyle = '#c4553a';
  ctx.beginPath(); ctx.moveTo(-200, GROUND_Y);
  for (let x = -200; x <= SCENE_W + 200; x += 120) ctx.lineTo(x + 60, GROUND_Y - 80 - rand() * 90);
  ctx.lineTo(SCENE_W + 200, GROUND_Y); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
  // 木屋剪影：酒館、警長辦公室、銀行
  const houses = [[-120, 300, 'SALOON'], [210, 240, 'SHERIFF'], [1130, 260, 'BANK'], [1420, 320, 'HOTEL']];
  for (const [x, w, sign] of houses) {
    const h = 230 + rand() * 90, y = GROUND_Y - h;
    ctx.fillStyle = '#7a4a2a'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
    ctx.fillRect(x, y, w, h); ctx.strokeRect(x, y, w, h);
    // 假門面
    ctx.fillStyle = '#8f5a33';
    ctx.fillRect(x - 10, y - 50, w + 20, 60); ctx.strokeRect(x - 10, y - 50, w + 20, 60);
    ctx.fillStyle = '#fbf1d8'; ctx.font = `34px ${COMIC}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.strokeText(sign, x + w / 2, y - 20); ctx.fillText(sign, x + w / 2, y - 20);
    // 木板紋
    ctx.strokeStyle = 'rgba(27,26,31,0.35)'; ctx.lineWidth = 2;
    for (let yy = y + 24; yy < GROUND_Y; yy += 24) { ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + w, yy); ctx.stroke(); }
    // 窗戶、門
    ctx.fillStyle = '#ffd36b'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    for (let wx = x + 30; wx < x + w - 60; wx += 90) { ctx.fillRect(wx, y + 40, 46, 54); ctx.strokeRect(wx, y + 40, 46, 54); ctx.beginPath(); ctx.moveTo(wx + 23, y + 40); ctx.lineTo(wx + 23, y + 94); ctx.stroke(); }
    ctx.fillStyle = '#3d2412';
    ctx.fillRect(x + w / 2 - 34, GROUND_Y - 110, 68, 110); ctx.strokeRect(x + w / 2 - 34, GROUND_Y - 110, 68, 110);
    // 屋簷
    ctx.fillStyle = '#5c3720';
    ctx.beginPath(); ctx.moveTo(x - 16, GROUND_Y - 150); ctx.lineTo(x + w + 16, GROUND_Y - 150); ctx.lineTo(x + w + 6, GROUND_Y - 128); ctx.lineTo(x - 6, GROUND_Y - 128); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // 地面：沙土＋網點＋裂痕
  const gr = ctx.createLinearGradient(0, GROUND_Y, 0, SCENE_H);
  gr.addColorStop(0, '#e2a35c'); gr.addColorStop(1, '#c9813f');
  ctx.fillStyle = gr;
  ctx.fillRect(-200, GROUND_Y, SCENE_W + 400, SCENE_H - GROUND_Y + 200);
  ctx.strokeStyle = INK; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-200, GROUND_Y); ctx.lineTo(SCENE_W + 200, GROUND_Y); ctx.stroke();
  ctx.fillStyle = 'rgba(110,60,20,0.25)';
  for (let i = 0; i < 260; i++) { ctx.beginPath(); ctx.arc(rand() * SCENE_W, GROUND_Y + 8 + rand() * 220, 1 + rand() * 2.2, 0, Math.PI * 2); ctx.fill(); }
  ctx.strokeStyle = 'rgba(27,26,31,0.3)'; ctx.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    let x = rand() * SCENE_W, y = GROUND_Y + 30 + rand() * 170;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let k = 0; k < 4; k++) { x += 20 + rand() * 30; y += (rand() - 0.5) * 16; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  // 仙人掌
  for (const [x, s] of [[110, 1], [1500, 0.85], [560, 0.6], [1020, 0.7]]) drawCactus(ctx, x, GROUND_Y + 8 - (1 - s) * 20, s);
  ctx.restore();
}

function drawCactus(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = '#4f9a43'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
  const arm = (dx, h, up) => {
    ctx.beginPath(); ctx.roundRect(dx - 13, -up - h, 26, h, 13); ctx.fill(); ctx.stroke();
  };
  ctx.beginPath(); ctx.roundRect(-20, -170, 40, 170, 20); ctx.fill(); ctx.stroke();
  arm(-44, 60, 70); arm(44, 50, 95);
  ctx.beginPath(); ctx.moveTo(-34, -78); ctx.lineTo(-20, -78); ctx.moveTo(34, -100); ctx.lineTo(20, -100); ctx.stroke();
  ctx.strokeStyle = 'rgba(27,26,31,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -160); ctx.lineTo(0, -8); ctx.stroke();
  ctx.restore();
}

// 滾草
export function drawTumbleweed(ctx, x, y, r, rot) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot);
  ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 2.5;
  for (let k = 0; k < 9; k++) {
    ctx.beginPath(); ctx.ellipse(0, 0, r, r * (0.4 + (k % 3) * 0.2), (k / 9) * Math.PI, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

// 左輪槍（側面）：dir 1 朝右、-1 朝左
function drawRevolver(ctx, x, y, dir, s = 1, raised = 0) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(dir * s, s); ctx.rotate(-raised * 0.9);
  ctx.fillStyle = '#8a8f99'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(0, -8, 46, 11, 3); ctx.fill(); ctx.stroke();       // 槍管
  ctx.beginPath(); ctx.roundRect(-6, -12, 18, 18, 5); ctx.fill(); ctx.stroke();       // 轉輪
  ctx.fillStyle = '#7a4a2a';
  ctx.beginPath(); ctx.moveTo(-6, 2); ctx.lineTo(4, 2); ctx.lineTo(-2, 26); ctx.lineTo(-14, 24); ctx.closePath(); ctx.fill(); ctx.stroke();  // 握把
  ctx.restore();
}

// 一位槍手。o：{ x, chara, color, name, dir（面向）, scale, state: 'idle'|'shot'|'hit'|'foul'|'win', t（狀態經過秒數）, label }
export function drawGunslinger(ctx, o, time) {
  const s = o.scale || 1;
  const fallen = o.state === 'hit' ? Math.min(1, o.t * 3) : 0;
  const y = GROUND_Y + 6;
  const bob = o.state === 'idle' ? Math.sin(time * 3 + o.x * 0.01) * 1.5 : 0;
  // 影子
  ctx.fillStyle = 'rgba(27,26,31,0.3)';
  ctx.beginPath(); ctx.ellipse(o.x, y, 60 * s, 14 * s, 0, 0, Math.PI * 2); ctx.fill();
  const img = charaImage(o.chara, 'sprite');
  const H = img && img.naturalHeight ? img.naturalHeight * 0.5 * s : 180 * s;
  ctx.save();
  ctx.translate(o.x, y);
  // 中彈往後倒（腳為軸）
  if (fallen) ctx.rotate(-o.dir * fallen * 1.35);
  if (o.state === 'foul') ctx.translate(Math.sin(time * 40) * 3, 0);
  // 中彈：播被打中接暈頭轉向的動畫（跟拿東西的圖一樣大，比 Q 版站姿高一點，縮一點）
  const anim = o.state === 'hit' ? { name: 'hurt', t: o.t } : null;
  drawChibi(ctx, { x: 0, y: -bob, chara: o.chara, color: o.color, scale: (anim ? 0.47 : 0.5) * s, faceLeft: o.dir < 0, ring: null, ringW: 0, anim });
  const raised = o.state === 'shot' || o.state === 'win' ? 1 : o.state === 'foul' ? 0.6 : 0;
  if (o.office) {
    // 辦公室：脖子上的識別證，下班時抓起來刷
    drawBadge(ctx, o.dir * 10 * s, -H * 0.42 - raised * H * 0.14, o.dir, s, raised, o.color);
  } else {
    // 帽子（中彈時飛走）
    const hatY = -H * 0.93;
    if (o.state !== 'hit') drawHat(ctx, 0, hatY - bob, s, o.color);
    // 槍：待命在腰間，開槍時舉起來
    drawRevolver(ctx, o.dir * 30 * s, -H * 0.38 - raised * H * 0.12, o.dir, s, raised);
  }
  ctx.restore();
  if (o.state === 'hit' && o.office) {
    // 辦公室：手上的文件散一地
    const k = Math.min(1, o.t * 1.6);
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.translate(o.x - o.dir * (40 + i * 34) * k * s, y - H * 0.7 - Math.sin(k * Math.PI) * (90 + i * 20) * s + k * H * 0.6);
      ctx.rotate((i - 1.5) * k * 1.4);
      ctx.fillStyle = '#fbf8ef'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.fillRect(-16 * s, -20 * s, 32 * s, 40 * s); ctx.strokeRect(-16 * s, -20 * s, 32 * s, 40 * s);
      ctx.fillStyle = 'rgba(27,26,31,0.35)';
      for (let l = 0; l < 4; l++) ctx.fillRect(-10 * s, (-12 + l * 8) * s, 20 * s, 2 * s);
      ctx.restore();
    }
  } else if (o.state === 'hit') {
    const k = Math.min(1, o.t * 1.6);
    drawHat(ctx, o.x - o.dir * 120 * k * s, y - H * 0.93 - Math.sin(k * Math.PI) * 140 * s - k * 0 + k * H * 0.85, s, o.color, -o.dir * k * 5);
  }
  // 槍口火光
  if (o.state === 'shot' && o.t < 0.35) {
    const mx = o.x + o.dir * 110 * s, my = y - H * 0.55;
    drawBurst(ctx, mx, my, 46 * s * (1 - o.t), o.office ? '嗶！' : 'BANG!', { fill: '#ffcf33', textColor: '#e23a2c', rot: o.dir * 0.2, seed: 3 });
  }
  if (o.state === 'shot' && o.t >= 0.25 && o.t < 1.6 && !o.office) {
    // 煙
    ctx.save();
    ctx.globalAlpha = Math.max(0, 0.8 - (o.t - 0.25));
    ctx.fillStyle = '#f4efe2'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    for (let k = 0; k < 3; k++) {
      const r = (12 + k * 6 + o.t * 14) * s;
      ctx.beginPath(); ctx.arc(o.x + o.dir * (100 + k * 18) * s, y - H * 0.6 - o.t * 60 * s - k * 10, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }
  return H;
}

function drawHat(ctx, x, y, s, band, rot = 0) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
  ctx.fillStyle = '#8a5a2b'; ctx.strokeStyle = INK; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.ellipse(0, 0, 62, 13, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-34, -2); ctx.quadraticCurveTo(-36, -46, -12, -44); ctx.quadraticCurveTo(0, -36, 12, -44); ctx.quadraticCurveTo(36, -46, 34, -2); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = band;
  ctx.beginPath(); ctx.moveTo(-34, -4); ctx.lineTo(34, -4); ctx.lineTo(34, -14); ctx.lineTo(-34, -14); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

// 槍手頭上的結果標籤（反應時間、名次、犯規）
export function drawShotLabel(ctx, x, y, text, { fill = '#fbf1d8', color = INK, size = 30, rot = -0.04 } = {}) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot);
  ctx.font = `${size}px ${COMIC}`;
  const w = ctx.measureText(text).width + size * 0.9, h = size * 1.3;
  ctx.fillStyle = INK; ctx.fillRect(-w / 2 + 4, -h / 2 + 5, w, h);
  ctx.fillStyle = fill; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.fillRect(-w / 2, -h / 2, w, h); ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 2);
  ctx.restore();
}

export function drawDrawThumb(canvas, { chibis = [], scene = 'office' } = {}) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return false;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  // 以街道高度為準：很扁的預覽框（等候室）也看得到兩個槍手
  const s = Math.max(w / SCENE_W, Math.min(h / 430, h / SCENE_H * 1.6));
  ctx.setTransform(s * dpr, 0, 0, s * dpr, (w / 2 - 800 * s) * dpr, (h * 0.8 - GROUND_Y * s) * dpr);
  const office = scene === 'office';
  if (office) drawOfficeLobby(ctx); else drawTown(ctx);
  const [a = 'cat', b = 'dog'] = chibis;
  drawGunslinger(ctx, { x: 560, chara: a, color: '#e23a2c', dir: 1, scale: 1.25, state: 'shot', t: 0.1, office }, 0);
  drawGunslinger(ctx, { x: 1040, chara: b, color: '#2a5db0', dir: -1, scale: 1.25, state: 'hit', t: 0.5, office }, 0);
  return true;
}
