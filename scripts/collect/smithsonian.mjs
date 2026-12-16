// Smithsonian Open Access 에서 CC0 3D 유물의 메타데이터와 GLB 를 받고, GLB 는 용량을 줄여 둔다.
//   node scripts/collect/smithsonian.mjs [--refresh]
//   --refresh: 받아 둔 응답을 쓰지 않고 이용조건을 다시 확인한다.
// 환경변수 SI_API_KEY (api.data.gov 키). 없으면 DEMO_KEY 를 쓴다(시간당 한도가 낮음).
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { curateNatural, pickCc0Glb, rightsProblem, toArtifact, verifiedDate } from './lib.mjs';
import { TooLargeError, fetchFile, fetchJson } from './net.mjs';
import { optimizeGlb } from './optimize.mjs';

const ROOT = new URL('../../', import.meta.url);
const RAW_DIR = new URL('data/raw/', ROOT);
const MODEL_DIR = new URL('public/models/si/', ROOT);
const WORK_DIR = new URL('data/raw/si-work/', ROOT);
const MANIFEST = new URL('data/manifest.json', ROOT);
const API = 'https://api.si.edu/openaccess/api/v1.0/search';
// 받는 곳은 이 두 호스트뿐이다. 다른 곳으로 넘기는 응답은 따라가지 않는다.
const API_HOSTS = ['api.si.edu'];
const MODEL_HOSTS = ['3d-api.si.edu'];
const MAX_API_BYTES = 128 * 1024 * 1024;
const TIMEOUT_MS = 5 * 60_000;
const PAGE = 1000;
const PER_ROOM = 40; // 4층 전시실(소장 부서)당 최대 유물 수
const MAX_BYTES = 30 * 1024 * 1024;
const CONCURRENCY = 4;
const REFRESH = process.argv.includes('--refresh');
/** 쓰인 응답들을 받은 시각. 가장 오래된 것이 확인일이 된다. */
const fetchedAt = [];

mkdirSync(RAW_DIR, { recursive: true });
mkdirSync(MODEL_DIR, { recursive: true });
mkdirSync(WORK_DIR, { recursive: true });

async function fetchPage(start) {
  const cache = new URL(`oa_${start}.json`, RAW_DIR);
  if (!REFRESH && existsSync(cache)) {
    fetchedAt.push(statSync(cache).mtimeMs);
    return JSON.parse(readFileSync(cache, 'utf8'));
  }
  // 키는 주소가 아니라 머리말로 보낸다(주소는 오류 문구나 중간 기록에 남기 쉽다).
  const key = process.env.SI_API_KEY || 'DEMO_KEY';
  const url = `${API}?q=${encodeURIComponent('online_media_type:"3D Models"')}&rows=${PAGE}&start=${start}`;
  const body = await fetchJson(url, { hosts: API_HOSTS, headers: { 'X-Api-Key': key }, maxBytes: MAX_API_BYTES, timeoutMs: TIMEOUT_MS }).catch((error) => {
    throw new Error(`Open Access API ${error.message} (start=${start})`);
  });
  if (!body?.response?.rows) throw new Error(`Open Access API 응답 형식이 다릅니다 (start=${start})`);
  writeFileSync(cache, JSON.stringify(body));
  fetchedAt.push(Date.now());
  return body;
}

async function fetchAllRecords() {
  const first = await fetchPage(0);
  const rows = [...first.response.rows];
  for (let start = PAGE; start < first.response.rowCount; start += PAGE) {
    rows.push(...(await fetchPage(start)).response.rows);
  }
  return rows;
}

function isGlb(path) {
  if (!existsSync(path) || statSync(path).size < 12) return false;
  const fd = openSync(path, 'r');
  const head = Buffer.alloc(4);
  readSync(fd, head, 0, 4, 0);
  closeSync(fd);
  return head.toString('latin1') === 'glTF';
}

/** @returns {Promise<boolean>} 사용할 수 있는 GLB 가 준비됐는지 */
async function download(artifact) {
  const target = fileURLToPath(new URL(`${artifact.id.slice(3)}.glb`, MODEL_DIR));
  // 이미 받은 파일은 다시 받지 않는다. 압축 전에 받아 둔 파일은 `npm run optimize` 로 줄인다.
  if (isGlb(target)) return true;
  // 용량을 모르는 파일(downloadSize 가 매우 큼)은 응답 헤더로 다시 확인한다.
  const sizeKnown = artifact.downloadSize < Number.MAX_SAFE_INTEGER;
  if (sizeKnown && artifact.downloadSize > MAX_BYTES) return false;
  const name = `${artifact.id.slice(3)}.glb`;
  const temp = fileURLToPath(new URL(`download-${name}`, WORK_DIR));
  const packed = fileURLToPath(new URL(`packed-${name}`, WORK_DIR));
  let lastError = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await fetchFile(artifact.downloadUrl, temp, { hosts: MODEL_HOSTS, maxBytes: MAX_BYTES, timeoutMs: TIMEOUT_MS });
      if (!isGlb(temp)) throw new Error('glb 형식이 아님');
      await optimizeGlb(temp, packed);
      if (!isGlb(packed)) throw new Error('압축 결과가 glb 형식이 아님');
      renameSync(packed, target);
      rmSync(temp, { force: true });
      return true;
    } catch (error) {
      rmSync(temp, { force: true });
      rmSync(packed, { force: true });
      // 상한보다 큰 파일은 다시 받아도 같으므로 조용히 건너뛴다.
      if (error instanceof TooLargeError) return false;
      lastError = String(error.message).split('\n')[0];
    }
  }
  console.warn(`  받지 못함: ${artifact.id} (${lastError})`);
  return false;
}

async function pool(items, worker) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await worker(items[index]);
      }
    }),
  );
  return results;
}

const records = await fetchAllRecords();
const today = verifiedDate(fetchedAt);
console.log(`Open Access 3D 레코드: ${records.length}건`);

const skipped = { 'CC0 glb 없음': 0, '권리 표기 문제': 0, '층 배정 없음': 0 };
const candidates = [];
for (const record of records) {
  const artifact = toArtifact(record, today);
  if (artifact) candidates.push(artifact);
  else if (!pickCc0Glb(record)) skipped['CC0 glb 없음']++;
  else if (rightsProblem(record)) skipped['권리 표기 문제']++;
  else skipped['층 배정 없음']++;
}
console.log('제외:', skipped);

const selected = curateNatural(candidates, PER_ROOM);
console.log(`선별: ${selected.length}건 (후보 ${candidates.length}건). GLB 내려받는 중...`);

const ok = await pool(selected, download);
const ready = selected.filter((_, index) => ok[index]);

// 4층 전시실에서 받지 못한 만큼, 아직 시도하지 않은 같은 전시실 유물로 채운다.
const tried = new Set(selected.map((artifact) => artifact.id));
for (const room of [...new Set(candidates.filter((a) => a.floor === 4).map((a) => a.room))].sort()) {
  for (;;) {
    const need = PER_ROOM - ready.filter((a) => a.room === room).length;
    const leftover = candidates.filter((a) => a.room === room && !tried.has(a.id));
    if (need <= 0 || !leftover.length) break;
    const extra = curateNatural(leftover, need);
    for (const artifact of extra) tried.add(artifact.id);
    const extraOk = await pool(extra, download);
    ready.push(...extra.filter((_, index) => extraOk[index]));
  }
}

const artifacts = ready
  .map(({ downloadUrl, downloadSize, ...artifact }) => artifact)
  .sort((a, b) => a.floor - b.floor || a.room.localeCompare(b.room, 'en') || a.title.localeCompare(b.title, 'en') || a.id.localeCompare(b.id));

const existing = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : [];
const others = existing.filter((item) => item.source !== 'smithsonian');
writeFileSync(MANIFEST, `${JSON.stringify([...others, ...artifacts], null, 1)}\n`);

const perFloor = {};
for (const artifact of artifacts) perFloor[artifact.floor] = (perFloor[artifact.floor] ?? 0) + 1;
console.log(`스미스소니언 ${artifacts.length}건 기록. 층별:`, perFloor);
