import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import worker from '../site/_worker.js';
const html=await readFile(new URL('../site/index.html',import.meta.url),'utf8');
const spec=await readFile(new URL('../server/spec-table.js',import.meta.url),'utf8');
const request=body=>new Request('https://team.example/api/translate-spec',{method:'POST',headers:{origin:'https://team.example','content-type':'application/json','cf-connecting-ip':'spec-tests'},body:JSON.stringify(body)});
const env={PUBLIC_ACCESS:'true',DOUBAO_API_KEY:'fake-key'};
test('rebased UI preserves copy, font, Chinese and icon controls',()=>{
 assert.match(html,/function copyDeadline/);assert.match(html,/new XMLSerializer\(\).serializeToString\(surface\)/);assert.match(html,/new ClipboardItem\(\{'image\/png':pngPromise\}\)/);
 assert.match(html,/meta\?\.querySelectorAll\('\.card-font-select, \.download-png-button'\).forEach\(control=>control.remove\(\)\)/);assert.match(html,/id=fontSelection.selected/);
 assert.equal((html.match(/<script data-icon-png-engine>/g)||[]).length,1);assert.match(html,/中文主标题/);assert.match(html,/\['icon','图标色'\]/);assert.ok(!html.includes('<summary>备用：'));
});
test('table rendering, snapshot persistence and stale response guard are installed',()=>{
 assert.match(spec,/template.content.firstElementChild.cloneNode/);assert.match(spec,/host.append\(card\)/);assert.match(spec,/current!==revision/);assert.match(spec,/data-team-spec-state/);
 assert.match(spec,/canvas.width=2400/);assert.match(spec,/syncBrief\(\)/);assert.match(spec,/\/api\/translate-spec/);assert.match(spec,/textContent=row\[key\]/);
 assert.ok(!spec.includes('innerHTML='));
});
test('table request rejects missing, blank or oversized facts',async()=>{
 for(const rows of [[],[{zh_label:'材质',zh_value:''}],[{zh_label:'x'.repeat(1001),zh_value:'x'}],Array(21).fill({zh_label:'数量',zh_value:'5'})])assert.equal((await worker.fetch(request({rows}),env)).status,400);
});
test('table translates aligned rows and preserves Chinese',async()=>{
 const old=globalThis.fetch;globalThis.fetch=async()=>new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({rows:[{label:'الكمية',value:'5 قطع'},{label:'المادة',value:'فولاذ مقاوم للصدأ'}]})}}]}));
 try{const rows=[{zh_label:'数量',zh_value:'5件'},{zh_label:'材质',zh_value:'不锈钢'}];const response=await worker.fetch(request({rows}),env);assert.equal(response.status,200);const result=await response.json();assert.equal(result.rows[0].zh_value,'5件');assert.equal(result.rows[1].label,'المادة')}finally{globalThis.fetch=old}
});
test('incomplete Arabic translation fails without returning a partial overwrite',async()=>{
 const old=globalThis.fetch;globalThis.fetch=async()=>new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({rows:[{label:'数量',value:'5'}]})}}]}));
 try{assert.equal((await worker.fetch(request({rows:[{zh_label:'数量',zh_value:'5件'}]}),env)).status,502)}finally{globalThis.fetch=old}
});

test('transparent table export pins adaptive height without needing a card ancestor',()=>{
 assert.match(spec,/clone\.style\.height=height\+'px'/);assert.match(spec,/clone\.style\.padding='40px 50px'/);
});
test('download controls are removed while image copy and stale-button cleanup remain',()=>{
 assert.ok(!html.includes('下载透明 PNG'));
 assert.ok(!html.includes("download.textContent="));
 assert.ok(!spec.includes("specAction==='download'"));
 assert.match(html,/querySelectorAll\('\.card-font-select, \.download-png-button'\)/);
 assert.match(html,/new ClipboardItem\(\{'image\/png':pngPromise\}\)/);
 assert.match(spec,/querySelector\('\.spec-copy-png'\).addEventListener\('click'/);
});
test('local bilingual parser preserves multiline Chinese title and selling points',()=>{
 const start=html.indexOf('function localBriefCandidate('),end=html.indexOf('async function applyBriefWithAI(',start);
 const parse=new Function('parseStructuredCopy','parseBrief','parseFields',html.slice(start,end)+';return localBriefCandidate;')(
  ()=>null,
  ()=>[{title:['عنوان'],zh_audit:{title:'fallback'}}],
  ()=>[{label:'中文主标题',lines:['第一行','第二行']},{label:'中文副标题',lines:['补充说明']},{label:'中文卖点',lines:['轻巧 • 易收纳','可折叠']}]
 );
 const value=parse('## 01｜首图\n中文主标题：第一行').modules[0].zh_audit;
 assert.equal(value.title,'第一行\n第二行');assert.deepEqual(value.selling_points,['轻巧','易收纳','可折叠']);assert.equal(value.subtitle,'补充说明');
});
