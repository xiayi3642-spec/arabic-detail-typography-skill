// Manual test: calls real model and consumes normal API quota.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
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
await writeFile(root+'/release-verification.json',JSON.stringify(results,null,2)+'\n');
