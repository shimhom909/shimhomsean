// 找臥底：大家的手機拿到同一個詞，只有臥底拿到一個很像但不一樣的詞（臥底自己不知道）。
// 每一輪輪流用一句話描述自己的詞（不能直接講出來），然後投票，最多票的人出局。
// 臥底全部出局＝平民贏；臥底人數追上平民（或撐過太多輪）＝臥底贏。
// 可以加一個「白板」：手機上沒有詞，要靠聽別人描述混過去；白板跟臥底同一隊。
// 純計算、不碰 DOM，主機畫面與 Node 測試共用。
import { byLv } from './botlevel.js';

export const SPY = {
  dealTime: 12,        // 看詞的時間
  voteTime: 30,
  revealTime: 8,       // 開票：一張一張翻票，再蓋章
  botTalk: [2.5, 4.5], // 電腦描述要想多久
  botVote: [2.5, 9],   // 電腦多久之後投票
};
export const TALK_OPTIONS = [15, 20, 30];

// [詞 A, 詞 B, 共同線索, A 的線索, B 的線索]：線索給電腦玩家描述用（真人用講的）
export const WORD_PAIRS = [
  ['啤酒', '可樂', '有氣泡', ['大人才能喝', '熱炒店必備'], ['小孩也愛喝', '配披薩剛好']],
  ['牛肉麵', '拉麵', '一大碗湯麵', ['台灣代表', '紅燒或清燉'], ['日本來的', '要排隊吃']],
  ['籃球', '排球', '要跳很高', ['要投進框', '一隊五個人'], ['中間有網子', '不能讓球落地']],
  ['機車', '腳踏車', '兩個輪子', ['要加油', '要考駕照'], ['要自己踩', '很健康']],
  ['鹽酥雞', '炸雞', '油炸的', ['夜市路邊攤', '要加九層塔'], ['速食店有', '一整塊大的']],
  ['珍珠奶茶', '奶茶', '甜甜的', ['要用粗吸管', '可以嚼'], ['細吸管就好', '早餐店常見']],
  ['手機', '平板', '有觸控螢幕', ['放口袋', '整天都在滑'], ['比較大一點', '追劇剛好']],
  ['電影院', 'KTV', '跟朋友一起去', ['要安靜', '大螢幕'], ['要唱歌', '有包廂']],
  ['泡麵', '微波便當', '便利商店買得到', ['加熱水', '等三分鐘'], ['要微波', '有飯有菜']],
  ['足球', '橄欖球', '在草地上比賽', ['用腳踢', '圓的'], ['可以抱著跑', '形狀像蛋']],
  ['健身房', '游泳池', '運動的地方', ['有啞鈴', '練肌肉'], ['要換泳褲', '會全身溼']],
  ['火鍋', '燒烤', '大家圍著吃', ['有湯', '冬天最棒'], ['要烤', '中秋節必備']],
  ['鬧鐘', '手錶', '會告訴你時間', ['早上會響', '最討厭它'], ['戴在手上', '送禮常見']],
  ['西瓜', '哈密瓜', '夏天的水果', ['紅色的肉', '有黑色的籽'], ['橘色的肉', '網狀的皮']],
  ['漢堡', '三明治', '夾著吃', ['圓的麵包', '速食店主打'], ['方的吐司', '早餐店有']],
  ['老闆', '同事', '每天會看到', ['發薪水的', '最好不要惹'], ['一起加班', '午餐一起吃']],
  ['電動', '桌遊', '跟朋友一起玩', ['要插電', '要拿手把'], ['攤在桌上', '要擲骰子']],
  ['海邊', '溫泉', '要泡在水裡', ['有沙灘', '鹹鹹的'], ['熱熱的', '有硫磺味']],
  ['咖啡', '茶', '提神', ['黑黑苦苦的', '有拿鐵'], ['有葉子', '烏龍']],
  ['演唱會', '夜店', '音樂很大聲', ['要搶票', '看偶像'], ['晚上才開', '要跳舞']],
  ['雨傘', '雨衣', '下雨用的', ['用手撐', '常常忘在店裡'], ['穿在身上', '騎車用']],
  ['計程車', '公車', '付錢搭的車', ['黃色的', '直接到門口'], ['有固定站牌', '要等很久']],
  ['便利商店', '超市', '買東西的地方', ['24 小時', '到處都有'], ['有推車', '比較大間']],
  ['吉他', '貝斯', '有弦的樂器', ['六條弦', '自彈自唱'], ['四條弦', '聲音很低']],
  ['拳擊', '摔角', '格鬥運動', ['戴手套', '只能用拳頭'], ['抱來抱去', '有表演成分']],
  ['鞭炮', '煙火', '過年會看到', ['劈哩啪啦', '在地上炸'], ['在天上', '五顏六色']],
  ['枕頭', '棉被', '床上的', ['墊頭的', '可以抱'], ['蓋在身上', '冬天離不開']],
  ['臭豆腐', '豆花', '豆子做的', ['味道很重', '炸的或麻辣'], ['甜的', '加粉圓']],
  ['外送', '外帶', '不在店裡吃', ['有人送來', '要付運費'], ['自己去拿', '要排隊']],
  ['跑車', '卡車', '在路上跑的', ['很快', '很貴'], ['載貨', '很大台']],
  ['麻將', '撲克牌', '常常拿來賭', ['要四個人', '過年必打'], ['五十二張', '可以變魔術']],
  ['冷氣', '電風扇', '夏天必備', ['要關窗', '很耗電'], ['會轉頭', '吹的是熱風']],
  ['薯條', '洋蔥圈', '炸的配餐', ['長條的', '沾番茄醬'], ['圓圈圈', '有洋蔥味']],
  ['筆電', '桌機', '上班打字用的', ['可以帶出門', '有電池'], ['有大主機', '打電動比較強']],
  ['自拍', '合照', '拍照', ['自己一個人', '手要伸長'], ['很多人', '要找人幫忙拍']],
  ['宵夜', '早餐', '一天中的一餐', ['很晚吃', '會胖'], ['一起床吃', '蛋餅']],
  ['麥當勞', '肯德基', '速食店', ['黃色的 M', '大麥克'], ['白鬍子老爺爺', '一桶一桶的']],
  ['釣魚', '露營', '戶外活動', ['要等很久', '要竿子'], ['搭帳篷', '晚上看星星']],
  ['遙控器', '手把', '拿在手上按', ['轉台', '常常找不到'], ['打電動', '會震動']],
  ['狗', '貓', '寵物', ['會汪汪叫', '要帶出去散步'], ['會喵喵叫', '很高冷']],
  ['啞鈴', '槓鈴', '健身器材', ['一手一個', '比較小'], ['很長一根', '要兩手舉']],
  ['滷肉飯', '雞肉飯', '一碗飯', ['肉燥', '配滷蛋'], ['嘉義有名', '雞絲']],
  ['刮鬍刀', '剪刀', '很利', ['早上用', '男生必備'], ['剪紙', '有兩片']],
  ['夾娃娃機', '彩券', '花小錢碰運氣', ['夾子', '很難夾'], ['刮的或對號碼', '中了發大財']],
  ['高鐵', '飛機', '出遠門搭的', ['在地上跑', '月台'], ['在天上飛', '要登機']],
  ['烤肉', '炸物', '香噴噴的', ['要生火', '刷醬'], ['熱油鍋', '酥酥脆脆']],
  ['火車', '捷運', '有軌道', ['可以坐很遠', '有便當'], ['城市裡', '不能吃東西']],
  ['黑輪', '關東煮', '泡在湯裡的', ['甜不辣', '夜市小吃'], ['便利商店', '日本來的']],
  ['雞排', '豬排', '一大片肉', ['比臉還大', '夜市排隊'], ['日式定食', '配高麗菜絲']],
  ['機場', '火車站', '出發的地方', ['要過安檢', '有免稅店'], ['有月台', '車票']],
  ['抖音', 'IG', '滑影片看照片', ['短影音', '一滑停不下來'], ['限時動態', '發美照']],
  ['網咖', '電玩店', '打電動的地方', ['包夜', '電腦一整排'], ['投代幣', '大型機台']],
  ['棒球', '壘球', '要用球棒', ['投手很快', '中華職棒'], ['球比較大', '低手投球']],
  ['游泳', '潛水', '在水裡的運動', ['換氣', '自由式'], ['要氧氣瓶', '看魚']],
  ['牙刷', '牙線', '清牙齒的', ['早晚各一次', '有刷毛'], ['一條細線', '卡在牙縫']],
  ['廁所', '浴室', '家裡溼溼的地方', ['馬桶', '衛生紙'], ['蓮蓬頭', '洗澡']],
  ['麻辣鍋', '羊肉爐', '冬天吃的鍋', ['很辣', '鴨血豆腐'], ['米酒', '補身體']],
  ['可頌', '甜甜圈', '甜甜的麵包', ['彎彎的', '奶油味'], ['中間有洞', '有糖霜']],
  ['冰淇淋', '剉冰', '冰冰涼涼', ['甜筒', '會融化'], ['刨出來的', '加紅豆']],
  ['摩天輪', '雲霄飛車', '遊樂園有', ['慢慢轉', '告白聖地'], ['尖叫', '很刺激']],
  ['外套', '帽T', '冷的時候穿', ['有拉鍊', '防風'], ['有帽子', '休閒']],
  ['拖鞋', '涼鞋', '露腳趾的鞋', ['在家穿', '藍白的'], ['有綁帶', '出門穿']],
  ['口香糖', '喉糖', '放嘴裡的小東西', ['一直嚼', '可以吹泡泡'], ['喉嚨痛', '涼涼的']],
  ['相機', '望遠鏡', '有鏡頭', ['拍照', '底片'], ['看很遠', '賞鳥']],
  ['夜市', '市場', '攤販很多', ['晚上逛', '小吃'], ['早上買菜', '殺價']],
  ['畢業典禮', '婚禮', '要穿正式', ['學士帽', '撥穗'], ['新娘', '喜帖']],
  ['魔術師', '小丑', '表演給人看', ['變不見', '帽子裡有兔子'], ['紅鼻子', '馬戲團']],
  ['蚊子', '蒼蠅', '討厭的蟲', ['會叮人', '夏天晚上嗡嗡叫'], ['停在食物上', '會搓手']],
  ['吸塵器', '掃把', '打掃用', ['要插電', '吸起來'], ['配畚斗', '用手掃']],
  ['蛋餅', '飯糰', '早餐店有', ['薄薄一張', '加醬油膏'], ['糯米', '包油條']],
];

// 白板拿不到詞：電腦白板只能講一些不會錯的空話（所以很可疑）
export const BLANK_LINES = ['生活中很常見', '我最近才碰過', '很多人都喜歡', '跟朋友有關', '有分很多種', '看個人喜好'];
export const ROLE_NAME = { civ: '平民', spy: '臥底', blank: '白板' };

// 辦公室題庫（摸魚股份有限公司 10F 大會議室）：臥底改叫「抓耙子」（跟老闆打小報告的人），白板是什麼都不知道的「新人」
export const OFFICE_PAIRS = [
  ['週報', '月報', '要交給主管', ['每個禮拜五要交', '寫這週做了什麼'], ['一個月一次', '數字很多']],
  ['加班', '值班', '下班後還在公司', ['事情做不完', '有加班費嗎'], ['大家輪流', '要待命']],
  ['尾牙', '春酒', '公司請吃飯', ['年底辦', '有摸彩'], ['過完年辦', '開工以後']],
  ['老闆', '主管', '要聽他的', ['公司最大', '開會講最久'], ['帶一個部門', '要打考績']],
  ['咖啡', '茶', '提神用', ['要磨豆子', '美式或拿鐵'], ['有茶包', '烏龍綠茶']],
  ['開會', '簡報', '大家擠在會議室', ['一直講不完', '要做會議紀錄'], ['要做投影片', '要上台講']],
  ['影印機', '印表機', '常常卡紙', ['可以印很多份', '放在走廊'], ['接在電腦上', '墨水很貴']],
  ['年終獎金', '加薪', '跟錢有關', ['一年一次', '看公司賺多少'], ['每個月都多', '要跟主管談']],
  ['請假', '曠職', '沒來上班', ['要先跟主管說', '有特休'], ['沒說就不見', '會被記一筆']],
  ['打卡', '簽到', '證明有來', ['刷卡機', '上下班都要'], ['寫名字', '開會用']],
  ['便當', '外送', '午餐吃的', ['自己帶或樓下買', '用微波爐熱'], ['手機點', '等外送員']],
  ['電梯', '樓梯', '上下樓用', ['早上要排隊', '按按鈕'], ['走到喘', '比較健康']],
  ['Email', 'LINE 群組', '傳訊息給同事', ['要寫主旨', '比較正式'], ['一堆貼圖', '已讀不回']],
  ['面試', '試用期', '剛進公司', ['穿正式一點', '要自我介紹'], ['大概三個月', '還不算正式']],
  ['離職', '退休', '不再來上班', ['寫辭呈', '換工作'], ['年紀到了', '領退休金']],
  ['茶水間', '休息室', '偷懶的好地方', ['泡咖啡', '有微波爐'], ['有沙發', '可以躺一下']],
  ['團購', '下午茶', '同事一起訂', ['揪很多人才便宜', '一箱一箱寄來'], ['三點多吃', '輪流請客']],
  ['考績', 'KPI', '被打分數', ['年底才知道', '主管打的'], ['有數字目標', '要達成']],
];
const OFFICE_BLANK = ['公司裡很常見', '我今天才碰到', '老闆很在意', '跟同事有關', '每天都會遇到', '看部門而定'];

// 題庫：第一個（預設）是辦公室
export const DECKS = {
  office: { name: '辦公室（抓耙子）', pairs: OFFICE_PAIRS, roles: { civ: '同事', spy: '抓耙子', blank: '新人' }, blankLines: OFFICE_BLANK },
  life: { name: '生活（臥底）', pairs: WORD_PAIRS, roles: ROLE_NAME, blankLines: BLANK_LINES },
};
export const DECK_IDS = Object.keys(DECKS);
export const BLANK_MIN = 6;        // 至少 6 個人才能加白板（壞人 2 個 vs 平民 4 個起跳）

export function spyCount(n) { return n >= 7 ? 2 : 1; }
// 這場有幾個臥底：有白板時白板頂替第二個臥底，不然壞人太多
export function spiesFor(n, blank = false) { return blank && n >= BLANK_MIN ? 1 : spyCount(n); }

const pick = (rand, list) => list[Math.floor(rand() * list.length)];
const range = (rand, [a, b]) => a + rand() * (b - a);

export class SpyGame {
  // entries: [{ id, name, color, chara, bot }]
  // deck：題庫（'life' 生活、'office' 辦公室）；roles 是這個題庫裡三種身分的叫法
  constructor(entries, { rand = Math.random, talkTime = 20, pairIndex = null, blank = false, deck = 'life' } = {}) {
    this.rand = rand;
    this.talkTime = talkTime;
    this.deck = DECKS[deck] ? deck : 'life';
    const D = DECKS[this.deck];
    this.roles = D.roles;
    this.blankLines = D.blankLines;
    const pairs = D.pairs;
    const idx = pairIndex != null ? pairIndex : Math.floor(rand() * pairs.length);
    const [a, b, shared, ca, cb] = pairs[idx % pairs.length];
    const swap = rand() < 0.5;
    this.civWord = swap ? b : a;
    this.spyWord = swap ? a : b;
    this.clues = { [this.civWord]: [shared, ...(swap ? cb : ca)], [this.spyWord]: [shared, ...(swap ? ca : cb)] };
    const n = entries.length;
    const spies = new Set();
    while (spies.size < Math.min(spiesFor(n, blank), Math.max(1, n - 1))) spies.add(Math.floor(rand() * n));
    let blankAt = -1;
    if (blank && n >= BLANK_MIN) do blankAt = Math.floor(rand() * n); while (spies.has(blankAt));
    const roleOf = (i) => (spies.has(i) ? 'spy' : i === blankAt ? 'blank' : 'civ');
    this.hasBlank = blankAt >= 0;
    this.players = entries.map((e, i) => ({
      id: e.id, name: e.name, color: e.color, chara: e.chara, bot: !!e.bot, lv: e.lv,
      role: roleOf(i), word: { spy: this.spyWord, civ: this.civWord, blank: '' }[roleOf(i)],
      alive: true, vote: null, said: [], outRound: 0,
    }));
    this.voteOrder = [];
    this.maxRounds = Math.max(3, n);
    this.round = 0;
    this.log = [];                       // 電腦玩家講過的線索 [{ id, text, round }]
    this.events = [];
    this.winner = null;
    this.lastReveal = null;
    this.state = 'deal';
    this.timer = SPY.dealTime;
  }

  alive() { return this.players.filter((p) => p.alive); }
  get speaker() { return this.state === 'talk' ? this.order[this.idx] : null; }

  step(dt) {
    if (this.state === 'done') return;
    this.timer -= dt;
    if (this.state === 'deal') {
      if (this.timer <= 0) this.startRound();
    } else if (this.state === 'talk') {
      const p = this.speaker;
      if (p.bot) {
        this.botT -= dt;
        if (this.botT <= 0) { this.botSay(p); this.nextSpeaker(); }
      } else if (this.timer <= 0) this.nextSpeaker();
    } else if (this.state === 'vote') {
      for (const p of this.alive()) {
        if (!p.bot || p.vote) continue;
        p.voteT -= dt;
        if (p.voteT <= 0) this.castVote(p, this.botVote(p));
      }
      if (this.state === 'vote' && this.timer <= 0) this.tally();
    } else if (this.state === 'reveal') {
      if (this.timer <= 0) {
        if (this.winner) { this.state = 'done'; this.events.push({ type: 'done', winner: this.winner }); }
        else this.startRound();
      }
    }
  }

  // 主機按「下一步」：看詞時直接開始、描述時換下一位
  skip() {
    if (this.state === 'deal') this.startRound();
    else if (this.state === 'talk') this.nextSpeaker();
  }

  startRound() {
    this.round++;
    const alive = this.alive();
    const start = Math.floor(this.rand() * alive.length);
    this.order = [...alive.slice(start), ...alive.slice(0, start)];
    this.idx = 0;
    for (const p of this.players) p.vote = null;
    this.events.push({ type: 'round', n: this.round });
    this.startSpeaker();
  }

  startSpeaker() {
    this.state = 'talk';
    this.timer = this.talkTime;
    const p = this.speaker;
    this.botT = p.bot ? range(this.rand, SPY.botTalk) : 0;
    this.events.push({ type: 'speak', id: p.id });
  }

  nextSpeaker() {
    this.idx++;
    if (this.idx >= this.order.length) this.startVote();
    else this.startSpeaker();
  }

  startVote() {
    this.state = 'vote';
    this.timer = SPY.voteTime;
    for (const p of this.alive()) { p.vote = null; p.voteT = range(this.rand, SPY.botVote); }
    this.voteOrder = [];
    this.events.push({ type: 'vote' });
  }

  // 玩家動作：{ a: 'done' }（說完了）或 { a: 'vote', id }。回傳錯誤訊息（成功是 null）
  act(id, m) {
    const p = this.players.find((q) => q.id === id);
    if (!p || !m) return '看不懂的動作';
    if (m.a === 'done') {
      if (this.state !== 'talk' || this.speaker.id !== id) return '還沒輪到你';
      this.nextSpeaker();
      return null;
    }
    if (m.a === 'vote') {
      if (this.state !== 'vote') return '現在不是投票時間';
      if (!p.alive) return '出局的人不能投票';
      if (p.vote) return '已經投過了';
      const t = this.players.find((q) => q.id === m.id);
      if (!t || !t.alive || t.id === id) return '不能投給這個人';
      this.castVote(p, t.id);
      return null;
    }
    return '看不懂的動作';
  }

  castVote(p, targetId) {
    p.vote = targetId;
    this.voteOrder.push({ from: p.id, to: targetId });
    this.events.push({ type: 'voted', id: p.id });
    if (this.alive().every((q) => q.vote)) this.tally();
  }

  tally() {
    const counts = {};
    for (const p of this.alive()) if (p.vote) counts[p.vote] = (counts[p.vote] || 0) + 1;
    const max = Math.max(0, ...Object.values(counts));
    const top = Object.keys(counts).filter((k) => counts[k] === max);
    let out = null;
    if (max > 0 && top.length === 1) {
      out = this.players.find((p) => p.id === top[0]);
      out.alive = false;
      out.outRound = this.round;
    }
    this.winner = this.check();
    // spy：抓到的是壞人（臥底或白板）；role：出局的人的真實身分；votes：照投票順序，開票動畫用
    this.lastReveal = { out: out ? out.id : null, spy: out ? out.role !== 'civ' : false, role: out ? out.role : null, tie: !out, counts, votes: [...this.voteOrder] };
    this.state = 'reveal';
    this.timer = SPY.revealTime;
    this.events.push({ type: 'reveal', ...this.lastReveal, winner: this.winner });
  }

  check() {
    const alive = this.alive();
    const spies = alive.filter((p) => p.role !== 'civ').length;     // 白板跟臥底同一隊
    const civs = alive.length - spies;
    if (spies === 0) return 'civ';
    if (spies >= civs) return 'spy';
    if (this.round >= this.maxRounds) return 'spy';
    return null;
  }

  // ── 電腦玩家 ──
  botSay(p) {
    const used = new Set(this.log.map((l) => l.text));
    if (p.role === 'blank') {
      const text = this.blankLines.find((c) => !used.has(c)) || pick(this.rand, this.blankLines);
      p.said.push(text);
      this.log.push({ id: p.id, text, round: this.round });
      this.events.push({ type: 'say', id: p.id, text });
      return;
    }
    const mine = this.clues[p.word];
    // 平民比較敢講明確的線索；臥底先講大家都能用的那句，混在裡面
    const order = p.role === 'spy' ? [mine[0], ...mine.slice(1)] : this.rand() < 0.6 ? [...mine.slice(1), mine[0]] : mine;
    const text = order.find((c) => !used.has(c)) || pick(this.rand, mine);
    p.said.push(text);
    this.log.push({ id: p.id, text, round: this.round });
    this.events.push({ type: 'say', id: p.id, text });
  }

  botVote(p) {
    const others = this.alive().filter((q) => q !== p);
    if (p.role === 'blank') return pick(this.rand, others).id;
    const mine = new Set(this.clues[p.word]);
    // 講出「我的詞對不上」的線索的人，很可疑
    const odd = others.filter((q) => q.said.some((s) => !mine.has(s)));
    // 電腦不是每次都聽得出來（不然臥底太好抓）
    if (p.role === 'civ' && odd.length && this.rand() < byLv(p, [0.15, 0.3, 0.45])) return pick(this.rand, odd).id;
    if (p.role === 'spy') {
      const civs = others.filter((q) => q.role !== 'spy');
      if (civs.length) return pick(this.rand, civs).id;
    }
    return pick(this.rand, others).id;
  }

  results() {
    return this.players.map((p) => ({
      id: p.id, name: p.name, color: p.color, chara: p.chara, bot: p.bot, role: p.role, word: p.word, alive: p.alive,
      place: (p.role === 'civ') === (this.winner === 'civ') ? 1 : 2, win: this.winner, civWord: this.civWord, spyWord: this.spyWord, rn: this.roles,
    })).sort((a, b) => a.place - b.place || (a.role === 'civ' ? 1 : -1));
  }

  drainEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  finish() {
    if (this.state === 'done') return;
    if (!this.winner) this.winner = this.alive().some((p) => p.role !== 'civ') ? 'spy' : 'civ';
    this.state = 'done';
    this.events.push({ type: 'done', winner: this.winner });
  }
}
