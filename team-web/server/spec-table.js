(() => {
 'use strict';
 const STORAGE='arabic-typography-team-spec-table-v1';
 const template=document.querySelector('#team-spec-template');
 const host=document.querySelector('.gallery');
 if(!template||!host)return;
 host.querySelectorAll('.spec-card').forEach(el=>el.remove());
 const card=template.content.firstElementChild.cloneNode(true);host.append(card);
 const art=card.querySelector('.spec-artboard'), body=card.querySelector('tbody'), zh=card.querySelector('[data-spec-zh]');
 const actions=document.createElement('div');actions.className='spec-actions';
 function button(text,action){const b=document.createElement('button');b.type='button';b.textContent=text;b.dataset.specAction=action;actions.append(b);return b}
 const translate=button('一键翻译并同步','translate');button('添加参数','add');
 const status=document.createElement('span');status.className='spec-status';status.setAttribute('role','status');
 card.querySelector('.meta').append(actions,status);
 const blank=()=>({rows:[],palette:{left:'#F0F1E9',right:'#E2E6D7',text:'#343D2C'},stage:'light'});
 let state=blank(),revision=0,busy=false;
 const western=s=>String(s??'').replace(/[٠-٩۰-۹]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)>=0?'٠١٢٣٤٥٦٧٨٩'.indexOf(c):'۰۱۲۳۴۵۶۷۸۹'.indexOf(c)));
 function clean(data){
  const result=blank();
  if(Array.isArray(data?.rows))result.rows=data.rows.slice(0,20).filter(r=>r&&typeof r==='object').map(r=>({label:western(r.label).slice(0,1000),value:western(r.value).slice(0,1000),zh_label:String(r.zh_label??'').slice(0,1000),zh_value:String(r.zh_value??'').slice(0,1000),source_evidence:String(r.source_evidence??'').slice(0,2000)}));
  for(const key of ['left','right','text'])if(/^#[\da-f]{6}$/i.test(data?.palette?.[key]))result.palette[key]=data.palette[key];
  if(['light','dark','transparent'].includes(data?.stage))result.stage=data.stage;
  return result;
 }
 function persist(){
  const value=JSON.stringify(state);let embedded=document.querySelector('[data-team-spec-state]');
  if(!embedded){embedded=document.createElement('script');embedded.type='application/json';embedded.dataset.teamSpecState='true';document.body.append(embedded)}
  embedded.textContent=value.replaceAll('<','\\u003c');
  try{localStorage.setItem(STORAGE,value)}catch{status.textContent='浏览器存储已满，请保存当前 HTML 备份'}
 }
 function fit(){if(card.hidden)return;const scale=card.querySelector('.preview').clientWidth/1000;art.style.setProperty('--spec-scale',scale);card.querySelector('.preview').style.height=Math.ceil(art.offsetHeight*scale)+'px'}
 function font(){const custom=uploadedFonts.get(fontSelection.selected);art.style.fontFamily=custom?`"${custom.family}",Almarai,Arial,sans-serif`:(document.body.dataset.font==='serif'?'"Arabic Editorial",Almarai,Arial,sans-serif':'Almarai,Arial,sans-serif');fit()}
 function appearance(){
  for(const key of ['left','right','text']){art.style.setProperty('--spec-'+key,state.palette[key]);card.querySelector(`[data-spec-color="${key}"]`).value=state.palette[key];card.querySelector(`[data-spec-hex="${key}"]`).value=state.palette[key]}
  card.dataset.stage=state.stage;card.querySelectorAll('[data-spec-stage]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.specStage===state.stage)));
 }
 function render(){
  card.hidden=!state.rows.length;body.replaceChildren();zh.replaceChildren();
  state.rows.forEach((row,i)=>{
   const tr=document.createElement('tr');
   for(const key of ['label','value']){const cell=document.createElement(key==='label'?'th':'td');cell.textContent=row[key];cell.contentEditable='true';cell.dataset.specRow=i;cell.dataset.specField=key;cell.setAttribute('aria-label',`参数 ${i+1} 阿语${key==='label'?'名称':'内容'}`);tr.append(cell)}body.append(tr);
   const line=document.createElement('div');line.className='spec-row-editor';
   for(const key of ['zh_label','zh_value']){const input=document.createElement('input');input.type='text';input.value=row[key];input.maxLength=1000;input.dataset.specRow=i;input.dataset.specField=key;input.setAttribute('aria-label',`参数 ${i+1} 中文${key==='zh_label'?'名称':'内容'}`);input.placeholder=key==='zh_label'?'已确认参数名称':'已确认参数内容';line.append(input)}
   const remove=document.createElement('button');remove.type='button';remove.textContent='×';remove.dataset.specRemove=i;remove.setAttribute('aria-label',`删除参数 ${i+1}`);line.append(remove);zh.append(line);
  });appearance();font();requestAnimationFrame(fit);
 }
 function syncBrief(){
  const input=document.querySelector('#brief-input');if(!input)return;
  const block=state.rows.length?'<!-- team-spec:start -->\n## 产品参数表\n'+state.rows.map(r=>`${r.zh_label}：${r.zh_value}\n阿语：${r.label} | ${r.value}`).join('\n')+'\n<!-- team-spec:end -->':'';
  const original=input.value.replace(/\n*<!-- team-spec:start -->[\s\S]*?<!-- team-spec:end -->/g,'').trimEnd();
  input.value=original+(block?'\n\n'+block:'');input.dispatchEvent(new Event('input',{bubbles:true}));
 }
 window.setTeamSpecTable=data=>{revision++;state=clean(data);status.textContent='';render();persist()};
 window.hasTeamSpecSource=source=>/产品信息|产品参数|规格表|参数表|材质[：:]|数量[：:]|包装[：:]/.test(source);
 card.addEventListener('input',event=>{
  const el=event.target,index=Number(el.dataset.specRow),key=el.dataset.specField;
  if(key&&state.rows[index]){state.rows[index][key]=key.startsWith('zh_')?el.value:western(el.innerText);revision++;persist();if(key.startsWith('zh_'))status.textContent='中文已修改，点击“一键翻译并同步”更新阿语';else syncBrief();fit();return}
  const color=el.dataset.specColor||el.dataset.specHex;if(!color)return;let value=el.value.trim();if(!value.startsWith('#'))value='#'+value;if(/^#[\da-f]{3}$/i.test(value))value='#'+[...value.slice(1)].map(c=>c+c).join('');if(!/^#[\da-f]{6}$/i.test(value))return;state.palette[color]=value.toUpperCase();appearance();persist();
 });
 card.addEventListener('paste',event=>{if(!event.target.isContentEditable)return;event.preventDefault();document.execCommand('insertText',false,event.clipboardData.getData('text/plain'))});
 async function translateRows(){
  if(busy)return;busy=true;translate.disabled=true;status.textContent='正在翻译参数表…';
  const current=revision;
  try{const result=await window.layoutCopyRequest('/api/translate-spec',{rows:state.rows.map(r=>({zh_label:r.zh_label,zh_value:r.zh_value}))});
   if(current!==revision){status.textContent='翻译期间内容发生变化，未覆盖新修改，请重新翻译';return}
   if(!Array.isArray(result.rows)||result.rows.length!==state.rows.length||result.rows.some(r=>!r.label?.trim()||!r.value?.trim()))throw Error('翻译不完整，原文已保留');
   state.rows=state.rows.map((r,i)=>({...r,label:western(result.rows[i].label),value:western(result.rows[i].value)}));revision++;render();persist();syncBrief();status.textContent='已同步阿语参数表和上方文案';
  }catch(error){status.textContent=error.message}finally{busy=false;translate.disabled=false}
 }
 async function exportTable(){
  await copyDeadline(fontRestorePromise,10000,'字体恢复超时');await copyDeadline(document.fonts.ready,10000,'字体加载超时');font();
  const height=Math.ceil(art.offsetHeight);if(height>6000)throw Error('参数表过长，请减少行数后重试');
  const clone=art.cloneNode(true);clone.style.transform='none';clone.style.position='relative';clone.style.height=height+'px';clone.style.minHeight='0';clone.style.alignItems='flex-start';clone.style.padding='40px 50px';clone.querySelectorAll('[contenteditable]').forEach(c=>c.removeAttribute('contenteditable'));
  const surface=document.createElement('div');surface.setAttribute('xmlns','http://www.w3.org/1999/xhtml');surface.style.cssText=`width:1000px;height:${height}px;background:transparent`;
  const style=document.createElement('style');style.textContent=(await loadFontCss())+'\n'+document.querySelector('[data-team-spec-style]').textContent;surface.append(style,clone);
  const markup=new XMLSerializer().serializeToString(surface),image=new Image();
  await copyDeadline(new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('参数表图像渲染失败'));image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="${height}" viewBox="0 0 1000 ${height}"><foreignObject width="1000" height="${height}">${markup}</foreignObject></svg>`)}),15000,'参数表渲染超时，请重试');
  const canvas=document.createElement('canvas');canvas.width=2400;canvas.height=Math.ceil(height*2.4);const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,canvas.width,canvas.height);
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;let visible=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i])visible++;if(!visible||visible===pixels.length/4)throw Error('参数表透明图校验失败');
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('PNG 生成失败')),'image/png'));
 }
 card.querySelector('.spec-copy-png').addEventListener('click',async event=>{
  const b=event.currentTarget;if(b.disabled)return;b.disabled=true;b.setAttribute('aria-busy','true');
  try{if(!navigator.clipboard?.write||typeof ClipboardItem==='undefined')throw Error('当前浏览器不支持图片复制，请使用最新版 Chrome 或 Edge 浏览器');const png=copyDeadline(exportTable(),25000,'参数表生成超时');png.catch(()=>{});await copyDeadline(navigator.clipboard.write([new ClipboardItem({'image/png':png})]),30000,'剪贴板响应超时');notify('已复制参数表 2400px 透明 PNG');b.dataset.state='done'}catch(error){notify('复制未完成：'+(error.name==='NotAllowedError'?'请允许剪贴板权限，保持页面在前台并再次点击复制':error.message))}finally{b.disabled=false;b.removeAttribute('aria-busy');setTimeout(()=>delete b.dataset.state,1600)}
 });
 card.addEventListener('click',async event=>{
  const b=event.target.closest('button');if(!b)return;
  if(b.dataset.specRemove!==undefined){state.rows.splice(Number(b.dataset.specRemove),1);revision++;render();persist();syncBrief();return}
  if(b.dataset.specStage){state.stage=b.dataset.specStage;appearance();persist();return}
  if(b.hasAttribute('data-spec-copy-zh')){try{await navigator.clipboard.writeText(['产品参数表',...state.rows.map(r=>r.zh_label+'：'+r.zh_value)].join('\n'));notify('已复制参数表中文')}catch{notify('复制未完成，请选中文案手动复制')}return}
  if(b.dataset.specAction==='translate')return translateRows();
  if(b.dataset.specAction==='add'){if(state.rows.length>=20){notify('参数表最多 20 行');return}state.rows.push({label:'',value:'',zh_label:'',zh_value:'',source_evidence:''});revision++;render();persist();return}
 });
 new ResizeObserver(fit).observe(card.querySelector('.preview'));
 new MutationObserver(font).observe(document.body,{attributes:true,attributeFilter:['data-font']});document.querySelector('#uploaded-font-select')?.addEventListener('change',font);fontRestorePromise.then(font);document.fonts.ready.then(fit);
 try{const embedded=document.querySelector('[data-team-spec-state]');state=clean(JSON.parse(embedded?.textContent||localStorage.getItem(STORAGE)||'null'))}catch{}
 render();
})();
