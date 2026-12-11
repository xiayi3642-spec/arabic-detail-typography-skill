// The selection pipeline lives on our server; no model key or arbitrary SVG from a model.
(()=>{
 const jobs=new Set(), pending=new WeakMap();
 const points=m=>(m.labels?.length?m.labels:m.selling_points||[]);
 const fingerprint=m=>JSON.stringify([points(m),m.zh_audit?.selling_points||[]]);
 const cards=m=>[...gallery.querySelectorAll('.generated-card')].filter(c=>c._moduleData===m);
 function message(m,text){cards(m).forEach(c=>{let el=c.querySelector('[data-icon-message]');if(!el){el=document.createElement('p');el.dataset.iconMessage='';el.setAttribute('role','status');el.style.cssText='grid-column:1/-1;margin:0;color:#777b74;font:12px/1.6 system-ui';c.querySelector('.meta').append(el)}el.textContent=text})}
 function persist(m){try{const work=JSON.parse(localStorage.getItem(MODULES_STORAGE_KEY)||'null');if(work?.modules){const at=work.modules.findIndex(x=>String(x.number)===String(m.number));if(at>=0)work.modules[at]=m;localStorage.setItem(MODULES_STORAGE_KEY,JSON.stringify(work))}}catch{message(m,'图标已更新，本机保存失败，请保存 HTML')}}
 async function render(m){await Promise.all(cards(m).map(async c=>{syncHeroPngIcons(c);await c._iconRenderPromise}));persist(m)}
 async function match(m,force=false){
  if(!m||m.role!=='hero'||!points(m).length||!cards(m).length)return;
  const missing=points(m).map((_,i)=>force||!(m.iconAssets?.[i]?.status==='matched'&&(m.iconAssets[i].png||m.iconAssets[i].svg)));
  if(!missing.some(Boolean)){await render(m);return}
  if(!['http:','https:'].includes(location.protocol)){await render(m);message(m,'离线模式：保留已保存图标；联网后可重新匹配');return}
  const stamp=fingerprint(m),current=pending.get(m);
  if(current?.stamp===stamp)return current.promise;
  const task=(async()=>{
   message(m,'正在为首图卖点匹配图标…');
   try{
    const result=await window.layoutCopyRequest('/api/match-icons',{modules:[{number:m.number,heading:m.heading,labels:points(m),zh_audit:{selling_points:m.zh_audit?.selling_points||[]}}]});
    if(!cards(m).length||fingerprint(m)!==stamp)return;
    const resolved=result.modules?.[0];if(!resolved||!Array.isArray(resolved.icon_assets)||resolved.icon_assets.length!==points(m).length)throw Error('图标结果格式无效');
    m.iconAssets||=[];m.iconKeys||=[];m.iconQueries||=[];
    missing.forEach((needed,i)=>{if(needed){m.iconAssets[i]=resolved.icon_assets[i];m.iconKeys[i]=resolved.icon_keys?.[i]||'';m.iconQueries[i]=resolved.icon_queries?.[i]||''}});
    await render(m);if(fingerprint(m)!==stamp)return;
    const count=m.iconAssets.filter(a=>a?.status==='matched').length;
    message(m,count===points(m).length?'首图图标已匹配 · Lucide':'已匹配 '+count+'/'+points(m).length+' 个图标，其余保留占位');
   }catch{if(cards(m).length&&fingerprint(m)===stamp)message(m,'图标暂未匹配，文案已保留；可点击“重新匹配图标”重试')}
  })();
  pending.set(m,{stamp,promise:task});jobs.add(task);
  try{await task}finally{jobs.delete(task);if(pending.get(m)?.promise===task)pending.delete(m)}
 }
 window.matchTeamIcons=(modules,force=false)=>Promise.all([...new Set(modules)].map(m=>match(m,force)));
 window.waitForTeamIcons=async()=>{while(jobs.size)await Promise.allSettled([...jobs]);await Promise.all([...gallery.querySelectorAll('.generated-card')].map(c=>c._iconRenderPromise));};
 function controls(){gallery.querySelectorAll('.generated-card').forEach(c=>{
  const existing=c.querySelector('[data-rematch-icons]');
  if(c._moduleData?.role!=='hero'||!points(c._moduleData).length){existing?.remove();return}
  if(existing)return;
  const actions=c.querySelector('.copy-editor-actions');if(!actions)return;
  const button=document.createElement('button');button.type='button';button.dataset.rematchIcons='';button.textContent='重新匹配图标';actions.append(button);
 })}
 gallery.addEventListener('click',async e=>{const button=e.target.closest('[data-rematch-icons]');if(!button)return;button.disabled=true;try{await window.matchTeamIcons([button.closest('.card')._moduleData],true)}finally{button.disabled=false}});
 new MutationObserver(controls).observe(gallery,{childList:true,subtree:true});controls();
 // Previously saved projects use their embedded PNGs; a page load alone does not spend model quota.
 Promise.all([...gallery.querySelectorAll('.generated-card')].map(async c=>{syncHeroPngIcons(c);await c._iconRenderPromise})).then(()=>{[...new Set([...gallery.querySelectorAll('.generated-card')].map(c=>c._moduleData))].filter(Boolean).forEach(persist)});
})();
