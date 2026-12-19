// 自动排布：照片按槽容量分配到各页（BOOK_PLAN 循环复用支持任意页数）；无 AI 时用规则式文案兜底

export const BOOK_PLAN = [
  { tpl: "cover", slots: 1 },
  { tpl: "timeline", slots: 3 },
  { tpl: "timeline", slots: 3 },
  { tpl: "collage", slots: 4 },
];

// 照片顺序填入各页空槽；不够时循环复用（自动排布定位是「给照片就能测整本」）。
// onlyPage：只排这一页——模板按当前页照片数选（槽容量 >= n 的最小者，绝不丢照片；
// 旧逻辑硬编码 BOOK_PLAN[页号]，3 照片页在页号 0 被重排成 1 槽封面——用户实测）。
// pagePhotoIds：当前页已有照片（优先保留原样重排），不足从 ids 补（调用方已按未用优先排好序）；
// photoIds 多于槽数时超出部分自然散放（addPhotoObject 无空槽走 findFreeSpot）
export function planPages(ids, numPages = BOOK_PLAN.length, onlyPage = null, pagePhotoIds = null) {
  if (!ids.length && !(pagePhotoIds ?? []).length) return [];
  if (onlyPage !== null) {
    const own = pagePhotoIds ?? [];
    if (!own.length) {
      const p = BOOK_PLAN[onlyPage % BOOK_PLAN.length];
      return [{
        page: onlyPage,
        tpl: p.tpl,
        photoIds: Array.from({ length: p.slots }, (_, i) => ids[i % ids.length]),
      }];
    }
    const cap = [1, 2, 3, 4].find((c) => c >= own.length) ?? 4;
    const tplByCap = { 1: "cover", 2: "polaroid", 3: "timeline", 4: "collage" };
    const photoIds = [...own];
    for (const id of ids) {
      if (photoIds.length >= cap) break;
      if (!photoIds.includes(id)) photoIds.push(id);
    }
    while (photoIds.length < cap && photoIds.length) photoIds.push(photoIds[0]);
    return [{ page: onlyPage, tpl: tplByCap[cap], photoIds }];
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
