// 自动排布：照片按槽容量分配到各页（BOOK_PLAN 循环复用支持任意页数）；无 AI 时用规则式文案兜底

export const BOOK_PLAN = [
  { tpl: "cover", slots: 1 },
  { tpl: "timeline", slots: 3 },
  { tpl: "timeline", slots: 3 },
  { tpl: "collage", slots: 4 },
];

// 照片顺序填入各页空槽；不够时循环复用（自动排布定位是「给照片就能测整本」）。
// onlyPage：只排这一页（「只排当前页」）——照片从头取（调用方已按未用优先排好序），模板仍按 BOOK_PLAN 页号
export function planPages(ids, numPages = BOOK_PLAN.length, onlyPage = null) {
  if (!ids.length) return [];
  if (onlyPage !== null) {
    const p = BOOK_PLAN[onlyPage % BOOK_PLAN.length];
    return [{
      page: onlyPage,
      tpl: p.tpl,
      photoIds: Array.from({ length: p.slots }, (_, i) => ids[i % ids.length]),
    }];
  }
  let k = 0;
  return Array.from({ length: numPages }, (_, page) => {
    const p = BOOK_PLAN[page % BOOK_PLAN.length];
    const photoIds = [];
    for (let i = 0; i < p.slots; i++) photoIds.push(ids[k++ % ids.length]);
    return { page, tpl: p.tpl, photoIds };
  });
}

const RULE_CAPTIONS = [
  "a good day", "little joy", "so happy together", "summer vibes",
  "sweet moment", "just us", "remember this", "sunday mood",
];
const RULE_STICKERS = ["tape-red", "tape-yellow", "tape-blue", "star-red", "star-blue"];

export function ruleCaption(n) {
  return RULE_CAPTIONS[n % RULE_CAPTIONS.length];
}
export function ruleSticker(n) {
  return RULE_STICKERS[n % RULE_STICKERS.length];
}
