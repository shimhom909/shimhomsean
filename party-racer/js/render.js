// 繪圖：車子造型、選車展示台、起終點拱門。主機畫面與手機共用。

export const INK = '#1d1c22';   // 海報風格的黑墨線

// ── 顏色工具 ──
function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const v = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
export function shade(hex, amt) {
  // amt > 0 變亮、< 0 變暗
  const [r, g, b] = hexToRgb(hex);
  const f = (c) => Math.round(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}
export function isLight(hex) {
  const [r, g, b] = hexToRgb(hex);
  return r * 0.299 + g * 0.587 + b * 0.114 > 160;
}

function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// 駕駛的頭像（開放式座艙）：不管車子往哪開都保持正的
function driverFace(ctx, x, r, face) {
  ctx.save();
  ctx.translate(x, 0);
  const m = ctx.getTransform();
  // 非等比縮放時把頭像拉回圓形
  const sx = Math.hypot(m.a, m.b), sy = Math.hypot(m.c, m.d);
  ctx.rotate(-Math.atan2(m.b, m.a));
  if (sx && sy) ctx.scale(1, sx / sy);
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  if (face && face.complete && face.naturalWidth) {
    ctx.save();
    ctx.clip();
    ctx.drawImage(face, -r * 1.12, -r * 1.12, r * 2.24, r * 2.24);
    ctx.restore();
  }
  ctx.lineWidth = r * 0.3;
  ctx.strokeStyle = INK;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

// ── 方程式賽車（四款車共用同一個車身，換空力套件、輪胎、塗裝） ─────────
// 比照實際 F1 的比例：全長約 5.6 m、寬 2.0 m、軸距 3.6 m，前胎 305 mm、後胎 405 mm 寬，
// 18 吋輪框（胎徑 720 mm），前翼全寬、尾翼比車身窄、Halo 頭部保護環、側箱進氣口、可變尾翼（DRS）。
// 下面的座標以「公寸」（0.1 m）為單位、車頭朝 +x，畫的時候再縮放成遊戲世界的大小。
const CARBON = '#34343c';
const FLOOR = '#4a4a54';
const TYRE = '#1c1c21';
const COMPOUND = { soft: '#e23a2c', medium: '#ffcf33', hard: '#f4f1e8', inter: '#3fa34d' };

// len、wid：遊戲世界裡的長寬　fw／rw：前翼／尾翼弦長　fwEl：前翼片數　pod：側箱寬
// tyreF／tyreR：前後胎寬（公寸）　compound：輪胎配方（胎壁色線）　livery：塗裝樣式
export const F1_SPECS = {
  // 均衡型：標準下壓力、中性胎
  balanced: { len: 40, wid: 16.5, compound: 'medium', fw: 3.6, fwEl: 2, rw: 4.2, rwSpan: 5.4, pod: 7.4, tyreF: 3.05, tyreR: 4.05, livery: 'center' },
  // 極速型：低阻力套件（薄前翼、小尾翼）、軟胎
  speed: { len: 42, wid: 16, compound: 'soft', fw: 2.6, fwEl: 1, rw: 2.8, rwSpan: 5, pod: 7.0, tyreF: 3.05, tyreR: 4.05, livery: 'arrow' },
  // 操控型：高下壓力的街道賽套件（大前翼、多片翼）、硬胎
  agile: { len: 38, wid: 16.5, compound: 'hard', fw: 4.6, fwEl: 3, rw: 5.4, rwSpan: 5.6, pod: 7.2, tyreF: 3.05, tyreR: 4.05, livery: 'twin' },
  // 重量型：加寬車身＋大號輪胎（半雨胎）
  heavy: { len: 41, wid: 18.5, compound: 'inter', fw: 3.8, fwEl: 2, rw: 4.6, rwSpan: 5.8, pod: 8.6, tyreF: 3.7, tyreR: 4.7, livery: 'band' },
};

// 遊戲世界裡的大小（車頭朝 +x）：給影子、胎痕、展示台用
export const CAR_SIZE = Object.fromEntries(Object.entries(F1_SPECS).map(([k, v]) => [k, { l: v.len, w: v.wid }]));

function poly(ctx, pts, mirror = false) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (mirror) for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(pts[i][0], -pts[i][1]);
  ctx.closePath();
}

function tyre(ctx, x, y, w, compound, side, lw) {
  const L = 7.2;
  ctx.fillStyle = TYRE;
  rrect(ctx, x - L / 2, y - w / 2, L, w, 1.3); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = lw * 0.6;
  ctx.beginPath(); ctx.moveTo(x - L / 2 + 1.2, y); ctx.lineTo(x + L / 2 - 1.2, y); ctx.stroke();
  // 外側胎壁的配方色線
  ctx.fillStyle = COMPOUND[compound];
  ctx.fillRect(x - L / 2 + 1.2, side > 0 ? y + w / 2 - 0.95 : y - w / 2 + 0.3, L - 2.4, 0.65);
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;
}

export function drawCar(ctx, shape, color, fx = {}) {
  const sp = F1_SPECS[shape] || F1_SPECS.balanced;
  const extra = sp.tyreF - 3.05;                  // 大號輪胎讓整台車變寬
  const halfW = 10 + extra;
  const sx = sp.len / 58.5;                       // 前翼尖到尾燈約 58.5 公寸
  const sy = sp.wid / 2 / halfW;
  const dark = shade(color, -0.4);
  const light = shade(color, 0.45);
  const accent = isLight(color) ? INK : '#fbf1d8';
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 氮氣：中央排氣管噴火
  if (fx.boost) {
    const big = fx.boost > 1 ? 2.1 : 1;           // 道具「渦輪」的火更大
    const fl = (9 + Math.random() * 8) * big;
    const gx = -sp.len / 2 + 1;
    const grad = ctx.createLinearGradient(gx, 0, gx - fl, 0);
    grad.addColorStop(0, 'rgba(120,200,255,0.95)');
    grad.addColorStop(0.4, 'rgba(255,200,60,0.9)');
    grad.addColorStop(1, 'rgba(255,80,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.moveTo(gx, -2.2 * big); ctx.lineTo(gx - fl, 0); ctx.lineTo(gx, 2.2 * big); ctx.fill();
  }

  ctx.scale(sx, sy);
  const LW = 1.2 / ((sx + sy) / 2);              // 墨線粗細（世界單位約 1.2）
  ctx.lineWidth = LW;
  ctx.strokeStyle = INK;

  const fa = 18.5, ra = -17.5;                    // 前、後軸（軸距 36 公寸）
  const fy = halfW - sp.tyreF / 2, ry = halfW - sp.tyreR / 2;

  // 影子：照著車子的輪廓（同一條路徑一次填滿，重疊處不會更黑）
  ctx.save();
  {
    // 影子固定往畫面右下偏（車子轉向時影子方向不變）
    const m = ctx.getTransform();
    const th = Math.atan2(m.b, m.a);
    const ox = 2.2 * Math.cos(th) + 2.8 * Math.sin(th), oy = -2.2 * Math.sin(th) + 2.8 * Math.cos(th);
    ctx.translate(ox / sx, oy / sy);
  }
  ctx.beginPath();
  for (const [x, y, w] of [[fa, -fy, sp.tyreF], [fa, fy, sp.tyreF], [ra, -ry, sp.tyreR], [ra, ry, sp.tyreR]]) ctx.rect(x - 3.6, y - w / 2, 7.2, w);
  ctx.rect(29.5 - sp.fw, -halfW, sp.fw, halfW * 2);
  ctx.rect(-28, -sp.rwSpan, sp.rw + 1.5, sp.rwSpan * 2);
  ctx.moveTo(29, 0); ctx.lineTo(12, -3.4); ctx.lineTo(5, -sp.pod); ctx.lineTo(-9, -sp.pod); ctx.lineTo(-25, -1.6);
  ctx.lineTo(-25, 1.6); ctx.lineTo(-9, sp.pod); ctx.lineTo(5, sp.pod); ctx.lineTo(12, 3.4); ctx.closePath();
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fill('nonzero');
  ctx.restore();

  // 底板（碳纖維，從側箱下面露出來）＋擴散器
  ctx.fillStyle = FLOOR;
  poly(ctx, [[11, 2.6], [7, 5.6 + extra], [-12, sp.pod + 0.5], [-19, 5.4], [-24, 4.8]], true); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = LW * 0.6;
  for (const yy of [-3.6, -1.2, 1.2, 3.6]) { ctx.beginPath(); ctx.moveTo(-20.5, yy); ctx.lineTo(-24.2, yy * 1.08); ctx.stroke(); }

  // 懸吊（A 臂）
  ctx.strokeStyle = CARBON; ctx.lineWidth = LW * 1.1;
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(fa + 2.5, s * 2); ctx.lineTo(fa, s * fy); ctx.lineTo(fa - 3.5, s * 2.6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ra + 3.5, s * 3); ctx.lineTo(ra, s * ry); ctx.lineTo(ra - 2.5, s * 2.4); ctx.stroke();
  }
  ctx.strokeStyle = INK; ctx.lineWidth = LW;

  // 輪胎（露在車身外面）
  tyre(ctx, fa, -fy, sp.tyreF, sp.compound, -1, LW); tyre(ctx, fa, fy, sp.tyreF, sp.compound, 1, LW);
  tyre(ctx, ra, -ry, sp.tyreR, sp.compound, -1, LW); tyre(ctx, ra, ry, sp.tyreR, sp.compound, 1, LW);

  // 前翼：全寬的碳纖維主翼＋翼片（下壓力越大片數越多），兩側端板是車身色
  const fx0 = 29.5, fwSpan = halfW;
  ctx.fillStyle = CARBON;
  poly(ctx, [[fx0, 0.6], [fx0 - 0.8, fwSpan * 0.5], [fx0 - sp.fw * 0.5, fwSpan], [fx0 - sp.fw, fwSpan], [fx0 - sp.fw + 0.6, 0.6]], true);
  ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = LW * 0.5;
  for (let k = 1; k <= sp.fwEl; k++) {
    const t = k / (sp.fwEl + 1);
    ctx.beginPath(); ctx.moveTo(fx0 - sp.fw * t - 0.2, -fwSpan * 0.9); ctx.lineTo(fx0 - sp.fw * t + 0.2, -1.2);
    ctx.moveTo(fx0 - sp.fw * t + 0.2, 1.2); ctx.lineTo(fx0 - sp.fw * t - 0.2, fwSpan * 0.9); ctx.stroke();
  }
  ctx.strokeStyle = INK; ctx.lineWidth = LW;
  ctx.fillStyle = color;
  for (const s of [-1, 1]) { rrect(ctx, fx0 - sp.fw - 0.6, s > 0 ? fwSpan - 1 : -fwSpan, sp.fw + 0.5, 1, 0.3); ctx.fill(); ctx.stroke(); }

  // 尾翼：比車身窄，碳纖維主翼＋車身色的 DRS 翼片，兩側端板
  const rx0 = -28, rs = sp.rwSpan;
  ctx.fillStyle = CARBON;
  rrect(ctx, rx0, -rs, sp.rw, rs * 2, 0.6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = color;
  rrect(ctx, rx0 + sp.rw * 0.52, -rs + 0.6, sp.rw * 0.4, rs * 2 - 1.2, 0.4); ctx.fill();
  for (const s of [-1, 1]) { rrect(ctx, rx0 - 0.3, s > 0 ? rs - 0.6 : -rs - 0.6, sp.rw + 1.8, 1.2, 0.3); ctx.fill(); ctx.stroke(); }

  // 側箱：前面是進氣口，往後收成「可樂瓶」
  const P = sp.pod;
  for (const s of [-1, 1]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(7, s * 3.6);
    ctx.quadraticCurveTo(6.4, s * (P + 0.2), 4.5, s * (P + 0.3));
    ctx.quadraticCurveTo(-4, s * (P + 0.5), -9, s * (P - 0.9));
    ctx.quadraticCurveTo(-14, s * (P - 3.2), -20, s * 2.6);
    ctx.lineTo(-20, s * 1.6);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK;                                   // 進氣口
    rrect(ctx, 4.4, s > 0 ? P - 2.6 : -P + 0.4, 1.5, 2.2, 0.5); ctx.fill();
  }

  // 車鼻＋單體殼＋引擎蓋
  ctx.fillStyle = color;
  poly(ctx, [[29.2, 0.95], [25, 1.7], [18.5, 2.6], [12, 3.4], [5, 4.1], [-4, 4.3], [-11, 3.7], [-18, 2.7], [-23.5, 1.6], [-25.5, 1]], true);
  ctx.fill(); ctx.stroke();
  // 車身頂部的受光
  ctx.fillStyle = light;
  ctx.globalAlpha = 0.55;
  poly(ctx, [[27.5, 0.35], [14, 1.0], [5, 1.3], [-8, 1.4], [-20, 0.8]], true); ctx.fill();
  ctx.globalAlpha = 1;

  // 塗裝（四款不一樣）
  ctx.fillStyle = accent;
  if (sp.livery === 'center') {
    poly(ctx, [[28.6, 0.35], [6, 0.75], [6, -0.75], [28.6, -0.35]]); ctx.fill();
    poly(ctx, [[-9, 0.6], [-24, 0.4], [-24, -0.4], [-9, -0.6]]); ctx.fill();
  } else if (sp.livery === 'arrow') {
    for (const s of [-1, 1]) {
      poly(ctx, [[3, s * 4.2], [-3, s * (P - 0.6)], [-6, s * (P - 0.6)], [0, s * 4.2]]); ctx.fill();
      poly(ctx, [[-4.5, s * 4], [-10, s * (P - 1.6)], [-12.5, s * (P - 2.2)], [-7.5, s * 3.8]]); ctx.fill();
    }
    poly(ctx, [[28.8, 0], [21, 1.3], [21, -1.3]]); ctx.fill();
  } else if (sp.livery === 'twin') {
    for (const s of [-1, 1]) { poly(ctx, [[27.5, s * 0.5], [-22, s * 1.0], [-22, s * 0.45], [27.5, s * 0.15]]); ctx.fill(); }
  } else {
    ctx.fillStyle = dark;
    for (const s of [-1, 1]) { poly(ctx, [[1, s * 3.6], [0, s * (P + 0.1)], [-5, s * P], [-4, s * 3.7]]); ctx.fill(); }
    ctx.fillStyle = accent;
    ctx.fillRect(10, -0.65, 15, 1.3);
  }

  // 後視鏡
  for (const s of [-1, 1]) {
    ctx.strokeStyle = CARBON; ctx.lineWidth = LW * 0.8;
    ctx.beginPath(); ctx.moveTo(4, s * 3.4); ctx.lineTo(3.8, s * 5.4); ctx.stroke();
    ctx.fillStyle = color; ctx.strokeStyle = INK;
    ctx.beginPath(); ctx.ellipse(3.6, s * 6, 0.9, 1.1, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.lineWidth = LW;

  // 座艙開口
  ctx.fillStyle = '#15151a';
  rrect(ctx, -6.5, -2.6, 10.5, 5.2, 2.2); ctx.fill();
  // 駕駛（頭盔上是角色的臉）
  driverFace(ctx, -1.8, 2.6, fx.face);
  // 引擎進氣口（駕駛頭後面）
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.ellipse(-8.2, 0, 1.3, 1.6, 0, 0, Math.PI * 2); ctx.fill();
  // Halo：前面一根中柱，繞著頭一圈，後端接在車身上
  const halo = () => {
    ctx.beginPath(); ctx.moveTo(6.8, 0); ctx.lineTo(2.8, 0);
    ctx.moveTo(-6.6, -2.7); ctx.bezierCurveTo(-3, -3.8, 3, -3.6, 2.8, 0); ctx.bezierCurveTo(3, 3.6, -3, 3.8, -6.6, 2.7);
    ctx.stroke();
  };
  ctx.strokeStyle = INK; ctx.lineWidth = LW * 1.9; halo();
  ctx.strokeStyle = '#5a5a64'; ctx.lineWidth = LW * 0.85; halo();
  ctx.strokeStyle = INK; ctx.lineWidth = LW;

  // 尾燈（雨燈）：踩煞車時亮
  ctx.fillStyle = fx.brake ? '#ff2a2a' : '#7a1c1c';
  rrect(ctx, -29, -0.9, 1.3, 1.8, 0.3); ctx.fill();
  if (fx.brake) {
    ctx.fillStyle = 'rgba(255,60,60,0.35)';
    ctx.beginPath(); ctx.arc(-29, 0, 2.8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// ── 車款展示（選車畫面、大廳）：車子停在一個圓形展示台上，稍微斜看 ──

function fitCanvas(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return null;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  return { dpr, w, h };
}

// 展示台（線稿風）：米色台面＋外圈青色網點、側面斜線陰影、粗墨線
const platformCache = new Map();
function drawPlatform(ctx, cx, cy, rx, ry, band) {
  ctx.lineJoin = 'round';
  const side = () => {
    ctx.beginPath();
    ctx.ellipse(cx, cy + band, rx, ry, 0, 0, Math.PI);
    ctx.lineTo(cx - rx, cy);
    ctx.ellipse(cx, cy, rx, ry, 0, Math.PI, 0, true);
    ctx.closePath();
  };
  const top = () => { ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); };
  // 側面：淡木色，右半邊斜線
  ctx.fillStyle = '#dcc79f';
  side(); ctx.fill();
  ctx.save();
  side(); ctx.clip();
  ctx.strokeStyle = 'rgba(27,26,31,0.6)';
  ctx.lineWidth = 1.3;
  const y0 = cy - 2, y1 = cy + ry + band + 2;
  for (let x = cx - rx * 0.25; x < cx + rx + (y1 - y0); x += 4.5) {
    ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x - (y1 - y0), y1); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  side(); ctx.stroke();
  // 台面：紙色，外圈網點越往外越大
  ctx.fillStyle = '#fbf1d8';
  top(); ctx.fill();
  ctx.save();
  top(); ctx.clip();
  ctx.fillStyle = 'rgba(47,179,217,0.6)';
  const step = Math.max(5, rx / 18);
  for (let y = cy - ry; y <= cy + ry; y += step * 0.8) {
    const row = Math.round((y - cy) / (step * 0.8));
    for (let x = cx - rx + (row % 2 ? step / 2 : 0); x <= cx + rx; x += step) {
      const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
      const t = (d - 0.58) / 0.42;
      if (t <= 0) continue;
      ctx.beginPath(); ctx.arc(x, y, step * 0.42 * Math.min(1, t), 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  top(); ctx.stroke();
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.ellipse(cx, cy, rx * 0.58, ry * 0.58, 0, 0, Math.PI * 2); ctx.stroke();
}

// 回傳 false 表示 canvas 目前看不到（所在畫面隱藏中），沒有畫
export function drawShowcase(canvas, shape, color, angle = -0.6, { platform = true, face = null } = {}) {
  const fit = fitCanvas(canvas);
  if (!fit) return false;
  const { dpr, w, h } = fit;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cx = w / 2;
  const tilt = 0.55;                                  // 斜看的壓扁比例
  // 展示台貼齊畫布底部，台面＋側面高度 = rx × (2×tilt + 0.12)
  const rx = Math.min(w * 0.46, (h - 8) / (2 * tilt + 0.14));
  const ry = rx * tilt;
  const band = rx * 0.12;
  const cy = h - 5 - band - ry;
  if (platform) {
    // 台座畫一次存起來（手機車庫每一格都在轉車子，台座不用每格重畫）
    const key = `${canvas.width}x${canvas.height}`;
    let pc = platformCache.get(key);
    if (!pc) {
      pc = document.createElement('canvas');
      pc.width = canvas.width; pc.height = canvas.height;
      const p = pc.getContext('2d');
      p.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawPlatform(p, cx, cy, rx, ry, band);
      if (platformCache.size > 24) platformCache.clear();
      platformCache.set(key, pc);
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(pc, 0, 0);
    ctx.restore();
  }
  const sz = CAR_SIZE[shape] || CAR_SIZE.balanced;
  const k = (rx * 1.25) / Math.max(sz.l, 30);
  ctx.save();
  ctx.translate(cx, cy - rx * 0.05);
  ctx.scale(k, k * tilt);
  ctx.rotate(angle);
  drawCar(ctx, shape, color, { face });
  ctx.restore();
  return true;
}

// 舊名稱保留：純俯視的小圖
export function drawCarPreview(canvas, shape, color, { angle = -Math.PI / 2, scale } = {}) {
  const fit = fitCanvas(canvas);
  if (!fit) return false;
  const { dpr, w, h } = fit;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const s = scale || (Math.min(w, h) / 46);
  ctx.setTransform(dpr * s, 0, 0, dpr * s, (w * dpr) / 2, (h * dpr) / 2);
  ctx.rotate(angle);
  drawCar(ctx, shape, color);
  return true;
}

// 賽道場景（地面、護欄、裝飾）在 scenery.js

// 起終點拱門（畫在車子上面，車子會從底下穿過）：生鏽的鋼架＋START 布條＋格子旗
export function drawGantry(ctx, track, { lift = 0, k = 1 } = {}) {
  if (lift) return drawGantryRaised(ctx, track, lift, k);
  const p0 = track.pts[0];
  const ang = Math.atan2(track.ty[0], track.tx[0]);
  const span = track.half + track.runoff + 4;
  const metal = '#8a7766', metalLight = '#b4a08a';
  ctx.save();
  ctx.translate(p0.x + track.tx[0] * 16, p0.y + track.ty[0] * 16);
  ctx.rotate(ang);
  ctx.lineJoin = 'round';

  // 地上的影子（斜線）
  if (!k || k === 1) {
    ctx.save();
    ctx.translate(12, 14);
    ctx.fillStyle = 'rgba(29,28,34,0.25)';
    ctx.fillRect(-12, -span, 24, span * 2);
    ctx.restore();
  }

  // 兩根鋼梁＋之字形支架
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  for (const x of [-11, 7]) {
    ctx.fillStyle = metal;
    ctx.fillRect(x, -span, 4, span * 2); ctx.strokeRect(x, -span, 4, span * 2);
    ctx.fillStyle = metalLight;
    ctx.fillRect(x + 0.8, -span + 2, 1.2, span * 2 - 4);
  }
  ctx.strokeStyle = metal;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let y = -span, k = 0; y < span; y += 12, k++) { ctx.moveTo(-8, y); ctx.lineTo(8, y + 12); ctx.moveTo(8, y); ctx.lineTo(-8, y + 12); }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(29,28,34,0.6)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  // 鏽斑
  ctx.fillStyle = 'rgba(150,70,30,0.6)';
  for (let k = 0; k < 14; k++) {
    const y = -span + ((k * 37) % (span * 2)), x = k % 2 ? -10 : 8;
    ctx.beginPath(); ctx.ellipse(x + 1, y, 1.8, 3, 0, 0, Math.PI * 2); ctx.fill();
  }
  // 兩端的柱子
  ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  for (const y of [-span, span]) {
    ctx.fillStyle = '#6f5e50';
    ctx.fillRect(-14, y - 7, 28, 14); ctx.strokeRect(-14, y - 7, 28, 14);
    ctx.fillStyle = '#e8452c';
    ctx.beginPath(); ctx.arc(0, y, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  // START 布條＋格子旗
  const bw = Math.min(span * 0.95, 70);
  ctx.fillStyle = '#e4d4b2';
  ctx.fillRect(-10, -bw - 10, 20, bw * 2 - 10); ctx.strokeRect(-10, -bw - 10, 20, bw * 2 - 10);
  ctx.fillStyle = 'rgba(150,70,30,0.35)';
  ctx.fillRect(-10, -bw - 10, 20, 4); ctx.fillRect(-10, bw - 24, 20, 4);
  const cy = bw - 20, cs = 5;
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    ctx.fillStyle = (r + c) % 2 ? INK : '#fff';
    ctx.fillRect(-10 + c * cs, cy + r * cs, cs, cs);
  }
  ctx.strokeRect(-10, cy, 20, 20);
  ctx.save();
  ctx.rotate(Math.PI / 2);
  ctx.font = 'italic 900 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = INK;
  const tx = -14;
  ctx.strokeText('START', tx, 0.5);
  ctx.fillStyle = '#f3c93e';
  ctx.fillText('START', tx, 0.5);
  ctx.restore();
  ctx.restore();
}

// 2.5D 的起點拱門：兩根柱子立在路兩邊，橫樑（START 布條）架在半空中
// lift：橫樑離地多高（地板座標），k：地板壓扁的比例
function drawGantryRaised(ctx, track, lift, k) {
  const p0 = track.pts[0];
  const span = track.half + track.runoff + 4;
  const cx = p0.x + track.tx[0] * 16, cy = p0.y + track.ty[0] * 16;
  const ends = [-1, 1].map((sg) => [cx - track.ty[0] * span * sg, cy + track.tx[0] * span * sg]);
  // 地上的影子：橫樑往右下投影
  ctx.save();
  ctx.fillStyle = 'rgba(29,28,34,0.22)';
  ctx.beginPath();
  const sx = lift * 0.45, sy = lift * 0.2;
  ctx.moveTo(ends[0][0] + sx - 8, ends[0][1] + sy); ctx.lineTo(ends[1][0] + sx - 8, ends[1][1] + sy);
  ctx.lineTo(ends[1][0] + sx + 8, ends[1][1] + sy + 10); ctx.lineTo(ends[0][0] + sx + 8, ends[0][1] + sy + 10);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  // 柱子（從地上往上長；寬度不跟著壓扁）
  const pillar = (x, y) => {
    ctx.save();
    ctx.translate(x, y); ctx.scale(1, 1 / k);
    const H = lift * k;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(4, 2, 12, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
    ctx.fillStyle = '#6f5e50';
    ctx.fillRect(-6, -H, 12, H); ctx.strokeRect(-6, -H, 12, H);
    ctx.fillStyle = '#b4a08a'; ctx.fillRect(-4, -H + 2, 3, H - 4);
    ctx.strokeStyle = 'rgba(29,28,34,0.55)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = -H; y < -6; y += 10) { ctx.moveTo(-6, y); ctx.lineTo(6, y + 10); ctx.moveTo(6, y); ctx.lineTo(-6, y + 10); }
    ctx.stroke();
    ctx.fillStyle = '#8a7766'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.fillRect(-10, -6, 20, 6); ctx.strokeRect(-10, -6, 20, 6);
    // 頂上的紅燈
    ctx.fillStyle = '#e8452c';
    ctx.beginPath(); ctx.arc(0, -H - 4, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  };
  // 先畫後面（北邊）的柱子
  const [a, b] = ends[0][1] < ends[1][1] ? ends : [ends[1], ends[0]];
  pillar(a[0], a[1]);
  ctx.save();
  ctx.translate(0, -lift);
  drawGantry(ctx, track, { k });
  ctx.restore();
  pillar(b[0], b[1]);
}
