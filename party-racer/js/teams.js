// 紅藍分隊（足球、躲避球、彩彈戰的塗地模式共用）。
// picks：主機點頭像或玩家在手機上選的隊（Map 或物件：id → 'red' | 'blue'），選了就照選的；
// 其餘的真人照加入順序、電腦最後補，讓兩隊人數盡量一樣。
// 兩隊都至少要有一個人：大家都選同一隊時，把最後一個（優先電腦）換到另一隊。
export const TEAM_IDS = ['red', 'blue'];
export const TEAMS = {
  red: { name: '紅隊', color: '#e23a2c' },
  blue: { name: '藍隊', color: '#2a5db0' },
};
export const otherTeam = (t) => (t === 'red' ? 'blue' : 'red');

export function assignTeams(entries, picks = null) {
  const pickOf = (id) => {
    const v = picks && (picks instanceof Map ? picks.get(id) : picks[id]);
    return v === 'red' || v === 'blue' ? v : null;
  };
  const out = new Map();
  const n = { red: 0, blue: 0 };
  for (const e of entries) {
    const t = pickOf(e.id);
    if (t) { out.set(e.id, t); n[t]++; }
  }
  for (const e of [...entries.filter((x) => !x.bot), ...entries.filter((x) => x.bot)]) {
    if (out.has(e.id)) continue;
    const t = n.red <= n.blue ? 'red' : 'blue';
    out.set(e.id, t);
    n[t]++;
  }
  if (entries.length >= 2) {
    for (const t of TEAM_IDS) {
      if (n[t] > 0) continue;
      const mv = [...entries].reverse().find((e) => e.bot) || entries[entries.length - 1];
      out.set(mv.id, t);
      n[t]++;
      n[otherTeam(t)]--;
    }
  }
  return out;
}
