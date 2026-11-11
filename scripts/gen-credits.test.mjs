import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { creditsMarkdown } from './gen-credits-lib.mjs';

const item = (over) => ({
  id: 'si-a', source: 'smithsonian', title: 'Apollo 11 Command Module', holder: 'National Air and Space Museum',
  floor: 5, license: 'CC0', attribution: 'National Air and Space Museum, Smithsonian Open Access (CC0)',
  sourceUrl: 'https://example.org/a', licenseEvidenceUrl: 'https://www.si.edu/openaccess', verifiedAt: '2026-11-10', ...over,
});

describe('creditsMarkdown', () => {
  const khs = item({ id: 'khs-1', source: 'khs', title: '경복궁 근정전', floor: 1, license: 'KOGL-1', attribution: '국가유산청, 「경복궁 근정전」, 공공데이터포털, 공공누리 제1유형(출처표시)' });
  const text = creditsMarkdown([item({}), khs, item({ id: 'si-b', title: 'A | B [x]' })]);

  it('유물마다 "- " 로 시작하는 줄이 정확히 하나 있다', () => {
    expect(text.split('\n').filter((line) => line.startsWith('- '))).toHaveLength(3);
  });

  it('출처표시 문구와 원본 주소, 확인일을 싣는다', () => {
    const line = text.split('\n').find((one) => one.includes('경복궁 근정전'));
    expect(line).toContain(khs.attribution);
    expect(line).toContain('https://example.org/a');
    expect(line).toContain('2026-11-10');
  });

  it('비공식 사이트 고지와 두 라이선스 안내가 있다', () => {
    expect(text).toContain('비공식');
    expect(text).toContain('CC0');
    expect(text).toContain('공공누리 제1유형');
  });

  it('도슨트 해설이 고쳐 쓴 비공식 해설이며 내장 음성 합성으로 재생됨을 밝힌다', () => {
    expect(text).toContain('## 도슨트 해설');
    expect(text).toContain('도슨트 해설은 각 유물의 출처 설명을 이 사이트가 간추려 고쳐 쓴 것이며, 소장 기관의 공식 해설이 아닙니다.');
    expect(text).toContain('방문자 기기의 내장 음성 합성');
    expect(text.indexOf('## 도슨트 해설')).toBeLessThan(text.indexOf('## 건물과 거리, 소리'));
  });

  it('생성기의 해설 문구는 화면의 UNOFFICIAL_NOTE 와 글자까지 같다', () => {
    const ui = readFileSync(new URL('../src/docent/ui.ts', import.meta.url), 'utf8');
    const note = /UNOFFICIAL_NOTE = '([^']+)'/.exec(ui)?.[1];
    expect(note).toBeTruthy();
    expect(text).toContain(note);
  });

  it('제목의 마크다운 기호는 글자로 남긴다', () => {
    expect(text).toContain('A \\| B \\[x\\]');
  });
});
