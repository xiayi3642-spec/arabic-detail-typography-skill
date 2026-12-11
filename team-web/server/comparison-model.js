/* Comparison state is module-owned; never infer product claims or example photos. */
const COMPARISON_FIELDS = [
 ['leftLabel','左上标签'],['leftCaption','左下文案'],
 ['rightLabel','右上标签'],['rightCaption','右下文案']
];
const COMPARISON_COLORS = {background:'#7E8069',ink:'#FFFFFF',accent:'#C5D8B7',left:'#5C5C5C',right:'#606B45',versus:'#929A7B'};
function isComparisonModule(module) {
 return module?.role==='comparison'||module?.template==='comparison'||module?.comparison!=null||/(对比|对照|比较|前后效果|comparison|before\s*(?:&|and|\/|vs\.?)\s*after|مقارنة|قبل\s*و?\s*بعد)/i.test(String(module?.heading||''));
}
function comparisonSourceFields(source,number) {
 const parsed=typeof parseStructuredCopy==='function'?parseStructuredCopy(source):null;
 const block=parsed?.blocks.find(b=>Number(b.number)===Number(number));
 const values={};for(const [key] of COMPARISON_FIELDS)values[key]={zh:block?.['zh_'+key]||'',ar:block?.['ar_'+key]||''};
 return values;
}
function comparisonState(module,source='') {
 const old=module.comparison||{}, from=comparisonSourceFields(source,module.number);
 const state={version:1,selected:old.selected===true,colors:{...COMPARISON_COLORS},images:{left:'',right:''},position:{left:50,right:50},positionY:{left:50,right:50},fit:{left:'cover',right:'cover'},verdict:{left:'cross',right:'check'},textSize:old.textSize==='compact'?'compact':'normal',status:typeof old.status==='string'?old.status:''};
 for(const key of Object.keys(state.colors))if(/^#[a-f\d]{6}$/i.test(old.colors?.[key]||''))state.colors[key]=old.colors[key];
 for(const [key] of COMPARISON_FIELDS)state[key]={zh:String(old[key]?.zh??from[key].zh),ar:String(old[key]?.ar??from[key].ar)};
 for(const side of ['left','right']){
  if(/^data:image\/(?:png|jpeg|webp);base64,[a-z\d+/=\r\n]+$/i.test(old.images?.[side]||''))state.images[side]=old.images[side];
  if(Number.isFinite(old.positionY?.[side]))state.positionY[side]=Math.min(100,Math.max(0,old.positionY[side]));
  if(Number.isFinite(old.position?.[side]))state.position[side]=Math.min(100,Math.max(0,old.position[side]));
  if(['check','cross','none'].includes(old.verdict?.[side]))state.verdict[side]=old.verdict[side];
  if(old.fit?.[side]==='contain')state.fit[side]='contain';
 }
 return state;
}
function comparisonCopyFingerprint(module) {
 return JSON.stringify({title:module.zh_audit?.title||'',subtitle:module.zh_audit?.subtitle||'',arTitle:module.title,arSubtitle:module.subtitle,fields:COMPARISON_FIELDS.map(([key])=>module.comparison?.[key])});
}
function validateComparisonTranslation(result,hasSubtitle,count){
 const ar=v=>typeof v==='string'&&/[\u0600-\u06ff]/.test(v)&&!/[\u3400-\u9fff]/.test(v);
 if(!Array.isArray(result?.title)||result.title.length!==1||!result.title.every(ar)||!Array.isArray(result.subtitle)||result.subtitle.length!==(hasSubtitle?1:0)||!result.subtitle.every(ar)||!Array.isArray(result.selling_points)||result.selling_points.length!==count||!result.selling_points.every(ar))throw Error('翻译字段不完整，原阿语未覆盖');
 return result;
}
