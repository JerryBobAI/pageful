// Pageful（拾页）— 手帐相册编辑器 MVP 主逻辑
// 出海版：英文默认 UI，?lang=zh 切中文

import * as fabric from "fabric";
import { PAGE_W, PAGE_H, makeTextures } from "./textures.js";
import { STICKERS, DECOR_IDS } from "./stickers.js";
import { TEMPLATES, applyTemplate, addPhotoObject, findFreeSpot, slotPlaceholdersFrom } from "./templates.js";
import { exportPageImage, download } from "./exporter.js";
import { jsPDF } from "jspdf";
import { addPhotoFile, deletePhoto, getPhotoMids, loadLibrary, saveLibrary } from "./photostore.js";
import { planPages, pickPagePlan, ruleCaption, ruleSticker } from "./autolayout.js";
import { getAISettings, saveAISettings, aiAnnotate } from "./ai.js";
import stickerSlapUrl from "./assets/sfx/sticker-slap.mp3";
import photoDropUrl from "./assets/sfx/photo-drop.mp3";
import pageTurnUrl from "./assets/sfx/page-turn.mp3";
import paperTearUrl from "./assets/sfx/paper-tear.mp3";
import paperScribbleUrl from "./assets/sfx/paper-scribble.mp3";
import paperClickUrl from "./assets/sfx/paper-click.mp3";
import paperSlideUrl from "./assets/sfx/paper-slide.mp3";
import paperPeelUrl from "./assets/sfx/paper-peel.mp3";

// ── 纸质音效：WebAudio 惰性解码+缓存，首次手势内 resume，任何失败静默 ──

const SFX_SRC = {
  slap: stickerSlapUrl,
  drop: photoDropUrl,
  turn: pageTurnUrl,
  tear: paperTearUrl,
  scribble: paperScribbleUrl,
  click: paperClickUrl,
  slide: paperSlideUrl,
  peel: paperPeelUrl,
};
const sfxBuffers = new Map(); // key -> AudioBuffer
const sfxPending = new Map(); // key -> Promise<AudioBuffer>（防重复 fetch）
const sfxLast = new Map(); // key -> 上次播放时刻（60ms 去重）
let audioCtx = null;

function loadSfx(key) {
  if (!sfxPending.has(key)) {
    sfxPending.set(
      key,
      fetch(SFX_SRC[key])
        .then((r) => r.arrayBuffer())
        .then((ab) => audioCtx.decodeAudioData(ab))
        .then((b) => { sfxBuffers.set(key, b); return b; })
    );
  }
  return sfxPending.get(key);
}

function playSfx(key, { volume = 0.25, dedupe = true, duration = null } = {}) {
  try {
    const now = performance.now();
    if (dedupe && now - (sfxLast.get(key) ?? 0) < 60) return;
    sfxLast.set(key, now);
    audioCtx ??= new (window.AudioContext ?? window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    const buf = sfxBuffers.get(key);
    if (buf) {
      const src = audioCtx.createBufferSource();
      src.buffer = buf;
      const g = audioCtx.createGain();
      g.gain.value = volume;
      src.connect(g).connect(audioCtx.destination);
      src.start(0, 0, duration ?? buf.duration); // duration：截播前段（打字 tick 复用长沙沙的起笔）
    } else {
      // 首次触发：先解码，完成即补播（dedupe:false——本地小文件解码常落在 60ms 去重窗内）
      loadSfx(key)
        .then(() => { if (audioCtx.state === "running") playSfx(key, { volume, dedupe: false, duration }); })
        .catch(() => {});
    }
  } catch {}
}

// 循环音（拖动滑移摩擦声）：拖动开始起响、松手停。全局单例——鼠标同一时刻只拖一处
let sfxLoopSrc = null;
let dragSoundOn = false; // 拖动进行中标志：decode 补播只有此刻才该把 loop 拉起
function startSfxLoop(key, { volume = 0.12 } = {}) {
  try {
    if (sfxLoopSrc) return;
    audioCtx ??= new (window.AudioContext ?? window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    const buf = sfxBuffers.get(key);
    if (!buf) {
      loadSfx(key)
        .then(() => { if (dragSoundOn && audioCtx.state === "running") startSfxLoop(key, { volume }); })
        .catch(() => {});
      return;
    }
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const g = audioCtx.createGain();
    g.gain.value = volume;
    src.connect(g).connect(audioCtx.destination);
    src.start();
    sfxLoopSrc = src;
  } catch {}
}
function stopSfxLoop() {
  try { sfxLoopSrc?.stop(); } catch {}
  sfxLoopSrc = null;
}

// ── i18n ──────────────────────────────────────────────────

const I18N = {
  en: {
    logoSub: "photos to a keepsake book",
    tabs: ["Cover", "Page 1", "Page 2", "Page 3", "Page 4", "Page 5", "Page 6", "Page 7"],
    btnExport: "Export",
    btnInkLight: "Light text", btnInkDark: "Dark text",
    hPhotos: "Photos", hStickers: "Stickers · Tape", hText: "Text",
    hPaper: "Paper", hTemplates: "Templates", hTemplatesHint: "Switching redoes this page", hSelection: "Selection",
    photoAdd: "Upload photos",
    photoDel: "Remove from library",
    photoDeleted: "Removed from library — photos already placed stay on your pages",
    photoHint: "Photos auto-fill the dashed slots. Click a thumbnail to add more.",
    selHintPending: "Click a photo in the left library to fill the highlighted slot · or double-click the slot to import one from your files",
    selHintDrag: "Drop to place — it fills the empty slot under the cursor, or floats free on the page",
    selHintLib: "Click a photo to place it at the page center, or drag it anywhere · click a slot first, then a photo, to fill that slot",
    selHintText: "Double-click to edit the text",
    selHintTabs: "Drag tabs to reorder pages",
    selHintSticker: "Drop to stick it right there",
    selHintTextDrag: "Drop here to start writing",
    saveTpl: "Save as template",
    toastTplSaved: "Saved — find it under the built-in templates",
    toastTplApplied: "Your template applied",
    toastTplDeleted: "Template removed",
    delTplH: "Remove this template?",
    delTplP: "The layout on the page stays — only the template card is removed.",
    delTplYes: "Remove",
    hMotion: "Motion",
    mNone: "Off", mFloat: "Float", mSway: "Sway", mGlow: "Glow",
    coachMotion: "Stickers can move — try Float, Sway or Glow. Click anywhere to continue",
    coachBold: "Text styles live here — swap fonts, flip light/dark, or bold. Click anywhere to continue",
    toastCoachReset: "Guides reset — they'll show up again on your next actions",
    setTabGeneral: "General", setTabAI: "AI Auto-annotate", setTabGuide: "How-to",
    btnCoachReset: "Replay first-time guides",
    guidePhotos: "Photos: click a thumbnail to fill the next slot, or drag one onto the canvas to place it anywhere",
    guideCrop: "Crop: drag inside a selected photo to reframe, hold Cmd/Ctrl and drag to move it, double-click to swap",
    guideText: "Text: double-click to rewrite; drag a text button onto the canvas to place it",
    guideSticker: "Stickers: drag to place; select one to add motion (float / sway / glow)",
    guideTabs: "Page tabs: drag a tab to reorder pages",
    guideCoach: "First-time tips pop up as a spotlight right on the spot — click anywhere to continue",
    coachPhotos: "Photos auto-fill the dashed slots. Click a thumbnail to place another, or drag it onto the page",
    coachTextEdit: "Double-click to rewrite the text",
    btnBold: "Bold", btnUnbold: "Unbold",
    emptyTpl: "Nothing to save yet — arrange the page first",
    tplUser: "My template",
    selHintCrop: "Drag to adjust the crop · hold {mod} and drag to move the photo · double-click to swap it",
    btnTitle: "Big title", btnNote: "Hand note", btnDate: "Date badge",
    btnQuote: "Quote", btnHighlight: "Highlight", btnCheck: "Checklist",
    btnUp: "Up", btnDown: "Down", btnDel: "Delete", btnFront: "Front", btnBack: "Back",
    saveOn: "Autosave on", footer: "A5 · 300 DPI · up to 8 pages",
    addPage: "Add page", toastPageAdded: "Page added",
    delPage: "Remove page", delPageH: "Remove this page?",
    delPageP: "This page's layout and content will be removed. Photos stay in your library.",
    delPageYes: "Remove page", toastPageRemoved: "Page removed",
    toastReordered: "Pages reordered",
    modalH: "Remove watermark & export HD",
    modalP: "Export a clean 300 DPI print-ready PDF (no watermark on any page), and order an A5 hardcover memory book shipped to your door ($49, concierge print).",
    modalBtn: "Unlock this book — $9.9",
    modalClose: "Not now",
    modalNote: "MVP validation: you will be guided to checkout (Stripe link) — manual delivery for now.",
    toastSaved: "Saved", toastExported: "Exported — check downloads",
    toastTemplate: "Template applied — this page was redone",
    toastRefilled: "Template applied — photos re-filled into new slots",
    toastNoSlots: "No empty slots — photo placed free-form",
    toastPaid: "MVP demo: this is where the Stripe link goes",
    btnUndo: "Undo", btnRedo: "Redo",
    btnPreview: "Preview", bookPreparing: "Preparing book preview…",
    cfH: "Apply template will redo this page",
    cfP: "Switching will redo this page with the new template: your photos are re-filled into the new slots automatically (extras get scattered), text and stickers are removed.",
    cfYes: "Redo this page", cfNo: "Keep current",
    btnAuto: "Auto layout", alRangeH: "Auto layout",
    alRangeP: "Photos fill the slots automatically; existing content in the chosen range will be redone. Photos not yet used go first.",
    alRangeAll: "Whole book", alRangePage: "This page only", alNoPhotos: "Upload some photos first",
    alAllConfirmH: "Lay out the whole book?", alAllConfirmP: "Every page will be redone with the plan — existing layouts cannot be recovered.", alAllConfirmYes: "Redo all pages",
    alDone: "Book laid out (basic)", alDoneAI: "Book laid out with AI captions",
    alAIFail: "AI failed — used basic layout instead",
    busyAI: "AI is looking at your photos…", busyLayout: "Laying out your book…",
    aiH: "AI auto-annotation (optional)",
    aiP: "Add an API key for an OpenAI-compatible vision model. If you confirm AI use during Auto Layout, Pageful sends thumbnails from your entire photo library to your configured AI provider, even when laying out only the current page. You can always choose local layout instead.",
    aiSendH: "Send thumbnails to your AI provider?",
    aiSendP: (n) => `This sends ${n === 1 ? "1 photo thumbnail" : n + " photo thumbnails"} from your entire photo library, including any photos outside the current page, to your configured AI provider.`,
    aiSendYes: "Send and use AI", aiSendNo: "Lay out locally",
    aiSave: "Save", aiClear: "Clear KEY", aiClose: "Close", aiSaved: "AI settings saved", aiCleared: "API KEY removed",
    aiBasePh: "Base URL (default https://api.openai.com/v1)", aiModelPh: "Model (default gpt-4o-mini)",
    exH: "Export book as PDF",
    exP: "Pick pages to export (300 DPI print-ready; free version carries a trial watermark on each page).",
    exGo: "Generate PDF", exClose: "Cancel",
    exEmpty: "empty", exExporting: "Exporting pages…", exNoPages: "No pages selected",
    setH: "Settings", setLang: "Language", setVer: "Version", setLicense: "License",
    licenseTrial: "Trial — export carries a watermark", setUnlock: "Unlock — $9.9", setClose: "Close",
  },
  zh: {
    logoSub: "照片做成手帐纪念册",
    tabs: ["封面", "第 1 页", "第 2 页", "第 3 页", "第 4 页", "第 5 页", "第 6 页", "第 7 页"],
    btnExport: "导出",
    btnInkLight: "浅色文字", btnInkDark: "深色文字",
    hPhotos: "照片", hStickers: "贴纸 · 胶带", hText: "文字",
    hPaper: "纸张底纹", hTemplates: "页面模板", hTemplatesHint: "换模板会重做本页", hSelection: "选中对象",
    photoAdd: "上传照片",
    photoDel: "从照片库移除",
    photoDeleted: "已从照片库移除 — 页面上已放置的照片不受影响",
    selHintPending: "点左侧照片库里的图片填入高亮框；双击空槽也可从外面导一张图",
    selHintDrag: "松手放置：落点下有空槽就入槽，没有就自由摆放",
    selHintLib: "点击照片落到画布中央，或直接拖到想要的空位；想填进某个空槽，先点槽再点图",
    selHintText: "双击文字可编辑内容",
    selHintTabs: "拖动页签可调整页序",
    selHintSticker: "松手把贴纸贴在落点",
    selHintTextDrag: "松手在这里写字",
    saveTpl: "存为模板",
    toastTplSaved: "已存进我的模板——在内置模板下方",
    toastTplApplied: "已套用你的模板",
    toastTplDeleted: "模板已删除",
    delTplH: "删除这个模板？",
    delTplP: "页面上的编排不受影响，只删除模板卡片。",
    delTplYes: "删除",
    hMotion: "微动",
    mNone: "无", mFloat: "浮动", mSway: "摇摆", mGlow: "呼吸",
    coachMotion: "贴纸可以动起来——试试浮动 / 摇摆 / 呼吸。点击任意处继续",
    coachBold: "文字样式都在这里——换字体、调深浅、加粗。点击任意处继续",
    toastCoachReset: "引导已重置——下次操作时会重新出现",
    setTabGeneral: "通用", setTabAI: "AI 自动标注", setTabGuide: "使用说明",
    btnCoachReset: "重看新手引导",
    guidePhotos: "照片：点左栏缩略图自动填槽；拖到画布任意位置散放",
    guideCrop: "裁切：选中槽内照片，拖动调整裁切区域，Cmd/Ctrl 拖动移动照片，双击换图",
    guideText: "文字：双击改写内容；文字按钮可拖到画布指定位置",
    guideSticker: "贴纸：拖到画布任意位置；选中后可加微动（浮动 / 摇摆 / 呼吸）",
    guideTabs: "页签：拖动顶部页签可重排页顺序",
    guideCoach: "首次使用会在对应位置弹出聚光灯提示，点击任意处继续",
    coachPhotos: "照片会自动填进虚线框；点库里的图再放一张，或直接拖到画布任意位置",
    coachTextEdit: "双击文字即可改写内容",
    btnBold: "加粗", btnUnbold: "去加粗",
    emptyTpl: "还没有内容可存——先编排页面",
    tplUser: "我的模板",
    selHintCrop: "拖动可调整框内显示的区域；按住 {mod} 拖动可移动整张照片；双击可换一张图",
    photoHint: "照片会自动填入虚线空位；点缩略图可继续添加。",
    btnTitle: "大标题", btnNote: "手写批注", btnDate: "日期角标",
    btnQuote: "引用体", btnHighlight: "荧光划重点", btnCheck: "清单项",
    btnUp: "上移", btnDown: "下移", btnDel: "删除", btnFront: "置顶", btnBack: "置底",
    saveOn: "自动保存已开启", footer: "A5 · 300 DPI · 最多 8 页",
    addPage: "添加页面", toastPageAdded: "已添加新页面",
    delPage: "删除本页", delPageH: "删除这一页？",
    delPageP: "本页的排版和内容会删除；照片仍保留在照片库中。",
    delPageYes: "删除本页", toastPageRemoved: "已删除页面",
    toastReordered: "页面顺序已调整",
    modalH: "去水印高清导出",
    modalP: "导出无水印 300 DPI 印刷级整本 PDF，还可下单 A5 硬壳纪念册直寄到家（$49，人工对接印厂）。",
    modalBtn: "解锁这一册 — $9.9",
    modalClose: "先不用",
    modalNote: "MVP 验证阶段：点击后进入支付引导（Stripe 链接），暂为人工发货。",
    toastSaved: "已保存", toastExported: "已导出 — 看看下载目录",
    toastTemplate: "模板已应用 — 本页已重做",
    toastRefilled: "模板已应用 — 照片已重新填入新模板",
    toastNoSlots: "没有空位了 — 照片已自由放置",
    toastPaid: "MVP 演示：这里将接入 Stripe 支付链接",
    btnUndo: "撤销", btnRedo: "重做",
    btnPreview: "预览", bookPreparing: "正在生成翻页预览…",
    cfH: "换模板会重做本页",
    cfP: "换模板会用新模板重做本页：已有照片会自动填入新模板的空位（放不下的会散放在页面上），文字和贴纸会清除。",
    cfYes: "重做本页", cfNo: "保留现状",
    btnAuto: "自动排布", alRangeH: "自动排布",
    alRangeP: "照片会自动铺进槽位，所选范围的现有内容会重做；没用过的照片优先。",
    alRangeAll: "排布整本", alRangePage: "只排这一页", alNoPhotos: "先上传几张照片",
    alAllConfirmH: "排布整本？", alAllConfirmP: "所有页面会按计划重做，现有排版无法找回。", alAllConfirmYes: "重排所有页",
    alDone: "排布完成（基础模式）", alDoneAI: "排布完成（AI 批注）",
    alAIFail: "AI 失败 — 已用基础排布兜底",
    busyAI: "AI 正在识别照片内容…", busyLayout: "正在排布整本相册…",
    aiH: "AI 自动标注（可选）",
    aiP: "可填写兼容 OpenAI 的视觉模型 API 密钥。自动排布时，如果你确认使用 AI，拾页会把整个照片库的缩略图发送给你配置的模型服务，即使只排当前页。你也可以选择仅在本机排布。",
    aiSendH: "将缩略图发送给 AI 服务？",
    aiSendP: (n) => `将把整个照片库中的 ${n} 张缩略图发送给你配置的模型服务，包括当前页以外的照片。`,
    aiSendYes: "发送并使用 AI", aiSendNo: "仅在本机排布",
    aiSave: "保存", aiClear: "清除 KEY", aiClose: "关闭", aiSaved: "AI 设置已保存", aiCleared: "已清除 API KEY",
    aiBasePh: "Base URL（默认 https://api.openai.com/v1）", aiModelPh: "Model（默认 gpt-4o-mini）",
    exH: "导出整本 PDF",
    exP: "选择要导出的页面（300 DPI 印刷级；免费版每页带试用水印）。",
    exGo: "生成 PDF", exClose: "取消",
    exEmpty: "空页", exExporting: "正在导出页面…", exNoPages: "还没有勾选任何页面",
    setH: "设置", setLang: "语言 · Language", setVer: "版本", setLicense: "购买状态",
    licenseTrial: "试用版 — 导出带水印", setUnlock: "解锁去水印 — $9.9", setClose: "关闭",
  },
};
// 语言：URL 参数 > 用户上次选择（localStorage）> 英文默认；Settings 里可就地切换不重载
let lang = new URLSearchParams(location.search).get("lang") || localStorage.getItem("shibook:lang") || "en";
if (lang !== "zh") lang = "en";
const t = (k) => I18N[lang][k] ?? I18N.en[k] ?? k;

function applyI18n() {
  document.querySelector(".logo small").textContent = t("logoSub");
  const $ = (id) => document.getElementById(id);
  // 带 icon 的按钮文案在 span 里（textContent 会连 SVG 一起清掉）
  $("btn-export").querySelector("span").textContent = t("btnExport");
  $("btn-preview").querySelector("span").textContent = t("btnPreview");
  $("btn-undo").querySelector("span").textContent = t("btnUndo");
  $("btn-redo").querySelector("span").textContent = t("btnRedo");
  $("cf-h").textContent = t("cfH");
  $("cf-p").textContent = t("cfP");
  $("btn-cf-yes").textContent = t("cfYes");
  $("btn-cf-no").textContent = t("cfNo");
  $("ex-h").textContent = t("exH");
  $("ex-p").textContent = t("exP");
  $("btn-export-go").textContent = t("exGo");
  $("btn-export-close").textContent = t("exClose");
  $("btn-auto").querySelector("span").textContent = t("btnAuto");
  $("set-h").textContent = t("setH");
  $("set-lang-h").textContent = t("setLang");
  $("set-ai-h").textContent = t("aiH");
  $("ai-p").textContent = t("aiP");
  $("ai-base").placeholder = t("aiBasePh");
  $("ai-model").placeholder = t("aiModelPh");
  $("btn-ai-save").textContent = t("aiSave");
  $("btn-ai-clear").textContent = t("aiClear");
  $("set-ver-h").textContent = t("setVer");
  $("set-license-h").textContent = t("setLicense");
  $("license-state").textContent = t("licenseTrial");
  $("btn-license-unlock").textContent = t("setUnlock");
  $("btn-settings-close").textContent = t("setClose");
  // 设置弹窗 tab 与使用说明条目（modal 区域不在 aside 通用扫描内）
  document.querySelectorAll("#modal-settings [data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  $("btn-lang-en").classList.toggle("active", lang === "en");
  $("btn-lang-zh").classList.toggle("active", lang === "zh");
  $("photo-hint").textContent = t("photoHint");
  $("btn-up").textContent = t("btnUp");
  $("btn-down").textContent = t("btnDown");
  $("btn-front").textContent = t("btnFront");
  $("btn-back").textContent = t("btnBack");
  $("btn-del").textContent = t("btnDel");
  $("save-state").textContent = t("saveOn");
  document.querySelector("footer span:last-child").textContent = t("footer");
  document.querySelector(".modal h2").textContent = t("modalH");
  document.querySelector(".modal p").textContent = t("modalP");
  $("btn-paid-go").textContent = t("modalBtn");
  $("btn-paid-close").textContent = t("modalClose");
  document.querySelector(".modal .note").textContent = t("modalNote");
  // 按键赋值而非 DOM 顺序：双栏后 aside 有两个，顺序法会错位
  const i18nMap = {
    hPhotos: t("hPhotos"), hStickers: t("hStickers"), hText: t("hText"),
    hPaper: t("hPaper"), hTemplates: t("hTemplates"), hTemplatesHint: t("hTemplatesHint"),
    hSelection: t("hSelection"), hMotion: t("hMotion"),
    mNone: t("mNone"), mFloat: t("mFloat"), mSway: t("mSway"), mGlow: t("mGlow"),
    saveTpl: t("saveTpl"),
    btnTitle: t("btnTitle"), btnNote: t("btnNote"), btnDate: t("btnDate"),
    btnQuote: t("btnQuote"), btnHighlight: t("btnHighlight"), btnCheck: t("btnCheck"),
  };
  document.querySelectorAll("aside [data-i18n]").forEach((el) => {
    el.textContent = i18nMap[el.dataset.i18n] ?? el.textContent;
  });
  updateInkBtn(); // 选中态按钮文案随语言刷新
  updateMotionBtns();
  updateBoldBtn();
  refreshHint(); // 提示文案随语言刷新
}

// ── 画布与页面状态 ────────────────────────────────────────

const MAX_PAGES = 8; // 页面可加至上限；A5 册子 8 页是当前档位
const EXTRA_PROPS = ["kind", "slotIndex", "photoId", "motion"];
const pageKey = (i) => `shibook:page:${i}`;
const textures = makeTextures();

const canvas = new fabric.Canvas("canvas", {
  width: PAGE_W,
  height: PAGE_H,
  preserveObjectStacking: true,
  selection: true,
});

// 页签数持久化在 shibook:pages——页面存档键（shibook:page:i）只在使用过才有，
// 「切到过但没编辑」的页没有键，稀疏键会让按连续键扫描漏页（曾致刷新后 Page 4 页签消失、
// 点「＋」又把旧档当新页带出来）。无元数据的旧档按连续键扫描迁移，保底 4
const PAGES_KEY = "shibook:pages";

function loadPageCount() {
  const n = parseInt(localStorage.getItem(PAGES_KEY) ?? "", 10);
  if (Number.isFinite(n) && n >= 1 && n <= MAX_PAGES) return n;
  // 旧档迁移：按「最高非空存档键」计数——「切到过但没编辑」的页没有键，稀疏时连续扫描会漏页
  let c = 0;
  for (let i = 0; i < MAX_PAGES; i++) {
    if (localStorage.getItem(pageKey(i))) c = i + 1;
  }
  return Math.max(4, c);
}

function savePageCount() {
  localStorage.setItem(PAGES_KEY, String(pages.length));
}

const pages = Array.from({ length: loadPageCount() }, () => ({ loaded: false, undo: [], redo: [] }));
let current = 0;
let suppressSave = false;
let suppressHistory = false;
const HISTORY_MAX = 40;

let saveTimer = null;
function scheduleSave() {
  clearTimeout(saveTimer);
  pageShotCache.clear(); // 编辑即失效页快照缓存
  saveTimer = setTimeout(saveCurrentPage, 600);
}

// ── 页快照（页签 hover 预览 / 3D 翻页书同源）：存档回填后离屏 StaticCanvas 渲染 ──
const pageShotCache = new Map(); // "i:mult" → jpeg dataURL
async function renderPageShot(i, mult = 0.5) {
  const key = `${i}:${mult}`;
  if (pageShotCache.has(key)) return pageShotCache.get(key);
  const off = new fabric.StaticCanvas(null, { width: PAGE_W, height: PAGE_H });
  try {
    const raw = localStorage.getItem(pageKey(i));
    if (raw) {
      await off.loadFromJSON(await hydratePageJSON(JSON.parse(raw)));
      off.renderAll();
    } else {
      // 未存档页（新建未访问）渲染默认模板，别出白纸
      await applyTemplate(off, i === 0 ? "cover" : "timeline", textures.cream);
    }
    const url = off.toDataURL({ format: "jpeg", quality: 0.8, multiplier: mult });
    pageShotCache.set(key, url);
    return url;
  } catch (e) {
    console.warn("[pageshot]", i, e);
    return null;
  } finally {
    off.dispose(); // 失败路径也要释放离屏画布，别泄漏
  }
}

// ── 撤销/重做 ─────────────────────────────────────────────
// 栈存"操作后稳定态"快照：事件流 120ms 合并为一步；推前查重（跳过恢复态回灌/空操作）

// 页面存档瘦身：照片对象存 idb:<photoId> 引用、背景纸纹存 bg:<id> 引用，恢复时回填。
// 否则每页存档全量复制 mid 照片 + 整张纸纹 dataURL（~1.5MB/页），几页就爆 localStorage
// 5MB 配额——自动排布曾必现末页写入静默失败
const IDB_SRC = "idb:";
const BG_REF = "bg:";
const BLANK_SRC = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAAAAAAALAAAAAABAAEAAAICTAEAOw==";

function slimPageJSON(json) {
  for (const o of json.objects ?? []) {
    if (o.kind === "photo" && o.photoId) o.src = IDB_SRC + o.photoId;
  }
  const bg = json.backgroundImage;
  if (typeof bg?.src === "string" && !bg.src.startsWith(BG_REF)) {
    const id = Object.keys(textures).find((k) => textures[k] === bg.src);
    if (id) bg.src = BG_REF + id;
  }
  return json;
}

async function hydratePageJSON(state) {
  const bg = state.backgroundImage;
  if (typeof bg?.src === "string" && bg.src.startsWith(BG_REF)) {
    bg.src = textures[bg.src.slice(BG_REF.length)] ?? BLANK_SRC;
  }
  const refs = new Map(); // photoId -> 待回填的对象列表
  for (const o of state.objects ?? []) {
    if (typeof o.src === "string" && o.src.startsWith(IDB_SRC)) {
      const id = o.src.slice(IDB_SRC.length);
      if (!refs.has(id)) refs.set(id, []);
      refs.get(id).push(o);
    }
  }
  if (!refs.size) return state;
  const byId = new Map((await getPhotoMids([...refs.keys()])).map((m) => [m.id, m.mid]));
  for (const [id, objs] of refs) {
    const src = byId.get(id) ?? BLANK_SRC; // 照片已从库中删除：占位灰点，不让整页恢复崩
    for (const o of objs) o.src = src;
  }
  return state;
}

let histTimer = null;
// 微动对象序列化归位：float/sway 每帧改 top/angle、glow 每帧改 opacity/scale，
// 快照若捕捉到偏移，「每次 push 快照都不同」会让撤销栈堆满微动中间态（undo 表现为
// 恢复到偏移位置、贴纸怎么都撤不掉）。序列化前把微动对象归位到 __mBase 基准态；
// glow 的 shadow.blur 走绝对范围（3~8）自愈，不进基准。所有 canvas.toObject(EXTRA_PROPS)
// 调用点统一走这里。
function snapshotJSON() {
  const json = canvas.toObject(EXTRA_PROPS);
  const objs = canvas.getObjects();
  for (let i = 0; i < objs.length; i++) {
    const o = objs[i];
    const so = json.objects[i];
    if (o.motion && o.__mBase && so) {
      so.top = o.__mBase.top;
      so.angle = o.__mBase.angle;
      so.scaleX = o.__mBase.sx;
      so.scaleY = o.__mBase.sy;
      so.opacity = o.__mBase.op;
    }
  }
  return json;
}
function pushHistoryNow() {
  clearTimeout(histTimer); histTimer = null; // 触发即清：僵尸 id 会让 flushHistory 误判有挂起操作
  if (placeAnims > 0) return; // 入场动画中：angle/scale 是过冲中间态，不入栈——收尾统一推终态
  const p = pages[current];
  const snap = JSON.stringify(slimPageJSON(snapshotJSON()));
  if (p.undo[p.undo.length - 1] === snap) return;
  p.undo.push(snap);
  if (p.undo.length > HISTORY_MAX) p.undo.shift();
  p.redo.length = 0;
}

function pushHistory() {
  if (suppressHistory) return;
  clearTimeout(histTimer);
  histTimer = setTimeout(pushHistoryNow, 120);
}

async function restoreState(state) {
  await hydratePageJSON(state); // idb: 引用回填 mid dataURL（旧档全量 src 原样放行）
  placeGen++; // 在跑的入场动画残余 rAF 作废（settleAnims 已等过自然收尾，这里是防御）
  restoring = true; // 守卫窗口：恢复中 switchPage/undo/redo 一律忽略——半恢复画布被
  // saveCurrentPage 落盘会把页存档污染成缺对象状态（快速连点页签实锤路径）
  suppressHistory = true;
  suppressSave = true;
  clearTimeout(histTimer);
  try {
    await canvas.loadFromJSON(state);
    canvas.requestRenderAll();
  } catch (e) {
    console.warn("[restore] loadFromJSON failed:", e);
    throw e;
  } finally {
    restoring = false;
    suppressHistory = false;
    suppressSave = false;
  }
}

function flushHistory() {
  if (histTimer) {
    clearTimeout(histTimer);
    histTimer = null;
    pushHistoryNow();
  }
}

// 在跑的入场动画先让它自然跑完（后台标签 rAF 节流时最多等 600ms 强制作废）。
// 必须在改 current / pop 栈之前调：pushHistoryNow/saveCurrentPage 都按 current 落笔，
// 动画闸门压住的终态入栈与存档属于当前页——切页后调就写错键了。
// 「加贴纸立刻切页/撤销」不丢贴纸全靠这段兜住
async function settleAnims() {
  if (placeAnims > 0) {
    await Promise.race([
      (async () => {
        while (placeAnims > 0) await new Promise((r) => requestAnimationFrame(r));
      })(),
      new Promise((r) => setTimeout(r, 600)),
    ]);
    placeGen++; // 残余 rAF 循环作废（超时路径）
    placeAnims = 0;
    suppressSave = false;
    suppressHistory = false;
    clearTimeout(histTimer);
    pushHistoryNow(); // 收尾已推过则查重挡住；超时路径补推终态（动画中间态近似）
    saveCurrentPage();
  }
}

let restoring = false; // loadFromJSON 是逐对象异步 add，两个恢复并发会交叉污染画布——快速连按直接忽略

async function undo() {
  if (restoring) return;
  const p = pages[current];
  await settleAnims();
  flushHistory(); // 120ms 合并窗内的操作先入栈，保证刚做的动作可撤
  if (p.undo.length <= 1) return;
  restoring = true;
  try {
    suppressHistory = true; // pop 期间对象事件不推栈
    clearTimeout(histTimer);
    p.redo.push(p.undo.pop());
    suppressHistory = false;
    await restoreState(JSON.parse(p.undo[p.undo.length - 1]));
    saveCurrentPage();
  } finally {
    restoring = false;
  }
}

async function redo() {
  if (restoring) return;
  const p = pages[current];
  await settleAnims();
  flushHistory(); // 挂着的操作是新历史，会清空 redo；无挂起则 redo 正常走
  const next = p.redo.pop();
  if (!next) return;
  restoring = true;
  try {
    suppressHistory = true;
    clearTimeout(histTimer);
    p.undo.push(next);
    suppressHistory = false;
    await restoreState(JSON.parse(next));
    saveCurrentPage();
  } finally {
    restoring = false;
  }
}

function saveCurrentPage() {
  if (suppressSave) return;
  try {
    localStorage.setItem(pageKey(current), JSON.stringify(slimPageJSON(snapshotJSON())));
    const now = new Date().toTimeString().slice(0, 8);
    document.getElementById("save-state").textContent = `${t("saveOn")} · ${now}`;
  } catch {
    document.getElementById("save-state").textContent =
      lang === "zh" ? "⚠ 存储空间不足，请删减照片" : "⚠ Storage full — remove some photos";
  }
}

canvas.on("object:modified", (e) => {
  // 用户动过的模板字（改标题/写批注）视为用户内容，换模板前需要确认
  const t = e.target;
  if (t?.isType?.("i-text") && !t.kind) t.set({ kind: "text" });
  pushHistory();
  scheduleSave();
});
canvas.on("object:added", () => { pushHistory(); scheduleSave(); });
canvas.on("object:removed", () => { pushHistory(); scheduleSave(); });

async function switchPage(i, { force = false, save = true, silent = false } = {}) {
  if (i === current && !force) return;
  if (restoring) return; // 上一次恢复（切页/撤销/导出回放）还在逐对象重建画布——
  // 此刻 saveCurrentPage 会把半恢复状态写进目标页键，污染存档
  setPendingSlot(null); // 待填槽属于旧页（槽对象将随画布重建作废），残留会让库图点选填错页
  clearSlotPulse();
  await settleAnims(); // 动画收尾的入栈/存档必须落在源页：current 还没改，先等它跑完
  // save:false：addPage/removePage 场景画布内容不属于目标页（新建=空白、删除=待删页），不能存进目标键
  if (save) saveCurrentPage();
  clearTimeout(histTimer);
  current = i;
  const raw = localStorage.getItem(pageKey(i));
  if (raw) {
    try {
      await restoreState(JSON.parse(raw));
    } catch {
      console.warn(`[switch] page ${i} archive restore failed — falling back to template`);
      await applyTemplate(canvas, i === 0 ? "cover" : "timeline", textures.cream);
    }
  } else {
    await applyTemplate(canvas, i === 0 ? "cover" : "timeline", textures.cream);
  }
  pages[i].loaded = true;
  pushHistoryNow(); // 本页历史基线
  renderTabs();
  if (!silent) playSfx("turn"); // 纸页翻动；init 加载传 silent
}

let dragTab = null; // 正在拖动的页签下标

// 页签 hover 页面预览气泡
let peekTimer = null;
function peekHide() {
  clearTimeout(peekTimer);
  const peek = document.getElementById("tab-peek");
  peek.classList.remove("show");
  peek.hidden = true;
}

function renderTabs() {
  peekHide(); // 页签重建（切页/增删）时收掉悬浮预览
  const box = document.getElementById("tabs");
  box.innerHTML = "";
  pages.forEach((_, i) => {
    const b = document.createElement("button");
    b.className = "tab" + (i === current ? " active" : "");
    b.textContent = t("tabs")[i];
    b.onclick = () => switchPage(i);
    // hover 400ms 浮出该页缩略图（离屏快照缓存，编辑失效）
    b.addEventListener("mouseenter", () => {
      clearTimeout(peekTimer);
      peekTimer = setTimeout(async () => {
        const url = await renderPageShot(i, 0.35);
        // 快照渲染是慢异步：等待期间已移开或页签已重建（b 离开 DOM）就别弹，
        // 否则旧页缩略图会盖在错误的悬停位置上（幽灵气泡）
        if (!url || !b.matches(":hover")) return;
        const peek = document.getElementById("tab-peek");
        peek.querySelector("img").src = url;
        peek.hidden = false;
        const r = b.getBoundingClientRect();
        const pw = 190 + 12, left = Math.min(Math.max(8, r.left + r.width / 2 - pw / 2), window.innerWidth - pw - 8);
        peek.style.left = `${left}px`;
        peek.style.top = `${r.bottom + 8}px`;
        requestAnimationFrame(() => peek.classList.add("show"));
      }, 400);
    });
    b.addEventListener("mouseleave", () => peekHide());
    // 页签可拖动重排（HTML5 DnD），目标页签高亮指示落点
    b.draggable = true;
    b.ondragstart = (e) => {
      dragTab = i;
      dragSoundOn = true;
      startSfxLoop("slide", { volume: 0.1 }); // 页签拖动：同款滑移声，更轻
      e.dataTransfer.effectAllowed = "move";
      // 拖动预览快照会连右上角溢出的 ✕ 角标一起截进去，先藏掉再异步恢复
      const badge = b.querySelector(".tab-del");
      if (badge) {
        badge.style.display = "none";
        setTimeout(() => { badge.style.display = ""; }, 0);
      }
    };
    b.ondragover = (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (dragTab !== null && dragTab !== i) b.classList.add("drop-target");
    };
    b.ondragleave = () => b.classList.remove("drop-target");
    b.ondrop = (e) => {
      e.preventDefault();
      b.classList.remove("drop-target");
      if (dragTab !== null && dragTab !== i) reorderPages(dragTab, i);
      dragTab = null;
    };
    b.ondragend = () => {
      dragTab = null;
      dragSoundOn = false;
      stopSfxLoop();
      document.querySelectorAll("#tabs .drop-target").forEach((el) => el.classList.remove("drop-target"));
    };
    // hover 页签浮出 ✕（与照片库删除同一交互语言）；至少保留 1 页
    if (pages.length > 1) {
      const del = document.createElement("span");
      del.className = "tab-del";
      del.textContent = "✕";
      del.title = t("delPage");
      del.onclick = (e) => { e.stopPropagation(); removePage(i); };
      b.appendChild(del);
    }
    box.appendChild(b);
  });
  // 「＋ 添加页面」：未达上限才显示
  if (pages.length < MAX_PAGES) {
    const add = document.createElement("button");
    add.className = "tab tab-add";
    add.textContent = "＋";
    add.title = t("addPage");
    add.onclick = () => addPage(); // 新建页的翻页声在 addPage→switchPage(save:false) 里播
    box.appendChild(add);
  }
}

// 页签重排：画布存档键（shibook:page:i）与 pages 数组同步平移
async function reorderPages(from, to) {
  if (from === to) return;
  saveCurrentPage();
  const keys = pages.map((_, i) => pageKey(i));
  const data = keys.map((k) => localStorage.getItem(k));
  const moved = data.splice(from, 1)[0];
  data.splice(to, 0, moved);
  data.forEach((v, i) => {
    if (v === null) localStorage.removeItem(keys[i]);
    else localStorage.setItem(keys[i], v);
  });
  pages.splice(to, 0, pages.splice(from, 1)[0]);
  // 当前页号跟随它代表的页面移动
  if (current === from) current = to;
  else if (from < current && current <= to) current--;
  else if (to <= current && current < from) current++;
  await switchPage(current, { force: true });
  renderTabs();
  toast(t("toastReordered"));
}

async function addPage() {
  if (pages.length >= MAX_PAGES) return;
  playSfx("turn"); // 点击瞬间响：switchPage 尾部播会落在 applyTemplate 铺模板之后，迟到
  saveCurrentPage();
  pages.push({ loaded: false, undo: [], redo: [] });
  savePageCount(); // 页签数持久化，刷新后恢复
  // current 交给 switchPage 改：先改会害 saveCurrentPage 把旧页内容写进新页键
  await switchPage(pages.length - 1, { force: true, save: false, silent: true }); // 声已在此播，防双响
  renderTabs();
  toast(t("toastPageAdded"));
}

// 弹窗统一关闭口：✕ 与 ESC 都是「返回/取消」，走 mask._onCancel（未注册时仅隐藏）
function closeModal(m) {
  m.classList.remove("show");
  const fn = m._onCancel;
  m._onCancel = null;
  fn?.();
}
document.addEventListener("click", (e) => {
  const x = e.target.closest(".modal-x");
  if (x) closeModal(x.closest(".modal-mask"));
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  coachHide(); // 引导蒙版开着时 ESC 也算学会
  const masks = [...document.querySelectorAll(".modal-mask.show")];
  if (masks.length) closeModal(masks[masks.length - 1]); // 最上层
});

// modal-confirm 多方共用（换模板/删页/整本重排）：每次打开设全套文案，防上次的残留
function askConfirm(h, p, yes, no) {
  return new Promise((resolve) => {
    const m = document.getElementById("modal-confirm");
    document.getElementById("cf-h").textContent = h;
    document.getElementById("cf-p").textContent = p;
    document.getElementById("btn-cf-yes").textContent = yes;
    document.getElementById("btn-cf-no").textContent = no;
    m.classList.add("show");
    const done = (v) => {
      m.classList.remove("show");
      m._onCancel = null;
      m.onclick = null;
      resolve(v);
    };
    m._onCancel = () => done(null); // ✕/ESC 接进第三态：双按钮选择弹窗（如排布范围）里 no 也是有效选项，不能混
    document.getElementById("btn-cf-yes").onclick = () => done(true);
    document.getElementById("btn-cf-no").onclick = () => done(false);
    m.onclick = (e) => { if (e.target === m) done(null); }; // 遮罩=取消第三态
  });
}

function confirmRemovePage() {
  return askConfirm(t("delPageH"), t("delPageP"), t("delPageYes"), t("cfNo"));
}

// 删除页：存档键（shibook:page:i）从 i 起整体前移，腾空的最高位键清掉
async function removePage(i) {
  if (pages.length <= 1) return;
  if (!(await confirmRemovePage())) return;
  playSfx("tear"); // 撕纸：页被撕掉
  const n = pages.length;
  localStorage.removeItem(pageKey(i));
  for (let k = i + 1; k < n; k++) {
    const v = localStorage.getItem(pageKey(k));
    if (v === null) localStorage.removeItem(pageKey(k - 1));
    else localStorage.setItem(pageKey(k - 1), v);
  }
  localStorage.removeItem(pageKey(n - 1));
  pages.splice(i, 1);
  savePageCount(); // 页签数持久化，刷新后恢复
  // 删当前页 → 顺位页顶到同一序号；删前面的页 → 当前页号左移
  if (current > i) current--;
  if (current >= pages.length) current = pages.length - 1;
  await switchPage(current, { force: true, save: false }); // 画布上是被删页内容，不能存进目标键
  renderTabs();
  toast(t("toastPageRemoved"));
}

// ── 视图缩放（A5 纸适配窗口） ─────────────────────────────

function fitZoom() {
  const stage = document.querySelector(".stage");
  const z = Math.max(
    Math.min(
      (stage.clientWidth - 56) / PAGE_W,
      (stage.clientHeight - 56) / PAGE_H,
      1
    ),
    0.2
  );
  // transform:scale 不改布局占位，用补偿层把页面尺寸撑到缩放后大小
  const fit = document.querySelector(".paper-fit");
  fit.style.width = `${PAGE_W * z}px`;
  fit.style.height = `${PAGE_H * z}px`;
  document.querySelector(".paper-wrap").style.transform = `scale(${z})`;
}
window.addEventListener("resize", fitZoom);

// ── 照片库 ────────────────────────────────────────────────

let library = loadLibrary();

function renderLibrary() {
  const box = document.getElementById("photo-lib");
  box.innerHTML = "";
  library.slice(-15).forEach((item) => {
    const wrap = document.createElement("div");
    wrap.className = "photo-item";
    const img = document.createElement("img");
    img.src = item.thumb;
    img.title = "add to page";
    // 拖库缩略图上画布：dragstart 带照片 id，drop 时有槽入槽/无槽落松手点（与拖文件同语法）
    img.draggable = true;
    img.ondragstart = (e) => {
      e.dataTransfer.setData("application/x-pageful-photo", item.id);
      e.dataTransfer.effectAllowed = "copy";
    };
    img.onclick = async () => {
      const [mid] = await getPhotoMids([item.id]);
      if (!mid) return;
      // 有待填空槽（点了槽但库里已有照片的场景）：填进槽，而不是落到画布中心
      if (pendingSlot) {
        const slot = pendingSlot;
        setPendingSlot(null);
        clearSlotPulse();
        playSfx("drop"); // 照片落纸
        animatePlace(await addPhotoObject(canvas, mid.mid, item.id, slot));
      } else {
        playSfx("drop"); // 照片落纸
        animatePlace(await addPhotoObject(canvas, mid.mid, item.id), { scaleFrom: 0.7 });
      }
    };
    // hover 浮出 ❌ 角标：点缩略图是加照片，点角标才是删——两个命中区分开
    const del = document.createElement("button");
    del.className = "photo-del";
    del.textContent = "✕";
    del.title = t("photoDel");
    del.onclick = async (e) => {
      e.stopPropagation();
      playSfx("peel"); // 轻剥离：从库里抽走（页面元素删除才是完整撕 tear）
      try { await deletePhoto(item.id); } catch { /* IndexedDB 失败也照常移出索引 */ }
      library = library.filter((l) => l.id !== item.id);
      saveLibrary(library);
      renderLibrary();
      toast(t("photoDeleted"));
    };
    wrap.append(img, del);
    box.appendChild(wrap);
  });
  // 宫格末尾「＋」即上传入口（通栏按钮省掉）
  const add = document.createElement("button");
  add.className = "photo-add";
  add.textContent = "＋";
  add.title = t("photoAdd");
  add.onclick = () => { setPendingSlot(null); fileInput.click(); };
  box.appendChild(add);
}

const fileInput = document.getElementById("file-input");
// 点槽位/拖放入槽时记住目标槽；工具栏按钮上传则为 null（按 slotIndex 顺序）
let pendingSlot = null;
// 统一赋值口：待填槽任何变化都同步底部栏提示（refreshHint 按优先级重算）
function setPendingSlot(v) {
  pendingSlot = v;
  refreshHint();
}

// 上传只进照片库；仅当用户明确点了某张画布（空槽/拖放入画布）时才自动入槽或落松手点
async function handleFiles(files, { autoAdd = false, at = null } = {}) {
  for (const f of files) {
    if (!f.type?.startsWith("image/")) continue;
    try {
      const { id, thumb } = await addPhotoFile(f);
      library.push({ id, thumb });
      // pendingSlot 逐张重读：多选上传只有第一张入槽，其余只进库（slot 被 第一张消费后不散放）
      if (autoAdd && pendingSlot) {
        const slot = pendingSlot;
        const [mid] = await getPhotoMids([id]);
        // 双击换图：目标槽已有照片先移除（新图顶替，旧图仍在库里）
        const old = canvas.getObjects().find((p) => p.kind === "photo" && p.slotIndex === slot.slotIndex);
        if (old) {
          playSfx("tear"); // 旧图揭走
          canvas.remove(old);
        }
        playSfx("drop"); // 新图落纸
        animatePlace(await addPhotoObject(canvas, mid.mid, id, slot));
        setPendingSlot(null);
      } else if (autoAdd && at) {
        // 拖放到无槽处：第一张落在松手点（自由摆放），其余照旧只进库
        const [mid] = await getPhotoMids([id]);
        playSfx("drop"); // 照片落纸
        animatePlace(await addPhotoObject(canvas, mid.mid, id, { freeAt: at }));
        at = null;
      }
    } catch (e) {
      console.error("photo failed", e);
      // 解码失败（iPhone HEIC 等浏览器不支持的格式）静默会让用户以为没反应
      toast(lang === "zh"
        ? `有 1 张照片导入失败：格式不被支持（${f.name || "photo"}）`
        : `1 photo failed to import: unsupported format (${f.name || "photo"})`);
    }
  }
  setPendingSlot(null); // 上传流程结束：无论选没选都清待填槽（cancel 不触发事件时的兜底）
  saveLibrary(library);
  renderLibrary();
  // 首次上传成功：指着照片库讲玩法（自动填槽 / 点图再放 / 拖到画布）——
  // photo-hint 小字容易被忽略，上传按钮倒是显眼不用教
  coachShow("photos", document.getElementById("photo-lib"), "coachPhotos");
}

fileInput.onchange = async () => {
  // 点槽触发的文件选择（pendingSlot 已记槽）才自动入槽；工具栏上传只进库
  await handleFiles([...fileInput.files], { autoAdd: pendingSlot !== null });
  fileInput.value = "";
};
fileInput.addEventListener("cancel", () => {
  setPendingSlot(null);
  clearSlotPulse(); // 取消选择：槽退出待填高亮
});

// 点击空槽（或其提示文字）：已选中的再点一次直接弹文件框（传新照的快捷路径）；
// 库空直接开文件选择；库有图则高亮待填态，左侧点图即填入
canvas.on("mouse:down", (e) => {
  const o = e.target;
  if (!o || (o.kind !== "slot" && o.kind !== "slot-hint")) {
    clearSlotPulse(); // 点到别处：取消待填态——高亮和 pendingSlot 一起清，
    setPendingSlot(null); // 残留会让下次工具栏上传误判 autoAdd 直接入槽
    return;
  }
  const slot =
    canvas
      .getObjects()
      .find((s) => s.kind === "slot" && s.slotIndex === o.slotIndex) ?? null;
  if (!slot) return;
  if (pendingSlot === slot) {
    fileInput.click(); // 二次点击：直接选文件（pendingSlot 保持，选择后照常入槽）
    return;
  }
  setPendingSlot(slot); // 底部栏常驻提示接替一次性 toast
  if (library.length === 0) {
    fileInput.click(); // 库空：没有可填的图，直接选文件
  } else {
    pulseSlot(slot);
  }
});

// 双击槽内照片 = 弹文件框换图：新图顶替本槽（旧图仍在照片库不丢）。与双击文字改内容
// 同语义——双击 = 编辑对象的内容；也和空槽「二次点击直达弹框」对齐：单击选中/待填，双击导图
canvas.on("mouse:dblclick", (e) => {
  const o = e.target;
  if (!isSlotPhoto(o)) return;
  // 槽对象在照片入槽时已被移除，用照片几何伪造槽描述符（addPhotoObject 只读这几个字段）
  setPendingSlot({
    left: o.left, top: o.top, angle: o.angle || 0,
    width: (o.width ?? 0) * (o.scaleX ?? 1),
    height: (o.height ?? 0) * (o.scaleY ?? 1),
    slotIndex: o.slotIndex,
  });
  fileInput.click();
});

// 待填槽脉动高亮：红棕加粗密集虚线，区别于默认的米棕虚线
let pulsedSlot = null;
function pulseSlot(slot) {
  clearSlotPulse();
  pulsedSlot = slot;
  slot.set({ stroke: "#c25e5e", strokeWidth: 4, strokeDashArray: [8, 6] });
  canvas.requestRenderAll();
}
function clearSlotPulse() {
  if (!pulsedSlot) return;
  pulsedSlot.set({ stroke: "#b5a488", strokeWidth: 2.5, strokeDashArray: [14, 10] });
  pulsedSlot = null;
  canvas.requestRenderAll();
}

// 拖动元素：照片在纸面上滑的摩擦声循环——真动起来才响（object:moving 只在移动中触发），松手停
canvas.on("object:moving", () => {
  if (!dragSoundOn) {
    dragSoundOn = true;
    startSfxLoop("slide");
  }
});
canvas.on("mouse:up", () => {
  if (dragSoundOn) {
    dragSoundOn = false;
    stopSfxLoop();
  }
});

// ── 槽内照片拖动 = 图片在框下滑动调裁切（拨底片：框不动、内容跟手）──
// ⌘/Ctrl 按住拖动 = 移动整张照片（fabric 原生拖动，不进拦截）——修饰键是移动的唯一入口。
// fabric 多选键是 shiftKey（centeredKey 是 altKey），⌘/Ctrl 与两者都不冲突。
// fabric drag 每帧从按下点绝对定位（drag.mjs: newLeft = x - offsetX），拦下位移反推
// 成裁切偏移后把框钉回原位即可，不会漂移；散放照片（slotIndex -1）照旧挪位置。
// 裁切变化的历史/存档由 object:modified 免费接走，slide 音效由下方 object:moving 复用。
let panState = null;
const isSlotPhoto = (o) => o?.kind === "photo" && (o.slotIndex ?? -1) >= 0;
const isMac = /Mac/i.test(navigator.platform ?? "");
const MOD_KEY = isMac ? "Meta" : "Control";
canvas.on("mouse:down", (e) => {
  const o = e.target;
  if (!isSlotPhoto(o)) return;
  if (isMac ? e.e?.metaKey : e.e?.ctrlKey) return; // ⌘/Ctrl 拖动：移动整张（存档走 object:modified 既有接线）
  panState = { obj: o, left0: o.left, top0: o.top, cropX0: o.cropX, cropY0: o.cropY };
});
canvas.on("selection:created", (e) => {
  if (!isSlotPhoto(e.target)) return;
  e.target.set({ hoverCursor: "grab", moveCursor: "grabbing" });
  // 操作提示走底部状态栏常驻文字（refreshHint），toast 一次性提示已按用户裁决撤掉
});
canvas.on("object:moving", (e) => {
  if (!panState || e.target !== panState.obj) return;
  const o = e.target;
  const dx = o.left - panState.left0; // fabric 的本帧绝对定位 = 距按下点的总位移
  const dy = o.top - panState.top0;
  o.set({ left: panState.left0, top: panState.top0 }); // 框钉回原位
  // 屏幕位移 → 图片源坐标位移：倾斜角 θ 旋转补偿（obj = R(-θ)·screen）+ 均匀缩放；
  // 取反叠加即「图跟手」——手往右拖，图片往右移，露出左边内容。钳制不拖出空白。
  const rad = ((o.angle ?? 0) * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  const s = o.scaleX || 1;
  const el = o.getElement();
  const natW = el.naturalWidth || el.width, natH = el.naturalHeight || el.height;
  const ix = (dx * cos + dy * sin) / s;
  const iy = (-dx * sin + dy * cos) / s;
  o.set({
    cropX: Math.min(Math.max(panState.cropX0 - ix, 0), Math.max(0, natW - o.width)),
    cropY: Math.min(Math.max(panState.cropY0 - iy, 0), Math.max(0, natH - o.height)),
  });
});
canvas.on("mouse:up", () => {
  panState = null;
});

// ⌘/Ctrl 按住时光标切 move：「按住=移动整张」即时可见，不用试错；blur 兜底（按住修饰键切窗 keyup 会丢）
function setSlotMoveCursor(on) {
  const ao = canvas.getActiveObject();
  if (isSlotPhoto(ao)) ao.set({ hoverCursor: on ? "move" : "grab" });
}
document.addEventListener("keydown", (e) => {
  if (e.key === MOD_KEY) setSlotMoveCursor(true);
});
document.addEventListener("keyup", (e) => {
  if (e.key === MOD_KEY) setSlotMoveCursor(false);
});
window.addEventListener("blur", () => setSlotMoveCursor(false));

// 悬停空槽给手型光标提示可点
canvas.on("mouse:over", (e) => {
  if (e.target && (e.target.kind === "slot" || e.target.kind === "slot-hint")) {
    canvas.setCursor("pointer");
    canvas.requestRenderAll();
  }
});
canvas.on("mouse:out", (e) => {
  if (e.target && (e.target.kind === "slot" || e.target.kind === "slot-hint")) {
    canvas.setCursor("default");
    canvas.requestRenderAll();
  }
});

// 拖图片文件进画布：落点命中空槽就入那个槽，否则按顺序/散放
function slotAtPoint(clientX, clientY) {
  const rect = canvas.upperCanvasEl.getBoundingClientRect();
  const x = ((clientX - rect.left) / rect.width) * canvas.width;
  const y = ((clientY - rect.top) / rect.height) * canvas.height;
  const used = new Set(
    canvas.getObjects().filter((o) => o.kind === "photo").map((o) => o.slotIndex)
  );
  return (
    canvas
      .getObjects()
      .filter((o) => o.kind === "slot" && !used.has(o.slotIndex))
      .find((o) => o.containsPoint(new fabric.Point(x, y))) ?? null
  );
}

const stageEl = document.querySelector(".stage");
let dragDepth = 0;
let dragKind = null; // 正在拖什么：file（文件/库照片）/ sticker（右栏贴纸）/ text（文字按钮）——悬停提示按此分流
const dragTypeOf = (dt) =>
  dt?.types?.includes("application/x-pageful-text") ? "text"
    : dt?.types?.includes("application/x-pageful-sticker") ? "sticker"
    : "file";
window.addEventListener("dragenter", (e) => {
  e.preventDefault();
  dragDepth++;
  dragKind = dragTypeOf(e.dataTransfer);
  stageEl?.classList.add("dragging");
  refreshHint(); // 拖动悬停：底部提示讲清松手后的结果（贴纸贴落点 / 文字写落点 / 文件有槽入槽无槽散放）
});
window.addEventListener("dragover", (e) => {
  e.preventDefault();
  // dragenter 可能漏（子元素间跳转），dragover 每帧都来——兜底刷新拖动类型
  dragKind = dragTypeOf(e.dataTransfer);
});
window.addEventListener("dragleave", () => {
  if (--dragDepth <= 0) {
    dragDepth = 0;
    dragKind = null;
    stageEl?.classList.remove("dragging");
    refreshHint();
  }
});
window.addEventListener("drop", async (e) => {
  e.preventDefault();
  dragDepth = 0;
  dragKind = null;
  stageEl?.classList.remove("dragging");
  refreshHint();
  const files = [...(e.dataTransfer?.files ?? [])];
  // 松手点换算画布坐标（同 slotAtPoint）：有槽入槽、无槽把第一张落在松手点
  const rect = canvas.upperCanvasEl.getBoundingClientRect();
  const at = {
    x: ((e.clientX - rect.left) / rect.width) * canvas.width,
    y: ((e.clientY - rect.top) / rect.height) * canvas.height,
  };
  const slot = slotAtPoint(e.clientX, e.clientY);
  // 拖的是库照片缩略图（dragstart 带照片 id）：有槽入槽、无槽落松手点
  const libId = e.dataTransfer?.getData("application/x-pageful-photo");
  if (libId && !files.length) {
    const [mid] = await getPhotoMids([libId]);
    if (!mid) return;
    playSfx("drop"); // 照片落纸
    animatePlace(await addPhotoObject(canvas, mid.mid, libId, slot ?? { freeAt: at }));
    return;
  }
  // 拖的是右栏贴纸/胶带：贴在松手点（与库照片拖放同语法）
  const stickerId = e.dataTransfer?.getData("application/x-pageful-sticker");
  if (stickerId && !files.length) {
    await addStickerObject(stickerId, at);
    return;
  }
  // 拖的是左栏文字按钮：落在松手点开始写（与贴纸同语法）
  const textKind = e.dataTransfer?.getData("application/x-pageful-text");
  if (textKind && !files.length) {
    addText(textKind, at);
    return;
  }
  if (!files.some((f) => f.type?.startsWith("image/"))) return;
  setPendingSlot(slot);
  await handleFiles(files, { autoAdd: true, at });
});

function nextEmptySlot(c) {
  // 与 templates.nextEmptySlotIndex 相同逻辑（轻量副本，避免循环依赖）
  const used = new Set(c.getObjects().filter((o) => o.kind === "photo").map((o) => o.slotIndex));
  return c.getObjects().find((o) => o.kind === "slot" && !used.has(o.slotIndex)) ?? null;
}

// ── 贴纸 / 文字 / 背景 / 模板 ─────────────────────────────

// 贴纸默认尺寸：面板宽 ~240px vs 画布 874px（比例 ~3.6:1），swatch 高 40-56px——
// 贴纸画布尺寸逐项定（stickers.js 每项 px = 画布最大边）：装饰主角（气球/拍立得框/彩旗）
// 放大多些、小点缀（星星/音符/笑脸）接近面板预览稍大——统一归一公式无法兼顾两类，
// 120px 曾让音符比预览大出 2 倍多（2026-12-19 用户截图反馈），改逐项 px

async function addStickerObject(stickerId, at = null) {
  const s = STICKERS.find((x) => x.id === stickerId);
  if (!s) return null;
  const im = await fabric.FabricImage.fromURL(s.url);
  // 逐贴纸呈现比例（stickers.js 每项 px = 画布最大边）：装饰主角放大多些、小点缀接近预览
  const ds = Math.min(0.85, (s.px ?? 120) / Math.max(im.width, im.height));
  im.set({
    left: at ? at.x : PAGE_W / 2, top: at ? at.y : PAGE_H / 2,
    originX: "center", originY: "center",
    scaleX: ds, scaleY: ds,
    kind: "sticker",
  });
  canvas.add(im);
  canvas.setActiveObject(im);
  canvas.requestRenderAll();
  playSfx("slap"); // 贴纸拍上
  animatePlace(im, { scaleFrom: 0.5 });
  return im;
}

function renderStickers() {
  const grid = document.getElementById("sticker-grid");
  STICKERS.forEach((s) => {
    const b = document.createElement("button");
    const img = document.createElement("img");
    img.src = s.url;
    img.draggable = false; // 拖动走 button（dragstart 带贴纸 id），img 自带拖动会抢事件
    b.appendChild(img);
    b.onclick = () => addStickerObject(s.id);
    b.draggable = true;
    b.ondragstart = (e) => {
      e.dataTransfer.setData("application/x-pageful-sticker", s.id);
      e.dataTransfer.effectAllowed = "copy";
    };
    grid.appendChild(b);
  });
}

// 手写字体两行选择：英文/中文各自选，组合成字体栈——拉丁字符命中英文字体，中文命中中文字体
// 全部是手写/可爱向——楷体这类「非手写感」的不进选项（2026-12-16 用户裁决）
const EN_FONTS = {
  caveat: '"Caveat"',
  patrick: '"Patrick Hand"',
  gochi: '"Gochi Hand"',
};
const ZH_FONTS = {
  kuai: '"ZCOOL KuaiLe"', // 快乐体·圆手写（最可爱，默认）
  msz: '"Ma Shan Zheng"', // 手写楷
  zmx: '"Zhi Mang Xing"', // 行草
  lc: '"Long Cang"', // 清秀手写
};
const ZH_FONT_NAMES = {
  en: { kuai: "Kuaile cute", msz: "Kai handwritten", zmx: "Running hand", lc: "Long Cang" },
  zh: { kuai: "快乐体·可爱", msz: "手写楷书", zmx: "行书", lc: "龙藏体" },
};
let enFont = "caveat";
let zhFont = "kuai";
// 组合栈：英文在前中文在后（generic cursive 只留栈尾，避免它截胡中文 fallback）
const currentStack = () => `${EN_FONTS[enFont]}, ${ZH_FONTS[zhFont]}, cursive`;

function addText(kind, at = null) {
  playSfx("scribble"); // 落笔：加字起写
  let obj;
  if (kind === "title") {
    obj = new fabric.IText("BIG TITLE", {
      left: PAGE_W / 2, top: PAGE_H / 2, originX: "center",
      fontFamily: currentStack(), fontWeight: "700", fontSize: 88, fill: "#4a4238",
      kind: "text",
    });
  } else if (kind === "note") {
    obj = new fabric.IText("write something…", {
      left: PAGE_W / 2, top: PAGE_H / 2, originX: "center",
      fontFamily: currentStack(), fontSize: 44, fill: "#8a7f6f",
      kind: "text",
    });
  } else if (kind === "date") {
    obj = new fabric.IText("DEC 2026", {
      left: PAGE_W / 2, top: PAGE_H / 2, originX: "center",
      fontFamily: currentStack(), fontWeight: "600", fontSize: 38,
      fill: "#c25e5e", backgroundColor: "rgba(255,253,248,0.85)", padding: 8,
      kind: "text",
    });
  } else if (kind === "quote") {
    obj = new fabric.IText('"collect moments, not things"', {
      left: PAGE_W / 2, top: PAGE_H / 2, originX: "center",
      fontFamily: '"Patrick Hand", cursive', fontSize: 36, fill: "#5a6b57",
      textAlign: "center", fontStyle: "italic",
      kind: "text",
    });
  } else if (kind === "highlight") {
    obj = new fabric.IText("this day mattered", {
      left: PAGE_W / 2, top: PAGE_H / 2, originX: "center",
      fontFamily: currentStack(), fontWeight: "600", fontSize: 40, fill: "#4a4238",
      backgroundColor: "rgba(240, 214, 125, 0.6)", padding: 6,
      kind: "text",
    });
  } else {
    obj = new fabric.IText("☐ remember to frame this", {
      left: PAGE_W / 2, top: PAGE_H / 2, originX: "center",
      fontFamily: currentStack(), fontSize: 38, fill: "#4a4238",
      kind: "text",
    });
  }
  // 落点在 add 之前算——findFreeSpot 避让画布已有对象，别把自己算进去撞自己。
  // 拖放语义松手点即落点（钳制不越页缘）；点击语义中心锚定扩散找空位——
  // 不叠罗汉（旧版 5 种文字全落正中，连点全叠一起）
  if (at) {
    obj.set({
      left: Math.min(Math.max(at.x, obj.width / 2 + 16), PAGE_W - obj.width / 2 - 16),
      top: Math.min(Math.max(at.y, obj.height / 2 + 16), PAGE_H - obj.height / 2 - 16),
    });
  } else {
    // 三层退化：全避让（干净空位）→ 只避文字（大槽页面允许压槽）→ 贴最后文字下方堆叠
    const w = obj.width;
    const h = obj.height;
    const spot = findFreeSpot(canvas, w, h) ?? findFreeSpot(canvas, w, h, ["text"]);
    if (spot) {
      obj.set({ left: spot.x, top: spot.y });
    } else {
      const texts = canvas.getObjects().filter((o) => o.isType?.("i-text"));
      const last = texts[texts.length - 1];
      if (last) {
        const lh = last.height;
        const lcy = last.originY === "center" ? last.top : last.top + lh / 2;
        obj.set({
          left: PAGE_W / 2,
          top: Math.min(PAGE_H - h / 2 - 16, lcy + lh / 2 + h / 2 + 24),
        });
      }
    }
  }
  canvas.add(obj);
  obj.setCoords(); // 引导挖洞要用 getBoundingRect，coords 就绪后再算
  canvas.setActiveObject(obj);
  canvas.requestRenderAll();
  // 加文字后不自动进编辑态——首次添加指向文字本体，教双击改写
  coachShow("textEdit", () => fabricScreenRect(obj), "coachTextEdit");
}

document.getElementById("btn-title").onclick = () => addText("title");
document.getElementById("btn-note").onclick = () => addText("note");
document.getElementById("btn-date").onclick = () => addText("date");
document.getElementById("btn-quote").onclick = () => addText("quote");
document.getElementById("btn-highlight").onclick = () => addText("highlight");
document.getElementById("btn-check").onclick = () => addText("check");

// 文字按钮可拖到画布松手落点（与贴纸/库照片同语法：专用 MIME 分流）
const TEXT_KINDS = {
  "btn-title": "title", "btn-note": "note", "btn-date": "date",
  "btn-quote": "quote", "btn-highlight": "highlight", "btn-check": "check",
};
Object.entries(TEXT_KINDS).forEach(([id, kind]) => {
  const b = document.getElementById(id);
  b.draggable = true;
  b.addEventListener("dragstart", (e) => {
    e.dataTransfer.setData("application/x-pageful-text", kind);
    e.dataTransfer.effectAllowed = "copy";
  });
});

// 通用按钮轻点音：没有专属音效（贴纸/照片/撕纸/翻页）的小按钮统一接 paper-click
["btn-ink", "btn-up", "btn-down", "btn-front", "btn-back", "btn-undo", "btn-redo", "btn-auto", "btn-settings", "btn-lang-en", "btn-lang-zh", "btn-export"].forEach((id) => {
  document.getElementById(id).addEventListener("click", () => playSfx("click", { volume: 0.18 }));
});

// 字体 swatch 两行（EN/中）：有选中文字改选中，无选中设为后续新增文字的默认组合
// ensureTextFont：canvas 画字需要字体切片就绪。Google Fonts 中文手写体按 unicode-range
// 按需切片，不带 text 的 fonts.load 只拿默认（latin）切片——画布上的中文字符不触发
// DOM 字体加载链路，切片永远不来，canvas 就一直用 fallback 渲染（用户看到「改中文字体
// 不生效」）。load 必须带上实际文本，且栈内 EN/ZH 两个 family 都要过一遍；load 完成后
// 重绘，否则已画的 fallback 帧不会更新。
async function ensureTextFont(text) {
  if (!text) return;
  const families = currentStack().replace(/cursive/, "").split(",").map((f) => f.trim()).filter(Boolean);
  try {
    await Promise.all(families.map((f) => document.fonts.load(`20px ${f}`, text)));
    canvas.requestRenderAll();
  } catch {}
}
function renderSwatchRow(rowId, fonts, activeKey, sample, names, onPick) {
  const row = document.getElementById(rowId);
  row.innerHTML = "";
  Object.entries(fonts).forEach(([key, family]) => {
    const b = document.createElement("button");
    b.className = "font-sw" + (key === activeKey ? " active" : "");
    b.style.fontFamily = family;
    b.textContent = sample;
    b.title = names[lang]?.[key] ?? key;
    b.onclick = async () => {
      playSfx("click", { volume: 0.18 });
      onPick(key);
      const ao = getActive();
      if (ao?.isType?.("i-text")) {
        ao.set({ fontFamily: currentStack() });
        canvas.requestRenderAll();
        scheduleSave();
        await ensureTextFont(ao.text); // 中文字符切片就绪后再重绘一次
      }
      renderFontRows(); // 刷新两行的 active 态
    };
    row.appendChild(b);
  });
}

function renderFontRows() {
  renderSwatchRow("font-row-en", EN_FONTS, enFont, "Aa", {}, (k) => { enFont = k; });
  renderSwatchRow("font-row-zh", ZH_FONTS, zhFont, "字", ZH_FONT_NAMES, (k) => { zhFont = k; });
}

// ── 文字深浅：深色照片背景上一键换浅色（只给一个最合适的浅色，不做色板） ──

const INK_DARK = "#4a4238";
const INK_LIGHT = "#fffdf8";

function updateInkBtn() {
  const ao = getActive();
  const isText = !!ao?.isType?.("i-text");
  const btn = document.getElementById("btn-ink");
  btn.disabled = !isText;
  if (isText) btn.textContent = ao.fill === INK_LIGHT ? t("btnInkDark") : t("btnInkLight");
}

// ── 贴纸微动：float（上下浮动）/ sway（角度摇摆）/ glow（阴影呼吸）──
// motion 随对象序列化（EXTRA_PROPS）；__mBase 基准态是运行时缓存：
// 恢复/撤销后的新实例没有它，tick 里惰性拿当前 top/angle 当基准——偏差最多一个振幅，视觉不可辨；
// 用户拖动/旋转松手后重记基准（object:modified），否则松手瞬间跳回原位。30fps 节流省电，
// 页面上没有任何微动对象时不重绘（代价≈0）。快照随机捕捉微动中间态，±4px 的偏移视觉上不可辨。
const MOTION_SPEC = {
  float: { amp: 4, speed: 0.5 }, // ±4px 上下，约 2s 一个来回
  sway: { amp: 2.5, speed: 0.4 }, // ±2.5° 摇摆
  glow: { amp: 5, speed: 0.35 }, // 光晕 blur 3~8 + 忽明忽暗 + 微缩放 ±2.5%，同相一体呼吸
};
let motionLast = 0;
function motionTick(ms) {
  if (motionPaused || ms - motionLast < 33) return; // 拖动中挂起；~30fps
  motionLast = ms;
  let dirty = false;
  for (const o of canvas.getObjects()) {
    const spec = MOTION_SPEC[o.motion];
    if (!spec) continue;
    if (!o.__mBase) o.__mBase = {
      top: o.top, angle: o.angle ?? 0,
      sx: o.scaleX, sy: o.scaleY, op: o.opacity ?? 1,
      phase: Math.random() * Math.PI * 2,
    };
    const ph = (ms / 1000) * spec.speed * Math.PI * 2 + o.__mBase.phase;
    if (o.motion === "float") {
      o.set({ top: o.__mBase.top + spec.amp * Math.sin(ph) });
    } else if (o.motion === "sway") {
      o.set({ angle: o.__mBase.angle + spec.amp * Math.sin(ph) });
    } else if (o.motion === "glow") {
      if (!o.shadow) {
        o.set({ shadow: new fabric.Shadow({ color: "rgba(194,94,94,0.3)", blur: 3, offsetX: 0, offsetY: 0 }) });
        o.__glowShadow = true; // glow 自建的 shadow：关微动时连带清除（decor 自带 shadow 不误删）
      }
      const w = Math.sin(ph) * 0.5 + 0.5; // 0~1：亮=大、暗=小，一体的呼吸（2026-12-19 用户裁决）
      o.shadow.blur = 3 + spec.amp * w;
      o.set({
        opacity: o.__mBase.op - 0.2 * (1 - w),
        scaleX: o.__mBase.sx * (1 + 0.025 * Math.sin(ph)),
        scaleY: o.__mBase.sy * (1 + 0.025 * Math.sin(ph)),
      });
    }
    dirty = true;
  }
  if (dirty) canvas.requestRenderAll();
}
function motionLoop(ms) {
  motionTick(ms);
  requestAnimationFrame(motionLoop);
}
requestAnimationFrame(motionLoop);

// 拖动微动对象时挂起微动写入：motionTick 每帧把 top/angle/scale 拉回基准态，
// 与 object:moving 的拖动写入打架——贴纸在「拖动位置」和「基准位置」间闪烁
// （用户实测「拖动的时候一闪一闪」）。松手重记冻结位置为新基准：从当前位置
// 起浮不跳回暂停前的相位，序列化也是所见即所得
let motionPaused = false;
canvas.on("mouse:down", (e) => {
  // 多选/框选拖动时 e.target 是 ActiveSelection（无 motion）——查组内成员，
  // 否则拖组含浮动贴纸时微动照样写子对象位置、闪烁复发。
  // 不用 isType：fabric v6 isType 大小写敏感（type 是小写 "activeselection"），
  // 传 "activeSelection" 匹配失败且 minified 构建下类名不可靠——鸭子类型 getObjects 最稳
  const t = e.target;
  const hit = MOTION_SPEC[t?.motion]
    || (typeof t?.getObjects === "function" && t.getObjects().some((o) => MOTION_SPEC[o.motion]));
  if (hit) motionPaused = true;
});
canvas.on("mouse:up", () => {
  if (!motionPaused) return;
  motionPaused = false;
  // 重记延迟一拍：多选拖动松手时 fabric 先触发 mouse:up 再把组位移写回子对象，
  // 立即重记会读到拖前位置——贴纸松手后闪回原处；setTimeout 0 排到写回之后。
  // 多选未解散时子对象 top 是组相对坐标，基准语义不对——跳过，等 deselect 再记
  setTimeout(() => {
    for (const o of canvas.getObjects()) {
      if (!MOTION_SPEC[o.motion] || o.parent || o.group) continue;
      o.__mBase = {
        top: o.top, angle: o.angle ?? 0,
        sx: o.scaleX, sy: o.scaleY, op: o.opacity ?? 1,
        phase: Math.random() * Math.PI * 2,
      };
    }
    canvas.requestRenderAll();
  }, 0);
});
// 多选解散（点空白/切选中）时 fabric 把子对象坐标写回绝对值——此刻重记基准，
// 否则基准停留在组相对坐标、deselect 后贴纸闪跳
canvas.on("selection:cleared", () => {
  for (const o of canvas.getObjects()) {
    if (!MOTION_SPEC[o.motion] || o.parent || o.group) continue;
    o.__mBase = {
      top: o.top, angle: o.angle ?? 0,
      sx: o.scaleX, sy: o.scaleY, op: o.opacity ?? 1,
      phase: Math.random() * Math.PI * 2,
    };
  }
});
// blur 兜底：mouse:down 后页面失焦（切走/弹窗）收不到 mouse:up——微动永久挂起
window.addEventListener("blur", () => {
  motionPaused = false;
});

// 聚光灯新手引导（2026-12-19 用户裁决：晃一下太快看不见，要浮层遮罩式）：全屏蒙版 +
// 目标区挖洞高亮 + 文案气泡，点击蒙版/ESC 才算学会——此刻才记账，没点过就下次再弹。
// 只引导「不做某个动作就发现不了」的隐藏交互：微动行（选中贴纸显形）、加粗（选中文字
// 解锁）、槽内照片调裁切（拖动/⌘/双击全是手势）、文字改写（双击编辑）、照片库玩法
// （上传后）；常驻按钮（排布/导出/存模板/底纹）不弹——底部提示栏与点击后的弹窗已覆盖
let coachKey = null;
let coachEl = null;
let coachRectFn = null; // 画布对象的引导：给函数拿屏幕 rect（画布有 fitZoom 缩放需换算）
const coach = document.getElementById("coach");
const coachHole = document.getElementById("coach-hole");
const coachTip = document.getElementById("coach-tip");
// fabric 对象画布坐标 → 屏幕坐标。基准用 .paper-fit 补偿层（无 transform，rect 视觉值
// = 874×z）——wrap 自身布局宽已是 z 补偿值，再乘自身 scale 得 z²，拿它算 z 必偏（实锤：
// wrapRect 416 vs canvas 视觉 603，洞偏左上）。fit 的 origin 与 wrap 一致 top left
const fabricScreenRect = (o) => {
  const fit = document.querySelector(".paper-fit").getBoundingClientRect();
  const z = fit.width / PAGE_W;
  const br = o.getBoundingRect();
  return { left: fit.left + br.left * z, top: fit.top + br.top * z, width: br.width * z, height: br.height * z };
};
function coachPlace() {
  const r = coachEl ? coachEl.getBoundingClientRect() : coachRectFn?.();
  if (!r) return;
  const pad = 8;
  coachHole.style.left = `${r.left - pad}px`;
  coachHole.style.top = `${r.top - pad}px`;
  coachHole.style.width = `${r.width + pad * 2}px`;
  coachHole.style.height = `${r.height + pad * 2}px`;
  coachTip.textContent = t(coachTip.dataset.key ?? "").replace("{mod}", isMac ? "⌘" : "Ctrl");
  // 气泡默认贴洞左侧垂直居中；洞靠屏幕左缘（照片库引导）时左空间放不下——
  // 翻转到洞下方左对齐，钳制视口内（曾实锤：气泡定位到屏幕外，用户看到蒙版却没说明）
  if (r.left >= 260) {
    coachTip.style.top = `${r.top + r.height / 2}px`; // 配 CSS translateY(-50%) 垂直居中
    coachTip.style.right = `${window.innerWidth - r.left + 12}px`; // 气泡贴洞左侧
    coachTip.style.left = "auto";
    coachTip.style.transform = "translateY(-50%)";
  } else {
    coachTip.style.top = `${r.bottom + 12}px`;
    coachTip.style.left = `${Math.max(8, Math.min(r.left - 8, window.innerWidth - 236))}px`;
    coachTip.style.right = "auto";
    coachTip.style.transform = "none";
  }
}
function coachShow(key, target, tipKey) {
  if (!target || localStorage.getItem(`shibook:coached:${key}`)) return;
  if (target instanceof Element) {
    if (target.hidden) return;
    coachEl = target;
    coachRectFn = null;
  } else {
    coachEl = null;
    coachRectFn = target;
  }
  coachKey = key;
  coachTip.dataset.key = tipKey;
  coachPlace();
  coach.hidden = false;
}
// 照片入槽带 animatePlace（scaleFrom 0.7 落定）——动画中间态 getBoundingRect 是缩小的
// 过渡位置，挖洞会偏；等 placeAnims 归零（照片落定）再定位弹出
function coachShowWhenStill(key, rectFn, tipKey) {
  const tryShow = () => {
    if (localStorage.getItem(`shibook:coached:${key}`)) return;
    if (placeAnims > 0) { requestAnimationFrame(tryShow); return; }
    coachShow(key, rectFn, tipKey);
  };
  tryShow();
}
function coachHide() {
  if (coach.hidden) return;
  if (coachKey) localStorage.setItem(`shibook:coached:${coachKey}`, "1");
  coachKey = null;
  coachEl = null;
  coachRectFn = null;
  coach.hidden = true;
}
coach.onclick = () => coachHide();
// 显示期间周期重定位：fitZoom 的 z 会随字体/布局加载漂移，初始定位会偏——
// 洞必须永远贴住目标，200ms 跟手无感
setInterval(() => { if (!coach.hidden) coachPlace(); }, 200);

function updateMotionBtns() {
  const ao = getActive();
  const row = document.getElementById("motion-row");
  row.hidden = ao?.kind !== "sticker";
  if (row.hidden) return;
  coachShow("motion", row, "coachMotion");
  for (const m of ["none", "float", "sway", "glow"]) {
    document.getElementById(`motion-${m}`).classList.toggle("active", (ao.motion ?? "none") === m);
  }
}

function setMotion(mode) {
  const ao = getActive();
  if (ao?.kind !== "sticker") return;
  if (ao.motion && ao.__mBase) {
    // 从微动位全归位（含 glow 的 scale/opacity），别把偏移定格成新基准
    ao.set({ top: ao.__mBase.top, angle: ao.__mBase.angle, scaleX: ao.__mBase.sx, scaleY: ao.__mBase.sy, opacity: ao.__mBase.op });
  }
  ao.set({ motion: mode === "none" ? undefined : mode });
  if (mode === "none" && ao.__glowShadow) {
    ao.set({ shadow: null }); // glow 自建的光晕随关闭一起撤——否则贴纸永久带粉红光晕
    ao.__glowShadow = undefined;
  }
  ao.__mBase = null; // 下个 tick 拿当前位置重记基准
  canvas.requestRenderAll();
  scheduleSave();
  updateMotionBtns();
}
for (const m of ["none", "float", "sway", "glow"]) {
  document.getElementById(`motion-${m}`).onclick = () => setMotion(m);
}

// ── 文字加粗开关：手写字体多只有 400 一档字重，600/700 由浏览器合成加粗 ──
function updateBoldBtn() {
  const ao = getActive();
  const btn = document.getElementById("btn-bold");
  btn.disabled = !ao?.isType?.("i-text");
  if (!btn.disabled) {
    // 首次选中文字：圈住「字体两行 + 浅色/加粗」整组（浅色加粗已挪到字体下面，一次讲完三件事）
    coachShow("bold", document.getElementById("text-style-group"), "coachBold");
    btn.textContent = Number(ao.fontWeight ?? 400) >= 600 ? t("btnUnbold") : t("btnBold");
  }
}
document.getElementById("btn-bold").onclick = () => {
  const ao = getActive();
  if (!ao?.isType?.("i-text")) return;
  ao.set({ fontWeight: Number(ao.fontWeight ?? 400) >= 600 ? "400" : "700" });
  canvas.requestRenderAll();
  scheduleSave();
  updateBoldBtn();
};

// 底部状态栏中间的常驻操作提示（2026-12-19 用户裁决：别靠 toast/手势，状态相关提示统一放这）。
// 优先级：拖文件悬停 > 待填槽 > 照片库 hover > 选中对象（槽内照片=调裁切/移动/换图；文字=双击编辑）
// > 页签 hover（拖动重排），无则隐藏
let tabsHovered = false;
let libHovered = false;
function refreshHint() {
  const el = document.getElementById("sel-hint");
  const ao = getActive();
  const key = dragKind === "sticker" ? "selHintSticker"
    : dragKind === "text" ? "selHintTextDrag"
    : dragDepth > 0 ? "selHintDrag"
    : pendingSlot ? "selHintPending"
    : libHovered ? "selHintLib"
    : isSlotPhoto(ao) ? "selHintCrop"
    : ao?.isType?.("i-text") ? "selHintText"
    : tabsHovered ? "selHintTabs"
    : null;
  el.hidden = !key;
  if (key) el.textContent = t(key).replace("{mod}", isMac ? "⌘" : "Ctrl");
  // 首次选中槽内照片：调裁切/⌘移动/双击换图全是看不见的手势——聚光灯指向照片本身
  // （入槽动画落定后才弹，中间态定位会偏）
  if (isSlotPhoto(ao)) coachShowWhenStill("crop", () => fabricScreenRect(ao), "selHintCrop");
}
// 页签拖动重排不看提示发现不了——hover 页签栏时给出；更明确的状态提示优先级更高
const tabsBar = document.getElementById("tabs");
tabsBar.addEventListener("mouseenter", () => { tabsHovered = true; refreshHint(); });
tabsBar.addEventListener("mouseleave", () => { tabsHovered = false; refreshHint(); });
// 库照片点击行为随有无待填槽而变（落画布中央 / 填槽），hover 时讲清两种玩法
const libBar = document.getElementById("photo-lib");
libBar.addEventListener("mouseenter", () => { libHovered = true; refreshHint(); });
libBar.addEventListener("mouseleave", () => { libHovered = false; refreshHint(); });

document.getElementById("btn-ink").onclick = () => {
  const ao = getActive();
  if (!ao?.isType?.("i-text")) return;
  ao.set({ fill: ao.fill === INK_LIGHT ? INK_DARK : INK_LIGHT });
  canvas.requestRenderAll();
  scheduleSave();
  updateInkBtn();
};
canvas.on("selection:created", updateInkBtn);
canvas.on("selection:updated", updateInkBtn);
canvas.on("selection:cleared", updateInkBtn);
canvas.on("selection:created", updateMotionBtns);
canvas.on("selection:updated", updateMotionBtns);
canvas.on("selection:cleared", updateMotionBtns);
canvas.on("selection:created", updateBoldBtn);
canvas.on("selection:updated", updateBoldBtn);
canvas.on("selection:cleared", updateBoldBtn);
// 微动对象被拖动/旋转/缩放后重记基准——不然松手瞬间跳回微动前的位置
canvas.on("object:modified", (e) => {
  const o = e.target;
  if (o?.motion && o.__mBase) {
    o.__mBase = { ...o.__mBase, top: o.top, angle: o.angle ?? 0, sx: o.scaleX, sy: o.scaleY };
  }
});
canvas.on("selection:created", refreshHint);
canvas.on("selection:updated", refreshHint);
canvas.on("selection:cleared", refreshHint);
canvas.on("text:editing:entered", () => { playSfx("scribble"); refreshHint(); }); // 提笔续写：双击文字进编辑态（编辑中提示收起）
canvas.on("text:editing:exited", refreshHint); // 退出编辑恢复提示
// 打字：内容每变化播一个短笔划（截沙沙前 250ms、音量压低；60ms 去重让连打带节奏不重叠成一团）
// 打字进画布的字符（尤其中文）不触发 DOM 字体加载——内容变化时惰性 ensure 切片，就绪后重绘
canvas.on("text:changed", (e) => {
  playSfx("scribble", { volume: 0.15, duration: 0.25 });
  ensureTextFont(e.target?.text);
});

function renderPaperSwatches() {
  const grid = document.getElementById("bg-grid");
  const styles = [
    { id: "kraft", css: "background:#e9d9b8" },
    { id: "cream", css: "background:#f7f2e6" },
    {
      id: "dotgrid",
      css:
        "background-color:#fbf6ee;background-image:radial-gradient(circle,rgba(197,110,110,0.35) 1.6px,transparent 1.6px);background-size:14px 14px;",
    },
    {
      id: "grid",
      css:
        "background-color:#faf7f0;background-image:linear-gradient(rgba(150,160,175,0.28) 1px,transparent 1px),linear-gradient(90deg,rgba(150,160,175,0.28) 1px,transparent 1px);background-size:8px 8px;",
    },
    {
      id: "ruled",
      css:
        "background-color:#fdfbf5;background-image:repeating-linear-gradient(transparent,transparent 5px,rgba(140,150,170,0.32) 5px,rgba(140,150,170,0.32) 6px);",
    },
    { id: "pink", css: "background:#f7e8e4" },
    { id: "blue", css: "background:#e4ecf2" },
    { id: "sage", css: "background:#e8eddf" },
  ];
  styles.forEach((s) => {
    const b = document.createElement("button");
    b.innerHTML = `<div class="swatch" style="${s.css}"></div>`;
    b.onclick = async () => {
      playSfx("click", { volume: 0.18 });
      const bg = await fabric.FabricImage.fromURL(textures[s.id]);
      bg.set({ left: 0, top: 0, selectable: false, evented: false });
      canvas.backgroundImage = bg;
      canvas.requestRenderAll();
      scheduleSave();
    };
    grid.appendChild(b);
  });
}

function renderTemplateSwatches() {
  const grid = document.getElementById("tpl-grid");
  grid.innerHTML = ""; // 可重入：语言切换时重渲染，不清空会重复追加
  TEMPLATES.forEach((tpl) => {
    const b = document.createElement("button");
    b.innerHTML = `${tpl.mini}<div class="tpl-mini">${tpl.label[lang] ?? tpl.label.en}</div>`;
    b.onclick = async () => {
      playSfx("click", { volume: 0.18 });
      if (!(await confirmRedoPage())) return;
      setPendingSlot(null); // 重做会重建槽位，残留的待填槽对象（已被 clear）会让下次库图点选按旧几何错位
      // 重做本页但复用照片：按页面上位置排序，依次填进新模板空槽（无槽时散放，照片不丢）；
      // 库源已删的照片用页上图像源兜底（与整本排布 ownSrcs 同款——删库不删页上副本）
      const ownObjs = canvas
        .getObjects()
        .filter((o) => o.kind === "photo" && o.photoId)
        .sort((a, b) => a.top - b.top || a.left - b.left);
      const ownSrcs = new Map(ownObjs.map((o) => [o.photoId, pagePhotoSrc(o)]));
      const photoIds = ownObjs.map((o) => o.photoId);
      suppressHistory = true;
      await applyTemplate(canvas, tpl.id, textures.cream);
      // 空页换模板：槽位错峰浮现（50ms 间隔），元素像被逐个摆上去
      canvas.getObjects().filter((o) => o.kind === "slot").forEach((s, i) => {
        setTimeout(() => animatePlace(s), i * 50);
      });
      for (const pid of photoIds) {
        const [mid] = await getPhotoMids([pid]);
        const src = mid?.mid ?? ownSrcs.get(pid);
        if (src) await addPhotoObject(canvas, src, pid);
      }
      suppressHistory = false;
      saveCurrentPage();
      // 历史入栈交给槽位动画收尾的 pushHistoryNow：此处推会是动画中间态
      toast(photoIds.length ? t("toastRefilled") : t("toastTemplate"));
    };
    grid.appendChild(b);
  });

  // 自定义模板卡：缩略图 + hover 右上角 ✕ 删除（点击本体=应用）
  for (const tpl of loadUserTpls()) {
    const b = document.createElement("button");
    b.innerHTML = `<div class="tpl-user"><img src="${tpl.shot}" alt=""></div><div class="tpl-mini">${t("tplUser")}</div>`;
    b.onclick = () => applyUserTemplate(tpl);
    const del = document.createElement("span");
    del.className = "tpl-del";
    del.textContent = "✕";
    del.onclick = async (e) => {
      e.stopPropagation(); // 别触发应用
      if (await askConfirm(t("delTplH"), t("delTplP"), t("delTplYes"), t("cfNo"))) {
        saveUserTpls(loadUserTpls().filter((x) => x.id !== tpl.id));
        renderTemplateSwatches();
        toast(t("toastTplDeleted"));
      }
    };
    b.appendChild(del);
    grid.appendChild(b);
  }
}

// ── 自定义模板：把编排好的页面存成模板，之后一键复用 ──────────
// 存档复用页面管线：应用走 restoreState 全量回放。
// 模板脱敏（2026-12-19 用户裁决：模板是纯版式骨架，防泄密）——
// 照片→同几何空槽占位（复用 slotPlaceholdersFrom 的几何换算与内置模板同款虚线框）、
// 文字→按字号分档泛化为默认文案，json 与缩略图都不携带真实内容。
function sanitizeTplJSON(state) {
  let nextIdx = 0;
  for (const o of state.objects ?? []) {
    if ((o.kind === "slot" || o.kind === "photo") && (o.slotIndex ?? -1) >= 0) {
      nextIdx = Math.max(nextIdx, o.slotIndex + 1);
    }
  }
  const out = [];
  for (const o of state.objects ?? []) {
    if (o.kind === "photo") {
      const geo = {
        x: o.left, y: o.top,
        w: (o.width ?? 0) * (o.scaleX ?? 1),
        h: (o.height ?? 0) * (o.scaleY ?? 1),
        tilt: o.angle || 0,
        slotIndex: (o.slotIndex ?? -1) >= 0 ? o.slotIndex : nextIdx++,
      };
      // 照片几何 → 空槽占位（与 templates.js slotRect/slotHint 同款样式）
      out.push({
        type: "rect", left: geo.x, top: geo.y, width: geo.w, height: geo.h, angle: geo.tilt,
        fill: "rgba(255,255,255,0.4)", stroke: "#b5a488", strokeWidth: 2.5,
        strokeDashArray: [14, 10], rx: 4, ry: 4,
        selectable: false, evented: true, kind: "slot", slotIndex: geo.slotIndex,
      }, {
        type: "i-text", text: "photo here",
        left: geo.x + geo.w / 2, top: geo.y + geo.h / 2, angle: geo.tilt,
        originX: "center", originY: "center",
        fontFamily: '"Caveat", cursive', fontSize: 38, fill: "#b5a488",
        selectable: false, evented: true, kind: "slot-hint", slotIndex: geo.slotIndex,
      });
    } else {
      // 文字甄别不能用 kind:"text"（模板自带文字无 kind 标记）也不能用 v5 的
      // type:"i-text"（fabric v6 序列化输出类名 "IText"——曾致脱敏从未命中、
      // 用户实测原文泄漏）。小写化宽松匹配三形态。
      // 占位文案逐对象按内容语言选：含汉字→中文占位，否则英文占位——
      // 中文页面脱敏不出英文占位（2026-12-19 用户裁决），混排页各自归位。
      const t = String(o.type ?? "").toLowerCase().replace(/[-_]/g, "");
      if ((t === "itext" || t === "textbox" || t === "text") && o.kind !== "slot-hint") {
        const zh = /[一-鿿]/.test(o.text ?? "");
        const pool = zh
          ? { big: "大标题", mid: "写点什么…", small: "随手记一笔" }
          : { big: "BIG TITLE", mid: "write something…", small: "note here" };
        o.text = o.fontSize >= 70 ? pool.big : o.fontSize >= 44 ? pool.mid : pool.small;
      }
      out.push(o);
    }
  }
  state.objects = out;
  return state;
}

async function sanitizedShot(state) {
  const off = new fabric.StaticCanvas(undefined, { width: PAGE_W, height: PAGE_H });
  try {
    await off.loadFromJSON(state);
    return off.toDataURL({ format: "jpeg", quality: 0.35, multiplier: 0.3 });
  } finally {
    off.dispose();
  }
}

const USER_TPL_KEY = "shibook:user-tpls";
function loadUserTpls() {
  try {
    const list = JSON.parse(localStorage.getItem(USER_TPL_KEY)) ?? [];
    // 同域多工具共享 localStorage（one-mac /tools/* 同源）：shot 只信 dataURL 形态、
    // json 只信字符串——被污染的数据直接剔除，防 <img src="${tpl.shot}"> 注入面
    return list.filter(
      (x) => x && typeof x.json === "string"
        && typeof x.shot === "string" && x.shot.startsWith("data:image/")
    );
  } catch { return []; }
}
function saveUserTpls(list) {
  try {
    localStorage.setItem(USER_TPL_KEY, JSON.stringify(list));
  } catch {
    toast(lang === "zh" ? "⚠ 存储空间不足，模板未保存" : "⚠ Storage full — template not saved");
  }
}

async function applyUserTemplate(tpl) {
  playSfx("click", { volume: 0.18 });
  if (!(await confirmRedoPage())) return;
  setPendingSlot(null); // 模板重做会重建槽位，残留的待填槽几何已失效
  await settleAnims(); // 动画收尾的入栈/存档落在当前页：restoreState 的 placeGen++ 会作废在跑动画
  try {
    await restoreState(JSON.parse(tpl.json));
  } catch {
    toast(lang === "zh" ? "模板数据损坏，应用失败" : "Template data is corrupted");
    return;
  }
  saveCurrentPage();
  pushHistoryNow();
  toast(t("toastTplApplied"));
}

async function saveAsTemplate() {
  if (!hasUserContent()) { toast(t("emptyTpl")); return; }
  // 脱敏先于缩略图与存储：shot 用脱敏 JSON 离屏渲染（照片位显示为空槽虚线框），
  // json 里照片已变槽位、文字已是默认文案——localStorage 不落任何真实内容
  const safe = sanitizeTplJSON(snapshotJSON());
  const shot = await sanitizedShot(safe);
  const json = JSON.stringify(slimPageJSON(safe));
  const list = loadUserTpls();
  list.push({ id: `u${Date.now().toString(36)}`, json, shot });
  saveUserTpls(list);
  renderTemplateSwatches();
  toast(t("toastTplSaved"));
}
document.getElementById("btn-save-tpl").onclick = () => {
  playSfx("click", { volume: 0.18 });
  saveAsTemplate();
};

// ── 换模板确认：页面有用户内容时先问，空白模板直接换 ──────

function hasUserContent() {
  return canvas.getObjects().some(
    (o) =>
      o.kind === "photo" ||
      o.kind === "sticker" ||
      o.kind === "text" ||
      (o.type === "image" && !o.kind) // 存量数据无标记的贴纸/胶带，宁可多问一次
  );
}

function confirmRedoPage() {
  if (!hasUserContent()) return Promise.resolve(true);
  return askConfirm(t("cfH"), t("cfP"), t("cfYes"), t("cfNo"));
}

// ── 对象操作 ──────────────────────────────────────────────

function getActive() {
  return canvas.getActiveObject();
}

document.getElementById("btn-up").onclick = () => {
  const ao = getActive();
  if (ao) { canvas.bringObjectForward(ao); canvas.requestRenderAll(); scheduleSave(); }
};
document.getElementById("btn-down").onclick = () => {
  const ao = getActive();
  if (ao) { canvas.sendObjectBackwards(ao); canvas.requestRenderAll(); scheduleSave(); }
};
// 置顶/置底：照片盖住下层文本时，先置顶文本（或置底照片）就能再选中它
document.getElementById("btn-front").onclick = () => {
  const ao = getActive();
  if (ao) { canvas.bringObjectToFront(ao); canvas.requestRenderAll(); scheduleSave(); }
};
document.getElementById("btn-back").onclick = () => {
  const ao = getActive();
  if (ao) { canvas.sendObjectToBack(ao); canvas.requestRenderAll(); scheduleSave(); }
};
document.getElementById("btn-del").onclick = deleteActive;

// ── 手绘感入场动效：元素像被手拍上去——淡入 + 微角度摇摆回弹，中心原点对象带缩放过冲 ──

let placeAnims = 0; // 计数防并发：先结束的动画不能提前放开另一个动画的存档闸
let placeGen = 0;   // 代际：restoreState 清画布重建对象后，在跑的动画全部作废（对象引用已不在画布）

function animatePlace(obj, { scaleFrom = 0 } = {}) {
  const dur = 230;
  const endAngle = obj.angle ?? 0;
  const endSX = obj.scaleX ?? 1;
  const endSY = obj.scaleY ?? 1;
  // 非中心原点的对象（入槽照片 origin 左上）缩放会移位，只做淡入+摇摆
  const canScale = scaleFrom > 0 && obj.originX === "center" && obj.originY === "center";
  const t0 = performance.now();
  const myGen = placeGen;
  placeAnims++;
  suppressSave = true;
  suppressHistory = true; // 动画中间态（angle/scale 过冲值）不进撤销栈——否则 undo 恢复出的是带贴纸的中间态
  const step = (now) => {
    if (myGen !== placeGen) {
      // 画布已被恢复流程重建（placeGen++）：对象引用已不在画布，动画静默作废——
      // 但计数必须放回，否则 placeAnims 永远 >0、suppressSave 卡 true，自动存档停摆
      // （用户模板应用/导出回放路径没有 settleAnims 前置，动画中作废实锤可达）
      placeAnims--;
      if (placeAnims === 0) {
        suppressSave = false;
        suppressHistory = false;
      }
      return;
    }
    const k = Math.min(1, (now - t0) / dur);
    // easeOutBack：过冲回弹，摇摆感来自角度先欠后过的弧线
    const c1 = 1.70158;
    const e = 1 + (c1 + 1) * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
    obj.set({
      opacity: Math.min(1, k * 1.7),
      angle: endAngle + (1 - e) * -2.4,
      ...(canScale ? { scaleX: endSX - (1 - e) * (endSX - scaleFrom), scaleY: endSY - (1 - e) * (endSY - scaleFrom) } : {}),
    });
    canvas.requestRenderAll();
    if (k < 1) {
      requestAnimationFrame(step);
    } else {
      obj.set({ opacity: 1, angle: endAngle, scaleX: endSX, scaleY: endSY });
      obj.setCoords?.();
      canvas.requestRenderAll();
      placeAnims--;
      if (placeAnims === 0) {
        suppressSave = false;
        suppressHistory = false;
        clearTimeout(histTimer); // 动画期间泄漏的 debounce（若有）作废
        pushHistoryNow(); // 动画压住了中间态历史，结束补推一次终态快照
        scheduleSave(); // 动画压住了中间态存档，结束补一次终态
      }
    }
  };
  requestAnimationFrame(step);
}

function deleteActive() {
  const ao = getActive();
  if (!ao) return;
  if (ao.isType?.("i-text") && ao.isEditing) return;
  // 占位符是模板结构不可删（框选误扫空槽会永久丢槽位），只删内容元素
  const targets = (ao.getObjects?.() ?? [ao]).filter(
    (t) => t.kind !== "slot" && t.kind !== "slot-hint"
  );
  if (!targets.length) return;
  canvas.discardActiveObject(); // 先出选：ActiveSelection 子对象坐标还原成画布系，占位符几何才不偏
  const placeholders = targets
    .filter((t) => t.kind === "photo" && t.slotIndex != null && t.slotIndex >= 0) // -1=散放哨兵，不恢复
    .flatMap((t) => slotPlaceholdersFrom(t)); // 槽照片删除后恢复虚线占位符
  canvas.remove(...targets);
  if (placeholders.length) {
    canvas.add(...placeholders);
    canvas.sendObjectToBack(placeholders[0]); // slot 沉底，hint 紧贴其上
    canvas.moveObjectTo(placeholders[1], 1);
  }
  canvas.requestRenderAll();
  playSfx("tear"); // 撕纸：元素被撕掉
  scheduleSave();
}

window.addEventListener("keydown", (e) => {
  if (e.target.closest("input, textarea")) return;
  const ao = getActive();
  const editing = ao && ao.isType?.("i-text") && ao.isEditing;
  // ⌘Z / ⌘⇧Z / ⌘Y 撤销重做（文字编辑中交给 fabric 内部）
  if ((e.metaKey || e.ctrlKey) && !e.altKey) {
    const k = e.key.toLowerCase();
    if (k === "z") { e.preventDefault(); if (!editing) e.shiftKey ? redo() : undo(); return; }
    if (k === "y") { e.preventDefault(); if (!editing) redo(); return; }
    return;
  }
  if (e.key !== "Delete" && e.key !== "Backspace") return;
  if (ao && !editing) {
    deleteActive();
    e.preventDefault();
  }
});

document.getElementById("btn-undo").onclick = () => undo();
document.getElementById("btn-redo").onclick = () => redo();

// ── 自动排布（规则式 / AI 增强）──────────────────────────

// 照片几何（不用 getBoundingRect：coords 未就绪时返回 NaN，存档变 null 再加载即崩）
// 页上照片的可复用图像源：库源可能已删（IndexedDB 记录清掉、blob URL 被 revoke），
// getSrc() 拿到的失效 blob 会让 fromURL reject 掉整个重填循环——从已解码位图
// canvas 化转 dataURL 最稳（crop 重填语义不变：重填走 addPhotoObject 重新居中裁）
function pagePhotoSrc(o) {
  const el = o.getElement?.();
  try {
    if (el instanceof HTMLCanvasElement) return el.toDataURL();
    if (el instanceof HTMLImageElement && el.complete && el.naturalWidth > 0) {
      const cv = document.createElement("canvas");
      cv.width = el.naturalWidth;
      cv.height = el.naturalHeight;
      cv.getContext("2d").drawImage(el, 0, 0);
      return cv.toDataURL();
    }
  } catch {} // 位图不可读（跨域污染等）退回 getSrc
  return o.getSrc?.() ?? o.src ?? "";
}

function photoBox(img) {
  const w = (img.width ?? 0) * (img.scaleX ?? 1);
  const h = (img.height ?? 0) * (img.scaleY ?? 1);
  const cx = img.originX === "center" ? img.left : (img.left ?? 0) + w / 2;
  const cy = img.originY === "center" ? img.top : (img.top ?? 0) + h / 2;
  return { cx, cy, w, h };
}

// 把 caption 贴在照片下方：单行短句（\n 折叠），12px 边距 + 30px 字号——
// timeline 槽距只有 60px，旧 28px 边距 + 34px 字号需 ~68px 装不下，caption 底部
// 会被后添加的下一张照片盖住（z 序照片在后）；多行 AI 长文还会溢出页缘/压过页脚元素
function addCaption(img, text) {
  const { cx, cy, w, h } = photoBox(img);
  // 倾斜照片的角尖比原始盒低 sin(θ)·max(w,h)/2（collage 槽 ±4° ≈ 13px）——
  // 12px 边距从旋转后的真实下角起算，不然 caption 会顶到照片下角
  const tiltPad = Math.abs(Math.sin(((img.angle ?? 0) * Math.PI) / 180)) * Math.max(w, h) / 2;
  const tObj = new fabric.IText(String(text).replace(/\s*\n+\s*/g, " ").trim(), {
    left: Math.min(Math.max(cx, 80), PAGE_W - 80),
    top: Math.min(cy + h / 2 + 12 + tiltPad, PAGE_H - 40),
    originX: "center", originY: "top",
    fontFamily: currentStack(), fontSize: 30, fill: "#8a7f6f",
    angle: (Math.random() - 0.5) * 4,
    kind: "text",
  });
  // 距两侧页缘的可用宽度随中心位置变化，动态算
  fitText(tObj, 2 * Math.min(tObj.left, PAGE_W - tObj.left) - 24, 22);
  canvas.add(tObj);
}

// 超宽文字自适应：先按比例缩字号，到下限仍超宽则截尾加省略号（AI 文案长度不可控）
// minKeep：截断保底字符数——slot-note 窄条区需更激进的截断才能不出页缘
function fitText(t, maxW, minSize = 22, minKeep = 10) {
  if (t.width > maxW) {
    t.set({ fontSize: Math.max(minSize, Math.floor(t.fontSize * (maxW / t.width))) });
  }
  while (t.width > maxW && t.text.length > minKeep) {
    t.set({ text: t.text.slice(0, -2).trimEnd().replace(/…$/, "") + "…" });
  }
}

async function addDecor(stickerId, img) {
  const s = STICKERS.find((x) => x.id === stickerId);
  if (!s) return;
  const decor = await fabric.FabricImage.fromURL(s.url);
  const { cx, cy, w, h } = photoBox(img);
  // 尺寸与手动添加同源（stickers.js 逐项 px）：auto 贴的胶带/星星和用户拖的完全一样大
  const ds = Math.min(0.85, (s.px ?? 120) / Math.max(decor.width, decor.height));
  const dw = decor.width * ds;
  const dh = decor.height * ds;
  decor.set({
    // 整个压在照片右上角内侧（手帐贴角效果）：中心留出贴纸半高，不伸出照片压页面文字
    left: cx + w / 2 - dw / 2 - 10,
    top: Math.max(cy - h / 2 + dh / 2 + 10, 20),
    originX: "center", originY: "center",
    scaleX: ds, scaleY: ds,
    angle: (Math.random() - 0.5) * 10,
    kind: "sticker",
    shadow: new fabric.Shadow({ color: "rgba(0,0,0,0.12)", blur: 4, offsetX: 1, offsetY: 2 }),
  });
  canvas.add(decor);
}

// 改页面标题（排除 slot-hint 占位字）；AI 文案长度不可控，超页宽自动缩字号/截断
function setTemplateHeading(title, subtitle) {
  const texts = canvas
    .getObjects()
    .filter((o) => o.isType?.("i-text") && o.kind !== "slot-hint");
  if (title && texts[0]) {
    texts[0].set({ text: title });
    fitText(texts[0], PAGE_W - 80, 48);
  }
  if (subtitle && texts[1]) {
    texts[1].set({ text: subtitle });
    fitText(texts[1], PAGE_W - 80, 24);
  }
}

// 排布用照片序：没用过的在前（保持库序），用过的在后随机打乱——都用过了就换个随机次序换换花样
function orderedPhotos() {
  const used = usedPhotoIds();
  const fresh = library.filter((l) => !used.has(l.id));
  const seen = library.filter((l) => used.has(l.id));
  for (let i = seen.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [seen[i], seen[j]] = [seen[j], seen[i]];
  }
  return [...fresh, ...seen];
}

// 已被用过的照片 id：扫各页存档 + 当前画布（存档是 debounce 落盘，画布上的可能还没写进去）
function usedPhotoIds() {
  const used = new Set();
  for (let i = 0; i < pages.length; i++) {
    try {
      const st = JSON.parse(localStorage.getItem(pageKey(i)) ?? "null");
      (st?.objects ?? []).forEach((o) => o.photoId && used.add(o.photoId));
    } catch { /* 坏档忽略，按没用过算 */ }
  }
  canvas.getObjects().forEach((o) => o.photoId && used.add(o.photoId));
  return used;
}

// 范围弹窗：默认轻动作「只排这一页」在上，「排布整本」在下且需二次确认（✕/遮罩/ESC=取消）
document.getElementById("btn-auto").onclick = async () => {
  if (!library.length) return toast(t("alNoPhotos"));
  const page = await askConfirm(t("alRangeH"), t("alRangeP"), t("alRangePage"), t("alRangeAll"));
  if (page === null) return;
  if (page) return runAutoLayout("page");
  const sure = await askConfirm(t("alAllConfirmH"), t("alAllConfirmP"), t("alAllConfirmYes"), t("cfNo"));
  if (!sure) return;
  runAutoLayout("all");
};

function confirmPhotoTransfer(count) {
  const dialog = document.getElementById("photo-send");
  if (dialog.open) return Promise.resolve(null);
  document.getElementById("photo-send-title").textContent = t("aiSendH");
  document.getElementById("photo-send-copy").textContent = t("aiSendP")(count);
  document.getElementById("photo-send-local").textContent = t("aiSendNo");
  document.getElementById("photo-send-allow").textContent = t("aiSendYes");
  document.getElementById("photo-send-cancel").setAttribute("aria-label", t("aiClose"));
  const viewport = window.visualViewport;
  const positionDialog = () => {
    if (!viewport) return;
    // The desktop editor can be wider than a phone's visible viewport.
    dialog.style.setProperty("--photo-send-x", `${viewport.offsetLeft + viewport.width / 2}px`);
    dialog.style.setProperty("--photo-send-y", `${viewport.offsetTop + viewport.height / 2}px`);
    dialog.style.setProperty("--photo-send-width", `${viewport.width}px`);
    dialog.style.setProperty("--photo-send-height", `${viewport.height}px`);
  };
  dialog.returnValue = ""; // Escape/close must never reuse a prior choice
  positionDialog();
  dialog.showModal();
  viewport?.addEventListener("resize", positionDialog);
  viewport?.addEventListener("scroll", positionDialog);
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => {
      viewport?.removeEventListener("resize", positionDialog);
      viewport?.removeEventListener("scroll", positionDialog);
      resolve(dialog.returnValue === "send" ? true : dialog.returnValue === "local" ? false : null);
    }, { once: true });
  });
}

async function runAutoLayout(range = "all") {
  if (!library.length) {
    toast(t("alNoPhotos"));
    return;
  }
  await settleAnims(); // 单页路径不走 switchPage（那里有 settleAnims），这里统一先等动画收尾

  // 确认的照片范围与实际发送的快照一致；关闭对话框不排布，也不请求模型。
  const cfg = getAISettings();
  const photos = cfg ? orderedPhotos().map(({ id, thumb }) => ({ id, thumb })) : [];
  const useAI = cfg
    ? await confirmPhotoTransfer(photos.length)
    : false;
  if (useAI === null) return;

  showBusy(t("busyLayout"));
  let ai = null;
  let aiFail = null;
  if (useAI === true) {
    showBusy(t("busyAI"));
    try {
      ai = await aiAnnotate(photos, DECOR_IDS, cfg);
    } catch (e) {
      // fetch 网络层失败（CORS/断网）只会报 Failed to fetch，翻译成可操作的提示
      aiFail = e instanceof TypeError
        ? "network/CORS blocked — check Base URL"
        : e?.name === "TimeoutError" || e?.name === "AbortError"
          ? "AI timed out — check network"
          : String(e?.message ?? e).slice(0, 80);
      console.warn("AI annotate failed", e);
    }
  }

  // 当前页档位决策输入：页上照片 photoIds + 模板槽数（空槽占位 + 已填槽照片，
  // 照片入槽后占位被移除但 slotIndex 保留）；ownSrcs = photoId→图像源（库照片
  // 可能已删——「删库不删页上副本」原则，重排复用页上对象自身的图像）
  const pageStats = () => {
    const ownObjs = canvas.getObjects().filter((o) => o.kind === "photo" && o.photoId);
    return {
      own: ownObjs.map((o) => o.photoId),
      ownSrcs: new Map(ownObjs.map((o) => [o.photoId, pagePhotoSrc(o)])),
      pageSlots: canvas.getObjects().filter((o) => o.kind === "slot").length
        + ownObjs.filter((o) => (o.slotIndex ?? -1) >= 0).length,
    };
  };
  const allIds = orderedPhotos().map((l) => l.id);
  const plan = range === "page"
    ? (() => { const s = pageStats(); return planPages(allIds, pages.length, current, s.own, s.pageSlots); })()
    : planPages(allIds, pages.length);
  let captionSeq = 0;
  const ownSrcsAll = new Map(); // page → (photoId → 页上照片图像源，库删后重排兜底)
  for (const step of plan) {
    const { page } = step;
    let { tpl, photoIds } = step;
    if (range === "all") await switchPage(page, { force: true });
    const s = pageStats();
    ownSrcsAll.set(page, s.ownSrcs);
    if (range === "all" && s.own.length) {
      // 整本模式进页后按实际重决策：BOOK_PLAN 轮换只是空页占位——有照片的页
      // 档位跟页走（与单页同一公式），否则新页 3 张被轮换表硬排成 4 格（用户实测）
      ({ tpl, photoIds } = pickPagePlan(allIds, s.own, s.pageSlots));
    }
    suppressHistory = true;
    await applyTemplate(canvas, tpl, textures.cream);
    suppressHistory = false;

    if (ai && page === 0) setTemplateHeading(ai.title, ai.subtitle);

    const placed = [];
    for (const id of photoIds) {
      const [mid] = await getPhotoMids([id]);
      // 库源被删时用页上旧照片自身的图像（重排不清掉页上可见照片）
      const src = mid?.mid ?? ownSrcsAll.get(page)?.get(id);
      if (!src) continue;
      const img = await addPhotoObject(canvas, src, id);
      placed.push(img);
      const note = ai?.captions.get(id);
      addCaption(img, note?.caption || ruleCaption(captionSeq));
      captionSeq++;
      const decorId = note?.sticker || ruleSticker(captionSeq);
      if (decorId && placed.length <= 2) await addDecor(decorId, img);
    }
    // 时光轴 "say something…" 占位补上与同槽照片配套的批注
    for (const hint of canvas.getObjects().filter((o) => o.kind === "slot-note")) {
      const photo = placed.find((p) => p.slotIndex === hint.slotIndex);
      if (!photo) continue;
      const note = ai?.captions.get(photo.photoId);
      // \n 折叠单行：IText 多行会向下延伸撞下一槽照片（槽距 60px 装不下任何多行文本）
      hint.set({ text: (note?.caption || ruleCaption(captionSeq++)).replace(/\s*\n+\s*/g, " ").trim() });
      // 批注在槽右侧窄条区（预算 184px）：minKeep=8 截断后 8 字符 ×24px=192px，left 660+192=852 < 874 页内
      fitText(hint, PAGE_W - hint.left - 30, 24, 8);
    }
    // AI 副标题只上封面：timeline/collage 无副标题槽位，盲目按文字序号找会覆盖照片批注
    pushHistoryNow();
    saveCurrentPage();
  }
  if (range === "all") await switchPage(0, { force: true, silent: true }); // 排完全本回封面；单页排布留在原地
  hideBusy();
  if (aiFail) toast(`${t("alAIFail")} (${aiFail})`, 12000); // 失败原因要留够时间看
  else toast(ai ? t("alDoneAI") : t("alDone"));
}

// ── 设置弹层（语言 / AI / 版本 / 购买状态） ────────────────

const settingsModal = document.getElementById("modal-settings");
function openSettings() {
  const cfg = getAISettings();
  document.getElementById("ai-base").value = cfg?.baseURL ?? "";
  document.getElementById("ai-model").value = cfg?.model ?? "";
  document.getElementById("ai-key").value = cfg?.key ?? "";
  settingsModal.classList.add("show");
}
document.getElementById("btn-settings").onclick = openSettings;
document.getElementById("btn-settings-close").onclick = () => settingsModal.classList.remove("show");
settingsModal.onclick = (e) => { if (e.target === settingsModal) settingsModal.classList.remove("show"); };

// 设置弹窗分 tab：通用 / AI 自动标注 / 使用说明
document.querySelectorAll("#modal-settings .set-tab").forEach((tb) => {
  tb.onclick = () => {
    document.querySelectorAll("#modal-settings .set-tab").forEach((x) => x.classList.toggle("active", x === tb));
    document.querySelectorAll("#modal-settings .set-pane").forEach((p) => (p.hidden = p.id !== `set-pane-${tb.dataset.tab}`));
  };
});
// 重看新手引导：清掉所有「已学会」记账，下次对应操作时聚光灯重新弹出
document.getElementById("btn-coach-reset").onclick = () => {
  Object.keys(localStorage).filter((k) => k.startsWith("shibook:coached:")).forEach((k) => localStorage.removeItem(k));
  toast(t("toastCoachReset"));
};
// 语言切换：就地换词典重渲染（弹窗保持打开），偏好存 localStorage、URL 同步不触发重载
function setLang(next) {
  if (lang === next) return;
  lang = next;
  localStorage.setItem("shibook:lang", next);
  document.documentElement.lang = next === "zh" ? "zh-CN" : "en";
  const url = new URL(location.href);
  if (next === "zh") url.searchParams.set("lang", "zh");
  else url.searchParams.delete("lang");
  history.replaceState(null, "", url);
  applyI18n();
  renderTabs();
  renderTemplateSwatches();
}
document.getElementById("btn-lang-en").onclick = () => setLang("en");
document.getElementById("btn-lang-zh").onclick = () => setLang("zh");
// 购买状态：试用 → 打开付费弹窗（与顶栏去水印按钮同一入口）
document.getElementById("btn-license-unlock").onclick = () => {
  settingsModal.classList.remove("show");
  document.getElementById("modal-paid").classList.add("show");
};
document.getElementById("btn-ai-save").onclick = () => {
  saveAISettings({
    baseURL: document.getElementById("ai-base").value.trim() || "https://api.openai.com/v1",
    model: document.getElementById("ai-model").value.trim() || "gpt-4o-mini",
    key: document.getElementById("ai-key").value.trim(),
  });
  settingsModal.classList.remove("show");
  toast(t("aiSaved"));
};
document.getElementById("btn-ai-clear").onclick = () => {
  saveAISettings(null);
  document.getElementById("ai-key").value = "";
  settingsModal.classList.remove("show");
  toast(t("aiCleared"));
};

// ── 导出（整本 PDF，可勾选页面）/ 付费 ────────────────────

const exportModal = document.getElementById("modal-export");

document.getElementById("btn-export").onclick = () => {
  saveCurrentPage(); // 当前页立即落档，勾选列表才反映最新内容
  const list = document.getElementById("export-pages");
  list.innerHTML = "";
  for (let i = 0; i < pages.length; i++) {
    const has = !!localStorage.getItem(pageKey(i));
    const row = document.createElement("label");
    row.className = "page-row";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.value = i;
    cb.checked = has;
    row.appendChild(cb);
    row.appendChild(document.createTextNode(t("tabs")[i]));
    if (!has) {
      const tag = document.createElement("span");
      tag.className = "empty-tag";
      tag.textContent = t("exEmpty");
      row.appendChild(tag);
    }
    list.appendChild(row);
  }
  exportModal.classList.add("show");
};
document.getElementById("btn-export-close").onclick = () => exportModal.classList.remove("show");
exportModal.onclick = (e) => { if (e.target === exportModal) exportModal.classList.remove("show"); };

// ── 3D 翻页书预览（CSS 3D + 页快照纹理）：封面单独右页，内页双页对开 ──
// 页序映射（N 页，shots[0..N-1]）：cover 叶正面=shots[0] 背面=shots[1]；
// leaf k≥1 正面=shots[2k] 背面=shots[2k+1]；缺页=空白纸。flipped=已翻叶数。
let bookFlipped = 0;
let bookLeaves = [];

// 纸面页码（folio）：页码 = shots 索引 + 1（= 实际第几页）
const mkFolio = (idx) => {
  const f = document.createElement("span");
  f.className = "folio";
  f.textContent = String(idx + 1);
  return f;
};

function buildBookLeaves(shots) {
  const book = document.getElementById("book");
  book.innerHTML = "";
  bookLeaves = [];
  const leaves = Math.ceil(shots.length / 2); // cover 叶 + 对开叶数
  for (let k = 0; k < leaves; k++) {
    const leaf = document.createElement("div");
    leaf.className = "leaf";
    const front = document.createElement("div");
    front.className = "face front";
    const back = document.createElement("div");
    back.className = "face back";
    const frontIdx = k === 0 ? 0 : 2 * k;
    const backIdx = 2 * k + 1;
    if (shots[frontIdx]) {
      const isCover = k === 0;
      if (isCover) front.classList.add("book-cover-face");
      const im = new Image();
      im.src = shots[frontIdx];
      im.draggable = false;
      front.appendChild(im);
      if (!isCover) front.appendChild(mkFolio(frontIdx)); // 封面不放页码（印刷惯例）
    }
    if (shots[backIdx]) {
      const im = new Image();
      im.src = shots[backIdx];
      im.draggable = false;
      back.appendChild(im);
      back.appendChild(mkFolio(backIdx));
    }
    leaf.appendChild(front);
    leaf.appendChild(back);
    book.appendChild(leaf);
    bookLeaves.push(leaf);
  }
  // 活页线圈：静态跨书脊（叶是动态重建的，环跟在叶后面 append 压顶）；半高 21px 与 CSS 环同锚
  for (const tp of ["calc(26% - 21px)", "calc(50% - 21px)", "calc(74% - 21px)"]) {
    const ring = document.createElement("span");
    ring.className = "ring";
    ring.style.top = tp;
    book.appendChild(ring);
  }
}

function updateBookState() {
  bookLeaves.forEach((leaf, i) => {
    leaf.classList.toggle("flipped", i < bookFlipped);
    // 未翻叶从右往左压顶（cover 最上）；已翻叶按翻开顺序叠左侧；动画中的叶压一切
    leaf.style.zIndex = String(leaf._flipping ? bookLeaves.length + 1 : i < bookFlipped ? i : bookLeaves.length - i);
  });
}

function flipBook(dir) {
  const next = bookFlipped + dir;
  if (next < 0 || next > bookLeaves.length) return;
  if (bookFlipped === next) return;
  // 动画中的叶临时提到最高层，落定后归位终态 z——否则翻转前半程被相邻未翻页盖住，
  // 视觉跳变成「瞬间翻完露出下一页」（正翻第一页/回翻最后一页最明显）
  const moving = dir > 0 ? bookLeaves[bookFlipped] : bookLeaves[next];
  moving._flipping = true;
  clearTimeout(moving._flipT);
  moving._flipT = setTimeout(() => {
    moving._flipping = false;
    updateBookState();
  }, 900); // 略长于 .leaf transition 0.85s，transitionend 兜底用不上时归位
  bookFlipped = next;
  updateBookState();
  playSfx("turn"); // 翻页纸声——与页签/加页同源
}

async function openBookPreview() {
  const view = document.getElementById("book-view");
  if (view.classList.contains("show")) return;
  const overlay = document.getElementById("busy-overlay");
  const busyText = document.getElementById("busy-text");
  overlay.hidden = false;
  busyText.textContent = t("bookPreparing");
  try {
    const shots = [];
    for (let i = 0; i < pages.length; i++) {
      shots.push((await renderPageShot(i, 0.7)) ?? null);
    }
    buildBookLeaves(shots);
    bookFlipped = 0;
    updateBookState();
    view.classList.add("show");
  } finally {
    overlay.hidden = true;
  }
}

document.getElementById("btn-preview").onclick = openBookPreview;
// 点书页翻页：中线右半向后翻、左半往回翻（封面态点击任意处=翻开）；边界由 flipBook 越界卫门兜住
document.getElementById("book").addEventListener("click", (e) => {
  const r = e.currentTarget.getBoundingClientRect();
  flipBook(e.clientX - r.left >= r.width / 2 ? 1 : -1);
});

document.getElementById("btn-export-go").onclick = async () => {
  const picked = [...exportModal.querySelectorAll("#export-pages input:checked")]
    .map((cb) => +cb.value);
  if (!picked.length) {
    toast(t("exNoPages"));
    return;
  }
  exportModal.classList.remove("show");
  const overlay = document.getElementById("export-overlay");
  const progress = document.getElementById("export-progress");
  overlay.hidden = false;
  await settleAnims(); // 动画收尾后取快照：restoreState 回放会作废在跑动画，中间态不入栈/存档
  const snapshot = snapshotJSON(); // 导完恢复现场（微动归位基准态）
  try {
    const doc = new jsPDF({ unit: "mm", format: "a5", orientation: "portrait" });
    for (let n = 0; n < picked.length; n++) {
      const i = picked[n];
      progress.textContent = `${t("exExporting")} ${n + 1}/${picked.length}`;
      const raw = localStorage.getItem(pageKey(i));
      if (raw) await restoreState(JSON.parse(raw));
      const img = await exportPageImage(canvas, {
        watermark: true,
        type: "jpeg",
        quality: 0.92,
      });
      if (n > 0) doc.addPage();
      doc.addImage(img, "JPEG", 0, 0, 148, 210);
    }
    await restoreState(snapshot);
    download(doc.output("datauristring"), "pageful.pdf");
    toast(t("toastExported"));
  } finally {
    overlay.hidden = true;
  }
};

const modal = document.getElementById("modal-paid");
// 顶栏只留一个「导出」；去水印入口在 Settings → License 的 Unlock 按钮
document.getElementById("btn-paid-close").onclick = () => modal.classList.remove("show");
modal.onclick = (e) => { if (e.target === modal) modal.classList.remove("show"); };
document.getElementById("btn-paid-go").onclick = () => {
  toast(t("toastPaid"));
  modal.classList.remove("show");
};

// ── toast ─────────────────────────────────────────────────

let toastTimer = null;
function toast(msg, ms = 2200) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), ms);
}

// 整本级操作的忙碌遮罩（AI 识别 / 自动排布）：有反馈才不会像卡死
const busyOverlay = document.getElementById("busy-overlay");
function showBusy(msg) {
  document.getElementById("busy-text").textContent = msg;
  busyOverlay.hidden = false;
}
function hideBusy() {
  busyOverlay.hidden = true;
}

// ── 启动 ──────────────────────────────────────────────────

applyI18n();
renderTabs();
renderLibrary();
renderStickers();
renderPaperSwatches();
renderTemplateSwatches();
renderFontRows();
fitZoom();

async function init() {
  // 字体竞速：CDN 慢时不让白屏干等（实测 fonts.ready 可拖 7s+）——
  // 超时就先初始化；字体真正就绪后（后台）强制文字重排宽度再补一次渲染
  Promise.race([
    document.fonts.ready,
    new Promise((r) => setTimeout(r, 2500)),
  ]).then(() => document.fonts.ready).then(() => {
    canvas.getObjects().forEach((o) => o.isType?.("i-text") && o.initDimensions());
    canvas.requestRenderAll();
  });
  const raw0 = localStorage.getItem(pageKey(0));
  if (raw0) {
    // 上次会话的封面存档优先恢复，刷新不丢稿
    try {
      await restoreState(JSON.parse(raw0));
    } catch {
      await applyTemplate(canvas, "cover", textures.kraft);
    }
  } else {
    await applyTemplate(canvas, "cover", textures.kraft);
  }
  pages[0].loaded = true;
  pushHistoryNow();
  canvas.requestRenderAll();
  // headless 冒烟断言口（无害，保留）
  window.__shibook = {
    canvas,
    currentRef: () => current,
    switchPage,
    undo,
    redo,
    pagesState: () => pages[current]?.undo?.length,
    dbgPages: () => pages[current],
    fabricImageFromURL: (url) => fabric.FabricImage.fromURL(url),
    fabric,
  };
}
init();
