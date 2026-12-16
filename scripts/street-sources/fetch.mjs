// 예술의 거리에 쓸 CC0 재질을 Poly Haven 에서 받아 data/raw/street/ 에 두고, data/street-sources.json 에 출처를 적는다.
//   npm run street:fetch
// data/street-sources.json 은 이 스크립트만 쓴다(손으로 고치지 않는다).
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fetchFile, fetchJson } from '../collect/net.mjs';
import { FETCH_HOSTS, USER_AGENT, assertHost, run, saveSources } from './lib.mjs';

const RAW = 'data/raw/street';
const RECORD = 'data/street-sources.json';
const wanted = JSON.parse(readFileSync(new URL('./wanted.json', import.meta.url), 'utf8'));

const MAX_JSON_BYTES = 16 * 1024 * 1024;
const MAX_FILE_BYTES = 200 * 1024 * 1024;

/** 받을 때의 조건: Poly Haven 의 호스트만(넘어가는 주소도 하나씩 확인), 정해 둔 시간과 크기 안에서. */
const options = (maxBytes) => ({ hosts: FETCH_HOSTS, headers: { 'User-Agent': USER_AGENT }, maxBytes, timeoutMs: 5 * 60_000 });
// 막히면 돌아가지 않고 멈춘다.
const failed = (url) => (error) => {
  throw new Error(`${error.message} ${url}`);
};

const io = {
  getJson: async (url) => {
    assertHost(url);
    return fetchJson(url, options(MAX_JSON_BYTES)).catch(failed(url));
  },
  download: async (url, to) => {
    assertHost(url);
    const path = join(RAW, to);
    mkdirSync(dirname(path), { recursive: true });
    try {
      await fetchFile(url, `${path}.part`, options(MAX_FILE_BYTES));
    } catch (error) {
      rmSync(`${path}.part`, { force: true });
      failed(url)(error);
    }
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
  await saveSources(kept, io.writeSources);
  console.log(`${RECORD}: ${kept.length}개`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
