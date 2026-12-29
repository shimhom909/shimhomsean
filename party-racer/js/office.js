// 摸魚股份有限公司：整套派對遊戲的主軸。大家是同一間公司的同事，每款遊戲都是公司某個角落的翹班時光。
// 這裡放：大樓樓層（首頁用）、每款遊戲的開場漫畫台詞、開場漫畫的畫面。

export const COMPANY = '摸魚股份有限公司';

// 主機設定的版本：舊版存下來的場地選擇不算數，第一次打開新版時預設就是辦公室場景
export const OFFICE_V = 1;
export const savedOk = (saved) => !!saved && saved.officeV === OFFICE_V;

// 大樓樓層（由上往下），每層最多 3 款遊戲。games：這層樓有哪些遊戲（index.html 的 data-game）
export const FLOORS = [
  { id: 'rf', no: 'RF', name: '頂樓天台', note: '午休、下午茶時間溜上來打球', games: ['soccer', 'dodge'] },
  { id: 'f10', no: '10F', name: '辦公區・大會議室', note: '老闆出差了，辦公室變成戰場；隔壁會議室的週會裡，有人在打小報告', games: ['brawl', 'spy'], rooms: { brawl: '開放辦公區', spy: '大會議室' } },
  { id: 'f8', no: '8F', name: '茶水間', note: '咖啡泡好、零食當籌碼，開一桌', games: ['dice', 'blackjack', 'poker'] },
  { id: 'f1', no: '1F', name: '大廳・宴會廳', note: '17:59:50 手指已經放在打卡鍵上；尾牙晚上，大廳旁的宴會廳辦部門摔角大賽', games: ['draw', 'sumo'], rooms: { draw: '大廳打卡機', sumo: '宴會廳' } },
  { id: 'b1', no: 'B1', name: '地下停車場', note: '下班鐘一響，大家衝去開車；還不想回家的，拿出研發部的遙控機器人在車位之間對決', games: ['racer', 'fight'] },
  { id: 'trip', no: '🚌', name: '員工旅遊', note: '公司包了一條激流，說是團隊建立', games: ['raft'] },
];
export const floorOf = (game) => FLOORS.find((f) => f.games.includes(game)) || null;

// 開場漫畫：三格。time＝第一格的時間、scene＝第一格的旁白、lines＝第二、三格角色說的話、sfx＝最後一格的狀聲詞
// venue：遊戲的辦公室場地 id（就是那款遊戲預設的第一個場地）；其他場地用一般版的台詞
export const STORIES = {
  racer: {
    when: '下班',
    venue: 'garage', time: '17:59', scene: '下班前一分鐘，大家已經在停車場暖車…',
    lines: ['最後一個開出去的，會被叫回來加班！', '油門踩下去就對了！'], sfx: 'VROOM!',
    other: { time: '18:00', scene: '下班了！公司包下賽道辦「員工賽車日」', lines: ['跑輸的明天負責買早餐！', '我的車速跟我的加班時數一樣快'], sfx: 'VROOM!' },
  },
  brawl: {
    when: '老闆出差',
    venue: 'office', time: '14:00', scene: '老闆出差了，開放辦公區瞬間變成戰場…',
    lines: ['誰的報告最爛，就把誰漆成彩虹！', '我的螢光筆早就裝滿了'], sfx: 'SPLAT!',
    other: { time: '14:00', scene: '老闆出差了，部門團康：彩彈大亂鬥！', lines: ['打中經理有加分嗎？', '先打那個說要加班的'], sfx: 'SPLAT!' },
  },
  sumo: {
    when: '尾牙',
    venue: 'banquet', time: '19:30', scene: '年終尾牙，餘興節目：部門摔角大賽！',
    lines: ['頭獎是特休三天！', '為了特休，同事也要丟出去！'], sfx: 'RUMBLE!',
    other: { time: '19:30', scene: '尾牙餘興節目延長賽，移師到特別擂台…', lines: ['頭獎是特休三天！', '為了特休，同事也要丟出去！'], sfx: 'RUMBLE!' },
  },
  soccer: {
    when: '午休',
    venue: 'rooftop', time: '12:30', scene: '午休，便當吃完溜上頂樓踢一場…',
    lines: ['午休只到一點半喔！', '輸的去幫大家買飲料'], sfx: 'KICK OFF!',
    other: { time: '12:30', scene: '午休，部門聯誼足球賽！', lines: ['午休只到一點半喔！', '輸的去幫大家買飲料'], sfx: 'KICK OFF!' },
  },
  dodge: {
    when: '下午茶',
    venue: 'rooftop', time: '15:00', scene: '趁老闆開會，頂樓打一場躲避球…',
    lines: ['被打中的去寫週報！', '我球接得住，報告接不住'], sfx: 'DODGE!',
    other: { time: '15:00', scene: '公司運動會：部門躲避球大賽！', lines: ['被打中的去寫週報！', '我球接得住，報告接不住'], sfx: 'DODGE!' },
  },
  dice: {
    when: '茶水間',
    venue: 'pantry', time: '15:30', scene: '茶水間，咖啡泡好，吹牛開始…',
    lines: ['我有五個六！', '你連週報都在吹，這個也是吹的吧'], sfx: '開！',
    other: { time: '21:00', scene: '加班完去小酒館，開一局吹牛骰', lines: ['我有五個六！', '你連週報都在吹，這個也是吹的吧'], sfx: '開！' },
  },
  blackjack: {
    when: '茶水間',
    venue: 'pantry', time: '16:00', scene: '茶水間，下午的零食拿來當籌碼…',
    lines: ['再一張…跟老闆說我在想企劃', '爆了就請大家喝咖啡'], sfx: '21!',
    other: { time: '22:00', scene: '加班完，大家去賭場放鬆一下', lines: ['再一張就好', '爆了就請大家喝咖啡'], sfx: '21!' },
  },
  poker: {
    when: '加班夜',
    venue: 'pantry', time: '20:00', scene: '加班夜，茶水間偷偷開一桌…',
    lines: ['我 ALL IN 我的特休！', '你的特休早就用完了吧'], sfx: 'ALL IN!',
    other: { time: '22:00', scene: '加班完，大家去賭場放鬆一下', lines: ['我 ALL IN 我的年終！', '你的年終還沒發吧'], sfx: 'ALL IN!' },
  },
  spy: {
    when: '週會',
    venue: 'office', time: '10:00', scene: '週會開到一半…有人一直在跟老闆打小報告',
    lines: ['抓耙子就在我們之中！', '先投那個一直點頭的'], sfx: '是誰？',
    other: { time: '10:00', scene: '週會開到一半…我們之中有人不對勁', lines: ['臥底就在我們之中！', '先投那個一直點頭的'], sfx: '是誰？' },
  },
  draw: {
    when: '下班前',
    venue: 'office', time: '17:59', scene: '打卡機前最後十秒，手指放在打卡鍵上…',
    lines: ['看到「下班！」才能按', '太早按算早退喔'], sfx: '下班！',
    other: { time: '17:59', scene: '最後十秒…今天下班要比誰手快', lines: ['看到口令才能按', '太早按算犯規喔'], sfx: 'BANG!' },
  },
  fight: {
    when: '下班後',
    venue: 'garage', time: '18:15', scene: '下班後的 B1 停車場，研發部的遙控機器人被偷拿出來…',
    lines: ['遙控器借我，下班才剛開始！', '誰的機器人先倒，誰去繳停車費！'], sfx: 'FIGHT!',
    other: { time: '18:30', scene: '把研發部的遙控機器人搬出公司對決…', lines: ['電池是公司充的吧？', '誰的機器人先倒，誰寫故障報告！'], sfx: 'FIGHT!' },
  },
  raft: {
    when: '週六',
    venue: '', time: '週六', scene: '員工旅遊！公司包了一條激流說是「團隊建立」…',
    lines: ['掉下去的人要寫心得報告！', '這哪是旅遊，根本是團康地獄'], sfx: 'SPLASH!',
  },
};

// 這款遊戲、這個場地要用哪一段台詞
export function storyOf(game, venue) {
  const s = STORIES[game];
  if (!s) return null;
  if (!s.other || !s.venue || venue === s.venue || venue == null) return s;
  return { ...s.other, venue };
}

// ── 開場漫畫（主機畫面）─────────────────────────────
// 按下開始後、比賽開始「之前」在等候室上面演（不蓋住場地）；演完或點一下就跳過，再呼叫 onDone 開賽。
// 同一頁同一個場地只演一次（再來一場就不演了），沒演的話回傳 null，呼叫的人直接開賽。

const played = new Set();
const escHTML = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// charas：這場有上場的角色 id（拿前兩位來講話）；img(id)：角色 Q 版圖的 HTML
export function showOpening(game, { venue = null, charas = [], img = null, ms = 3200, force = false, onDone = null } = {}) {
  if (typeof document === 'undefined') return null;
  const st = storyOf(game, venue);
  if (!st) return null;
  const key = game + ':' + (venue || '');
  if (played.has(key) && !force) return null;
  played.add(key);
  const fl = floorOf(game);
  const pick = [...new Set(charas)];
  const a = pick[0] || 'cat', b = pick[1] || (a === 'dog' ? 'cat' : 'dog');
  const face = (id) => (img ? img(id) : '');
  const el = document.createElement('div');
  el.className = 'office-intro';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `
    <div class="oi-strip">
      <div class="oi-panel oi-p1">
        <div class="oi-floor">${fl ? `<b>${escHTML(fl.no)}</b>${escHTML((fl.rooms && fl.rooms[game]) || fl.name)}` : escHTML(COMPANY)}</div>
        <div class="oi-time">${escHTML(st.time)}</div>
        <div class="oi-cap">${escHTML(st.scene)}</div>
        <div class="oi-co">${escHTML(COMPANY)}</div>
      </div>
      <div class="oi-panel oi-p2">
        <div class="oi-bubble">${escHTML(st.lines[0])}</div>
        <div class="oi-chara">${face(a)}</div>
      </div>
      <div class="oi-panel oi-p3">
        <div class="oi-bubble right">${escHTML(st.lines[1])}</div>
        <div class="oi-chara flip">${face(b)}</div>
        <div class="oi-sfx">${escHTML(st.sfx)}</div>
      </div>
    </div>
    <div class="oi-skip">點一下跳過</div>`;
  document.body.appendChild(el);
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    el.classList.add('out');
    removeEventListener('keydown', finish);
    setTimeout(() => el.remove(), 450);
    if (onDone) onDone();
  };
  const timer = setTimeout(finish, ms);
  el.addEventListener('pointerdown', finish);
  addEventListener('keydown', finish);
  return el;
}
