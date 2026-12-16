// Smithsonian Open Access 에서 CC0 회화의 메타데이터와 이미지를 받고, 이미지는 전시용 크기로 줄여 둔다.
//   node scripts/collect/paintings-si.mjs [--refresh]
//   --refresh: 받아 둔 응답을 쓰지 않고 이용조건을 다시 확인한다.
// 환경변수 SI_API_KEY (api.data.gov 키). 없으면 DEMO_KEY 를 쓴다(시간당 한도가 낮음).
// 싣는 기준은 paintings-lib.mjs 에 있다. 이 파일은 받아 오고 고르고 적는 일만 한다.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { verifiedDate } from './lib.mjs';
import { fetchBytes, fetchJson } from './net.mjs';
import { chooseForRooms, siPainting } from './paintings-lib.mjs';
import { shrink } from './picture.mjs';

const ROOT = new URL('../../', import.meta.url);
const RAW_DIR = new URL('data/raw/paintings/', ROOT);
const OUT_DIR = new URL('public/models/paintings/', ROOT);
const MANIFEST = new URL('data/paintings.json', ROOT);
const ROOMS = new URL('data/painting-rooms.json', ROOT);
const API = 'https://api.si.edu/openaccess/api/v1.0/search';
const QUERY = 'object_type:"Paintings" AND online_media_type:"Images" AND unit_code:SAAM';
const API_HOSTS = ['api.si.edu'];
const IMAGE_HOST = 'https://ids.si.edu/';
// ids.si.edu 는 큰 파일을 스미스소니언 Open Access 의 공식 저장소(AWS 공개 데이터 등록부의 smithsonian-open-access)로 넘겨 준다.
// 넘어가는 곳은 이 둘만 받아들이고, 넘어갈 때마다 확인한다.
const IMAGE_HOSTS = ['ids.si.edu', 'smithsonian-open-access.s3-us-west-2.amazonaws.com'];
const PAGE = 1000;
const MAX_BYTES = 60 * 1024 * 1024;
const MAX_API_BYTES = 128 * 1024 * 1024;
const TIMEOUT_MS = 5 * 60_000;
const CONCURRENCY = 3;
const AGENT = 'museum-collector';
const REFRESH = process.argv.includes('--refresh');
/** 쓰인 응답들을 받은 시각. 가장 오래된 것이 확인일이 된다. */
const fetchedAt = [];

mkdirSync(RAW_DIR, { recursive: true });
mkdirSync(OUT_DIR, { recursive: true });

async function fetchPage(start) {
  const cache = new URL(`si_${start}.json`, RAW_DIR);
  if (!REFRESH && existsSync(cache)) {
    fetchedAt.push(statSync(cache).mtimeMs);
    return JSON.parse(readFileSync(cache, 'utf8'));
  }
  // 키는 주소가 아니라 머리말로 보낸다(주소는 오류 문구나 중간 기록에 남기 쉽다).
  const key = process.env.SI_API_KEY || 'DEMO_KEY';
  const url = `${API}?q=${encodeURIComponent(QUERY)}&fq=${encodeURIComponent('media_usage:CC0')}&rows=${PAGE}&start=${start}`;
  const headers = { 'user-agent': AGENT, 'X-Api-Key': key };
  const body = await fetchJson(url, { hosts: API_HOSTS, headers, maxBytes: MAX_API_BYTES, timeoutMs: TIMEOUT_MS }).catch((error) => {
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

const fileOf = (id, suffix = '') => fileURLToPath(new URL(`${id}${suffix}.webp`, OUT_DIR));

/** 그림 파일 세 장을 준비하고 전시용의 [너비, 높이] 를 돌려준다. 못 받으면 null. */
async function prepare(painting) {
  const ready = ['', '_1k', '_4k'].every((suffix) => existsSync(fileOf(painting.id, suffix)));
  if (!ready) {
    // 이미지는 그 기관의 주소에서만 받는다.
    if (!painting.downloadUrl.startsWith(IMAGE_HOST)) return null;
    let lastError = '';
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const bytes = await fetchBytes(painting.downloadUrl, { hosts: IMAGE_HOSTS, headers: { 'user-agent': AGENT }, maxBytes: MAX_BYTES, timeoutMs: TIMEOUT_MS });
        await shrink(bytes, fileOf(painting.id).slice(0, -'.webp'.length));
        lastError = '';
        break;
      } catch (error) {
        for (const suffix of ['', '_1k', '_4k']) rmSync(fileOf(painting.id, suffix), { force: true });
        lastError = String(error.message).split('\n')[0];
      }
    }
    if (lastError) {
      console.warn(`  받지 못함: ${painting.id} (${lastError})`);
      return null;
    }
  }
  const { width, height } = await sharp(fileOf(painting.id)).metadata();
  return [width, height];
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
const collectYear = Number(today.slice(0, 4));
console.log(`Open Access 회화 레코드: ${records.length}건`);

let candidates = records.map((record) => siPainting(record, today, collectYear)).filter(Boolean);
console.log(`싣는 기준을 통과한 그림: ${candidates.length}점 (제외 ${records.length - candidates.length}건)`);

const rooms = JSON.parse(readFileSync(ROOMS, 'utf8'));
const pixels = new Map();
let chosen = [];
// 받지 못한 그림은 후보에서 빼고 다시 고른다.
for (let round = 0; round < 6; round++) {
  chosen = chooseForRooms(candidates, rooms);
  const fresh = chosen.filter((one) => !pixels.has(one.id));
  const sizes = await pool(fresh, prepare);
  fresh.forEach((one, index) => pixels.set(one.id, sizes[index]));
  const failed = new Set(chosen.filter((one) => !pixels.get(one.id)).map((one) => one.id));
  if (!failed.size) break;
  candidates = candidates.filter((one) => !failed.has(one.id));
  chosen = chosen.filter((one) => !failed.has(one.id));
}

const order = new Map(rooms.map((room, index) => [room.place, index]));
const paintings = chosen
  .map(({ downloadUrl, ...painting }) => ({ ...painting, pixels: pixels.get(painting.id) }))
  .sort((a, b) => order.get(a.place) - order.get(b.place) || a.id.localeCompare(b.id, 'en'));

const existing = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : [];
const others = existing.filter((item) => item.source !== 'smithsonian');
writeFileSync(MANIFEST, `${JSON.stringify([...others, ...paintings], null, 1)}\n`);

// 매니페스트에 없는 스미스소니언 그림 파일은 지운다(출처 표시 없이 남는 파일을 두지 않는다).
const kept = new Set(paintings.map((one) => one.id));
for (const name of readdirSync(OUT_DIR)) {
  const id = name.replace(/(_1k|_4k)?\.webp$/, '');
  if (name.startsWith('si-p-') && !kept.has(id)) rmSync(new URL(name, OUT_DIR), { force: true });
}

const perPlace = {};
for (const one of paintings) perPlace[one.place] = (perPlace[one.place] ?? 0) + 1;
console.log(`스미스소니언 그림 ${paintings.length}점 기록. 자리별:`, perPlace);
for (const room of rooms) {
  if ((perPlace[room.place] ?? 0) < room.count) console.warn(`  모자람: ${room.place} ${perPlace[room.place] ?? 0}/${room.count}`);
}
