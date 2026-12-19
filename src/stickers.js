// 程序化 SVG 贴纸集 —— 和纸胶带 / 相框 / 手帐几何件
// 每个贴纸是一个 SVG dataURL，给面板做缩略图、给画布做 fabric 图片对象

function svgUrl(svg) {
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

function tapeSVG(color, w = 320, h = 72, label = "") {
  // 半透明胶带条 + 两端锯齿
  const teeth = 14;
  const tw = w / teeth;
  let path = `M0 0 `;
  for (let i = 0; i < teeth; i++) {
    path += `L${(i + 0.5) * tw} ${i % 2 === 0 ? 8 : 0} `;
  }
  path += `L${w} 0 L${w} ${h} `;
  for (let i = teeth - 1; i >= 0; i--) {
    path += `L${(i + 0.5) * tw} ${h - (i % 2 === 0 ? 8 : 0)} `;
  }
  path += `L0 ${h} Z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <path d="${path}" fill="${color}" fill-opacity="0.62"/>
  ${label ? `<text x="${w / 2}" y="${h / 2 + 9}" font-family="Caveat, cursive" font-size="34" fill="rgba(255,255,255,0.9)" text-anchor="middle">${label}</text>` : ""}
</svg>`;
}

function frameSVG() {
  // 白边拍立得相框
  return `<svg xmlns="http://www.w3.org/2000/svg" width="280" height="330" viewBox="0 0 280 330">
  <rect x="2" y="2" width="276" height="326" rx="4" fill="#fffdf8" stroke="#d8cfc0" stroke-width="2"/>
  <rect x="14" y="14" width="252" height="252" fill="#f0ebe0"/>
  <text x="140" y="312" font-family="Caveat, cursive" font-size="30" fill="#b8ad9c" text-anchor="middle">memory</text>
</svg>`;
}

function dashedBoxSVG() {
  // 手帐虚线注记框
  return `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200">
  <rect x="4" y="4" width="312" height="192" rx="14" fill="rgba(255,255,255,0.55)" stroke="#c9a27a" stroke-width="3" stroke-dasharray="12 9"/>
</svg>`;
}

function starSVG(color) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">
  <path d="M60 8 L74 45 L114 47 L82 71 L93 110 L60 86 L27 110 L38 71 L6 47 L46 45 Z"
    fill="${color}" fill-opacity="0.85" stroke="rgba(0,0,0,0.08)" stroke-width="2"/>
</svg>`;
}

function dotsRowSVG(color) {
  // 圆点串（手帐分隔线）
  return `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="48" viewBox="0 0 300 48">
  ${[0, 1, 2, 3, 4, 5, 6].map((i) => `<circle cx="${24 + i * 42}" cy="24" r="${i % 2 === 0 ? 9 : 5}" fill="${color}" fill-opacity="0.7"/>`).join("")}
</svg>`;
}

function arrowSVG() {
  // 手绘感箭头
  return `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="120" viewBox="0 0 220 120">
  <path d="M12 20 C70 12 140 30 196 88" fill="none" stroke="#8a6f52" stroke-width="5" stroke-linecap="round"/>
  <path d="M170 84 L198 92 L188 62" fill="none" stroke="#8a6f52" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
}

function sealStampSVG() {
  // 日期圆形印章
  return `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 180 180">
  <circle cx="90" cy="90" r="82" fill="none" stroke="#c25e5e" stroke-width="5"/>
  <circle cx="90" cy="90" r="64" fill="none" stroke="#c25e5e" stroke-width="2" stroke-dasharray="6 5"/>
  <text x="90" y="78" font-family="Caveat, cursive" font-size="40" fill="#c25e5e" text-anchor="middle">since</text>
  <text x="90" y="126" font-family="Caveat, cursive" font-size="52" fill="#c25e5e" text-anchor="middle" font-weight="700">2026</text>
</svg>`;
}

function stickyNoteSVG() {
  // 硫酸纸便签 + 折角
  return `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="240" viewBox="0 0 260 240">
  <path d="M4 4 L256 4 L256 240 L40 240 L4 204 Z" fill="#fdfbf3" fill-opacity="0.85" stroke="#d8cfc0" stroke-width="2"/>
  <path d="M40 240 L40 204 L4 204 Z" fill="#e8e2d4"/>
  <line x1="24" y1="60" x2="230" y2="60" stroke="#d9d0bf" stroke-width="2"/>
  <line x1="24" y1="100" x2="230" y2="100" stroke="#d9d0bf" stroke-width="2"/>
  <line x1="24" y1="140" x2="196" y2="140" stroke="#d9d0bf" stroke-width="2"/>
</svg>`;
}

function patternedTapeSVG(base, deco) {
  // 带花纹的胶带（斜纹/波点），两端锯齿同 tapeSVG
  const w = 320, h = 72, teeth = 14, tw = w / teeth;
  let path = `M0 0 `;
  for (let i = 0; i < teeth; i++) path += `L${(i + 0.5) * tw} ${i % 2 === 0 ? 8 : 0} `;
  path += `L${w} 0 L${w} ${h} `;
  for (let i = teeth - 1; i >= 0; i--) path += `L${(i + 0.5) * tw} ${h - (i % 2 === 0 ? 8 : 0)} `;
  path += `L0 ${h} Z`;
  const marks = deco === "stripe"
    ? Array.from({ length: 9 }, (_, i) => `<line x1="${i * 40 - 20}" y1="-8" x2="${i * 40 + 20}" y2="${h + 8}" stroke="rgba(255,255,255,0.55)" stroke-width="9"/>`).join("")
    : Array.from({ length: 24 }, (_, i) => `<circle cx="${20 + (i % 8) * 40}" cy="${i < 8 ? 18 : i < 16 ? 36 : 54}" r="6" fill="rgba(255,255,255,0.55)"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <path d="${path}" fill="${base}" fill-opacity="0.62"/>
  <clipPath id="t"><path d="${path}"/></clipPath>
  <g clip-path="url(#t)">${marks}</g>
</svg>`;
}

function heartSVG(color) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="110" viewBox="0 0 120 110">
  <path d="M60 98 C20 68 8 42 16 26 C24 10 46 10 60 30 C74 10 96 10 104 26 C112 42 100 68 60 98 Z"
    fill="${color}" fill-opacity="0.8" stroke="rgba(0,0,0,0.08)" stroke-width="2"/>
</svg>`;
}

function flowerSVG(color) {
  const petal = (a) => `<ellipse cx="60" cy="26" rx="16" ry="24" fill="${color}" fill-opacity="0.78" transform="rotate(${a} 60 60)"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">
  ${[0, 72, 144, 216, 288].map(petal).join("")}
  <circle cx="60" cy="60" r="12" fill="#e8c76a"/>
</svg>`;
}

function cloudSVG() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="110" viewBox="0 0 180 110">
  <path d="M40 88 C14 88 10 62 30 54 C26 30 56 18 72 32 C82 8 122 10 130 34 C156 26 172 48 158 64 C170 80 150 92 136 88 Z"
    fill="#ffffff" fill-opacity="0.9" stroke="#b8c4d0" stroke-width="3"/>
</svg>`;
}

function sunSVG() {
  const ray = (a) => `<line x1="${60 + 34 * Math.cos((a * Math.PI) / 180)}" y1="${60 + 34 * Math.sin((a * Math.PI) / 180)}" x2="${60 + 50 * Math.cos((a * Math.PI) / 180)}" y2="${60 + 50 * Math.sin((a * Math.PI) / 180)}" stroke="#e3b74f" stroke-width="5" stroke-linecap="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">
  <circle cx="60" cy="60" r="26" fill="#e3b74f" fill-opacity="0.85"/>
  ${[0, 45, 90, 135, 180, 225, 270, 315].map(ray).join("")}
</svg>`;
}

function wavyLineSVG(color) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="40" viewBox="0 0 260 40">
  <path d="M6 20 Q26 4 46 20 T86 20 T126 20 T166 20 T206 20 T246 20" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round" stroke-opacity="0.75"/>
</svg>`;
}

function circleMarkSVG(color) {
  // 手绘椭圆圈重点
  return `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="120" viewBox="0 0 220 120">
  <path d="M110 14 C180 10 212 34 208 62 C204 94 140 110 96 104 C44 98 10 78 14 50 C18 26 66 16 128 20"
    fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round" stroke-opacity="0.8"/>
</svg>`;
}

function stampSVG() {
  // 邮票：四边半圆齿孔（纸色圆点叠加）+ 内框 + 手写面额
  const w = 180, h = 210, gap = 20, r = 7;
  const holes = [];
  for (let x = gap / 2; x < w; x += gap) {
    holes.push(`<circle cx="${x}" cy="0" r="${r}" fill="#f3efe7"/>`);
    holes.push(`<circle cx="${x}" cy="${h}" r="${r}" fill="#f3efe7"/>`);
  }
  for (let y = gap / 2; y < h; y += gap) {
    holes.push(`<circle cx="0" cy="${y}" r="${r}" fill="#f3efe7"/>`);
    holes.push(`<circle cx="${w}" cy="${y}" r="${r}" fill="#f3efe7"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect x="0" y="0" width="${w}" height="${h}" rx="3" fill="#fffdf8"/>
  ${holes.join("")}
  <rect x="14" y="14" width="${w - 28}" height="${h - 46}" fill="#e9e2d2"/>
  <text x="${w / 2}" y="${h - 18}" font-family="Caveat, cursive" font-size="32" fill="#8a6f52" text-anchor="middle">post</text>
</svg>`;
}

function checkTapeSVG(base) {
  // 格纹胶带：斜纹双向叠加成格
  const w = 320, h = 72, teeth = 14, tw = w / teeth;
  let path = `M0 0 `;
  for (let i = 0; i < teeth; i++) path += `L${(i + 0.5) * tw} ${i % 2 === 0 ? 8 : 0} `;
  path += `L${w} 0 L${w} ${h} `;
  for (let i = teeth - 1; i >= 0; i--) path += `L${(i + 0.5) * tw} ${h - (i % 2 === 0 ? 8 : 0)} `;
  path += `L0 ${h} Z`;
  const lines = Array.from({ length: 10 }, (_, i) =>
    `<line x1="${i * 36 - 18}" y1="-8" x2="${i * 36 + 18}" y2="${h + 8}" stroke="rgba(255,255,255,0.5)" stroke-width="4"/>` +
    `<line x1="${i * 36 + 18}" y1="-8" x2="${i * 36 - 18}" y2="${h + 8}" stroke="rgba(255,255,255,0.5)" stroke-width="4"/>`
  ).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <path d="${path}" fill="${base}" fill-opacity="0.62"/>
  <clipPath id="c"><path d="${path}"/></clipPath>
  <g clip-path="url(#c)">${lines}</g>
</svg>`;
}

function sparkleSVG(color) {
  // 四芒闪光（手帐高频点缀），大小双星错落
  const star = (cx, cy, r) =>
    `<path d="M${cx} ${cy - r} L${cx + r * 0.22} ${cy - r * 0.22} L${cx + r} ${cy} L${cx + r * 0.22} ${cy + r * 0.22} L${cx} ${cy + r} L${cx - r * 0.22} ${cy + r * 0.22} L${cx - r} ${cy} L${cx - r * 0.22} ${cy - r * 0.22} Z" fill="${color}" fill-opacity="0.85"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="140" height="140" viewBox="0 0 140 140">
  ${star(56, 62, 44)}
  ${star(108, 104, 20)}
</svg>`;
}

function rainbowSVG() {
  // 手绘感彩虹：五色弧线
  const colors = ["#d97a6c", "#e3b74f", "#9dbb8a", "#7fa8c9", "#c297c5"];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="120" viewBox="0 0 220 120">
  ${colors.map((c, i) => `<path d="M${30 + i * 9} 108 A${80 - i * 9} ${80 - i * 9} 0 0 1 ${190 - i * 9} 108" fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round" stroke-opacity="0.8"/>`).join("")}
</svg>`;
}

function balloonSVG(color) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="130" height="190" viewBox="0 0 130 190">
  <ellipse cx="65" cy="62" rx="42" ry="52" fill="${color}" fill-opacity="0.82"/>
  <path d="M58 112 L65 124 L72 112 Z" fill="${color}" fill-opacity="0.82"/>
  <path d="M65 124 C55 148 78 158 66 184" fill="none" stroke="#8a6f52" stroke-width="3" stroke-linecap="round"/>
  <ellipse cx="50" cy="42" rx="10" ry="16" fill="rgba(255,255,255,0.45)" transform="rotate(-18 50 42)"/>
</svg>`;
}

function leafSVG(color) {
  // 枝叶：中脉 + 三片对生叶
  return `<svg xmlns="http://www.w3.org/2000/svg" width="150" height="190" viewBox="0 0 150 190">
  <path d="M75 184 C70 130 72 70 78 10" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round"/>
  <path d="M74 130 C46 122 30 100 28 76 C54 82 70 104 74 130 Z" fill="${color}" fill-opacity="0.7"/>
  <path d="M76 96 C104 88 118 66 120 44 C94 50 78 72 76 96 Z" fill="${color}" fill-opacity="0.55"/>
  <path d="M75 50 C56 44 46 30 44 14 C64 20 73 34 75 50 Z" fill="${color}" fill-opacity="0.7"/>
</svg>`;
}

function smileySVG() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">
  <circle cx="60" cy="60" r="48" fill="#f4d982" fill-opacity="0.9" stroke="#c9a95f" stroke-width="3"/>
  <circle cx="44" cy="50" r="6" fill="#4a4238"/>
  <circle cx="76" cy="50" r="6" fill="#4a4238"/>
  <path d="M40 72 Q60 90 80 72" fill="none" stroke="#4a4238" stroke-width="5" stroke-linecap="round"/>
</svg>`;
}

function buntingSVG() {
  // 三角彩旗串：下垂绳 + 五面旗
  const flags = ["#d97a6c", "#e3b74f", "#9dbb8a", "#7fa8c9", "#c297c5"];
  const xs = [24, 66, 108, 150, 192];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="130" viewBox="0 0 240 130">
  <path d="M8 18 Q120 44 232 18" fill="none" stroke="#8a6f52" stroke-width="3.5" stroke-linecap="round"/>
  ${xs.map((x, i) => `<path d="M${x} ${30 + Math.round(Math.abs(i - 2) * -2) + 6} L${x + 30} ${30 + 6} L${x + 15} ${74 + Math.abs(i - 2) * 4} Z" fill="${flags[i]}" fill-opacity="0.8"/>`).join("")}
</svg>`;
}

function ticketSVG() {
  // 车票：两侧缺口 + 竖虚线副券 + 手写票名
  const w = 260, h = 120;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <path d="M6 6 L${w - 6} 6 L${w - 6} ${h - 6} L6 ${h - 6} Z" fill="#fffdf8" stroke="#c9a27a" stroke-width="2.5"/>
  <circle cx="6" cy="${h / 2}" r="10" fill="#f3efe7" stroke="#c9a27a" stroke-width="0"/>
  <circle cx="${w - 6}" cy="${h / 2}" r="10" fill="#f3efe7"/>
  <line x1="${w - 74}" y1="14" x2="${w - 74}" y2="${h - 14}" stroke="#c9a27a" stroke-width="2.5" stroke-dasharray="8 7"/>
  <text x="${(w - 74) / 2}" y="${h / 2 + 12}" font-family="Caveat, cursive" font-size="44" fill="#c25e5e" text-anchor="middle">admit two</text>
  ${[0, 1, 2].map((i) => `<line x1="${w - 58 + i * 16}" y1="28" x2="${w - 58 + i * 16}" y2="${h - 28}" stroke="#b8ad9c" stroke-width="3"/>`).join("")}
</svg>`;
}

function speechSVG() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="150" viewBox="0 0 220 150">
  <path d="M110 12 C166 12 204 36 204 66 C204 96 166 118 110 118 C96 118 83 116 72 112 L38 138 L52 100 C28 92 16 80 16 66 C16 36 54 12 110 12 Z"
    fill="#fffdf8" fill-opacity="0.95" stroke="#b5a488" stroke-width="3"/>
  ${[0, 1, 2].map((i) => `<circle cx="${88 + i * 22}" cy="64" r="6" fill="#b5a488"/>`).join("")}
</svg>`;
}

function musicSVG(color) {
  // 双音符
  return `<svg xmlns="http://www.w3.org/2000/svg" width="150" height="170" viewBox="0 0 150 170">
  <path d="M56 138 L56 34 L124 20 L124 124" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
  <ellipse cx="42" cy="140" rx="18" ry="13" fill="${color}" fill-opacity="0.85" transform="rotate(-14 42 140)"/>
  <ellipse cx="110" cy="126" rx="18" ry="13" fill="${color}" fill-opacity="0.85" transform="rotate(-14 110 126)"/>
</svg>`;
}

function cameraSVG() {
  // 复古相机：机身 + 取景器 + 镜头 + 指示灯
  return `<svg xmlns="http://www.w3.org/2000/svg" width="150" height="112" viewBox="0 0 150 112">
  <rect x="10" y="26" width="130" height="74" rx="10" fill="#f5efe2" stroke="#b8a888" stroke-width="3"/>
  <rect x="52" y="14" width="34" height="16" rx="5" fill="#f5efe2" stroke="#b8a888" stroke-width="3"/>
  <circle cx="75" cy="63" r="22" fill="#ffffff" stroke="#b8a888" stroke-width="3"/>
  <circle cx="75" cy="63" r="13" fill="#7fa8c9" fill-opacity="0.65"/>
  <circle cx="70" cy="58" r="4" fill="#ffffff" fill-opacity="0.8"/>
  <circle cx="117" cy="41" r="5" fill="#d97a6c" fill-opacity="0.85"/>
</svg>`;
}

function crownSVG(color) {
  // 手绘皇冠：三尖 + 圆宝石
  return `<svg xmlns="http://www.w3.org/2000/svg" width="140" height="112" viewBox="0 0 140 112">
  <path d="M20 88 L13 34 L44 56 L70 22 L96 56 L127 34 L120 88 Z"
    fill="${color}" fill-opacity="0.8" stroke="rgba(0,0,0,0.08)" stroke-width="2" stroke-linejoin="round"/>
  <circle cx="70" cy="70" r="7" fill="#ffffff" fill-opacity="0.6"/>
  <circle cx="13" cy="32" r="6" fill="${color}" fill-opacity="0.9"/>
  <circle cx="70" cy="20" r="6" fill="${color}" fill-opacity="0.9"/>
  <circle cx="127" cy="32" r="6" fill="${color}" fill-opacity="0.9"/>
</svg>`;
}

function cakeSVG() {
  // 生日蛋糕：双层 + 奶油波浪 + 蜡烛火苗
  return `<svg xmlns="http://www.w3.org/2000/svg" width="140" height="140" viewBox="0 0 140 140">
  <rect x="24" y="76" width="92" height="44" rx="7" fill="#e8b8a8" fill-opacity="0.75"/>
  <path d="M24 86 Q31 96 38 86 T52 86 T66 86 T80 86 T94 86 T108 86 Q112 94 116 86" fill="#fffdf8" fill-opacity="0.9"/>
  <rect x="36" y="48" width="68" height="30" rx="6" fill="#f2d8c8" fill-opacity="0.9"/>
  <path d="M36 57 Q42 66 48 57 T60 57 T72 57 T84 57 Q89 64 94 57" fill="#fffdf8" fill-opacity="0.9"/>
  <line x1="70" y1="24" x2="70" y2="46" stroke="#d97a6c" stroke-width="5" stroke-linecap="round"/>
  <path d="M70 8 Q77 18 70 23 Q63 18 70 8 Z" fill="#e3b74f" fill-opacity="0.9"/>
</svg>`;
}

// px = 画布上期望的最大边（2026-12-19 用户裁决：逐贴纸定呈现比例——气球类装饰主角
// 放大多一点、音符类小点缀接近面板预览稍大；对比着页面看，哪个比例配页面更佳）。
// 框架/大件 130~180 > 胶带横条 130~140 > 中件 80~110 > 图标点缀 56~90 > 音符最小 56
export const STICKERS = [
  { id: "tape-red", label: "tape", url: svgUrl(tapeSVG("#d97a6c")), px: 140 },
  { id: "tape-yellow", label: "tape", url: svgUrl(tapeSVG("#e3b74f")), px: 140 },
  { id: "tape-blue", label: "tape", url: svgUrl(tapeSVG("#7fa8c9")), px: 140 },
  { id: "tape-date", label: "tape", url: svgUrl(tapeSVG("#9dbb8a", 320, 72, "summer 2026")), px: 140 },
  { id: "frame", label: "polaroid", url: svgUrl(frameSVG()), px: 180 },
  { id: "notebox", label: "note box", url: svgUrl(dashedBoxSVG()), px: 170 },
  { id: "star-red", label: "star", url: svgUrl(starSVG("#d97a6c")), px: 60 },
  { id: "star-blue", label: "star", url: svgUrl(starSVG("#7fa8c9")), px: 60 },
  { id: "dots", label: "dots", url: svgUrl(dotsRowSVG("#c9a27a")), px: 130 },
  { id: "arrow", label: "arrow", url: svgUrl(arrowSVG()), px: 110 },
  { id: "seal", label: "seal", url: svgUrl(sealStampSVG()), px: 90 },
  { id: "sticky", label: "note", url: svgUrl(stickyNoteSVG()), px: 120 },
  { id: "tape-stripe", label: "tape", url: svgUrl(patternedTapeSVG("#d97a6c", "stripe")), px: 140 },
  { id: "tape-dot", label: "tape", url: svgUrl(patternedTapeSVG("#7fa8c9", "dot")), px: 140 },
  { id: "heart", label: "heart", url: svgUrl(heartSVG("#d97a6c")), px: 60 },
  { id: "flower", label: "flower", url: svgUrl(flowerSVG("#e8a5a0")), px: 64 },
  { id: "cloud", label: "cloud", url: svgUrl(cloudSVG()), px: 110 },
  { id: "sun", label: "sun", url: svgUrl(sunSVG()), px: 80 },
  { id: "wavy", label: "wavy line", url: svgUrl(wavyLineSVG("#c25e5e")), px: 130 },
  { id: "circle-mark", label: "circle", url: svgUrl(circleMarkSVG("#c25e5e")), px: 64 },
  { id: "stamp", label: "stamp", url: svgUrl(stampSVG()), px: 90 },
  { id: "tape-green", label: "tape", url: svgUrl(tapeSVG("#9dbb8a")), px: 140 },
  { id: "tape-pink", label: "tape", url: svgUrl(tapeSVG("#e8a5c0")), px: 140 },
  { id: "tape-check", label: "tape", url: svgUrl(checkTapeSVG("#c9a27a")), px: 130 },
  { id: "sparkle", label: "sparkle", url: svgUrl(sparkleSVG("#e3b74f")), px: 60 },
  { id: "rainbow", label: "rainbow", url: svgUrl(rainbowSVG()), px: 150 },
  { id: "balloon", label: "balloon", url: svgUrl(balloonSVG("#e88a8a")), px: 140 },
  { id: "leaf", label: "leaf", url: svgUrl(leafSVG("#8faf7e")), px: 80 },
  { id: "smiley", label: "smiley", url: svgUrl(smileySVG()), px: 60 },
  { id: "bunting", label: "bunting", url: svgUrl(buntingSVG()), px: 160 },
  { id: "ticket", label: "ticket", url: svgUrl(ticketSVG()), px: 130 },
  { id: "speech", label: "speech", url: svgUrl(speechSVG()), px: 130 },
  { id: "music", label: "music", url: svgUrl(musicSVG("#7fa8c9")), px: 56 },
  { id: "camera", label: "camera", url: svgUrl(cameraSVG()), px: 110 },
  { id: "crown", label: "crown", url: svgUrl(crownSVG("#e3b74f")), px: 90 },
  { id: "cake", label: "cake", url: svgUrl(cakeSVG()), px: 110 },
];

// 自动排布可用的装饰小件。frame/notebox/sticky 是「待用户填充」的空框大件，
// 机器贴上去只会像加载失败的空白块，留给用户手动添加
export const DECOR_IDS = [
  "tape-red", "tape-yellow", "tape-blue", "tape-date", "tape-stripe", "tape-dot", "tape-green", "tape-pink", "tape-check",
  "star-red", "star-blue", "heart", "flower", "cloud", "sun", "dots", "arrow", "seal",
  "wavy", "circle-mark", "stamp", "sparkle", "rainbow", "balloon", "leaf", "smiley",
  "bunting", "ticket", "speech", "music", "camera", "crown", "cake",
];
