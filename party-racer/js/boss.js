// 老闆巡視（摸魚股份有限公司）：大家玩到一半，老闆會突然走過來。
//   hide 模式（茶水間的牌桌）：腳步聲 → 老闆出現，大家在手機上狂按「藏！」→ 沒藏好的、或藏最慢的被抓包
//   freeze 模式（頂樓的球場）：腳步聲 → 老闆回頭看 → 這段時間還在動的人被抓包（一二三木頭人）
// 這裡只管時間和誰被抓，罰什麼由各遊戲決定。純邏輯、不碰畫面，主機和測試共用。

export const PATROL = {
  first: [28, 42],   // 開局後第一次來（秒，隨機）
  every: [55, 80],   // 之後多久來一次
  warn: 1.6,         // 腳步聲（預告）
  hide: 2.4,         // hide：老闆站在旁邊的時間，要在這段時間內按「藏！」
  look: 2.2,         // freeze：老闆回頭看的時間
  leave: 1.1,        // 走掉
  idle: 40,          // freeze：速度低於這個＝站著不動
};

// 電腦玩家的反應時間（秒）：lv 0 低、1 中、2 高；偶爾會恍神來不及
export const BOT_REACT = [[0.7, 2.6], [0.5, 1.9], [0.35, 1.3]];

const between = (rand, [a, b]) => a + rand() * (b - a);

export class BossPatrol {
  // ids：參加的人；bots：其中哪些是電腦（id → lv）
  constructor(ids, { mode = 'hide', rand = Math.random, bots = {}, first = PATROL.first, every = PATROL.every } = {}) {
    this.mode = mode;
    this.rand = rand;
    this.ids = [...ids];
    this.bots = bots;
    this.every = every;
    this.state = 'idle';     // idle → warn → on（hide：等大家藏／freeze：回頭看）→ leave → idle
    this.t = 0;              // 這個狀態還剩幾秒
    this.next = between(rand, first);
    this.paused = false;
    this.hidden = new Map(); // id → 按「藏！」花了幾秒
    this.moved = new Set();  // freeze：回頭看時有在動的人
    this.botAt = new Map();  // id → 電腦什麼時候按藏
    this.onT = 0;            // 老闆出現多久了
    this.caught = [];        // 這一次被抓到的人
    this.count = new Map();  // id → 一整場被抓幾次
    this.visits = 0;
    this.events = [];
  }

  // 遊戲還沒到可以被打擾的時候（例如發牌動畫、結算）就先停著，老闆晚一點再來
  setPaused(p) { this.paused = !!p; }

  // 人退出就不再算他
  remove(id) { this.ids = this.ids.filter((x) => x !== id); }

  get active() { return this.state === 'warn' || this.state === 'on'; }

  // 馬上叫老闆來（測試／主機按鈕用）
  call() {
    if (this.state !== 'idle') return false;
    this.next = 0;
    return true;
  }

  step(dt) {
    if (this.state === 'idle') {
      if (this.paused) return;
      this.next -= dt;
      if (this.next <= 0) this.begin();
      return;
    }
    this.t -= dt;
    if (this.state === 'warn') {
      if (this.t <= 0) this.arrive();
    } else if (this.state === 'on') {
      this.onT += dt;
      if (this.mode === 'hide') {
        for (const [id, at] of this.botAt) if (!this.hidden.has(id) && this.onT >= at) this.hide(id);
        if (this.hidden.size >= this.ids.length || this.t <= 0) this.judge();
      } else if (this.t <= 0) this.judge();
    } else if (this.state === 'leave' && this.t <= 0) {
      this.state = 'idle';
      this.next = between(this.rand, this.every);
      this.events.push({ type: 'gone' });
    }
  }

  begin() {
    this.state = 'warn';
    this.t = PATROL.warn;
    this.hidden.clear();
    this.moved.clear();
    this.caught = [];
    this.events.push({ type: 'warn', mode: this.mode });
  }

  arrive() {
    this.state = 'on';
    this.onT = 0;
    this.t = this.mode === 'hide' ? PATROL.hide : PATROL.look;
    this.botAt.clear();
    if (this.mode === 'hide') {
      for (const id of this.ids) {
        const lv = this.bots[id];
        if (lv == null) continue;
        const r = BOT_REACT[Math.max(0, Math.min(2, lv | 0))];
        this.botAt.set(id, between(this.rand, r));
      }
    }
    this.events.push({ type: 'arrive', mode: this.mode, t: this.t });
  }

  // hide：手機按「藏！」
  hide(id) {
    if (this.mode !== 'hide' || this.state !== 'on' || !this.ids.includes(id) || this.hidden.has(id)) return false;
    this.hidden.set(id, this.onT);
    this.events.push({ type: 'hid', id, t: this.onT });
    return true;
  }

  // freeze：主機每一格告訴我誰還在動（速度）
  watch(id, speed) {
    if (this.mode !== 'freeze' || this.state !== 'on' || !this.ids.includes(id)) return;
    if (speed > PATROL.idle) this.moved.add(id);
  }

  judge() {
    let caught;
    if (this.mode === 'hide') {
      caught = this.ids.filter((id) => !this.hidden.has(id));
      // 大家都藏好了：最慢的那個還是被瞄到（兩個人以上才算）
      if (!caught.length && this.ids.length > 1) {
        let slow = null;
        for (const [id, t] of this.hidden) if (!slow || t > slow.t) slow = { id, t };
        caught = [slow.id];
      }
    } else caught = this.ids.filter((id) => this.moved.has(id));
    this.caught = caught;
    for (const id of caught) this.count.set(id, (this.count.get(id) || 0) + 1);
    this.visits++;
    this.state = 'leave';
    this.t = PATROL.leave;
    this.events.push({ type: 'caught', ids: caught, mode: this.mode });
  }

  drainEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  // 給主機畫面／手機用的狀態
  view() {
    return { state: this.state, mode: this.mode, t: Math.max(0, this.t), caught: this.caught, hidden: [...this.hidden.keys()] };
  }
}
