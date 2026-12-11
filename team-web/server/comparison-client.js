/* Local, module-scoped comparison editor. Pictures are never assumed to depict a new product. */
(() => {
 const gallery=document.querySelector('.gallery');if(!gallery)return;
 const busy=new WeakSet(),uploads=new WeakMap();let queued=false;let activeImage=null;
 const cards=()=>[...gallery.querySelectorAll('.generated-card')].filter(c=>c._moduleData&&isComparisonModule(c._moduleData));
 const twins=m=>cards().filter(c=>c._moduleData===m);
 const text=v=>String(v??'').replace(/\u00a0/g,' ').trim();
 function save(m){
  try{
   const work=JSON.parse(localStorage.getItem(MODULES_STORAGE_KEY)||'null');
   if(work?.modules){const i=work.modules.findIndex(v=>String(v.number)===String(m.number));if(i>=0){work.modules[i]=m;localStorage.setItem(MODULES_STORAGE_KEY,JSON.stringify(work));}}
  }catch{m.comparison.status='本机空间不足，当前修改尚未持久保存。请减少图片大小后重试，或保持本页打开。';notify(m.comparison.status);}
  const embedded=document.querySelector('[data-iconify-modules]');if(embedded){try{const modules=JSON.parse(embedded.textContent);const i=modules.findIndex(v=>String(v.number)===String(m.number));if(i>=0){modules[i]=m;embedded.textContent=JSON.stringify(modules).replaceAll('<','\\u003c');}}catch{}}
 }
 function syncSource(m){
  const values={zhTitle:m.zh_audit?.title||'',zhSubtitle:m.zh_audit?.subtitle||'',arTitle:(m.title||[]).join(' '),arSubtitle:(m.subtitle||[]).join(' ')};
  for(const [key] of COMPARISON_FIELDS){values['zh_'+key]=m.comparison[key].zh;values['ar_'+key]=m.comparison[key].ar;}
  const table=updateFinishedCopyTable(briefInput.value,m.number,values);
  briefInput.value=table??updateFinishedCopySection(briefInput.value,m.number,values,m.heading);
  briefInput.textContent=briefInput.value;try{localStorage.setItem(BRIEF_STORAGE_KEY,briefInput.value);}catch{notify('文案已同步，但本机保存失败，请保留当前页面');}
 }
 const symbol=good=>`<svg class="cmp-symbol" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29"/><path stroke-linecap="round" stroke-linejoin="round" d="${good?'M17 32l10 10 20-22':'M22 22l20 20M42 22L22 42'}"/></svg>`;
 const edit=(field,cls,placeholder)=>`<div class="${cls}" data-comparison-ar="${field}" contenteditable="plaintext-only" role="textbox" lang="ar" dir="rtl" spellcheck="false" aria-label="${placeholder}（阿语）" data-placeholder="${placeholder}"></div>`;
 function artwork(){
  const a=document.createElement('div');a.className='comparison-art';a.lang='ar';a.dir='rtl';
  a.innerHTML='<div class="cmp-dash"></div>'+edit('title','cmp-title','主标题')+edit('subtitle','cmp-subtitle','副标题')+['left','right'].map(side=>`<div class="cmp-side cmp-side-${side}"><div class="cmp-image" data-comparison-image="${side}" role="button" tabindex="0" aria-pressed="false" aria-label="${side==='left'?'左':'右'}侧图片：点击选中后粘贴图片"><img alt="${side==='left'?'左':'右'}侧对比图片" hidden/><div class="cmp-placeholder"><svg viewBox="0 0 48 48"><rect x="5" y="5" width="38" height="38" rx="4"/><circle cx="17" cy="17" r="4"/><path d="m7 37 12-12 9 8 6-6 8 11"/></svg><span>${side==='left'?'左侧图片':'右侧图片'}<br/>点击选中后粘贴<br/>或在下方上传</span></div></div>${edit(side+'Label','cmp-tag',side==='left'?'左上标签':'右上标签')}<div class="cmp-caption-row">${symbol(side==='right')}${edit(side+'Caption','cmp-caption',side==='left'?'左下文案':'右下文案')}</div></div>`).join('')+'<div class="cmp-vs" aria-label="对比">Vs</div>';
  return a;
 }
 function panel(){
  const p=document.createElement('section');p.className='comparison-panel';p.setAttribute('aria-label','双图对比模板设置');
  p.innerHTML='<h3>双图对比 · 1000 × 1497</h3><p>画面中的阿语可直接点击修改。主副标题中文沿用下方编辑区；左右标签与结论在这里编辑。左右位置固定，不随 RTL 翻转。点击图片位选中后，可用 ⌘V / Ctrl+V 粘贴图片。</p>'+ '<div class="cmp-palette">'+Object.entries({background:'背景色',ink:'文字颜色',accent:'重点词颜色',left:'左栏底色',right:'右栏底色',versus:'Vs 底色'}).map(([key,label])=>`<label class="cmp-color" title="${label}"><input type="color" data-comparison-color="${key}" aria-label="对比${label}"><input type="text" data-comparison-hex="${key}" aria-label="对比${label} HEX" maxlength="7" spellcheck="false"></label>`).join('')+'</div><div class="cmp-columns">'+['left','right'].map(side=>`<div class="cmp-column"><h4>${side==='left'?'左侧':'右侧'}</h4><button type="button" data-comparison-upload="${side}">上传/替换图片</button><input type="file" accept="image/png,image/jpeg,image/webp" data-comparison-file="${side}" hidden><button type="button" data-comparison-remove="${side}">移除</button><label>结论图标<select data-comparison-verdict="${side}" aria-label="${side==='left'?'左':'右'}侧结论图标"><option value="cross">× 对照 / 不推荐</option><option value="check">✓ 推荐</option><option value="none">无图标（中性对比）</option></select></label><label>图片适配<select data-comparison-fit="${side}"><option value="cover">铺满画面（可调整位置）</option><option value="contain">完整显示（不裁切）</option></select></label><label>水平位置<input type="range" min="0" max="100" step="1" data-comparison-position="${side}" aria-label="${side==='left'?'左':'右'}图水平位置"></label><label>垂直位置<input type="range" min="0" max="100" step="1" data-comparison-position-y="${side}" aria-label="${side==='left'?'左':'右'}图垂直位置"></label>${['Label','Caption'].map(suffix=>`<label>${suffix==='Label'?'顶部标签':'底部文案'} · 中文<input type="text" maxlength="300" data-comparison-zh="${side+suffix}" aria-label="${side==='left'?'左':'右'}${suffix==='Label'?'上标签':'下文案'}中文" placeholder="填写已确认的文案"></label>`).join('')}</div>`).join('')+'</div><div class="cmp-actions"><button type="button" class="cmp-primary" data-comparison-translate>翻译全部文案并同步</button><button type="button" data-comparison-swap>交换左右</button><button type="button" data-comparison-reset>恢复模板配色</button></div><p class="cmp-status" role="status" aria-live="polite"></p>';
  return p;
 }
 function fit(c){
  if(!c.classList.contains('comparison-card'))return;const a=c.querySelector('.comparison-art');a.style.setProperty('--cmp-scale',String(c.querySelector('.preview').clientWidth/1000));
  let overflow=false;
  for(const el of a.querySelectorAll('[data-comparison-ar]')){
   const kind=el.dataset.comparisonAr,base=kind==='title'?66:kind==='subtitle'?35:kind.endsWith('Label')?38:34,min=kind==='title'?42:kind==='subtitle'?25:24;
   el.style.fontSize=base+'px';let n=base;
   while((el.scrollWidth>el.clientWidth+2||el.scrollHeight>el.clientHeight+2)&&n>min){el.style.fontSize=--n+'px';}
   // Tags/captions may grow up to their safe areas, but must not collide with the fixed VS circle.
   const height=kind.endsWith('Label')?230:kind.endsWith('Caption')?142:null;
   if(el.scrollWidth>el.clientWidth+2||el.scrollHeight>el.clientHeight+2||(height&&el.offsetHeight>height))overflow=true;
  }
  c.dataset.comparisonOverflow=String(overflow);return overflow;
 }
 function render(c){
  const m=c._moduleData,s=m.comparison,p=c.querySelector('.comparison-panel'),a=c.querySelector('.comparison-art');if(!p||!a)return;
  c.classList.toggle('comparison-card',s.selected);p.hidden=!s.selected;a.hidden=!s.selected;
  c.querySelector('[data-comparison-template]').value=s.selected?'comparison':'original';
  if(!s.selected){delete c.dataset.comparisonOverflow;const copy=c.querySelector('.copy-button');copy.setAttribute('aria-label','复制本模块2倍透明图');copy.title='复制 2× 透明图';return;}
  for(const [key,color] of Object.entries(s.colors)){a.style.setProperty('--cmp-'+key,color);p.querySelector(`[data-comparison-color="${key}"]`).value=color;const hex=p.querySelector(`[data-comparison-hex="${key}"]`);if(hex&&document.activeElement!==hex)hex.value=color.toUpperCase();}
  a.style.fontFamily=getComputedStyle(c.querySelector('.canvas .title')||c.querySelector('.canvas')).fontFamily;
  for(const el of a.querySelectorAll('[data-comparison-ar]')){
   const key=el.dataset.comparisonAr,value=key==='title'?(m.title||[]).join(' '):key==='subtitle'?(m.subtitle||[]).join(' '):s[key].ar;
   if(document.activeElement!==el){if(key==='title')el.innerHTML=c.querySelector('.canvas .title')?.innerHTML||'';else el.textContent=value;}
   el.dataset.empty=String(!value);if(key==='subtitle')el.hidden=!value;
  }
  for(const side of ['left','right']){
   const container=a.querySelector('.cmp-side-'+side),image=container.querySelector('img');image.hidden=!s.images[side];container.querySelector('.cmp-placeholder').hidden=!!s.images[side];
   if(s.images[side]){if(image.getAttribute('src')!==s.images[side])image.src=s.images[side];}else image.removeAttribute('src');
   const marker=container.querySelector('.cmp-symbol');marker.outerHTML=symbol(s.verdict[side]==='check').replace('class="cmp-symbol"','class="cmp-symbol"'+(s.verdict[side]==='none'?' hidden':''));
   p.querySelector(`[data-comparison-verdict="${side}"]`).value=s.verdict[side];
   image.style.objectFit=s.fit[side];image.style.objectPosition=s.position[side]+'% '+s.positionY[side]+'%';
   p.querySelector(`[data-comparison-position-y="${side}"]`).value=s.positionY[side];p.querySelector(`[data-comparison-position-y="${side}"]`).disabled=s.fit[side]==='contain';
   p.querySelector(`[data-comparison-position="${side}"]`).value=s.position[side];p.querySelector(`[data-comparison-position="${side}"]`).disabled=s.fit[side]==='contain';p.querySelector(`[data-comparison-fit="${side}"]`).value=s.fit[side];
  }
  for(const [key] of COMPARISON_FIELDS){const el=p.querySelector(`[data-comparison-zh="${key}"]`);if(document.activeElement!==el)el.value=s[key].zh;}
  const b=p.querySelector('[data-comparison-translate]');b.disabled=busy.has(m);b.textContent=busy.has(m)?'翻译中…':'翻译全部文案并同步';
  const missing=COMPARISON_FIELDS.some(([key])=>!s[key].ar)||!s.images.left||!s.images.right;
  p.querySelector('.cmp-status').textContent=s.status||(missing?'请补齐左右图片和四处文案。不会自动套用参考商品的图片或结论。':'可以复制成图；阿语仍需人工审核。');
  c.querySelector('.copy-button').setAttribute('aria-label','复制对比图 2000×2994 PNG（含背景）');c.querySelector('.copy-button').title='复制完整对比图（含背景）';
  requestAnimationFrame(()=>{if(fit(c)){p.querySelector('.cmp-status').textContent='文字超出安全区，请缩短文案后再复制。';}});
 }
 function commit(m,{source=false}={}){if(source)syncSource(m);save(m);twins(m).forEach(render);}
 function ensure(){queued=false;for(const c of cards()){
  const m=c._moduleData;if(!m.comparison||!m.comparison.verdict||!m.comparison.positionY)m.comparison=comparisonState(m,briefInput.value);
  if(!c.querySelector('.comparison-select-row')){
   const row=document.createElement('div');row.className='comparison-select-row';row.innerHTML='<label>对比模块 · 模板 <select data-comparison-template aria-label="对比模块模板"><option value="original">原文字排版</option><option value="comparison">双图对比</option></select></label><small>切换模板不丢失文案、图片和配色</small>';
   c.querySelector('.meta').prepend(row);c.querySelector('.meta').append(panel());c.querySelector('.preview').append(artwork());
   new ResizeObserver(()=>fit(c)).observe(c.querySelector('.preview'));
  }
  render(c);
 }}
 function schedule(){if(!queued){queued=true;queueMicrotask(ensure);}}
 window.refreshTeamComparisons=schedule;
 window.syncTeamComparisonSource=syncSource;
 window.currentTeamModulesSnapshot=()=>{const modules=[...gallery.querySelectorAll('.generated-card')].map(c=>c._moduleData).filter((v,i,a)=>v&&a.indexOf(v)===i);return JSON.stringify({modules,font:document.body.dataset.font||'sans',iconifyRevision:document.querySelector('[data-iconify-modules]')?.dataset.revision||''});};
 new MutationObserver(schedule).observe(gallery,{childList:true});
 function moduleEvent(event){const c=event.target.closest('.generated-card'),m=c?._moduleData;return m?.comparison?{c,m,s:m.comparison}:null;}
 gallery.addEventListener('input',event=>{
  const context=moduleEvent(event);if(!context)return;const {c,m,s}=context,el=event.target;
  if(el.dataset.comparisonColor){s.colors[el.dataset.comparisonColor]=el.value;commit(m);}
  else if(el.dataset.comparisonHex){if(/^#[a-f\d]{6}$/i.test(el.value)){s.colors[el.dataset.comparisonHex]=el.value.toUpperCase();commit(m);}}
  else if(el.dataset.comparisonPositionY){s.positionY[el.dataset.comparisonPositionY]=Number(el.value);commit(m);}
  else if(el.dataset.comparisonPosition){s.position[el.dataset.comparisonPosition]=Number(el.value);commit(m);}
  else if(el.dataset.comparisonZh){s[el.dataset.comparisonZh].zh=el.value;s.status='中文已修改，请翻译后同步阿语。';commit(m,{source:true});}
  else if(el.dataset.comparisonAr){
   const key=el.dataset.comparisonAr,value=text(el.innerText||el.textContent);
   if(key==='title'||key==='subtitle'){m[key]=value?[value]:[];twins(m).forEach(t=>setLines(t.querySelector('.canvas .'+key),m[key],{highlight:key==='title',max:Infinity}));}
   else s[key].ar=value;
   s.status='阿语已修改，中文请核对。';commit(m,{source:true});fit(c);
  }else if(el.closest('.copy-editor')){s.status='中文已修改，请翻译后同步阿语。';save(m);}
 });
 function selectImage(c,side){
  activeImage={c,m:c._moduleData,side};
  gallery.querySelectorAll('[data-comparison-image]').forEach(el=>{const selected=el.closest('.generated-card')===c&&el.dataset.comparisonImage===side;el.setAttribute('aria-pressed',String(selected));});
 }
 gallery.addEventListener('focusin',event=>{const el=event.target.closest('[data-comparison-image]');if(el)selectImage(el.closest('.generated-card'),el.dataset.comparisonImage);});
 gallery.addEventListener('keydown',event=>{const el=event.target.closest('[data-comparison-image]');if(el&&['Enter',' '].includes(event.key)){event.preventDefault();selectImage(el.closest('.generated-card'),el.dataset.comparisonImage);}});
 async function uploadImage(c,m,side,file){
  if(!file)return;
  const s=m.comparison,tokens=uploads.get(m)||{};uploads.set(m,tokens);const token={};tokens[side]=token;
  try{
   if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>20*1024*1024)throw Error('请选择 20 MB 以内的 PNG、JPG 或 WebP 图片');
   const url=URL.createObjectURL(file),image=new Image();try{image.src=url;await image.decode();const scale=Math.min(1,1400/Math.max(image.width,image.height)),canvas=document.createElement('canvas');canvas.width=Math.round(image.width*scale);canvas.height=Math.round(image.height*scale);canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    if(!c.isConnected||c._moduleData!==m||tokens[side]!==token)return;s.images[side]=canvas.toDataURL('image/png');if(s.images[side].length>1200000)s.images[side]=canvas.toDataURL('image/jpeg',.88);
   }finally{URL.revokeObjectURL(url);}
   s.status='图片已更新并保存在本机，请核对裁切位置。';commit(m);
  }catch(error){if(!c.isConnected||c._moduleData!==m||tokens[side]!==token)return;s.status=error.message;commit(m);}
 }
 gallery.addEventListener('paste',event=>{
  if(event.target.closest('[data-comparison-ar]')){event.preventDefault();document.execCommand('insertText',false,event.clipboardData.getData('text/plain'));return;}
  // Never steal text or image paste from any text editor, even after selecting an image.
  if(event.target.closest('input,textarea,[contenteditable]'))return;
  const target=activeImage;if(!target||!target.c.isConnected||target.c._moduleData!==target.m||!target.m.comparison.selected)return;
  const file=[...(event.clipboardData?.items||[])].find(item=>item.kind==='file'&&item.type.startsWith('image/'))?.getAsFile()||[...(event.clipboardData?.files||[])].find(file=>file.type.startsWith('image/'));
  if(file){event.preventDefault();void uploadImage(target.c,target.m,target.side,file);}
 });
 gallery.addEventListener('change',async event=>{
  const context=moduleEvent(event);if(!context)return;const {c,m,s}=context,el=event.target;
  if(el.dataset.comparisonHex){const value=el.value.trim();if(/^#[a-f\d]{6}$/i.test(value)){s.colors[el.dataset.comparisonHex]=value.toUpperCase();}else{notify('请输入 6 位 HEX 色值，例如 #7E8069');}el.value=s.colors[el.dataset.comparisonHex];commit(m);}
  if(el.hasAttribute('data-comparison-template')){s.selected=el.value==='comparison';commit(m);}
  if(el.dataset.comparisonVerdict){s.verdict[el.dataset.comparisonVerdict]=el.value;commit(m);}
  if(el.dataset.comparisonFit){s.fit[el.dataset.comparisonFit]=el.value;commit(m);}
  if(el.dataset.comparisonFile){
   const file=el.files?.[0],side=el.dataset.comparisonFile;try{await uploadImage(c,m,side,file);}finally{el.value='';}
  }
 });
 async function translate(c,m){
  if(busy.has(m))return;
  const zh={title:text(m.zh_audit?.title),subtitle:text(m.zh_audit?.subtitle),selling_points:[]};
  if(!zh.title){m.comparison.status='请先填写下方的中文主标题。';commit(m);return;}
  const keys=COMPARISON_FIELDS.map(([key])=>key).filter(key=>text(m.comparison[key].zh)),labels=keys.map(key=>text(m.comparison[key].zh));
  const before=comparisonCopyFingerprint(m);busy.add(m);twins(m).forEach(render);
  try{
   const result=await window.layoutCopyRequest('/api/translate-copy',{zh_audit:zh,...(keys.length?{comparison_labels:labels}:{})});
   if(!c.isConnected||c._moduleData!==m||before!==comparisonCopyFingerprint(m)){notify('翻译期间文案发生变化，未覆盖新修改，请重新翻译。');return;}
   validateComparisonTranslation(result,!!zh.subtitle,0);
   if(keys.length&&(!Array.isArray(result.comparison_labels)||result.comparison_labels.length!==keys.length||result.comparison_labels.some(v=>typeof v!=='string'||!/[\u0600-\u06ff]/.test(v)||/[\u3400-\u9fff]/.test(v))))throw Error('对比文案翻译不完整，原阿语未覆盖');
   m.title=result.title;m.subtitle=result.subtitle;keys.forEach((key,i)=>m.comparison[key].ar=result.comparison_labels[i]);
   m.copySyncStatus='已翻译并同步 · 阿语待语言审核';m.comparison.status='主副标题和已填写的对比文案已同步；阿语待人工审核。';
   twins(m).forEach(t=>{setLines(t.querySelector('.canvas .title'),m.title,{highlight:true,max:Infinity});setLines(t.querySelector('.canvas .subtitle'),m.subtitle,{max:Infinity});});
   commit(m,{source:true});notify('对比图文案已翻译并同步');
  }catch(error){m.comparison.status='翻译失败：'+error.message+'；原阿语保留。';commit(m);}
  finally{busy.delete(m);twins(m).forEach(render);}
 }
 gallery.addEventListener('click',event=>{
  const context=moduleEvent(event);if(!context)return;const {c,m,s}=context;const target=event.target.closest('[data-comparison-image]');if(target){selectImage(c,target.dataset.comparisonImage);target.focus();return;}const b=event.target.closest('button');if(!b)return;
  if(b.dataset.comparisonUpload)c.querySelector(`[data-comparison-file="${b.dataset.comparisonUpload}"]`).click();
  if(b.dataset.comparisonRemove){const side=b.dataset.comparisonRemove;const tokens=uploads.get(m);if(tokens)tokens[side]={};s.images[side]='';s.status='图片已移除。';commit(m);}
  if(b.hasAttribute('data-comparison-translate'))translate(c,m);
  if(b.hasAttribute('data-comparison-reset')){s.colors={...COMPARISON_COLORS};commit(m);}
  if(b.hasAttribute('data-comparison-swap')){
   const tokens=uploads.get(m);if(tokens){tokens.left={};tokens.right={};}
   for(const suffix of ['Label','Caption'])[s['left'+suffix],s['right'+suffix]]=[s['right'+suffix],s['left'+suffix]];
   for(const key of ['images','position','positionY','fit','verdict'])[s[key].left,s[key].right]=[s[key].right,s[key].left];[s.colors.left,s.colors.right]=[s.colors.right,s.colors.left];s.status='左右图片、文案、图标和配色已一起交换。';commit(m,{source:true});
  }
 });
 window.exportTeamComparison=async function(c){
  const m=c._moduleData;if(!m?.comparison?.selected)return null;
  if(!m.comparison.images.left||!m.comparison.images.right)throw Error('请先上传左右两张对比图片');
  if(!text((m.title||[]).join(' ')))throw Error('请先填写阿语主标题');
  if(COMPARISON_FIELDS.some(([key])=>!text(m.comparison[key].ar)))throw Error('请补齐四处对比文案后再复制');
  await fontRestorePromise;await document.fonts.ready;render(c);if(fit(c))throw Error('文字超出安全区，请缩短文案');
  await Promise.all([...c.querySelectorAll('.comparison-art img')].map(img=>img.decode()));
  const a=c.querySelector('.comparison-art').cloneNode(true);a.hidden=false;a.style.transform='none';a.style.position='relative';a.style.display='block';a.querySelectorAll('[contenteditable]').forEach(el=>el.removeAttribute('contenteditable'));a.querySelectorAll('[data-comparison-image]').forEach(el=>{el.removeAttribute('aria-pressed');el.removeAttribute('tabindex');el.removeAttribute('role');});
  const surface=document.createElementNS('http://www.w3.org/1999/xhtml','div');surface.style.cssText='width:1000px;height:1497px;overflow:hidden;';
  const style=document.createElement('style');style.textContent=(await loadFontCss())+'\n'+document.querySelector('[data-team-comparison-style]').textContent+'\n[hidden]{display:none!important}';surface.append(style,a);
  const image=new Image(),xml=new XMLSerializer().serializeToString(surface);
  await copyDeadline(new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('对比图渲染失败'));image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1497"><foreignObject width="1000" height="1497">${xml}</foreignObject></svg>`);}),12000,'对比图渲染超时');
  const canvas=document.createElement('canvas');canvas.width=2000;canvas.height=2994;canvas.getContext('2d').drawImage(image,0,0,2000,2994);
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('对比 PNG 生成失败')),'image/png'));
 };
 new MutationObserver(schedule).observe(document.body,{attributes:true,attributeFilter:['data-font']});document.querySelector('#uploaded-font-select')?.addEventListener('change',schedule);document.fonts.ready.then(schedule);
 window.showComparisonDemo=async()=>{
  const m={number:'02',heading:'效果对比（模板示例）',role:'feature',template:'center',title:['شبك شفاف'],subtitle:['يساعد على تقليل ملامسة الحشرات والغبار للطعام'],labels:[],bottom:[],facts:[],zh_audit:{title:'透明纱网',subtitle:'帮助减少昆虫和灰尘接触食物',selling_points:[]}};
  m.comparison=comparisonState(m);m.comparison.selected=true;
  for(const [key,zh,ar] of [['leftLabel','无纱网','بدون شبك'],['leftCaption','食物暴露在外','الطعام مكشوف'],['rightLabel','使用纱网','مع الشبك'],['rightCaption','更洁净的晾晒','تجفيف أنظف']])m.comparison[key]={zh,ar};
  m.comparison.images={...window.TEAM_COMPARISON_REFERENCE};m.comparison.status='示例素材仅用于模板预览；制作新商品时请替换图片和文案。';
  const existing=[...gallery.querySelectorAll('.generated-card')].map(c=>c._moduleData).filter((v,i,a)=>a.indexOf(v)===i);
  if(existing.length&&!confirm('载入模板示例会替换当前生成卡片。请先保存当前工作，是否继续？'))return;
  briefInput.value='# 双图对比模板示例｜请替换为已确认的商品文案\n\n## 01｜主图（模板示例）\n中文主标题：食物晾晒网\n阿语主标题：شبكة تجفيف الطعام\n\n## 02｜效果对比（模板示例）\n';
  applyModules([{number:'01',heading:'主图（模板示例）',role:'hero',template:'hero',title:['شبكة تجفيف الطعام'],subtitle:[],labels:[],bottom:[],facts:[],zh_audit:{title:'食物晾晒网',subtitle:'',selling_points:[]}},m]);syncSource(m);save(m);ensure();cards().find(c=>c.getClientRects().length)?.scrollIntoView({behavior:'smooth',block:'start'});
 };
 // Preview is opt-in and never replaces an existing draft automatically.
 const intro=document.querySelector('.team-intro');if(intro){const b=intro.querySelector('.comparison-demo-button')||document.createElement('button');b.type='button';b.className='comparison-demo-button';b.textContent='查看双图对比模板示例';b.addEventListener('click',window.showComparisonDemo);if(!b.isConnected)intro.append(b);}
 ensure();
})();
