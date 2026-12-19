// headless 冒烟：加载 → 模板渲染断言 → 上传照片入槽 → 换页 → 导出下载
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("/Users/baoxiehao/Workspace/.tools/browser/node_modules/playwright");

// wrangler dev（本地保真：assets+SPA fallback+子域 302 同线上逻辑）；旧 4176 http.server 无 rewrite 已退役
const BASE = process.env.SMOKE_BASE ?? "http://localhost:8788/tools/pageful";
const OUT = "/tmp/shibook-smoke";
import { mkdirSync } from "node:fs";
mkdirSync(OUT, { recursive: true });

const errors = [];
// 第三方字体 CDN 偶发加载失败（ERR_CONNECTION_CLOSED）按设计被 init 字体竞速容忍——
// 打印但不判失败，不然外部网络抖动会让套件间歇挂红
const warnings = [];
const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
}

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() !== "error") return;
  const url = m.location()?.url ?? "";
  const bucket = /fonts\.googleapis\.com|fonts\.gstatic\.com/.test(url) ? warnings : errors;
  bucket.push(`console: ${m.text()} (${url})`);
});

// 1. 加载 + 模板渲染
// 不等 networkidle：字体 CDN 抖动时连接悬挂重试会让它永不安静（应用不依赖网络安静，后面有 waitForFunction）
await page.goto(BASE, { waitUntil: "domcontentloaded" });
await page.waitForFunction(
  () => window.__shibook && window.__shibook.canvas.getObjects().length >= 7,
  null, { timeout: 15000, polling: 250 }
);
check("cover template rendered (>=7 objects)", true,
  `${await page.evaluate(() => window.__shibook.canvas.getObjects().length)} objects`);

// 引导蒙版会截获物理点击——motion/bold/textEdit 主流程预置「已学会」记账
// （引导行为断言单独在 5.5155 清账重测）；photos/crop 不预置，第 2 节上传/入槽时
// 真实触发，断言后点击关闭
await page.evaluate(() => {
  localStorage.setItem("shibook:coached:motion", "1");
  localStorage.setItem("shibook:coached:bold", "1");
  localStorage.setItem("shibook:coached:textEdit", "1");
});

await page.screenshot({ path: `${OUT}/01-cover.png`, fullPage: false });

// 1.5 库空时点空槽 → 直接弹文件选择（分流：库无可填的图）
{
  const cb = await page.locator(".canvas-container").boundingBox();
  const pt = { x: cb.x + (437 / 874) * cb.width, y: cb.y + (660 / 1240) * cb.height }; // cover slot0 中心
  const [chooser0] = await Promise.all([
    page.waitForEvent("filechooser", { timeout: 5000 }),
    page.mouse.click(pt.x, pt.y),
  ]);
  await chooser0.setFiles([]); // 取消，不选文件
  check("click slot with empty library opens picker directly", true);
}

// 2. 上传照片 → 只进照片库（不自动上页）；点缩略图才添加到当前页
await page.setInputFiles("#file-input", [
  "/tmp/shibook-test-imgs/photo-a.jpg",
  "/tmp/shibook-test-imgs/photo-b.jpg",
]);
await page.waitForFunction(
  () => JSON.parse(localStorage.getItem("shibook:library") ?? "[]").length >= 2,
  null, { timeout: 20000, polling: 250 }
);
const libCount = await page.evaluate(() =>
  window.__shibook.canvas.getObjects().filter((o) => o.kind === "photo").length
);
check("upload goes to library only (no auto-add)", libCount === 0, `${libCount} photo objects on canvas`);

// 2.1 首次上传成功 → 照片库聚光灯引导（真实触发；点击关掉，不截获后续物理点击）
{
  const coachShown = await page.waitForFunction(
    () => !document.getElementById("coach").hidden,
    null, { timeout: 5000, polling: 250 }
  ).then(() => true).catch(() => false);
  const holeHitsLib = await page.evaluate(() => {
    const hr = document.getElementById("coach-hole").getBoundingClientRect();
    const lr = document.getElementById("photo-lib").getBoundingClientRect();
    return hr.left <= lr.left + 2 && hr.right >= lr.right - 2 && hr.top <= lr.top + 2 && hr.bottom >= lr.bottom - 2;
  });
  check("first upload: spotlight coach targets photo library", coachShown && holeHitsLib, `shown=${coachShown} hits=${holeHitsLib}`);
  await page.evaluate(() => document.getElementById("coach").click());
}

// 点两张缩略图 → 入槽（缩略图外层有 .photo-item 包裹删除角标）
await page.click("#photo-lib .photo-item:nth-child(1) img");

// 2.2 首次选中槽内照片 → 裁切手势聚光灯（洞=画布上那张照片；调裁切/⌘移动/双击换图全靠这教）
{
  const cropShown = await page.waitForFunction(
    () => !document.getElementById("coach").hidden,
    null, { timeout: 5000, polling: 250 }
  ).then(() => true).catch(() => false);
  const holeOnCanvas = await page.evaluate(() => {
    const hr = document.getElementById("coach-hole").getBoundingClientRect();
    const cr = document.querySelector(".canvas-container").getBoundingClientRect();
    return hr.left >= cr.left - 8 && hr.right <= cr.right + 8 && hr.width > 40 && hr.height > 40;
  });
  check("first slot photo: spotlight coach targets the photo on canvas", cropShown && holeOnCanvas, `shown=${cropShown} onCanvas=${holeOnCanvas}`);
  await page.evaluate(() => document.getElementById("coach").click());
}

await page.click("#photo-lib .photo-item:nth-child(2) img");
await page.waitForFunction(
  () => window.__shibook.canvas.getObjects().filter((o) => o.kind === "photo").length >= 2,
  null, { timeout: 20000, polling: 250 }
);
const photos = await page.evaluate(() =>
  window.__shibook.canvas.getObjects().filter((o) => o.kind === "photo").length
);
check("click thumbnail adds photos to slots", photos >= 2, `${photos} photo objects`);

await page.screenshot({ path: `${OUT}/02-photos-filled.png` });

// 2.5 槽内照片拖动 = 平移裁切窗（框不动、内容跟手）；裁切偏移落存档
{
  const slotPhoto = () =>
    window.__shibook.canvas.getObjects().find((o) => o.kind === "photo" && (o.slotIndex ?? -1) >= 0);
  const snap = () =>
    page.evaluate(() => {
      const p = window.__shibook.canvas.getObjects().find((o) => o.kind === "photo" && (o.slotIndex ?? -1) >= 0);
      return { left: p.left, top: p.top, angle: p.angle, cropX: p.cropX, cropY: p.cropY };
    });
  const before = await snap();
  const cb = await page.locator(".canvas-container").boundingBox();
  const center = await page.evaluate(() => {
    const p = window.__shibook.canvas.getObjects().find((o) => o.kind === "photo" && (o.slotIndex ?? -1) >= 0);
    return { x: p.left + (p.width * p.scaleX) / 2, y: p.top + (p.height * p.scaleY) / 2 };
  });
  const px = { x: cb.x + (center.x / 874) * cb.width, y: cb.y + (center.y / 1240) * cb.height };
  await page.mouse.move(px.x, px.y);
  await page.mouse.down();
  await page.mouse.move(px.x + 70, px.y + 45, { steps: 10 });
  await page.mouse.up();
  const after = await snap();
  const dCrop = Math.abs(after.cropX - before.cropX) + Math.abs(after.cropY - before.cropY);
  check(
    "slot photo drag pans crop, frame stays put",
    dCrop > 0.5 && after.left === before.left && after.top === before.top,
    `cropΔ(${(after.cropX - before.cropX).toFixed(1)},${(after.cropY - before.cropY).toFixed(1)}) posΔ(${(after.left - before.left).toFixed(1)},${(after.top - before.top).toFixed(1)})`
  );
  await page.waitForTimeout(900); // 存档 debounce 600ms + 余量
  const saved = await page.evaluate(() => {
    const objs = JSON.parse(localStorage.getItem("shibook:page:0") ?? "{}").objects ?? [];
    const p = objs.find((o) => o.kind === "photo" && (o.slotIndex ?? -1) >= 0);
    return { cropX: p?.cropX, cropY: p?.cropY };
  });
  check(
    "panned crop persists to page archive",
    saved.cropX === after.cropX && saved.cropY === after.cropY,
    `saved(${saved.cropX},${saved.cropY})`
  );
  // ⌘Z 撤销：裁切回到居中（object:modified → 历史栈 → loadFromJSON 恢复 cropX/cropY）
  await page.evaluate(() => window.__shibook.undo());
  await page.waitForFunction(
    (x) => {
      const p = window.__shibook.canvas.getObjects().find((o) => o.kind === "photo" && (o.slotIndex ?? -1) >= 0);
      return !!p && Math.abs(p.cropX - x) < 0.5;
    },
    before.cropX, { timeout: 8000, polling: 250 }
  );
  check("undo restores centered crop", true, `cropX back to ${before.cropX}`);
}

// 2.6 ⌘/Ctrl + 拖动 = 移动整张照片（裁切保持）；普通拖动 = 调裁切（框不动，见 2.5）
{
  const before = await page.evaluate(() => {
    const p = window.__shibook.canvas.getObjects().find((o) => o.kind === "photo" && (o.slotIndex ?? -1) >= 0);
    return { left: p.left, top: p.top, cropX: p.cropX };
  });
  const cb = await page.locator(".canvas-container").boundingBox();
  const center = await page.evaluate(() => {
    const p = window.__shibook.canvas.getObjects().find((o) => o.kind === "photo" && (o.slotIndex ?? -1) >= 0);
    return { x: p.left + (p.width * p.scaleX) / 2, y: p.top + (p.height * p.scaleY) / 2 };
  });
  const px = { x: cb.x + (center.x / 874) * cb.width, y: cb.y + (center.y / 1240) * cb.height };
  await page.keyboard.down("Meta");
  await page.mouse.move(px.x, px.y);
  await page.mouse.down();
  await page.mouse.move(px.x - 50, px.y - 30, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.up("Meta");
  const after = await page.evaluate(() => {
    const p = window.__shibook.canvas.getObjects().find((o) => o.kind === "photo" && (o.slotIndex ?? -1) >= 0);
    return { left: p.left, top: p.top, cropX: p.cropX };
  });
  check(
    "⌘ drag moves the whole photo, crop untouched",
    Math.abs(after.left - before.left) > 20 && Math.abs(after.top - before.top) > 10 &&
      Math.abs(after.cropX - before.cropX) < 0.5,
    `posΔ(${(after.left - before.left).toFixed(0)},${(after.top - before.top).toFixed(0)}) cropΔ${(after.cropX - before.cropX).toFixed(1)}`
  );
  // 选中槽内照片 → 右栏「选中对象」下方常驻操作提示；取消选中即隐藏
  const hintVisible = await page.evaluate(() => {
    const el = document.getElementById("sel-hint");
    return !el.hidden && el.textContent.length > 10;
  });
  check("selection hint shown for slot photo", hintVisible);
  await page.evaluate(() => window.__shibook.undo()); // 移动完还原，别污染后续坐标断言
  await page.waitForFunction(
    (x) => {
      const p = window.__shibook.canvas.getObjects().find((o) => o.kind === "photo" && (o.slotIndex ?? -1) >= 0);
      return !!p && Math.abs(p.left - x) < 0.5;
    },
    before.left, { timeout: 8000, polling: 250 }
  );
  const hintHidden = await page.evaluate(() => document.getElementById("sel-hint").hidden);
  check("selection hint hidden after deselect", hintHidden);
}

// 2.7 双击槽内照片 = 弹文件框换图（换图落位走 handleFiles；此处验证入口弹框）
{
  await page.evaluate(() => {
    const fi = document.getElementById("file-input");
    window.__fiClicks = 0;
    fi.click = () => { window.__fiClicks++; };
  });
  const cb = await page.locator(".canvas-container").boundingBox();
  const center = await page.evaluate(() => {
    const p = window.__shibook.canvas.getObjects().find((o) => o.kind === "photo" && (o.slotIndex ?? -1) >= 0);
    return { x: p.left + (p.width * p.scaleX) / 2, y: p.top + (p.height * p.scaleY) / 2 };
  });
  const px = { x: cb.x + (center.x / 874) * cb.width, y: cb.y + (center.y / 1240) * cb.height };
  await page.mouse.dblclick(px.x, px.y);
  const clicks = await page.evaluate(() => window.__fiClicks);
  check("double-click slot photo opens file picker (swap)", clicks === 1, `fileInput.click ×${clicks}`);
  // 真换图：选新文件 → 旧图移除、新图顶替同槽（photo 数不变、photoId 变），undo 还原
  const before = await page.evaluate(() => {
    const p = window.__shibook.canvas.getObjects().find((o) => o.kind === "photo" && (o.slotIndex ?? -1) >= 0);
    return { id: p.photoId };
  });
  await page.setInputFiles("#file-input", "/tmp/shibook-test-imgs/photo-b.jpg");
  await page.waitForFunction(
    (oldId) => {
      const ps = window.__shibook.canvas.getObjects().filter((o) => o.kind === "photo" && (o.slotIndex ?? -1) >= 0);
      return ps.length === 1 && ps[0].photoId !== oldId;
    },
    before.id, { timeout: 8000, polling: 250 }
  );
  await page.evaluate(() => window.__shibook.undo());
  await page.waitForFunction(
    (oldId) => {
      const ps = window.__shibook.canvas.getObjects().filter((o) => o.kind === "photo" && (o.slotIndex ?? -1) >= 0);
      return ps.length === 1 && ps[0].photoId === oldId;
    },
    before.id, { timeout: 8000, polling: 250 }
  );
  await page.mouse.click(cb.x + 20, cb.y + 20); // 点空白清 pendingSlot 残留
  await page.evaluate(() => delete document.getElementById("file-input").click); // 还原原生 click，别污染后续用例
}

// 3. 贴纸添加
await page.click("#sticker-grid button:nth-child(1)");
await page.waitForFunction(() => {
  const c = window.__shibook.canvas;
  return c.getObjects().some((o) => o.kind !== "photo" && o.kind !== "slot" && o.kind !== "slot-hint" && o.type === "image");
}, null, { timeout: 8000, polling: 250 });
check("sticker added", true);

// 4. 换页 → timeline 模板
await page.click("#tabs button:nth-child(2)");
await page.waitForFunction(
  () => window.__shibook.currentRef() === 1 &&
    window.__shibook.canvas.getObjects().filter((o) => o.kind === "slot").length === 3,
  null, { timeout: 10000, polling: 250 }
);
check("page 2 timeline slots (3)", true);
await page.screenshot({ path: `${OUT}/03-page2-timeline.png` });

// 4.5 库有图时点空槽：不弹文件框 → 槽进待填高亮 → 点左侧库图填充（分流：库空才直接弹框，见 1.5）
const canvasBox = await page.locator(".canvas-container").boundingBox();
const toScreen = ({ x, y }) => ({
  x: canvasBox.x + (x / 874) * canvasBox.width,
  y: canvasBox.y + (y / 1240) * canvasBox.height,
});
const slot0Click = toScreen({ x: 405, y: 310 }); // timeline slot 0 (190,170,430×280) 中心
let pickerOpened = false;
page.once("filechooser", () => { pickerOpened = true; });
await page.mouse.click(slot0Click.x, slot0Click.y);
await page.waitForTimeout(900); // 旧版此时文件框已弹；新行为不该弹
const slotPulsed = await page.evaluate(() => {
  const s = window.__shibook.canvas.getObjects().find((o) => o.kind === "slot" && o.slotIndex === 0);
  return !!s && s.stroke === "#c25e5e" && s.strokeWidth === 4;
});
check("click slot with photos in library: no picker, slot pulses", !pickerOpened && slotPulsed,
  `picker=${pickerOpened} pulsed=${slotPulsed}`);
// 点库第一张缩略图 → 填进待填槽（而非落到画布中心）
await page.click("#photo-lib .photo-item img");
await page.waitForFunction(
  () => window.__shibook.canvas.getObjects().filter((o) => o.kind === "photo").length >= 1,
  null, { timeout: 20000, polling: 250 }
);
const clickFilled = await page.evaluate(() => {
  const p = window.__shibook.canvas.getObjects().find((o) => o.kind === "photo");
  return !!p && Math.abs(p.left - 190) < 30 && Math.abs(p.top - 170) < 30;
});
check("library click fills the pulsing slot (not canvas center)", clickFilled);

// 4.6 拖拽图片文件落到第二个槽 → 落点入槽
const slot1Drop = toScreen({ x: 405, y: 650 }); // timeline slot 1 (190,510,430×280) 中心
await page.evaluate(async ({ cx, cy }) => {
  const cv = document.createElement("canvas");
  cv.width = 800; cv.height = 600;
  const g = cv.getContext("2d");
  g.fillStyle = "#3a7"; g.fillRect(0, 0, 800, 600);
  const blob = await new Promise((r) => cv.toBlob(r, "image/jpeg"));
  const dt = new DataTransfer();
  dt.items.add(new File([blob], "drop.jpg", { type: "image/jpeg" }));
  const ev = new DragEvent("drop", { bubbles: true, cancelable: true, clientX: cx, clientY: cy });
  Object.defineProperty(ev, "dataTransfer", { value: dt });
  window.dispatchEvent(ev);
}, { cx: slot1Drop.x, cy: slot1Drop.y });
await page.waitForFunction(
  () => window.__shibook.canvas.getObjects().filter((o) => o.kind === "photo").length >= 2,
  null, { timeout: 20000, polling: 250 }
);
const dropFilled = await page.evaluate(() => {
  const ps = window.__shibook.canvas.getObjects().filter((o) => o.kind === "photo");
  const p = ps[ps.length - 1];
  return !!p && Math.abs(p.left - 190) < 30 && Math.abs(p.top - 510) < 30;
});
check("drop image file onto slot fills that slot", dropFilled);

// 4.7 拖到无空槽处（已填槽上方）→ 第一张自由散放在松手点（此前静默进库不上页）
const freeDrop = toScreen({ x: 405, y: 310 }); // 已填 slot 0 中心：slotAtPoint 过滤已用槽 → 自由放
await page.evaluate(async ({ cx, cy }) => {
  const cv = document.createElement("canvas");
  cv.width = 800; cv.height = 600;
  const g = cv.getContext("2d");
  g.fillStyle = "#73a"; g.fillRect(0, 0, 800, 600);
  const blob = await new Promise((r) => cv.toBlob(r, "image/jpeg"));
  const dt = new DataTransfer();
  dt.items.add(new File([blob], "free.jpg", { type: "image/jpeg" }));
  const ev = new DragEvent("drop", { bubbles: true, cancelable: true, clientX: cx, clientY: cy });
  Object.defineProperty(ev, "dataTransfer", { value: dt });
  window.dispatchEvent(ev);
}, { cx: freeDrop.x, cy: freeDrop.y });
await page.waitForFunction(
  () => window.__shibook.canvas.getObjects().some((o) => o.kind === "photo" && o.slotIndex === -1),
  null, { timeout: 20000, polling: 250 }
);
const freePlaced = await page.evaluate(() => {
  const p = window.__shibook.canvas.getObjects().find((o) => o.kind === "photo" && o.slotIndex === -1);
  return !!p && Math.abs(p.left - 405) < 30 && Math.abs(p.top - 310) < 30;
});
check("drop onto no-slot area floats free at drop point", freePlaced);
await page.evaluate(() => window.__shibook.undo()); // 还原，别污染后续模板切换断言
await page.waitForFunction(
  () => !window.__shibook.canvas.getObjects().some((o) => o.kind === "photo" && o.slotIndex === -1),
  null, { timeout: 8000, polling: 250 }
);

// 4.8 拖库照片缩略图到已填槽上方 → 落在松手点（dragstart 带照片 id，与拖文件同语法）
const libDragDrop = toScreen({ x: 405, y: 310 });
const dragPhotoId = await page.evaluate(async ({ cx, cy }) => {
  const libId = JSON.parse(localStorage.getItem("shibook:library"))[0].id;
  const dt = new DataTransfer();
  dt.setData("application/x-pageful-photo", libId);
  const ev = new DragEvent("drop", { bubbles: true, cancelable: true, clientX: cx, clientY: cy });
  Object.defineProperty(ev, "dataTransfer", { value: dt });
  window.dispatchEvent(ev);
  return libId;
}, { cx: libDragDrop.x, cy: libDragDrop.y });
await page.waitForFunction(
  () => window.__shibook.canvas.getObjects().some((o) => o.kind === "photo" && o.slotIndex === -1),
  null, { timeout: 20000, polling: 250 }
);
const dragPlaced = await page.evaluate((wantId) => {
  const p = window.__shibook.canvas.getObjects().find((o) => o.kind === "photo" && o.slotIndex === -1);
  return !!p && p.photoId === wantId && Math.abs(p.left - 405) < 30 && Math.abs(p.top - 310) < 30;
}, dragPhotoId);
check("library thumbnail drag floats free at drop point", dragPlaced);
await page.evaluate(() => window.__shibook.undo());
await page.waitForFunction(
  () => !window.__shibook.canvas.getObjects().some((o) => o.kind === "photo" && o.slotIndex === -1),
  null, { timeout: 8000, polling: 250 }
);
await page.screenshot({ path: `${OUT}/04-page2-dragdrop.png` });

// 4.7 有内容时换模板弹确认；取消则不动
await page.click("#tpl-grid button:nth-child(1)"); // Cover 模板
await page.waitForFunction(
  () => document.getElementById("modal-confirm").classList.contains("show"),
  null, { timeout: 5000, polling: 250 }
);
await page.click("#btn-cf-no");
const kept = await page.evaluate(() =>
  window.__shibook.canvas.getObjects().filter((o) => o.kind === "photo").length
);
check("template switch asks confirm, cancel keeps page", kept === 2, `${kept} photos kept`);

// 4.8 确认换模板 → 本页重做但照片复用（2 张：1 张填 cover 的槽，1 张散放）
await page.click("#tpl-grid button:nth-child(1)");
await page.waitForFunction(
  () => document.getElementById("modal-confirm").classList.contains("show"),
  null, { timeout: 5000, polling: 250 }
);
await page.click("#btn-cf-yes");
await page.waitForFunction(
  (n) => window.__shibook.canvas.getObjects().filter((o) => o.kind === "photo").length === n,
  2, { timeout: 8000, polling: 250 }
);
const reused = await page.evaluate(() =>
  window.__shibook.canvas.getObjects().filter((o) => o.kind === "photo").every((o) => Number.isFinite(o.left))
);
check("confirm redo re-fills photos into new template", reused, "2 photos kept on cover");

// 4.9 撤销/重做：加贴纸 → ⌘Z 移除 → ⌘⇧Z 恢复
await page.click("#sticker-grid button:nth-child(1)");
await page.waitForFunction(
  () => window.__shibook.canvas.getObjects().some((o) => o.kind === "sticker"),
  null, { timeout: 8000, polling: 250 }
);
const afterAdd = await page.evaluate(() => window.__shibook.canvas.getObjects().length);
await page.keyboard.press("Meta+z");
await page.waitForFunction(
  (n) => window.__shibook.canvas.getObjects().length < n,
  afterAdd, { timeout: 8000, polling: 250 }
);
check("cmd+z undoes sticker add", true);
await page.keyboard.press("Meta+Shift+z");
await page.waitForFunction(
  (n) => window.__shibook.canvas.getObjects().length >= n,
  afterAdd, { timeout: 8000, polling: 250 }
);
check("cmd+shift+z redoes", true);

// 5. 回页 1 → 持久化恢复
await page.click("#tabs button:nth-child(1)");
await page.waitForFunction(
  () => window.__shibook.currentRef() === 0 &&
    window.__shibook.canvas.getObjects().filter((o) => o.kind === "photo").length >= 2,
  null, { timeout: 10000, polling: 250 }
);
check("page 1 restored from localStorage (photos persist)", true);

// 5.5 设置弹层开关（语言/AI/版本/购买状态；无成本，不调真 API）
await page.click("#btn-settings");
await page.waitForFunction(
  () => document.getElementById("modal-settings").classList.contains("show"),
  null, { timeout: 5000, polling: 250 }
);
await page.click("#btn-settings-close");
check("settings modal opens/closes", true);

// 5.51 顶栏单一导出入口 + 文字深浅按钮 + 字体 swatch + 贴纸 36
const exportBtnText = await page.evaluate(() => document.getElementById("btn-export").textContent);
const hasPaidBtn = await page.evaluate(() => !!document.getElementById("btn-paid"));
check("single Export button (paid entry moved to settings)", exportBtnText === "Export" && !hasPaidBtn, exportBtnText);
const inkDisabled = await page.evaluate(() => document.getElementById("btn-ink").disabled);
check("ink toggle present, disabled without text selection", inkDisabled === true);
const enSwatches = await page.evaluate(() => document.querySelectorAll("#font-row-en .font-sw").length);
const zhSwatches = await page.evaluate(() => document.querySelectorAll("#font-row-zh .font-sw").length);
check("handwriting font swatches (EN 3 + ZH 4)", enSwatches === 3 && zhSwatches === 4, `en:${enSwatches} zh:${zhSwatches}`);
const stickerCount = await page.evaluate(() => document.querySelectorAll("#sticker-grid button").length);
check("stickers expanded to 36", stickerCount === 36, `${stickerCount}`);

// 5.515 贴纸拖放：dragstart 带 sticker id → drop 落点入画布，尺寸归一（最大边≈120px，与预览观感对齐）
// 注：第 3 节已在本页放过一个贴纸，计数基线 stBase，undo 后回基线即可
const stBase = await page.evaluate(() =>
  window.__shibook.canvas.getObjects().filter((o) => o.kind === "sticker").length
);
const stDrop = toScreen({ x: 405, y: 310 });
const stInfo = await page.evaluate(async ({ cx, cy }) => {
  const b = document.querySelector("#sticker-grid button");
  const dt = new DataTransfer();
  b.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer: dt }));
  const stickerId = dt.getData("application/x-pageful-sticker");
  if (!stickerId) return { why: "dragstart 未带 sticker id" };
  const ev = new DragEvent("drop", { bubbles: true, cancelable: true, clientX: cx, clientY: cy });
  Object.defineProperty(ev, "dataTransfer", { value: dt });
  window.dispatchEvent(ev);
  await new Promise((r) => setTimeout(r, 1200)); // 等贴纸图加载 + 入场动画收尾
  const s = window.__shibook.canvas.getObjects().filter((o) => o.kind === "sticker").pop();
  if (!s) return { why: "drop 后画布无贴纸" };
  return {
    count: window.__shibook.canvas.getObjects().filter((o) => o.kind === "sticker").length,
    maxSide: Math.round(Math.max(s.width * s.scaleX, s.height * s.scaleY)),
    left: Math.round(s.left), top: Math.round(s.top),
  };
}, { cx: stDrop.x, cy: stDrop.y });
check("sticker drag drops at point, per-sticker size (tape px=140)",
  stInfo.count === stBase + 1 && stInfo.maxSide > 0 && stInfo.maxSide <= 145 && Math.abs(stInfo.left - 405) < 40 && Math.abs(stInfo.top - 310) < 40,
  JSON.stringify(stInfo));

// 5.516 微动：选中贴纸出四档按钮 → 浮动真的在动 + motion 随快照序列化 + 呼吸挂 shadow
const motionInfo = await page.evaluate(async () => {
  const c = window.__shibook.canvas;
  const s = c.getObjects().find((o) => o.kind === "sticker");
  if (!s) return { why: "no sticker" };
  c.setActiveObject(s);
  if (document.getElementById("motion-row").hidden) return { why: "motion-row hidden" };
  document.getElementById("motion-float").click();
  const tops = [];
  for (let i = 0; i < 8; i++) {
    await new Promise((r) => setTimeout(r, 150));
    tops.push(s.top); // 8×150ms 采样取极差：随机相位 + 单窗采样会小概率撞同值（flaky 实锤）
  }
  const serialized = JSON.stringify(c.toObject(["kind", "slotIndex", "photoId", "motion"]));
  document.getElementById("motion-glow").click();
  const blurs = [];
  for (let i = 0; i < 8; i++) {
    await new Promise((r) => setTimeout(r, 150));
    blurs.push(s.shadow?.blur ?? -1); // 采样 1.2s（约 42% 周期），双采样可能撞上相近相位
  }
  document.getElementById("motion-none").click();
  c.discardActiveObject();
  return {
    floated: Math.max(...tops) - Math.min(...tops) > 0.5,
    serializedMotion: /"motion":"float"/.test(serialized),
    breathing: blurs[0] >= 0 && Math.max(...blurs) - Math.min(...blurs) > 0.5,
  };
});
check("sticker motion: float animates + serializes, glow breathes",
  motionInfo.floated === true && motionInfo.serializedMotion === true && motionInfo.breathing === true,
  JSON.stringify(motionInfo));
await page.evaluate(() => window.__shibook.undo()); // 移除测试贴纸，别污染后续断言
await page.waitForFunction(
  (n) => window.__shibook.canvas.getObjects().filter((o) => o.kind === "sticker").length === n,
  stBase, { timeout: 8000, polling: 250 }
);

// 5.5155 聚光灯新手引导：清记账 → 选贴纸 → #coach 蒙版弹出且挖洞盖住 motion-row +
// 文案非空 → 点击蒙版消失 + 记账 → 再选不弹；选文字 → bold 引导弹 → 点击关 + 记账
const coachInfo = await page.evaluate(async () => {
  localStorage.removeItem("shibook:coached:motion");
  localStorage.removeItem("shibook:coached:bold");
  const c = window.__shibook.canvas;
  const s = c.getObjects().find((o) => o.kind === "sticker");
  if (!s) return { why: "no sticker" };
  const coach = document.getElementById("coach");
  const hole = document.getElementById("coach-hole");
  const tip = document.getElementById("coach-tip");
  c.setActiveObject(s);
  await new Promise((r) => setTimeout(r, 150));
  const shown = !coach.hidden;
  const row = document.getElementById("motion-row");
  const hr = hole.getBoundingClientRect();
  const rr = row.getBoundingClientRect();
  const holeCovers = shown && hr.left <= rr.left + 2 && hr.right >= rr.right - 2
    && hr.top <= rr.top + 2 && hr.bottom >= rr.bottom - 2;
  const tipText = tip.textContent;
  coach.click(); // 点击蒙版 = 学会
  const dismissed = coach.hidden && localStorage.getItem("shibook:coached:motion") === "1";
  c.discardActiveObject();
  await new Promise((r) => setTimeout(r, 80));
  c.setActiveObject(s);
  await new Promise((r) => setTimeout(r, 120));
  const again = !coach.hidden; // 已记账不再弹
  c.discardActiveObject();
  // bold 引导也测掉并关闭——不关会截获后续物理点击
  localStorage.removeItem("shibook:coached:bold");
  const txt = c.getObjects().find((o) => o.isType?.("i-text"));
  c.setActiveObject(txt);
  await new Promise((r) => setTimeout(r, 120));
  const boldShown = !coach.hidden;
  coach.click();
  const boldMarked = coach.hidden && localStorage.getItem("shibook:coached:bold") === "1";
  c.discardActiveObject();
  // textEdit 引导：加文字 → 洞指向画布上的文字本体（加文字不自动进编辑态）
  localStorage.removeItem("shibook:coached:textEdit");
  const textsBefore = c.getObjects().filter((o) => o.isType?.("i-text")).length;
  document.getElementById("btn-title").click(); // 合成点击加 Big title
  await new Promise((r) => setTimeout(r, 120));
  const teShown = !coach.hidden;
  const cr = document.querySelector(".canvas-container").getBoundingClientRect();
  const hr2 = document.getElementById("coach-hole").getBoundingClientRect();
  const teOnCanvas = teShown && hr2.left >= cr.left - 8 && hr2.right <= cr.right + 8 && hr2.width > 30;
  coach.click();
  const teMarked = coach.hidden && localStorage.getItem("shibook:coached:textEdit") === "1";
  const texts = c.getObjects().filter((o) => o.isType?.("i-text"));
  c.remove(texts[texts.length - 1]); // 清掉测试文字
  c.discardActiveObject();
  return { shown, holeCovers, tipLen: tipText.length, dismissed, again, boldShown, boldMarked, teShown, teOnCanvas, teMarked, textsBefore };
});
check("spotlight coach: target highlighted, click dismisses + marks, never again",
  coachInfo.shown === true && coachInfo.holeCovers === true && coachInfo.tipLen > 6
    && coachInfo.dismissed === true && coachInfo.again === false
    && coachInfo.boldShown === true && coachInfo.boldMarked === true
    && coachInfo.teShown === true && coachInfo.teOnCanvas === true && coachInfo.teMarked === true
    && coachInfo.textsBefore >= 1,
  JSON.stringify(coachInfo));

// 5.517 加粗开关：选中标题（预设 700）→ 切 400 → 再切回 700
const boldInfo = await page.evaluate(() => {
  const c = window.__shibook.canvas;
  const txt = c.getObjects().find((o) => o.isType?.("i-text"));
  if (!txt) return { why: "no text" };
  c.setActiveObject(txt);
  const btn = document.getElementById("btn-bold");
  if (btn.disabled) return { why: "btn-bold disabled with text selected" };
  const w0 = Number(txt.fontWeight ?? 400);
  btn.click();
  const w1 = Number(txt.fontWeight);
  btn.click();
  const w2 = Number(txt.fontWeight);
  c.discardActiveObject();
  return { w0, w1, w2 };
});
check("bold toggle flips fontWeight both ways",
  boldInfo.w0 >= 600 && boldInfo.w1 < 600 && boldInfo.w2 >= 600, JSON.stringify(boldInfo));

// 5.518 自定义模板（脱敏版式）：存 → json 无 idb:/无原文 → 新页应用 → 照片位变空槽 → 删页+清档
const tplPhotosBefore = await page.evaluate(() =>
  window.__shibook.canvas.getObjects().filter((o) => o.kind === "photo").length
);
const tplSecret = "我家宝贝12月28日生日快乐"; // 模拟用户改写的隐私文字，存档后全文级检查不得出现
await page.evaluate((s) => {
  const c = window.__shibook.canvas;
  const t = c.getObjects().find((o) => o.isType?.("i-text"));
  if (t) { t.set({ text: s }); c.discardActiveObject(); }
}, tplSecret);
await page.evaluate(() => document.getElementById("btn-save-tpl").click());
await page.waitForFunction(
  () => JSON.parse(localStorage.getItem("shibook:user-tpls") ?? "[]").length === 1,
  null, { timeout: 8000, polling: 250 }
);
const tplInfo = await page.evaluate((secret) => {
  const mine = JSON.parse(localStorage.getItem("shibook:user-tpls"))[0];
  const raw = mine.json;
  const j = JSON.parse(raw);
  const allowed = new Set(["BIG TITLE", "write something…", "note here", "大标题", "写点什么…", "随手记一笔"]);
  const isText = (o) => ["itext", "textbox", "text"].includes(String(o.type ?? "").toLowerCase().replace(/[-_]/g, ""));
  const textObjs = j.objects.filter((o) => isText(o) && o.kind !== "slot-hint");
  return {
    hasShot: !!mine.shot,
    leakedIdbRef: raw.includes("idb:"),
    leakedSecret: raw.includes(secret),
    tplPhotos: j.objects.filter((o) => o.kind === "photo").length,
    tplSlots: j.objects.filter((o) => o.kind === "slot").length,
    // 甄别计数：命中 0 说明 type 判断失配（fabric v6 输出 "IText"），断言盲区会假绿
    textCount: textObjs.length,
    textLeak: textObjs.some((o) => !allowed.has(o.text)),
    // 中文隐私串（含汉字）必须脱敏成中文占位，不能出英文
    zhPlaceholder: textObjs.some((o) => o.text === "随手记一笔" || o.text === "写点什么…" || o.text === "大标题"),
  };
}, tplSecret);
check("save page as sanitized template (no photo refs, no secrets, zh→zh placeholders, empty slots)",
  tplPhotosBefore >= 2 && tplInfo.hasShot && !tplInfo.leakedIdbRef && !tplInfo.leakedSecret && tplInfo.tplPhotos === 0 && tplInfo.tplSlots >= 2 && tplInfo.textCount >= 1 && !tplInfo.textLeak && tplInfo.zhPlaceholder,
  JSON.stringify(tplInfo));
await page.click(".tab-add");
await page.waitForFunction(
  () => document.querySelectorAll("#tabs .tab:not(.tab-add)").length === 5,
  null, { timeout: 5000, polling: 250 }
);
const tplApplied = await page.evaluate(async () => {
  const btns = document.querySelectorAll("#tpl-grid button");
  btns[btns.length - 1].click(); // 最后一张 = 用户模板卡
  await new Promise((r) => setTimeout(r, 1500)); // loadFromJSON + 槽位重建
  const c = window.__shibook.canvas;
  return {
    photos: c.getObjects().filter((o) => o.kind === "photo").length,
    slots: c.getObjects().filter((o) => o.kind === "slot").length,
    total: c.getObjects().length,
  };
});
check("apply sanitized custom template: photos become empty slots",
  tplApplied.photos === 0 && tplApplied.slots >= 2, JSON.stringify(tplApplied));
await page.evaluate(() => document.querySelectorAll("#tabs .tab:not(.tab-add)")[4].querySelector(".tab-del").click());
await page.waitForFunction(
  () => document.getElementById("modal-confirm").classList.contains("show"),
  null, { timeout: 5000, polling: 250 }
);
await page.click("#btn-cf-yes");
await page.waitForFunction(
  () => document.querySelectorAll("#tabs .tab:not(.tab-add)").length === 4,
  null, { timeout: 5000, polling: 250 }
);
await page.evaluate(() => localStorage.setItem("shibook:user-tpls", "[]"));
// 删当前页后 current 落在第 4 页——切回第 1 页，5.52 起的照片断言数的是 cover
await page.evaluate(() => document.querySelectorAll("#tabs .tab:not(.tab-add)")[0].click());
await page.waitForFunction(
  () => window.__shibook.currentRef() === 0,
  null, { timeout: 5000, polling: 250 }
);

// 5.52 库照片删除：hover ✕ 角标 → 库减一，页面上已放置副本保留
const libBefore = await page.evaluate(() => JSON.parse(localStorage.getItem("shibook:library") ?? "[]").length);
await page.evaluate(() => document.querySelector("#photo-lib .photo-del").click());
await page.waitForFunction(
  (n) => JSON.parse(localStorage.getItem("shibook:library") ?? "[]").length === n - 1,
  libBefore, { timeout: 8000, polling: 250 }
);
const photosOnCanvas = await page.evaluate(() =>
  window.__shibook.canvas.getObjects().filter((o) => o.kind === "photo").length
);
check("library photo delete keeps placed copies", photosOnCanvas >= 2, `${photosOnCanvas} photos still on page`);

// 5.53 新建页 = 空白模板页；页签 hover ✕ + 确认删除
await page.click(".tab-add");
await page.waitForFunction(
  () => document.querySelectorAll("#tabs .tab:not(.tab-add)").length === 5,
  null, { timeout: 5000, polling: 250 }
);
const fresh = await page.evaluate(() => ({
  photos: window.__shibook.canvas.getObjects().filter((o) => o.kind === "photo").length,
  slots: window.__shibook.canvas.getObjects().filter((o) => o.kind === "slot").length,
}));
check("new page is blank template", fresh.photos === 0 && fresh.slots === 3, JSON.stringify(fresh));
await page.evaluate(() => document.querySelectorAll("#tabs .tab:not(.tab-add)")[4].querySelector(".tab-del").click());
await page.waitForFunction(
  () => document.getElementById("modal-confirm").classList.contains("show"),
  null, { timeout: 5000, polling: 250 }
);
// 先取消一次：弹层文案是删除文案，且页面数不变
const delH = await page.evaluate(() => document.getElementById("cf-h").textContent);
await page.click("#btn-cf-no");
await page.waitForFunction(
  () => !document.getElementById("modal-confirm").classList.contains("show"),
  null, { timeout: 5000, polling: 250 }
);
const tabsAfterCancel = await page.evaluate(() =>
  document.querySelectorAll("#tabs .tab:not(.tab-add)").length
);
check("tab ✕ cancel keeps page + shows delete copy", delH.includes("Remove this page") && tabsAfterCancel === 5, delH);
// 再确认删除
await page.evaluate(() => document.querySelectorAll("#tabs .tab:not(.tab-add)")[4].querySelector(".tab-del").click());
await page.waitForFunction(
  () => document.getElementById("modal-confirm").classList.contains("show"),
  null, { timeout: 5000, polling: 250 }
);
await page.click("#btn-cf-yes");
await page.waitForFunction(
  () => document.querySelectorAll("#tabs .tab:not(.tab-add)").length === 4 &&
    window.__shibook.currentRef() === 3,
  null, { timeout: 8000, polling: 250 }
);
check("tab ✕ removes page after confirm, archive keys shift", true);

// 5.54 共用确认弹层无文案残留 + 换模板照片复用：删页弹过之后再换模板
await page.click("#tabs button:nth-child(1)");
await page.waitForFunction(
  () => window.__shibook.currentRef() === 0,
  null, { timeout: 8000, polling: 250 }
);
await page.waitForTimeout(400); // currentRef 同步先改，restoreState 异步恢复——等恢复完再换模板，扫描不撞恢复中
await page.click("#tpl-grid button:nth-child(2)");
await page.waitForFunction(
  () => document.getElementById("modal-confirm").classList.contains("show"),
  null, { timeout: 5000, polling: 250 }
);
const tplH = await page.evaluate(() => document.getElementById("cf-h").textContent);
const tplYes = await page.evaluate(() => document.getElementById("btn-cf-yes").textContent);
check("shared confirm modal shows template copy (no leftover)", tplH.includes("template") && tplYes.includes("Redo"), `${tplH} / ${tplYes}`);
await page.click("#btn-cf-yes");
// 页 0 原有 2 张照片，但 5.52 删过库中 photo-a 的 IndexedDB 记录（页面副本仍在）：
// 复用走页上图像源兜底（pagePhotoSrc，删库不删页上副本）→ 2 张全重填，
// timeline 3 槽占 2 剩 1 空槽占位
await page.waitForFunction(
  () => window.__shibook.canvas.getObjects().filter((o) => o.kind === "photo").length === 2 &&
    window.__shibook.canvas.getObjects().filter((o) => o.kind === "slot").length === 1,
  null, { timeout: 10000, polling: 250 }
);
check("template switch re-fills photos (deleted-library photo recovered)", true);

// 5.6 自动排布：再传 2 张凑 4 张 → 一键铺满整本（规则式，无 AI KEY）
await page.setInputFiles("#file-input", [
  "/tmp/shibook-test-imgs/photo-a.jpg",
  "/tmp/shibook-test-imgs/photo-b.jpg",
]);
await page.waitForFunction(
  () => JSON.parse(localStorage.getItem("shibook:library") ?? "[]").length >= 4,
  null, { timeout: 20000, polling: 250 }
);
// 整本排布前的各页照片基线：新语义下有照片页档位跟页走（p_i >= 排布前该页照片数），
// 空页走 BOOK_PLAN 轮换（>=1）
const beforeP = await page.evaluate(() =>
  [0, 1, 2, 3].map((p) =>
    (JSON.parse(localStorage.getItem(`shibook:page:${p}`) ?? "{}").objects ?? [])
      .filter((o) => o.kind === "photo").length
  )
);
await page.click("#btn-auto");
await page.waitForFunction(
  () => document.getElementById("modal-confirm").classList.contains("show"),
  null, { timeout: 5000, polling: 250 }
);
// 新交互链：上=This page only（默认），点下=Whole book → 二次确认弹层（cf-h 文本变化为证）→ 确认
await page.click("#btn-cf-no");
await page.waitForFunction(
  () => /whole book|排布整本/.test(document.getElementById("cf-h").textContent),
  null, { timeout: 5000, polling: 250 }
);
await page.click("#btn-cf-yes");
await page.waitForFunction(
  () => document.getElementById("toast").classList.contains("show") &&
    document.getElementById("toast").textContent.includes("laid out"),
  null, { timeout: 60000, polling: 250 }
);
const autoState = await page.evaluate(() => {
  const objs = (k) => JSON.parse(localStorage.getItem(k) ?? "{}").objects ?? [];
  const photos = (k) => objs(k).filter((o) => o.kind === "photo").length;
  const text = (k) => objs(k).filter((o) => o.kind === "text").length;
  const sticker = (k) => objs(k).filter((o) => o.kind === "sticker").length;
  // 有照片页档位跟页走 + 空页 BOOK_PLAN 轮换：slot-note 检查全页扫（任何模板的
  // 批注条都必须被填，不能再钉死 page1 是 timeline）。
  // 新语义（照片数是权威，不补库不页内复制）：有照片的槽 note 必填，
  // 空待填槽的 note 保持 "say something…" 占位——filled == note 总数 - 空槽数
  const allNotes = [0, 1, 2, 3].flatMap((p) => objs(`shibook:page:${p}`).filter((o) => o.kind === "slot-note"));
  const emptySlots = [0, 1, 2, 3].reduce((n, p) => n + objs(`shibook:page:${p}`).filter((o) => o.kind === "slot").length, 0);
  const filledNotes = allNotes.filter((o) => !String(o.text ?? "").includes("say something")).length;
  return {
    p0: photos("shibook:page:0"),
    p1: photos("shibook:page:1"),
    p2: photos("shibook:page:2"),
    p3: photos("shibook:page:3"),
    captions: text("shibook:page:0") + text("shibook:page:1"),
    stickers: sticker("shibook:page:0") + sticker("shibook:page:1"),
    notesFilled: allNotes.length > 0 && filledNotes === allNotes.length - emptySlots && filledNotes > 0,
    hasDecor: objs("shibook:page:1").every((o) => typeof o.left === "number" && Number.isFinite(o.left)),
  };
});
check(
  "auto layout fills all 4 pages + captions + slot notes + decor",
  autoState.p0 >= Math.max(beforeP[0], 1) && autoState.p1 >= Math.max(beforeP[1], 1) &&
    autoState.p2 >= Math.max(beforeP[2], 1) && autoState.p3 >= Math.max(beforeP[3], 1) &&
    autoState.captions >= 2 && autoState.stickers >= 1 && autoState.notesFilled && autoState.hasDecor,
  JSON.stringify({ ...autoState, beforeP })
);
// auto 结束回到 page0 且恢复含 photo+caption+sticker（NaN 存档修复的回归验证）
const afterAuto = await page.evaluate(() => {
  const objs = window.__shibook.canvas.getObjects();
  return {
    total: objs.length,
    photo: objs.some((o) => o.kind === "photo"),
    caption: objs.some((o) => o.kind === "text"),
    sticker: objs.some((o) => o.kind === "sticker"),
    allFinite: objs.every((o) => typeof o.left === "number" && Number.isFinite(o.left)),
  };
});
check(
  "page 0 re-restores with photo+caption+sticker after auto",
  afterAuto.photo && afterAuto.caption && afterAuto.sticker && afterAuto.allFinite,
  JSON.stringify(afterAuto)
);

// 5.61 auto 排布文字落位回归：caption/批注不出页界、不与照片相交
// （timeline 槽距 60px，旧落位 28px 边距+34px 字号需 68px 装不下，caption 被下一张照片盖住）
const layoutIssues = [];
for (let i = 0; i < 4; i++) {
  await page.evaluate((n) => window.__shibook.switchPage(n), i);
  await page.waitForTimeout(500); // restoreState 异步恢复
  layoutIssues.push(...await page.evaluate(() => {
    const W = 874, H = 1240;
    const c = window.__shibook.canvas;
    const grow = (o, extra) => {
      // 精确旋转 AABB：宽文字用 sin(θ)·max(w,h)/2 近似会高估竖向伸展 2 倍，
      // 把倾斜照片角尖与 caption 的正常擦边误判成重叠（随机倾角下间歇性挂）
      const w = o.width * o.scaleX, h = o.height * o.scaleY;
      const cx = o.originX === "center" ? o.left : o.left + w / 2;
      const cy = o.originY === "center" ? o.top : o.top + h / 2;
      const rad = ((o.angle ?? 0) * Math.PI) / 180;
      const c = Math.abs(Math.cos(rad)), s = Math.abs(Math.sin(rad));
      const W = w * c + h * s, H = w * s + h * c;
      return { x1: cx - W / 2 - extra, y1: cy - H / 2 - extra, x2: cx + W / 2 + extra, y2: cy + H / 2 + extra };
    };
    const photos = c.getObjects().filter((o) => o.kind === "photo").map((o) => grow(o, 0));
    const issues = [];
    for (const o of c.getObjects().filter((x) => x.isType?.("i-text") && (x.kind === "text" || x.kind === "slot-note"))) {
      const t = grow(o, 2); // 文字带 ±2° 随机倾角，容差 2px
      const label = (o.text ?? "").slice(0, 8);
      if (t.x1 < 0 || t.y1 < 0 || t.x2 > W || t.y2 > H) issues.push(`oob:"${label}"`);
      for (const p of photos) {
        const ox = Math.min(t.x2, p.x2) - Math.max(t.x1, p.x1);
        const oy = Math.min(t.y2, p.y2) - Math.max(t.y1, p.y1);
        if (ox > 4 && oy > 4) issues.push(`overlap:"${label}" ${Math.round(ox)}x${Math.round(oy)}`);
      }
    }
    return issues;
  }));
}
await page.evaluate(() => window.__shibook.switchPage(0));
await page.waitForTimeout(500);
check(
  "auto layout texts stay in bounds, no photo overlap (4 pages)",
  layoutIssues.length === 0,
  layoutIssues.slice(0, 5).join(" | ") || "all clean"
);

// 6. 整本导出 PDF：弹页面选择 → 默认勾选有内容页 → 生成
await page.click("#btn-export");
await page.waitForFunction(
  () => document.getElementById("modal-export").classList.contains("show"),
  null, { timeout: 5000, polling: 250 }
);
const checkedPages = await page.evaluate(() =>
  [...document.querySelectorAll("#export-pages input:checked")].map((cb) => +cb.value)
);
check("export modal lists filled pages pre-checked", checkedPages.length >= 1, `pages: ${checkedPages.join(",")}`);
const [download] = await Promise.all([
  page.waitForEvent("download", { timeout: 120000 }),
  page.click("#btn-export-go"),
]);
check("export book download", download.suggestedFilename().endsWith(".pdf"), download.suggestedFilename());
await download.saveAs(`${OUT}/exported-book.pdf`);
// 导出后画布应恢复回当前页（cover 模板对象在）
const restored = await page.evaluate(() => window.__shibook.canvas.getObjects().length >= 5);
check("canvas restored to current page after export", restored);

// 7. 语言切换 ?lang=zh——不等 networkidle：字体 CDN 抖动时连接悬挂重试会让它永不安静（应用本身不依赖）
await page.goto(`${BASE}/?lang=zh`, { waitUntil: "domcontentloaded" });
await page.waitForFunction(
  () => window.__shibook && window.__shibook.canvas.getObjects().length >= 7,
  null, { timeout: 15000, polling: 250 }
);
const zhLogo = await page.evaluate(() => document.querySelector(".logo small").textContent);
check("?lang=zh i18n", zhLogo.includes("手帐纪念册"), zhLogo);

await browser.close();

console.log("\n=== SMOKE RESULTS ===");
for (const r of results) {
  console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.detail ? `  [${r.detail}]` : ""}`);
}
if (warnings.length) {
  console.log("\n=== BROWSER WARNINGS (non-fatal) ===");
  warnings.forEach((e) => console.log(e));
}
if (errors.length) {
  console.log("\n=== BROWSER ERRORS ===");
  errors.forEach((e) => console.log(e));
}
console.log(`\nscreenshots: ${OUT}/01-cover.png, 02-photos-filled.png, 03-page2-timeline.png`);
console.log(errors.length === 0 && results.every((r) => r.ok) ? "SMOKE: ALL PASS" : "SMOKE: HAS FAILURES");
process.exit(errors.length === 0 && results.every((r) => r.ok) ? 0 : 1);
