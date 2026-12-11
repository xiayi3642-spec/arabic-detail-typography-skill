import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAzureTranslator, readTranslationConfig } from './azure-translator.mjs';
import { translateCopy } from './copy-translation.mjs';

const config = { provider: 'azure', apiKey: 'fake-test-key', region: 'eastus' };
const source = { zh_audit: { title: '食材晾晒网', subtitle: '5 张装，五色各一张', selling_points: ['透明纱网', '分开晾晒', '易于折叠'] } };
const dictionary = new Map([['食材晾晒网', 'شبكة تجفيف الطعام'], ['5 张装，五色各一张', '٥ قطع بخمسة ألوان'], ['透明纱网', 'شبك شفاف'], ['分开晾晒', 'تجفيف منفصل'], ['易于折叠', 'سهل الطي']]);
const response = texts => ({ ok: true, json: async () => texts.map(Text => ({ translations: [{ text: dictionary.get(Text), to: 'ar' }] })) });

test('batch maps Chinese fields in order, uses Microsoft HTTPS/auth, caches successful text', async () => {
  let calls = 0;
  const translator = createAzureTranslator(async (url, options) => {
    calls++;
    const endpoint = new URL(url);
    assert.equal(endpoint.origin, 'https://api.cognitive.microsofttranslator.com');
    assert.equal(endpoint.searchParams.get('from'), 'zh-Hans');
    assert.equal(endpoint.searchParams.get('to'), 'ar');
    assert.equal(options.headers['Ocp-Apim-Subscription-Key'], 'fake-test-key');
    assert.equal(options.headers['Ocp-Apim-Subscription-Region'], 'eastus');
    assert.equal(options.redirect, 'error');
    const texts = JSON.parse(options.body).map(item => item.Text);
    assert.deepEqual(texts, [...dictionary.keys()]);
    return response(texts);
  });
  const result = await translateCopy(source, config, translator);
  assert.deepEqual(result, { title: ['شبكة تجفيف الطعام'], subtitle: ['٥ قطع بخمسة ألوان'], selling_points: ['شبك شفاف', 'تجفيف منفصل', 'سهل الطي'] });
  assert.deepEqual(await translateCopy(source, config, translator), result);
  assert.equal(calls, 1);
});

test('empty subtitle stays empty; duplicate strings consume one batch item', async () => {
  const translator = createAzureTranslator(async (url, options) => {
    const texts = JSON.parse(options.body).map(item => item.Text);
    assert.deepEqual(texts, ['透明纱网']);
    assert.equal(options.headers['Ocp-Apim-Subscription-Region'], undefined);
    return response(texts);
  });
  assert.deepEqual(await translateCopy({ zh_audit: { title: '透明纱网', subtitle: '', selling_points: ['透明纱网'] } }, { ...config, region: 'global' }, translator), { title: ['شبك شفاف'], subtitle: [], selling_points: ['شبك شفاف'] });
});

test('cache expires after 24 hours', async () => {
  let clock = 0, calls = 0;
  const translator = createAzureTranslator(async () => { calls++; return response(['透明纱网']); }, () => clock);
  await translator(['透明纱网'], config);
  clock = 24 * 60 * 60 * 1000;
  await translator(['透明纱网'], config);
  assert.equal(calls, 2);
});

test('missing credentials and unknown providers stop before making requests', async () => {
  let calls = 0;
  const translator = createAzureTranslator(async () => { calls++; });
  await assert.rejects(() => translator(['透明纱网'], { provider: 'azure' }), /微软翻译尚未配置/);
  await assert.rejects(() => translator(['透明纱网'], { ...config, provider: 'other' }), /不会自动改用付费/);
  assert.equal(calls, 0);
});

test('auth, forbidden, rate limits and server failures do not retry or leak upstream text', async () => {
  for (const status of [400, 401, 403, 429, 503]) {
    let calls = 0;
    const translator = createAzureTranslator(async () => { calls++; return { ok: false, status, text: async () => 'fake-test-key upstream-secret' }; });
    await assert.rejects(() => translateCopy(source, config, translator), error => {
      assert(!error.message.includes('fake-test-key'));
      assert(!error.message.includes('upstream-secret'));
      return /微软翻译/.test(error.message);
    });
    assert.equal(calls, 1);
  }
});

test('network errors/timeouts use safe messages', async () => {
  for (const name of ['TimeoutError', 'TypeError']) {
    const translator = createAzureTranslator(async () => { const error = new Error('fake-test-key'); error.name = name; throw error; });
    await assert.rejects(() => translator(['透明纱网'], config), error => !error.message.includes('fake-test-key') && /微软翻译/.test(error.message));
  }
});

test('invalid batches never populate the cache', async () => {
  let calls = 0;
  const translator = createAzureTranslator(async () => {
    calls++;
    return calls === 1 ? { ok: true, json: async () => [{ translations: [{ text: 'شبك شفاف', to: 'ar' }] }, { translations: [{ text: '中文未翻译', to: 'ar' }] }] } : response(['透明纱网', '分开晾晒']);
  });
  await assert.rejects(() => translator(['透明纱网', '分开晾晒'], config), /未返回完整阿语/);
  assert.deepEqual(await translator(['透明纱网', '分开晾晒'], config), ['شبك شفاف', 'تجفيف منفصل']);
  assert.equal(calls, 2);
  await assert.rejects(() => translateCopy({ zh_audit: { ...source.zh_audit, selling_points: ['1','2','3','4'] } }, config, translator), /最多 3 项/);
});

test('configuration is separate from the model, supports parents and environment overrides', async () => {
  const root = await mkdtemp(join(tmpdir(), 'azure-translation-config-'));
  const path = join(root, 'arabic-typography-translation.local.json');
  try {
    await writeFile(path, JSON.stringify(config));
    const nested = join(root, 'child');
    assert.deepEqual(await readTranslationConfig(nested, {}), config);
    assert.deepEqual(await readTranslationConfig(nested, { AZURE_TRANSLATOR_KEY: 'env-key', AZURE_TRANSLATOR_REGION: 'westus' }), { ...config, apiKey: 'env-key', region: 'westus' });
    await assert.rejects(() => readTranslationConfig(root, { ARABIC_TYPOGRAPHY_TRANSLATION_CONFIG: join(root, 'missing.json') }), /无法读取/);
    await writeFile(path, '{bad json');
    await assert.rejects(() => readTranslationConfig(root, {}), /不是有效 JSON/);
  } finally { await rm(root, { recursive: true, force: true }); }
});
