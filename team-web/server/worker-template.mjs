// Bundled by build-team-page.py. Never put credentials in this file.
/*__MODEL_HELPERS__*/
/*__ICON_HELPERS__*/

const encoder = new TextEncoder();
const SESSION = 'typography_team';
const SESSION_SECONDS = 8 * 60 * 60;
const rateBuckets = new Map();
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
function json(status, value) {
  return new Response(JSON.stringify(value), {status, headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
}
function config(env) {
  return {apiKey:String(env.DOUBAO_API_KEY || '').trim(),model:String(env.DOUBAO_MODEL || 'doubao-seed-2-1-lite-260915').trim(),baseUrl:'https://ark.cn-beijing.volces.com/api/v3'};
}
async function signingKey(password) {
  return crypto.subtle.importKey('raw',encoder.encode(password),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
}
function hex(bytes) { return Array.from(new Uint8Array(bytes), x=>x.toString(16).padStart(2,'0')).join(''); }
export async function issueSession(password, now=Date.now()) {
  const value = `${Math.floor(now/1000)+SESSION_SECONDS}.${crypto.randomUUID()}`;
  return value+'.'+hex(await crypto.subtle.sign('HMAC',await signingKey(password),encoder.encode(value)));
}
async function authorized(request, password) {
  const cookie = (request.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(SESSION+'='));
  if(!cookie) return false;
  const token=cookie.slice(SESSION.length+1), parts=token.split('.');
  if(parts.length!==3 || !/^\d{10}$/.test(parts[0]) || !/^[a-f0-9]{64}$/.test(parts[2])) return false;
  const expires=Number(parts[0]), now=Math.floor(Date.now()/1000);
  if(expires<=now || expires>now+SESSION_SECONDS) return false;
  const sig=Uint8Array.from(parts[2].match(/../g),x=>parseInt(x,16));
  return crypto.subtle.verify('HMAC',await signingKey(password),sig,encoder.encode(parts[0]+'.'+parts[1]));
}
function throttle(key, limit, windowMs) {
  const now=Date.now();
  for(const [k,v] of rateBuckets) if(v.until<=now) rateBuckets.delete(k);
  if(rateBuckets.size>=2000 && !rateBuckets.has(key)) throw new HttpError(429,'当前访问较多，请稍后重试');
  const bucket=rateBuckets.get(key)||{until:now+windowMs,count:0};
  bucket.count++;rateBuckets.set(key,bucket);
  if(bucket.count>limit) throw new HttpError(429,'请求过于频繁，请稍后重试');
}
async function limitedText(request, limit) {
  if(Number(request.headers.get('content-length'))>limit) throw new HttpError(413,'文案过长，请分批处理');
  if(!request.body) return '';
  const reader=request.body.getReader(), chunks=[];let bytes=0;
  try {
    while(true){const {value,done}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>limit){await reader.cancel();throw new HttpError(413,'文案过长，请分批处理')}chunks.push(value)}
  } finally {reader.releaseLock()}
  const all=new Uint8Array(bytes);let offset=0;for(const chunk of chunks){all.set(chunk,offset);offset+=chunk.length}
  return new TextDecoder().decode(all);
}
function validateSchema(value, schema) {
  if(schema.type==='object') {
    if(!value||Array.isArray(value)||typeof value!=='object') throw new Error('模型返回结构无效，原文未覆盖');
    if(schema.required?.some(k=>!Object.hasOwn(value,k))) throw new Error('模型返回内容不完整，原文未覆盖');
    for(const [key,item] of Object.entries(value)) {
      if(!schema.properties?.[key]) {if(schema.additionalProperties===false)throw new Error('模型返回了无效字段，原文未覆盖');continue}
      validateSchema(item,schema.properties[key]);
    }
  } else if(schema.type==='array') {
    if(!Array.isArray(value)||value.length<(schema.minItems||0)||value.length>(schema.maxItems??Infinity))throw new Error('模型返回条目数量无效，原文未覆盖');
    value.forEach(item=>validateSchema(item,schema.items));
  } else if(schema.type==='string' && (typeof value!=='string'||value.length>12000||schema.enum&&!schema.enum.includes(value))) {
    throw new Error('模型返回文案格式无效，原文未覆盖');
  }
}
function loginPage(message='') {
  return new Response(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>团队访问 · 阿语文字排版</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f1efe9;color:#39352f;font:15px/1.6 system-ui}form{box-sizing:border-box;width:min(380px,90vw);padding:30px;border-radius:16px;background:white}h1{font-size:22px}input,button{box-sizing:border-box;width:100%;padding:12px;margin-top:12px;border:1px solid #d8d1c7;border-radius:8px;font:inherit}button{background:#39352f;color:white;cursor:pointer}p{font-size:13px;color:#786e62}.error{color:#ac3124}</style><form method="post" action="/team-login"><h1>阿语文字排版 · 团队版</h1><p>输入维护者提供的团队访问口令即可使用，无需配置个人 API Key。</p><label>团队访问口令<input type="password" name="password" required maxlength="256" autocomplete="current-password"></label><p class="error" role="status">${message}</p><button>进入排版工具</button></form></html>`,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",'x-content-type-options':'nosniff'}});
}
async function handle(request, env) {
  const url=new URL(request.url), path=url.pathname;
  const password=String(env.TEAM_ACCESS_PASSWORD||'');
  const publicAccess=String(env.PUBLIC_ACCESS||'').toLowerCase()==='true';
  if(!publicAccess && password.length<16) return json(503,{error:'团队访问尚未配置，请联系维护者设置服务端口令（至少 16 位）'});
  if(!['GET','HEAD','POST'].includes(request.method)) return json(405,{error:'不支持的请求'});
  if(request.method==='POST' && (request.headers.get('origin')!==url.origin || request.headers.get('sec-fetch-site')==='cross-site'))return json(403,{error:'不支持跨站请求'});
  if(path==='/team-login' && publicAccess)return new Response(null,{status:303,headers:{location:'/', 'cache-control':'no-store'}});
  if(path==='/team-login') {
    if(request.method==='GET') return loginPage();
    if(request.method!=='POST')return json(405,{error:'不支持的请求'});
    throttle('login:'+(request.headers.get('cf-connecting-ip')||'local'),8,10*60*1000);
    const text=await limitedText(request,2048), supplied=new URLSearchParams(text).get('password')||'';
    const a=new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(password))), b=new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(supplied)));
    let different=0;for(let i=0;i<a.length;i++)different|=a[i]^b[i];
    if(different) return loginPage('口令不正确，请重试');
    return new Response(null,{status:303,headers:{location:'/', 'cache-control':'no-store','set-cookie':`${SESSION}=${await issueSession(password)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_SECONDS}${url.protocol==='https:'?'; Secure':''}`}});
  }
  if(!publicAccess && !await authorized(request,password)) {
    if(path.startsWith('/api/')||path==='/health')return json(401,{error:'团队登录已过期，请刷新页面并输入访问口令'});
    return new Response(null,{status:303,headers:{location:'/team-login','cache-control':'no-store'}});
  }
  const ai=config(env), configured=Boolean(ai.apiKey&&ai.model);
  if(path==='/health'&&request.method==='GET')return json(200,{ok:true,service:'layout-ai',protocol:3,capabilities:['extract-copy','translate-copy','translate-spec','match-icons'],aiConfigured:configured,translationConfigured:configured,translationProvider:'doubao'});
  if(['/api/extract-copy','/api/translate-copy','/api/translate-spec','/api/match-icons'].includes(path)) {
    if(request.method!=='POST')return json(405,{error:'不支持的请求'});
    if(!configured)return json(503,{error:'豆包服务尚未配置，请联系维护者；原文已保留'});
    if(!request.headers.get('content-type')?.startsWith('application/json'))return json(415,{error:'请提交 JSON 文案'});
    let payload;
    try{payload=JSON.parse(await limitedText(request,64*1024))}catch(error){if(error instanceof HttpError)throw error;throw new HttpError(400,'文案 JSON 格式无效')}
    // Best-effort per-isolate throttle. A platform-wide cost cap must also be set before release.
    throttle('api:'+(request.headers.get('cf-connecting-ip')||'local'),20,60*1000);
    if(path==='/api/translate-spec') return json(200,await translateSpec(payload,ai));
    if(path==='/api/match-icons') return json(200,await matchIcons(payload,ai));
    if(path==='/api/translate-copy') {
      let source;try{source=translationSource(payload)}catch(error){throw new HttpError(400,error.message)}
      const value=validateTranslation(await runCompatibleApi(translationPrompt(source),ai,translationSchema(source)),source);
      return json(200,value);
    }
    if(typeof payload?.source!=='string'||!payload.source.trim())throw new HttpError(400,'请先粘贴文案或商品资料');
    if(payload.source.length>20000)throw new HttpError(413,'商品资料最多 20000 字，请分批处理');
    const finished=parseStructuredCopy(payload.source);
    if(finished?.blocks.length>12)throw new HttpError(400,'成稿最多 12 个模块，请分批处理');
    const value=finished?.complete&&!needsHeroSummary(finished)?{modules:finishedCopyModules(finished),spec_table:{rows:[]}}:await runCompatibleApi(extractionPrompt(payload.source.trim()),ai);
    validateSchema(value,extractionSchema);
    guardFinishedCopy(value,finished);
    if(finished?.specRows.length){
      const translated=await translateSpec({rows:finished.specRows},ai);
      value.spec_table={rows:translated.rows.map((row,i)=>({...row,source_evidence:finished.specRows[i].source_evidence}))};
    }
    heroOnlyBenefits(value);
    return json(200,await fillCopyIcons(value,ai));
  }
  if(!['/','/index.html'].includes(path))return json(404,{error:'页面不存在'});
  if(!['GET','HEAD'].includes(request.method))return json(405,{error:'不支持的请求'});
  const response=await env.ASSETS.fetch(request);
  const headers=new Headers(response.headers);headers.set('cache-control','private, no-store');headers.set('x-content-type-options','nosniff');headers.set('referrer-policy','same-origin');
  return new Response(response.body,{status:response.status,headers});
}
export default {async fetch(request, env) {
  try{return await handle(request,env)}catch(error){return json(error instanceof HttpError?error.status:502,{error:error instanceof HttpError?error.message:'AI 处理暂未完成，请稍后重试；原文已保留'})}
}};
