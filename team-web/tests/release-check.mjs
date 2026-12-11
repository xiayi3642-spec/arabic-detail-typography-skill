// Manual test: calls real model and consumes normal API quota.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('..',import.meta.url));
const base='https://hacoo-arabic-typography.pages.dev';
const results={site:base,checkedAt:new Date().toISOString()};
let r=await fetch(base+'/health',{signal:AbortSignal.timeout(30000)});assert.equal(r.status,200);const health=await r.json();assert.equal(health.aiConfigured,true);assert.equal(health.translationConfigured,true);assert.ok(JSON.stringify(health).includes('translate-spec'));results.health='PASS';console.log('Health and public access: PASS');
r=await fetch(base+'/',{signal:AbortSignal.timeout(30000)});assert.equal(r.status,200);const html=await r.text(),local=await readFile(root+'/site/index.html','utf8');assert.equal(html,local);results.htmlSha256=createHash('sha256').update(html).digest('hex');console.log('Production HTML matches tested local build: PASS');
async function post(path,body){const response=await fetch(base+path,{method:'POST',headers:{'content-type':'application/json',origin:base},body:JSON.stringify(body),signal:AbortSignal.timeout(240000)});const value=await response.json();assert.equal(response.status,200,JSON.stringify(value));return value;}
const translated=await post('/api/translate-spec',{rows:[{zh_label:'数量',zh_value:'5件'},{zh_label:'材质',zh_value:'不锈钢'}]});assert.equal(translated.rows.length,2);assert.ok(translated.rows[0].value.includes('5'));assert.equal(translated.rows[1].zh_value,'不锈钢');results.specTranslation='PASS';console.log('Production parameter translation: PASS');
const source='请制作商品详情页。产品名称：旅行收纳袋。数量：5件。材质：涤纶。颜色：米色。卖点：分类收纳、可折叠、不占空间。请生成首图和一个卖点模块，最后附产品参数表。不要编造尺寸。';
const extracted=await post('/api/extract-copy',{source});assert.ok(extracted.modules.length>=1);assert.ok(extracted.modules[0].zh_audit?.title);assert.ok(extracted.spec_table?.rows?.length>=2);assert.ok(extracted.spec_table.rows.every(row=>row.label&&row.value&&row.zh_label&&row.zh_value));results.copyExtraction='PASS';results.specRows=extracted.spec_table.rows.length;console.log('Production copy extraction and final spec table: PASS, rows='+results.specRows);
const mixedSource=await readFile(root+'/tests/fixtures/finished-copy-with-spec.md','utf8');
const mixed=await post('/api/extract-copy',{source:mixedSource});
assert.equal(mixed.modules.length,6);assert.equal(mixed.spec_table.rows.length,5);
assert.deepEqual(mixed.spec_table.rows.map(r=>r.zh_label),['展开尺寸','折叠尺寸','重量','材质','配件']);
assert.deepEqual(mixed.spec_table.rows.map(r=>r.zh_value),['长 22 × 宽 4 × 厚 2 cm','长 12 × 宽 4 × 厚 2 cm','112 g','不锈钢刀刃 | 木纹手柄','尼龙收纳套 ×1']);
assert.equal(mixed.modules[0].title[0],'سكين AK قابلة للطي');assert.equal(mixed.modules[5].subtitle[0],'السكين مفتوحة ومطوية، مع جرابها');
results.finishedCopyWithTrailingSpecs='PASS';results.finishedCopySpecRows=mixed.spec_table.rows.length;
console.log('Production finished bilingual copy with five trailing parameters: PASS');
await mkdir(root+'/verification',{recursive:true});
await writeFile(root+'/verification/mixed-spec-production.json',JSON.stringify(mixed,null,2)+'\n');
await writeFile(root+'/release-verification.json',JSON.stringify(results,null,2)+'\n');
