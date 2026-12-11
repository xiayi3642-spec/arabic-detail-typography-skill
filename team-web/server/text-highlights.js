// One emphasis per page. Two distinct confirmed parameter values may each get one.
(function(root){
 const units='ملليلتر|مليلتر|ميليلتر|كيلوغرام|كيلوجرام|ملليغرام|غرام|جرام|سنتيمتر|مليمتر|كيلومتر|لترات|لتر|كجم|كغ|مل|سم|مم|متر|قطعة|قطع|ساعة|ساعات|دقيقة|دقائق|واط|وات|فولت|مللي\u0020?أمبير\u0020?ساعة|mAh|kWh|kg|mg|ml|cm|mm|km|GB|TB|Hz|W|V|L|g|m|%|٪';
 const parameter=new RegExp('[0-9٠-٩۰-۹]+(?:[.,٫][0-9٠-٩۰-۹]+)?\\s*(?:'+units+')(?![\\p{L}\\p{N}])','giu');
 const unitGroups={
  ml:['ملليلتر','مليلتر','ميليلتر','مل'],kg:['كيلوغرام','كيلوجرام','كجم','كغ'],mg:['ملليغرام'],g:['غرام','جرام'],
  cm:['سنتيمتر','سم'],mm:['مليمتر','مم'],km:['كيلومتر'],m:['متر'],l:['لترات','لتر'],
  piece:['قطعة','قطع'],hour:['ساعة','ساعات'],minute:['دقيقة','دقائق'],w:['واط','وات'],v:['فولت'],mah:['ملليأمبيرساعة'],percent:['%','٪']
 };
 const unitAliases=new Map(Object.entries(unitGroups).flatMap(([key,aliases])=>[key,...aliases].map(alias=>[alias,key])));
 const normalized=text=>{
  const value=text.toLowerCase().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/[\s]/g,'').replace(/[,٫]/g,'.');
  const parts=value.match(/^(\d+(?:\.\d+)?)(.*)$/);
  return parts?Number(parts[1])+':'+(unitAliases.get(parts[2])||parts[2]):value;
 };
 function planTypographyHighlights(title=[],subtitle=[],options={}){
  const lines=[...title.map((text,index)=>({field:'title',index,text:String(text)})),...subtitle.map((text,index)=>({field:'subtitle',index,text:String(text)}))];
  const values=[],seen=new Set();
  for(const line of lines){parameter.lastIndex=0;for(const m of line.text.matchAll(parameter)){const key=normalized(m[0]);if(seen.has(key))continue;seen.add(key);values.push({...line,start:m.index,end:m.index+m[0].length,value:m[0],kind:'parameter'});}}
  if(values.length)return values.slice(0,options.allowTwoParameters===false?1:2);
  const preferred=['كريستالية','الضوء','دافئة','مختلفة','المختلفة'];
  const candidates=lines.filter(x=>x.field==='title').flatMap(line=>[...line.text.matchAll(/[\p{L}\p{M}]+/gu)].filter(m=>/[\u0600-\u06ff]/.test(m[0])).map(m=>({...line,start:m.index,end:m.index+m[0].length,value:m[0],kind:'word'})));
  candidates.sort((a,b)=>(preferred.includes(b.value)?1:0)-(preferred.includes(a.value)?1:0)||b.value.length-a.value.length);
  return candidates.slice(0,1);
 }
 root.planTypographyHighlights=planTypographyHighlights;
 if(typeof document==='undefined')return;
 const pending=new Set();let queued=false;
 function containers(card,field){const el=card.querySelector('.'+field);if(!el)return [];return el.querySelectorAll(':scope > .line').length?[...el.querySelectorAll(':scope > .line')]:[el];}
 function apply(card){
  if(!card||card.classList.contains('imported-card'))return;
  const active=document.activeElement;if(active?.isContentEditable&&card.contains(active)&&active.closest('.title,.subtitle'))return;
  const title=containers(card,'title'),subtitle=containers(card,'subtitle');
  const picks=planTypographyHighlights(title.map(x=>x.textContent),subtitle.map(x=>x.textContent),{allowTwoParameters:!card._moduleData?.needs_confirmation?.length});
  [...title,...subtitle].forEach(el=>el.querySelectorAll('.highlight').forEach(span=>span.replaceWith(document.createTextNode(span.textContent))));
  for(const pick of picks){const el=(pick.field==='title'?title:subtitle)[pick.index];if(!el)continue;el.normalize();const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let node,offset=0;
   while(node=walker.nextNode()){const end=offset+node.textContent.length;if(pick.start>=offset&&pick.end<=end){const range=document.createRange();range.setStart(node,pick.start-offset);range.setEnd(node,pick.end-offset);const span=document.createElement('span');span.className='highlight';range.surroundContents(span);break}offset=end;}
  }
 }
 root.applyCardTextHighlights=apply;
 root.scheduleCardTextHighlights=card=>{if(!card)return;pending.add(card);if(queued)return;queued=true;queueMicrotask(()=>{queued=false;for(const c of pending)apply(c);pending.clear()})};
 document.addEventListener('focusout',e=>{if(e.target.closest?.('.title,.subtitle'))root.scheduleCardTextHighlights(e.target.closest('.card'))});
 document.addEventListener('DOMContentLoaded',()=>document.querySelectorAll('.card').forEach(root.scheduleCardTextHighlights));
})(typeof window==='undefined'?globalThis:window);
