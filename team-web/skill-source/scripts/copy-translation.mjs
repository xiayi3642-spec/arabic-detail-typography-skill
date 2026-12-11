import { translateAzureTexts } from './azure-translator.mjs';

export function translationSource(payload) {
  const source = payload?.zh_audit;
  if (!source || typeof source.title !== 'string' || !source.title.trim() || typeof source.subtitle !== 'string' || !Array.isArray(source.selling_points) || source.selling_points.length > 3 || source.selling_points.some(v => typeof v !== 'string' || !v.trim())) throw new Error('请填写中文主标题；卖点每行一项，最多 3 项');
  if ([source.title, source.subtitle, ...source.selling_points].some(v => v.length > 3000)) throw new Error('单个文案字段不能超过 3000 字');
  return { title: source.title.trim(), subtitle: source.subtitle.trim(), selling_points: source.selling_points.map(v => v.trim()) };
}

// Preserve the frontend contract, field order and empty subtitles.
export async function translateCopy(payload, config, translate = translateAzureTexts) {
  const source = translationSource(payload);
  const texts = [source.title, ...(source.subtitle ? [source.subtitle] : []), ...source.selling_points];
  const values = await translate(texts, config);
  if (!Array.isArray(values) || values.length !== texts.length || values.some(v => typeof v !== 'string' || !v.trim() || !/[\u0600-\u06ff]/.test(v) || /[\u3400-\u9fff]/.test(v))) throw new Error('翻译结果缺少字段或卖点数量不一致，原文未覆盖，请重试');
  let index = 0;
  return { title: [values[index++].trim()], subtitle: source.subtitle ? [values[index++].trim()] : [], selling_points: values.slice(index).map(v => v.trim()) };
}
