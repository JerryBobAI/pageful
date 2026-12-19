// 页面模板 + 规则式自动排版（草稿先行，用户再自由调）
// 槽位 = 虚线占位 Rect(kind:"slot", slotIndex:n) + 提示文字；照片到达时按 slotIndex 填入

import * as fabric from "fabric";
import { PAGE_W, PAGE_H } from "./textures.js";
import { STICKERS } from "./stickers.js";

const TAPE_URLS = {
  red: STICKERS.find((s) => s.id === "tape-red").url,
  yellow: STICKERS.find((s) => s.id === "tape-yellow").url,
  blue: STICKERS.find((s) => s.id === "tape-blue").url,
  date: STICKERS.find((s) => s.id === "tape-date").url,
};

const FONT_HAND = '"Caveat", cursive';

function slotRect({ x, y, w, h, tilt = 0, slotIndex }) {
  return new fabric.Rect({
    left: x, top: y, width: w, height: h,
    angle: tilt,
    fill: "rgba(255,255,255,0.4)",
    stroke: "#b5a488",
    strokeWidth: 2.5,
    strokeDashArray: [14, 10],
    rx: 4, ry: 4,
    selectable: false, evented: true,
    kind: "slot", slotIndex,
  });
}

function slotHint({ x, y, w, h, tilt = 0, slotIndex, text = "photo here" }) {
  return new fabric.IText(text, {
    left: x + w / 2, top: y + h / 2,
    angle: tilt,
    originX: "center", originY: "center",
    fontFamily: FONT_HAND, fontSize: 38, fill: "#b5a488",
    selectable: false, evented: true,
    kind: "slot-hint", slotIndex,
  });
}

// 照片删除后按其几何重建槽占位符——入槽时照片复制了槽的 left/top/angle，显示尺寸=槽尺寸
export function slotPlaceholdersFrom(photo) {
  const geo = {
    x: photo.left, y: photo.top,
    w: (photo.width ?? 0) * (photo.scaleX ?? 1),
    h: (photo.height ?? 0) * (photo.scaleY ?? 1),
    tilt: photo.angle || 0,
    slotIndex: photo.slotIndex,
  };
  return [slotRect(geo), slotHint(geo)];
}

async function addTape(canvas, url, { x, y, angle, scale = 1 }) {
  const img = await fabric.FabricImage.fromURL(url);
  img.set({
    left: x, top: y, angle,
    scaleX: scale, scaleY: scale,
    originX: "center", originY: "center",
    shadow: new fabric.Shadow({ color: "rgba(0,0,0,0.12)", blur: 4, offsetX: 1, offsetY: 2 }),
    kind: "tape",
  });
  canvas.add(img);
  return img;
}

function addTitle(canvas, text, { x, y, size = 96, angle = 0, originX = "center" }) {
  const t = new fabric.IText(text, {
    left: x, top: y,
    originX, originY: "center",
    angle,
    fontFamily: FONT_HAND, fontWeight: "700", fontSize: size, fill: "#4a4238",
    editable: true,
  });
  canvas.add(t);
  return t;
}

function addDateBadge(canvas, text, { x, y, angle = 0 }) {
  const t = new fabric.IText(text, {
    left: x, top: y,
    originX: "center", originY: "center",
    angle,
    fontFamily: FONT_HAND, fontSize: 40, fontWeight: "600",
    fill: "#c25e5e",
    backgroundColor: "rgba(255,253,248,0.85)",
    editable: true,
    padding: 8,
  });
  canvas.add(t);
  return t;
}

// ── 三个模板 ──────────────────────────────────────────────

async function tplCover(canvas) {
  addTitle(canvas, "OUR 2026", { x: PAGE_W / 2, y: 210, size: 110 });
  addTitle(canvas, "a little book of us", { x: PAGE_W / 2, y: 300, size: 46 });
  addDateBadge(canvas, "· FAMILY MEMORIES ·", { x: PAGE_W / 2, y: 1090 });
  canvas.add(slotRect({ x: 130, y: 380, w: 614, h: 560, tilt: -1.5, slotIndex: 0 }));
  canvas.add(slotHint({ x: 130, y: 380, w: 614, h: 560, tilt: -1.5, slotIndex: 0 }));
  await addTape(canvas, TAPE_URLS.date, { x: PAGE_W / 2, y: 120, angle: -3, scale: 1 });
  await addTape(canvas, TAPE_URLS.red, { x: 200, y: 960, angle: 42, scale: 0.8 });
}

async function tplTimeline(canvas) {
  // 左侧时间轴竖虚线
  const axis = new fabric.Line([110, 140, 110, 1100], {
    stroke: "#c9a27a", strokeWidth: 3, strokeDashArray: [12, 10],
    selectable: false, evented: false,
  });
  canvas.add(axis);
  const slots = [
    { y: 170, label: "JAN" },
    { y: 510, label: "JUN" },
    { y: 850, label: "DEC" },
  ];
  slots.forEach((s, i) => {
    canvas.add(
      // 倾角 ±1°：60px 槽距要塞 caption，±2° 时角尖上下各伸 7.5px、caption 字形
      // 最坏会蹭到下一张照片的边（精确 AABB 实交 4-5px）；±1° 伸展 3.75px 留出净空
      slotRect({ x: 190, y: s.y, w: 430, h: 280, tilt: i % 2 === 0 ? -1 : 1, slotIndex: i })
    );
    canvas.add(
      slotHint({ x: 190, y: s.y, w: 430, h: 280, tilt: i % 2 === 0 ? -1 : 1, slotIndex: i })
    );
    canvas.add(
      new fabric.IText(s.label, {
        left: 130, top: s.y + 130,
        fontFamily: FONT_HAND, fontSize: 54, fontWeight: "700", fill: "#c25e5e",
        angle: -90, originX: "center", originY: "center",
        editable: true,
      })
    );
    canvas.add(
      new fabric.IText("say something…", {
        left: 660, top: s.y + 240,
        angle: i % 2 === 0 ? -2 : 2,
        fontFamily: FONT_HAND, fontSize: 40, fill: "#8a7f6f",
        editable: true,
        kind: "slot-note", slotIndex: i,
      })
    );
  });
  await addTape(canvas, TAPE_URLS.blue, { x: PAGE_W / 2, y: 70, angle: 2, scale: 0.9 });
}

async function tplCollage(canvas) {
  // 标题放页面顶部：底部被 4 槽照片占满，照片 caption（槽底+28px）会撞进标题区
  addTitle(canvas, "little moments", { x: PAGE_W / 2, y: 64, size: 64, angle: -1.5 });
  const slots = [
    { x: 110, y: 170, tilt: -4 },
    { x: 470, y: 220, tilt: 3 },
    { x: 150, y: 620, tilt: 2.5 },
    { x: 490, y: 680, tilt: -3 },
  ];
  slots.forEach((s, i) => {
    canvas.add(slotRect({ x: s.x, y: s.y, w: 300, h: 380, tilt: s.tilt, slotIndex: i }));
    canvas.add(slotHint({ x: s.x, y: s.y, w: 300, h: 380, tilt: s.tilt, slotIndex: i }));
  });
  await addTape(canvas, TAPE_URLS.yellow, { x: 680, y: 60, angle: -6, scale: 0.7 });
  await addTape(canvas, TAPE_URLS.red, { x: 620, y: 1080, angle: 5, scale: 0.7 });
}

// 模板按钮 mini 示意图（66×94 ≈ A5 竖版比例），虚线框与页面上槽位风格呼应
const MINI_COVER = `<svg class="tpl-thumb" viewBox="0 0 66 94" xmlns="http://www.w3.org/2000/svg">
  <rect x="16" y="10" width="34" height="5" rx="2.5" fill="#4a4238" opacity="0.7"/>
  <rect x="23" y="19" width="20" height="3" rx="1.5" fill="#8a7f6f" opacity="0.8"/>
  <rect x="10" y="30" width="46" height="44" rx="2" fill="none" stroke="#b5a488" stroke-width="1.6" stroke-dasharray="4 3"/>
  <rect x="24" y="83" width="18" height="3" rx="1.5" fill="#c25e5e"/>
</svg>`;

const MINI_TIMELINE = `<svg class="tpl-thumb" viewBox="0 0 66 94" xmlns="http://www.w3.org/2000/svg">
  <line x1="13" y1="10" x2="13" y2="84" stroke="#c9a27a" stroke-width="1.6" stroke-dasharray="4 3"/>
  <circle cx="13" cy="23" r="2.2" fill="#c25e5e"/>
  <circle cx="13" cy="47" r="2.2" fill="#c25e5e"/>
  <circle cx="13" cy="71" r="2.2" fill="#c25e5e"/>
  <rect x="22" y="13" width="34" height="20" rx="2" fill="none" stroke="#b5a488" stroke-width="1.5" stroke-dasharray="4 3"/>
  <rect x="22" y="37" width="34" height="20" rx="2" fill="none" stroke="#b5a488" stroke-width="1.5" stroke-dasharray="4 3"/>
  <rect x="22" y="61" width="34" height="20" rx="2" fill="none" stroke="#b5a488" stroke-width="1.5" stroke-dasharray="4 3"/>
</svg>`;

const MINI_COLLAGE = `<svg class="tpl-thumb" viewBox="0 0 66 94" xmlns="http://www.w3.org/2000/svg">
  <rect x="8" y="10" width="26" height="32" rx="2" fill="none" stroke="#b5a488" stroke-width="1.5" stroke-dasharray="4 3" transform="rotate(-3 21 26)"/>
  <rect x="34" y="16" width="24" height="30" rx="2" fill="none" stroke="#b5a488" stroke-width="1.5" stroke-dasharray="4 3" transform="rotate(3 46 31)"/>
  <rect x="10" y="50" width="24" height="30" rx="2" fill="none" stroke="#b5a488" stroke-width="1.5" stroke-dasharray="4 3" transform="rotate(2 22 65)"/>
  <rect x="36" y="54" width="22" height="28" rx="2" fill="none" stroke="#b5a488" stroke-width="1.5" stroke-dasharray="4 3" transform="rotate(-3 47 68)"/>
</svg>`;

async function tplPolaroid(canvas) {
  // 拍立得墙：白底大框垫在照片槽下，底部留白写 caption
  addTitle(canvas, "captured", { x: PAGE_W / 2, y: 96, size: 72, angle: -1 });
  const frames = [
    { x: 130, y: 200, w: 540, h: 460, tilt: -3, i: 0 },
    { x: 260, y: 700, w: 540, h: 460, tilt: 2.5, i: 1 },
  ];
  for (const f of frames) {
    const pad = 26, capH = 72;
    canvas.add(new fabric.Rect({
      left: f.x - pad, top: f.y - pad,
      width: f.w + pad * 2, height: f.h + pad * 2 + capH,
      angle: f.tilt, fill: "#fffdf8",
      stroke: "#d8cfc0", strokeWidth: 2, rx: 3, ry: 3,
      selectable: false, evented: false,
      kind: "card", // 拍立得白卡：散放避让要认识它（照片别叠在卡上）
      shadow: new fabric.Shadow({ color: "rgba(0,0,0,0.14)", blur: 8, offsetX: 2, offsetY: 4 }),
    }));
    canvas.add(slotRect({ x: f.x, y: f.y, w: f.w, h: f.h, tilt: f.tilt, slotIndex: f.i }));
    canvas.add(slotHint({ x: f.x, y: f.y, w: f.w, h: f.h, tilt: f.tilt, slotIndex: f.i }));
  }
  await addTape(canvas, TAPE_URLS.red, { x: 180, y: 220, angle: -38, scale: 0.7 });
  await addTape(canvas, TAPE_URLS.blue, { x: 680, y: 740, angle: 40, scale: 0.7 });
}

async function tplJournal(canvas) {
  // 日记页：大虚线注记框（横线）+ 底部两小照片槽
  addDateBadge(canvas, "· DEC 2026 ·", { x: PAGE_W / 2, y: 96 });
  addTitle(canvas, "today I want to remember", { x: PAGE_W / 2, y: 176, size: 44 });
  canvas.add(new fabric.Rect({
    left: 90, top: 230, width: 694, height: 540,
    fill: "rgba(255,255,255,0.55)", stroke: "#c9a27a", strokeWidth: 3,
    strokeDashArray: [12, 9], rx: 14, ry: 14,
    selectable: false, evented: false,
  }));
  for (let y = 306; y < 740; y += 56) {
    canvas.add(new fabric.Line([130, y, 744, y], {
      stroke: "#d9d0bf", strokeWidth: 2, selectable: false, evented: false,
    }));
  }
  canvas.add(slotRect({ x: 110, y: 810, w: 300, h: 300, tilt: -2.5, slotIndex: 0 }));
  canvas.add(slotHint({ x: 110, y: 810, w: 300, h: 300, tilt: -2.5, slotIndex: 0 }));
  canvas.add(slotRect({ x: 470, y: 822, w: 300, h: 300, tilt: 2, slotIndex: 1 }));
  canvas.add(slotHint({ x: 470, y: 822, w: 300, h: 300, tilt: 2, slotIndex: 1 }));
  await addTape(canvas, TAPE_URLS.yellow, { x: PAGE_W / 2, y: 40, angle: -2, scale: 0.8 });
}

async function tplGrid(canvas) {
  // 四宫格：整齐 2×2 微倾，与 collage 的错落区分
  addTitle(canvas, "moments × 4", { x: PAGE_W / 2, y: 96, size: 64, angle: -1 });
  const cells = [
    { x: 122, y: 190, tilt: -1.5, i: 0 },
    { x: 460, y: 198, tilt: 1.5, i: 1 },
    { x: 118, y: 640, tilt: 1, i: 2 },
    { x: 462, y: 648, tilt: -1, i: 3 },
  ];
  cells.forEach((c) => {
    canvas.add(slotRect({ x: c.x, y: c.y, w: 300, h: 380, tilt: c.tilt, slotIndex: c.i }));
    canvas.add(slotHint({ x: c.x, y: c.y, w: 300, h: 380, tilt: c.tilt, slotIndex: c.i }));
  });
  await addTape(canvas, TAPE_URLS.date, { x: PAGE_W / 2, y: 40, angle: 2, scale: 0.9 });
}

const MINI_POLAROID = `<svg class="tpl-thumb" viewBox="0 0 66 94" xmlns="http://www.w3.org/2000/svg">
  <rect x="18" y="10" width="30" height="4" rx="2" fill="#4a4238" opacity="0.7"/>
  <rect x="8" y="20" width="30" height="38" rx="2" fill="#fffdf8" stroke="#d8cfc0" stroke-width="1.5" transform="rotate(-3 23 39)"/>
  <rect x="12" y="24" width="22" height="22" fill="#eee7da" transform="rotate(-3 23 39)"/>
  <rect x="30" y="50" width="28" height="36" rx="2" fill="#fffdf8" stroke="#d8cfc0" stroke-width="1.5" transform="rotate(3 44 68)"/>
  <rect x="34" y="54" width="20" height="20" fill="#eee7da" transform="rotate(3 44 68)"/>
</svg>`;

const MINI_JOURNAL = `<svg class="tpl-thumb" viewBox="0 0 66 94" xmlns="http://www.w3.org/2000/svg">
  <rect x="20" y="8" width="26" height="4" rx="2" fill="#c25e5e" opacity="0.8"/>
  <rect x="8" y="16" width="50" height="34" rx="4" fill="none" stroke="#c9a27a" stroke-width="1.5" stroke-dasharray="4 3"/>
  <line x1="14" y1="26" x2="52" y2="26" stroke="#d9d0bf" stroke-width="1.5"/>
  <line x1="14" y1="34" x2="52" y2="34" stroke="#d9d0bf" stroke-width="1.5"/>
  <line x1="14" y1="42" x2="44" y2="42" stroke="#d9d0bf" stroke-width="1.5"/>
  <rect x="8" y="56" width="24" height="26" rx="2" fill="none" stroke="#b5a488" stroke-width="1.5" stroke-dasharray="4 3" transform="rotate(-2 20 69)"/>
  <rect x="36" y="57" width="24" height="26" rx="2" fill="none" stroke="#b5a488" stroke-width="1.5" stroke-dasharray="4 3" transform="rotate(2 48 70)"/>
</svg>`;

const MINI_GRID = `<svg class="tpl-thumb" viewBox="0 0 66 94" xmlns="http://www.w3.org/2000/svg">
  <rect x="18" y="8" width="30" height="4" rx="2" fill="#4a4238" opacity="0.7"/>
  <rect x="8" y="18" width="24" height="32" rx="2" fill="none" stroke="#b5a488" stroke-width="1.5" stroke-dasharray="4 3" transform="rotate(-1.5 20 34)"/>
  <rect x="36" y="19" width="24" height="32" rx="2" fill="none" stroke="#b5a488" stroke-width="1.5" stroke-dasharray="4 3" transform="rotate(1.5 48 35)"/>
  <rect x="9" y="54" width="24" height="32" rx="2" fill="none" stroke="#b5a488" stroke-width="1.5" stroke-dasharray="4 3" transform="rotate(1.5 21 70)"/>
  <rect x="37" y="55" width="24" height="32" rx="2" fill="none" stroke="#b5a488" stroke-width="1.5" stroke-dasharray="4 3" transform="rotate(-1.5 49 71)"/>
</svg>`;

async function tplEnding(canvas) {
  // 结尾页：与封面呼应的收束版式——大标题 + 单照片槽 + 收尾徽章，留白多、情绪落定
  addTitle(canvas, "the end", { x: PAGE_W / 2, y: 180, size: 104 });
  addTitle(canvas, "thanks for flipping through", { x: PAGE_W / 2, y: 268, size: 44 });
  canvas.add(slotRect({ x: 175, y: 340, w: 524, h: 460, tilt: 1.5, slotIndex: 0 }));
  canvas.add(slotHint({ x: 175, y: 340, w: 524, h: 460, tilt: 1.5, slotIndex: 0 }));
  addDateBadge(canvas, "· SEE YOU NEXT TIME ·", { x: PAGE_W / 2, y: 940 });
  await addTape(canvas, TAPE_URLS.date, { x: PAGE_W / 2, y: 120, angle: 3, scale: 1 });
  await addTape(canvas, TAPE_URLS.blue, { x: 660, y: 1050, angle: 38, scale: 0.75 });
}

const MINI_ENDING = `<svg class="tpl-thumb" viewBox="0 0 66 94" xmlns="http://www.w3.org/2000/svg">
  <rect x="16" y="12" width="34" height="6" rx="3" fill="#4a4238" opacity="0.7"/>
  <rect x="22" y="22" width="22" height="3" rx="1.5" fill="#8a7f6f" opacity="0.8"/>
  <rect x="12" y="32" width="42" height="38" rx="2" fill="none" stroke="#b5a488" stroke-width="1.6" stroke-dasharray="4 3"/>
  <rect x="20" y="80" width="26" height="3" rx="1.5" fill="#c25e5e"/>
  <circle cx="52" cy="82" r="2" fill="#c25e5e" opacity="0.6"/>
</svg>`;

export const TEMPLATES = [
  { id: "cover", label: { en: "Cover", zh: "封面" }, mini: MINI_COVER, apply: tplCover },
  { id: "timeline", label: { en: "Timeline", zh: "时光轴" }, mini: MINI_TIMELINE, apply: tplTimeline },
  { id: "collage", label: { en: "Collage", zh: "拼贴" }, mini: MINI_COLLAGE, apply: tplCollage },
  { id: "polaroid", label: { en: "Polaroids", zh: "拍立得" }, mini: MINI_POLAROID, apply: tplPolaroid },
  { id: "journal", label: { en: "Journal", zh: "日记页" }, mini: MINI_JOURNAL, apply: tplJournal },
  { id: "grid", label: { en: "Grid 2×2", zh: "四宫格" }, mini: MINI_GRID, apply: tplGrid },
  { id: "ending", label: { en: "Ending", zh: "结尾页" }, mini: MINI_ENDING, apply: tplEnding },
];

export async function applyTemplate(canvas, tplId, bgDataUrl) {
  canvas.clear();
  canvas.backgroundImage = undefined;
  if (bgDataUrl) {
    const bg = await fabric.FabricImage.fromURL(bgDataUrl);
    bg.set({ left: 0, top: 0, selectable: false, evented: false });
    canvas.backgroundImage = bg;
  }
  const tpl = TEMPLATES.find((t) => t.id === tplId) ?? TEMPLATES[0];
  await tpl.apply(canvas);
  canvas.discardActiveObject?.(); // StaticCanvas（离屏快照）无此方法，可选调用
  canvas.requestRenderAll();
}

// ── 照片入槽（cover-crop + 轻微倾斜） ─────────────────────

export function nextEmptySlotIndex(canvas) {
  const slots = canvas
    .getObjects()
    .filter((o) => o.kind === "slot")
    .sort((a, b) => a.slotIndex - b.slotIndex);
  const used = new Set(
    canvas.getObjects().filter((o) => o.kind === "photo").map((o) => o.slotIndex)
  );
  return slots.find((s) => !used.has(s.slotIndex)) ?? null;
}

// 中心锚定落点：首选页面正中，被占就从中心网格扩散找最近空位（默认避让照片/槽/卡/文字）。
// kinds 可收窄避让面：大槽页面（timeline 3×430 槽）上大元素横向必撞 → 调用方用更窄的
// kinds 二轮扫描（文字允许压槽/照片，手帐叠贴美学），仍无解再走各自 fallback。
// 语义：点击 = 帮我找个显眼空位（离视线中心越近越好），拖动 = 松手点说了算（走 freeAt）。
export function findFreeSpot(canvas, w, h, kinds = ["photo", "slot", "card", "text"]) {
  const rects = canvas
    .getObjects()
    .filter((o) => kinds.includes(o.kind))
    .map((o) => {
      const ow = (o.width ?? 0) * (o.scaleX ?? 1);
      const oh = (o.height ?? 0) * (o.scaleY ?? 1);
      const oc = o.originX === "center";
      return {
        cx: oc ? o.left : o.left + ow / 2,
        cy: o.originY === "center" ? o.top : o.top + oh / 2,
        w: ow, h: oh,
      };
    });
  const clash = (cx, cy) =>
    rects.some(
      (r) =>
        Math.abs(cx - r.cx) < (w + r.w) / 2 + 36 &&
        Math.abs(cy - r.cy) < (h + r.h) / 2 + 36
    );
  const step = 120; // 网格步长 ~1/7 页宽，6 圈覆盖整页
  for (let ring = 0; ring <= 6; ring++) {
    for (let dx = -ring; dx <= ring; dx++) {
      for (let dy = -ring; dy <= ring; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue; // 只走本圈
        const cx = PAGE_W / 2 + dx * step;
        const cy = PAGE_H / 2 + dy * step;
        if (cx - w / 2 < 16 || cx + w / 2 > PAGE_W - 16) continue;
        if (cy - h / 2 < 16 || cy + h / 2 > PAGE_H - 16) continue;
        if (!clash(cx, cy)) return { x: cx, y: cy };
      }
    }
  }
  return null;
}

export async function addPhotoObject(canvas, src, photoId, slotOverride = null) {
  const img = await fabric.FabricImage.fromURL(src);
  const slot = slotOverride ?? nextEmptySlotIndex(canvas);

  if (slot && !slot.freeAt) {
    // cover-crop 填槽：cropX/Y 裁左上，右下裁走 width/height（裁切窗口尺寸）——
    // fabric v6 只认 cropX/cropY（IMAGE_PROPS），cropX2/Y2 是无效属性
    const w = slot.width ?? slot.getScaledWidth();
    const h = slot.height ?? slot.getScaledHeight();
    const s = Math.max(w / img.width, h / img.height);
    const cropX = Math.max(0, (img.width - w / s) / 2);
    const cropY = Math.max(0, (img.height - h / s) / 2);
    img.set({
      left: slot.left, top: slot.top,
      angle: slot.angle || 0,
      scaleX: s, scaleY: s,
      cropX, cropY,
      width: w / s, height: h / s,
      originX: "left", originY: "top",
      shadow: new fabric.Shadow({ color: "rgba(0,0,0,0.18)", blur: 8, offsetX: 2, offsetY: 4 }),
    });
    // 移除该槽的占位和提示
    const trash = canvas
      .getObjects()
      .filter((o) => (o.kind === "slot" || o.kind === "slot-hint") && o.slotIndex === slot.slotIndex);
    canvas.add(img);
    canvas.remove(...trash);
    img.set({ kind: "photo", photoId, slotIndex: slot.slotIndex });
  } else {
    // 无空槽：拍立得式散放，网格候选点避让已有照片/槽位；
    // 拖放到空位（slotOverride.freeAt）时落在松手点——拖放语义就是放哪算哪。
    // 随机角度 ±4° 在此统一抽取：落点钳制与分离判定要用旋转补偿后的半尺寸
    const s = Math.min(420 / img.width, 420 / img.height);
    const w = img.width * s;
    const h = img.height * s;
    const tiltDeg = (Math.random() - 0.5) * 8;
    const rad = (Math.abs(tiltDeg) * Math.PI) / 180;
    const hw = (w / 2) * Math.cos(rad) + (h / 2) * Math.sin(rad);
    const hh = (h / 2) * Math.cos(rad) + (w / 2) * Math.sin(rad);
    let px = PAGE_W / 2;
    let py = PAGE_H / 2;
    if (slot?.freeAt) {
      // 中心对齐松手点，钳制不越页缘（旋转包围盒半尺寸）
      px = Math.min(Math.max(slot.freeAt.x, hw + 16), PAGE_W - hw - 16);
      py = Math.min(Math.max(slot.freeAt.y, hh + 16), PAGE_H - hh - 16);
    } else {
      // 两层退化：全避让（干净空位）→ 只避照片（大槽页面上 420 照片横向必撞，
      // 允许压槽/文字——散放必发生在无空槽时，压不到废槽）；仍无解走拍立得叠放
      const spot = findFreeSpot(canvas, w, h) ?? findFreeSpot(canvas, w, h, ["photo"]);
      if (spot) {
        px = spot.x;
        py = spot.y;
      } else {
        // 页面满（大槽/大照片霸屏，独立空位物理不存在）：拍立得斜叠在基准照片边缘——
        // 基准 = 最后一张散放照片（堆叠连续性），无散放用页中心照片/页中心（视线焦点）；
        // 偏移 ~45% 重叠（露大半边、盖一角），随机方向 + 随机角度（手帐随手堆）。
        // 两层教训：旧 fallback 贴右下外 18% 每张往角落滑（用户吐槽「默认在右下角」）；
        // 改正中微偏后整张盖住底层照片、物理点击全被截获（smoke 2.7 双击换图挂）——
        // 必须半重叠：显眼、不挡底层中心、钳制页内
        const free = canvas.getObjects().filter((o) => o.kind === "photo" && o.slotIndex === -1);
        let base = free[free.length - 1]
          ?? canvas.getObjects().find((o) => o.kind === "photo")
          ?? null;
        let bx = PAGE_W / 2;
        let by = PAGE_H / 2;
        let bw = w;
        let bh = h;
        if (base) {
          bw = (base.width ?? 0) * (base.scaleX ?? 1);
          bh = (base.height ?? 0) * (base.scaleY ?? 1);
          bx = base.originX === "center" ? base.left : base.left + bw / 2;
          by = base.originY === "center" ? base.top : base.top + bh / 2;
        }
        // 四正方向候选 + 分离系数 k：k×(基准半+自身半) 恒 > 自身半尺寸（任一轴），
        // 即新照片中心必落在基准照片外——盖住基准中心会被顶层截获物理点击（smoke 2.7
        // 双击换图挂点实锤）；斜向两轴偏移同时缩水（40° 附近仍盖中心）故不用连续角度。
        // 叠一角（重叠 ~45-60%）拍立得美学仍在；页缘钳制后若仍盖中心（角落空间物理
        // 不足）换下一方向，全盖取第一个。
        // 分离判定与钳制都用旋转补偿后的半尺寸 hw/hh（未旋转 AABB 在横向钳制场景
        // 余量仅 1px，4° 后包围盒半宽 +10px 反超——smoke 2.5 拖动被截获实锤）
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        const k = Math.max(w / (bw + w), h / (bh + h)) + 0.18;
        const cand = dirs.map(([dx, dy]) => ({
          x: Math.min(Math.max(bx + dx * (bw / 2 + w / 2) * k, hw + 16), PAGE_W - hw - 16),
          y: Math.min(Math.max(by + dy * (bh / 2 + h / 2) * k, hh + 16), PAGE_H - hh - 16),
        }));
        const pick = cand.find((c) => Math.abs(c.x - bx) >= hw || Math.abs(c.y - by) >= hh) ?? cand[0];
        px = pick.x;
        py = pick.y;
      }
    }
    img.set({
      left: px, top: py,
      angle: tiltDeg,
      scaleX: s, scaleY: s,
      originX: "center", originY: "center",
      shadow: new fabric.Shadow({ color: "rgba(0,0,0,0.2)", blur: 10, offsetX: 3, offsetY: 5 }),
    });
    img.set({ kind: "photo", photoId, slotIndex: -1 });
    canvas.add(img);
  }
  // coords 就绪后再激活：否则后续 getBoundingRect/中心点计算会拿到 NaN
  img.setCoords();
  canvas.setActiveObject(img);
  canvas.requestRenderAll();
  return img;
}
