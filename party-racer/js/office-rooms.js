// 摸魚股份有限公司的房間背景（畫在 DOM 牌桌遊戲的後面）：
// 茶水間（吹牛骰、21 點、德州撲克，8F）：咖啡機、微波爐、飲水機、冰箱、公告欄、時鐘、窗外的大樓
// 大會議室（誰是抓耙子，10F）：白板上的週會議程、投影幕、長會議桌

const INK = '#1b1a1f';

// 每款牌桌遊戲可選的場地：第一個（預設）是茶水間，原本的場地留在後面
export const TABLE_VENUES = {
  dice: [{ id: 'pantry', name: '茶水間' }, { id: 'bar', name: '小酒館綠桌' }],
  poker: [{ id: 'pantry', name: '茶水間' }, { id: 'casino', name: '賭場' }],
  blackjack: [{ id: 'pantry', name: '茶水間' }, { id: 'casino', name: '賭場' }],
};

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
}
function box(ctx, x, y, w, h, fill, r = 4, lw = 3) {
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = fill; ctx.fill();
  ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke();
}

// 把茶水間畫在 w×h 的畫布上（CSS 像素座標）。table：'full' 前面整片桌面（吹牛骰）、'none' 只畫房間（撲克、21 點有自己的圓桌）
// clock：時鐘上的時間 [時, 分]
export function drawPantry(ctx, w, h, { table = 'full', clock = [15, 30] } = {}) {
  const u = Math.min(w / 1280, h / 720) * 1.0;      // 尺寸單位（以 1280×720 為準）
  const floorY = h * (table === 'full' ? 0.5 : 0.62);
  // 牆：上半淺色、下半磁磚
  const wall = ctx.createLinearGradient(0, 0, 0, floorY);
  wall.addColorStop(0, '#e6efe4'); wall.addColorStop(1, '#cfe0cf');
  ctx.fillStyle = wall; ctx.fillRect(0, 0, w, floorY);
  const tileTop = floorY - 150 * u;
  ctx.fillStyle = '#f3f6f1'; ctx.fillRect(0, tileTop, w, floorY - tileTop);
  ctx.strokeStyle = 'rgba(80,110,90,0.25)'; ctx.lineWidth = 1.5;
  const ts = 26 * u;
  ctx.beginPath();
  for (let y = tileTop; y < floorY; y += ts) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
  for (let x = 0; x < w; x += ts) { ctx.moveTo(x, tileTop); ctx.lineTo(x, floorY); }
  ctx.stroke();
  // 天花板的日光燈
  for (const fx of [0.25, 0.75]) {
    const lx = w * fx;
    box(ctx, lx - 120 * u, -6, 240 * u, 18 * u, '#fdfdf6', 3, 2.5);
    const g = ctx.createRadialGradient(lx, 0, 0, lx, 0, 300 * u);
    g.addColorStop(0, 'rgba(255,255,240,0.45)'); g.addColorStop(1, 'rgba(255,255,240,0)');
    ctx.fillStyle = g; ctx.fillRect(lx - 300 * u, 0, 600 * u, 300 * u);
  }

  // 窗戶（左邊）：窗外的大樓
  const wx = w * 0.04, wy = 40 * u, ww = 250 * u, wh = 170 * u;
  const sky = ctx.createLinearGradient(0, wy, 0, wy + wh);
  sky.addColorStop(0, '#8fd0f2'); sky.addColorStop(1, '#d8f0fb');
  box(ctx, wx, wy, ww, wh, '#8fd0f2', 2, 4);
  ctx.save(); rr(ctx, wx, wy, ww, wh, 2); ctx.clip();
  ctx.fillStyle = sky; ctx.fillRect(wx, wy, ww, wh);
  const bl = [[0.02, 0.45, 0.16], [0.2, 0.25, 0.14], [0.36, 0.55, 0.12], [0.5, 0.15, 0.17], [0.69, 0.4, 0.13], [0.84, 0.3, 0.16]];
  for (const [bx, by, bw] of bl) {
    ctx.fillStyle = '#9aa9c4'; ctx.fillRect(wx + ww * bx, wy + wh * by, ww * bw, wh);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (let yy = wy + wh * by + 8 * u; yy < wy + wh; yy += 12 * u) for (let xx = wx + ww * bx + 5 * u; xx < wx + ww * (bx + bw) - 5 * u; xx += 9 * u) ctx.fillRect(xx, yy, 4 * u, 6 * u);
  }
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh); ctx.moveTo(wx, wy + wh * 0.5); ctx.lineTo(wx + ww, wy + wh * 0.5); ctx.stroke();
  // 百葉窗拉起來一半
  ctx.fillStyle = '#f2ead6';
  for (let k = 0; k < 5; k++) { rr(ctx, wx - 6 * u, wy - 4 * u + k * 9 * u, ww + 12 * u, 7 * u, 2); ctx.fill(); ctx.lineWidth = 1.5; ctx.stroke(); }

  // 時鐘
  const cx = w * 0.5, cy = 62 * u, cr = 40 * u;
  ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.lineWidth = 2;
  for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * cr * 0.78, cy + Math.sin(a) * cr * 0.78); ctx.lineTo(cx + Math.cos(a) * cr * 0.9, cy + Math.sin(a) * cr * 0.9); ctx.stroke(); }
  const [hh, mm] = clock;
  const ha = ((hh % 12) + mm / 60) / 12 * Math.PI * 2 - Math.PI / 2, ma = mm / 60 * Math.PI * 2 - Math.PI / 2;
  ctx.lineCap = 'round';
  ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(ha) * cr * 0.5, cy + Math.sin(ha) * cr * 0.5); ctx.stroke();
  ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(ma) * cr * 0.75, cy + Math.sin(ma) * cr * 0.75); ctx.stroke();
  ctx.fillStyle = '#e23a2c'; ctx.beginPath(); ctx.arc(cx, cy, 4 * u, 0, Math.PI * 2); ctx.fill();

  // 公告欄（軟木板＋便利貼）
  const nx = w * 0.62, ny = 34 * u, nw = 230 * u, nh = 150 * u;
  box(ctx, nx, ny, nw, nh, '#c99a62', 4, 4);
  ctx.fillStyle = 'rgba(120,80,40,0.25)';
  for (let k = 0; k < 60; k++) ctx.fillRect(nx + ((k * 53) % nw), ny + ((k * 31) % nh), 2, 2);
  const notes = [
    [0.06, 0.08, 0.5, 0.42, '#fff8a8', ['茶水間公約', '杯子自己洗！']],
    [0.6, 0.1, 0.34, 0.36, '#ffc4d8', ['誰的便當', '放了三天？']],
    [0.08, 0.56, 0.4, 0.36, '#c8f0ff', ['本月', '加班之星 ★']],
    [0.54, 0.55, 0.4, 0.38, '#d6ffc2', ['請勿在', '此打牌']],
  ];
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  notes.forEach(([x, y, ww2, hh2, c, lines], i) => {
    const px = nx + nw * x, py = ny + nh * y, pw = nw * ww2, ph = nh * hh2;
    ctx.save(); ctx.translate(px + pw / 2, py + ph / 2); ctx.rotate((i % 2 ? 1 : -1) * 0.05);
    ctx.fillStyle = c; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.fillRect(-pw / 2, -ph / 2, pw, ph); ctx.strokeRect(-pw / 2, -ph / 2, pw, ph);
    ctx.fillStyle = INK; ctx.font = `900 ${Math.round(13 * u)}px system-ui, "PingFang TC", "Noto Sans TC", sans-serif`;
    lines.forEach((t, k) => ctx.fillText(t, 0, (k - (lines.length - 1) / 2) * 16 * u, pw - 6));
    ctx.fillStyle = '#e23a2c'; ctx.beginPath(); ctx.arc(0, -ph / 2 + 4, 4 * u, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  });
  // 「請勿在此打牌」被打一個大叉叉（大家照打）
  ctx.strokeStyle = 'rgba(226,58,44,0.8)'; ctx.lineWidth = 4;
  const qx = nx + nw * 0.54, qy = ny + nh * 0.55;
  ctx.beginPath(); ctx.moveTo(qx + 4, qy + 4); ctx.lineTo(qx + nw * 0.38, qy + nh * 0.36); ctx.moveTo(qx + nw * 0.38, qy + 4); ctx.lineTo(qx + 4, qy + nh * 0.36); ctx.stroke();

  // 後面的流理台：櫃子＋檯面
  const ctrTop = floorY - 120 * u;
  box(ctx, -10, ctrTop + 14 * u, w + 20, floorY - ctrTop, '#9fb7c9', 0, 4);
  ctx.strokeStyle = 'rgba(27,26,31,0.6)'; ctx.lineWidth = 2;
  for (let x = 40 * u; x < w; x += 140 * u) { ctx.strokeRect(x, ctrTop + 30 * u, 120 * u, floorY - ctrTop - 40 * u); ctx.fillStyle = '#e8eef3'; ctx.fillRect(x + 54 * u, ctrTop + 40 * u, 12 * u, 4 * u); }
  box(ctx, -10, ctrTop, w + 20, 16 * u, '#e9e4da', 0, 3);

  // 檯面上的東西（左到右）：咖啡機、馬克杯、熱水壺、微波爐、餅乾罐
  const base = ctrTop;
  // 咖啡機
  const kx = w * 0.18;
  box(ctx, kx, base - 120 * u, 90 * u, 120 * u, '#3b3f4a', 6);
  box(ctx, kx + 12 * u, base - 108 * u, 66 * u, 30 * u, '#20232b', 3, 2);
  ctx.fillStyle = '#5fe3ff'; ctx.font = `${Math.round(14 * u)}px Bangers, Impact, sans-serif`; ctx.fillText('COFFEE', kx + 45 * u, base - 93 * u);
  box(ctx, kx + 30 * u, base - 50 * u, 30 * u, 34 * u, '#fbf1d8', 3, 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2;
  for (const dx of [-6, 4]) { ctx.beginPath(); ctx.moveTo(kx + 45 * u + dx * u, base - 60 * u); ctx.quadraticCurveTo(kx + 52 * u + dx * u, base - 72 * u, kx + 44 * u + dx * u, base - 84 * u); ctx.stroke(); }
  // 馬克杯一排（每個都有字）
  const mugs = [['#e23a2c', '加班'], ['#ffcf33', '摸魚'], ['#2fb3d9', '不加'], ['#3fa34d', '佛系']];
  mugs.forEach(([c, t], i) => {
    const mx = kx + 110 * u + i * 40 * u;
    box(ctx, mx, base - 34 * u, 30 * u, 34 * u, c, 3, 2.5);
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(mx + 32 * u, base - 18 * u, 7 * u, -1.2, 1.2); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = `900 ${Math.round(10 * u)}px system-ui, "PingFang TC", sans-serif`; ctx.fillText(t, mx + 15 * u, base - 16 * u);
  });
  // 微波爐
  const mx = w * 0.42;
  box(ctx, mx, base - 80 * u, 140 * u, 80 * u, '#d7dbe2', 6);
  box(ctx, mx + 10 * u, base - 70 * u, 90 * u, 60 * u, '#2b3040', 4, 2);
  ctx.fillStyle = 'rgba(255,214,107,0.6)'; ctx.fillRect(mx + 16 * u, base - 64 * u, 78 * u, 48 * u);
  ctx.fillStyle = '#c0583a'; rr(ctx, mx + 34 * u, base - 30 * u, 40 * u, 12 * u, 4); ctx.fill();   // 裡面在熱便當
  ctx.fillStyle = '#20232b'; ctx.fillRect(mx + 108 * u, base - 70 * u, 24 * u, 14 * u);
  ctx.fillStyle = '#7dff8a'; ctx.font = `${Math.round(11 * u)}px monospace`; ctx.fillText('0:42', mx + 120 * u, base - 63 * u);
  // 飲水機（右邊地上）
  const dx0 = w * 0.8;
  box(ctx, dx0, floorY - 170 * u, 70 * u, 170 * u, '#eef2f6', 6);
  ctx.fillStyle = 'rgba(80,170,230,0.55)'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  rr(ctx, dx0 + 10 * u, floorY - 240 * u, 50 * u, 74 * u, 12); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e23a2c'; ctx.fillRect(dx0 + 14 * u, floorY - 140 * u, 12 * u, 10 * u);
  ctx.fillStyle = '#2fb3d9'; ctx.fillRect(dx0 + 44 * u, floorY - 140 * u, 12 * u, 10 * u);
  // 冰箱（最右邊）
  const fx0 = w * 0.89;
  box(ctx, fx0, floorY - 300 * u, 130 * u, 300 * u, '#f6f6f2', 8);
  ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(fx0, floorY - 190 * u); ctx.lineTo(fx0 + 130 * u, floorY - 190 * u); ctx.stroke();
  ctx.fillStyle = '#9aa3b5'; ctx.fillRect(fx0 + 14 * u, floorY - 260 * u, 6 * u, 50 * u); ctx.fillRect(fx0 + 14 * u, floorY - 170 * u, 6 * u, 60 * u);
  [['#fff8a8', '布丁是我的'], ['#ffc4d8', '請勿偷喝']].forEach(([c, t], i) => {
    ctx.save(); ctx.translate(fx0 + 70 * u, floorY - (250 - i * 100) * u); ctx.rotate(i ? 0.06 : -0.05);
    ctx.fillStyle = c; ctx.fillRect(-36 * u, -16 * u, 72 * u, 32 * u); ctx.lineWidth = 1.5; ctx.strokeRect(-36 * u, -16 * u, 72 * u, 32 * u);
    ctx.fillStyle = INK; ctx.font = `900 ${Math.round(11 * u)}px system-ui, "PingFang TC", sans-serif`; ctx.fillText(t, 0, 0, 66 * u);
    ctx.restore();
  });
  // 盆栽（窗邊）
  const px0 = w * 0.02;
  box(ctx, px0 + 20 * u, floorY - 60 * u, 50 * u, 60 * u, '#c0583a', 4);
  ctx.fillStyle = '#3fa34d'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  for (const [ox, oy, r] of [[45, -90, 26], [25, -72, 18], [68, -74, 20], [46, -118, 18]]) { ctx.beginPath(); ctx.ellipse(px0 + ox * u, floorY + oy * u, r * u * 0.7, r * u, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }

  // 地板
  ctx.fillStyle = '#b9a88c'; ctx.fillRect(0, floorY, w, h - floorY);
  ctx.strokeStyle = 'rgba(80,60,30,0.2)'; ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let y = floorY + 20 * u; y < h; y += 34 * u) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
  ctx.stroke();
  ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, floorY); ctx.lineTo(w, floorY); ctx.stroke();

  if (table === 'full') drawTableTop(ctx, w, h, floorY - 10 * u, u);
  // 整體暖色光
  const lg = ctx.createRadialGradient(w / 2, h * 0.55, 0, w / 2, h * 0.55, Math.max(w, h) * 0.7);
  lg.addColorStop(0, 'rgba(255,240,200,0.12)'); lg.addColorStop(1, 'rgba(20,20,40,0.28)');
  ctx.fillStyle = lg; ctx.fillRect(0, 0, w, h);
}

// 前面的大桌子（茶水間的長桌，淺色木紋），桌上放零食、紙杯、便利貼
function drawTableTop(ctx, w, h, top, u) {
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.moveTo(w * 0.06, top + 14 * u); ctx.lineTo(w * 0.94, top + 14 * u); ctx.lineTo(w + 40, h); ctx.lineTo(-40, h); ctx.closePath(); ctx.fill();
  const g = ctx.createLinearGradient(0, top, 0, h);
  g.addColorStop(0, '#e0b67c'); g.addColorStop(1, '#c48e52');
  ctx.fillStyle = g; ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(w * 0.08, top); ctx.lineTo(w * 0.92, top); ctx.lineTo(w + 30, h + 10); ctx.lineTo(-30, h + 10); ctx.closePath(); ctx.fill(); ctx.stroke();
  // 木紋
  ctx.strokeStyle = 'rgba(120,70,25,0.22)'; ctx.lineWidth = 2;
  for (let k = 0; k < 14; k++) {
    const t = k / 14, y = top + (h - top) * t;
    const x0 = w * 0.08 * (1 - t) - 30 * t, x1 = w * 0.92 + (w * 0.08 + 30) * t;
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.bezierCurveTo(x0 + (x1 - x0) * 0.3, y - 4, x0 + (x1 - x0) * 0.6, y + 5, x1, y); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.moveTo(w * 0.1, top + 4); ctx.lineTo(w * 0.5, top + 4); ctx.lineTo(w * 0.36, h); ctx.lineTo(w * 0.04, h); ctx.closePath(); ctx.fill();
  // 桌上的小東西（只放在邊邊，不擋中間的骰盅）
  const cup = (x, y, s) => {
    ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(x - 14 * s, y - 30 * s); ctx.lineTo(x + 14 * s, y - 30 * s); ctx.lineTo(x + 10 * s, y); ctx.lineTo(x - 10 * s, y); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#8a5a33'; ctx.beginPath(); ctx.ellipse(x, y - 30 * s, 14 * s, 4 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e23a2c'; ctx.fillRect(x - 11 * s, y - 20 * s, 22 * s, 6 * s);
  };
  const snack = (x, y, s, c, t, a) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    ctx.fillStyle = c; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(-28 * s, -20 * s); ctx.lineTo(28 * s, -20 * s); ctx.lineTo(24 * s, 20 * s); ctx.lineTo(-24 * s, 20 * s); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = `900 ${Math.round(12 * s)}px system-ui, "PingFang TC", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(t, 0, 0, 46 * s);
    ctx.restore();
  };
  const s = u * 1.2;
  cup(w * 0.13, top + 70 * u, s);
  cup(w * 0.88, top + 60 * u, s);
  snack(w * 0.2, top + 50 * u, s, '#f5891f', '洋芋片', -0.2);
  snack(w * 0.8, top + 84 * u, s, '#7d4fb5', '軟糖', 0.25);
  // 便利貼＋原子筆
  ctx.save(); ctx.translate(w * 0.06, top + 150 * u); ctx.rotate(-0.15);
  ctx.fillStyle = '#fff8a8'; ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.fillRect(0, 0, 60 * u, 60 * u); ctx.strokeRect(0, 0, 60 * u, 60 * u);
  ctx.fillStyle = INK; ctx.font = `900 ${Math.round(11 * u)}px system-ui, "PingFang TC", sans-serif`; ctx.textAlign = 'left';
  ctx.fillText('欠：', 6 * u, 14 * u); ctx.fillText('咖啡 ×3', 6 * u, 32 * u);
  ctx.restore();
}

// 大會議室：白板（週會議程、往下掉的業績圖、「誰是抓耙子？」）、投影幕、時鐘、門牌、長會議桌
export function drawMeeting(ctx, w, h, { clock = [10, 0] } = {}) {
  const u = Math.min(w / 1280, h / 720);
  const floorY = h * 0.56;
  const wall = ctx.createLinearGradient(0, 0, 0, floorY);
  wall.addColorStop(0, '#5b6584'); wall.addColorStop(1, '#46506c');
  ctx.fillStyle = wall; ctx.fillRect(0, 0, w, floorY);
  // 木作牆板
  ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 2;
  for (let x = 0; x < w; x += 90 * u) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, floorY); ctx.stroke(); }
  // 白板
  const bx = w * 0.06, by = 30 * u, bw = w * 0.42, bh = floorY - 70 * u;
  box(ctx, bx - 8 * u, by - 8 * u, bw + 16 * u, bh + 16 * u, '#c9ced8', 6, 4);
  box(ctx, bx, by, bw, bh, '#fbfdff', 3, 3);
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  const pen = (c, sz) => { ctx.fillStyle = c; ctx.font = `900 ${Math.round(sz * u)}px "Comic Sans MS", system-ui, "PingFang TC", "Noto Sans TC", sans-serif`; };
  pen('#2a5db0', 26); ctx.fillText('週會議程', bx + 18 * u, by + 14 * u);
  pen('#1b1a1f', 17);
  ['1. 上週業績檢討', '2. 誰又在摸魚？', '3. 尾牙要不要辦', '4. ？？？'].forEach((t, i) => ctx.fillText(t, bx + 22 * u, by + 54 * u + i * 26 * u));
  // 一路往下掉的業績圖
  const gx = bx + bw * 0.58, gy = by + 30 * u, gw = bw * 0.36, gh = bh * 0.5;
  ctx.strokeStyle = '#1b1a1f'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx, gy + gh); ctx.lineTo(gx + gw, gy + gh); ctx.stroke();
  ctx.strokeStyle = '#e23a2c'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(gx + 6 * u, gy + gh * 0.2); ctx.lineTo(gx + gw * 0.3, gy + gh * 0.35); ctx.lineTo(gx + gw * 0.45, gy + gh * 0.28); ctx.lineTo(gx + gw * 0.7, gy + gh * 0.7); ctx.lineTo(gx + gw * 0.95, gy + gh * 0.92); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(gx + gw * 0.95, gy + gh * 0.92); ctx.lineTo(gx + gw * 0.84, gy + gh * 0.9); ctx.moveTo(gx + gw * 0.95, gy + gh * 0.92); ctx.lineTo(gx + gw * 0.92, gy + gh * 0.8); ctx.stroke();
  // 圈起來的「誰是抓耙子？」
  pen('#e23a2c', 24);
  const qx = bx + bw * 0.5, qy = by + bh * 0.72;
  ctx.textAlign = 'center'; ctx.fillText('誰是抓耙子？', qx, qy);
  ctx.strokeStyle = '#e23a2c'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(qx, qy + 14 * u, 110 * u, 26 * u, -0.05, 0, Math.PI * 2); ctx.stroke();
  // 白板筆槽
  box(ctx, bx + bw * 0.2, by + bh + 2 * u, bw * 0.6, 10 * u, '#9aa3b5', 2, 2);
  [['#e23a2c', 0.3], ['#2a5db0', 0.4], ['#1b1a1f', 0.5]].forEach(([c, t]) => box(ctx, bx + bw * t, by + bh - 4 * u, 30 * u, 8 * u, c, 3, 1.5));
  // 投影幕＋投影片
  const sx = w * 0.56, sw = w * 0.3, sy = 26 * u, sh = floorY * 0.62;
  box(ctx, sx - 10 * u, sy - 14 * u, sw + 20 * u, 14 * u, '#2b303c', 3, 3);
  box(ctx, sx, sy, sw, sh, '#f2f4f8', 0, 3);
  const glow = ctx.createRadialGradient(sx + sw / 2, sy + sh / 2, 0, sx + sw / 2, sy + sh / 2, sw * 0.7);
  glow.addColorStop(0, 'rgba(255,255,240,0.6)'); glow.addColorStop(1, 'rgba(255,255,240,0)');
  ctx.fillStyle = glow; ctx.fillRect(sx, sy, sw, sh);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  pen('#1b1a1f', 22); ctx.fillText('Q4 KPI 檢討', sx + sw / 2, sy + 24 * u);
  const pcx = sx + sw * 0.32, pcy = sy + sh * 0.6, pr = Math.min(sw, sh) * 0.24;
  [['#e23a2c', 0, 4.4], ['#ffcf33', 4.4, 5.6], ['#2fb3d9', 5.6, Math.PI * 2]].forEach(([c, a0, a1]) => {
    ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(pcx, pcy); ctx.arc(pcx, pcy, pr, a0, a1); ctx.closePath(); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
  });
  pen('#1b1a1f', 13); ctx.textAlign = 'left';
  [['#e23a2c', '開會'], ['#ffcf33', '摸魚'], ['#2fb3d9', '真的在做事']].forEach(([c, t], i) => {
    ctx.fillStyle = c; ctx.fillRect(sx + sw * 0.62, pcy - 30 * u + i * 24 * u, 12 * u, 12 * u);
    ctx.fillStyle = INK; ctx.fillText(t, sx + sw * 0.62 + 18 * u, pcy - 24 * u + i * 24 * u);
  });
  // 時鐘＋門牌
  const cx = w * 0.93, cy = 64 * u, cr = 34 * u;
  ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  const [hh, mm] = clock;
  const ha = ((hh % 12) + mm / 60) / 12 * Math.PI * 2 - Math.PI / 2, ma = mm / 60 * Math.PI * 2 - Math.PI / 2;
  ctx.lineCap = 'round'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(ha) * cr * 0.5, cy + Math.sin(ha) * cr * 0.5); ctx.stroke();
  ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(ma) * cr * 0.75, cy + Math.sin(ma) * cr * 0.75); ctx.stroke();
  box(ctx, w * 0.885, 120 * u, 110 * u, 44 * u, '#1d2029', 4, 3);
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffcf33'; ctx.font = `900 ${Math.round(13 * u)}px system-ui, "PingFang TC", sans-serif`;
  ctx.fillText('10F 大會議室', w * 0.885 + 55 * u, 134 * u);
  ctx.fillStyle = '#ff6b5a'; ctx.fillText('● 使用中', w * 0.885 + 55 * u, 152 * u);
  // 地毯
  ctx.fillStyle = '#3a4058'; ctx.fillRect(0, floorY, w, h - floorY);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let y = floorY + 8 * u; y < h; y += 16 * u) ctx.fillRect(0, y, w, 4 * u);
  ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, floorY); ctx.lineTo(w, floorY); ctx.stroke();
  // 長會議桌（深色木頭），桌上有筆電、筆記本、咖啡
  const top = floorY + 30 * u;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.moveTo(w * 0.1, top + 16 * u); ctx.lineTo(w * 0.9, top + 16 * u); ctx.lineTo(w + 40, h); ctx.lineTo(-40, h); ctx.closePath(); ctx.fill();
  const g = ctx.createLinearGradient(0, top, 0, h);
  g.addColorStop(0, '#8a5a33'); g.addColorStop(1, '#5e3a1f');
  ctx.fillStyle = g; ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(w * 0.12, top); ctx.lineTo(w * 0.88, top); ctx.lineTo(w + 30, h + 10); ctx.lineTo(-30, h + 10); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath(); ctx.moveTo(w * 0.14, top + 4); ctx.lineTo(w * 0.5, top + 4); ctx.lineTo(w * 0.38, h); ctx.lineTo(w * 0.06, h); ctx.closePath(); ctx.fill();
  const laptop = (x, y, s) => {
    ctx.fillStyle = '#c9ced8'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(x - 34 * s, y); ctx.lineTo(x + 34 * s, y); ctx.lineTo(x + 40 * s, y + 12 * s); ctx.lineTo(x - 40 * s, y + 12 * s); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2b303c'; ctx.beginPath(); ctx.moveTo(x - 32 * s, y); ctx.lineTo(x - 28 * s, y - 40 * s); ctx.lineTo(x + 28 * s, y - 40 * s); ctx.lineTo(x + 32 * s, y); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(127,212,255,0.5)'; ctx.fillRect(x - 24 * s, y - 35 * s, 48 * s, 28 * s);
  };
  laptop(w * 0.16, top + 64 * u, u * 1.3);
  laptop(w * 0.85, top + 70 * u, u * 1.3);
  const mug = (x, y, c) => { box(ctx, x, y, 26 * u, 30 * u, c, 3, 2.5); ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x + 28 * u, y + 15 * u, 6 * u, -1.2, 1.2); ctx.stroke(); };
  mug(w * 0.25, top + 40 * u, '#fbf1d8');
  mug(w * 0.74, top + 34 * u, '#e23a2c');
  // 會議桌上方的吊燈光
  const lg = ctx.createRadialGradient(w / 2, h * 0.5, 0, w / 2, h * 0.5, Math.max(w, h) * 0.65);
  lg.addColorStop(0, 'rgba(255,230,160,0.18)'); lg.addColorStop(1, 'rgba(10,10,30,0.35)');
  ctx.fillStyle = lg; ctx.fillRect(0, 0, w, h);
}

// 在 stage（牌桌那一層 DOM）最底下放一張畫布當背景
// opts.when：場地是這個 id 時才畫（預設茶水間）；opts.scene：'pantry' | 'meeting'
export function venueBackdrop(stage, opts = {}) {
  const when = opts.when || 'pantry';
  const paint = opts.scene === 'meeting' ? drawMeeting : drawPantry;
  let cv = stage.querySelector(':scope > canvas.venue-bg');
  if (!cv) {
    cv = document.createElement('canvas');
    cv.className = 'venue-bg';
    stage.prepend(cv);
  }
  let venue = when;
  const draw = () => {
    const on = venue === when;
    document.body.classList.toggle('venue-' + (opts.scene || 'pantry'), on);
    cv.style.display = on ? '' : 'none';
    if (!on) return;
    const r = stage.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paint(ctx, r.width, r.height, opts);
  };
  window.addEventListener('resize', draw);
  return {
    set(v) { venue = v; draw(); },
    redraw: draw,
  };
}
