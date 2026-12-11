import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {createIconifyClient,searchModules,resolveModules,framedSvg} from './iconify-icons.mjs';
import {fillCopyIcons,runCompatibleApi} from '../ai-copy-server.mjs';
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16v16H4z"/></g></svg>';
const modules=[{role:'hero',template:'hero',selling_points:['حقيبة','مجهول','غداء'],icon_queries:['bag','unknown','lunch']}];
let calls=[];
const client=createIconifyClient({fetchImpl:async url=>{
  calls.push(String(url));
  if(String(url).includes('/search?')) {
    const query=new URL(url).searchParams.get('query');assert.equal(new URL(url).searchParams.get('prefixes'),'lucide');
    return new Response(JSON.stringify({icons:query==='unknown'?[]:['lucide:shopping-bag','tabler:bag','lucide:utensils']}));
  }
  return new Response(svg);
}});
const slots=await searchModules(modules,client);
assert.equal(slots.length,3);assert.equal(slots[0].candidates.includes('tabler:bag'),false);
const selected=[{slot:'0:0',id:'lucide:shopping-bag'},{slot:'0:1',id:''},{slot:'0:2',id:'lucide:invented'}];
const filled=await resolveModules(modules,slots,selected,client);
assert.equal(filled[0].icon_assets[0].status,'matched');assert.match(filled[0].icon_assets[0].png,/^data:image\/png;base64,/);
assert.equal(filled[0].icon_assets[1].status,'placeholder');assert.equal(filled[0].icon_assets[2].status,'placeholder');
assert.equal(calls.some(url=>url.includes('invented.svg')),false);
const down=createIconifyClient({fetchImpl:async()=>{throw Error('offline')}});
const offline=await fillCopyIcons({modules},{},down);assert.equal(offline.modules[0].icon_assets.every(a=>a.status==='placeholder'),true);
const failedSelect=await fillCopyIcons({modules},{},client,async()=>{throw Error('AI down')});assert.equal(failedSelect.modules[0].icon_assets.every(a=>a.status==='placeholder'),true);
const selectedByAI=await fillCopyIcons({modules},{},client,async(prompt,config,schema)=>{assert.match(prompt,/candidates/);assert.ok(schema.properties.selections);return {selections:selected}});
assert.equal(selectedByAI.modules[0].icon_assets[0].status,'matched');
const bad=createIconifyClient({fetchImpl:async url=>new Response(String(url).includes('/search?')?'{}':'<svg><script>alert(1)</script></svg>')});
assert.equal((await resolveModules(modules,slots,selected,bad))[0].icon_assets[0].status,'placeholder');
for(const unsafe of ['<script/>','<image href="https://evil"/>','<path onclick="alert(1)"/>','<!DOCTYPE svg>','<g style="color:red"/>','<path fill="url(#x)"/>','<use href="#x"/>'])assert.throws(()=>framedSvg(svg.replace('<path d="M4 4h16v16H4z"/>',unsafe)));
assert.match(framedSvg(svg),/stroke-width="1.5"/);
// Provider compatibility without using live configuration or sending secrets.
const originalFetch=globalThis.fetch;let attempts=0;
globalThis.fetch=async(url,options)=>{attempts++;const body=JSON.parse(options.body);assert.equal(body.model,'mock');if(body.response_format?.type==='json_schema')return new Response(JSON.stringify({error:{message:'unsupported response_format'}}),{status:400});return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({modules})}}]}))};
assert.deepEqual((await runCompatibleApi('mock',{baseUrl:'http://127.0.0.1:9999/v1',model:'mock',apiKey:'mock-test-not-a-secret'})).modules,modules);assert.equal(attempts,2);globalThis.fetch=originalFetch;
const htmlPaths=[new URL('../layout-showcase.html',import.meta.url)];
if(process.env.ARABIC_TYPOGRAPHY_TEST_HTML) htmlPaths.push(process.env.ARABIC_TYPOGRAPHY_TEST_HTML);
for(const path of htmlPaths){
 const html=await fs.readFile(path,'utf8');let count=0;
 for(const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){if(/type=["']application\/json/.test(match[1]))continue;new vm.Script(match[2]);count++;}
 assert.ok(count>=2);assert.ok(!/class="brief-panel">\s*<details open>/.test(html));assert.ok(!html.includes("const local = localBriefCandidate(source);"));
}
console.log('PASS: actual sharp PNG, search filtering, correct match, empty/invented IDs, offline/AI/download/SVG fallbacks, provider compatibility, HTML syntax and collapsed fallback');
