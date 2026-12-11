import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const client=await read('server/comparison-client.js');
function harness(){
 const listeners={},pending=[],notices=[];
 const m={number:'02',comparison:{selected:true,images:{left:'old-left',right:'old-right'},colors:{background:'#7E8069'}}};
 let stored=JSON.stringify({modules:[m]});
 const card={_moduleData:m,isConnected:true};
 const slot=side=>({dataset:{comparisonImage:side},attributes:{},closest:sel=>sel==='[data-comparison-image]'?slots[side]:sel==='.generated-card'?card:null,setAttribute(name,value){this.attributes[name]=value;},focus(){}});
 const slots={left:slot('left'),right:slot('right')};
 const gallery={querySelectorAll:sel=>sel==='[data-comparison-image]'?Object.values(slots):[],addEventListener(name,fn){(listeners[name]??=[]).push(fn);}};
 const document={querySelector:sel=>sel==='.gallery'?gallery:null,body:{dataset:{}},fonts:{ready:{then(){}}},createElement(name){assert.equal(name,'canvas');return {getContext:()=>({drawImage(){}}),toDataURL:()=>`data:image/png;base64,${pending.find(p=>p.decoded)?.id||'new'}`};}};
 class FakeImage{constructor(){this.width=2800;this.height=1400;}decode(){return new Promise(resolve=>{const item={id:this.src,resolve:()=>{item.decoded=true;resolve();}};pending.push(item);});}}
 const context=vm.createContext({document,window:{},MutationObserver:class{observe(){}},localStorage:{getItem:()=>stored,setItem:(_key,v)=>stored=v},MODULES_STORAGE_KEY:'draft',notify:v=>notices.push(v),Image:FakeImage,URL:{createObjectURL:f=>f.id||'image',revokeObjectURL(){}}});
 vm.runInContext(client,context);
 const emit=async(name,event)=>{for(const fn of listeners[name]||[])await fn(event);};
 const paste=(target,file={type:'image/png',size:30,id:'pasted'})=>{const event={target,prevented:false,preventDefault(){this.prevented=true;},clipboardData:{items:[{kind:'file',type:file.type,getAsFile:()=>file}],files:[file]}};return {event,run:()=>emit('paste',event)};};
 const flush=()=>new Promise(resolve=>setImmediate(resolve));
 return {m,card,slots,emit,paste,pending,notices,flush,stored:()=>JSON.parse(stored)};
}
test('click and keyboard selection highlight only the chosen comparison image',async()=>{
 const h=harness();await h.emit('click',{target:h.slots.left});assert.equal(h.slots.left.attributes['aria-pressed'],'true');assert.equal(h.slots.right.attributes['aria-pressed'],'false');
 let prevented=false;await h.emit('keydown',{target:h.slots.right,key:' ',preventDefault(){prevented=true;}});assert.equal(prevented,true);assert.equal(h.slots.left.attributes['aria-pressed'],'false');assert.equal(h.slots.right.attributes['aria-pressed'],'true');
});
test('paste does nothing without a selected slot, or inside a text editor',async()=>{
 const h=harness();const neutral={closest:()=>null};let p=h.paste(neutral);await p.run();assert.equal(p.event.prevented,false);assert.equal(h.pending.length,0);
 await h.emit('click',{target:h.slots.left});p=h.paste({closest:s=>s==='input,textarea,[contenteditable]'?{}:null});await p.run();assert.equal(p.event.prevented,false);assert.equal(h.pending.length,0);
});
test('pasted image updates and persists only the selected side',async()=>{
 const h=harness();await h.emit('click',{target:h.slots.right});const p=h.paste(h.slots.right);await p.run();assert.equal(p.event.prevented,true);h.pending[0].resolve();await h.flush();assert.equal(h.m.comparison.images.left,'old-left');assert.match(h.m.comparison.images.right,/^data:image\/png/);assert.equal(h.stored().modules[0].comparison.images.right,h.m.comparison.images.right);
});
test('paste does not hijack when the chosen module is detached or deselected',async()=>{
 for(const change of [h=>h.card.isConnected=false,h=>h.m.comparison.selected=false]){const h=harness();await h.emit('click',{target:h.slots.left});change(h);const p=h.paste(h.slots.left);await p.run();assert.equal(p.event.prevented,false);assert.equal(h.pending.length,0);}
});
test('image size/type validation preserves current image',async()=>{
 for(const file of [{type:'image/svg+xml',size:10},{type:'image/png',size:21*1024*1024}]){const h=harness();await h.emit('click',{target:h.slots.left});await h.paste(h.slots.left,file).run();assert.equal(h.m.comparison.images.left,'old-left');assert.equal(h.pending.length,0);assert.match(h.m.comparison.status,/20 MB/);}
});
test('late image decoding cannot override a more recent file selection',async()=>{
 const h=harness();const input={dataset:{comparisonFile:'left'},files:[{type:'image/png',size:1,id:'first'}],value:'first',closest:()=>h.card,hasAttribute:()=>false};const first=h.emit('change',{target:input});
 const secondInput={...input,files:[{type:'image/png',size:1,id:'second'}]};const second=h.emit('change',{target:secondInput});h.pending[1].resolve();await second;const current=h.m.comparison.images.left;h.pending[0].resolve();await first;assert.equal(h.m.comparison.images.left,current);assert.equal(input.value,'');assert.equal(secondInput.value,'');
});
test('comparison HEX input updates valid values, rejects malformed values, and saves',async()=>{
 const h=harness(),el={dataset:{comparisonHex:'background'},value:'#abcdef',closest:()=>h.card,hasAttribute:()=>false};await h.emit('input',{target:el});assert.equal(h.m.comparison.colors.background,'#ABCDEF');el.value='oops';await h.emit('change',{target:el});assert.equal(el.value,'#ABCDEF');assert.equal(h.notices.length,1);assert.equal(h.stored().modules[0].comparison.colors.background,'#ABCDEF');
});
test('built controls use circular pickers plus HEX with tooltip labels and export-safe selection',async()=>{
 const [css,source,built]=await Promise.all([read('server/card-colors.css'),read('skill-source/layout-showcase.html'),read('site/index.html')]);
 assert.match(css,/border-radius:50%/);assert.match(css,/spec-color>span\{display:none\}/);assert.match(source,/swatch\.dataset\.cardColorSwatch=role/);assert.match(source,/if\(swatch\)swatch\.value=input\.value/);assert.ok(built.includes('<style data-team-card-colors>'));
 assert.ok(client.includes("el.removeAttribute('aria-pressed')"));assert.match(await read('server/comparison.css'),/cmp-tag\{border-radius:9999px!important\}/);
});
