// 예술의 거리에 쓰는 외부 CC0 재질을 받고 기록하는 데 쓰는 순수 계산과 흐름.
// 네트워크와 파일은 io 로 받아서, 화면이나 네트워크 없이 테스트한다.
//
// 받는 곳은 Poly Haven 하나다. 자료는 모두 CC0 이고(https://polyhaven.com/license),
// API 는 누구나 쓸 수 있으며 프로그램 이름을 User-Agent 로 밝혀야 한다
// (https://github.com/Poly-Haven/Public-API 의 ToS.md, 2026-11-12 확인).

export const ALLOWED_HOSTS = ['polyhaven.com'];
/** 요청을 보내도 되는 곳: 사이트, API, 파일을 내려 주는 곳 */
export const FETCH_HOSTS = ['polyhaven.com', 'api.polyhaven.com', 'dl.polyhaven.org'];
export const API = 'https://api.polyhaven.com';
export const LICENSE_EVIDENCE = 'https://polyhaven.com/license';
/** 사람이나 프로젝트를 드러내지 않는 프로그램 이름 */
export const USER_AGENT = 'artstreet-asset-fetch/1.0';

// 받는 세 장: 색, 법선(OpenGL 방향), AO·거칠기·금속이 R·G·B 에 든 한 장
const MAPS = [
  ['Diffuse', 'diffuse.jpg'],
  ['nor_gl', 'normal.jpg'],
  ['arm', 'arm.jpg'],
];

/** /files/<id> 응답에서 받을 2k jpg 세 개를 고른다. 하나라도 없으면 던진다. */
export function planDownloads(id, files) {
  return MAPS.map(([key, name]) => {
    const url = files?.[key]?.['2k']?.jpg?.url;
    if (!url) throw new Error(`${id}: ${key} 의 2k jpg 가 없다`);
    return { url, to: `${id}/${name}` };
  });
}

/** Poly Haven 의 https 주소가 아니면 던진다. API 응답에 든 주소도 받기 전에 이것으로 본다. */
export function assertHost(url) {
  let parsed = null;
  try {
    parsed = new URL(url);
  } catch {
    // 아래에서 던진다
  }
  if (!parsed || parsed.protocol !== 'https:' || !FETCH_HOSTS.includes(parsed.hostname)) throw new Error(`polyhaven 의 주소가 아니다: ${url}`);
}

/** 기록을 검사한 뒤에만 쓴다. 문제가 있으면 쓰지 않고 던진다. */
export async function saveSources(sources, write) {
  const problems = validateSources(sources);
  if (problems.length) throw new Error(problems.join('\n'));
  await write(sources);
}

/** 같은 id 는 바꿔 쓰고, 없으면 더한다. */
export function recordSource(sources, entry) {
  const at = sources.findIndex((one) => one.id === entry.id);
  return at < 0 ? [...sources, entry] : sources.map((one, i) => (i === at ? entry : one));
}

/** 기록의 문제 목록. 없으면 빈 배열. */
export function validateSources(sources) {
  const problems = [];
  for (const one of sources) {
    const where = one.id || '(id 없음)';
    for (const key of ['id', 'name', 'pageUrl', 'licenseEvidenceUrl', 'verifiedAt']) if (typeof one[key] !== 'string' || !one[key]) problems.push(`${where}: ${key} 가 비었다`);
    for (const key of ['usedIn', 'files']) if (!Array.isArray(one[key]) || one[key].length === 0) problems.push(`${where}: ${key} 가 비었다`);
    if (one.license !== 'CC0') problems.push(`${where}: license 가 CC0 가 아니다 (${one.license})`);
    if (one.verifiedAt && !/^\d{4}-\d{2}-\d{2}$/.test(one.verifiedAt)) problems.push(`${where}: verifiedAt 은 YYYY-MM-DD 여야 한다`);
    if (one.pageUrl) {
      let host = '';
      try {
        host = new URL(one.pageUrl).hostname;
      } catch {
        // 아래에서 문제로 잡힌다
      }
      if (!ALLOWED_HOSTS.includes(host)) problems.push(`${where}: pageUrl 이 허용한 곳이 아니다 (${one.pageUrl})`);
    }
  }
  return problems;
}

/**
 * wanted(쓰임새 → 자료 id)를 받아 기록한다.
 * 한 자료의 세 파일을 모두 받은 뒤에만 그 자료를 기록한다. 받다가 실패하면 그 자료의 파일을 치우고 던진다
 * (그 앞에 끝난 자료의 기록은 남는다).
 */
export async function run(wanted, io) {
  const uses = new Map();
  for (const [use, id] of Object.entries(wanted)) uses.set(id, [...(uses.get(id) ?? []), use]);
  let sources = io.readSources();
  for (const [id, usedIn] of uses) {
    try {
      await io.pause();
      const info = await io.getJson(`${API}/info/${id}`);
      await io.pause();
      const downloads = planDownloads(id, await io.getJson(`${API}/files/${id}`));
      for (const one of downloads) assertHost(one.url);
      if (downloads.every((one) => io.exists(one.to))) {
        io.log(`${id}: 이미 받았다`);
      } else {
        const done = [];
        try {
          for (const one of downloads) {
            await io.pause();
            await io.download(one.url, one.to);
            done.push(one.to);
          }
        } catch (error) {
          for (const path of done) io.remove(path);
          throw error;
        }
        io.log(`${id}: 받았다`);
      }
      sources = recordSource(sources, {
        id,
        name: info.name,
        pageUrl: `https://polyhaven.com/a/${id}`,
        license: 'CC0',
        licenseEvidenceUrl: LICENSE_EVIDENCE,
        verifiedAt: io.today(),
        usedIn,
        files: downloads.map((one) => one.to),
      });
      await saveSources(sources, io.writeSources);
    } catch (error) {
      throw new Error(`${id} 를 받지 못했다: ${error.message}`);
    }
  }
  return sources;
}
