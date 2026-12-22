# 拾页 Pageful

> Photos to a keepsake book · 把照片做成手帐纪念册

![拾页编辑器：封面模板填好照片，左侧照片库与模板，右侧贴纸与文字样式，底部常驻操作提示](docs/screenshot.png)

上传照片拖两下，排成一本能翻的手帐纪念册。照片上传或拖进画布自动卡进虚线槽，6 套复古文具模板一键换装（照片跟着重排不丢），手写体文字和程序化贴纸胶带随手点缀；「预览」把整本变成 3D 翻页书——金属线圈装订、点页面就翻、带翻页纸声。导出单页 300DPI PNG 或整本 A5 PDF（免费带水印，$9.9 去水印），拿去打印就是实体手帐。默认在本机编辑和保存（IndexedDB），无需注册。配置 AI 后，只有在自动排布时确认使用 AI，才会将整个照片库的缩略图（包括当前页以外的照片）发给你配置的模型服务。你可以选择仅在本机排布。

在线玩：[onemac.fun/tools/pageful/](https://onemac.fun/tools/pageful/) ｜ 档案页：[onemac.fun/works/pageful/](https://onemac.fun/works/pageful/) ｜ 作者：[Jerry 的一人公司](https://jerrybob.com)

Pageful is a free browser scrapbook editor: drop photos in and they snap into retro paper templates, add handwritten notes, stickers and washi tape, preview the whole book as a 3D wire-bound flip book, then export a 300DPI PNG per page or a print-ready A5 PDF. Editing and saving are local by default, with no signup. If you configure AI, Auto Layout sends thumbnails from your entire photo library, including photos outside the current page, to your configured provider only after you confirm. You can choose local layout instead.

## 功能

- **自动入槽**：照片上传或拖入画布，落点有空槽就入槽（cover-crop 裁切），没有就自由散放在松手点；库缩略图本身也能拖
- **6 套模板**：cover / timeline / collage / polaroid / journal / grid，换模板确认后已有照片自动填入新模板空槽
- **槽内调裁切**：拖动槽内照片=拨底片（框不动、图片内容跟手，倾斜角旋转补偿）；⌘/Ctrl 按住拖动=移动整张
- **双击语义**：双击空槽/点两次=从外面导图；双击槽内照片=弹文件框换图（旧图仍在库）；双击文字=改内容
- **手写字体**：EN 行（Caveat / Patrick Hand / Gochi Hand）× 中文行（快乐体 / 马善政楷书 / 志莽行书 / 龙藏）自由组合字体栈
- **动效+音效**：8 条本机生成的纸质 sfx（贴、落、翻、撕、写、拖动滑移循环、库照片剥离），入场 easeOutBack 拍上回弹
- **3D 预览**：CSS 3D 双页对开 + 金属线圈装订 + 装订打孔 + folio 页码，点页面左右半边向后/向前翻
- **4–8 页**：页签拖动重排、hover ✕ 确认删除、hover 400ms 浮出页面快照
- **撤销/存档**：每页独立 40 步撤销栈；IndexedDB 三档照片 + localStorage 引用化存档，自动保存

## 运行

```bash
npm run dev            # Vite 开发服务器
npm run build          # 产物进 dist/
npm run serve          # 本地预览 dist/
node scripts/smoke.mjs # Playwright 冒烟 41 项（需 8788 端口 + /tmp/shibook-test-imgs）
```

冒烟入口默认 `http://localhost:8788/tools/pageful`（wrangler dev 伺服 dist/），可用 `SMOKE_BASE` 覆盖；测试图片放 `/tmp/shibook-test-imgs/photo-a.jpg … photo-d.jpg`。

## 技术栈

fabric.js v6 + Vite 6；A5 画布 874×1240（150dpi 逻辑，导出 300DPI）；CSS 3D 翻页预览；WebAudio sfx 播放器（惰性解码缓存、首次手势 resume、循环 start/stop）；IndexedDB（照片 Blob 三档）+ localStorage（引用化存档，键 `shibook:*`）。无后端、无依赖服务（手写字体按需切片走 Google Fonts CDN）。

## 部署（onemac.fun）

源仓库是权威，one-mac 的 `public/tools/pageful/` 由其 `scripts/sync-sites.sh pageful` 同步（构建产物型：本仓库 `npm run build` → rsync `dist/`）。线上工具页：<https://onemac.fun/tools/pageful/>，造物档案页（含 SEO/GEO 三问）：<https://onemac.fun/works/pageful/>。

GitHub 仓库：[JerryBobAI/pageful](https://github.com/JerryBobAI/pageful)。

## 边界

- 免费导出带水印，去水印 $9.9（支付/打印履约未接，License 入口在 Settings）
- 无移动端编辑、无账号/云同步；localStorage ~5MB 上限（照片多时提示删减）
- AI 自动批注依赖用户自带 KEY（BYOK，存浏览器 localStorage），无代理服务端
