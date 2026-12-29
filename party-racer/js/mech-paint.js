// 停車場機器人對決：機器人的外型顏色（每台三種塗裝）。
// 只換「裝甲主色」：力量型的紅色裝甲、敏捷型／特殊型的藍灰色裝甲；黃色飾條、紅色護膝、墨線、閃電、火焰都不動。
// 做法：每個像素換成 HSV，色相落在裝甲主色的範圍（而且夠飽和、不是發光的特效）就把色相轉到新顏色、飽和度乘上倍率；
// 範圍邊緣用平滑的權重混合，才不會有一塊一塊的接縫。主機和手機都用（手機只換立繪）。

export const PAINTS = {
  tank: [
    { name: '原廠紅', swatch: '#b8432f' },
    { name: '迷彩綠', swatch: '#5d7a3a', to: 88, sat: 0.62, val: 0.82 },
    { name: '鋼鐵藍', swatch: '#3d5f8a', to: 214, sat: 0.72, val: 0.9 },
  ],
  ninja: [
    { name: '夜影藍', swatch: '#4f6878' },
    { name: '赤影紅', swatch: '#8a3a3a', to: 2, sat: 3.2, val: 0.95 },
    { name: '叢林綠', swatch: '#56703f', to: 92, sat: 2.4 },
  ],
  volt: [
    { name: '雷霆藍', swatch: '#536d80' },
    { name: '紫電', swatch: '#6a4f8f', to: 272, sat: 2.2 },
    { name: '黃金', swatch: '#a88a3c', to: 44, sat: 2.6, val: 1.12 },
  ],
};
// 裝甲主色在哪：色相範圍 h0～h1（度，可以是負的）、最低飽和度、最高亮度（更亮的是發光特效）
const BODY = {
  tank: { h0: -16, h1: 24, sMin: 0.25, vMax: 0.9 },
  ninja: { h0: 115, h1: 232, sMin: 0.04, vMax: 0.82 },
  volt: { h0: 115, h1: 232, sMin: 0.04, vMax: 0.82 },
};
const FEATHER = 10;        // 色相邊緣淡入淡出幾度

export const paintCount = (mech) => (PAINTS[mech] || PAINTS.tank).length;
export const paintOf = (mech, i) => (PAINTS[mech] || PAINTS.tank)[((i | 0) % paintCount(mech) + paintCount(mech)) % paintCount(mech)];

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// 直接改 RGBA 陣列（Uint8ClampedArray，getImageData 的 data）；第 0 種塗裝不用改
export function repaintPixels(data, mech, paint) {
  const P = paintOf(mech, paint), B = BODY[mech];
  if (!B || P.to == null) return data;
  const mid = (B.h0 + B.h1) / 2;
  const sat = P.sat ?? 1, val = P.val ?? 1;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 8) continue;
    const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (d < 1e-4) continue;
    const s = d / mx;
    if (s < B.sMin * 0.6 || mx > B.vMax + 0.06 || mx < 0.08) continue;
    let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
    // 色相換到以範圍中心為準（-180～180），才能處理跨 0 度的紅色
    let hh = h;
    if (hh - mid > 180) hh -= 360;
    if (mid - hh > 180) hh += 360;
    const w = smooth(B.h0 - FEATHER, B.h0, hh) * (1 - smooth(B.h1, B.h1 + FEATHER, hh))
      * smooth(B.sMin * 0.6, B.sMin, s) * smooth(0.08, 0.16, mx) * (1 - smooth(B.vMax - 0.08, B.vMax + 0.06, mx));   // 太暗的是墨線，不換
    if (w <= 0.001) continue;
    // 新顏色：色相轉到目標（保留一半原本的變化），飽和度乘倍率
    let nh = (P.to + (hh - mid) * 0.5) % 360;
    if (nh < 0) nh += 360;
    const ns = Math.min(1, s * sat), nv = Math.min(1, mx * val);
    const c = nv * ns, x = c * (1 - Math.abs(((nh / 60) % 2) - 1)), m = nv - c;
    const k = Math.floor(nh / 60) % 6;
    const [rr, gg, bb] = k === 0 ? [c, x, 0] : k === 1 ? [x, c, 0] : k === 2 ? [0, c, x] : k === 3 ? [0, x, c] : k === 4 ? [x, 0, c] : [c, 0, x];
    data[i] = Math.round((r + ((rr + m) - r) * w) * 255);
    data[i + 1] = Math.round((g + ((gg + m) - g) * w) * 255);
    data[i + 2] = Math.round((b + ((bb + m) - b) * w) * 255);
  }
  return data;
}

// 把一張圖（已載入）換成某種塗裝，回傳新的 canvas；第 0 種直接回傳原圖
export function repaintImage(img, mech, paint) {
  const P = paintOf(mech, paint);
  if (P.to == null || !img || !img.naturalWidth) return img;
  const c = document.createElement('canvas');
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height);
  repaintPixels(d.data, mech, paint);
  ctx.putImageData(d, 0, 0);
  return c;
}
