// 體感方向盤：把手機當方向盤左右傾斜來轉彎（賽車用）。
// tiltSteer 是純計算（Node 測試會用），Tilt 負責權限與感測器事件。

const D2R = Math.PI / 180;
// max：傾斜幾度就打滿方向盤  dead：中間不轉的範圍  smooth：平滑程度（越小越平滑）
export const TILT = { max: 26, dead: 0.06, smooth: 0.35 };

// 由 deviceorientation 的 beta、gamma 與螢幕旋轉角度（0／90／180／270）算出方向：-1 左 … 1 右。
// 做法：先算出「天空」在手機座標裡的方向，再取它在螢幕左右方向上的分量。
// 這樣手機平放、斜拿或立著拿都適用，手機立起來時也不會因為角度表示法跳動而亂轉。
export function tiltSteer(beta, gamma, angle = 0, max = TILT.max) {
  if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return null;
  const b = beta * D2R, g = gamma * D2R, th = angle * D2R;
  const ux = -Math.sin(g) * Math.cos(b);
  const uy = Math.sin(b);
  const right = ux * Math.cos(th) - uy * Math.sin(th);
  let v = -right / Math.sin(max * D2R);
  if (Math.abs(v) < TILT.dead) v = 0;
  return Math.max(-1, Math.min(1, v));
}

export function screenAngle() {
  const so = typeof screen !== 'undefined' && screen.orientation;
  const a = so && typeof so.angle === 'number' ? so.angle : (typeof window !== 'undefined' && +window.orientation) || 0;
  return ((a % 360) + 360) % 360;
}

export class Tilt {
  // extraAngle：畫面另外被 CSS 轉了幾度（手機直拿、遊戲畫面轉成橫向時是 90）
  constructor(onChange, extraAngle = () => 0) {
    this.extraAngle = extraAngle;
    this.on = false;
    this.v = 0;
    this.lastEvt = 0;
    this.onChange = onChange;
    this.handler = (e) => this.read(e);
  }

  static supported() {
    return typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
  }

  // 一定要在按鈕的點擊事件裡呼叫（iPhone 要使用者同意才給感測器資料）。
  // 回傳 'ok' | 'unsupported' | 'denied' | 'nodata'
  async enable() {
    if (!Tilt.supported()) return 'unsupported';
    const DOE = window.DeviceOrientationEvent;
    if (typeof DOE.requestPermission === 'function') {
      try {
        if ((await DOE.requestPermission()) !== 'granted') return 'denied';
      } catch (err) {
        return 'denied';
      }
    }
    this.lastEvt = 0;
    this.v = 0;
    window.addEventListener('deviceorientation', this.handler);
    this.on = true;
    // 1.5 秒內都沒有感測器資料（電腦、沒有陀螺儀的平板）就當作不支援
    const ok = await new Promise((res) => setTimeout(() => res(this.lastEvt > 0), 1500));
    if (!ok) { this.disable(); return 'nodata'; }
    return 'ok';
  }

  disable() {
    window.removeEventListener('deviceorientation', this.handler);
    this.on = false;
    this.v = 0;
    this.onChange(0);
  }

  read(e) {
    const v = tiltSteer(e.beta, e.gamma, (screenAngle() + this.extraAngle()) % 360);
    if (v === null) return;
    this.lastEvt = performance.now();
    this.v += (v - this.v) * TILT.smooth;
    if (Math.abs(this.v) < 0.02) this.v = 0;
    this.onChange(this.v);
  }
}
