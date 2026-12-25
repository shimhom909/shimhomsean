// 2.5D 斜俯視：鏡頭往前傾，地板往後倒（上下壓扁成 K 倍），畫面上方空出來的地方畫後牆／看台。
// 角色、球、字這些「站著」的東西不要跟著扁：在自己的腳下拉回直立（upright）。
//
// 座標：
//   世界座標 (x, y)：跟遊戲規則一樣，不用改。
//   畫面座標（虛擬）：寬高跟世界一樣（W×H），所以原本的 fitWorld 視窗不用動。
//   世界 → 畫面：x 不變，y' = TOP + y·K（TOP = H·(1−K)，就是後牆的高度）。

export const TILT = 0.8;

export const tiltTop = (H, k = TILT) => H * (1 - k);

// 世界 y → 畫面 y
export const tiltY = (y, H, k = TILT) => H * (1 - k) + y * k;

// 在現在的畫面座標上，換成地板座標（之後畫的東西用世界座標）
export function toGround(ctx, H, k = TILT) {
  ctx.translate(0, H * (1 - k));
  ctx.scale(1, k);
}

// 把 setTransform 用的矩陣 [a, b, c, d, e, f]（畫面座標）換成地板的矩陣
export function groundMatrix(m, H, k = TILT) {
  const top = H * (1 - k);
  return [m[0], m[1], m[2] * k, m[3] * k, m[4] + m[2] * top, m[5] + m[3] * top];
}

// 在地板座標裡，以 (x, y) 為腳底，把裡面畫的東西拉回直立
export function upright(ctx, x, y, k, fn) {
  if (k === 1) return fn();
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 1 / k);
  ctx.translate(-x, -y);
  const r = fn();
  ctx.restore();
  return r;
}
