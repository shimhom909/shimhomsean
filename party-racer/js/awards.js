// 頒獎台的搞笑稱號：依照每個人這場的數據頒一個稱號（每人最多一個、每個稱號最多一人）。
// 沒拿到數據稱號的人，依角色個性給一個安慰獎（躺平獎、瞌睡獎…），所以每個人都有稱號。
// giveAwards(game, rows) 會在每一列加上 award: { icon, title, desc }，回傳同一個陣列。

// 每個稱號：val(r) 回傳分數（越大越優先），ok(r) 決定有沒有資格
const AWARDS = {
  brawl: [
    { icon: '🖌️', title: '油漆工獎', desc: '塗地塗最多，牆角都沒放過', val: (r) => r.paint || 0, ok: (r) => (r.paint || 0) >= 5 },
    { icon: '💰', title: '賞金獵人', desc: '打倒最多懸賞目標', val: (r) => r.bounties || 0, ok: (r) => (r.bounties || 0) >= 1 },
    { icon: '⏰', title: '加班狂', desc: '擊倒最多人，下班了還在打', val: (r) => r.ko, ok: (r) => r.ko >= 3 },
    { icon: '🔥', title: '業績長紅獎', desc: '一口氣連續擊倒最多人', val: (r) => r.best, ok: (r) => r.best >= 3 },
    { icon: '🥊', title: '最佳沙包獎', desc: '被打倒最多次，辛苦了', val: (r) => r.deaths, ok: (r) => r.deaths >= 3 },
    { icon: '💥', title: '必殺技推銷員', desc: '必殺技放最多次', val: (r) => r.specials, ok: (r) => r.specials >= 2 },
    { icon: '🐟', title: '摸魚王', desc: '被老闆抓到摸魚最多次', val: (r) => r.caught || 0, ok: (r) => (r.caught || 0) >= 1 },
    { icon: '🐔', title: '抓雞達人', desc: '打中亂跑的雞', val: (r) => r.chickens || 0, ok: (r) => (r.chickens || 0) >= 1 },
    { icon: '🍌', title: '香蕉皮受害者', desc: '踩到最多香蕉皮', val: (r) => r.slips || 0, ok: (r) => (r.slips || 0) >= 1 },
    { icon: '🪳', title: '打不死的小強', desc: '整場一次都沒倒', val: (r) => r.ko + 1, ok: (r) => r.deaths === 0 },
    { icon: '🕊️', title: '和平主義者', desc: '整場沒打倒任何人', val: (r) => -r.deaths, ok: (r) => r.ko === 0 },
  ],
  race: [
    { icon: '🏃', title: '準時下班獎', desc: '第一個衝回家', val: () => 1, ok: (r) => r.place === 1 && r.finished },
    { icon: '🎯', title: '暗箭難防獎', desc: '用道具打中最多台車', val: (r) => r.itemHits, ok: (r) => r.itemHits >= 2 },
    { icon: '🚗', title: '碰碰車之王', desc: '撞別人的車最多次', val: (r) => r.bumps, ok: (r) => r.bumps >= 4 },
    { icon: '🧱', title: '牆壁的好朋友', desc: '撞牆最多次', val: (r) => r.walls, ok: (r) => r.walls >= 4 },
    { icon: '💫', title: '天旋地轉獎', desc: '被打到轉圈最多次', val: (r) => r.spins, ok: (r) => r.spins >= 2 },
    { icon: '⏱️', title: '單圈之王', desc: '跑出最快的一圈', val: (r) => -r.best, ok: (r) => r.best != null },
    { icon: '🐢', title: '慢活獎', desc: '最後一名，慢慢來比較快', val: (r) => r.place, ok: (r, all) => r.place === all.length && all.length > 1 },
  ],
  sumo: [
    { icon: '🏋️', title: '人肉推土機', desc: '把最多人丟出場外', val: (r) => r.ko, ok: (r) => r.ko >= 2 },
    { icon: '💣', title: '自爆王', desc: '最常自己翻出場外', val: (r) => r.selfs, ok: (r) => r.selfs >= 1 },
    { icon: '🥊', title: '最佳沙包獎', desc: '被丟出去最多次', val: (r) => r.falls, ok: (r) => r.falls >= 3 },
    { icon: '🪆', title: '不倒翁', desc: '整場一次都沒掉下去', val: (r) => r.ko + 1, ok: (r) => r.falls === 0 },
    { icon: '🕊️', title: '和平主義者', desc: '一個人都沒丟出去', val: (r) => -r.falls, ok: (r) => r.ko === 0 },
  ],
  soccer: [
    { icon: '⚽', title: '業績達標獎', desc: '進最多球', val: (r) => r.goals, ok: (r) => r.goals >= 2 },
    { icon: '🙈', title: '烏龍王', desc: '把球踢進自家球門', val: (r) => r.own, ok: (r) => r.own >= 1 },
    { icon: '🦵', title: '鏟球狂魔', desc: '鏟倒最多人', val: (r) => r.tackles, ok: (r) => r.tackles >= 2 },
    { icon: '🥅', title: '射門機器', desc: '有進球就是好球', val: (r) => r.goals, ok: (r) => r.goals >= 1 },
    { icon: '🚶', title: '散步獎', desc: '整場在球場上散步', val: () => 1, ok: (r) => r.goals === 0 && r.tackles === 0 && !r.own },
  ],
  dodge: [
    { icon: '🎯', title: '神射手', desc: '打中最多人', val: (r) => r.hits, ok: (r) => r.hits >= 2 },
    { icon: '🧤', title: '接球達人', desc: '接住最多球', val: (r) => r.catches, ok: (r) => r.catches >= 1 },
    { icon: '🦸', title: '救援英雄', desc: '把最多隊友救回內場', val: (r) => r.saves, ok: (r) => r.saves >= 1 },
    { icon: '🥊', title: '最佳沙包獎', desc: '被打到外場最多次', val: (r) => r.outs, ok: (r) => r.outs >= 2 },
    { icon: '💥', title: '必殺技推銷員', desc: '必殺球丟最多次', val: (r) => r.specials, ok: (r) => r.specials >= 1 },
    { icon: '🫥', title: '隱形人', desc: '整場沒被打中也沒打中人', val: () => 1, ok: (r) => r.outs === 0 && r.hits === 0 },
  ],
  raft: [
    { icon: '🏆', title: '求生達人', desc: '撐到終點', val: (r) => r.stars, ok: (r) => r.finished },
    { icon: '⭐', title: '集點卡全滿', desc: '收集最多星星', val: (r) => r.stars, ok: (r) => r.stars >= 3 },
    { icon: '🐸', title: '跳跳虎', desc: '跳最多次', val: (r) => r.jumps, ok: (r) => r.jumps >= 5 },
    { icon: '😱', title: '心臟很大顆', desc: '驚險閃過最多次', val: (r) => r.closes, ok: (r) => r.closes >= 3 },
    { icon: '💦', title: '提早下班獎', desc: '第一個落水', val: (r) => -r.dist, ok: (r) => r.out },
  ],
  fight: [
    { icon: '🏆', title: '機甲之王', desc: '贏最多場', val: (r) => r.wins, ok: (r) => r.wins >= 2 },
    { icon: '🔗', title: '連段工程師', desc: '打出最長的連段', val: (r) => r.combo, ok: (r) => r.combo >= 5 },
    { icon: '💥', title: '必殺技推銷員', desc: '必殺技放最多次', val: (r) => r.supers, ok: (r) => r.supers >= 2 },
    { icon: '✨', title: '完美下班', desc: '一滴血都沒掉就贏了一局', val: (r) => r.perfects, ok: (r) => r.perfects >= 1 },
    { icon: '🤼', title: '過肩摔專家', desc: '摔最多次人', val: (r) => r.throws, ok: (r) => r.throws >= 2 },
    { icon: '🛡️', title: '鐵壁防守', desc: '擋住最多下攻擊', val: (r) => r.blocks, ok: (r) => r.blocks >= 8 },
    { icon: '⚡', title: '人體充電器', desc: '被電到麻痺最多次', val: (r) => r.sleeps, ok: (r) => r.sleeps >= 1 },
    { icon: '🔧', title: '送修中', desc: '機甲被打到要送修', val: (r) => r.losses, ok: (r) => r.losses >= 2 },
  ],
};

// 安慰獎：依角色個性
export const CHARA_AWARDS = {
  cat: { icon: '📋', title: '盡責員工獎', desc: '有來上班就很棒了' },
  dog: { icon: '🐕', title: '路過獎', desc: '剛好經過，順便比一場' },
  rabbit: { icon: '🛌', title: '躺平獎', desc: '能躺就不坐，今天也躺得很好' },
  capybara: { icon: '🍵', title: '佛系獎', desc: '輸贏都是浮雲' },
  raccoon: { icon: '😴', title: '瞌睡獎', desc: '整場都在想睡覺' },
  alpaca: { icon: '🤯', title: '崩潰獎', desc: '崩潰了，但還是撐完了' },
};
const PARTICIPATION = { icon: '🎈', title: '參加獎', desc: '重在參與' };

export const AWARD_GAMES = Object.keys(AWARDS);
export function awardList(game) { return AWARDS[game] || []; }

export function giveAwards(game, rows) {
  const list = AWARDS[game] || [];
  const taken = new Set();
  for (const a of list) {
    let best = null, bestV = -Infinity;
    for (const r of rows) {
      if (taken.has(r.id) || !a.ok(r, rows)) continue;
      const v = a.val(r);
      if (v > bestV) { best = r; bestV = v; }      // 同分時名次前面的人優先（rows 已依名次排好）
    }
    if (best) { best.award = { icon: a.icon, title: a.title, desc: a.desc }; taken.add(best.id); }
  }
  for (const r of rows) if (!taken.has(r.id)) r.award = { ...(CHARA_AWARDS[r.chara] || PARTICIPATION) };
  return rows;
}

// 頒獎台、排行榜上的小獎牌（HTML）
export function awardHTML(a, cls = 'award') {
  if (!a) return '';
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return `<div class="${cls}" title="${esc(a.desc)}"><i>${a.icon}</i><b>${esc(a.title)}</b></div>`;
}
