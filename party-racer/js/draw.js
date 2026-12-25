import { byLv } from './botlevel.js';
// 快槍手對決：主畫面喊「預備…」，等到出現「開槍！」才能按手機上的大按鈕，最快的人贏。
// 太早按（包括看到「開花！」「開門！」這種假口令就按）＝犯規。
// 兩種玩法：
//   all  大亂鬥：每一回合所有人一起比，第 1、2、3 快的拿 3、2、1 分，犯規扣 1 分；打完設定的回合數比總分
//   duel 淘汰賽：抽籤一對一，先拿 2 分的晉級（對方犯規你得分），一路打到冠軍
// 純計算、不碰 DOM，主機畫面與 Node 測試共用。

export const DRAW = {
  intro: 1.6,           // 每回合開頭（顯示回合數／誰對誰）
  readyMin: 1.8,        // 「預備…」最短幾秒才開槍
  readyMax: 5.2,
  fakeChance: 0.5,      // 每回合出現假口令的機率（有開假口令時）
  fakeShow: 0.85,       // 假口令停留幾秒
  window: 2.0,          // 開槍後幾秒內按都算
  result: 3.4,          // 每回合結果停多久
  maxLag: 0.25,         // 網路延遲補償的上限（秒）
  botReact: [[0.42, 0.75], [0.3, 0.58], [0.21, 0.42]],   // 電腦開槍後多久按（秒），依強度［低, 中, 高］
  botFakeFall: [0.3, 0.2, 0.13],    // 電腦被假口令騙到的機率
  duelTo: 2,            // 淘汰賽先拿幾分晉級
};
export const FAKES = ['開花！', '開門！', '開心！', '開飯！', '開會！', '開車！', '開燈！', '開學！', '開獎！', '開箱！'];
export const CUE = '開槍！';
// 場景：第一個（預設）是辦公室——打卡機前等「下班！」，假口令是「下雨！」「下午茶！」這種
export const SCENES = {
  office: { name: '打卡機前（下班！）', cue: '下班！', fakes: ['下雨！', '下樓！', '下午茶！', '下次！', '下載！', '下單！', '下週！', '下棋！', '下車！', '下午開會！'], foul: '早退！' },
  west: { name: '西部小鎮（開槍！）', cue: CUE, fakes: FAKES, foul: '犯規！' },
};
export const SCENE_IDS = Object.keys(SCENES);
export const ROUND_OPTIONS = [5, 8, 12];
export const POINTS = [3, 2, 1];
export const FOUL_PENALTY = 1;

const shuffle = (arr, rand) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

export class DrawGame {
  // entries: [{ id, name, color, chara, bot }]
  constructor(entries, { mode = 'all', rounds = 8, fakes = true, rand = Math.random, scene = 'west' } = {}) {
    this.rand = rand;
    this.scene = SCENES[scene] ? scene : 'west';
    this.cueText = SCENES[this.scene].cue;
    this.fakeList = SCENES[this.scene].fakes;
    this.mode = mode === 'duel' ? 'duel' : 'all';
    this.rounds = rounds;
    this.fakesOn = !!fakes;
    this.time = 0;
    this.round = 0;
    this.events = [];
    this.players = entries.map((e) => ({
      id: e.id, name: e.name, color: e.color, chara: e.chara, bot: !!e.bot, lv: e.lv,
      pts: 0, wins: 0, fouls: 0, best: null, times: [], place: 0, alive: true, elim: 0,
    }));
    this.shots = new Map();          // 這一回合：id → { t: 反應秒數 } 或 { foul: true }
    this.botPlan = new Map();
    if (this.mode === 'duel') this.setupBracket(this.players);
    this.state = 'idle';
    this.startRound();
  }

  byId(id) { return this.players.find((p) => p.id === id); }

  // ── 淘汰賽的籤表 ──
  setupBracket(list) {
    const order = shuffle(list, this.rand);
    this.bracket = { level: (this.bracket ? this.bracket.level : 0) + 1, size: order.length, pairs: [], idx: 0, next: [] };
    for (let i = 0; i + 1 < order.length; i += 2) this.bracket.pairs.push({ a: order[i].id, b: order[i + 1].id, sa: 0, sb: 0, winner: null });
    if (order.length % 2) this.bracket.next.push(order[order.length - 1].id);    // 輪空直接晉級
    this.bracket.bye = order.length % 2 ? order[order.length - 1].id : null;
  }
  get duel() { return this.mode === 'duel' && this.bracket ? this.bracket.pairs[this.bracket.idx] || null : null; }

  // 這一回合有誰要開槍
  shooters() {
    if (this.mode === 'all') return this.players;
    const d = this.duel;
    return d ? [this.byId(d.a), this.byId(d.b)] : [];
  }

  startRound() {
    this.round++;
    this.state = 'intro';
    this.timer = DRAW.intro;
    this.shots = new Map();
    this.botPlan = new Map();
    this.fireAt = null;
    this.cue = null;
    // 預備多久、假口令什麼時候出現
    this.readyLen = DRAW.readyMin + this.rand() * (DRAW.readyMax - DRAW.readyMin);
    this.fake = null;
    if (this.fakesOn && this.rand() < DRAW.fakeChance && this.readyLen > 1.6) {
      const at = 0.7 + this.rand() * (this.readyLen - 1.5);
      this.fake = { at, text: this.fakeList[Math.floor(this.rand() * this.fakeList.length)], shown: false };
    }
    const d = this.duel;
    this.events.push({ type: 'round', n: this.round, duel: d ? { a: d.a, b: d.b, sa: d.sa, sb: d.sb } : null });
  }

  step(dt) {
    if (this.state === 'done') return;
    this.time += dt;
    this.timer -= dt;
    if (this.state === 'intro') {
      if (this.timer <= 0) {
        this.state = 'ready';
        this.readyT = 0;
        this.planBots();
        this.events.push({ type: 'ready' });
      }
    } else if (this.state === 'ready') {
      this.readyT += dt;
      if (this.fake && !this.fake.shown && this.readyT >= this.fake.at) {
        this.fake.shown = true;
        this.cue = { text: this.fake.text, fake: true, until: this.readyT + DRAW.fakeShow };
        this.events.push({ type: 'fake', text: this.fake.text });
      }
      if (this.cue && this.cue.fake && this.readyT >= this.cue.until) { this.cue = null; this.events.push({ type: 'fakeEnd' }); }
      this.runBots();
      if (this.readyT >= this.readyLen) {
        this.state = 'fire';
        this.fireAt = this.time;
        this.timer = DRAW.window;
        this.cue = { text: this.cueText, fake: false };
        this.events.push({ type: 'fire' });
        this.planBots(true);
      } else if (this.everyoneFouled()) this.endRound();
    } else if (this.state === 'fire') {
      this.runBots();
      const left = this.shooters().filter((p) => !this.shots.has(p.id));
      if (!left.length || this.timer <= 0) this.endRound();
    } else if (this.state === 'result') {
      if (this.timer <= 0) this.nextRound();
    }
  }

  everyoneFouled() {
    const s = this.shooters();
    return s.length > 0 && s.every((p) => this.shots.has(p.id) && this.shots.get(p.id).foul);
  }

  // 玩家開槍。lag：網路延遲（秒），從收到的時間往回推「真正按下去的時間」
  shoot(id, lag = 0) {
    const p = this.byId(id);
    if (!p || !this.shooters().includes(p) || this.shots.has(id)) return null;
    if (this.state !== 'ready' && this.state !== 'fire') return null;
    const at = this.time - Math.max(0, Math.min(DRAW.maxLag, lag || 0));
    if (this.state === 'ready' || at < this.fireAt) {
      this.shots.set(id, { foul: true, fake: !!(this.cue && this.cue.fake) });
      this.events.push({ type: 'foul', id, fake: !!(this.cue && this.cue.fake) });
      return 'foul';
    }
    const t = Math.max(0.05, at - this.fireAt);
    this.shots.set(id, { t });
    this.events.push({ type: 'shot', id, t, n: [...this.shots.values()].filter((s) => !s.foul).length });
    return t;
  }

  // 電腦：開槍後過一段反應時間按；偶爾被假口令騙
  planBots(fire = false) {
    for (const p of this.shooters()) {
      if (!p.bot || this.shots.has(p.id)) continue;
      if (fire) {
        const [a, b] = byLv(p, DRAW.botReact);
        this.botPlan.set(p.id, this.time + a + this.rand() * (b - a));
      } else if (this.fake && this.rand() < byLv(p, DRAW.botFakeFall)) {
        this.botPlan.set(p.id, -(this.fake.at + 0.2 + this.rand() * 0.3));   // 負數：預備階段的第幾秒
      }
    }
  }

  runBots() {
    for (const [id, at] of this.botPlan) {
      const due = at < 0 ? this.state === 'ready' && this.readyT >= -at : this.time >= at;
      if (due) { this.botPlan.delete(id); this.shoot(id, 0); }
    }
  }

  endRound() {
    this.state = 'result';
    this.timer = DRAW.result;
    this.cue = null;
    const shooters = this.shooters();
    const valid = shooters.filter((p) => this.shots.has(p.id) && !this.shots.get(p.id).foul)
      .sort((a, b) => this.shots.get(a.id).t - this.shots.get(b.id).t);
    const rows = [];
    for (const p of shooters) {
      const s = this.shots.get(p.id);
      if (s && s.foul) { p.fouls++; rows.push({ id: p.id, foul: true }); }
      else if (s) {
        p.times.push(s.t);
        if (p.best === null || s.t < p.best) p.best = s.t;
        rows.push({ id: p.id, t: s.t, rank: valid.indexOf(p) + 1 });
      } else rows.push({ id: p.id, miss: true });
    }
    let winner = null;
    if (this.mode === 'all') {
      valid.forEach((p, i) => {
        const pt = shooters.length <= 2 ? (i === 0 ? 1 : 0) : shooters.length === 3 ? [2, 1][i] || 0 : POINTS[i] || 0;
        p.pts += pt;
        const r = rows.find((x) => x.id === p.id);
        r.pts = pt;
      });
      for (const r of rows) if (r.foul) { this.byId(r.id).pts -= FOUL_PENALTY; r.pts = -FOUL_PENALTY; }
      if (valid[0]) { valid[0].wins++; winner = valid[0].id; }
    } else {
      const d = this.duel;
      const sa = this.shots.get(d.a), sb = this.shots.get(d.b);
      const okA = sa && !sa.foul, okB = sb && !sb.foul;
      let w = null;
      if (okA && okB) w = sa.t <= sb.t ? 'a' : 'b';
      else if (okA) w = 'a';
      else if (okB) w = 'b';
      else if (sa && sa.foul && !(sb && sb.foul)) w = 'b';
      else if (sb && sb.foul && !(sa && sa.foul)) w = 'a';
      if (w) {
        d['s' + w]++;
        winner = d[w];
        this.byId(winner).wins++;
      }
      if (d.sa >= DRAW.duelTo || d.sb >= DRAW.duelTo) d.winner = d.sa > d.sb ? d.a : d.b;
    }
    const d = this.duel;
    this.lastResult = { rows, winner, duel: d ? { a: d.a, b: d.b, sa: d.sa, sb: d.sb, winner: d.winner } : null };
    this.events.push({ type: 'result', ...this.lastResult });
  }

  nextRound() {
    if (this.mode === 'all') {
      if (this.round >= this.rounds) return this.end();
      return this.startRound();
    }
    const br = this.bracket;
    const d = this.duel;
    if (d && d.winner) {
      const loser = d.winner === d.a ? d.b : d.a;
      const advancing = br.pairs.length + (br.bye ? 1 : 0);
      const lp = this.byId(loser);
      lp.alive = false;
      lp.place = advancing + 1;
      lp.elim = br.level;
      br.next.push(d.winner);
      this.events.push({ type: 'duelEnd', winner: d.winner, loser });
      br.idx++;
    }
    if (br.idx >= br.pairs.length) {
      if (br.next.length <= 1) {
        const champ = this.byId(br.next[0]);
        if (champ) champ.place = 1;
        return this.end();
      }
      this.setupBracket(br.next.map((id) => this.byId(id)));
      this.events.push({ type: 'bracket', level: this.bracket.level, size: this.bracket.size });
    }
    this.startRound();
  }

  end() {
    this.state = 'done';
    this.events.push({ type: 'done' });
  }

  avg(p) { return p.times.length ? p.times.reduce((a, b) => a + b, 0) / p.times.length : null; }

  standings() {
    if (this.mode === 'all') {
      return [...this.players].sort((a, b) => b.pts - a.pts || (a.best ?? 9) - (b.best ?? 9));
    }
    return [...this.players].sort((a, b) => (a.place || 1) - (b.place || 1) || b.wins - a.wins || (a.best ?? 9) - (b.best ?? 9));
  }

  results() {
    let place = 0, prev = null;
    return this.standings().map((p, i) => {
      if (this.mode === 'all') {
        if (!prev || p.pts !== prev.pts || p.best !== prev.best) place = i + 1;
      } else place = p.place || 1;
      prev = p;
      return { id: p.id, name: p.name, color: p.color, chara: p.chara, bot: p.bot, pts: p.pts, wins: p.wins, fouls: p.fouls, best: p.best, avg: this.avg(p), place, mode: this.mode };
    });
  }

  drainEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  finish() {
    if (this.state === 'done') return;
    // 淘汰賽提早結束：還活著的人並列第 1，其他照淘汰順序
    if (this.mode === 'duel') for (const p of this.players) if (p.alive) p.place = 1;
    this.end();
  }
}
