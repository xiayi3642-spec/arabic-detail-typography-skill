# 阿语文字排版 · 团队版

线上地址：https://hacoo-arabic-typography.pages.dev

2026-12-10 已通过 Wrangler CLI 更新现有项目的 main 生产环境。真实 API Key 只保存在 Cloudflare 服务端，HTML 和上传包不含 Key。使用者不需要个人 Key 或团队口令。

## 最新更新（2026-12-11）

- 已通过 CLI 更新生产版，移除普通卡片和参数表的下载按钮，保留右上角复制图片。
- 48 项自动测试通过；正式域名 HTML 与本地构建一致，本次没有重新调用付费模型或进行浏览器剪贴板验收。

## 这次修复

- 页面改为从维护中的 `../../.codex/skills/arabic-detail-typography/layout-showcase.html` 构建，不再使用旧演示版。
- 移除每张卡片的“字体 · 跟随全套”，保留顶部整套字体选择与上传。
- 复制图片沿用当前 Skill 的 XMLSerializer 渲染与异步 ClipboardItem；加上超时、透明图检查和失败后恢复按钮。
- 按最新要求移除普通文字卡与参数表的“下载透明 PNG”按钮，保留右上角复制图片；剪贴板不可用时提示浏览器支持或权限问题。
- 补回位于末尾的产品参数表：中文参数可编辑，一键翻译同步阿语与上方文案；支持增删行、左右底色、文字颜色和整套字体。
- 参数表按已确认资料生成，不用演示商品的参数补空缺；仅尺寸资料不会默认补表。
- 修复结构化中阿文案粘贴后的中文主标题、副标题和首图卖点显示。
- 保留“文案”简短标签、独立图标色、单重点词/两参数例外规则、自动图标匹配、保存 HTML。

**已有旧草稿不会自动推断补出参数表。** 要从原始资料重新生成，且资料里应包含明确的材质、数量等参数或“产品参数表”要求。重新生成会替换当前生成卡片，建议先保存 HTML 备份。

## 更新线上

在本目录执行：

```sh
sh deploy-cloudflare.sh
```

脚本先构建、运行自动测试，再通过 Wrangler 更新 `hacoo-arabic-typography` 项目的 `main`。沿用已登录的 Cloudflare 账号，不改写生产环境 Secret 或普通变量。若本机登录失效，需重新完成 Wrangler 登录授权。无需每次手动传 ZIP。

## 文件

- `site/index.html`：约 1 MB，自带字体和同域 API 客户端。
- `site/_worker.js`：独立 Cloudflare Pages Worker，豆包识别/翻译、参数表翻译、图标检索。
- `site/_routes.json`、`site/_headers`：路由和响应头。
- `Cloudflare-上传包.zip`：备用控制台上传包，仅四个 site 文件，不含本机配置。
- `build-team-page.py`：可重复构建脚本；源文件 SHA 记录在 `source-version.txt`。
- `server/spec-table.*`：参数表界面、存储和导出实现。
- `server/spec-api.mjs`：参数表翻译及输入/输出校验。
- `tests/*.test.mjs`：自动测试，不调用真实模型。
- `tests/release-check.mjs`：手动线上检查，会调用真实豆包并消耗正常额度。
- `release-verification.json`：最近一次线上检查记录。
- `backup/pre-skill-sync/`：本次迁移前的页面/Worker/构建脚本备份。

本目录不是 Git 仓库；CLI 部署不等于 Git 提交或推送。

## 本机预览与测试

```sh
python3 build-team-page.py
node --test tests/*.test.mjs
TEAM_PREVIEW_PORT=8773 node preview.mjs
```

访问 `http://127.0.0.1:8773/`。预览服务只绑定回环地址，在内存读取 `../../arabic-typography-ai.local.json`，不会把 Key 打包。修改 Worker 后需重启预览服务。

## 生产环境配置（已保留原有值）

| 名称 | 类型 | 用途 |
| --- | --- | --- |
| `DOUBAO_API_KEY` | Secret | 服务端请求豆包 |
| `PUBLIC_ACCESS` | 普通变量 | `true` 表示免口令访问 |
| `DOUBAO_MODEL` | 普通变量，可选 | 使用账号可用模型；Worker 有默认值 |

免口令意味着持链接者可消耗 API 额度。已有输入校验、请求体大小限制、同源检查和尽力限流，但不是跨区域硬额度；模型平台仍应配置合适的预算限制。

## 功能与边界

- API：`GET /health`；`POST /api/extract-copy`、`/api/translate-copy`、`/api/translate-spec`、`/api/match-icons`。
- 草稿、配色、字体存在当前浏览器，不是云端多人协同；用“保存与载入 → 保存当前 HTML”交接。
- 自动图标流程复用 Skill 的候选筛选、SVG 校验和透明 PNG 渲染；Lucide 真实图标数据随 Worker 部署，不再依赖运行时 Iconify 请求。无合适结果保留占位。
- 普通卡片导出 2000×2000 透明 PNG；参数表导出宽 2400px、自适应高度，表格单元格保留设置的底色。
- AI 只辅助整理和翻译；商品参数和阿语仍需人工审核。

## 验证记录（2026-12-10）

- 48 项自动测试通过：输入/会话/公开访问、翻译契约、图标安全、重点词规则、JS 语法、中文解析与参数表恢复等。
- 本机真实豆包测试：参数表翻译、整套文案提取与末尾参数表返回通过。
- CLI 返回部署成功；正式域名 HTML 与本次本地构建逐字一致，健康接口显示已配置 AI/翻译。
- 正式域名真实豆包检查：参数翻译通过，文案提取返回 4 行产品参数表。
- HTML 与 ZIP 均通过“不包含当前真实 API Key”检查。
- 本轮浏览器交互测试受 Chrome 扩展界面阻挡，未完成新版真实剪贴板/下载及参数表视觉验收；不能把代码和接口测试等同于真实点击验证。既有浏览器草稿需要刷新页面后再用新版。

官方参考：
- https://developers.cloudflare.com/pages/get-started/direct-upload/
- https://developers.cloudflare.com/pages/functions/advanced-mode/
- https://developers.cloudflare.com/pages/functions/bindings/#secrets

## 2026-12-11 成稿与图标修复

- 完整双语主副标题 Markdown 表格直接解析，保留原文，不调用文案模型扩写。
- 明确主副标题的成稿未写卖点时，前后端均保持卖点为空，隐藏空编辑区和图标槽；原始商品资料整理逻辑不变。
- 中文编辑与翻译更新原 Markdown 表格行，不重复追加模块；不自动改写既有草稿，更新后用原文重新生成。
- `server/vendor/lucide.json` 来自 Iconify 官方 icon-sets 仓库的 Lucide 数据，ISC 许可；许可证随每个匹配资产返回。仅对经过校验的真实候选进行 AI 选择。
- 63 项自动测试通过，含全部捆绑 SVG 安全校验、成稿不增卖点、空卖点翻译、已有参数表与重点词回归。
- 本机浏览器验证：六图表格原文保留、卖点隐藏、有明确卖点时 PNG 图标加载完成、中文修改/翻译回写表格。未重测剪贴板复制。

## 2026-12-11 头图卖点规则修正

- 只有第一张头图提炼并显示 3 个有原文依据的卖点，其余图不显示卖点和图标槽。
- 主副标题成稿保持原文；头图未单列卖点时，从整套已确认文案提炼，不再跳过 AI。
- 已给出的头图中阿三项卖点原样保留；事实不足时不编造。
- `skill-source/` 是构建需要的可复现源码快照，不包含本机服务密钥。
- 本段修正规则取代上节“所有成稿不补卖点”的说明。
