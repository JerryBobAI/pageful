# Pageful（拾页）— 状态档案

MVP 已完成并通过 headless 冒烟（2026-12-16，26/26 PASS）。决策记录见 PROJECT_BACKGROUND.md。

## 当前状态

- **编辑器**：fabric.js v6 + Vite 6，A5 画布 874×1240（150dpi 逻辑），**4–8 页可加**（页签末「＋」新建**空白模板页**；页签 HTML5 DnD 拖动重排（自隐藏 ✕ 角标防拖动快照污染），存档键 `shibook:page:i` 与 pages 数组同步平移，内容跟随页面走；**页签 hover ✕ + 确认层删除**，键整体前移腾空最高位，至少保留 1 页；**switchPage 带 save 选项**——addPage/removePage 传 save:false 防「画布内容误存进目标页键」（曾致新建页变当前页副本的存量 bug）；auto 排布 BOOK_PLAN 循环复用支持任意页数）
- **换模板复用照片**：确认「重做本页」后，页面上已有照片按位置排序**自动填入新模板空槽**（无槽时拍立得散放，照片不丢）；文字/贴纸清除；toast「照片已重新填入」
- **层级操作**：选中对象 Up/Down 逐层移动 + **Front/Back 置顶置底**（照片盖住文本时先置顶即可再选中）+ **Ink 深浅一键**（选中文字切 `#4a4238`↔`#fffdf8`，深色照片背景可读；非文字选中时禁用）
- **上传语义**：工具栏上传**只进照片库不自动上页**；点空槽上传填该槽、拖图入画布有槽入槽无槽自由放——按入口意图区分；**库照片 hover ✕ 删除**（IndexedDB 三档删、索引过滤、toast 说明已放置副本保留，hydratePageJSON 对缺失 photoId 有灰点兜底）
- **产品名**：**Pageful**（2026-12-16 用户从 Pageful/Keptbook/Petalbook/Shibook 沿用中选定；logo 主名统一 Pageful，副标题 "photos to a keepsake book"——用户嫌 "turn photos into..." 啰嗦砍掉动词；zh 副标题「把照片做成手帐纪念册」）
- **面板**：双栏布局——左栏页面级（照片/Auto layout/模板/纸纹），右栏元素级（贴纸/文字/选中对象）；模板按钮带 mini 示意图 + 标题下小字「换模板会重做本页」；**文字样式按钮带示意 icon**（A/铅笔/日历/引号/荧光条/清单勾，文案去「＋」）；**素材区滚动上限**：贴纸 4 行 / 照片库 4 行 / 纸纹 2 行
- **手写字体**：4 个 swatch（默认楷体栈 / **马善政楷书** / **志莽行书** / **龙藏**，后三个 Google Fonts 中文手写体按需切片）——拉丁走 Caveat，中文走所选手写体；点击应用：有选中文字改选中，无选中设为新增默认
- **手写字体**：**两行选择器**——EN 行（Caveat 默认/Patrick Hand/Gochi Hand）+ 中文行（快乐体默认/马善政楷书/志莽行书/龙藏），自由组合成字体栈 `EN, ZH, cursive`（拉丁命中英文、中文命中中文字体；楷体非手写已按用户裁决移除）
- **动效+音效**（手绘感）：入场动效 `animatePlace`（easeOutBack 拍上回弹+微角度摇摆+淡入；非中心原点只淡入摇摆；槽位错峰 50ms 浮现）+ **6 条 Stable Audio 本机生成纸质 sfx**（贴纸拍上/照片落槽/翻页/撕纸删除/**写字沙沙 scribble**/按钮轻点 click，候选频谱画像挑选：lf<150Hz 轰鸣检测+attack 瞬态对比，scribble 选有起笔瞬态的候选，click 选瞬态最脆最短的；mp3 mono 96k 共 ~85KB）+ WebAudio 播放器（惰性解码缓存、首次手势 resume、60ms 去重、失败静默）——**接线**：贴纸 slap、照片 drop、页签 turn、删除 tear、加字+双击进编辑态（`text:editing:entered`）scribble、通用小按钮（字体/纸纹/模板 swatch、层级/深浅/撤销重做/自动排布/Settings/语言/导出）click（音量 0.18 不抢戏）；**动画与撤销/存档的时序**：`pushHistoryNow` 动画中不入栈（收尾推终态）、`settleAnims()` 切页/撤销前等动画收尾（必须在改 `current` 前调，否则写错页键）、`restoring` 锁防恢复并发、`placeGen` 代际作废残余 rAF
- **模板**：6 个——cover / timeline / collage / polaroid / journal / grid，照片自动 cover-crop 入槽；无空槽时拍立得散放
- **交互**：点空槽弹文件选择、拖图片文件入画布按落点找槽；换模板/自动排布有内容先弹确认层；撤销/重做（⌘Z / ⇧⌘Z，每页独立 40 步栈）
- **自动排布**：✨ 一键按 BOOK_PLAN 铺满整本，照片不够循环复用；照片入槽 + caption + slot-note + 点缀贴纸；规则式兜底
- **AI 增强（BYOK）**：Settings 弹层里配 OpenAI 兼容视觉模型；有 KEY 时自动排布走语义识别；KEY 只存浏览器 localStorage
- **Settings（右上角 ⚙）**：四区块——Language（就地切换不重载）、AI auto-annotation、Version（v0.9.0 trial）、License（Trial + Unlock → 付费弹窗；**顶栏只留一个「导出」**，去水印入口收进这里）
- **导出**：单页 300DPI PNG + 整本 PDF（jsPDF A5，页面勾选）；免费带水印，$9.9 去水印
- **存储**：IndexedDB 三档照片 + localStorage 引用化瘦身（`idb:`/`bg:` 引用，恢复回填）；无后端，照片不出本地
- **i18n**：英文默认，`?lang=zh` 切中文；applyI18n 全键化

## 验证

- `node scripts/smoke.mjs`（Playwright headless）**29/29 PASS**：模板渲染、上传只进库、缩略图入槽、贴纸、换页、点槽/拖放入槽、换模板确认（取消/重做含**照片复用+已删库照片跳过**）、撤销重做（**动画时序修复后全绿**）、持久化恢复、Settings、单一导出入口、深浅按钮禁用态、字体 swatch（EN 3+ZH 4）、贴纸 36、库照片删除（副本保留）、**新建空白页**、页签 ✕ 删除+键平移、**共用确认弹层无文案残留**、自动排布、恢复回归、整本 PDF、中文 i18n
- 音效链路 headless 验证：四种 sfx（0.84/1.07/1.71/1.04s）AudioBufferSource 全部实际播放、mp3 无 404
- 视觉复核（headless 截图）：深色照片上浅色手写楷书清晰可读、页签/缩略图 hover ✕ 正常浮出、文字按钮 icon 渲染干净
- 双击文字页面跳空已修；自动排布 NaN 存档崩溃已修（`img.setCoords()`）
- 整本 PDF 人工复核通过；导出 PNG 干净

## 已知限制（MVP 接受）

- localStorage ~5MB 上限（照片多时提示删减；high 档在 IndexedDB 不受限）
- 无移动端编辑、无账号/云同步
- AI 增强依赖用户自带 KEY（BYOK），无代理服务端
- 支付/打印履约未接：Stripe 链接与 Gelato/Lulu 对接是付费墙后的下一步
- 目录名仍是旧代号 `shibook`（产品已定名 Pageful），改名待本轮工作收尾后做（package.json name + 文档路径自述跟着改）

## 下一步候选

1. 真实用户冒烟：找 3–5 个目标用户（海外 scrapbook 社区/Pinterest）跑一遍完整流程
2. Stripe 支付链接 + 去水印闭环
3. CSS 3D 翻页预览（双页对开 + 页面快照纹理 + 局部放大）——惊喜展示向，利于社媒传播，排在付费闭环后
4. AI 生成精致贴纸素材包（付费 API，需用户确认）
5. 打印履约 API 对接（Gelato/Lulu，$49 硬壳册档位）

## 本地运行

```bash
cd ~/Workspace/Idea/shibook && npm run dev    # 开发
npm run build && python3 -m http.server 4176 -d dist   # 产物预览
node scripts/smoke.mjs                        # 冒烟（需 4176 端口 + /tmp/shibook-test-imgs）
```
