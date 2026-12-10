# Iconify 透明线性图标

默认采用 **方案一：Iconify API 的 Lucide 标准图标**。同组统一细线圆形外圈、圆角端点、无背景无投影。图片只是风格参考，不构成商品功效证据。不要手写复杂 path，不用生图模型代替检索。

## 主路径：由当前代理直接填入

1. 先从已确认文案提炼各卖点的视觉意象，填写模块 `icon_queries`（英文1–2词），与 `selling_points` 按位置对应。不要把可收纳当作可折叠，不用叶子暗示未经确认的环保或天然。
2. 在 Skill 根目录执行（所有输入/输出使用绝对路径）：
   ```sh
   node scripts/iconify-icons.mjs search /absolute/copy.json --out /absolute/candidates.json
   ```
   输入为 `{ "modules": [...] }`，支持文案 schema 的 snake_case，或维护页的 `labels/iconQueries`。实际调用 `https://api.iconify.design/search`，参数为 `query`、`prefixes=lucide`、`limit`，注意是 **prefixes**。
3. 阅读每个 slot 的实际候选，结合 label 和事实选一个准确图标；不确定则空字符串。必要时换英文查询再搜，查看候选 SVG 形状，不声称候选必定适合。
   ```json
   {"selections":[{"slot":"0:0","id":"lucide:shopping-bag"},{"slot":"0:1","id":""}]}
   ```
4. 拉取、验证 SVG，生成 384×384 真实 RGBA PNG 并内嵌到模块：
   ```sh
   node scripts/iconify-icons.mjs resolve /absolute/copy.json --candidates /absolute/candidates.json --selections /absolute/selections.json --out /absolute/filled.json
   node scripts/iconify-icons.mjs embed /absolute/filled.json --html /absolute/product/layout-showcase.html --out /absolute/product/layout-showcase.html
   ```
   `embed` 写入不可执行的 JSON 数据，页面直接载入。可覆盖产品维护页，但必须使用本产品原页作 `--html`，保留其参数表、配色、中文等，不拿通用页覆盖。只在计划版本改变时初始化，之后刷新优先保留手动编辑；独立 HTML 存档保留版本及修改。
5. PNG 存在 `icon_assets`（维护页映射成 `iconAssets`）；每项包含 `id/status/png/source/license/licenseText/licenseUrl/retrievedAt/query`。`icon_keys` 是最终实际选择的完整 `lucide:...` ID，而不是猜测键。PNG 与数据一起保存，打开/复制不依赖在线 CDN。sharp 定位失败时查找现有安装并设置 `ARABIC_TYPOGRAPHY_SHARP`，不要默默安装依赖。

## 隐藏输入框兜底

输入框默认收起、不推荐。通过本地 `ai-copy-server.mjs` 打开；用户提交后：文案 API 提取英文查询 → 服务真实搜索 → 同一个配置的 AI 仅从实际候选选择 → 服务校验 ID 属于该 slot 的候选，再拉 SVG/栅格化。模型不返回 SVG 或 base64，不假装拥有联网搜索工具。接口密钥仅在本地配置，不能暴露到页面或静态文件。

## 没找到就保留占位

- 查询无结果、语义不符、模型选了库外 ID、API 不可用或图标下载/验证失败，都返回 `status: placeholder`，按原位置显示“圆圈＋叉叉”。文字仍正常生成；不挪槽、不删标签、不用不相关图标凑数。
- 直接编辑某个卖点标签会清除该位置旧图标并显示占位，避免旧图暗示新含义。重新选择后再填入；仅改色不清除图标。
- 旧版显式保存的本地 PNG 只为兼容保留，不再作为新文案的自动语义兜底。`build-line-icons.mjs` 是历史脚本，新流程不调用。

## 样式与安全

SVG 只从固定 Iconify 主机拉取，限定 Lucide ID，拒绝脚本、链接、外部图片、CSS、实体和不支持的元素属性。原24×24图标放在48×48画布中央，外圈半径21，统一1.5线宽，384像素透明 PNG；按卡片点缀色 source-in 着色，文字标签不画入 PNG。保留每项 Lucide ISC 来源元数据；发布素材时应保留完整许可声明，可参考官方 LICENSE，不宣称无版权要求。

## 验证

检查角落和空白 alpha=0、线条清晰、预览/改色/透明图复制一致。验证未知ID、空匹配、断网降级、标签改写、两种字体、刷新和独立 HTML 存档。不能只看成功提示。通用静态渲染器 `pages[].icons[]` 接受 `{label, asset: icon_assets[index]}`；未提供解析后的 PNG 时显示圈叉占位，不再手绘默认卖点图。
