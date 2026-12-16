// 수집 스크립트의 순수 함수들. 네트워크·파일 접근 없음.

const FLOOR_2 = [
  'National Museum of American History',
  'National Museum of African American History and Culture',
  'National Postal Museum',
];
const FLOOR_3 = [
  'National Museum of Asian Art',
  'National Portrait Gallery',
  'Smithsonian American Art Museum',
  'Cooper Hewitt, Smithsonian Design Museum',
  'National Museum of African Art',
];
const FLOOR_5 = ['National Air and Space Museum', 'Smithsonian Astrophysical Observatory'];

/** 권리 제한이 없다고 볼 수 있는 objectRights 표기. 이 밖의 문구가 있으면 그 유물은 제외한다. */
const CLEAR_RIGHTS = /^(cc0|no known copyright restrictions|public domain)\.?$/i;

/** description 으로 이어 붙일 notes 라벨 (박물관이 쓴 해설문). */
const DESCRIPTION_LABELS = new Set([
  'Summary',
  'Description',
  'Long Description',
  'Description (Brief)',
  'Brief Description',
  'Exhibition Label',
  'Gallery Label',
  'Label',
  'Label Text',
  'Luce Center Label',
  'Caption',
]);

/** 정보 패널에 "항목: 값" 으로 보여 줄 메타데이터. [freetext 키, 원문 라벨, 한국어 라벨] */
const FACT_FIELDS = [
  ['objectType', 'Object Name', '종류'],
  ['objectType', 'Type', '종류'],
  ['name', 'maker', '제작자'],
  ['name', 'Maker', '제작자'],
  ['name', 'Artist', '작가'],
  ['name', 'Sitter', '모델'],
  ['name', 'Manufacturer', '제조사'],
  ['date', 'date made', '제작 시기'],
  ['date', 'Date', '연대'],
  ['date', 'Collection Date', '채집일'],
  ['taxonomicName', 'Taxonomy', '분류'],
  ['notes', 'Geologic Age', '지질 시대'],
  ['place', 'Place', '장소'],
  ['place', 'place made', '제작지'],
  ['physicalDescription', 'Medium', '재료'],
  ['physicalDescription', 'Physical Description', '재질'],
  ['physicalDescription', 'Dimensions', '크기'],
  ['physicalDescription', 'Measurements', '크기'],
  ['creditLine', 'Credit Line', '기증·제공'],
];

/** 원문에 섞인 HTML 태그와 ** 강조 표시를 걷어 낸다. <br> 은 줄바꿈으로 바꾼다. */
export function cleanText(value) {
  return String(value ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?[a-z][^<>]*>/gi, '')
    .replace(/\*\*/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

export const CUT_NOTE = '(원문 이하 생략)';
const SENTENCE_END = /[.!?。][”’"')\]]?(?=\s|$)/g;

/**
 * 공공데이터포털은 설명을 1,000자 안팎에서 잘라서 준다. 길이가 그 한도에 닿았고 문장 중간에서 끊긴 설명은
 * 끝을 다듬고 생략 표시를 붙인다. 가까이(120자 안)에 문장 끝이 있으면 거기까지, 없으면 끊긴 마지막 낱말만 뺀다.
 */
export function trimCutOff(text, limit = 1000) {
  if (text.length < limit - 15 || text.endsWith(CUT_NOTE) || /[.!?。][”’"')\]]?$/.test(text)) return text;
  let end = -1;
  for (const match of text.matchAll(SENTENCE_END)) end = match.index + match[0].length;
  if (end >= text.length - 120) return `${text.slice(0, end)} ${CUT_NOTE}`;
  const word = text.search(/\s+\S*$/);
  const kept = (word > 0 ? text.slice(0, word) : text).replace(/[\s,·:;]+$/, '');
  return `${kept}… ${CUT_NOTE}`;
}

/** 이용조건을 실제로 확인한 날짜: 받아 둔 응답들 가운데 가장 오래된 것의 날짜(UTC). */
export function verifiedDate(timestamps) {
  return new Date(Math.min(...timestamps)).toISOString().slice(0, 10);
}

/** 국가유산청 수집 결과로 기존 모델·매니페스트를 바꿔도 되는지. 오류로 끝났거나 0건이면 바꾸지 않는다. */
export function khsResultUsable(artifacts, reason) {
  return !reason && artifacts.length > 0;
}

const attributesOf = (resource) => Object.assign({}, ...(resource.attributes ?? []));
const nonRepeating = (record) => record?.content?.descriptiveNonRepeating ?? {};

/** 3D 파일을 받는 곳(스미스소니언의 3D 저장소). 레코드가 다른 곳의 파일을 가리키면 그 파일은 고르지 않는다. */
export const SI_MODEL_HOST = 'https://3d-api.si.edu/';

/**
 * record_ID 를 id 와 파일 이름에 그대로 써도 되는지: 영문·숫자로 시작하고 영문·숫자·_ . - 만 쓴다.
 * 폴더를 벗어나는 '..' 나 '/' 가 든 값으로 정해 둔 폴더 밖에 파일을 쓰는 일을 막는다.
 */
export function safeRecordId(value) {
  return typeof value === 'string' && value.length <= 120 && /^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(value) && !value.includes('..');
}

/** 원본 페이지로 적는 스미스소니언 계열 사이트(그 아래 호스트 포함). src/data/validate.ts 의 목록과 같아야 한다. */
const SI_LINK_SITES = ['si.edu', 'n2t.net', 'cooperhewitt.org'];

/**
 * 후보 가운데 스미스소니언 계열 사이트의 http(s) 주소를 차례로 찾아 https 로 돌려준다. 없으면 null.
 * 화면과 출처 문서에 링크로 실리는 값이라, 레코드에 다른 사이트나 다른 종류의 주소가 들어 있어도 싣지 않는다.
 * @param {...unknown} candidates
 * @returns {string | null}
 */
export function siSourceUrl(...candidates) {
  return sourceUrlOn(SI_LINK_SITES, ...candidates);
}

/**
 * 후보 가운데 정해 둔 사이트(그 아래 호스트 포함)의 http(s) 주소를 차례로 찾아 https 로 돌려준다. 없으면 null.
 * 계정 정보나 포트가 든 주소, javascript: 같은 다른 종류의 주소는 고르지 않는다.
 * @param {readonly string[]} sites
 * @param {...unknown} candidates
 * @returns {string | null}
 */
export function sourceUrlOn(sites, ...candidates) {
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    let url;
    try {
      url = new URL(candidate.trim());
    } catch {
      continue;
    }
    if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.port) continue;
    if (!sites.some((site) => url.hostname === site || url.hostname.endsWith(`.${site}`))) continue;
    url.protocol = 'https:';
    return url.href;
  }
  return null;
}

/**
 * CC0 로 표시된 3D 미디어의 glb 중 가장 작은 파일을 고른다. 스미스소니언의 3D 저장소에 있는 파일만 본다.
 * @returns {{url: string, size: number} | null}
 */
export function pickCc0Glb(record) {
  const media = nonRepeating(record).online_media?.media ?? [];
  let best = null;
  for (const entry of media) {
    if (entry?.usage?.access !== 'CC0') continue;
    for (const resource of entry.resources ?? []) {
      const attrs = attributesOf(resource);
      if (attrs.FILE_TYPE !== 'glb' || typeof resource.url !== 'string' || !resource.url.startsWith(SI_MODEL_HOST)) continue;
      const size = Number(attrs.FILE_SIZE) || Number.MAX_SAFE_INTEGER;
      if (!best || size < best.size) best = { url: resource.url, size };
    }
  }
  return best;
}

/**
 * 레코드에 CC0 와 어긋나는 권리 표기가 있는지 확인한다.
 * @returns {string | null} 문제가 있으면 사유, 없으면 null
 */
export function rightsProblem(record) {
  const usage = nonRepeating(record).metadata_usage;
  if (usage?.access !== 'CC0') return `metadata_usage: ${JSON.stringify(usage)}`;
  for (const entry of record?.content?.freetext?.objectRights ?? []) {
    const text = String(entry?.content ?? '').trim();
    if (!CLEAR_RIGHTS.test(text)) return `objectRights: ${text}`;
  }
  return null;
}

/** @returns {{floor: number, room: string} | null} */
export function floorFor(dataSource) {
  if (typeof dataSource !== 'string') return null;
  if (FLOOR_2.includes(dataSource)) return { floor: 2, room: dataSource };
  if (FLOOR_3.includes(dataSource)) return { floor: 3, room: dataSource };
  if (dataSource.startsWith('NMNH - ')) return { floor: 4, room: dataSource };
  if (FLOOR_5.includes(dataSource)) return { floor: 5, room: dataSource };
  return null;
}

export function factsOf(freetext) {
  const facts = [];
  const seen = new Set();
  for (const [key, label, labelKo] of FACT_FIELDS) {
    const values = (freetext[key] ?? [])
      .filter((entry) => entry.label === label)
      .map((entry) => cleanText(entry.content))
      .filter(Boolean);
    if (!values.length) continue;
    const content = [...new Set(values)].join(', ');
    const signature = `${labelKo}|${content}`;
    if (seen.has(signature)) continue;
    seen.add(signature);
    facts.push([labelKo, content]);
  }
  return facts;
}

/** 박물관이 쓴 해설문(notes 중 정해진 라벨)을 이어 붙인다. */
export function descriptionOf(freetext) {
  return (freetext.notes ?? [])
    .filter((entry) => DESCRIPTION_LABELS.has(entry.label))
    .map((entry) => cleanText(entry.content))
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Open Access 레코드를 매니페스트 항목으로 바꾼다.
 * 라이선스를 확인할 수 없거나 층 배정 규칙에 없으면 null. record_ID 나 원본 주소가 쓸 수 없는 값이어도 null.
 * 반환값의 downloadUrl 은 수집용이며 매니페스트에는 기록하지 않는다.
 */
export function toArtifact(record, today) {
  const meta = nonRepeating(record);
  const glb = pickCc0Glb(record);
  const place = floorFor(meta.data_source);
  if (!glb || !place || !safeRecordId(meta.record_ID) || rightsProblem(record)) return null;

  const freetext = record.content?.freetext ?? {};
  const voyager = (meta.online_media?.media ?? []).find((entry) => typeof entry.content === 'string')?.content;
  const sourceUrl = siSourceUrl(meta.record_link, meta.guid, voyager);
  if (!sourceUrl) return null;

  const description = descriptionOf(freetext);

  return {
    id: `si-${meta.record_ID}`,
    source: 'smithsonian',
    title: cleanText(meta.title?.content ?? record.title),
    holder: meta.data_source,
    description,
    facts: factsOf(freetext),
    floor: place.floor,
    room: place.room,
    model: `/models/si/${meta.record_ID}.glb`,
    license: 'CC0',
    attribution: `${meta.data_source}, Smithsonian Open Access (CC0)`,
    sourceUrl,
    licenseEvidenceUrl: 'https://www.si.edu/openaccess',
    verifiedAt: today,
    downloadUrl: glb.url,
    downloadSize: glb.size,
  };
}

const byTitleThenId = (a, b) => a.title.localeCompare(b.title, 'en') || a.id.localeCompare(b.id, 'en');
const genusOf = (artifact) => artifact.title.trim().split(/\s+/)[0].toLowerCase();

/**
 * 4층(자연사)만 전시실별로 perRoom 개까지 선별한다. 같은 속(제목 첫 단어)이 겹치지 않게
 * 먼저 고르고, 모자라면 남은 것으로 채운다. 다른 층은 그대로 통과시킨다. 결과는 결정적이다.
 */
export function curateNatural(artifacts, perRoom) {
  const kept = artifacts.filter((artifact) => artifact.floor !== 4);
  const rooms = new Map();
  for (const artifact of artifacts) {
    if (artifact.floor !== 4) continue;
    if (!rooms.has(artifact.room)) rooms.set(artifact.room, []);
    rooms.get(artifact.room).push(artifact);
  }
  for (const room of [...rooms.keys()].sort()) {
    const sorted = rooms.get(room).sort(byTitleThenId);
    const seen = new Set();
    const firstOfGenus = [];
    const rest = [];
    for (const artifact of sorted) {
      const genus = genusOf(artifact);
      if (seen.has(genus)) rest.push(artifact);
      else {
        seen.add(genus);
        firstOfGenus.push(artifact);
      }
    }
    // 속이 정원보다 많으면 알파벳 앞쪽에 몰리지 않게 고른 간격으로 뽑는다.
    const spread =
      firstOfGenus.length > perRoom
        ? Array.from({ length: perRoom }, (_, i) => firstOfGenus[Math.floor((i * firstOfGenus.length) / perRoom)])
        : firstOfGenus;
    kept.push(...[...spread, ...rest].slice(0, perRoom));
  }
  return kept;
}

/** GLB 를 만든 도구 이름(asset.generator). GLB 가 아니거나 읽을 수 없으면 ''. */
export function glbGenerator(bytes) {
  if (bytes.length < 20 || bytes.toString('latin1', 0, 4) !== 'glTF' || bytes.toString('latin1', 16, 20) !== 'JSON') return '';
  try {
    const json = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
    return String(json?.asset?.generator ?? '');
  } catch {
    return '';
  }
}
