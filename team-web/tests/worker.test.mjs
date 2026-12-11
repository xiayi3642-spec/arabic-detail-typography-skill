import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import worker,{issueSession} from '../site/_worker.js';
const password='test-only-team-password-not-production';
const env={TEAM_ACCESS_PASSWORD:password,DOUBAO_API_KEY:'test-only-fake-api-key',ASSETS:{fetch:async()=>new Response('<h1>page</h1>')}};
const cookie='typography_team='+await issueSession(password);
const request=(path,{method='GET',body,headers={},auth=true}={})=>new Request('https://team.example'+path,{method,headers:{...(auth?{cookie}:{}),...(method==='POST'?{origin:'https://team.example','content-type':'application/json'}:{}),...headers},...(body===undefined?{}:{body:typeof body==='string'?body:JSON.stringify(body)})});
const translate={zh_audit:{title:'晾晒网',subtitle:'5 张装',selling_points:['易折叠']}};
const reply={title:['شبكة تجفيف'],subtitle:['5 قطع'],selling_points:['سهلة الطي']};
const mock=async(fn,value=reply,status=200)=>{const original=globalThis.fetch;let count=0;globalThis.fetch=async(url,options)=>{count++;assert.equal(url,'https://ark.cn-beijing.volces.com/api/v3/chat/completions');assert.equal(options.headers.authorization,'Bearer test-only-fake-api-key');return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(value)}}]}),{status})};try{await fn(()=>count)}finally{globalThis.fetch=original}};

test('missing team password fails closed',async()=>assert.equal((await worker.fetch(request('/'),{})).status,503));
test('unauthenticated page redirects to login',async()=>{const r=await worker.fetch(request('/',{auth:false}),env);assert.equal(r.status,303);assert.equal(r.headers.get('location'),'/team-login')});
test('unauthenticated APIs reject without calling provider',async()=>{for(const path of ['/health','/api/translate-copy','/api/extract-copy'])assert.equal((await worker.fetch(request(path,{auth:false}),env)).status,401)});
test('valid login creates secure HTTP-only session',async()=>{const r=await worker.fetch(request('/team-login',{auth:false,method:'POST',body:'password='+password,headers:{'content-type':'application/x-www-form-urlencoded'}}),env);assert.equal(r.status,303);assert.match(r.headers.get('set-cookie'),/HttpOnly; SameSite=Strict; Max-Age=28800; Secure/);assert.equal((await worker.fetch(request('/',{headers:{cookie:r.headers.get('set-cookie').split(';')[0]}}),env)).status,200)});
test('wrong password and forged or expired sessions reject',async()=>{const r=await worker.fetch(request('/team-login',{auth:false,method:'POST',body:'password=wrong'}),env);assert.equal(r.headers.get('set-cookie'),null);assert.match(await r.text(),/口令不正确/);for(const token of [cookie+'broken','typography_team='+await issueSession(password,Date.now()-9*3600000)])assert.equal((await worker.fetch(request('/health',{headers:{cookie:token}}),env)).status,401)});
test('health does not expose credentials',async()=>{const r=await worker.fetch(request('/health'),env);assert.equal(r.status,200);const text=await r.text();assert.equal(JSON.parse(text).translationConfigured,true);assert.ok(!text.includes(env.DOUBAO_API_KEY));assert.ok(!text.includes(password))});
test('page served but server files never exposed',async()=>{assert.equal((await worker.fetch(request('/'),env)).status,200);for(const path of ['/_worker.js','/server/worker-template.mjs','/arabic-typography-ai.local.json','/.dev.vars'])assert.equal((await worker.fetch(request(path),env)).status,404)});
test('cross-site POST fails',async()=>assert.equal((await worker.fetch(request('/api/translate-copy',{method:'POST',body:translate,headers:{origin:'https://evil.example'}}),env)).status,403));
test('invalid JSON and invalid source fail without model call',async()=>mock(async calls=>{assert.equal((await worker.fetch(request('/api/translate-copy',{method:'POST',body:'broken'}),env)).status,400);assert.equal((await worker.fetch(request('/api/translate-copy',{method:'POST',body:{}}),env)).status,400);assert.equal((await worker.fetch(request('/api/extract-copy',{method:'POST',body:{source:''}}),env)).status,400);assert.equal(calls(),0)}));
test('body size and content type guarded',async()=>{assert.equal((await worker.fetch(request('/api/extract-copy',{method:'POST',body:'x'.repeat(66000)}),env)).status,413);assert.equal((await worker.fetch(request('/api/extract-copy',{method:'POST',body:{source:'text'},headers:{'content-type':'text/plain'}}),env)).status,415)});
test('translation returns original client contract',async()=>mock(async calls=>{const r=await worker.fetch(request('/api/translate-copy',{method:'POST',body:translate}),env);assert.equal(r.status,200);assert.deepEqual(await r.json(),reply);assert.equal(calls(),1)}));
test('translation count mismatch rejects safely',async()=>mock(async()=>{const r=await worker.fetch(request('/api/translate-copy',{method:'POST',body:translate}),env);assert.equal(r.status,502);assert.ok(!(await r.text()).includes(env.DOUBAO_API_KEY))},{...reply,selling_points:[]}));
const module={number:'01',heading:'首图',role:'hero',template:'hero',title:['شبكة تجفيف'],subtitle:[],selling_points:['سهلة الطي'],facts:[],source_evidence:['可折叠'],needs_confirmation:[],zh_audit:{title:'晾晒网',subtitle:'',selling_points:['易折叠']}};
test('extraction validates schema and keeps Chinese audit',async()=>mock(async()=>{const r=await worker.fetch(request('/api/extract-copy',{method:'POST',body:{source:'可折叠晾晒网'}}),env);assert.equal(r.status,200);assert.equal((await r.json()).modules[0].zh_audit.title,'晾晒网')},{modules:[module]}));
test('malformed extraction cannot overwrite page',async()=>mock(async()=>assert.equal((await worker.fetch(request('/api/extract-copy',{method:'POST',body:{source:'晾晒网'}}),env)).status,502),{modules:[{title:['test']}]}));
test('upstream failure cannot leak key',async()=>mock(async()=>{const r=await worker.fetch(request('/api/translate-copy',{method:'POST',body:translate}),env);assert.equal(r.status,502);assert.ok(!(await r.text()).includes(env.DOUBAO_API_KEY))},reply,401));
test('HTML inline JS parses and no provider credentials in output',async()=>{const html=await readFile(new URL('../site/index.html',import.meta.url),'utf8');let n=0;for(const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)){new vm.Script(m[1]);n++}assert.ok(n>=6);assert.ok(!html.includes('aria-label="画布比例"'));assert.ok(html.includes('.meta>.card-palette{grid-column:1/-1'));assert.ok(!html.includes('Bearer test-only-fake-api-key'))});

test('icon API requires login and validates payload',async()=>{
 assert.equal((await worker.fetch(request('/api/match-icons',{auth:false}),env)).status,401);
 assert.equal((await worker.fetch(request('/api/match-icons',{method:'POST',body:{modules:[]}}),env)).status,400);
 assert.equal((await worker.fetch(request('/api/match-icons',{method:'POST',body:{modules:[{labels:['x'.repeat(301)]}]}}),env)).status,400);
});
const iconPayload={modules:[{number:'01',labels:['حقيبة'],zh_audit:{selling_points:['手提袋']}}]};
const fixtureSvg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 8h16v12H4z"/></svg>';
async function iconMock(fn,{selected='lucide:shopping-bag',svg=fixtureSvg,offline=false}={}){
 const original=globalThis.fetch,calls=[];let model=0;
 globalThis.fetch=async(url,options)=>{
  calls.push(String(url));
  if(String(url).startsWith('https://api.iconify.design/')){
   assert.equal(options?.headers?.authorization,undefined);
   if(offline)throw Error('offline');
   if(String(url).includes('/search?')){assert.match(String(url),/prefixes=lucide/);return Response.json({icons:['lucide:shopping-bag','other:bad']})}
   return new Response(svg);
  }
  assert.equal(url,'https://ark.cn-beijing.volces.com/api/v3/chat/completions');
  const value=model++===0?{queries:[['bag']]}:{selections:[{slot:'0:0',id:selected}]};
  return Response.json({choices:[{message:{content:JSON.stringify(value)}}]});
 };
 try{await fn(calls)}finally{globalThis.fetch=original}
}
test('existing pipeline searches real candidates and embeds validated framed SVG + license',async()=>iconMock(async calls=>{
 const r=await worker.fetch(request('/api/match-icons',{method:'POST',body:iconPayload}),env);assert.equal(r.status,200);
 const asset=(await r.json()).modules[0].icon_assets[0];assert.equal(asset.status,'matched');assert.equal(asset.id,'lucide:shopping-bag');assert.match(asset.svg,/viewBox="0 0 48 48"/);assert.match(asset.svg,/stroke-width="1.5"/);assert.match(asset.licenseText,/ISC License/);assert.equal(asset.assetSource,'bundled-lucide');assert.ok(!calls.some(x=>x.startsWith('https://api.iconify.design/')));
}));
test('out-of-candidate model IDs never downloaded',async()=>iconMock(async calls=>{
 const r=await worker.fetch(request('/api/match-icons',{method:'POST',body:iconPayload}),env);
 assert.equal((await r.json()).modules[0].icon_assets[0].status,'placeholder');assert.ok(!calls.some(x=>x.includes('.svg')));
},{selected:'lucide:leaf'}));
test('bundled SVG validator rejects script, event attributes and external references',async()=>{
 const code=await readFile(new URL('../site/_worker.js',import.meta.url),'utf8');
 const fn=code.slice(code.indexOf('function framedSvg('),code.indexOf('async function searchModules('));
 const context=vm.createContext({});vm.runInContext(fn,context);
 for(const svg of ['<svg viewBox="0 0 24 24"><script>alert(1)</script></svg>','<svg viewBox="0 0 24 24"><path onload="alert(1)"/></svg>','<svg viewBox="0 0 24 24"><image href="https://evil.example"/></svg>'])assert.throws(()=>context.framedSvg(svg));
});
test('icon source outage cannot break bundled icons',async()=>iconMock(async calls=>{
 const r=await worker.fetch(request('/api/match-icons',{method:'POST',body:iconPayload}),env);assert.equal(r.status,200);assert.equal((await r.json()).modules[0].icon_assets[0].status,'matched');assert.ok(!calls.some(x=>x.startsWith('https://api.iconify.design/')));
},{offline:true}));
test('model outage retains text with placeholder rather than fabricating an icon',async()=>{
 const original=globalThis.fetch;globalThis.fetch=async()=>{throw Error('offline')};
 try{const r=await worker.fetch(request('/api/match-icons',{method:'POST',body:iconPayload}),env);const m=(await r.json()).modules[0];assert.equal(r.status,200);assert.equal(m.icon_assets[0].status,'placeholder');assert.equal(m.selling_points[0],'حقيبة')}finally{globalThis.fetch=original}
});

test('extra empty model query slots do not discard valid query',async()=>{
 const original=globalThis.fetch;let calls=0;
 globalThis.fetch=async(url)=>{
  if(String(url).includes('/search?'))return Response.json({icons:['lucide:shopping-bag']});
  if(String(url).includes('.svg?'))return new Response(fixtureSvg);
  const value=calls++===0?{queries:[['bag','','']]}:{selections:[{slot:'0:0',id:'lucide:shopping-bag'}]};
  return Response.json({choices:[{message:{content:JSON.stringify(value)}}]});
 };
 try{const r=await worker.fetch(request('/api/match-icons',{method:'POST',body:iconPayload}),env);assert.equal((await r.json()).modules[0].icon_assets[0].status,'matched')}finally{globalThis.fetch=original}
});
test('frontend routes icons, invalidates changed semantics, and waits before export',async()=>{
 const html=await readFile(new URL('../site/index.html',import.meta.url),'utf8');
 assert.match(html,/\['\/api\/extract-copy','\/api\/translate-copy','\/api\/translate-spec','\/api\/match-icons'\]/);
 assert.match(html,/if\(changedPoints\.includes\(i\)\)/);
 assert.match(html,/await window\.waitForTeamIcons\?\.\(\)/);
 assert.match(html,/data-icon-png-engine/);
});

test('icon messages use a separate selector from image status',async()=>{
 const client=await readFile(new URL('../server/icons-client.js',import.meta.url),'utf8');
 assert.match(client,/querySelector\('\[data-icon-message\]'\)/);
 assert.ok(!client.includes("querySelector('[data-icon-status]')"));
});

const publicEnv={...env,PUBLIC_ACCESS:'true',TEAM_ACCESS_PASSWORD:undefined};
test('explicit public mode serves page and health without cookies or password',async()=>{
 for(const path of ['/','/index.html','/health'])assert.equal((await worker.fetch(request(path,{auth:false}),publicEnv)).status,200);
 const r=await worker.fetch(request('/team-login',{auth:false}),publicEnv);assert.equal(r.status,303);assert.equal(r.headers.get('location'),'/');
});
test('public mode translates without cookies and never exposes credentials',async()=>mock(async()=>{
 const r=await worker.fetch(request('/api/translate-copy',{auth:false,method:'POST',body:translate,headers:{'cf-connecting-ip':'public-translate'}}),publicEnv);
 assert.equal(r.status,200);assert.deepEqual(await r.json(),reply);
 const text=await (await worker.fetch(request('/health',{auth:false}),publicEnv)).text();assert.ok(!text.includes(env.DOUBAO_API_KEY));
}));
test('public mode still rejects missing key, cross-origin and private files',async()=>{
 assert.equal((await worker.fetch(request('/api/translate-copy',{auth:false,method:'POST',body:translate}),{...publicEnv,DOUBAO_API_KEY:''})).status,503);
 assert.equal((await worker.fetch(request('/api/translate-copy',{auth:false,method:'POST',body:translate,headers:{origin:'https://evil.example'}}),publicEnv)).status,403);
 assert.equal((await worker.fetch(request('/_worker.js',{auth:false}),publicEnv)).status,404);
 assert.equal((await worker.fetch(request('/',{auth:false}),{...publicEnv,PUBLIC_ACCESS:'false'})).status,503);
});
test('public mode preserves per-IP rate limits',async()=>{
 for(let i=0;i<20;i++)assert.equal((await worker.fetch(request('/api/extract-copy',{auth:false,method:'POST',body:{},headers:{'cf-connecting-ip':'public-rate-test'}}),publicEnv)).status,400);
 assert.equal((await worker.fetch(request('/api/extract-copy',{auth:false,method:'POST',body:{},headers:{'cf-connecting-ip':'public-rate-test'}}),publicEnv)).status,429);
});

test('bilingual title table summarizes three hero benefits and strips all feature benefits',async()=>{
 const source=await readFile(new URL('./fixtures/finished-copy.md',import.meta.url),'utf8');
 const parsed=vm.createContext({});vm.runInContext(await readFile(new URL('../server/structured-copy.js',import.meta.url),'utf8'),parsed);
 const value={modules:JSON.parse(JSON.stringify(parsed.finishedCopyModules(parsed.parseStructuredCopy(source)))),spec_table:{rows:[]}};
 value.modules.forEach(m=>{m.selling_points=['قابلة للطي','إضاءة جانبية','جراب للتخزين'];m.zh_audit.selling_points=['可折叠','侧面灯','收纳套']});
 await mock(async calls=>{
  const r=await worker.fetch(request('/api/extract-copy',{method:'POST',body:{source},headers:{'cf-connecting-ip':'finished-table'}}),env);
  assert.equal(r.status,200);const result=await r.json();assert.equal(calls(),1);assert.equal(result.modules.length,6);
  assert.equal(result.modules[4].zh_audit.title,'红棕木纹手柄');assert.equal(result.modules[4].zh_audit.subtitle,'折叠后装入收纳套');
  assert.equal(result.modules[2].title[0],'لقطع الحبال وتشذيب الأغصان في الرحلات');
  assert.equal(result.modules[0].selling_points.length,3);assert.equal(result.modules[0].zh_audit.selling_points.length,3);
  result.modules.slice(1).forEach(m=>{assert.deepEqual(m.selling_points,[]);assert.deepEqual(m.zh_audit.selling_points,[]);assert.deepEqual(m.icon_assets,[])});
  assert.deepEqual(result.spec_table.rows,[]);
 },value);
});
test('Chinese finished copy retains sourced hero benefits at API boundary',async()=>{
 const value={modules:[{number:'01',heading:'主图',role:'hero',template:'hero',title:['عنوان'],subtitle:['عنوان فرعي'],selling_points:['إضافة'],facts:[],source_evidence:[],needs_confirmation:[],zh_audit:{title:'改写标题',subtitle:'改写副标题',selling_points:['模型增补']}}],spec_table:{rows:[]}};
 await mock(async calls=>{
  const r=await worker.fetch(request('/api/extract-copy',{method:'POST',body:{source:'## 01｜主图\n中文主标题：原始名称\n中文副标题：原始副标题'},headers:{'cf-connecting-ip':'finished-chinese'}}),env);
  assert.equal(r.status,200);const result=await r.json();assert.equal(calls(),1);assert.equal(result.modules[0].zh_audit.title,'原始名称');assert.deepEqual(result.modules[0].selling_points,['إضافة']);assert.equal(result.modules[0].icon_assets.length,1);
 },value);
});
test('translation accepts and preserves zero selling points',async()=>{
 await mock(async()=>{
  const r=await worker.fetch(request('/api/translate-copy',{method:'POST',body:{zh_audit:{title:'标题',subtitle:'副标题',selling_points:[]}},headers:{'cf-connecting-ip':'empty-points-translation'}}),env);
  assert.equal(r.status,200);assert.deepEqual((await r.json()).selling_points,[]);
 },{title:['عنوان'],subtitle:['عنوان فرعي'],selling_points:[]});
});

test('three supplied bilingual hero points bypass model and remain exact',async()=>mock(async calls=>{
 const source='## 01｜主图\n中文主标题：折叠刀\n阿语主标题：سكين\n中文卖点：折叠 • 侧灯 • 收纳套\n阿语卖点：طي • إضاءة • جراب\n\n## 02｜细节\n中文主标题：手柄\n阿语主标题：مقبض';
 const r=await worker.fetch(request('/api/extract-copy',{method:'POST',body:{source},headers:{'cf-connecting-ip':'explicit-hero'}}),env);
 assert.equal(r.status,200);const value=await r.json();assert.equal(calls(),0);assert.deepEqual(value.modules[0].selling_points,['طي','إضاءة','جراب']);assert.deepEqual(value.modules[1].selling_points,[]);
}));

test('finished copy with trailing parameters returns all five translated rows and exact original titles',async()=>{
 const source=await readFile(new URL('fixtures/finished-copy-with-spec.md',import.meta.url),'utf8');
 const shared=await readFile(new URL('../server/structured-copy.js',import.meta.url),'utf8');const context=vm.createContext({});vm.runInContext(shared,context);
 const parsed=context.parseStructuredCopy(source),modules=JSON.parse(JSON.stringify(context.finishedCopyModules(parsed)));
 const extraction={modules:structuredClone(modules),spec_table:{rows:[]}};
 extraction.modules[0].selling_points=['طي','إضاءة','جراب'];extraction.modules[0].zh_audit.selling_points=['可折叠','侧面灯','收纳套'];
 extraction.modules[0].title=['模型擅改标题'];
 const translation={rows:parsed.specRows.map((r,i)=>({label:'المواصفة '+i,value:['22 × 4 × 2 cm','12 × 4 × 2 cm','112 g','فولاذ ومقبض خشبي','جراب نايلون ×1'][i]}))};
 const old=globalThis.fetch;let calls=0;globalThis.fetch=async(url,options)=>{calls++;if(calls===2){const prompt=JSON.parse(options.body).messages.map(m=>m.content).join('');assert.ok(prompt.includes('不锈钢刀刃 | 木纹手柄'));}return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(calls===1?extraction:translation)}}]}));};
 try{const response=await worker.fetch(request('/api/extract-copy',{method:'POST',body:{source},headers:{'cf-connecting-ip':'trailing-specs'}}),env);const value=await response.json();assert.equal(response.status,200,JSON.stringify(value));assert.equal(calls,2);assert.equal(value.modules.length,6);assert.equal(value.spec_table.rows.length,5);
 value.modules.forEach((m,i)=>{assert.deepEqual(m.title,modules[i].title);assert.deepEqual(m.subtitle,modules[i].subtitle);assert.equal(m.zh_audit.title,modules[i].zh_audit.title);});
 assert.deepEqual(value.spec_table.rows.map(r=>r.zh_value),Array.from(parsed.specRows,r=>r.zh_value));assert.equal(value.spec_table.rows[2].source_evidence,'重量：112 g');
 }finally{globalThis.fetch=old;}
});
test('complete hero with explicit parameters only translates parameters, not original copy',async()=>{
 const source='## 01｜主图\n中文主标题：名称\n阿语主标题：اسم\n中文卖点：一点 • 二点 • 三点\n阿语卖点：أول • ثان • ثالث\n\n产品参数表\n重量：112 g';
 await mock(async calls=>{const response=await worker.fetch(request('/api/extract-copy',{method:'POST',body:{source},headers:{'cf-connecting-ip':'hero-spec-only'}}),env);const value=await response.json();assert.equal(response.status,200);assert.equal(calls(),1);assert.equal(value.spec_table.rows[0].zh_value,'112 g');assert.equal(value.modules[0].title[0],'اسم');},{rows:[{label:'الوزن',value:'112 g'}]});
});
