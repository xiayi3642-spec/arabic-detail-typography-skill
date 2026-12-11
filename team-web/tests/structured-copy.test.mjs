import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const shared=await readFile(new URL('../server/structured-copy.js',import.meta.url),'utf8');
const ctx=vm.createContext({});vm.runInContext(shared,ctx);
const plain=v=>JSON.parse(JSON.stringify(v));
const table=await readFile(new URL('./fixtures/finished-copy.md',import.meta.url),'utf8');
test('complete table preserves six exact title/subtitle pairs without invented benefits',()=>{
 const result=ctx.parseStructuredCopy(table);assert.equal(result.complete,true);assert.equal(result.blocks.length,6);
 const modules=plain(ctx.finishedCopyModules(result));assert.equal(modules[5].zh_audit.subtitle,'展开、收起与收纳套');assert.equal(modules[0].template,'hero');modules.forEach(m=>assert.deepEqual(m.selling_points,[]));
});
test('section copy without selling point field stays empty on hero and feature',()=>{
 const p=ctx.parseStructuredCopy('## 01｜主图\n中文主标题：标题\n阿语主标题：عنوان\n\n## 02｜细节\n中文主标题：细节\n阿语主标题：تفاصيل');assert.equal(p.complete,true);plain(ctx.finishedCopyModules(p)).forEach(m=>assert.deepEqual(m.selling_points,[]));
});
test('explicit benefits kept in order and not copied from subtitle',()=>{
 const p=ctx.parseStructuredCopy('## 01｜主图\n中文主标题：刀\n中文副标题：便于携带\n中文卖点：侧面灯 • 可折叠\n阿语主标题：سكين\n阿语副标题：سهلة الحمل\n阿语卖点：إضاءة جانبية • قابلة للطي');assert.equal(p.complete,true);assert.deepEqual(plain(ctx.finishedCopyModules(p)[0].selling_points),['إضاءة جانبية','قابلة للطي']);
});
test('missing Arabic translation does not silently qualify for no-model path',()=>{assert.equal(ctx.parseStructuredCopy(table.replace('حلقة دائرية في المقبض','')).complete,false)});
test('hero may summarize benefits while finished titles remain unchanged',()=>{
 const p=ctx.parseStructuredCopy('## 01｜主图\n中文主标题：名称\n中文副标题：原副标题');
 const value={modules:[{title:['اسم'],subtitle:['ترجمة'],selling_points:['原稿支持的卖点'],zh_audit:{title:'改写名称',subtitle:'扩写',selling_points:['原稿支持的卖点']}}],spec_table:{rows:[{}]}};
 ctx.guardFinishedCopy(value,p);assert.deepEqual(plain(value.modules[0].selling_points),['原稿支持的卖点']);assert.equal(value.modules[0].zh_audit.title,'名称');assert.deepEqual(plain(value.spec_table.rows),[]);
});
test('raw product material is not mistaken for already finished copy',()=>{assert.equal(ctx.parseStructuredCopy('产品名称：晾晒网\n材质：涤纶\n数量：5 张'),null)});
test('frontend installs shared parser and hides empty benefits on hero too',async()=>{
 const html=await readFile(new URL('../site/index.html',import.meta.url),'utf8');assert.ok(html.includes(shared));assert.match(html,/name==='selling_points'&&!value/);assert.match(html,/candidate.finishedCopy/);
});
test('bundled search resolves actual knife/light IDs without folder false positives',async()=>{
 const worker=await readFile(new URL('../site/_worker.js',import.meta.url),'utf8');
 const helpers=worker.slice(worker.indexOf("const ICON_API="),worker.indexOf('async function matchIcons('));
 const c=vm.createContext({});vm.runInContext(helpers,c);
 for(const [query,id] of [['folding knife','lucide:pocket-knife'],['knife blade','lucide:pocket-knife'],['flashlight','lucide:flashlight']]){
  const ids=plain(await c.createIconifyClient().search(query));assert.ok(ids.includes(id));assert.ok(!ids.includes('lucide:folder'));
 }
 for(const id of await c.createIconifyClient().search('bag'))assert.match((await c.createIconifyClient().asset(id)).svg,/viewBox="0 0 48 48"/);
});
test('editing and translating a Markdown row updates it in-place without duplicate sections',()=>{
 const changed=ctx.updateFinishedCopyTable(table,'05',{zhTitle:'新的中文标题',arTitle:'عنوان جديد'});
 assert.ok(!changed.includes('## 05'));const parsed=ctx.parseStructuredCopy(changed);assert.equal(parsed.blocks[4].zhTitle,'新的中文标题');assert.equal(parsed.blocks[4].arTitle,'عنوان جديد');assert.equal(parsed.blocks.length,6);
});
test('every bundled Lucide asset passes the same SVG safety validator',async()=>{
 const worker=await readFile(new URL('../site/_worker.js',import.meta.url),'utf8');
 const helpers=worker.slice(worker.indexOf("const ICON_API="),worker.indexOf('async function matchIcons('));
 const c=vm.createContext({});vm.runInContext(helpers,c);
 const data=JSON.parse(await readFile(new URL('../server/vendor/lucide.json',import.meta.url),'utf8'));
 for(const name of Object.keys(data.icons))assert.equal((await c.createIconifyClient().asset('lucide:'+name)).status,'matched',name);
});
test('Markdown bold standalone fields preserve explicit multiline copy',()=>{
 const parsed=ctx.parseStructuredCopy('## 01｜主图\n**中文主标题**\n第一行\n第二行\n**阿语主标题**\nعنوان\n**中文卖点**\n- 一点\n- 二点\n**阿语卖点**\n- أول\n- ثان');
 assert.equal(parsed.complete,true);const result=plain(ctx.finishedCopyModules(parsed));assert.equal(result[0].zh_audit.title,'第一行\n第二行');assert.deepEqual(result[0].zh_audit.selling_points,['一点','二点']);
});

test('only complete bilingual hero with three explicit benefits may bypass summary',()=>{
 const absent=ctx.parseStructuredCopy(table);assert.equal(ctx.needsHeroSummary(absent),true);
 const p=ctx.parseStructuredCopy('## 01｜主图\n中文主标题：刀\n阿语主标题：سكين\n中文卖点：侧灯 • 折叠 • 收纳套\n阿语卖点：إضاءة • طي • جراب\n\n## 02｜细节\n中文主标题：细节\n阿语主标题：تفاصيل\n中文卖点：不要显示\n阿语卖点：لا تعرض');
 assert.equal(ctx.needsHeroSummary(p),false);const modules=plain(ctx.finishedCopyModules(p));assert.equal(modules[0].selling_points.length,3);assert.deepEqual(modules[1].selling_points,[]);
});
test('server defense strips benefits and icon slots from every nonhero module',()=>{
 const module=()=>({role:'hero',template:'hero',selling_points:['一'],zh_audit:{selling_points:['一']},icon_queries:['bag'],icon_assets:[{}]});
 const result={modules:[module(),module(),module()]};ctx.heroOnlyBenefits(result);assert.equal(result.modules[0].selling_points.length,1);
 plain(result.modules).slice(1).forEach(m=>{assert.deepEqual(m.selling_points,[]);assert.deepEqual(m.zh_audit.selling_points,[]);assert.deepEqual(m.icon_assets,[]);assert.equal(m.role,'feature')});
});
test('finished copy cannot fall through to legacy local parser before hero summary',async()=>{
 const html=await readFile(new URL('../site/index.html',import.meta.url),'utf8');
 assert.match(html,/if\(finished\)\{if\(finished.complete && !needsHeroSummary\(finished\)/);
 assert.match(html,/return \{reliable:false\};/);
});

test('finished bilingual table retains five explicit trailing parameters without changing copy',async()=>{
 const source=await readFile(new URL('fixtures/finished-copy-with-spec.md',import.meta.url),'utf8');
 const parsed=ctx.parseStructuredCopy(source),original=ctx.parseStructuredCopy(table);
 assert.equal(parsed.complete,true);assert.deepEqual(plain(parsed.blocks),plain(original.blocks));
 assert.equal(parsed.specRows.length,5);assert.deepEqual(plain(parsed.specRows.map(r=>r.zh_label)),['展开尺寸','折叠尺寸','重量','材质','配件']);
 assert.equal(parsed.specRows[3].zh_value,'不锈钢刀刃 | 木纹手柄');assert.equal(parsed.specRows[4].zh_value,'尼龙收纳套 ×1');
 assert.deepEqual(plain(original.specRows),[]);
});
test('spec section does not bleed into the last supplied Arabic subtitle',()=>{
 const parsed=ctx.parseStructuredCopy('## 01｜主图\n中文主标题：名称\n阿语主标题：اسم\n阿语副标题：وصف\n\n**产品参数表**\n重量：112 g');
 assert.equal(parsed.blocks[0].arSubtitle,'وصف');assert.equal(parsed.specRows.length,1);
});
test('explicit Markdown parameters exclude unknowns and ignore managed Arabic lines',()=>{
 const parsed=ctx.parseStructuredCopy(table+'\n## 产品参数表\n| 参数 | 内容 |\n| --- | --- |\n| 重量 | 112 g |\n| 材质 | 待确认 |\n阿语：وزن | 112 g\n<!-- team-spec:end -->\n任意：不要带入');
 assert.equal(parsed.specRows.length,1);assert.equal(parsed.specRows[0].zh_value,'112 g');
});
test('frontend sends explicit specs through the protected translation path even with complete hero points',async()=>{
 const html=await readFile(new URL('../site/index.html',import.meta.url),'utf8');assert.match(html,/!finished\.specRows\.length/);
});
