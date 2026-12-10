import { spawn } from 'node:child_process';
import { openSync, closeSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { serviceProtocol, servicePageId } from './layout-service-info.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const pageId = servicePageId(root);
const firstPort = Number(process.env.LAYOUT_AI_PORT || 8765);
if (!Number.isInteger(firstPort) || firstPort < 1024 || firstPort > 65515) throw new Error('本地服务端口无效');
async function probe(port) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/health`, {signal: AbortSignal.timeout(900)});
    const value = await response.json();
    return value.ok && value.service === 'layout-ai' && value.protocol === serviceProtocol && value.pageId === pageId && value.capabilities?.includes('translate-copy');
  } catch { return false; }
}
async function start(port) {
  const logFile = join(tmpdir(), `arabic-layout-${pageId}-${port}.log`);
  const fd = openSync(logFile, 'a', 0o600);
  let child, exitCode = null;
  try {
    child = spawn(process.execPath, [join(root, 'ai-copy-server.mjs')], {
      cwd: root, detached: true, stdio: ['ignore', fd, fd], env: {...process.env, LAYOUT_AI_PORT: String(port)},
    });
  } finally { closeSync(fd); }
  child.on('error', error => { console.error('本地服务启动失败：'+error.message); exitCode = 1; });
  child.on('exit', code => { exitCode = code ?? 1; });
  child.unref();
  for (let attempt = 0; attempt < 45; attempt++) {
    if (await probe(port)) return true;
    if (exitCode !== null) return false;
    await new Promise(resolve => setTimeout(resolve, 120));
  }
  console.error(`服务未按时就绪，请查看：${logFile}`);
  return false;
}
let readyPort = null;
// Reuse this exact page's service; never open a different product on an occupied port.
for (let port = firstPort; port < firstPort + 20; port++) {
  if (await probe(port) || await start(port)) { readyPort = port; break; }
}
if (readyPort === null) throw new Error('本地服务启动失败，候选端口不可用');
const url = `http://127.0.0.1:${readyPort}/`;
console.log(`排版编辑页：${url}`);
if (!process.argv.includes('--no-open')) {
  const opener = spawn('/usr/bin/open', [url], {stdio: 'ignore'});
  opener.on('error', () => console.error(`请在浏览器打开 ${url}`));
}
