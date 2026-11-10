const LICENSES = ['CC0', 'KOGL-1'];
const SOURCES = ['smithsonian', 'khs'];
const REQUIRED_TEXT = ['id', 'title', 'holder', 'room', 'attribution'] as const;
const URL_FIELDS = ['sourceUrl', 'licenseEvidenceUrl'] as const;

/**
 * 매니페스트를 검증한다. 저작권 표기에 필요한 항목이 하나라도 빠지면 오류다.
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
    if (!SOURCES.includes(item.source as string)) fail(`알 수 없는 source: ${String(item.source)}`);
    if (!LICENSES.includes(item.license as string)) fail(`허용되지 않은 라이선스: ${String(item.license)}`);
    for (const key of URL_FIELDS) {
      if (typeof item[key] !== 'string' || !/^https?:\/\/\S+$/.test(item[key] as string)) {
        fail(`${key} 가 올바른 URL 이 아닙니다`);
      }
    }
    if (typeof item.verifiedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(item.verifiedAt)) {
      fail('verifiedAt 은 YYYY-MM-DD 형식이어야 합니다');
    }
    if (![1, 2, 3, 4, 5].includes(item.floor as number)) fail(`floor 는 1~5 여야 합니다: ${String(item.floor)}`);
    if (typeof item.model !== 'string' || !/^\/models\/[^?#]+\.glb$/.test(item.model)) {
      fail('model 은 /models/ 아래의 .glb 경로여야 합니다');
    }
    if (typeof item.id === 'string') {
      if (seen.has(item.id)) fail('id 가 중복됩니다');
      seen.add(item.id);
    }
  });

  return errors;
}
