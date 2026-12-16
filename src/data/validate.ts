import { linkProblem, safeId } from './links';

const LICENSES = ['CC0', 'KOGL-1'];
const REQUIRED_TEXT = ['id', 'title', 'holder', 'room', 'attribution'] as const;

/**
 * 출처마다 정해진 것: id 머리말, 모델 폴더, 원본 페이지로 적을 수 있는 사이트(그 아래 호스트 포함), 이용조건 근거가 있는 호스트.
 * 스미스소니언의 사이트 목록은 scripts/collect/lib.mjs 의 SI_LINK_SITES 와 같아야 한다.
 */
const SOURCE_RULES = {
  smithsonian: { prefix: 'si-', folder: 'si', sites: ['si.edu', 'n2t.net', 'cooperhewitt.org'], evidence: ['www.si.edu'] },
  khs: { prefix: 'khs-', folder: 'khs', sites: ['www.data.go.kr'], evidence: ['www.data.go.kr'] },
} as const;

/**
 * 매니페스트를 검증한다. 저작권 표기에 필요한 항목이 하나라도 빠지면 오류다.
 * id·모델 경로·주소는 화면의 링크와 파일 주소로 그대로 쓰이므로, 정해 둔 꼴과 사이트가 아니면 오류다.
 * @returns 오류 메시지 목록. 빈 배열이면 통과.
 */
export function validateManifest(items: unknown[]): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();

  items.forEach((raw, index) => {
    if (typeof raw !== 'object' || raw === null) {
      errors.push(`[${index}] 항목이 객체가 아닙니다`);
      return;
    }
    const item = raw as Record<string, unknown>;
    const name = typeof item.id === 'string' && item.id ? item.id : `[${index}]`;
    const fail = (message: string) => errors.push(`${name}: ${message}`);

    for (const key of REQUIRED_TEXT) {
      if (typeof item[key] !== 'string' || !(item[key] as string).trim()) fail(`${key} 가 비어 있습니다`);
    }
    if (typeof item.description !== 'string') fail('description 은 문자열이어야 합니다');
    const rules = Object.hasOwn(SOURCE_RULES, String(item.source)) ? SOURCE_RULES[item.source as keyof typeof SOURCE_RULES] : null;
    if (!rules) fail(`알 수 없는 source: ${String(item.source)}`);
    if (!LICENSES.includes(item.license as string)) fail(`허용되지 않은 라이선스: ${String(item.license)}`);

    // 원본 주소는 그 출처의 사이트여야 한다. 예전에 받은 스미스소니언 주소에 http 가 남아 있어 http 도 받는다(화면에서는 https 로 연다).
    const sourceProblem = linkProblem(item.sourceUrl, rules ? rules.sites : null, true);
    if (sourceProblem) fail(`sourceUrl 이 ${sourceProblem}`);
    const evidenceProblem = linkProblem(item.licenseEvidenceUrl, rules ? rules.evidence : null);
    if (evidenceProblem) fail(`licenseEvidenceUrl 이 ${evidenceProblem}`);

    if (typeof item.verifiedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(item.verifiedAt)) {
      fail('verifiedAt 은 YYYY-MM-DD 형식이어야 합니다');
    }
    if (![1, 2, 3, 4, 5].includes(item.floor as number)) fail(`floor 는 1~5 여야 합니다: ${String(item.floor)}`);

    if (typeof item.id === 'string' && item.id && !safeId(item.id)) fail('id 에는 영문·숫자·_ . - 만 쓸 수 있습니다');
    if (rules && typeof item.id === 'string' && !(item.id.startsWith(rules.prefix) && item.id.length > rules.prefix.length)) fail(`id 가 ${rules.prefix} 로 시작해야 합니다`);
    if (typeof item.model !== 'string' || !/^\/models\/[^?#]+\.glb$/.test(item.model) || item.model.includes('..') || item.model.includes('\\')) {
      fail('model 은 /models/ 아래의 .glb 경로여야 합니다');
    } else if (rules && safeId(item.id) && item.model !== `/models/${rules.folder}/${item.id.slice(rules.prefix.length)}.glb`) {
      fail(`model 은 /models/${rules.folder}/<id 의 뒷부분>.glb 여야 합니다`);
    }
    if (typeof item.id === 'string') {
      if (seen.has(item.id)) fail('id 가 중복됩니다');
      seen.add(item.id);
    }
  });

  return errors;
}
