# 微软翻译配置

“一键翻译并同步”通过本地 Node 服务调用 Microsoft Azure Translator 文本翻译 v3：简体中文 `zh-Hans` → 现代标准阿语 `ar`。主标题、副标题、首图卖点逐项批量翻译；空副标题保留为空。消费者文案仍需阿语语言审核。

## 开通与配置

1. 登录 https://portal.azure.com/，准备可用的 Azure 订阅。
2. 创建 **Translator** 资源，选择 **F0** 定价层；不要把账户试用金或其他计费层当成 F0。能否创建以当前账户、订阅和区域实际显示为准。
3. 打开资源的「密钥和终结点」，在本机配置 `apiKey`（Key 1 或 Key 2 任意一个）和 `region`（资源区域，例如 `eastus`）。全球资源可将 region 留空或填 `global`。
4. 本项目共享配置位于 `商详/arabic-typography-translation.local.json`，与用于文案提炼的 `arabic-typography-ai.local.json` 分开。不要把密钥贴到聊天、HTML、前端 JS 或提交到仓库。

```json
{
  "provider": "azure",
  "apiKey": "在本机填入微软资源密钥",
  "region": "在本机填入资源区域"
}
```

也可使用服务端环境变量 `AZURE_TRANSLATOR_KEY`、`AZURE_TRANSLATOR_REGION`。环境变量优先于文件；`ARABIC_TYPOGRAPHY_TRANSLATION_CONFIG` 可指定配置文件绝对路径。未指定时，从服务所在目录向上查找同名配置（最多 7 层，最近的一份优先）。独立拷贝 skill 时，可复制 `translation-config.example.json` 为同名本地配置再填写。环境变量变更需重启服务；文件配置每次翻译请求重新读取。

## 运行与失败边界

通过 `start-ai-layout.command` 启动本地 HTTP 服务。`POST /api/translate-copy` 的前后端协议保持不变，中文编辑和双字体版本同步逻辑保持原实现。

- 密钥只由服务端读取，请求发往微软官方固定 HTTPS 地址；不会进入导出的 HTML。
- 重复文案按原文去重，成功译文暂存在进程内，最长 24 小时、最多 500 条；重启清空，不向磁盘写入缓存。
- 缺配置、401/403、429、超时、译文数量错误或未返回阿语时明确报错，保留中文草稿和旧阿语。不重试到其他计费服务。
- 403/429 可能涉及访问权限、限流或配额；本工具不将它们一律诊断为免费额度用尽，也不单独统计整个 Azure 订阅的累计字符量。配额和资源计费层在 Azure 后台核对。
- 这个本地服务监听 `127.0.0.1`。上线需另行设计登录鉴权、用户限额和服务端密钥管理，不能把 local.json 打包到静态站点。

官方参考：

- 创建资源：https://learn.microsoft.com/en-us/azure/ai-services/translator/create-translator-resource
- Translate v3：https://learn.microsoft.com/en-us/azure/ai-services/translator/text-translation/reference/v3/translate
- 定价：https://azure.microsoft.com/en-us/pricing/details/translator/
