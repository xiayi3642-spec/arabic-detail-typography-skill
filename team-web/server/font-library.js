/* Load supplied font files directly. Encoding coverage is a warning, not an apply gate. */
(()=>{
 const panel=document.querySelector('.font-upload-panel');if(!panel)return;
 // Saved HTML contains the rendered DOM; rebuild one live library instead of duplicating it.
 panel.querySelectorAll?.('.font-library').forEach(node=>node.remove());
 const catalog=JSON.parse(document.querySelector('[data-font-catalog]').textContent),favoritesKey='hacoo-team-font-favorites-v1';
 for(const f of catalog)f.family='Uploaded_cafe'+f.id.replace(/\D/g,'').padStart(2,'0');
 let favorites=new Set(),filter='',onlyFavorites=false,query='',serial=0;
 try{const stored=JSON.parse(localStorage.getItem(favoritesKey)||'[]');if(Array.isArray(stored))favorites=new Set(stored.filter(x=>typeof x==='string'));}catch{}
 const root=document.createElement('div');root.className='font-library';
 root.innerHTML='<div class="font-library-heading"><strong>字体库</strong><input type="search" aria-label="搜索字体" placeholder="搜索字体名称"><button type="button" data-font-favorites aria-pressed="false">☆ 我的收藏</button></div><div class="font-tags" role="group" aria-label="字体标签"></div><label class="font-preview-label">预览文案 <input lang="ar" dir="rtl" aria-label="字体预览文案" value="أناقة في كل تفاصيل حياتك"></label><p class="font-library-note">收藏只保存在当前浏览器。所有字体均可直接加载试排；部分字体使用特殊编码，普通阿语可能显示为替代字体，请与原始样张核对。上线前请确认新增字体的网页嵌入及商用授权。</p><div class="font-list"></div><p class="font-library-status" role="status" aria-live="polite"></p>';
 // Native details provides keyboard-accessible expand/collapse; start compact even in saved HTML.
 panel.open=false;
 const content=panel.querySelector('.font-upload-content')||panel;
 const current=panel.querySelector('[data-font-current]');
 content.prepend(root);
 const status=root.querySelector('.font-library-status'),list=root.querySelector('.font-list'),tags=root.querySelector('.font-tags');
 const base=[{id:'builtin-sans',name:'Almarai · 内置非衬线体',family:'Almarai',tags:['黑体'],builtin:'sans',ready:true},{id:'builtin-serif',name:'Arabic Editorial · 内置衬线体',family:'Arabic Editorial',tags:['衬线体'],builtin:'serif',ready:true}];
 const entries=()=>[...base,...catalog,...[...uploadedFonts.values()].filter(f=>!catalog.some(c=>c.id===f.id)).map(f=>({...f,tags:['已上传'],ready:true}))];
 function activeId(){return fontSelection.selected||'builtin-'+(document.body.dataset.font||'sans');}
 function render(){
  const selected=activeId(),all=entries();
  if(current)current.textContent='当前：'+(all.find(f=>f.id===selected)?.name||'原模板字体');
  const labels=['',...new Set(all.flatMap(f=>f.tags))];tags.replaceChildren();
  for(const tag of labels){const b=document.createElement('button');b.type='button';b.textContent=tag||'全部';b.dataset.fontTag=tag;b.setAttribute('aria-pressed',String(filter===tag));tags.append(b);}
  list.replaceChildren();
  const shown=all.filter(f=>(!filter||f.tags.includes(filter))&&(!onlyFavorites||favorites.has(f.id))&&(!query||f.name.toLowerCase().includes(query)));
  for(const f of shown){
   const card=document.createElement('article');card.className='font-option';card.dataset.fontId=f.id;card.dataset.selected=String(f.id===selected);
   const head=document.createElement('div');head.className='font-option-heading';const name=document.createElement('strong');name.textContent=f.name;
   const star=document.createElement('button');star.type='button';star.dataset.favorite=f.id;star.textContent=favorites.has(f.id)?'★':'☆';star.setAttribute('aria-label',(favorites.has(f.id)?'取消收藏 ':'收藏 ')+f.name);star.setAttribute('aria-pressed',String(favorites.has(f.id)));head.append(name,star);card.append(head);
   {const preview=document.createElement('div');preview.className='font-live-preview';preview.dir='rtl';preview.lang='ar';preview.style.fontFamily='"'+f.family+'"';preview.textContent=root.querySelector('[aria-label="字体预览文案"]').value;card.append(preview);}
   if(!f.ready){const sample=document.createElement('img');sample.className='font-sample';sample.src=f.sample;sample.alt=f.name+' 原始字形样张（含原水印，非实时排版）';sample.loading='lazy';card.append(sample);}
   const note=document.createElement('small');note.textContent=f.tags.join(' · ')+(f.builtin?' · 已内置':f.loadError?' · 加载失败，可重试':f.ready?' · 可试排':' · 特殊编码，请核对字形');card.append(note);
   if(!f.ready){const warning=document.createElement('small');warning.className='font-encoding-note';warning.textContent='上方为浏览器实时试排，下方为原始样张。实时文字可能使用替代字体，不代表样张字形已应用。';card.append(warning);}
   const choose=document.createElement('button');choose.type='button';choose.dataset.chooseFont=f.id;choose.textContent=selected===f.id?'✓ 已选择':f.loadError?'重试加载并应用':'应用到整套排版';choose.setAttribute('aria-pressed',String(selected===f.id));card.append(choose);list.append(card);
  }
  if(!shown.length){const empty=document.createElement('p');empty.textContent='没有匹配的字体，试试其他标签或收藏。';list.append(empty);}
 }
 async function apply(id){const ticket=++serial;await fontRestorePromise;if(ticket!==serial)return;const f=entries().find(f=>f.id===id);if(!f)return;
  try{if(f.builtin){fontSelection.selected='';saveLocalJSON(FONT_STATE_STORAGE_KEY,fontSelection);document.querySelector(`[data-font-button="${f.builtin}"]`).click();status.textContent='已应用 '+f.name;return;}
   else{status.textContent='正在加载字体…';if(!uploadedFonts.has(f.id))await loadUploadedFont(f);delete f.loadError;if(ticket!==serial)return;refreshUploadedFonts();const select=document.querySelector('#uploaded-font-select');select.value=f.id;select.dispatchEvent(new Event('change',{bubbles:true}));}
   if(ticket!==serial)return;status.textContent=f.ready?'已应用 '+f.name:'已加载并选择 '+f.name+'。此文件使用特殊编码，普通阿语可能由替代字体显示，请核对字形后再导出。';render();window.refreshTeamComparisons?.();window.refreshTeamHeroes?.();
  }catch{f.loadError=true;status.textContent='字体加载失败，未更换当前字体。请检查文件后重试。';render();}
 }
 root.addEventListener('click',e=>{
  const fav=e.target.closest('[data-favorite]');if(fav){const id=fav.dataset.favorite;favorites.has(id)?favorites.delete(id):favorites.add(id);try{localStorage.setItem(favoritesKey,JSON.stringify([...favorites]));}catch{status.textContent='浏览器未允许保存收藏；本次仅在当前页面保留。';}render();return;}
  const tag=e.target.closest('[data-font-tag]');if(tag){filter=tag.dataset.fontTag;render();return;}
  const toggle=e.target.closest('[data-font-favorites]');if(toggle){onlyFavorites=!onlyFavorites;toggle.setAttribute('aria-pressed',String(onlyFavorites));render();return;}
  const choose=e.target.closest('[data-choose-font]');if(choose)apply(choose.dataset.chooseFont);
 });
 root.querySelector('[aria-label="搜索字体"]').addEventListener('input',e=>{query=e.target.value.trim().toLowerCase();render();});root.querySelector('[aria-label="字体预览文案"]').addEventListener('input',render);
 document.querySelectorAll('[data-font-button]').forEach(b=>b.addEventListener('click',()=>{++serial;fontSelection.selected='';saveLocalJSON(FONT_STATE_STORAGE_KEY,fontSelection);refreshUploadedFonts();render();window.refreshTeamComparisons?.();window.refreshTeamHeroes?.();}));
 document.querySelector('#uploaded-font-select').addEventListener('change',render);
 window.refreshTeamFontLibrary=render;
 window.addEventListener('storage',e=>{if(e.key===favoritesKey){try{favorites=new Set(JSON.parse(e.newValue||'[]'));render();}catch{}}});
 const prior=fontRestorePromise;fontRestorePromise=prior.then(async()=>{await Promise.all(catalog.map(async f=>{try{if(!uploadedFonts.has(f.id))await loadUploadedFont(f);}catch{f.loadError=true;}}));refreshUploadedFonts();render();});render();
})();
