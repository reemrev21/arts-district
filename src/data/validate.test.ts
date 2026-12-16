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
    ['알 수 없는 출처', { source: 'wikimedia' }],
    ['객체에 원래 있는 이름을 쓴 출처', { source: 'constructor' }],
    ['javascript 주소인 원본 URL', { sourceUrl: 'javascript:alert(1)//https://3d.si.edu/' }],
    ['data 주소인 원본 URL', { sourceUrl: 'data:text/html,https://3d.si.edu/' }],
    ['출처의 사이트가 아닌 원본 URL', { sourceUrl: 'https://example.com/object/3d/x' }],
    ['출처의 사이트처럼 보이게 꾸민 원본 URL', { sourceUrl: 'https://3d.si.edu.example.com/x' }],
    ['계정 정보로 꾸민 원본 URL', { sourceUrl: 'https://3d.si.edu@example.com/x' }],
    ['포트를 적은 원본 URL', { sourceUrl: 'https://3d.si.edu:8443/x' }],
    ['꺾쇠가 든 원본 URL', { sourceUrl: 'https://3d.si.edu/x><script>alert(1)</script>' }],
    ['큰따옴표가 든 원본 URL', { sourceUrl: 'https://3d.si.edu/x" onclick="alert(1)' }],
    ['공백이 든 원본 URL', { sourceUrl: 'https://3d.si.edu/x y' }],
    ['줄바꿈이 든 원본 URL', { sourceUrl: 'https://3d.si.edu/x\n[링크](javascript:alert(1))' }],
    ['출처의 사이트가 아닌 근거 URL', { licenseEvidenceUrl: 'https://example.com/openaccess' }],
    ['http 인 근거 URL', { licenseEvidenceUrl: 'http://www.si.edu/openaccess' }],
    ['출처와 맞지 않는 id', { id: 'khs-dpo_3d_200012' }],
    ['머리말뿐인 id', { id: 'si-', model: '/models/si/.glb' }],
    ['폴더를 벗어나는 id', { id: 'si-../../x', model: '/models/si/../../x.glb' }],
    ['빗금이 든 id', { id: 'si-a/b', model: '/models/si/a/b.glb' }],
    ['공백이 든 id', { id: 'si-a b', model: '/models/si/a b.glb' }],
    ['꺾쇠가 든 id', { id: 'si-<b>', model: '/models/si/<b>.glb' }],
    ['폴더를 벗어나는 모델 경로', { model: '/models/../secret.glb' }],
    ['역슬래시가 든 모델 경로', { model: '/models/si\\dpo_3d_200012.glb' }],
    ['id 와 다른 모델 경로', { model: '/models/si/other.glb' }],
    ['다른 출처의 폴더에 든 모델 경로', { model: '/models/khs/dpo_3d_200012.glb' }],
    ['다른 사이트를 가리키는 모델 경로', { model: '//example.com/models/si/dpo_3d_200012.glb' }],
  ])('%s 은 오류다', (_name, patch) => {
    expect(validateManifest([{ ...good, ...patch }]).length).toBeGreaterThan(0);
  });

  it.each([
    ['3d.si.edu', 'https://3d.si.edu/object/3d/x'],
    ['3d-api.si.edu', 'https://3d-api.si.edu/voyager/3d_package:abc'],
    ['n2t.net', 'https://n2t.net/ark:/65665/ng49ca746a5-1ec6-704b-e053-15f76fa0b4fa'],
    ['예전에 받은 http n2t.net', 'http://n2t.net/ark:/65665/ys7e9eeb878'],
    ['collection.cooperhewitt.org', 'https://collection.cooperhewitt.org/objects/18732295/'],
  ])('스미스소니언의 원본 URL 로 %s 를 받는다', (_name, sourceUrl) => {
    expect(validateManifest([{ ...good, sourceUrl }])).toEqual([]);
  });

  it('국가유산청 항목은 공공데이터포털 주소만 받는다', () => {
    const khs = {
      ...good,
      id: 'khs-15089245',
      source: 'khs',
      model: '/models/khs/15089245.glb',
      license: 'KOGL-1',
      sourceUrl: 'https://www.data.go.kr/data/15089245/fileData.do',
      licenseEvidenceUrl: 'https://www.data.go.kr/data/15089245/fileData.do',
    };
    expect(validateManifest([khs])).toEqual([]);
    expect(validateManifest([{ ...khs, sourceUrl: 'https://3d.si.edu/object/3d/x' }]).join('\n')).toContain('sourceUrl 이 출처의 사이트가 아닙니다');
    expect(validateManifest([{ ...khs, sourceUrl: 'https://data.go.kr.example.com/data/1/fileData.do' }]).length).toBeGreaterThan(0);
    expect(validateManifest([{ ...khs, licenseEvidenceUrl: 'https://www.si.edu/openaccess' }]).join('\n')).toContain('licenseEvidenceUrl 이 출처의 사이트가 아닙니다');
  });

  it('같은 id 가 두 번 나오면 오류다', () => {
    expect(validateManifest([good, good]).length).toBeGreaterThan(0);
  });

  it('객체가 아닌 항목은 오류다', () => {
    expect(validateManifest([null]).length).toBeGreaterThan(0);
  });
});
