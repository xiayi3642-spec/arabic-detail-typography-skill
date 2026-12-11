import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
const req=createRequire(import.meta.url);
let sharp;
try{sharp=req('sharp')}catch{sharp=req('/Users/shaozi/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp')}
const out=path.resolve(process.argv[2]||'transparent-icons');
const glyphs={
 mesh:'<rect x="29" y="29" width="42" height="42" rx="3"/><path d="M39.5 29v42M50 29v42M60.5 29v42M29 39.5h42M29 50h42M29 60.5h42"/>',
 separate:'<rect x="25" y="32" width="12" height="36" rx="3"/><rect x="44" y="32" width="12" height="36" rx="3"/><rect x="63" y="32" width="12" height="36" rx="3"/><path d="M29 40h4M48 40h4M67 40h4M29 60h4M48 60h4M67 60h4"/>',
 fold:'<path d="M29 32h38v38H29zM48 32v38M29 51h38" stroke-dasharray="3 4"/><path d="M29 51h19v19H29zM53 24c12 0 21 7 21 18m0 0-6-6m6 6 5-7"/>',
 leaf:'<path d="M30 68c-6-24 10-35 37-37 2 27-7 44-30 36M29 73l35-36M43 58l-1-11M52 49l10 1"/>',
 airflow:'<path d="M26 58q8-6 16 0t16 0 16 0M26 68q8-6 16 0t16 0 16 0M34 47V30m-5 6 5-6 5 6M50 47V26m-5 6 5-6 5 6M66 47V30m-5 6 5-6 5 6"/>',
 sun:'<circle cx="50" cy="50" r="13"/><path d="M50 24v7M50 69v7M24 50h7M69 50h7M31.6 31.6l5 5M63.4 63.4l5 5M31.6 68.4l5-5M63.4 36.6l5-5"/>',
 shirt:'<path d="m38 31-15 12 9 12 7-5v23h22V50l7 5 9-12-15-12M38 31c1 12 23 12 24 0M38 31h24"/>',
 package:'<path d="m27 38 23-12 23 12v27L50 77 27 65zM27 38l23 12 23-12M50 50v27M39 32l23 12v11"/>'
};
await fs.mkdir(out,{recursive:true});const assets={};
for(const [key,glyph] of Object.entries(glyphs)){
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="384" height="384" viewBox="0 0 100 100" fill="none" stroke="#8A6240" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><circle cx="50" cy="50" r="43"/>${glyph}</svg>`;
 const png=await sharp(Buffer.from(svg)).png().toBuffer();await fs.writeFile(path.join(out,key+'.svg'),svg);await fs.writeFile(path.join(out,key+'.png'),png);
 assets[key]='data:image/png;base64,'+png.toString('base64');
}
await fs.writeFile(path.join(out,'icons.json'),JSON.stringify(assets));console.log('Created '+Object.keys(assets).length+' transparent 384×384 PNG icons: '+out);
