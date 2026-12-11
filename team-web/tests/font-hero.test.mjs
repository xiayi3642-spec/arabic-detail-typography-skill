import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const manifest=JSON.parse(await read('assets/font-library/manifest.json'));
const model=await read('server/hero-model.js');
const ctx=vm.createContext({});vm.runInContext(model,ctx);
const state=m=>JSON.parse(JSON.stringify(ctx.teamHeroState(m)));

test('hero defaults are opt-in, transparent and do not invent product text',()=>{
 const s=state({title:['عنوان'],selling_points:[]});assert.equal(s.selected,false);assert.equal(s.image,'');assert.equal(s.keyword,'');assert.equal(Object.hasOwn(s,'selling_points'),false);
});
test('hero controls clamp restored values and reject invalid colors',()=>{
 const s=state({heroTemplate:{selected:true,position:300,positionY:-10,shade:100,glass:-1,keywordSize:500,ink:'red',accent:'#123ABC',icon:'url(x)',keyword:'x'.repeat(200)}});
 assert.deepEqual([s.position,s.positionY,s.shade,s.glass,s.keywordSize],[100,0,85,0,130]);assert.equal(s.ink,'#FFFFFF');assert.equal(s.accent,'#123ABC');assert.equal(s.icon,'#FFFFFF');assert.equal(s.keyword.length,100);
});
test('hero allows local raster images but rejects remote URLs and SVG',()=>{
 for(const image of ['https://example.com/x.png','javascript:alert(1)','data:image/svg+xml;base64,AAAA','data:image/png;base64,<script>'])assert.equal(state({heroTemplate:{image}}).image,'');
 for(const mime of ['png','jpeg','webp']){const image=`data:image/${mime};base64,AAAA`;assert.equal(state({heroTemplate:{image}}).image,image);}
});
test('font catalog includes exactly 21 references and one Unicode-ready face',()=>{
 assert.equal(manifest.length,21);assert.equal(new Set(manifest.map(f=>f.id)).size,21);const ready=manifest.filter(f=>f.ready);assert.equal(ready.length,1);assert.match(ready[0].name,/AlMothnna/);assert.equal(ready[0].coverage,28);
 for(const f of manifest){assert.ok(f.tags.length);assert.match(f.data,/^data:font\/ttf;base64,/);assert.match(f.sample,/^data:image\/jpeg;base64,/);assert.equal(f.coverage,f.ready?28:0);}
});
function coveredArabic(b){
 const tables={};for(let i=0;i<b.readUInt16BE(4);i++){const p=12+16*i;tables[b.toString('ascii',p,p+4)]=b.readUInt32BE(p+8);}
 const base=tables.cmap,result=new Set();for(let j=0;j<b.readUInt16BE(base+2);j++){const r=base+4+j*8,platform=b.readUInt16BE(r),encoding=b.readUInt16BE(r+2);if(platform!==0&&!(platform===3&&(encoding===1||encoding===10)))continue;const p=base+b.readUInt32BE(r+4),format=b.readUInt16BE(p);if(format!==4)continue;const count=b.readUInt16BE(p+6)/2,end=p+14,start=end+2*count+2,delta=start+2*count,range=delta+2*count;
 for(const char of 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي'){const code=char.codePointAt(0);for(let k=0;k<count;k++){if(code<b.readUInt16BE(start+2*k)||code>b.readUInt16BE(end+2*k))continue;const ro=b.readUInt16BE(range+2*k),d=b.readInt16BE(delta+2*k);let glyph=ro?b.readUInt16BE(range+2*k+ro+2*(code-b.readUInt16BE(start+2*k))):(code+d)&65535;if(ro&&glyph)glyph=(glyph+d)&65535;if(glyph)result.add(code);break;}}
 }return result.size;
}
test('Unicode-ready classification agrees with actual Unicode cmap glyphs',()=>{
 for(const f of manifest)assert.equal(coveredArabic(Buffer.from(f.data.split(',')[1],'base64')),f.ready?28:0,f.name);
});

const fontClient=await read('server/font-library.js');
function fontHarness(saved={}){
 class Node{constructor(){this.children=[];this.dataset={};this.attrs={};this.events={};this.value='';this.style={};}append(...n){this.children.push(...n);}prepend(...n){this.children.unshift(...n);}replaceChildren(...n){this.children=n;}setAttribute(k,v){this.attrs[k]=v;}addEventListener(k,f){(this.events[k]??=[]).push(f);}dispatchEvent(e){this.events[e.type]?.forEach(f=>f({target:this}));}querySelector(s){return this.refs?.[s];}}
 const refs=Object.fromEntries(['.font-library-status','.font-list','.font-tags','[aria-label="搜索字体"]','[aria-label="字体预览文案"]'].map(s=>[s,new Node()]));refs['[aria-label="字体预览文案"]'].value='مرحبا';const root=new Node();root.refs=refs;
 const panel=new Node(),content=new Node(),current=new Node();panel.open=true;panel.refs={'.font-upload-content':content,'[data-font-current]':current};const select=new Node(),buttons=['sans','serif'].map(()=>new Node());const document={body:{dataset:{font:'sans'}},createElement:()=>new Node(),querySelector:s=>s==='.font-upload-panel'?panel:s==='[data-font-catalog]'?{textContent:JSON.stringify(manifest)}:s==='#uploaded-font-select'?select:buttons[/serif/.test(s)?1:0],querySelectorAll:()=>buttons};
 let created=false;document.createElement=()=>{if(!created){created=true;return root;}return new Node();};buttons.forEach((b,i)=>b.click=()=>{document.body.dataset.font=i?'serif':'sans';b.dispatchEvent({type:'click'});});
 const storage=new Map(Object.entries(saved)),uploadedFonts=new Map(),fontSelection={selected:''};const context=vm.createContext({document,window:{addEventListener(){}},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},uploadedFonts,fontSelection,FONT_STATE_STORAGE_KEY:'selection',saveLocalJSON:(k,v)=>storage.set(k,JSON.stringify(v)),fontRestorePromise:Promise.resolve(),loadUploadedFont:async f=>uploadedFonts.set(f.id,f),refreshUploadedFonts(){context.window.refreshTeamFontLibrary?.();},Event:class{constructor(type){this.type=type;}}});
 select.addEventListener('change',()=>fontSelection.selected=select.value);
 vm.runInContext(fontClient,context);
 const click=(selector,data)=>{const n=new Node();n.dataset=data;root.events.click[0]({target:{closest:s=>s===selector?n:null}});return n;};
 return {context,storage,root,refs,panel,content,current,fontSelection,uploadedFonts,click,cards:()=>refs['.font-list'].children,tick:()=>new Promise(r=>setImmediate(r))};
}
test('font library defaults put both builtins before curated fonts',async()=>{
 const h=fontHarness();await h.tick();assert.deepEqual(h.cards().slice(0,3).map(c=>c.dataset.fontId),['builtin-sans','builtin-serif','curated-0']);assert.equal(h.cards().length,23);assert.equal(h.cards().filter(c=>c.children.at(-1).disabled).length,0);assert.equal(h.uploadedFonts.size,21);
});
test('font tag and search filters exclude unrelated fonts',async()=>{
 const h=fontHarness();await h.tick();h.click('[data-font-tag]',{fontTag:'衬线体'});assert.equal(h.cards().length,9);assert.equal(h.cards()[0].dataset.fontId,'builtin-serif');h.refs['[aria-label="搜索字体"]'].value='future';h.refs['[aria-label="搜索字体"]'].dispatchEvent({type:'input'});assert.deepEqual(h.cards().map(c=>c.dataset.fontId),[manifest.find(f=>f.name==='future').id]);
});
test('favorites persist under a browser-specific key and restore on next load',async()=>{
 const h=fontHarness();await h.tick();h.click('[data-favorite]',{favorite:'curated-1'});assert.equal(h.storage.get('hacoo-team-font-favorites-v1'),'["curated-1"]');const next=fontHarness(Object.fromEntries(h.storage));await next.tick();next.click('[data-font-favorites]',{});assert.deepEqual(next.cards().map(c=>c.dataset.fontId),['curated-1']);
});
test('font application directly selects supplied legacy files and restores builtin',async()=>{
 const h=fontHarness();await h.tick();h.click('[data-choose-font]',{chooseFont:'curated-1'});await h.tick();assert.equal(h.fontSelection.selected,'curated-1');h.click('[data-choose-font]',{chooseFont:'curated-0'});await h.tick();assert.equal(h.fontSelection.selected,'curated-0');assert.match(h.refs['.font-library-status'].textContent,/特殊编码/);h.click('[data-choose-font]',{chooseFont:'builtin-serif'});await h.tick();assert.equal(h.fontSelection.selected,'');assert.equal(h.context.document.body.dataset.font,'serif');assert.match(h.refs['.font-library-status'].textContent,/Arabic Editorial/);
});
test('newly uploaded faces appear through the refresh hook',async()=>{
 const h=fontHarness();await h.tick();h.uploadedFonts.set('test-upload',{id:'test-upload',family:'Uploaded_abcd',name:'My font'});h.context.window.refreshTeamFontLibrary();assert.equal(h.cards().at(-1).dataset.fontId,'test-upload');
});
test('hero export waits for tinted icons, embeds fonts and never paints opaque canvas',async()=>{
 const s=await read('server/hero-template.js');assert.match(s,/await c\._heroIconPromise/);assert.match(s,/await loadFontCss\(\)/);assert.match(s,/canvas.width=2000;canvas.height=2672/);assert.match(s,/background:transparent/);assert.match(s,/a\.removeAttribute\('tabindex'\)/);assert.doesNotMatch(s,/canvas.getContext\('2d'\)\.fillRect/);assert.match(s,/uploads\.set\(m,\{\}\);m.heroTemplate.image=''/);
});
test('build routes selected hero exports and retains safe text edits',async()=>{
 const built=await read('site/index.html');for(const attr of ['data-team-font-library-client','data-team-hero-client','data-team-hero-model'])assert.ok(built.includes(attr));assert.match(built,/if\(card\._moduleData\?\.heroTemplate\?\.selected\)return window.exportTeamHero\(card\)/);assert.match(built,/arPoints:\(m.labels\|\|m.selling_points\|\|\[\]\)\.join/);
});
test('hero benefit edits update section copy without duplicating old lines',async()=>{
 const shared=vm.createContext({});vm.runInContext(await read('server/structured-copy.js'),shared);const source='## 01｜主图\n阿语主标题：عنوان\n阿语卖点：قديم • ثان • ثالث\n\n## 02｜细节\n阿语主标题：تفاصيل';const changed=shared.updateFinishedCopySection(source,'01',{arPoints:'جديد • ثان • ثالث'},'主图');assert.match(changed,/阿语卖点：جديد • ثان • ثالث/);assert.equal(changed.includes('قديم'),false);assert.match(changed,/## 02｜细节/);
});

test('saved HTML discards the prior rendered font library before mounting',()=>{
 assert.match(fontClient,/panel\.querySelectorAll\?\.\('\.font-library'\)\.forEach\(node=>node\.remove\(\)\)/);
});

test('font coverage warnings never masquerade as browser load errors or gate selection',()=>{
 assert.doesNotMatch(fontClient,/choose\.disabled=!f\.ready|if\(!f\?\.ready\)return|旧编码 · 暂不可应用/);
 assert.match(fontClient,/await Promise\.all\(catalog\.map/);
 assert.match(fontClient,/实时文字可能使用替代字体/);
});

test('entire font area starts collapsed and selected font summary stays in sync',async()=>{
 const h=fontHarness();await h.tick();assert.equal(h.panel.open,false);assert.equal(h.content.children[0],h.root);assert.match(h.current.textContent,/Almarai/);
 h.click('[data-choose-font]',{chooseFont:'builtin-serif'});await h.tick();assert.match(h.current.textContent,/Arabic Editorial/);
 h.click('[data-choose-font]',{chooseFont:'curated-0'});await h.tick();assert.ok(h.current.textContent.includes(manifest[0].name));
 const html=await read('site/index.html');assert.match(html,/<details class="font-upload-panel"/);assert.match(html,/<summary class="font-panel-summary">/);assert.match(html,/font-upload-panel:not\(\[open\]\)>\.font-upload-content/);
});
