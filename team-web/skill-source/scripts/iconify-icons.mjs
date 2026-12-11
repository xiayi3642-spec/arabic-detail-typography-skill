#!/usr/bin/env node
import { realpathSync } from 'node:fs';
// Iconify is the only remote asset host. Inputs and candidate names are data, never code.
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
const require = createRequire(import.meta.url);
const API = 'https://api.iconify.design';
const ID = /^lucide:[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PNG = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;
export const PLACEHOLDER_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="384" height="384" viewBox="0 0 48 48" fill="none" stroke="#000" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="24" cy="24" r="21"/><path d="m18 18 12 12m0-12L18 30"/></svg>';
function sharpRuntime() {
  for (const path of ['sharp', process.env.ARABIC_TYPOGRAPHY_SHARP, join(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp')].filter(Boolean)) {
    try { return require(path); } catch {}
  }
  throw new Error('找不到 sharp；请定位已安装依赖并设置 ARABIC_TYPOGRAPHY_SHARP，不自动安装');
}
async function rasterize(svg) { return 'data:image/png;base64,' + (await sharpRuntime()(Buffer.from(svg)).resize(384,384).png().toBuffer()).toString('base64'); }
async function boundedText(response, limit = 131072) {
  if (!response.ok) throw new Error('Iconify HTTP ' + response.status);
  const reader = response.body.getReader(); const chunks = []; let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.byteLength; if (size > limit) throw new Error('Iconify 响应过大'); chunks.push(Buffer.from(value));
    }
  } finally { await reader.cancel().catch(()=>{}); }
  return Buffer.concat(chunks).toString('utf8');
}
export function framedSvg(svg) {
  // Deliberately narrow SVG grammar: no links, CSS, entities, events, external content or executable elements.
  if (svg.length > 65536 || /<!|<\?|&|url\s*\(/i.test(svg)) throw new Error('非安全 SVG');
  const tags = svg.match(/<[^>]*>/g) || [];
  if (!tags.length || svg.replace(/<[^>]*>/g, '').trim()) throw new Error('无效 SVG');
  const stack = [];
  for (const tag of tags) {
    const match = tag.match(/^<(\/?)(svg|g|path|circle|ellipse|line|polyline|polygon|rect)\b([^>]*?)(\/?)>$/);
    if (!match) throw new Error('不支持的 SVG 元素');
    const [, closing, name, attributes, selfClosing] = match;
    if (closing) { if (attributes.trim() || selfClosing || stack.pop() !== name) throw new Error('SVG 标签不匹配'); continue; }
    if (name === 'svg' && (stack.length || tag !== tags[0])) throw new Error('不支持嵌套 SVG');
    if (!stack.length && name !== 'svg') throw new Error('无效 SVG 根');
    const rest = attributes.replace(/\s+([a-zA-Z][a-zA-Z0-9:-]*)\s*=\s*(["'])(.*?)\2/g, (_, key, quote, value) => {
      if (key === 'xmlns' && value === 'http://www.w3.org/2000/svg') return '';
      if (['fill','stroke'].includes(key) && /^(none|currentColor|#[0-9a-f]{3,8})$/i.test(value)) return '';
      if (['stroke-linecap','stroke-linejoin'].includes(key) && /^(round|butt|square|miter|bevel)$/.test(value)) return '';
      if (['width','height','viewBox','d','cx','cy','r','rx','ry','x','y','x1','y1','x2','y2','points','stroke-width','opacity','fill-opacity','stroke-opacity'].includes(key) && /^[\d\s.,+eEaAcChHlLmMqQsStTvVzZ-]+$/.test(value)) return '';
      throw new Error('不支持的 SVG 属性：' + key);
    });
    if (rest.trim()) throw new Error('无效 SVG 属性');
    if (!selfClosing) stack.push(name);
  }
  if (stack.length || !/^<svg\b[^>]*\bviewBox=["']0 0 24 24["'][^>]*>/.test(svg.trim())) throw new Error('图标不是 24×24');
  const inner = svg.trim().replace(/^<svg\b[^>]*>/, '').replace(/<\/svg>$/, '')
    .replace(/\bstroke-width=(['"])[^'"]*\1/g, 'stroke-width="1.5"').replace(/\bstroke=(['"])[^'"]*\1/g, 'stroke="#000"');
  return '<svg xmlns="http://www.w3.org/2000/svg" width="384" height="384" viewBox="0 0 48 48" fill="none" stroke="#000" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="24" cy="24" r="21"/><g transform="translate(12 12)">' + inner + '</g></svg>';
}
export function createIconifyClient({ fetchImpl = fetch, rasterizeImpl = rasterize } = {}) {
  const searches = new Map(); const assets = new Map();
  async function request(url) { return boundedText(await fetchImpl(url, { signal: AbortSignal.timeout(10000), redirect:'error' })); }
  async function search(query) {
    query = String(query || '').replace(/[^a-zA-Z0-9 -]/g, '').trim().slice(0,64);
    if (!query) return [];
    if (!searches.has(query)) searches.set(query, (async()=> {
      const params = new URLSearchParams({query, prefixes:'lucide', limit:'12'});
      const data = JSON.parse(await request(`${API}/search?${params}`));
      return [...new Set((data.icons || []).filter(id => ID.test(id)))].slice(0,16);
    })().catch(()=>{ searches.delete(query); return []; }));
    return searches.get(query);
  }
  async function asset(id) {
    if (!ID.test(id)) throw new Error('只接受 Lucide 标准 ID');
    if (!assets.has(id)) assets.set(id, (async()=> {
      const source = `${API}/${id.replace(':','/')}.svg?width=24&height=24`;
      const svg = framedSvg(await request(source)); const png = await rasterizeImpl(svg);
      if (!PNG.test(png)) throw new Error('无效 PNG');
      const licenseText=await fs.readFile(new URL('../references/lucide-LICENSE.txt',import.meta.url),'utf8');
      return {id, status:'matched', png, source, licenseText, license:'ISC', licenseUrl:'https://github.com/lucide-icons/lucide/blob/main/LICENSE', retrievedAt:new Date().toISOString()};
    })().catch(error=>{ assets.delete(id); throw error; }));
    return assets.get(id);
  }
  return { search, asset };
}
export async function searchModules(modules, client = createIconifyClient()) {
  if (!Array.isArray(modules) || modules.length > 12) throw new Error('modules 必须是最多12项的数组');
  const slots = [];
  for (let moduleIndex = 0; moduleIndex < modules.length; moduleIndex++) {
    const module = modules[moduleIndex]; if (module.role !== 'hero' && module.template !== 'hero') continue;
    const labels = module.selling_points || module.labels || [];
    for (let index = 0; index < Math.min(labels.length,3); index++) {
      const query = String((module.icon_queries || module.iconQueries || [])[index] || '').slice(0,64);
      slots.push({slot:`${moduleIndex}:${index}`, moduleIndex, index, label:String(labels[index]).slice(0,200), query});
    }
  }
  return Promise.all(slots.map(async slot=>({...slot,candidates:await client.search(slot.query)})));
}
export async function resolveModules(modules, slots, selections, client = createIconifyClient()) {
  const resolved = structuredClone(modules);
  const picked = Array.isArray(selections) ? selections : [];
  for (let m=0;m<resolved.length;m++) {
    const module=resolved[m]; const camel = !('selling_points' in module);
    module[camel?'iconKeys':'icon_keys']=[]; module[camel?'iconAssets':'icon_assets']=[];
  }
  await Promise.all(slots.map(async slot=>{
    const {moduleIndex:m,index,query} = slot;
    if (!Number.isInteger(m) || !Number.isInteger(index) || m<0 || m>=resolved.length || index<0 || index>2 || slot.slot !== `${m}:${index}`) return;
    const module=resolved[m];const camel=!('selling_points' in module);
    const id=String(picked.find(item=>item.slot===slot.slot)?.id || '');
    let result={id:'',status:'placeholder',query};
    if (ID.test(id) && slot.candidates?.includes(id)) {
      try { result={...await client.asset(id),query}; } catch { result.reason='asset-unavailable'; }
    } else result.reason = slot.candidates?.length ? 'no-suitable-match' : 'no-candidates';
    module[camel?'iconKeys':'icon_keys'][index]=result.id;
    module[camel?'iconAssets':'icon_assets'][index]=result;
  }));
  return resolved;
}
async function main() {
  const [command, input, ...args] = process.argv.slice(2);
  const flag = name=>{const index=args.indexOf(name);return index<0 ? undefined : args[index+1]};
  if (!input || !['search','resolve','embed'].includes(command) || !flag('--out')) throw new Error('用法: iconify-icons.mjs search input.json --out candidates.json | resolve input.json --candidates candidates.json --selections selections.json --out filled.json | embed filled.json --html layout-showcase.html --out layout-showcase.html');
  const data=JSON.parse(await fs.readFile(resolve(input),'utf8')); const client=createIconifyClient();
  if(command==='embed') {
    if(!Array.isArray(data.modules)||!data.modules.length)throw new Error('缺少 modules');
    const content=JSON.stringify(data.modules).replaceAll('<','\\u003c');
    const revision=createHash('sha256').update(content).digest('hex').slice(0,16);
    const html=await fs.readFile(resolve(flag('--html')),'utf8');
    const tag='<script type="application/json" data-iconify-modules data-revision="'+revision+'">'+content+'</script>';
    const clean=html.replace(/<script\b[^>]*\bdata-iconify-modules\b[^>]*>[\s\S]*?<\/script>/g,'');
    await fs.writeFile(resolve(flag('--out')),clean.replace('</head>',tag+'\n</head>'));
    console.log('已直接填入 HTML；无需输入框或再次调用文案 API');return;
  }
  let output;
  if(command==='search') output={slots:await searchModules(data.modules,client)};
  else {
    const candidates=JSON.parse(await fs.readFile(resolve(flag('--candidates')),'utf8'));
    const selection=JSON.parse(await fs.readFile(resolve(flag('--selections')),'utf8'));
    output={...data, modules:await resolveModules(data.modules,candidates.slots,selection.selections,client)};
  }
  await fs.writeFile(resolve(flag('--out')),JSON.stringify(output,null,2)+'\n');
  console.log(command==='search' ? 'Iconify 候选检索完成，请按语义选择或留空' : '图标已填入；空匹配保持圈圈＋叉叉占位');
}
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main().catch(error=>{console.error(error.message);process.exitCode=1});
