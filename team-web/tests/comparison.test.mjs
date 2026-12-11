import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {translationSource,translationSchema,validateTranslation,createCopyTranslator} from '../server/copy-translation.mjs';
const ctx=vm.createContext({});
vm.runInContext(await readFile(new URL('../server/structured-copy.js',import.meta.url),'utf8'),ctx);
vm.runInContext(await readFile(new URL('../server/comparison-model.js',import.meta.url),'utf8'),ctx);
const plain=v=>JSON.parse(JSON.stringify(v));
const source=`## 01｜主图
中文主标题：收纳盒
阿语主标题：صندوق تخزين

## 02｜使用前后对比
中文主标题：整齐收纳
阿语主标题：تخزين مرتب
中文左上标签：使用前
阿语左上标签：قبل الاستخدام
中文左下文案：物品散落
阿语左下文案：أغراض مبعثرة
中文右上标签：使用后
阿语右上标签：بعد الاستخدام
中文右下文案：分类收纳
阿语右下文案：تخزين منظم
`;
test('comparison detection supports Chinese and Arabic; ordinary cards have no new template',()=>{
 for(const heading of ['使用前后对比','效果对照','Before / After','مقارنة']) assert.equal(ctx.isComparisonModule({heading}),true);
 for(const heading of ['主图','容量展示','材质细节'])assert.equal(ctx.isComparisonModule({heading}),false);
});
test('comparison source labels retained without inventing images or conclusions',()=>{
 const state=ctx.comparisonState({number:'02'},source);assert.equal(state.leftLabel.ar,'قبل الاستخدام');assert.equal(state.rightCaption.zh,'分类收纳');assert.equal(state.selected,false);assert.equal(state.images.left,'');
 const empty=ctx.comparisonState({number:'03'},source);assert.equal(empty.leftCaption.ar,'');
});
test('state sanitizes color/image/crop and migrates verdicts',()=>{
 const s=ctx.comparisonState({comparison:{colors:{background:'url(evil)',left:'#abcdef'},images:{left:'https://evil.example/x',right:'data:image/png;base64,YQ=='},position:{left:200,right:-10},fit:{left:'contain'},verdict:{right:'none'}}});
 assert.equal(s.colors.background,'#7E8069');assert.equal(s.colors.left,'#abcdef');assert.equal(s.images.left,'');assert.equal(s.images.right,'data:image/png;base64,YQ==');assert.equal(s.position.left,100);assert.equal(s.position.right,0);assert.equal(s.fit.left,'contain');assert.equal(s.verdict.left,'cross');assert.equal(s.verdict.right,'none');
});
test('comparison edits round-trip in ordinary Markdown table, adding optional columns only once',()=>{
 let table='| 图位 | 中文主标题 | 阿语主标题 |\n| --- | --- | --- |\n| 01 主图 | 盒子 | صندوق |\n| 02 对比 | 分类 | تصنيف |';
 for(let i=0;i<2;i++)table=ctx.updateFinishedCopyTable(table,'02',{zh_leftLabel:'使用前|对照',ar_leftLabel:'قبل الاستخدام',ar_rightCaption:'تخزين منظم'});
 const parsed=ctx.parseStructuredCopy(table);assert.equal(parsed.blocks.length,2);assert.equal(parsed.blocks[1].zh_leftLabel,'使用前|对照');assert.equal(parsed.blocks[1].ar_rightCaption,'تخزين منظم');assert.equal((table.match(/中文左上标签/g)||[]).length,1);assert.equal(parsed.blocks[0].zhTitle,'盒子');
});
test('comparison labels never become hero benefits',()=>{
 const modules=ctx.finishedCopyModules(ctx.parseStructuredCopy(source));const r=ctx.heroOnlyBenefits({modules});assert.deepEqual(plain(r.modules[1].selling_points),[]);assert.equal(ctx.isComparisonModule(r.modules[1]),true);
});
const payload={zh_audit:{title:'整齐收纳',subtitle:'',selling_points:[]},comparison_labels:['使用前','使用后','杂乱','整齐']};
const reply={title:['تخزين مرتب'],subtitle:[],selling_points:[],comparison_labels:['قبل الاستخدام','بعد الاستخدام','فوضوي','مرتب']};
test('comparison translation is an optional backwards-compatible contract',()=>{
 const source=translationSource(payload);assert.equal(translationSchema(source).properties.comparison_labels.minItems,4);assert.deepEqual(validateTranslation(reply,source),reply);
 const ordinary=translationSource({zh_audit:payload.zh_audit});assert.equal(translationSchema(ordinary).properties.comparison_labels,undefined);assert.deepEqual(validateTranslation(reply,ordinary),{title:reply.title,subtitle:[],selling_points:[]});
});
test('comparison translation rejects extra/missing/Chinese labels atomically',()=>{
 const source=translationSource(payload);for(const comparison_labels of [[],['中文'],['قبل','بعد','قائمة']])assert.throws(()=>validateTranslation({...reply,comparison_labels},source));
 for(const comparison_labels of [[''],Array(5).fill('x'),['x'.repeat(301)]])assert.throws(()=>translationSource({...payload,comparison_labels}));
});
test('translation cache distinguishes changed comparison content',async()=>{
 let calls=0;const translate=createCopyTranslator(async()=>{calls++;return reply});await translate(payload);await translate(payload);await translate({...payload,comparison_labels:['此前','使用后','杂乱','整齐']});assert.equal(calls,2);
});
test('copy fingerprint detects Arabic or Chinese label changes',()=>{
 const m={number:'02',title:['تصنيف'],zh_audit:{title:'分类'},comparison:ctx.comparisonState({number:'02'},source)};const a=ctx.comparisonCopyFingerprint(m);m.comparison.rightLabel.zh='新的标签';assert.notEqual(ctx.comparisonCopyFingerprint(m),a);
});
test('built page wires portrait PNG, current in-memory snapshots and comparison prompt',async()=>{
 const html=await readFile(new URL('../site/index.html',import.meta.url),'utf8');const worker=await readFile(new URL('../site/_worker.js',import.meta.url),'utf8');
 for(const code of ['window.exportTeamComparison(card)','canvas.height=2994','window.currentTeamModulesSnapshot?.()','data-comparison-verdict','data-comparison-template'])assert.ok(html.includes(code),code);
 assert.ok(worker.includes('不要把普通多图展示标为对比'));assert.ok(!html.includes('test-only-fake-api-key'));
});
test('section editing is idempotent and never joins fields to heading',()=>{
 let draft=source;
 for(let i=0;i<4;i++)draft=ctx.updateFinishedCopySection(draft,'02',{zhTitle:'新的标题',arTitle:'عنوان جديد',zh_leftLabel:'编辑标签',ar_leftLabel:'تسمية'},'效果对比');
 const result=ctx.parseStructuredCopy(draft);assert.equal(result.blocks.length,2);assert.equal(result.blocks[1].heading,'使用前后对比');assert.equal(result.blocks[1].zhTitle,'新的标题');assert.equal(result.blocks[1].arTitle,'عنوان جديد');assert.equal(result.blocks[1].ar_leftLabel,'تسمية');assert.equal((draft.match(/中文左上标签/g)||[]).length,1);
 assert.ok(draft.includes('## 02｜使用前后对比\n'));assert.equal(result.blocks[0].zhTitle,'收纳盒');
});
test('section editing appends module fields to unstructured original notes',()=>{
 const draft=ctx.updateFinishedCopySection('原始商品资料：不改动','02',{zhTitle:'已确认',arTitle:'مؤكد'},'效果对比');assert.ok(draft.startsWith('原始商品资料：不改动\n\n'));assert.equal(ctx.parseStructuredCopy(draft).blocks[0].arTitle,'مؤكد');
});
test('section updater supports multiline bold fields and preserves unrelated notes',()=>{
 let draft='## 02｜对比\n**中文主标题**\n旧标题\n**阿语主标题**\nعنوان قديم\n资料：保留证据\n';draft=ctx.updateFinishedCopySection(draft,'02',{zhTitle:'新标题',arTitle:'عنوان جديد'});const b=ctx.parseStructuredCopy(draft).blocks[0];assert.equal(b.zhTitle,'新标题');assert.equal(b.arTitle,'عنوان جديد');assert.ok(draft.includes('资料：保留证据'));
});

test('saved HTML reuses its demo control instead of duplicating it',async()=>{
 const client=await readFile(new URL('../server/comparison-client.js',import.meta.url),'utf8');
 assert.ok(client.includes("intro.querySelector('.comparison-demo-button')||document.createElement('button')"));
 assert.ok(client.includes('if(!b.isConnected)intro.append(b)'));
});


test('empty template marker switches both ways and persists the module',async()=>{
 const listeners={},module={number:'02',comparison:{selected:false,images:{left:'kept'},leftLabel:{zh:'使用前',ar:'قبل'}}};
 let stored=JSON.stringify({modules:[module]});
 const gallery={querySelectorAll:()=>[],addEventListener:(name,fn)=>{listeners[name]=fn;}};
 const document={querySelector:selector=>selector==='.gallery'?gallery:null,body:{dataset:{}},fonts:{ready:{then(){}}}};
 const context=vm.createContext({document,window:{},MutationObserver:class{observe(){}},localStorage:{getItem:()=>stored,setItem:(_key,value)=>{stored=value;}},MODULES_STORAGE_KEY:'draft'});
 vm.runInContext(await readFile(new URL('../server/comparison-client.js',import.meta.url),'utf8'),context);
 const selector={dataset:{comparisonTemplate:''},value:'comparison',hasAttribute:name=>name==='data-comparison-template',closest:()=>({_moduleData:module})};
 for(const value of ['comparison','original','comparison']){
  selector.value=value;await listeners.change({target:selector});
  assert.equal(module.comparison.selected,value==='comparison');
  assert.equal(JSON.parse(stored).modules[0].comparison.selected,value==='comparison');
 }
 assert.equal(module.comparison.images.left,'kept');assert.equal(module.comparison.leftLabel.ar,'قبل');
});
