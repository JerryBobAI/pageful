// 自动排布：照片按槽容量分配到各页（BOOK_PLAN 循环复用支持任意页数）；无 AI 时用规则式文案兜底

export const BOOK_PLAN = [
  { tpl: "cover", slots: 1 },
  { tpl: "timeline", slots: 3 },
  { tpl: "timeline", slots: 3 },
  { tpl: "collage", slots: 4 },
];

// 单页档位决策：cap = max(当前页模板槽数, 当前页照片数)（钳 4）——保持已选模板
// 的容量意图（4 格模板放 3 张留 1 格待填，排布不该降级成 3 格——用户实测），
// 反过来 3 张散落在 1 槽封面该升到 3 格（同日早前实锤）。photoIds 不凑数复制
// （无中生有），cap 缺口从库补未用照片（待填格意图），photoIds 多于槽数时超出
// 部分自然散放（addPhotoObject 无空槽走 findFreeSpot）
export function pickPagePlan(allIds, own, pageSlots = 0) {
  const cap = Math.min(4, Math.max(pageSlots ?? 0, own.length, 1));
  // 2 格档用 journal（底部两槽左右并排）——polaroid 上下叠置槽距 40px 装不下
  // caption 的 12px 边距 + 倾角补偿 + 34px 行高（~58px），上槽 caption 必撞下槽
  // 照片（旧 BOOK_PLAN 轮换无 polaroid 没暴露；polaroid 仍是手动模板选项）
  const tplByCap = { 1: "cover", 2: "journal", 3: "timeline", 4: "collage" };
  const photoIds = [...own];
  for (const id of allIds) {
    if (photoIds.length >= cap) break;
    if (!photoIds.includes(id)) photoIds.push(id);
  }
  return { tpl: tplByCap[cap], photoIds };
}

// 照片顺序填入各页空槽；不够时循环复用（自动排布定位是「给照片就能测整本」）。
// onlyPage：只排这一页——档位走 pickPagePlan。pageSlots 由调用方按画布统计
// （空槽占位 + 已填槽照片）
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
    return [{ page: onlyPage, ...pickPagePlan(ids, own, pageSlots) }];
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
