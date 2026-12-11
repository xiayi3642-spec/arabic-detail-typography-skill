/* Keep supplied copy; summarize up to three sourced benefits on the first card only. */
function parseStructuredCopy(source) {
 const fullText=String(source||'').replace(/\r\n?/g,'\n');
 // Explicit specification sections are separate from the supplied title/subtitle copy.
 const specSection=fullText.match(/^[ \t]*(?:#{1,6}[ \t]*)?(?:\*\*)?(?:产品参数表|产品规格表|产品参数|规格参数|参数表)(?:\*\*)?[：:]?[ \t]*$/m);
 const text=specSection?fullText.slice(0,specSection.index):fullText;
 const specRows=[];
 if(specSection){
  const body=fullText.slice(specSection.index+specSection[0].length);
  for(const line of body.split('\n')){
   if(/^\s*(?:#{1,6}\s|<!-- team-spec:end -->)/.test(line))break;
   const cleaned=line.trim().replace(/^[-*]\s+/, '').replace(/\*\*/g,'');
   if(!cleaned||/^阿语[：:]/.test(cleaned))continue;
   let pair;
   if(cleaned.startsWith('|')&&cleaned.endsWith('|')){
    const cells=cleaned.slice(1,-1).split(/(?<!\\)\|/).map(v=>v.trim().replace(/\\\|/g,'|'));
    if(cells.length===2&&!cells.every(v=>/^:?-{3,}:?$/.test(v))&&!/^(参数|参数名称|名称|项目)$/.test(cells[0]))pair=cells;
   }else{const match=cleaned.match(/^([^：:]{1,100})[：:]\s*(.+)$/);if(match)pair=[match[1],match[2]];}
   if(!pair||!pair.every(v=>v.trim())||pair.some(v=>v.length>1000)||/待确认|待补充|未知|未提供|不确定/.test(pair.join('：')))continue;
   if(specRows.length<20)specRows.push({zh_label:pair[0].trim(),zh_value:pair[1].trim(),source_evidence:line.trim()});
  }
 }
 const clean=s=>String(s||'').trim().replace(/^\*\*(.*?)\*\*$/,'$1').trim();
 const pointLines=s=>clean(s).split(/\n|[•・]|<br\s*\/?\s*>/i).map(clean).filter(Boolean);
 const fieldName=s=>({中文主标题:'zhTitle',中文副标题:'zhSubtitle',中文卖点:'zhPoints',阿语主标题:'arTitle',阿语副标题:'arSubtitle',阿语卖点:'arPoints',卖点标签:'arPoints','中文左上标签':'zh_leftLabel','阿语左上标签':'ar_leftLabel','中文左下文案':'zh_leftCaption','阿语左下文案':'ar_leftCaption','中文右上标签':'zh_rightLabel','阿语右上标签':'ar_rightLabel','中文右下文案':'zh_rightCaption','阿语右下文案':'ar_rightCaption'})[clean(s)];
 const rows=text.split('\n');let blocks=null,isTable=false;
 const cells=line=>line.trim().replace(/^\|/,'').replace(/\|$/,'').split(/(?<!\\)\|/).map(s=>clean(s.replace(/\\\|/g,'|')));
 for(let i=0;i<rows.length-1;i++){
  if(!rows[i].includes('|'))continue;
  const header=cells(rows[i]),keys=header.map(fieldName);
  if(!keys.includes('zhTitle')&&!keys.includes('arTitle'))continue;
  const divider=cells(rows[i+1]);if(divider.length!==header.length||!divider.every(s=>/^:?-{3,}:?$/.test(s)))continue;
  blocks=[];isTable=true;
  for(let j=i+2;j<rows.length&&rows[j].trim().includes('|');j++){
   const values=cells(rows[j]);if(values.length!==header.length)return null;
   const b={number:String(blocks.length+1).padStart(2,'0'),heading:values[0]||'文案模块'};
   keys.forEach((key,k)=>{if(key)b[key]=values[k].replace(/<br\s*\/?\s*>/gi,'\n')});
   if(!b.zhTitle&&!b.arTitle)continue;
   const number=values[0].match(/^\s*(\d{1,2})\b/);if(number)b.number=number[1].padStart(2,'0');
   blocks.push(b);
  }
  break;
 }
 if(!blocks){
  const heads=[...text.matchAll(/^##\s*(\d{1,2})(?:\s*[｜|]\s*|\s+)(.+)$/gm)];
  if(!heads.length)return null;
  blocks=heads.map((h,i)=>{
   const b={number:h[1].padStart(2,'0'),heading:clean(h[2])};
   const body=text.slice(h.index+h[0].length,heads[i+1]?.index??text.length);
   let active='';
   for(const line of body.split('\n')){
    const match=line.match(/^\s*(?:\*\*)?(中文主标题|中文副标题|中文卖点|阿语主标题|阿语副标题|阿语卖点|卖点标签|中文左上标签|阿语左上标签|中文左下文案|阿语左下文案|中文右上标签|阿语右上标签|中文右下文案|阿语右下文案)(?:\*\*)?\s*(?:[：:]\s*(.*)|\s*\*\*\s*)$/);
    // Also accept a Markdown field label on its own line.
    const bare=line.match(/^\s*\*\*(中文主标题|中文副标题|中文卖点|阿语主标题|阿语副标题|阿语卖点|卖点标签|中文左上标签|阿语左上标签|中文左下文案|阿语左下文案|中文右上标签|阿语右上标签|中文右下文案|阿语右下文案)\*\*\s*$/);
    if(match||bare){active=fieldName((match||bare)[1]);b[active]=clean(match?.[2]||'');continue}
    if(active&&line.trim()&&!/^\s*(?:#|\*\*[^*]+\*\*|[^：:]+[：:])/.test(line))b[active]+='\n'+clean(line.replace(/^\s*[-*]\s+/,''));
    else if(line.trim())active='';
   }
   return b;
  });
  if(!blocks.every(b=>b.zhTitle||b.arTitle))return null;
 }
 if(!blocks.length)return null;
 return {blocks,isTable,specRows,complete:blocks.every(b=>b.zhTitle&&/[\u0600-\u06ff]/.test(b.arTitle||'')&&(!b.zhSubtitle||/[\u0600-\u06ff]/.test(b.arSubtitle||''))&&pointLines(b.zhPoints).length===pointLines(b.arPoints).length),pointLines};
}
function needsHeroSummary(parsed) {
 if(!parsed?.blocks.length)return false;
 const hero=parsed.blocks[0];
 return parsed.pointLines(hero.zhPoints).length!==3||parsed.pointLines(hero.arPoints).length!==3;
}
function heroOnlyBenefits(result) {
 result.modules.forEach((m,i)=>{
  m.role=i===0?'hero':(m.role==='hero'?'feature':m.role);
  if(i===0){m.template='hero';return;}
  if(m.template==='hero')m.template='center';
  m.selling_points=[];if(m.zh_audit)m.zh_audit.selling_points=[];
  for(const key of ['labels','icon_keys','icon_queries','icon_assets'])m[key]=[];
 });
 return result;
}
function finishedCopyModules(parsed) {
 return parsed.blocks.map((b,i)=>({number:b.number,heading:b.heading,role:i===0?'hero':'feature',template:i===0?'hero':['center','side','minimal','right-divider'][(i-1)%4],title:[b.arTitle.trim()],subtitle:b.arSubtitle?.trim()?[b.arSubtitle.trim()]:[],selling_points:i===0?parsed.pointLines(b.arPoints):[],facts:[],source_evidence:[],needs_confirmation:[],zh_audit:{title:b.zhTitle?.trim()||'',subtitle:b.zhSubtitle?.trim()||'',selling_points:i===0?parsed.pointLines(b.zhPoints):[]}}));
}
function guardFinishedCopy(result, parsed) {
 if(!parsed)return result;
 if(result.modules.length!==parsed.blocks.length)throw new Error('成稿模块数量不一致，原稿已保留，请按图位分段后重试');
 result.modules.forEach((m,i)=>{
  const b=parsed.blocks[i];m.heading=b.heading;m.zh_audit||={title:'',subtitle:'',selling_points:[]};
  for(const [key,field] of [['title','zhTitle'],['subtitle','zhSubtitle']])if(Object.hasOwn(b,field))m.zh_audit[key]=b[field].trim();
  if(b.arTitle?.trim())m.title=[b.arTitle.trim()];
  if(Object.hasOwn(b,'arSubtitle'))m.subtitle=b.arSubtitle.trim()?[b.arSubtitle.trim()]:[];
  if(i===0){
   const supplied=parsed.pointLines(b.zhPoints),arabic=parsed.pointLines(b.arPoints);
   // Preserve explicit points first; only the hero may receive sourced additions.
   if(supplied.length===3)m.zh_audit.selling_points=supplied;
   else if(supplied.length)m.zh_audit.selling_points=[...supplied,...(m.zh_audit.selling_points||[]).filter(v=>!supplied.includes(v))].slice(0,3);
   if(arabic.length===3)m.selling_points=arabic;
   else if(arabic.length)m.selling_points=[...arabic,...(m.selling_points||[]).filter(v=>!arabic.includes(v))].slice(0,3);
   if(m.selling_points.length!==m.zh_audit.selling_points.length)throw new Error('头图中阿卖点数量不一致，原稿已保留，请重试');
  }
 });
 // Never infer specifications from finished titles. The Worker translates explicit specRows separately.
 result.spec_table={rows:[]};
 return heroOnlyBenefits(result);
}
function updateFinishedCopyTable(source, number, values) {
 const lines=String(source).split('\n');
 const split=line=>line.trim().replace(/^\|/,'').replace(/\|$/,'').split(/(?<!\\)\|/).map(s=>s.trim());
 const mapping={'中文主标题':'zhTitle','中文副标题':'zhSubtitle','中文卖点':'zhPoints','阿语主标题':'arTitle','阿语副标题':'arSubtitle','阿语卖点':'arPoints','卖点标签':'arPoints','中文左上标签':'zh_leftLabel','阿语左上标签':'ar_leftLabel','中文左下文案':'zh_leftCaption','阿语左下文案':'ar_leftCaption','中文右上标签':'zh_rightLabel','阿语右上标签':'ar_rightLabel','中文右下文案':'zh_rightCaption','阿语右下文案':'ar_rightCaption'};
 const encode=v=>String(v).replace(/\|/g,'\\|').replace(/\n/g,'<br>');
 for(let i=0;i<lines.length-1;i++){
  if(!lines[i].includes('|')||!lines[i+1].includes('|'))continue;
  const headers=split(lines[i]),divider=split(lines[i+1]);
  if(!headers.some(h=>mapping[h])||divider.length!==headers.length||!divider.every(v=>/^:?-{3,}:?$/.test(v)))continue;
  let end=i+2;const rows=[];while(end<lines.length&&lines[end].includes('|')){const cells=split(lines[end]);if(cells.length!==headers.length)return null;rows.push(cells);end++;}
  const target=rows.findIndex((cells,j)=>Number(cells[0].match(/^\s*(\d{1,2})\b/)?.[1]||j+1)===Number(number));if(target<0)continue;
  // Add comparison columns to the same table, never duplicate a section or drop edits.
  for(const [label,key] of Object.entries(mapping))if(key.includes('_')&&Object.hasOwn(values,key)&&!headers.some(h=>mapping[h]===key)){headers.push(label);divider.push('---');rows.forEach(row=>row.push(''));}
  headers.forEach((label,j)=>{const key=mapping[label];if(key&&Object.hasOwn(values,key))rows[target][j]=encode(values[key]);});
  const line=cells=>'| '+cells.join(' | ')+' |';lines.splice(i,end-i,line(headers),line(divider),...rows.map(line));return lines.join('\n');
 }
 return null;
}

// Update structured sections without consuming the newline after their heading.
function updateFinishedCopySection(source, number, values, heading='对比') {
 const mapping={'中文卖点':'zhPoints','阿语卖点':'arPoints','卖点标签':'arPoints','中文主标题':'zhTitle','中文副标题':'zhSubtitle','阿语主标题':'arTitle','阿语副标题':'arSubtitle','中文左上标签':'zh_leftLabel','阿语左上标签':'ar_leftLabel','中文左下文案':'zh_leftCaption','阿语左下文案':'ar_leftCaption','中文右上标签':'zh_rightLabel','阿语右上标签':'ar_rightLabel','中文右下文案':'zh_rightCaption','阿语右下文案':'ar_rightCaption'};
 const labels=Object.keys(mapping).join('|');
 const field=new RegExp('^[ \t]*(?:\\*\\*)?('+labels+')(?:\\*\\*)?[ \t]*(?:[：:]|$)');
 const text=String(source),heads=[...text.matchAll(/^##[ \t]*(\d{1,2})(?:[ \t]*[｜|][ \t]*|[ \t]+)([^\n]+)$/gm)];
 const at=heads.findIndex(h=>Number(h[1])===Number(number));
 const start=at<0?text.length:heads[at].index+heads[at][0].length,end=at<0?text.length:heads[at+1]?.index??text.length;
 const found=new Set(),out=[];let skip=false;
 for(const line of text.slice(start,end).split('\n')){
  const match=line.match(field),key=match&&mapping[match[1]];
  if(match){skip=Object.hasOwn(values,key);if(skip){if(!found.has(key))out.push(match[1]+'：'+String(values[key]).replace(/\n/g,' / '));found.add(key);}else out.push(line);continue;}
  if(skip&&line.trim()&&!/^\s*(?:#|[^：:]+[：:])/.test(line))continue;
  skip=false;out.push(line);
 }
 for(const [label,key] of Object.entries(mapping))if(Object.hasOwn(values,key)&&!found.has(key))out.push(label+'：'+String(values[key]).replace(/\n/g,' / '));
 const prefix=at<0?text.trimEnd()+'\n\n## '+String(number).padStart(2,'0')+'｜'+String(heading).replace(/\n/g,' '):text.slice(0,start);
 return prefix+'\n'+out.join('\n').trim()+'\n\n'+text.slice(end);
}
