// 고정된 자리에서 화면을 찍는다 (에셋을 바꾸기 전후 비교용). 개발 서버가 떠 있어야 한다.
// 사용: npm run shots -- <접두어> <light|dark> 이름=x,y,z,yaw,pitch [이름=?museum=archive&debug=1 …]
//   → shots/<접두어>-<이름>.png. 환경 변수: SHOT_URL(기본 http://localhost:5199/), WAIT(밀리초, 기본 6000), CHROME(크롬 실행 파일)
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const BASE = process.env.SHOT_URL ?? 'http://localhost:5199/';
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
mkdirSync('shots', { recursive: true });
const [, , prefix, theme, ...shots] = process.argv;
const KEY = 'museum.theme';
const port = 9333 + Math.floor(Math.random() * 500);
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${join(tmpdir(), 'museum-shots-chrome')}`, '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--window-size=1600,900', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets;
for (let i = 0; i < 40; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(250); } }
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pending = new Map(); const logs = [];
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result ?? m); pending.delete(m.id); } if (m.method === 'Runtime.consoleAPICalled' && m.params.type !== 'log') logs.push(m.params.type + ': ' + m.params.args.map((a) => a.value ?? a.description).join(' ')); if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + m.params.exceptionDetails.exception?.description); };
const send = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.addScriptToEvaluateOnNewDocument', { source: `try{localStorage.setItem(${JSON.stringify(KEY)},${JSON.stringify(theme)})}catch(e){}` });
for (const shot of shots) {
  const name = shot.slice(0, shot.indexOf('='));
  const at = shot.slice(name.length + 1);
  const url = at.startsWith('?') ? `${BASE}${at}` : `${BASE}?debug=1&shot=${at}`;
  await send('Page.navigate', { url });
  await sleep(Number(process.env.WAIT ?? 6000));
  const state = await send('Runtime.evaluate', { expression: 'JSON.stringify((({calls,triangles,effects})=>({calls,triangles,effects}))(window.__museum?.state?.() ?? {}))', returnByValue: true });
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`shots/${prefix}-${name}.png`, Buffer.from(data, 'base64'));
  console.log(name, state.result?.value);
}
console.log([...new Set(logs)].slice(0, 12).join('\n'));
ws.close(); chrome.kill();
