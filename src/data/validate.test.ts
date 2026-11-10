import { describe, expect, it } from 'vitest';
import { validateManifest } from './validate';

const good = {
  id: 'si-dpo_3d_200012',
  source: 'smithsonian',
  title: 'Cassiopeia A Supernova Remnant',
  holder: 'Smithsonian Astrophysical Observatory',
  description: '',
  floor: 5,
  room: 'Smithsonian Astrophysical Observatory',
  model: '/models/si/dpo_3d_200012.glb',
  license: 'CC0',
  attribution: 'Smithsonian Astrophysical Observatory, Smithsonian Open Access (CC0)',
  sourceUrl: 'https://3d.si.edu/object/3d/x',
  licenseEvidenceUrl: 'https://www.si.edu/openaccess',
  verifiedAt: '2026-11-10',
};

describe('validateManifest', () => {
  it('정상 항목은 오류가 없다', () => {
    expect(validateManifest([good])).toEqual([]);
  });

  it.each([
    ['허용되지 않은 라이선스', { license: 'CC-BY-NC' }],
    ['빈 출처표시 문구', { attribution: '' }],
    ['원본 URL 누락', { sourceUrl: undefined }],
    ['http 로 시작하지 않는 근거 URL', { licenseEvidenceUrl: 'www.si.edu/openaccess' }],
    ['잘못된 날짜 형식', { verifiedAt: '2026/11/10' }],
    ['범위를 벗어난 층', { floor: 6 }],
    ['/models/ 밖의 모델 경로', { model: 'https://example.com/a.glb' }],
    ['빈 제목', { title: '' }],
  ])('%s 은 오류다', (_name, patch) => {
    expect(validateManifest([{ ...good, ...patch }]).length).toBeGreaterThan(0);
  });

  it('같은 id 가 두 번 나오면 오류다', () => {
    expect(validateManifest([good, good]).length).toBeGreaterThan(0);
  });

  it('객체가 아닌 항목은 오류다', () => {
    expect(validateManifest([null]).length).toBeGreaterThan(0);
  });
});
