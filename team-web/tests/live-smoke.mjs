// Explicit manual smoke test. Calls the configured model and consumes its normal API quota.
import assert from 'node:assert/strict';
const base='http://127.0.0.1:8772';
for(const [path,body] of [
 ['/api/translate-copy',{zh_audit:{title:'食材晾晒网',subtitle:'5 张装，五色各一张',selling_points:['透明纱网','分开晾晒','易于折叠']}}],
 ['/api/extract-copy',{source:'产品为食材晾晒网，5张装，五色各一张。已确认卖点：透明纱网、分开晾晒、可折叠收纳。请只整理成一个首图模块。'}],
]){
 const r=await fetch(base+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(240000)});
 const value=await r.json();assert.equal(r.status,200,JSON.stringify(value));
 if(path.includes('translate')){assert.equal(value.selling_points.length,3);assert.ok(value.title.every(s=>/[\u0600-\u06ff]/.test(s)))}
 else{assert.ok(value.modules.length>0);assert.ok(value.modules[0].zh_audit.title);assert.equal(value.modules[0].selling_points.length,value.modules[0].zh_audit.selling_points.length)}
 console.log(path+': PASS (real Doubao request; required fields verified)');
}
