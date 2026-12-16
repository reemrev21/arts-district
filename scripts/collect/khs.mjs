// 공공데이터포털(data.go.kr)의 국가유산청 3D 실측모델링 데이터 중
// 이용허락범위가 "공공누리 제1유형(출처표시)" 로 명시된 OBJ 만 받아 GLB 로 변환한다.
//   node scripts/collect/khs.mjs [--refresh]
//   --refresh: 받아 둔 데이터셋 정보를 쓰지 않고 이용허락범위를 다시 확인한다.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanText, khsResultUsable, trimCutOff, verifiedDate } from './lib.mjs';
import { fetchFile, fetchText } from './net.mjs';
import { extractFlat } from './unzip.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const RAW_DIR = join(ROOT, 'data/raw/khs');
const MODEL_DIR = join(ROOT, 'public/models/khs');
const MANIFEST = join(ROOT, 'data/manifest.json');
const BIN = join(ROOT, 'node_modules/.bin');
const PORTAL = 'https://www.data.go.kr';
// 받는 곳은 공공데이터포털 한 곳이다. 다른 곳으로 넘기는 응답은 따라가지 않는다.
const HOSTS = ['www.data.go.kr'];
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (museum data collector)' };
const KOGL1 = '공공저작물 : 출처표시 (제 1유형)';
const KEYWORDS = ['국가유산청 실측모델링', '국가유산청 3D 모델링'];
const SEARCH_PAGES = 6;
const MAX_ITEMS = 28;
const MAX_ZIP_BYTES = 330 * 1024 * 1024;
const MAX_GLB_BYTES = 30 * 1024 * 1024;
const MAX_PAGE_BYTES = 16 * 1024 * 1024;
const ZIP_TIMEOUT_MS = 30 * 60_000;
const REFRESH = process.argv.includes('--refresh');

/** 전시실(유적) 이름. 제목에 이 말이 들어 있으면 그 전시실로 간다. */
const SITES = ['경복궁', '창덕궁', '창경궁', '덕수궁', '종묘', '사직단', '성균관', '흥인지문', '불국사'];

mkdirSync(RAW_DIR, { recursive: true });
mkdirSync(MODEL_DIR, { recursive: true });

const text = (url) =>
  fetchText(url, { hosts: HOSTS, headers: HEADERS, maxBytes: MAX_PAGE_BYTES }).catch((error) => {
    throw new Error(`${error.message} ${new URL(url).pathname}`);
  });

const decodeHtml = (value) =>
  value
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

/** 검색 결과에서 국가유산청 3D 파일 데이터셋 후보의 pk 와 제목을 모은다. */
async function findCandidates() {
  const found = new Map();
  for (const keyword of KEYWORDS) {
    for (let page = 1; page <= SEARCH_PAGES; page++) {
      const query = new URLSearchParams({ keyword, dType: 'FILE', currentPage: String(page), perPage: '40' });
      const html = await text(`${PORTAL}/tcs/dss/selectDataSetList.do?${query}`);
      for (const match of html.matchAll(/\/data\/(\d+)\/fileData\.do[^>]*>([\s\S]*?)<\/a>/g)) {
        const title = decodeHtml(match[2]);
        if (title.startsWith('국가유산청') && /모델링/.test(title)) found.set(match[1], title);
      }
    }
  }
  return found;
}

/** 데이터셋 상세 정보(라이선스·형식·첨부파일)를 읽는다. 결과는 data/raw/khs 에 캐시한다. */
async function describe(pk) {
  const cache = join(RAW_DIR, `${pk}.json`);
  if (!REFRESH && existsSync(cache)) return { ...JSON.parse(readFileSync(cache, 'utf8')), checkedAt: statSync(cache).mtimeMs };
  const page = await text(`${PORTAL}/data/${pk}/fileData.do`);
  const match = page.match(/fn_fileDataDown\('(\d+)',\s*'([^']+)',\s*'[^']*',\s*'(\d+)'/);
  if (!match) return null;
  const query = new URLSearchParams({ publicDataPk: pk, publicDataDetailPk: match[2], fileDetailSn: match[3] });
  const body = JSON.parse(await text(`${PORTAL}/tcs/dss/selectFileDataDownload.do?${query}`));
  const info = body.dataSetFileDetailInfo ?? {};
  const result = {
    pk,
    name: info.publicDataSj ?? '',
    description: info.publicDataDc ?? '',
    license: info.license ?? null,
    extension: body.fileDataRegistVO?.atchFileExtsn ?? null,
    downloadUrl: `${PORTAL}/cmm/cmm/fileDownload.do?${new URLSearchParams({ atchFileId: String(body.atchFileId), fileDetailSn: String(body.fileDetailSn) })}`,
  };
  writeFileSync(cache, JSON.stringify(result, null, 1));
  return { ...result, checkedAt: Date.now() };
}

const siteOf = (name) => SITES.find((site) => name.includes(site)) ?? null;

const displayTitle = (name) =>
  name
    .replace(/^국가유산청\s*_\s*/, '')
    .replace(/_?\s*(3D\s*)?(실측\s*)?모델링(\s*_?\s*obj)?$/i, '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** zip 을 풀어(파일명은 EUC-KR) 가장 작은 OBJ 의 경로를 돌려준다. */
function extractObj(zipPath, outDir) {
  const objs = extractFlat(zipPath, outDir).filter((path) => /\.obj$/i.test(path));
  objs.sort((a, b) => statSync(a).size - statSync(b).size);
  return objs[0] ?? null;
}

const run = (tool, args) => execFileSync(join(BIN, tool), args, { stdio: ['ignore', 'ignore', 'pipe'], maxBuffer: 1 << 26 });

/** @returns {Promise<boolean>} GLB 가 준비됐는지 */
async function buildGlb(dataset, target) {
  if (existsSync(target) && statSync(target).size > 12) return true;
  const work = join(RAW_DIR, `work-${dataset.pk}`);
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  try {
    // 원본은 받는 대로 디스크에 쓰고(메모리에 다 올리지 않는다), 밝힌 크기와 달리 상한을 넘겨 보내면 중간에 끊는다.
    const zipPath = join(work, 'source.zip');
    await fetchFile(dataset.downloadUrl, zipPath, { hosts: HOSTS, headers: HEADERS, maxBytes: MAX_ZIP_BYTES, timeoutMs: ZIP_TIMEOUT_MS });
    const obj = extractObj(zipPath, work);
    if (!obj) throw new Error('압축 파일에 OBJ 가 없음');
    const raw = join(work, 'raw.glb');
    // --secure: OBJ 가 가리키는 재질·질감 파일을 이 작업 폴더 안에서만 읽는다(받은 파일이 다른 경로를 가리켜도 읽지 않는다).
    run('obj2gltf', ['-i', obj, '-o', raw, '--secure']);
    run('gltf-transform', [
      'optimize', raw, target,
      '--texture-size', '2048',
      '--texture-compress', 'webp',
      '--compress', 'draco',
      '--simplify-ratio', '0.25',
      '--simplify-error', '0.001',
    ]);
    if (statSync(target).size > MAX_GLB_BYTES) {
      rmSync(target, { force: true });
      throw new Error('변환 결과가 30MB 초과');
    }
    return true;
  } catch (error) {
    rmSync(target, { force: true });
    console.warn(`  받지 못함: ${dataset.name} (${String(error.message).split('\n')[0]})`);
    return false;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

const artifacts = [];
let reason = '';

try {
  const candidates = await findCandidates();
  console.log(`국가유산청 3D 데이터셋 후보: ${candidates.size}건`);

  const bySite = new Map();
  let noLicense = 0;
  for (const pk of [...candidates.keys()].sort()) {
    const dataset = await describe(pk).catch(() => null);
    if (!dataset) continue;
    // 이용허락범위가 공공누리 제1유형으로 명시된 OBJ 만 통과시킨다.
    if (dataset.license !== KOGL1) {
      noLicense++;
      continue;
    }
    if (String(dataset.extension).toLowerCase() !== 'obj') continue;
    const site = siteOf(dataset.name);
    if (!site) continue;
    if (!bySite.has(site)) bySite.set(site, []);
    bySite.get(site).push(dataset);
  }
  console.log(`공공누리 제1유형 미명시로 제외: ${noLicense}건`);

  // 유적별로 돌아가며 고른다.
  const queue = [];
  const lists = SITES.filter((site) => bySite.has(site)).map((site) => bySite.get(site).sort((a, b) => a.name.localeCompare(b.name, 'ko')));
  for (let round = 0; lists.some((list) => list.length > round); round++) {
    for (const list of lists) if (list[round]) queue.push(list[round]);
  }

  for (const dataset of queue) {
    if (artifacts.length >= MAX_ITEMS) break;
    const target = join(MODEL_DIR, `${dataset.pk}.glb`);
    console.log(`  ${dataset.name}`);
    if (!(await buildGlb(dataset, target))) continue;
    const page = `${PORTAL}/data/${dataset.pk}/fileData.do`;
    artifacts.push({
      id: `khs-${dataset.pk}`,
      source: 'khs',
      title: displayTitle(dataset.name),
      holder: '국가유산청',
      description: trimCutOff(cleanText(dataset.description)),
      facts: [],
      floor: 1,
      room: siteOf(dataset.name),
      model: `/models/khs/${dataset.pk}.glb`,
      license: 'KOGL-1',
      attribution: `국가유산청, 「${dataset.name}」, 공공데이터포털, 공공누리 제1유형(출처표시)`,
      sourceUrl: page,
      licenseEvidenceUrl: page,
      verifiedAt: verifiedDate([dataset.checkedAt]),
    });
  }
} catch (error) {
  reason = String(error.message);
}

if (!khsResultUsable(artifacts, reason)) {
  console.error(`국가유산청 수집을 마치지 못했습니다${reason ? ` (${reason})` : ' (0건)'}. 기존 모델과 매니페스트는 그대로 둡니다.`);
  process.exit(1);
}

// 이번에 쓰지 않는 예전 GLB 는 지운다.
const keep = new Set(artifacts.map((artifact) => basename(artifact.model)));
for (const file of readdirSync(MODEL_DIR)) if (!keep.has(file)) rmSync(join(MODEL_DIR, file), { force: true });

const existing = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : [];
const others = existing.filter((item) => item.source !== 'khs');
writeFileSync(MANIFEST, `${JSON.stringify([...artifacts, ...others], null, 1)}\n`);
console.log(`1층(국가유산청): ${artifacts.length}건`);
