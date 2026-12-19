// 自动排布核心逻辑的排列组合测试（纯函数，node 直跑，零成本）
// 覆盖：pickPagePlan 档位 × 槽数 × 照片数全矩阵 + planPages 单页/整本组合
// 语义（2026-12-19 用户裁决「照片数是权威」）：不补库、不页内复制、槽容量意图保留、
// 散落升档保留。改排布逻辑必须跑：node scripts/test-autolayout.mjs
import { pickPagePlan, planPages, BOOK_PLAN } from "../src/autolayout.js";

let pass = 0, fail = 0;
const ok = (name, actual, expected) => {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a === e) { pass++; console.log(`PASS ${name}`); }
  else { fail++; console.log(`FAIL ${name}\n  expected: ${e}\n  actual:   ${a}`); }
};
const TPL = { 1: "cover", 2: "journal", 3: "timeline", 4: "collage" };
// 期望值构造器：cap = min(4, max(slots, n, 1))，模板跟档位，照片 = own 原样
const expectPlan = (n, slots) => {
  const cap = Math.min(4, Math.max(slots, n, 1));
  return { tpl: TPL[cap], photoIds: Array.from({ length: n }, (_, i) => `p${i + 1}`) };
};

// ── pickPagePlan：own 数 × pageSlots 全矩阵（0..5 × 0..5 的关键代表 + 边界）──
for (let n = 0; n <= 5; n++) {
  for (let slots = 0; slots <= 5; slots++) {
    const own = Array.from({ length: n }, (_, i) => `p${i + 1}`);
    const r = pickPagePlan(["lib1", "lib2"], own, slots);
    ok(`pick own=${n} slots=${slots}`, { tpl: r.tpl, photoIds: r.photoIds }, expectPlan(n, slots));
  }
}

// 显式语义锚点（防矩阵跑过但语义漂移）
ok("3 photos on 1-slot cover upgrades to timeline (no downgrade)",
  pickPagePlan([], ["a", "b", "c"], 1), { tpl: "timeline", photoIds: ["a", "b", "c"] });
ok("4-slot template with 3 photos stays collage, 1 slot left open (no refill)",
  pickPagePlan(["lib-x"], ["a", "b", "c"], 4), { tpl: "collage", photoIds: ["a", "b", "c"] });
ok("no library refill even when library has spare photos",
  pickPagePlan(["lib1", "lib2", "lib3"], ["a"], 4), { tpl: "collage", photoIds: ["a"] });
ok("5 photos cap at 4-slot collage, extras scatter (photoIds untouched)",
  pickPagePlan([], ["a", "b", "c", "d", "e"], 0), { tpl: "collage", photoIds: ["a", "b", "c", "d", "e"] });
ok("2 photos on 1-slot cover upgrades to journal (2-slot)",
  pickPagePlan([], ["a", "b"], 1), { tpl: "journal", photoIds: ["a", "b"] });

// ── planPages：整本模式 ──
// 3 张照片 4 页：每页照片数 = BOOK_PLAN 槽数（页内去重后），无页内重复
{
  const ids = ["a", "b", "c"];
  const plan = planPages(ids, 4);
  ok("book 3 photos 4 pages: page photo counts follow BOOK_PLAN (deduped)",
    plan.map((s) => s.photoIds.length), [1, 3, 3, 3]);
  ok("book 3 photos 4 pages: no in-page duplicates",
    plan.map((s) => new Set(s.photoIds).size === s.photoIds.length), [true, true, true, true]);
  ok("book 3 photos 4 pages: collage (p3) gets 3, not 4",
    plan[3].photoIds.length, 3);
  ok("book 3 photos 4 pages: cross-page reuse still covers every page",
    plan.every((s) => s.photoIds.length > 0), true);
}
// 1 张照片：整本每页 1 张，绝不复制
{
  const plan = planPages(["a"], 4);
  ok("book 1 photo: every page exactly 1 (no in-page copies)",
    plan.map((s) => s.photoIds.length), [1, 1, 1, 1]);
}
// 2 张照片：timeline 3 槽页排 2 张留空（不 a,b,a 复制）
{
  const plan = planPages(["a", "b"], 4);
  ok("book 2 photos: timeline 3-slot pages get 2 (no third copy)",
    [plan[1].photoIds.length, plan[2].photoIds.length], [2, 2]);
  ok("book 2 photos: collage gets 2 (not 4)",
    plan[3].photoIds.length, 2);
}
// 4 张照片：collage 恰好 4 张不重复
{
  const plan = planPages(["a", "b", "c", "d"], 4);
  ok("book 4 photos: collage full 4 distinct",
    plan[3].photoIds.length, 4);
}
// 8 页：轮换表循环 + 照片跨页循环复用
{
  const plan = planPages(["a", "b", "c"], 8);
  ok("book 8 pages: tpl rotation follows BOOK_PLAN",
    plan.map((s) => s.tpl), [0, 1, 2, 3, 0, 1, 2, 3].map((i) => BOOK_PLAN[i].tpl));
  ok("book 8 pages: no in-page duplicates anywhere",
    plan.every((s) => new Set(s.photoIds).size === s.photoIds.length), true);
}
// 空库兜底
ok("book no photos no own: empty plan", planPages([], 4), []);

// ── planPages：单页模式 ──
// 有照片页：走 pickPagePlan（照片权威）
ok("page-only with own photos: photoIds = own, tpl by cap",
  planPages(["lib1", "lib2"], 4, 2, ["a", "b", "c"], 3),
  [{ page: 2, tpl: "timeline", photoIds: ["a", "b", "c"] }]);
// 空照片页：BOOK_PLAN 占位 + 页内去重（2 张填 3 格 → 2 张留空）
ok("page-only empty page 2 photos: timeline gets 2 distinct, slot left open",
  planPages(["a", "b"], 4, 1, [], 0),
  [{ page: 1, tpl: "timeline", photoIds: ["a", "b"] }]);
ok("page-only empty page 1 photo on collage slot: 1 photo, no copies",
  planPages(["a"], 4, 3, [], 0),
  [{ page: 3, tpl: "collage", photoIds: ["a"] }]);
// 全空兜底
ok("page-only no photos no library: empty plan", planPages([], 4, 1, [], 0), []);

console.log(`\nAUTOLAYOUT TESTS: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
