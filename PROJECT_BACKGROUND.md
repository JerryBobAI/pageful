# 拾页 Shibook — 项目背景

手帐风相册编辑器（scrapbook memory book editor）。MVP 阶段。

## 想法来源

小红书「晴叙」类账号：手工拼贴的相册手帐（牛皮纸底、和纸胶带、时光轴、手写批注）获得 499 赞等强反馈。用户问是否可以做成工具生意：提供素材和模板，生成电子版手帐，打印版加一档价格。

## 决策记录（备选 → 选择 → 为什么）

### 市场选择：出海优先 vs 国内小红书（2026-12-15）
- 备选：国内先做（用户有小红书内容直觉）
- 选择：**出海优先，英文默认 UI，`?lang=zh` 留中文**
- 为什么：ARPU 3–5 倍（Zinnia $34.99/年 vs 念念 ¥98/年；Chatbooks $26–40/册 vs 国内 ¥39–99 价格战）；Stripe/Paddle 个人收款顺，国内个人收款难；海外打印履约有白标 API（Gelato/Lulu），国内要人肉淘宝对接；Pinterest/Etsy 分发渠道成熟（digital scrapbook 常青品类）；国内 2026 年个人开发者已扎堆上架同类（Artino/Flipin/Flip Zine），海外同赛道还没被个人开发者卷。
- 短板（接受）：用户对海外内容渠道（Pinterest/IG/TikTok）不如小红书熟，需要学。

### 产品形态：网页编辑器 vs App
- 备选：iPad App（Zinnia 路线）、小程序
- 选择：桌面 web 编辑器，无账号、无后端
- 为什么：用户技术栈吻合（web 是其主场）；照片不上传服务器是隐私卖点（Flip Zine 同款卖点）；MVP 零履约成本。

### 竞品结论（2026-12-15 调研）
- 效率网格流（Chatbooks/糖水/拾柒「一键成书」）与手作质感流（念念/时光手帐）之间有空白：**复古手帐质感 × 自由编辑器 × 打印履约**，国内外都没有玩家占位。
- 范式：草稿先行（拾柒双模式/Mixbook Story Mode/Shutterfly AI autofill），用户微调。模板+自动排版是留存关键，不要空白画布起步。
- 内容运营是订阅护城河（Zinnia 月更素材包）。
- 命名产品线比报尺寸高级（TinTint：文库本/写真本/映画本）。
- 效率指标做营销（Chatbooks「14 分钟做完一本」）。

### MVP 范围
- 做：照片上传/拖拽缩放旋转、程序化贴纸胶带（SVG）、手写体文字、3 模板+自动入槽、300DPI 导出（免费带水印 / $9.9 去水印）、localStorage+IndexedDB、4 页上限
- 不做：账号、云同步、支付（Stripe 链接占位）、打印 API、AI 排版、移动端编辑
- 已知限制：localStorage ~5MB 上限，照片多时会提示删减；undo/redo 未做

### 素材美术方向
国产复古文具风（牛皮纸、硫酸纸、老邮票、复古胶带）——竞品全是软萌贴纸风（念念/Zinnia planner 风）或杂志风（Artino/Flipin），无人做这个方向。AI 生成精致素材属付费 API，等用户确认再启动。

### 部署位置：主站工具区路径 vs 产品子域（2026-12-16）
- 备选：`pageful.onemac.fun` 独立子域（初版部署形态，未入档未问过用户）→ 主站工具区 `onemac.fun/tools/pageful/`
- 选择：主域工具区路径。用户裁决**子域是 landing 专属**（reprompt/wonderpage/wordbeat 模式），工具归 one-mac `/tools/` 区（与 mrr-peek、will-ai-take-my-job 同区）
- 为什么走独立 worker path route 而不是收进 one-mac 仓库 public/tools/：pageful 是独立仓库独立迭代（改一行就重发，无需动 onemac 生产 worker）；CF zones 里更具体的 pattern 接管，URL 语义与主站工具区完全一致
- 配套：vite base+产物落 `dist/tools/pageful/`（ASSETS 键=请求路径；剥前缀方案会让资产全被 SPA fallback 吃掉）；旧子域 301 保链；本地预览弃 http.server 改 `wrangler dev`（无 rewrite 伺服不了子路径）

## 调研素材
- 竞品截图对照表：`~/Workspace/Idea/shouzhang-competitor-pics/competitor-contact-sheet.jpg`
