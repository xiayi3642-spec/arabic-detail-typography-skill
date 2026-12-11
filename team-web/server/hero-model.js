/* Image-backed hero is opt-in; its image is never inferred from product copy. */
function teamHeroState(m){
 const s=m.heroTemplate||{},color=(v,d)=>/^#[\da-f]{6}$/i.test(v||'')?v:d,number=(v,d,min,max)=>Number.isFinite(Number(v))?Math.max(min,Math.min(max,Number(v))):d;
 return {selected:s.selected===true,keyword:typeof s.keyword==='string'?s.keyword.slice(0,100):'',image:/^data:image\/(png|jpeg|webp);base64,[a-z\d+/=]+$/i.test(s.image||'')&&s.image.length<12000000?s.image:'',ink:color(s.ink,'#FFFFFF'),accent:color(s.accent,'#88B5F1'),icon:color(s.icon,'#FFFFFF'),position:number(s.position,50,0,100),positionY:number(s.positionY,50,0,100),shade:number(s.shade,45,0,85),glass:number(s.glass,16,0,85),keywordSize:number(s.keywordSize,102,40,130)};
}
