# 豆包翻译配置

“一键翻译并同步”与“智能识别并生成”共用现有豆包 Chat Completions 兼容接口和服务端配置，不需要 Microsoft 或 DeepL 账号。翻译按豆包账户的现有模型用量计费，不代表免费。

## 配置与启动

服务从 Skill 目录向上查找 `arabic-typography-ai.local.json`（最多 7 层，最近的一份优先），或使用 `ARABIC_TYPOGRAPHY_AI_CONFIG` 指定本机文件。配置示例：

```json
{
  "provider": "doubao",
  "baseUrl": "https://ark.cn-beijing.volces.com/api/v3",
  "model": "你的模型 ID",
  "apiKey": "仅在本机填入密钥"
}
```

配置文件每次请求重新读取。密钥只由本地 Node 服务读取，不写入 HTML、导出的 PNG 或 Git。旧的 `arabic-typography-translation.local.json` 和 Azure 环境变量不再用于翻译。

运行 `start-ai-layout.command`，用启动器给出的 HTTP 地址打开页面。直接打开 HTML 仍可编辑保存，调用模型需要本地服务。修改后重启旧服务；启动器通过服务协议版本判断是否可复用已有进程。

## 请求与同步

`POST /api/translate-copy` 接收 `zh_audit` 中的中文主标题、副标题和最多 3 条卖点，以 JSON 资料交给豆包。单字段最多 3000 字，空副标题保持空数组。输出结构为 `title`、`subtitle`、`selling_points` 三个阿语数组，数量和顺序逐一验证；拒绝缺字段、中文残留和卖点数量变化。

翻译请求总时限 60 秒；仅在接口明确拒绝 JSON Schema 格式时降级为 JSON Object/普通 JSON 输出，使用同一个模型与密钥。认证、限流、超时或内容不完整时返回错误，不覆盖中文草稿与旧阿语，也不切换其他供应商。成功后同时更新双字体预览和上方中阿文案；阿语仍待语言审核。

成功模块缓存在内存中，最长 24 小时、最多 500 项；失败不缓存。重启或配置变更后重新调用模型，不向磁盘保存缓存。
