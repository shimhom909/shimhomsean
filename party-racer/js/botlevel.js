// 電腦強度：0 低、1 中（預設）、2 高。
// 主機等候室選好後，跟著每台電腦的參賽資料（lv）傳進遊戲；各遊戲的電腦用 byLv / lvRange 取對應的數值。
// 中＝平常的強度，高大約是會開到極限、反應很快的老手，低是剛學會玩的新手。
export const BOT_LEVELS = ['低', '中', '高'];
export const DEFAULT_LV = 1;
export const lvOf = (p) => (p && (p.lv === 0 || p.lv === 1 || p.lv === 2) ? p.lv : DEFAULT_LV);
// 從 [低, 中, 高] 挑一個
export const byLv = (p, arr) => arr[lvOf(p)];
// 從 [[低的範圍], [中的範圍], [高的範圍]] 隨機挑一個值
export const lvRange = (p, ranges, rand) => { const [a, b] = ranges[lvOf(p)]; return a + rand() * (b - a); };
