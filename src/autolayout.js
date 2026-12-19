// 自动排布：照片按槽容量分配到各页（BOOK_PLAN 循环复用支持任意页数）；无 AI 时用规则式文案兜底

export const BOOK_PLAN = [
  { tpl: "cover", slots: 1 },
  { tpl: "timeline", slots: 3 },
  { tpl: "timeline", slots: 3 },
  { tpl: "collage", slots: 4 },
];

// 照片顺序填入各页空槽；不够时循环复用（自动排布定位是「给照片就能测整本」）。
// onlyPage：只排这一页——模板档位 cap = max(当前页模板槽数, 当前页照片数)（钳 4）：
//   4 格模板放 3 张留 1 格待填，排布不该降级成 3 格（用户实测）；反过来 3 张散落在
//   1 槽封面该升到 3 格（同日早前实锤）。pageSlots 由调用方按画布统计（空槽占位 +
//   已填槽照片）。photoIds 不凑数：页上照片就排页上照片，槽多留空待填——复制重复
//   照片是无中生有。photoIds 多于槽数时超出部分自然散放（addPhotoObject 无空槽走
//   findFreeSpot）
export function planPages(ids, numPages = BOOK_PLAN.length, onlyPage = null, pagePhotoIds = null, pageSlots = 0) {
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
    const cap = Math.min(4, Math.max(pageSlots ?? 0, own.length, 1));
    const tplByCap = { 1: "cover", 2: "polaroid", 3: "timeline", 4: "collage" };
    const photoIds = [...own];
    for (const id of ids) {
      if (photoIds.length >= cap) break;
      if (!photoIds.includes(id)) photoIds.push(id);
    }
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
