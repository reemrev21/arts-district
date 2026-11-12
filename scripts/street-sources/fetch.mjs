// 예술의 거리에 쓸 CC0 재질을 Poly Haven 에서 받아 data/raw/street/ 에 두고, data/street-sources.json 에 출처를 적는다.
//   npm run street:fetch
// data/street-sources.json 은 이 스크립트만 쓴다(손으로 고치지 않는다).
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { USER_AGENT, run, validateSources } from './lib.mjs';

const RAW = 'data/raw/street';
const RECORD = 'data/street-sources.json';
const wanted = JSON.parse(readFileSync(new URL('./wanted.json', import.meta.url), 'utf8'));

async function get(url) {
  const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  // 막히면 돌아가지 않고 멈춘다.
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response;
}

const io = {
  getJson: async (url) => (await get(url)).json(),
  download: async (url, to) => {
    const path = join(RAW, to);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(`${path}.part`, Buffer.from(await (await get(url)).arrayBuffer()));
    renameSync(`${path}.part`, path);
  },
  exists: (path) => existsSync(join(RAW, path)),
  remove: (path) => rmSync(join(RAW, path), { force: true }),
  readSources: () => (existsSync(RECORD) ? JSON.parse(readFileSync(RECORD, 'utf8')).sources : []),
  writeSources: (sources) => writeFileSync(RECORD, `${JSON.stringify({ sources }, null, 2)}\n`),
  today: () => new Date().toISOString().slice(0, 10),
  pause: () => new Promise((done) => setTimeout(done, 300)),
  log: (line) => console.log(line),
};

try {
  const sources = await run(wanted, io);
  // 이제 쓰지 않는 자료의 항목은 기록에서 뺀다.
  const kept = sources.filter((one) => Object.values(wanted).includes(one.id));
  io.writeSources(kept);
  const problems = validateSources(kept);
  if (problems.length) throw new Error(problems.join('\n'));
  console.log(`${RECORD}: ${kept.length}개`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
