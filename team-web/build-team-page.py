from pathlib import Path
import base64, hashlib, re

root = Path(__file__).resolve().parent
skill = root/'skill-source' if (root/'skill-source').exists() else root.parent.parent / '.codex/skills/arabic-detail-typography'
source = skill / 'layout-showcase.html'
original = source.read_text()
html = original.replace('<title>阿语商详文字排版｜全部样式</title>', '<title>阿语文字排版 · 团队版</title>')
html = html.replace('<h1>阿语商详文字排版｜全部样式</h1>', '<h1>阿语文字排版 <span class="team-badge">团队版</span></h1>')
html = html.replace('arabic-typography-', 'arabic-typography-team-')
# Team UI labels must not regress when rebasing the maintained Skill.
html = re.sub(r'(<summary[^>]*>)[^<]*备用：粘贴文案[^<]*(</summary>)',r'\1文案\2',html)
# Retain the separate icon color from the team version.
html=html.replace("['accent2','--accent-2']", "['accent2','--accent-2'],['icon','--icon-color']")
html=html.replace("      const draft=cardDrafts[key];", "      const draft=cardDrafts[key];\n      if(draft.palette&&!draft.palette.icon)draft.palette.icon=draft.palette.accent2||'#6BB9E8';")
html=html.replace("accent2:normalizeHex(style.getPropertyValue('--accent-2')) || '#6BB9E8'", "accent2:normalizeHex(style.getPropertyValue('--accent-2')) || '#6BB9E8',\n        icon:normalizeHex(style.getPropertyValue('--icon-color')) || '#6BB9E8'")
html=html.replace("accent2:palette.accent2};", "accent2:palette.accent2,icon:palette.icon||palette.accent2};")
html=html.replace("accent2:normalizeHex(palette.accent2)}", "accent2:normalizeHex(palette.accent2),icon:normalizeHex(palette.icon||palette.accent2)}")
html=html.replace("'accent-2':palette.accent2", "'accent-2':palette.accent2,'icon-color':palette.icon||palette.accent2")
html=html.replace("['ink','正文色'],['accent','关键词色'],['accent2','装饰色']", "['icon','图标色'],['ink','正文色'],['accent','关键词色'],['accent2','装饰色']")
html=html.replace("        fields.forEach(([role,label]) => {", "        fields.forEach(([role,label]) => {\n          if(role==='icon'&&!card.querySelector('.icon-row'))return;")

# The maintained Skill is now the source of truth (no legacy demo UI).
assert 'function copyDeadline(' in original
assert 'new XMLSerializer().serializeToString(surface)' in original
assert "id=fontSelection.selected" in original
assert 'function addLayoutOptions(' not in original
# Use an in-page form, including browsers that disable native prompt().
html = html.replace("document.querySelector('#save-palette').addEventListener('click',() => {", "document.querySelector('#save-palette').addEventListener('click',async () => {")
html = html.replace("const name = prompt('为这套配色命名（同名将覆盖）');", "const name = await teamNamePrompt('为这套配色命名（同名将覆盖）');")
html = html.replace("const name=prompt('保存产品页面名称','阿语排版-产品');", "const name=await teamNamePrompt('保存产品页面名称','阿语排版-产品');")
name_prompt = r'''<script data-team-name-prompt>
function teamNamePrompt(title, initial=''){
 return new Promise(resolve=>{
  const dialog=document.createElement('dialog');dialog.className='team-name-dialog';
  const form=document.createElement('form');form.method='dialog';
  const label=document.createElement('label');label.textContent=title;
  const input=document.createElement('input');input.type='text';input.value=initial;input.required=true;input.maxLength=120;input.setAttribute('aria-label',title);
  const actions=document.createElement('div');
  const cancel=document.createElement('button');cancel.type='button';cancel.textContent='取消';cancel.addEventListener('click',()=>dialog.close('cancel'));
  const save=document.createElement('button');save.type='submit';save.textContent='保存';save.value='save';
  label.append(input);actions.append(cancel,save);form.append(label,actions);dialog.append(form);document.body.append(dialog);
  form.addEventListener('submit',event=>{event.preventDefault();if(input.value.trim())dialog.close('save');else input.focus()});
  dialog.addEventListener('close',()=>{const value=dialog.returnValue==='save'?input.value.trim():null;dialog.remove();resolve(value)},{once:true});
  dialog.showModal();input.focus();input.select();
 });
}
</script>
<style>.team-name-dialog{width:min(380px,calc(100vw - 48px));padding:24px;border:1px solid #ded7cf;border-radius:14px;background:#faf9f7;color:#292521;box-shadow:0 18px 70px #0003}.team-name-dialog::backdrop{background:#0005}.team-name-dialog label{display:block;font:14px/1.6 system-ui}.team-name-dialog input{display:block;box-sizing:border-box;width:100%;margin:12px 0 20px;padding:10px;border:1px solid #cbc4bb;border-radius:6px;font:14px system-ui}.team-name-dialog form>div{display:flex;gap:10px;justify-content:flex-end}.team-name-dialog button{padding:8px 18px;border:1px solid #cbc4bb;border-radius:6px;background:white;cursor:pointer}.team-name-dialog button[type=submit]{background:#38342f;color:white}</style>'''
html = html.replace('</head>', name_prompt+'\n</head>', 1)

html = html.replace('通过本地服务调用 AI 理解文案、提炼并排版；请使用启动文件打开页面。', '粘贴商品资料后生成排版；结构完整的中阿文案可直接生成，其他内容由 AI 整理。')

# Embed template thumbnails rather than depending on private local image paths.
for asset in sorted(set(re.findall(r"[\"'](\./[^\"'\n]+\.(?:png|jpg|jpeg|webp))[\"']", html))):
    image = source.parent / asset
    assert image.is_file(), f'Missing thumbnail: {asset}'
    mime = 'image/png' if image.suffix == '.png' else 'image/jpeg'
    html = html.replace(asset, 'data:'+mime+';base64,'+base64.b64encode(image.read_bytes()).decode())
# Bundle the original Arabic fonts. The preview and saved HTML need no font CDN.
font_css = []
for family, filename, weight in [('Almarai','Almarai-Regular.ttf',400),('Almarai','Almarai-Bold.ttf',700),('Almarai','Almarai-ExtraBold.ttf',800),('Arabic Editorial','ae_AlYermook.ttf',400)]:
    data = base64.b64encode((source.parent / 'assets' / 'fonts' / filename).read_bytes()).decode()
    font_css.append('@font-face{font-family:"%s";src:url("data:font/ttf;base64,%s") format("truetype");font-weight:%s;font-style:normal;font-display:block}' % (family,data,weight))
html = re.sub(r"\s*@font-face\{[^}]+\}", '', html, count=4)
html = html.replace('</head>', '<style data-embedded-fonts>\n' + '\n'.join(font_css) + '\n</style>\n</head>', 1)
start = html.index('    function loadFontCss(){')
end = html.index('\n    function documentCss',start)
html = html[:start] + '''    function loadFontCss(){
      return Promise.resolve(document.querySelector('style[data-embedded-fonts]').textContent+'\\n'+uploadedFontCSS());
    }
''' + html[end:]
html = html.replace('const clone=document.documentElement.cloneNode(true);', "const clone=document.documentElement.cloneNode(true);\n        clone.querySelectorAll('style[data-embedded-fonts]').forEach(style=>style.remove());", 1)

client = '''<script data-layout-service-client>
(()=>{
 const unavailable='AI 服务暂未连接，当前文案已保留。可以继续手动排版，稍后点击“重新检查”。';
 let panel, message, note, retry;
 const show=(text,description,state='ready')=>{if(panel){message.textContent=text;note.textContent=description;panel.dataset.state=state;retry.hidden=state==='ready'}};
 async function health(){
  if(!['http:','https:'].includes(location.protocol))throw new Error('当前是独立 HTML 预览。手动排版、字体切换和保存可用；AI 识别与翻译需要通过连接服务的网页使用。');
  let response;
  try{response=await fetch('/health',{cache:'no-store',signal:AbortSignal.timeout(6000)})}catch{throw new Error(unavailable)}
  const value=await response.json().catch(()=>null);
  if(!response.ok||value?.service!=='layout-ai'||value.protocol!==3||!value.capabilities?.includes('translate-copy'))throw new Error(unavailable);
  return value;
 }
 window.layoutCopyRequest=async(path,payload)=>{
  if(!['/api/extract-copy','/api/translate-copy','/api/translate-spec','/api/match-icons'].includes(path))throw new Error('不支持的排版操作');
  const status=await health();
  if(path.includes('translate')?!status.translationConfigured:!status.aiConfigured)throw new Error('团队 AI 服务尚未配置，请联系页面维护者；原文已保留。');
  let response;
  try{response=await fetch(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(path.includes('translate')?120000:240000)})}
  catch(error){throw new Error(error.name==='TimeoutError'||error.name==='AbortError'?'处理超时，请稍后重试；原文已保留。':unavailable)}
  const result=await response.json().catch(()=>null);
  if(!response.ok)throw new Error(result?.error||`AI 服务暂不可用（${response.status}），原文已保留。`);
  if(!result)throw new Error('AI 服务返回格式无效，原文已保留。');
  return result;
 };
 async function refresh(){
  retry.disabled=true;
  try{
   const status=await health();
   if(status.aiConfigured&&status.translationConfigured)show('AI 识别与翻译已连接','中文修改后，点击格子下方“一键翻译并同步”。');
   else show('排版已就绪 · AI 待配置','可继续手动排版；请联系页面维护者连接团队 AI 服务。','waiting');
  }catch(error){show('排版已就绪 · AI 暂未连接',error.message,'waiting')}
  finally{retry.disabled=false}
 }
 document.addEventListener('DOMContentLoaded',()=>{
  panel=document.createElement('aside');panel.className='layout-service-status team-service';panel.setAttribute('role','status');
  const copy=document.createElement('div');message=document.createElement('strong');note=document.createElement('span');copy.append(message,note);
  retry=document.createElement('button');retry.type='button';retry.textContent='重新检查';retry.hidden=true;retry.addEventListener('click',refresh);panel.append(copy,retry);
  document.querySelector('.team-intro')?.after(panel);show('正在检查 AI 服务…','排版操作可直接使用。','waiting');refresh();
 });
})();
</script>'''
html, count = re.subn(r'<script data-layout-service-client>[\s\S]*?</script>', lambda _: client, html, count=1)
assert count == 1
css = '''<style data-team-page>
.team-badge{display:inline-block;margin-left:6px;padding:4px 8px;vertical-align:middle;border:1px solid var(--line);border-radius:5px;color:#756b62;background:#f7f5f2;font-size:11px;font-weight:500;line-height:1.2}
.team-intro{width:1072px;max-width:calc(100vw - 48px);margin:18px auto 0;padding:16px 20px;border:1px solid var(--line);border-radius:12px;background:#faf9f7}
.team-intro strong{font-size:14px}.team-steps{display:flex;flex-wrap:wrap;gap:8px 26px;margin:10px 0 0;padding:0;list-style:none;color:#51483f;font-size:13px;line-height:1.7}.team-steps b{display:inline-grid;place-items:center;width:22px;height:22px;margin-right:6px;border:1px solid #ded7cf;border-radius:50%;font-weight:500;font-size:11px}
.team-intro p{margin:10px 0 0;color:#887f78;font-size:12px;line-height:1.7}.team-service{display:flex;align-items:center;justify-content:space-between;gap:12px;width:1072px;max-width:calc(100vw - 48px);margin:12px auto 0;background:#f6f7f3;border-color:#dde0d5}.team-service strong{display:block;font-size:12px;font-weight:600}.team-service span{display:block;margin-top:3px;font-size:12px;color:#76786f}.team-service button{flex-shrink:0;padding:6px 10px;border:1px solid #d6d5ce;border-radius:6px;background:#fff;color:#51483f;font-size:12px;cursor:pointer}.team-service button[hidden]{display:none}.team-service[data-state=waiting]{background:#faf9f7}
@media(max-width:600px){.toolbar{flex-direction:column;align-items:stretch;gap:12px;padding:16px}.toolbar h1{font-size:18px}.toolbar-controls{justify-content:space-between;flex-wrap:wrap;gap:8px}.font-switch button{min-width:0;padding:8px 12px}.team-intro,.team-service{max-width:calc(100vw - 24px);padding:12px 14px}.team-steps{display:grid;gap:7px}.team-intro p{font-size:11px}.team-service{align-items:flex-start}}
.title .line{white-space:normal;overflow-wrap:normal;word-break:normal}
/* Palette controls must not determine the module badge's grid column width. */
.meta{grid-template-columns:minmax(0,max-content) minmax(0,1fr)}
.meta>.module-tag{justify-self:start;max-width:100%;box-sizing:border-box;white-space:normal;overflow-wrap:anywhere}
.meta>.caption{min-width:0}
/* Keep status nodes for copy/translation synchronization without a visible card footer. */
.card [data-copy-status]{display:none}
.meta>.card-palette{grid-column:1/-1;min-width:0;flex-wrap:wrap}
.meta>.card-font-select{max-width:100%}
</style>'''
html = html.replace('</head>', css + '\n</head>', 1)
intro = '''
  <section class="team-intro" aria-label="团队使用说明">
    <strong>从文案到透明文字图</strong>
    <ol class="team-steps"><li><b>1</b>在“文案”中粘贴商品资料并生成</li><li><b>2</b>修改格子下方中文，一键翻译同步</li><li><b>3</b>调整样式，复制透明图或保存 HTML</li></ol>
    <p>草稿和上传字体保存在当前浏览器。交给同事继续编辑时，请使用“保存与载入 → 保存当前 HTML”。AI 生成的阿语请在使用前审核。</p>
  </section>'''
html = html.replace('</header>', '</header>' + intro, 1)
sample = '''# 排版演示｜请替换为已确认的商品文案

## 01｜首图
中文主标题：食材晾晒网
中文副标题：5 张装，五色各一张
中文卖点：透明纱网 • 分开晾晒 • 易于折叠
阿语主标题：شبكة تجفيف الطعام
阿语副标题：مجموعة من 5 قطع، قطعة واحدة من كل لون
阿语卖点：شبكة شفافة • تجفيف منفصل • سهلة الطي'''
html, count = re.subn(r'(<textarea id="brief-input"[^>]*>)[\s\S]*?(</textarea>)',lambda m:m[1]+sample+m[2],html,count=1)
assert count == 1
html = html.replace('<section class="brief-panel">\n    <details>', '<section class="brief-panel">\n    <details open>',1)
bootstrap = '''<script data-team-initial-preview>
document.addEventListener('DOMContentLoaded',()=>{
 let saved=false;try{saved=Boolean(JSON.parse(localStorage.getItem('arabic-typography-team-modules-v1')||'null')?.modules?.length)}catch{}
 if(!saved&&!document.querySelector('[data-project-snapshot]'))document.querySelector('.generate-button')?.click();
});
</script>'''
# Do not auto-replace an exported snapshot's saved state.
html = (bootstrap+'\n</body>').join(html.rsplit('</body>',1))
# Reuse the existing Skill's vetted icon renderer and selection pipeline.
icon_skill = root/'skill-source' if (root/'skill-source').exists() else root.parent.parent / '.codex/skills/arabic-detail-typography'
icon_html = (icon_skill/'layout-showcase.html').read_text()
engine = re.search(r'<script data-icon-png-engine>([\s\S]*?)</script>', icon_html).group(1)
engine = re.sub(r'const ICON_PNG_ASSETS = .*?;\n', 'const ICON_PNG_ASSETS = {};\n', engine, count=1)
engine = engine.replace("getPropertyValue('--accent-2')", "getPropertyValue('--icon-color')")
engine = engine.replace("  let key=", "  let key=")
engine = engine.replace("  let image;try{", "  if(asset?.status==='matched'&&typeof asset.svg==='string'&&asset.svg.length<100000)source='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(asset.svg);\n  let image;try{")
engine = engine.replace("  if(source===ICON_PLACEHOLDER_SOURCE)key='';", "  if(source===ICON_PLACEHOLDER_SOURCE)key='';\n  if(asset?.svg&&source!==ICON_PLACEHOLDER_SOURCE){const raw=document.createElement('canvas');raw.width=384;raw.height=384;raw.getContext('2d').drawImage(image,0,0,384,384);asset.png=raw.toDataURL('image/png');delete asset.svg;}")
html, engine_count = re.subn(r'<script data-icon-png-engine>[\s\S]*?</script>',lambda _: '<script data-icon-png-engine>'+engine+'</script>',html,count=1)
assert engine_count == 1
# Renderer gets the existing isolated icon color, not the decorative accent color.
html = html.replace('      setCardPalette(card,{...palette,muted:palette.ink});', '      setCardPalette(card,{...palette,muted:palette.ink});\n      syncHeroPngIcons(card);')
# The maintained source already maps icon fields; never duplicate object keys.
html = html.replace('    function applyModules(modules,{persist=true,notifyUser=true}={}){', '    function applyModules(modules,{persist=true,notifyUser=true}={}){\n      if(persist)queueMicrotask(()=>window.matchTeamIcons?.(modules));')
html = html.replace('if(previous[i]!==text&&changedPoints.includes(i))', 'if(changedPoints.includes(i))')
html = html.replace('   persist(c);syncBrief(c);notify(', '   persist(c);syncBrief(c);await window.matchTeamIcons?.([c._moduleData]);notify(')
html = html.replace('    async function exportCard(card){\n      await fontRestorePromise;', '    async function exportCard(card){\n      await window.waitForTeamIcons?.();\n      await fontRestorePromise;')
html = html.replace('        await fontRestorePromise;saveCardDrafts();', '        await fontRestorePromise;await window.waitForTeamIcons?.();saveCardDrafts();')
# Install before the initial preview event fires; no manual keyword input required.
html = html.replace('<script data-team-initial-preview>', '<script data-team-icon-client>'+ (root/'server/icons-client.js').read_text() +'</script>\n<script data-team-initial-preview>',1)
# Retain deterministic bilingual paste support without an unnecessary model request.
html = html.replace('      await applyBriefWithAI(source);', '''      const candidate = localBriefCandidate(source);
      if(candidate.reliable && (!parseStructuredCopy(source) || candidate.finishedCopy) && (candidate.finishedCopy || !window.hasTeamSpecSource?.(source))) applyModules(candidate.modules);
      else await applyBriefWithAI(source);''',1)
# Share deterministic finished-copy parsing with the server; never synthesize extra fields.
structured_copy=(root/'server/structured-copy.js').read_text()
html=html.replace('</head>','<script data-team-structured-copy>'+structured_copy+'</script>\n</head>',1)
html=html.replace('    function localBriefCandidate(source){', """    function localBriefCandidate(source){
      const finished=parseStructuredCopy(source);
      if(finished){if(finished.complete && !needsHeroSummary(finished) && !finished.specRows.length && finished.blocks.length<=12)return {reliable:true,finishedCopy:true,modules:finishedCopyModules(finished).map(m=>({...m,labels:m.selling_points,bottom:[]}))};return {reliable:false};}""")
html=html.replace("name==='selling_points'&&!isHero&&!value", "name==='selling_points'&&!value")
html=html.replace("if(m.role==='hero'||points(m).length)","if(points(m).length||(m.zh_audit?.selling_points||[]).length)")
html=html.replace("  const m=c._moduleData;if(!m)return;\n  let heads=", """  const m=c._moduleData;if(!m)return;
  if(m.comparison&&window.syncTeamComparisonSource){window.syncTeamComparisonSource(m);return;}
  const tableUpdate=updateFinishedCopyTable(briefInput.value,m.number,{zhTitle:m.zh_audit?.title||'',zhSubtitle:m.zh_audit?.subtitle||'',zhPoints:(m.zh_audit?.selling_points||[]).join(' • '),arTitle:(m.title||[]).join(' '),arSubtitle:(m.subtitle||[]).join(' '),arPoints:points(m).join(' • ')});
  if(tableUpdate!==null){briefInput.value=tableUpdate;briefInput.textContent=tableUpdate;try{localStorage.setItem(BRIEF_STORAGE_KEY,tableUpdate)}catch{notify('文案已更新，但本机保存失败，请保存 HTML')}return;}
  let heads=""")

# The current Skill parser supplies Arabic; preserve explicitly supplied Chinese too.
html=html.replace("        ...module,\n        role:index === 0 ? 'hero' : 'feature',", """        ...module,
        zh_audit:(()=>{
          const block=source.slice((headings[index]?.index||0)+(headings[index]?.[0]?.length||0),headings[index+1]?.index||source.length);
          const fields=parseFields(block);
          const read=pattern=>fields.filter(f=>pattern.test(f.label)).flatMap(f=>f.lines).map(s=>s.trim()).filter(Boolean);
          return {title:read(/中文主标题/).join('\\n')||module.zh_audit?.title||'',subtitle:read(/中文副标题/).join('\\n')||module.zh_audit?.subtitle||'',selling_points:read(/中文卖点/).flatMap(s=>s.split(/[•・]/)).map(s=>s.trim()).filter(Boolean)};
        })(),
        role:index === 0 ? 'hero' : 'feature',""")
# Keep existing top-right copy controls; remove obsolete download buttons from restored cards.
html=html.replace("      meta?.querySelectorAll('.card-font-select').forEach(select=>select.remove());", "      meta?.querySelectorAll('.card-font-select, .download-png-button').forEach(control=>control.remove());")
html=html.replace('当前浏览器不支持图片复制，请用本地服务页面打开','当前浏览器不支持图片复制，请使用最新版 Chrome 或 Edge 浏览器')
html=html.replace('剪贴板未获允许，请保持页面在前台并再次点击复制','剪贴板未获允许，请允许剪贴板权限，保持页面在前台并再次点击复制')
html=html.replace('已选择上传字体；没有本格字体覆盖的卡片会跟随','已选择上传字体，全套卡片同步')
html=html.replace('已恢复原模板字体（本格选择不受影响）','已恢复全套原模板字体')

# New extraction updates parameters atomically with the generated cards.
html = html.replace('        applyModules(modules);', '        applyModules(modules);\n        window.setTeamSpecTable?.(payload.spec_table || null);',1)
html = html.replace('      if(persist)queueMicrotask(()=>window.matchTeamIcons?.(modules));', '      if(persist){window.setTeamSpecTable?.(null);queueMicrotask(()=>window.matchTeamIcons?.(modules));}')
# A single reusable table implementation, sourced from the local Skill product style.
spec_style=(root/'server/spec-table.css').read_text()
spec_script=(root/'server/spec-table.js').read_text()
spec_template=(root/'server/spec-table.html').read_text()
html=html.replace('</head>','<style data-team-spec-style>'+spec_style+'</style>\n</head>',1)
html=html.replace('<script data-team-initial-preview>', '<template id="team-spec-template">'+spec_template+'</template>\n<script data-team-spec-table>'+spec_script+'</script>\n<script data-team-initial-preview>',1)
# Count emphasis across the whole title/subtitle, not once per line.
html=html.replace('</head>', '<script data-team-text-highlights>'+ (root/'server/text-highlights.js').read_text() +'</script>\n</head>',1)
assert html.count("const chosen = highlight ? highlightWord(text) : '';") == 1
assert html.count('      element.hidden = output.length === 0;') == 1
html=html.replace("const chosen = highlight ? highlightWord(text) : '';", "const chosen = ''; // Page-wide emphasis is applied after all lines are rendered.")
html=html.replace('      element.hidden = output.length === 0;', '      element.hidden = output.length === 0;\n      window.scheduleCardTextHighlights?.(element.closest(\'.card\'));')
# Module-scoped portrait comparison template. No changes to the original Skill.
comparison_model=(root/'server/comparison-model.js').read_text()
comparison_style=(root/'server/comparison.css').read_text()
comparison_script=(root/'server/comparison-client.js').read_text()
html=html.replace('</head>','<script data-team-comparison-model>'+comparison_model+'</script><style data-team-comparison-style>'+comparison_style+'</style>\n</head>',1)
reference={side:'data:image/jpeg;base64,'+base64.b64encode((root/f'assets/comparison/reference-{side}.jpg').read_bytes()).decode() for side in ['left','right']}
import json as comparison_json
html=html.replace('<script data-team-initial-preview>', '<script data-team-comparison-reference>window.TEAM_COMPARISON_REFERENCE='+comparison_json.dumps(reference)+';</script><script data-team-comparison-client>'+comparison_script+'</script>\n<script data-team-initial-preview>',1)
html=html.replace("      window.scheduleCardTextHighlights?.(element.closest('.card'));", "      window.scheduleCardTextHighlights?.(element.closest('.card'));\n      window.refreshTeamComparisons?.();")
html=html.replace('    async function exportCard(card){', '    async function exportCard(card){\n      if(card._moduleData?.comparison?.selected)return window.exportTeamComparison(card);')
html=html.replace("if(fitCardText(card)) throw", "if(!card._moduleData?.comparison?.selected&&fitCardText(card)) throw")
html=html.replace("notify('已复制 2000×2000 透明 PNG');", "notify(button.closest('.card')?._moduleData?.comparison?.selected?'已复制 2000×2994 对比图 PNG（含背景）':'已复制 2000×2000 透明 PNG');")
# Save current module-owned images even when browser storage is full.
html=html.replace("const value=key===BRIEF_STORAGE_KEY ? briefInput.value : localStorage.getItem(key);", "const value=key===BRIEF_STORAGE_KEY ? briefInput.value : key===MODULES_STORAGE_KEY ? (window.currentTeamModulesSnapshot?.()||localStorage.getItem(key)) : localStorage.getItem(key);")
# Main title translation plus 4 labels uses the same protected endpoint.
html=html.replace("          zh_audit:module.zh_audit || null,", "          zh_audit:module.zh_audit || null,")

html=html.replace('</head>', '<style data-team-card-colors>'+(root/'server/card-colors.css').read_text()+'</style>\n</head>',1)

html=html.replace("style.textContent=uploadedFontCSS();", "style.textContent=uploadedFontCSS();\n      window.refreshTeamFontLibrary?.();")
# Browser-local curated fonts and opt-in portrait hero. No network font dependencies.
# Collapse the complete library/upload area, not just the font preview grid.
font_panel_start=html.index('  <section class="font-upload-panel"')
font_panel_end=html.index('</section>',font_panel_start)+len('</section>')
font_panel=html[font_panel_start:font_panel_end]
font_panel=font_panel.replace('<section class="font-upload-panel" aria-label="上传与选择字体">','<details class="font-upload-panel" aria-label="上传与选择字体"><summary class="font-panel-summary"><strong>字体设置</strong><span data-font-current aria-live="polite"></span><span class="font-panel-action"></span></summary><div class="font-upload-content">',1)
font_panel=font_panel.removesuffix('</section>')+'</div></details>'
html=html[:font_panel_start]+font_panel+html[font_panel_end:]
font_catalog=(root/'assets/font-library/manifest.json').read_text().replace('<','\\u003c')
html=html.replace('</head>', '<script type="application/json" data-font-catalog>'+font_catalog+'</script><style data-team-font-library>'+(root/'server/font-library.css').read_text()+'</style><script data-team-hero-model>'+(root/'server/hero-model.js').read_text()+'</script><style data-team-hero-style>'+(root/'server/hero-template.css').read_text()+'</style>\n</head>',1)
html=html.replace('<script data-team-initial-preview>', '<script data-team-font-library-client>'+(root/'server/font-library.js').read_text()+'</script><script data-team-hero-client>'+(root/'server/hero-template.js').read_text()+'</script>\n<script data-team-initial-preview>',1)
html=html.replace('    async function exportCard(card){', '    async function exportCard(card){\n      if(card._moduleData?.heroTemplate?.selected)return window.exportTeamHero(card);')
html=html.replace("if(!card._moduleData?.comparison?.selected&&fitCardText(card))", "if(!card._moduleData?.comparison?.selected&&!card._moduleData?.heroTemplate?.selected&&fitCardText(card))")
html=html.replace("notify(button.closest('.card')?._moduleData?.comparison?.selected?", "notify(button.closest('.card')?._moduleData?.heroTemplate?.selected?'已复制 2000×2672 头图 PNG':button.closest('.card')?._moduleData?.comparison?.selected?")

(root/'site/index.html').write_text(html)
(root/'site/_headers').write_text('''/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: same-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
''')
(root/'source-version.txt').write_text('Source: '+source.relative_to(root).as_posix()+'\nSHA256: '+hashlib.sha256(original.encode()).hexdigest()+'\nIndex SHA256: '+hashlib.sha256(html.encode()).hexdigest()+'\n')
print('Built standalone team page:',root/'site/index.html')
print('Size:',len(html.encode()),'bytes')

# Bundle a standalone Pages advanced-mode Worker; only pure prompt/translation code is reused.
server_source = (root/'server/model-source.mjs').read_text()
def segment(begin, end):
    return server_source[server_source.index(begin):server_source.index(end)]
shared = segment('function extractionPrompt(', 'function providerConfigCandidates(')
shared += segment('function chatCompletionsUrl(', '// Keep only the current configuration')
# Pull prompt rules from current Skill, while keeping the cloud provider adapter separate.
current_server=(skill/'ai-copy-server.mjs').read_text()
a=shared.index('function extractionPrompt('); b=shared.index('function chatCompletionsUrl(')
prompt=current_server[current_server.index('function extractionPrompt('):current_server.index('function providerConfigCandidates(')]
prompt=prompt.replace('你是', '若模块明确描述前后、使用与未使用的效果对照，请在 heading 中保留“对比”二字；不要把普通多图展示标为对比。\n你是', 1)
shared=shared[:a]+prompt+shared[b:]
shared = shared.replace("JSON.parse(await readFile(schemaPath, 'utf8'))", 'structuredClone(extractionSchema)')
translation = (root/'server/copy-translation.mjs').read_text().replace('export function ', 'function ')
# Keep the maintained extraction and icon rules.
icon_server = (icon_skill/'ai-copy-server.mjs').read_text()
query_rule = next(line for line in icon_server.splitlines() if line.startswith('5a.'))
shared = shared.replace('      temperature: 0.2,', "      temperature: 0.2,\n      ...(config.task==='icons'?{thinking:{type:'disabled'},max_tokens:1024}:{}),")
# query_rule is already present in the maintained extraction prompt.
import json
schema_value=json.loads((root/'server/extraction.schema.json').read_text())
icon_schema=json.loads((icon_skill/'copy-modules.schema.json').read_text())
for name in ('icon_keys','icon_queries'):
    schema_value['properties']['modules']['items']['properties'][name]=icon_schema['properties']['modules']['items']['properties'][name]
spec_row={'type':'object','additionalProperties':False,'required':['label','value','zh_label','zh_value','source_evidence'],'properties':{key:{'type':'string'} for key in ['label','value','zh_label','zh_value','source_evidence']}}
schema_value['properties']['spec_table']={'type':'object','additionalProperties':False,'required':['rows'],'properties':{'rows':{'type':'array','maxItems':20,'items':spec_row}}}
shared=shared.replace('5. 判断总览/头图', '5. 无论原始资料还是主副标题成稿，只有第一个模块（头图）有卖点：从整套已确认文案中汇总恰好 3 个互不重复的短卖点，中阿一一对应。明确提供的头图卖点优先保留；其余模块 selling_points、zh_audit.selling_points、icon_keys、icon_queries 必须为空，不能重复补卖点。成稿所有原有主副标题逐字保留，不能附加规格表。确实不足 3 个已确认事实时宁缺毋滥，在 needs_confirmation 说明，不得捏造参数或功效。\n5. 判断总览/头图')
shared=shared.replace('9. 保持原始模块顺序', '9a. 如果原料含产品信息/规格表，或至少两类已确认参数（如产品名称、数量、材质、颜色、包装），额外返回 spec_table.rows 作为最后一张双列表格；只有尺寸时不自动附表。每行 label/value 为阿语，zh_label/zh_value 为对应中文，source_evidence 为原料中的直接依据。只收录明确已知参数，缺失/冲突/待确认/否定项不得补全，不照搬模板商品。没有适用参数则 spec_table.rows=[]。不要把这张表重复生成成仅罗列参数的普通文字卡。\n9. 保持原始模块顺序')
schema=json.dumps(schema_value,ensure_ascii=False)
icon_code=(icon_skill/'scripts/iconify-icons.mjs').read_text()
framed=icon_code[icon_code.index('export function framedSvg('):icon_code.index('export function createIconifyClient(')].replace('export function ','function ')
framed=framed.replace("      if (['fill','stroke'].includes(key)", "      if (['fill-rule','clip-rule'].includes(key) && /^(nonzero|evenodd)$/.test(value)) return '';\n      if (['fill','stroke'].includes(key)")
resolve_code=icon_code[icon_code.index('export async function searchModules('):icon_code.index('async function main(')].replace('export async function ','async function ')
fill=icon_server[icon_server.index('const selectionSchema ='):icon_server.index('async function serveFile(')].replace('export async function ','async function ').replace('client = iconify','client = createIconifyClient()').replace('select = runCompatibleApi','select = runIconModel')
# Preserve the original flow, but reject keyword-only matches such as folder/calendar for folding cloth.
fill = fill.replace('不为了凑数选择。', '不为了凑数选择。图标实际画出的物体或动作必须适合该商品；不能仅凭名称包含某个单词就匹配，例如可折叠布料不能用文件夹或日历，分开晾晒不能用表示下载的图标。无法可靠表达时留空优先。')
lucide_bytes=(root/'server/vendor/lucide.json').read_bytes()
lucide=json.loads(lucide_bytes)
icon_helpers=(root/'server/icons-template.mjs').read_text().replace('/*__LUCIDE_ICONS__*/',json.dumps({name:data['body'] for name,data in lucide['icons'].items()},separators=(',',':'))).replace('/*__ICON_BUNDLE_REVISION__*/',json.dumps(hashlib.sha256(lucide_bytes).hexdigest()[:16])).replace('/*__ICON_CORE__*/',framed+'\n'+resolve_code+'\n'+fill).replace('/*__ICON_LICENSE__*/',json.dumps((icon_skill/'references/lucide-LICENSE.txt').read_text()))
worker = (root/'server/worker-template.mjs').read_text()
worker = worker.replace('/*__ICON_HELPERS__*/', icon_helpers)
worker = worker.replace('/*__MODEL_HELPERS__*/', structured_copy+'\nconst extractionSchema = '+schema+';\n'+shared+'\n'+translation+'\n'+(root/'server/spec-api.mjs').read_text())
(root/'site/_worker.js').write_text(worker)
(root/'site/_routes.json').write_text('{"version":1,"include":["/*"],"exclude":[]}\n')
print('Built Pages API Worker without credentials')
