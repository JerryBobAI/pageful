# Pageful（拾页）— 状态档案

MVP 已完成并通过 headless 冒烟（2026-12-16，26/26；2026-12-19 扩至 48/48 PASS）。决策记录见 PROJECT_BACKGROUND.md。

## 当前状态

- **编辑器**：fabric.js v6 + Vite 6，A5 画布 874×1240（150dpi 逻辑），**4–8 页可加**（页签末「＋」新建**空白模板页**；页签 HTML5 DnD 拖动重排（自隐藏 ✕ 角标防拖动快照污染），存档键 `shibook:page:i` 与 pages 数组同步平移，内容跟随页面走；**页签 hover ✕ + 确认层删除**，键整体前移腾空最高位，至少保留 1 页；**switchPage 带 save 选项**——addPage/removePage 传 save:false 防「画布内容误存进目标页键」（曾致新建页变当前页副本的存量 bug）；auto 排布 BOOK_PLAN 循环复用支持任意页数）
- **换模板复用照片**：确认「重做本页」后，页面上已有照片按位置排序**自动填入新模板空槽**（无槽时拍立得散放，照片不丢）；文字/贴纸清除；toast「照片已重新填入」
- **层级操作**：选中对象 Up/Down 逐层移动 + **Front/Back 置顶置底**（照片盖住文本时先置顶即可再选中）+ **Ink 深浅一键**（选中文字切 `#4a4238`↔`#fffdf8`，深色照片背景可读；非文字选中时禁用）
- **上传语义**：工具栏上传**只进照片库不自动上页**；**点空槽分流**——库空直接弹文件选择，库有图则槽进待填高亮（红棕加粗密集虚线，提示走 footer）+**左侧点库图即填入该槽**（不落到画布中心）；空槽二次点击直达文件框；**双击槽内照片=弹文件框换图**（新图顶替本槽、旧图仍在库，与双击文字改内容同语义——槽填后「从外面再导一张」的入口，槽几何由照片伪造槽描述符传 addPhotoObject）；**拖图入画布：落点有空槽入槽，无槽把第一张自由散放在松手点**（`handleFiles` 加 `at` 选项——此前无槽时静默进库不上页，「无槽自由放」名不副实；伪槽 `{freeAt}` 需在 addPhotoObject 槽分支排除，否则 `slot.width ?? slot.getScaledWidth()` 对普通对象抛错）；**库缩略图本身可拖**（`dragstart` 写入 `application/x-pageful-photo` 照片 id，drop 处理器读该 type——有槽入槽、无槽落松手点，与拖文件完全同语法；此前 `<img>` 默认拖动 dataTransfer 无 files，drop 处理器检查 files 后直接 return，用户拖库图到画布毫无反应）；**多选上传只有第一张入槽其余只进库**（`autoAdd && pendingSlot` 逐张重读——曾泄漏：首张消费槽后后续文件仍 autoAdd 散放上页，upload-only 断言 race 假阳性掩盖）；上传结束无条件清 `pendingSlot`（cancel 不触发事件的兜底），switchPage 也清（旧页槽对象作废）；**库照片 hover ✕ 删除**（IndexedDB 三档删、索引过滤、toast 说明已放置副本保留，hydratePageJSON 对缺失 photoId 有灰点兜底）
- **产品名**：**Pageful**（2026-12-16 用户从 Pageful/Keptbook/Petalbook/Shibook 沿用中选定；logo 主名统一 Pageful，副标题 "photos to a keepsake book"——用户嫌 "turn photos into..." 啰嗦砍掉动词；zh 副标题「把照片做成手帐纪念册」）
- **面板**：双栏布局——左栏页面级（照片/Auto layout/模板/纸纹），右栏元素级（贴纸/文字/选中对象）；模板按钮带 mini 示意图 + 标题下小字「换模板会重做本页」；**文字样式按钮带示意 icon**（A/铅笔/日历/引号/荧光条/清单勾，文案去「＋」）；**素材区滚动上限**：贴纸 4 行 / 照片库 4 行 / 纸纹 2 行
- **手写字体**：4 个 swatch（默认楷体栈 / **马善政楷书** / **志莽行书** / **龙藏**，后三个 Google Fonts 中文手写体按需切片）——拉丁走 Caveat，中文走所选手写体；点击应用：有选中文字改选中，无选中设为新增默认
- **手写字体**：**两行选择器**——EN 行（Caveat 默认/Patrick Hand/Gochi Hand）+ 中文行（快乐体默认/马善政楷书/志莽行书/龙藏），自由组合成字体栈 `EN, ZH, cursive`（拉丁命中英文、中文命中中文字体；楷体非手写已按用户裁决移除）；**中文字体切片坑（2026-12-19 用户实测「选中文字改中文字体不生效」）**：Google Fonts 中文手写体按 unicode-range 按需切片，`fonts.load(font)` 不带 text 只加载默认 latin 切片，canvas 字符又不触发 DOM 字体加载链路——切片永远不来，canvas 一直 fallback 系统字体；EN 字体仅一个 latin 切片所以「改英文直接生效」。修法 `ensureTextFont(text)`：load 带上实际文本（按 text 匹配切片）+ 栈内 EN/ZH 两个 family 都过一遍 + 就绪后 requestRenderAll；接线 swatch 点击与 `text:changed`（打字进画布的字符同样不触发加载）。探针环境 fonts.googleapis.com 不通（facesCount=0）无法端到端验证，待用户实测；根治方向=中文字体子集自托管（用户环境 CDN 不稳）
- **动效+音效**（手绘感）：入场动效 `animatePlace`（easeOutBack 拍上回弹+微角度摇摆+淡入；非中心原点只淡入摇摆；槽位错峰 50ms 浮现）+ **8 条 Stable Audio 本机生成纸质 sfx**（贴纸拍上 slap/照片落槽 drop/翻页 turn/撕纸删除 tear/写字沙沙 scribble/按钮轻点 click/**拖动滑移 slide（loop 循环）**/**库照片剥离 peel**，候选频谱画像挑选：lf<150Hz 轰鸣检测+attack 瞬态对比+loop 平稳性（能量变异系数+突变窗）；mp3 mono 96k 共 ~120KB）+ WebAudio 播放器（惰性解码缓存、首次手势 resume、60ms 去重、失败静默、**截播 duration**——打字 tick 复用长沙沙前 250ms、**循环 start/stop**——拖动起停）——**接线**：贴纸 slap、照片 drop、页签 turn、**加页 turn（点击瞬间播，放 switchPage 尾部会落在 applyTemplate 之后迟到）**、页面元素删除 tear、库照片删除 peel（与页面撕下区分）、加字+双击进编辑态（`text:editing:entered`）+**打字内容变化（`text:changed` 每键短划 0.15 音量）** scribble、**拖画布元素+拖页签 slide loop（object:moving 真动才响、mouse:up/dragend 停）**、通用小按钮 click（音量 0.18）；**动画与撤销/存档的时序**：`pushHistoryNow` 动画中不入栈（收尾推终态）、`settleAnims()` 切页/撤销前等动画收尾（必须在改 `current` 前调，否则写错页键）、`restoring` 锁防恢复并发、`placeGen` 代际作废残余 rAF
- **模板**：6 个——cover / timeline / collage / polaroid / journal / grid，照片自动 cover-crop 入槽（cropX/Y 裁左上，右下裁走 width/height=裁切窗口——fabric v6 只认 cropX/cropY，cropX2/Y2 是无效属性，曾致照片右下残余溢出）；**槽内照片拖动=平移裁切窗**（拨底片：框钉回原位、图片内容跟手，倾角旋转补偿+钳制不拖出空白；实现走拦 `object:moving` 反推 fabric 绝对定位位移——不锁 lockMovement，历史/存档/slide 音效全由既有接线免费复用；**⌘/Ctrl 按住拖动=移动整张照片**（修饰键是移动的唯一入口；fabric 多选键 shiftKey/centeredKey altKey 均不冲突；光标随修饰键 grab↔move 即时切换，blur 兜底 keyup 丢失）；**底部状态栏中间常驻操作提示**（`#sel-hint` 居中，2026-12-19 用户裁决撤掉一次性 toast 且不放右栏「没人看」；按优先级重算 `refreshHint`：**拖文件悬停**（松手结果：落点有槽入槽/无槽散放）> **待填槽**（点库图填高亮框 / 双击空槽从外面导图）> **照片库 hover**（点击落画布中央、或直接拖到想要的空位；先点槽再点图则填槽——「上传只进库」后怎么上页的疑惑就在这解）> **选中槽内照片**（拖动调裁切 / ⌘ 移动 / 双击换图，`{mod}` 按平台替换）> **选中文字**（双击编辑，编辑态收起/退出恢复）> **hover 页签**（拖动重排），无匹配即隐藏；`setPendingSlot` 统一赋值口同步提示；顺修 pendingSlot 残留——点到别处只清高亮不清槽，会让下次工具栏上传误判 autoAdd 直接占槽））；无空槽时拍立得散放
- **交互**：点空槽弹文件选择、拖图片文件入画布按落点找槽；换模板/自动排布有内容先弹确认层；撤销/重做（⌘Z / ⇧⌘Z，每页独立 40 步栈）
- **自动排布**：✨ 点按弹**范围选择**（默认轻动作「只排这一页」在上、「排布整本」在下，选整本需**二次确认**层；✕/遮罩/ESC=取消第三态，`askConfirm` 返回 null 与 no 按钮区分）+ **未用照片优先**（`usedPhotoIds` 扫各页存档+当前画布，fresh 保持库序在前、seen 随机打乱在后——都用过就换随机次序；AI 模式同序传参语义挑选）；单页路径不走 switchPage（绕过其 settleAnims，入口统一补）；照片不够循环复用；照片入槽 + caption + slot-note + 点缀贴纸（**落位有空间预算**：caption 单行强制（`\n` 折叠）+12px 边距+30px 字号——timeline 槽距 60px，旧 28px+34px 需 68px 装不下、caption 底部被下一张照片盖住（z 序照片在后）；slot-note `fitText` 加 `minKeep` 参数防出页缘；**caption 落位按照片倾角补偿**（`tiltPad`=sin(θ)·max(w,h)/2——collage 槽 ±4° 角尖比原始盒低 13px，12px 边距会让 caption 顶到照片下角）；timeline 槽倾角 ±2°→**±1°**（60px 槽距 + ±2° 角尖伸 7.5px 时 caption 字形最坏蹭到下一张照片边）；曾致 AI 多行长文溢出页底 85px/压过页脚元素）；规则式兜底
- **弹窗统一关闭口**：4 个 modal（settings/export/paid/confirm）右上角都有 ✕，**ESC 泛化关闭最上层 show 的弹窗**——全局委托 `.modal-x` + keydown，走 `mask._onCancel`（未注册时仅隐藏）；confirm 弹窗把 ✕/ESC 接进取消第三态
- **AI 增强（BYOK）**：Settings 弹层里配 OpenAI 兼容视觉模型；有 KEY 时自动排布走语义识别；KEY 只存浏览器 localStorage
- **Settings（右上角 ⚙）**：四区块——Language（就地切换不重载）、AI auto-annotation、Version（v0.9.0 trial）、License（Trial + Unlock → 付费弹窗；**顶栏只留一个「导出」**，去水印入口收进这里）
- **导出**：单页 300DPI PNG + 整本 PDF（jsPDF A5，页面勾选）；免费带水印，$9.9 去水印
- **3D 翻页书预览（📖 预览按钮）**：CSS 3D 双页对开（perspective + preserve-3d + rotateY(-180deg) + backface-visibility），cover 封面 + 书脊渐变阴影 + 翻页音效；页序映射 leaf k 正=2k 背=2k+1，z-index 翻后 i 未翻 length-i（**动画中叶临时压顶**，落定归位——否则被相邻叶盖住视觉跳页）；busy 遮罩逐页离屏快照后打开；ESC/✕ 关闭；**交互**：无按钮——点书页中线右半向后翻/左半往回翻（flipBook 越界卫门兜边界）；**活页手帐视觉**：三个黑色金属线圈跨书脊（环平面垂直于页绕书脊轴，rotateY(62°) 压扁深度 + perspective 变形；环宽 30px=两孔间距、环脚压 ±14px 孔位）+ 装订打孔（孔与环同锚 26%/50%/74% 半高 20px；back 面孔条贴右缘）+ **folio 页码印纸面**（右页右下/左页左下，封面/空面不放）+ 暖亚麻背景（**radial-gradient 叠 feTurbulence 细噪点消 banding**——等色阶环曾致「桌上好几圈描线」，上轮误判截图工具本轮实锤）+ 书 82vh
- **页签 hover 快照气泡**：hover 400ms 浮出该页 0.35x 快照（#tab-peek 固定定位防溢出），移开/页签重建即收
- **页快照管线**：`renderPageShot(i, mult)` 离屏 StaticCanvas + `hydratePageJSON` 回填 idb:/bg: 引用 → jpeg dataURL；`"i:mult"` 键缓存、scheduleSave 即失效；未存档页 fallback `applyTemplate`（**离屏 StaticCanvas 无 discardActiveObject——applyTemplate 里必须可选调用 `?.()`，曾致 fallback 页全白**）
- **init 字体竞速**：`fonts.ready` 实测可拖 7s+（Google Fonts CDN 慢加载窗口，headless 探针只等 4–5s 会误判「页面挂死」）——2.5s 竞速先初始化，字体就绪后后台 `initDimensions()` 全量重排补渲染
- **存储**：IndexedDB 三档照片 + localStorage 引用化瘦身（`idb:`/`bg:` 引用，恢复回填）；无后端，照片不出本地
- **i18n**：英文默认，`?lang=zh` 切中文；applyI18n 全键化
- **2026-12-19 二轮修正（用户实测反馈）**：**脱敏失效实锤**——`sanitizeTplJSON` 文字甄别用 `o.type === "i-text"`（v5 语法），fabric v6 序列化输出类名 `"IText"`，条件从未命中、用户改写文字原样进模板（用户报「文字没去隐私化」）；且模板自带文字无 `kind` 标记，kind 判断也兜不全。修：小写化宽松匹配（`itext/textbox/text` 三形态）+ 冒烟断言补三重盲区——甄别计数 `textCount>=1`（命中 0 即 type 失配假绿）、隐私串全文级检查（存档前写入「我家宝贝12月28日生日快乐」模拟用户场景，断言 json 全文不含）。**glow 升级（用户裁决）**：光晕 blur 3~8 + 忽明忽暗 opacity 0.8~1 + 微缩放 ±2.5% 三属性同相一体呼吸（亮=大、暗=小）；`__mBase` 扩展 sx/sy/op，object:modified 重记、setMotion/snapshotJSON 全归位（blur 走绝对范围自愈不进基准）。**motion 行挪位**：从 Selection 区挪到右栏贴纸面板下方（贴纸专属配置归位贴纸区）
- **2026-12-19 三轮（用户实测反馈）**：**脱敏语言感知**——占位文案逐对象按内容选池：`/[一-鿿]/.test(o.text)` 汉字→中文占位（大标题/写点什么…/随手记一笔），否则英文池；中文页面不再脱敏出 "photo here" 式英文（用户裁决「中文的脱敏成中文，英文的脱敏成英文」）。**逐贴纸画布尺寸**——stickers.js 36 项全加 `px` 字段（画布最大边），`addStickerObject`/`addDecor` 统一 `(s.px ?? 120) / Math.max(w,h)`（上限 0.85）；分级：拍立得框 180 > 彩旗 160 > 彩虹 150 > 胶带横条 140 > 气球 140（装饰主角放大多点）> 中件 110~130 > 叶子/太阳 80~90 > 图标点缀 56~64 > 音符 56（最小点缀接近面板预览，用户实测「拖到画布明显变大太多」+「气球放大多点、音符小点，对比着看哪个配页面更佳」）。**预置模板补结尾页**——`tplEnding`：the end 大标题 + thanks for flipping through 副题 + 单照片槽（524×460 居中微倾）+ SEE YOU NEXT TIME 徽章 + date/蓝色胶带收尾，与封面呼应；TEMPLATES 第 7 项（Ending/结尾页）+ MINI_ENDING 缩略图；探针验证应用（1 槽 2 胶带 3 文字）
- **2026-12-19 四轮（用户点名）**：**左栏素材区限行滚动**——photo-lib 3 行（274→204px，64px 格×3+gap×2）、tpl-grid 2 行（223px，按钮实测 105px 高，2 行 218 完整、3 行 331 裁走）、bg-grid 2 行（112px 既有）；探针实测行高防裁半行。**聚光灯新手引导体系 `coachShow`**（用户裁决：晃一下太快看不见，要浮层遮罩式；后续用户裁决推广到全部隐藏交互）——全屏蒙版 + 目标区挖洞高亮（box-shadow 9999px 扩散挖洞，coach-breathe 呼吸勾边）+ 文案气泡（洞左侧垂直居中）；点击蒙版/ESC 才算学会（**此刻才记账** `shibook:coached:*`，没点过下次再弹）。覆盖 5 处「不做动作就发现不了」：photos（首次上传→照片库玩法）、crop（首次选中槽内照片→拖动调裁切/⌘移动/双击换图，洞=画布上照片本体）、textEdit（首次加文字→双击改写，洞=文字本体）、motion（首次选中贴纸→微动行）、bold（首次选中文字→加粗按钮）；常驻按钮（排布/导出/存模板/底纹）与 hover 态（页签拖动）不弹——底部提示栏与点击后弹窗已覆盖。**两个实锤坑**：① 画布对象洞定位——`.paper-wrap` 布局宽本身已是 z 补偿值，rect 再乘自身 transform 得 z² 假象（实锤 wrapRect 416 vs canvas 视觉 603），基准必须用无 transform 的 `.paper-fit`（rect=874×z）；② 照片入槽 animatePlace 动画中间态 getBoundingRect 是过渡位置——`coachShowWhenStill` 等 placeAnims 归零再定位，另加显示期 200ms 周期重定位兜底布局漂移。**冒烟坑**：引导蒙版会截获 Playwright 物理点击（evaluate 合成点击不受影响）——motion/bold/textEdit 主流程预置记账、5.5155 清账重测；photos/crop 第 2 节真实触发+断言+点击关。顺手修 5.516 float 断言 flaky（单窗采样撞相位 → 8×150ms 极差）
- **2026-12-19 七轮（用户实测反馈）**：**① 拍立得堆叠 fallback 重设计**——大槽页（cover 700×700 槽避让半径覆盖全页、3 槽页纵向间距 340 < 避让直径 333+）散放物理无独立空位，findFreeSpot 两层全 null 必走 fallback；重设计：基准 = 最后一张散放照片（堆叠连续性），无散放用页中心照片/页中心（视线焦点），四正方向候选 + 分离系数 `k = max(w/(bw+w), h/(bh+h)) + 0.18`——新照片中心必落基准照片外（叠一角 ~45-60% 拍立得美学）；**三轮教训实锤**：旧 fallback 贴右下外 18% 每张往角落滑（用户吐槽「默认在右下角」）→ 改页中心微偏 ±8% 整张盖住底层照片、物理点击被顶层截获（smoke 2.7 双击换图 waitForFunction 挂点实锤）→ 分离几何才闭环；斜向连续角度在 40° 附近两轴偏移同时缩水仍盖中心，故用四正方向 + 方向候选择优（页缘钳制后仍盖中心换下一方向）。**② 自动排布单页模板匹配**——planPages onlyPage 硬编码 `BOOK_PLAN[页号%4]`（3 照片页在页号 0 被重排成 1 槽封面，用户实测）；修 = 按当前页照片数选 cap（[1,2,3,4] 最小 ≥n，绝不丢照片）+ tplByCap {1:cover, 2:polaroid, 3:timeline, 4:collage}，当前页照片优先保留、不足从 orderedPhotos（未用优先）补、photoIds 超槽数时超出部分自然散放。**③ favicon v2 手绘账本**（用户点名「更符合手绘账本感觉」）——红棕底 + rotate(-5°) 手绘不规则白页 + 螺旋装订圈 ×3 + 手写线 ×2 + 手绘红心 + 半透明胶带（v1 太阳涂鸦被评像齿轮）。冒烟 49 项全过
- **2026-12-19 六轮（用户实测反馈，四件套）**：**① 照片点击落点中心锚定**——散放候选点从 5 个写死偏角（撞到顺延跳右下角）改为 `findFreeSpot`：首选页正中，被占从中心 120px 网格扩散找最近空位（避让 photo/slot/card/text），全占走拍立得叠放 fallback；**PAGE_H=1240 实锤**（A5 竖版 874×1240，中心 (437,620)——调试时误当 1200 差点误判）。**② 文字拖放 + 点击落点**——6 个文字按钮 draggable（`application/x-pageful-text` MIME，与贴纸/库照片同语法），drop 落松手点钳制页缘；addText(kind, at) 点击落点三层退化：全避让 findFreeSpot → 只避 text（大槽页面允许压槽，手帐叠贴美学）→ 贴最后文字下方堆叠——修「5 种文字全落正中叠罗汉」实锤（timeline 3×430 槽页面上 420 照片/300 文字避让阈值横向锁死全页 → 首版 findFreeSpot 必返 null → 叠罗汉未修掉，二层退化后 date 落 note 下方 120px）。**③ 字体重排 + 引导合并**——浅色/加粗按钮从「选中对象」区（与置顶置底层级操作混排）挪到字体选择行下面包 `#text-style-group`，首次选中文字引导洞圈整组一次讲完「换字体/调深浅/加粗」（记账 key 保持 bold，老用户不被重弹打扰）；coachBold 文案更新。**④ 设置弹窗改版**——加宽 340→460（`max-width: calc(100vw-32px)` 防手机溢出）、三分 tab（通用/AI 自动标注/使用说明 `.set-tab` 红棕 active）、新增使用说明 tab 汇总 6 条隐藏交互（照片/裁切/文字/贴纸/页签/引导机制）+「重看新手引导」按钮（清 `shibook:coached:*` 全部记账，产品化之前给用户的控制台命令）；设置按钮图标 15→20px。**⑤ coachPlace {mod} 手误修复**——⌘ 打成 ⌥（用户实测「是 Cmd 不是 Option」），全量 grep 无残留。探针批次五 9 断言 + 冒烟 49 项全过
- **2026-12-19 五轮（用户实测反馈）**：**photos 引导气泡跑出屏幕实锤**——气泡固定贴洞左侧（`right = innerWidth - r.left + 12`），照片库在左栏（r.left≈6）时气泡定位到视口左外，用户看到蒙版却「没任何说明」（980 宽窄窗口截图实锤）；修 `coachPlace` 翻转分支：`r.left >= 260` 保持贴洞左侧垂直居中，否则翻到洞下方左对齐（`top=r.bottom+12`、`left` 钳制 `max(8, min(r.left-8, innerWidth-236))`、`transform=none` 覆盖 CSS translateY(-50%)）——两分支四属性全显式设置，防 200ms 周期重定位时上次形态残留。**favicon 换迷你拍立得**（用户点名「搞个更适合定位的」）——SVG data URL：红棕品牌底 #b0544a rx8 + 白拍立得框微旋 -6° + 日落渐变照片区 + 太阳点 + 半透明胶带，16px 可辨识；data URL 坑：SVG 内 `url(#s)` 引用必须单次 encodeURIComponent 成 `url(%23s)`，双重编码 %2523 破渐变。探针 980×720 复刻用户窗口：tip 视口内 + 截图目视；冒烟 49 项全过
- **2026-12-19 交互升级批次**：**贴纸拖放**（与库照片同语法 `application/x-pageful-sticker`，drop 落点即贴 + `dragKind` 分流 footer 提示「松手把贴纸贴在落点」；button 可拖、img 自身 draggable=false 防抢事件）；**贴纸尺寸归一**（`stickerFit = min(0.85, 120/max(w,h))`——面板 ~240px vs 画布 874px 视觉比 ~3.6:1，画布上最大边 120px 与预览观感对齐，旧 0.85 让胶带 272px 占页宽 31%）；**微动系统**（选中贴纸出四档按钮：无/浮动/摇摆/呼吸——float top ±4px、sway angle ±2.5°、glow shadow.blur 呼吸 3~10；30fps 节流 rAF，无微动对象时零重绘；`motion` 进 EXTRA_PROPS 序列化；`__mBase` 基准惰性建立 + object:modified 重记（拖动后不归位跳回））；**文字加粗 toggle**（btn-bold 与 btn-ink 并排，fontWeight 400↔700，≥600 视为粗；手写字体多只有 400 档、600/700 由浏览器合成加粗——「中文默认看着粗」实为笔画粗 + title/date/highlight 预设字重）；**默认字号降档**（title 88/note 44/date 38/quote 36/highlight 40/checklist 38——用户反馈中文字体视觉比英文明显大，靠降字号而非缩字重）；**自定义模板（脱敏版式，用户防泄密裁决）**：「存为模板」入口 → `sanitizeTplJSON`：照片按几何转空槽虚线框（复用 slotPlaceholdersFrom 换算、slotIndex 沿用槽内照片原有编号、散放照片从 max+1 起编）+ 文字按字号分档泛化（≥70→BIG TITLE / ≥44→write something… / 其余→note here）+ 缩略图走离屏 StaticCanvas 渲染脱敏 JSON——json/缩略图/localStorage 均不携带真实照片与文字；应用走 restoreState 全量回放（槽位可正常点填，与内置模板同心智）；模板卡 hover ✕ 删除带确认层；**undo×微动实锤坑**：`pushHistoryNow` 触发后不清 `histTimer`（僵尸 id）→ `undo` 的 `flushHistory` 误判有挂起操作补推快照，微动每帧改 top 让快照字符串永远「不同」→ 查重失效、撤销栈堆满微动中间态，undo pop 掉微动态快照、恢复的仍是含贴纸的快照（表现：贴纸怎么都撤不掉）。修三处：pushHistoryNow 开头清 timer；`snapshotJSON()` 统一 4 处 toObject 调用点（微动对象归位 `__mBase` 基准再序列化，glow 只动 blur 不归位）；setMotion 切换前先归位再改（别把偏移定格成新基准）

## 验证

- `node scripts/smoke.mjs`（Playwright headless）**48/48 PASS**（套件防抖：Google Fonts CDN 偶发 `ERR_CONNECTION_CLOSED` 按设计被 init 字体竞速容忍——进**警告桶**打印不判失败；`page.goto` 不等 `networkidle`——CDN 抖动时连接悬挂重试会让它 30s 超时，改 `domcontentloaded` + 既有 waitForFunction）：模板渲染、**库空点槽直接弹文件框**、上传只进库、缩略图入槽、**贴纸拖放落点+逐贴纸 px 尺寸**、微动（float/glow 双属性采样）、文字加粗 toggle、**自定义模板脱敏（type 宽松甄别+隐私串全文级检查+中文占位断言）**、换页、**点槽分流（库有图不弹框+槽高亮待填+库图点击填槽）**、拖放入槽、**拖库缩略图/拖文件到无槽处落松手点自由散放**、**槽内照片拖动调裁切+⌘移动整张+选中提示显隐**、换模板确认（取消/重做含**照片复用+已删库照片跳过**）、撤销重做（**动画时序修复后全绿**）、持久化恢复、Settings、单一导出入口、深浅按钮禁用态、字体 swatch（EN 3+ZH 4）、贴纸 36、库照片删除（副本保留）、**新建空白页**、页签 ✕ 删除+键平移、**共用确认弹层无文案残留**、自动排布（范围弹窗+整本路径+**落位回归用精确旋转 AABB**——`sin(θ)·max(w,h)/2` 近似对宽文字高估竖向伸展，随机倾角下间歇误报擦边）、恢复回归、整本 PDF、中文 i18n
- 3D 书探针：hover 气泡浮出/收起、书打开（leaves×2 全 img）、翻页指示 2/5、翻回、ESC 关书全过；线上 pageful.onemac.fun 真浏览器冒烟（含全 fallback 快照路径）通过
- 音效 headless 探针（AudioBufferSource start/stop hook + **buffer.duration 匹配**——采样率随系统设备波动，长度映射会整批 miss）：8 条 sfx 全响、拖动 slide loop 起/停、打字逐键短划（150ms 间隔）、页签/贴纸回归
- 排布探针：**单页排布选未用照片**、其他页存档不动、整本 ordered 序与 BOOK_PLAN 分配精确吻合
- 音效链路 headless 验证：四种 sfx（0.84/1.07/1.71/1.04s）AudioBufferSource 全部实际播放、mp3 无 404
- 视觉复核（headless 截图）：深色照片上浅色手写楷书清晰可读、页签/缩略图 hover ✕ 正常浮出、文字按钮 icon 渲染干净
- 双击文字页面跳空已修；自动排布 NaN 存档崩溃已修（`img.setCoords()`）
- 整本 PDF 人工复核通过；导出 PNG 干净

## 已知限制（MVP 接受）

- localStorage ~5MB 上限（照片多时提示删减；high 档在 IndexedDB 不受限）
- 无移动端编辑、无账号/云同步
- AI 增强依赖用户自带 KEY（BYOK），无代理服务端
- 支付/打印履约未接：Stripe 链接与 Gelato/Lulu 对接是付费墙后的下一步
- ~~目录名旧代号~~ 已改名 `pageful`（2026-12-16，git mv 保 rename 历史；package.json name / 水印文案 / PDF 文件名同步；**localStorage 键 `shibook:*` 与 IndexedDB `shibook`、调试口 `window.__shibook` 保留不改**——改了丢存量用户存档且破坏探针）

## 下一步候选

1. 真实用户冒烟：找 3–5 个目标用户（海外 scrapbook 社区/Pinterest）跑一遍完整流程
2. Stripe 支付链接 + 去水印闭环
3. CSS 3D 翻页预览（双页对开 + 页面快照纹理 + 局部放大）——惊喜展示向，利于社媒传播，排在付费闭环后
4. AI 生成精致贴纸素材包（付费 API，需用户确认）
5. 打印履约 API 对接（Gelato/Lulu，$49 硬壳册档位）

## 本地运行

```bash
cd ~/Workspace/Creation/pageful && npm run dev    # 开发
npm run build && python3 -m http.server 4176 -d dist   # 产物预览
node scripts/smoke.mjs                        # 冒烟（需 8788 端口 + /tmp/shibook-test-imgs）
```

**用户实测入口**：用户平时从 Personal OS 的本地运行入口启动本项目（独立端口，伺服同一份 `dist/`）——冒烟口 8788/4176 只是验证用。调试「用户说功能不对」先确认两点：用户跑的哪个入口、`dist/` 是否 `npm run build` 过（2026-12-19 槽内照片调裁切实锤：实现前用户测不到不是端口问题，是旧产物）。

## 发布（2026-12-19 收编）

- **部署形态**：独立 Worker path route（`wrangler.jsonc` routes `onemac.fun/tools/pageful*`，比主站 custom_domain 更具体的 pattern 接管；迭代只 deploy 本目录，不动 onemac 生产 worker）；`pageful.onemac.fun` 仅 301 保链；vite base 让产物落 `dist/tools/pageful/`。上线动作 `npx wrangler deploy`（本目录）
- **one-mac 收编**：`sync-sites.sh pageful`（构建产物型：build → rsync `dist/tools/pageful/` 内层 → `public/tools/pageful/`——Vite base 前缀必须剥掉，整层 rsync 会双层嵌套）+ works 卡片（工具间，`repo` 链 GitHub）+ 中英档案页（works-en）+ sitemap 补录 + llms.txt 工具类条目；one-mac push 后 CF 自动构建
- **GitHub**：JerryBobAI/pageful 公开仓库；README 含截图（docs/screenshot.png）+ 线上/档案页互链；工具页 index.html 带 meta/OG/canonical/jsonld（canonical 指 onemac.fun/tools/pageful/）
