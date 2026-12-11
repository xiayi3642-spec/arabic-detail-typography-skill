// Server-only Microsoft Translator adapter. Never copy credentials into HTML.
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

const configName = 'arabic-typography-translation.local.json';
const endpoint = 'https://api.cognitive.microsofttranslator.com/translate?api-version=3.0&from=zh-Hans&to=ar&textType=plain';
const setupMessage = '微软翻译尚未配置：请登录 Azure 创建 Translator（F0），在 arabic-typography-translation.local.json 填入 apiKey 和 region，或设置 AZURE_TRANSLATOR_KEY / AZURE_TRANSLATOR_REGION；无需把密钥填到网页';

export async function readTranslationConfig(root, env = process.env) {
  const candidates = [];
  if (env.ARABIC_TYPOGRAPHY_TRANSLATION_CONFIG) candidates.push(resolve(env.ARABIC_TYPOGRAPHY_TRANSLATION_CONFIG));
  else {
    let directory = root;
    for (let depth = 0; depth < 7; depth += 1) {
      candidates.push(join(directory, configName));
      const parent = dirname(directory);
      if (parent === directory) break;
      directory = parent;
    }
  }
  let config = {};
  for (const path of candidates) {
    try { config = JSON.parse(await readFile(path, 'utf8')); break; }
    catch (error) {
      if (error.code === 'ENOENT' && !env.ARABIC_TYPOGRAPHY_TRANSLATION_CONFIG) continue;
      throw new Error(error instanceof SyntaxError ? `${configName} 不是有效 JSON` : `无法读取 ${configName}`);
    }
  }
  if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error(`${configName} 必须是 JSON 对象`);
  return {
    provider: config.provider || 'azure',
    apiKey: env.AZURE_TRANSLATOR_KEY || config.apiKey || '',
    region: env.AZURE_TRANSLATOR_REGION || config.region || '',
  };
}

export function createAzureTranslator(fetchImpl = globalThis.fetch, now = Date.now) {
  // Bounded, in-memory cache: no product copy or credentials written to disk.
  const cache = new Map();
  const ttl = 24 * 60 * 60 * 1000;
  return async (texts, config) => {
    if (config?.provider !== 'azure') throw new Error('当前一键翻译只接受 azure 配置，不会自动改用付费大模型');
    const apiKey = String(config.apiKey || '').trim();
    const region = String(config.region || '').trim();
    if (!apiKey) throw new Error(setupMessage);
    const unique = [...new Set(texts)];
    const translations = new Map();
    for (const text of unique) {
      const item = cache.get(text);
      if (item && item.expires > now()) translations.set(text, item.value);
      else if (item) cache.delete(text);
    }
    const missing = unique.filter(text => !translations.has(text));
    if (missing.length) {
      const headers = { 'content-type': 'application/json; charset=utf-8', 'Ocp-Apim-Subscription-Key': apiKey };
      if (region && region.toLowerCase() !== 'global') headers['Ocp-Apim-Subscription-Region'] = region;
      let response;
      try {
        response = await fetchImpl(endpoint, {
          method: 'POST', headers,
          body: JSON.stringify(missing.map(Text => ({ Text }))),
          signal: AbortSignal.timeout(20000), redirect: 'error',
        });
      } catch (error) {
        throw new Error(error.name === 'TimeoutError' || error.name === 'AbortError' ? '微软翻译请求超时，请稍后重试' : '无法连接微软翻译，请检查网络后重试');
      }
      if (!response.ok) {
        const messages = {
          400: '微软翻译拒绝了请求，请检查文案格式及资源配置',
          401: '微软翻译密钥或区域无效，请核对 Azure「密钥和终结点」',
          403: '微软翻译访问被拒绝，请检查资源状态、区域及配额',
          429: '微软翻译达到请求频率或字符配额限制，请稍后重试或检查 F0 配额；未改用付费接口',
        };
        throw new Error(messages[response.status] || `微软翻译暂时不可用（HTTP ${response.status}），请稍后重试`);
      }
      let result;
      try { result = await response.json(); }
      catch { throw new Error('微软翻译返回格式无效，原文未覆盖'); }
      if (!Array.isArray(result) || result.length !== missing.length) throw new Error('微软翻译返回条目不完整，原文未覆盖');
      // Validate the whole batch before caching anything.
      const values = result.map(item => {
        const value = item?.translations?.find(t => t.to === 'ar')?.text?.trim();
        if (!value || !/[\u0600-\u06ff]/.test(value) || /[\u3400-\u9fff]/.test(value)) throw new Error('微软翻译未返回完整阿语译文，原文未覆盖');
        return value;
      });
      missing.forEach((text, index) => {
        const value = values[index];
        translations.set(text, value);
        cache.delete(text);
        cache.set(text, { value, expires: now() + ttl });
      });
      while (cache.size > 500) cache.delete(cache.keys().next().value);
    }
    return texts.map(text => translations.get(text));
  };
}

export const translateAzureTexts = createAzureTranslator();
