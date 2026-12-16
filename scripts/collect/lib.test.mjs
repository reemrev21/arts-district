import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateManifest } from '../../src/data/validate.ts';
import {
  cleanText, trimCutOff, curateNatural, floorFor, glbGenerator, khsResultUsable, pickCc0Glb, rightsProblem, safeRecordId, siSourceUrl, toArtifact, verifiedDate,
} from './lib.mjs';

const load = () => JSON.parse(readFileSync(new URL('./fixtures/record.json', import.meta.url), 'utf8'));
const media = (record) => record.content.descriptiveNonRepeating.online_media.media;

describe('pickCc0Glb', () => {
  it('CC0 미디어의 glb 중 가장 작은 파일을 고른다', () => {
    const picked = pickCc0Glb(load());
    expect(picked.url).toMatch(/_std_draco\.glb$/);
    expect(picked.size).toBe(1904088);
  });

  it('CC0 가 아니면 null', () => {
    const record = load();
    media(record)[0].usage.access = 'Usage conditions apply';
    expect(pickCc0Glb(record)).toBeNull();
  });

  it('usage 정보가 없으면 null', () => {
    const record = load();
    delete media(record)[0].usage;
    expect(pickCc0Glb(record)).toBeNull();
  });

  it.each([
    ['다른 사이트', 'https://example.com/a.glb'],
    ['http 주소', 'http://3d-api.si.edu/content/a.glb'],
    ['이름만 비슷한 사이트', 'https://3d-api.si.edu.example.com/a.glb'],
    ['계정 정보로 꾸민 주소', 'https://3d-api.si.edu@example.com/a.glb'],
    ['내부 주소', 'http://169.254.169.254/latest/meta-data/a.glb'],
    ['파일 주소', 'file:///etc/passwd'],
  ])('glb 주소가 스미스소니언 3D 저장소가 아니면(%s) 고르지 않는다', (_label, url) => {
    const record = load();
    for (const resource of media(record)[0].resources) resource.url = url;
    expect(pickCc0Glb(record)).toBeNull();
  });

  it('glb 리소스가 없으면 null', () => {
    const record = load();
    media(record)[0].resources = media(record)[0].resources.filter((r) => !r.url.endsWith('.glb'));
    expect(pickCc0Glb(record)).toBeNull();
  });
});

describe('rightsProblem', () => {
  it('제한 표기가 없으면 null', () => {
    expect(rightsProblem(load())).toBeNull();
  });

  it('메타데이터 이용조건이 CC0 가 아니면 사유를 돌려준다', () => {
    const record = load();
    record.content.descriptiveNonRepeating.metadata_usage = { access: 'Usage conditions apply' };
    expect(rightsProblem(record)).toMatch(/metadata/);
  });

  it('objectRights 에 CC0 가 아닌 제한이 적혀 있으면 사유를 돌려준다', () => {
    const record = load();
    record.content.freetext.objectRights = [{ label: 'Restrictions & Rights', content: '© Someone, all rights reserved' }];
    expect(rightsProblem(record)).toMatch(/objectRights/);
  });

  it('objectRights 가 CC0 이면 null', () => {
    const record = load();
    record.content.freetext.objectRights = [{ label: 'Restrictions & Rights', content: 'CC0' }];
    expect(rightsProblem(record)).toBeNull();
  });
});

describe('floorFor', () => {
  it.each([
    ['National Museum of American History', 2],
    ['National Museum of African American History and Culture', 2],
    ['National Postal Museum', 2],
    ['National Museum of Asian Art', 3],
    ['National Portrait Gallery', 3],
    ['Smithsonian American Art Museum', 3],
    ['Cooper Hewitt, Smithsonian Design Museum', 3],
    ['National Museum of African Art', 3],
    ['NMNH - Paleobiology Dept.', 4],
    ['National Air and Space Museum', 5],
    ['Smithsonian Astrophysical Observatory', 5],
  ])('%s → %i층', (source, floor) => {
    expect(floorFor(source)).toEqual({ floor, room: source });
  });

  it('배정 규칙에 없는 기관은 null', () => {
    expect(floorFor('Smithsonian Gardens')).toBeNull();
    expect(floorFor(undefined)).toBeNull();
  });
});

describe('toArtifact', () => {
  it('레코드를 매니페스트 항목으로 바꾼다', () => {
    const artifact = toArtifact(load(), '2026-11-10');
    expect(artifact).toMatchObject({
      id: 'si-nmah_703325',
      source: 'smithsonian',
      title: 'Western Electric tangent galvanometer',
      holder: 'National Museum of American History',
      floor: 2,
      room: 'National Museum of American History',
      model: '/models/si/nmah_703325.glb',
      license: 'CC0',
      attribution: 'National Museum of American History, Smithsonian Open Access (CC0)',
      sourceUrl: 'https://n2t.net/ark:/65665/ng49ca746a5-1ec6-704b-e053-15f76fa0b4fa',
      licenseEvidenceUrl: 'https://www.si.edu/openaccess',
      verifiedAt: '2026-11-10',
      description: '',
    });
    expect(artifact.downloadUrl).toMatch(/^https:\/\/3d-api\.si\.edu\//);
    expect(artifact.facts).toContainEqual(['제작 시기', 'ca 1870']);
    expect(artifact.facts).toContainEqual(['제작자', 'Western Electric']);
  });

  it('설명 계열 notes 만 description 으로 잇는다', () => {
    const record = load();
    record.content.freetext.notes = [
      { label: 'Summary', content: 'First.' },
      { label: 'Record Last Modified', content: '1 Jan 2020' },
      { label: 'Description', content: 'Second.' },
    ];
    expect(toArtifact(record, '2026-11-10').description).toBe('First.\n\nSecond.');
  });

  it('CC0 glb 가 없으면 null', () => {
    const record = load();
    media(record)[0].usage.access = 'Usage conditions apply';
    expect(toArtifact(record, '2026-11-10')).toBeNull();
  });

  it.each(['../../etc/x', '..', 'a/b', 'a\\b', '.env', 'a b', 'a?b', '<b>', '', 'x'.repeat(121)])('record_ID 가 파일 이름으로 쓸 수 없는 값(%j)이면 null', (id) => {
    const record = load();
    record.content.descriptiveNonRepeating.record_ID = id;
    expect(toArtifact(record, '2026-11-10')).toBeNull();
  });

  it('http 로 적힌 원본 링크는 https 로 적는다', () => {
    const record = load();
    record.content.descriptiveNonRepeating.guid = 'http://n2t.net/ark:/65665/ng49ca746a5';
    expect(toArtifact(record, '2026-11-10').sourceUrl).toBe('https://n2t.net/ark:/65665/ng49ca746a5');
  });

  it('원본 링크가 스미스소니언의 사이트가 아니면 그다음 후보(3D 보기 주소)를 쓴다', () => {
    const record = load();
    record.content.descriptiveNonRepeating.record_link = 'javascript:alert(1)';
    record.content.descriptiveNonRepeating.guid = 'https://example.com/phish';
    expect(toArtifact(record, '2026-11-10').sourceUrl).toMatch(/^https:\/\/3d-api\.si\.edu\/voyager\//);
  });

  it('쓸 수 있는 원본 링크가 하나도 없으면 null', () => {
    const record = load();
    record.content.descriptiveNonRepeating.guid = 'https://example.com/phish';
    media(record)[0].content = 'https://example.com/voyager';
    expect(toArtifact(record, '2026-11-10')).toBeNull();
  });

  it('만든 항목은 매니페스트 검사를 통과한다', () => {
    const { downloadUrl, ...artifact } = toArtifact(load(), '2026-11-10');
    expect(downloadUrl).toBeTruthy();
    expect(validateManifest([artifact])).toEqual([]);
  });
});

describe('safeRecordId', () => {
  it('영문·숫자·_ . - 로 된 id 만 받는다', () => {
    expect(safeRecordId('nmah_703325')).toBe(true);
    expect(safeRecordId('saam_1967.56.28')).toBe(true);
    expect(safeRecordId('dpo_3d_200012')).toBe(true);
  });

  it.each(['../x', 'a/b', 'a\\b', '..', 'a..b', '.hidden', '-rf', 'a b', 'a\u0000b', '', 'x'.repeat(121), 42, null, undefined])('%j 는 받지 않는다', (value) => {
    expect(safeRecordId(value)).toBe(false);
  });
});

describe('siSourceUrl', () => {
  it('스미스소니언 계열 사이트의 주소를 https 로 돌려준다', () => {
    expect(siSourceUrl('https://asia.si.edu/object/F1905.14')).toBe('https://asia.si.edu/object/F1905.14');
    expect(siSourceUrl('http://n2t.net/ark:/65665/ys7e9eeb878')).toBe('https://n2t.net/ark:/65665/ys7e9eeb878');
    expect(siSourceUrl('https://collection.cooperhewitt.org/objects/18732295/')).toBe('https://collection.cooperhewitt.org/objects/18732295/');
  });

  it('앞의 후보가 쓸 수 없으면 다음 후보를 쓴다', () => {
    expect(siSourceUrl(undefined, 'javascript:alert(1)', 'https://example.com/', 'https://3d-api.si.edu/voyager/x')).toBe('https://3d-api.si.edu/voyager/x');
  });

  it.each([
    ['javascript 주소', 'javascript:alert(1)//si.edu'],
    ['data 주소', 'data:text/html,si.edu'],
    ['다른 사이트', 'https://example.com/si.edu'],
    ['이름만 비슷한 사이트', 'https://evilsi.edu/'],
    ['뒤에 다른 사이트를 붙인 주소', 'https://www.si.edu.example.com/'],
    ['계정 정보로 꾸민 주소', 'https://www.si.edu@example.com/'],
    ['포트를 적은 주소', 'https://www.si.edu:8443/'],
    ['주소가 아닌 글', 'www.si.edu/openaccess'],
  ])('%s 는 고르지 않는다', (_label, url) => {
    expect(siSourceUrl(url)).toBeNull();
  });
});

describe('curateNatural', () => {
  const item = (id, title, room = 'NMNH - A') => ({ id, title, room, floor: 4 });

  it('전시실마다 속(제목 첫 단어)이 겹치지 않게 고른다', () => {
    const picked = curateNatural(
      [item('1', 'Unio poeyanus'), item('2', 'Unio flexuosa'), item('3', 'Unio alba'), item('4', 'Canis lupus'), item('5', 'Felis catus')],
      3,
    );
    expect(picked.map((a) => a.title.split(' ')[0]).sort()).toEqual(['Canis', 'Felis', 'Unio']);
  });

  it('속이 모자라면 남은 것으로 정원을 채운다', () => {
    const picked = curateNatural([item('1', 'Unio a'), item('2', 'Unio b'), item('3', 'Canis c')], 3);
    expect(picked).toHaveLength(3);
  });

  it('입력 순서와 무관하게 같은 결과를 낸다', () => {
    const items = [item('1', 'Unio b'), item('2', 'Unio a'), item('3', 'Canis c'), item('4', 'Felis d')];
    const ids = (list) => curateNatural(list, 2).map((a) => a.id);
    expect(ids(items)).toEqual(ids([...items].reverse()));
  });

  it('4층이 아닌 유물은 그대로 통과시킨다', () => {
    const other = { id: 'x', title: 'Thing', room: 'R', floor: 2 };
    expect(curateNatural([other, item('1', 'Unio a'), item('2', 'Unio b')], 1)).toContainEqual(other);
  });
});

describe('cleanText', () => {
  it('<br/> 는 줄바꿈으로, 다른 태그와 ** 강조 표시는 지운다', () => {
    expect(cleanText('첫 줄.<br/>둘째 **건순합(健順閤)** 줄<BR>the <i>Edgefield Hive</i>')).toBe(
      '첫 줄.\n둘째 건순합(健順閤) 줄\nthe Edgefield Hive',
    );
  });

  it('부등호가 든 보통 글은 그대로 둔다', () => {
    expect(cleanText('길이 < 3 m, 무게 > 2 kg')).toBe('길이 < 3 m, 무게 > 2 kg');
  });
});

describe('trimCutOff', () => {
  const filler = '가나다라 '.repeat(200); // 1,000자

  it('한도에 닿아 문장 중간에서 끊긴 설명은 가까운 문장 끝까지만 남기고 생략 표시를 붙인다', () => {
    const text = `${filler}디지털 문화유산입니다. 문화재 보존뿐 아니라`;
    expect(trimCutOff(text)).toBe(`${filler}디지털 문화유산입니다. (원문 이하 생략)`);
  });

  it('가까이에 문장 끝이 없으면 끊긴 마지막 낱말만 빼고 말줄임표를 붙인다', () => {
    const text = `첫 문장입니다. ${filler}디지털 복제, VR/AR 체`;
    expect(trimCutOff(text)).toBe(`첫 문장입니다. ${filler}디지털 복제, VR/AR… (원문 이하 생략)`);
  });

  it('짧은 설명, 문장으로 끝난 설명, 이미 표시한 설명은 그대로 둔다', () => {
    expect(trimCutOff('다양하게 활용될 수 있습니다')).toBe('다양하게 활용될 수 있습니다');
    expect(trimCutOff(`${filler}${filler}끝났습니다.`)).toBe(`${filler}${filler}끝났습니다.`);
    const once = trimCutOff(`${filler}디지털 문화유산입니다. 문화재 보존뿐 아니라`);
    expect(trimCutOff(once)).toBe(once);
  });
});

describe('toArtifact 의 글 정리', () => {
  it('제목·설명·세부 정보에 태그가 남지 않는다', () => {
    const record = load();
    record.content.descriptiveNonRepeating.title.content = 'Module <i>Columbia</i>';
    for (const note of record.content.freetext.notes ?? []) note.content = `<em>${note.content}</em>`;
    const artifact = toArtifact(record, '2026-11-10');
    expect(artifact.title).toBe('Module Columbia');
    expect(JSON.stringify([artifact.description, artifact.facts])).not.toMatch(/<\/?em>/);
  });
});

describe('verifiedDate', () => {
  it('가장 오래된 확인 시각의 날짜를 쓴다', () => {
    expect(verifiedDate([Date.UTC(2026, 10, 10, 5), Date.UTC(2026, 10, 3, 23)])).toBe('2026-11-03');
  });
});

describe('khsResultUsable', () => {
  it('수집이 오류로 끝났거나 한 건도 없으면 기존 자료를 바꾸지 않는다', () => {
    expect(khsResultUsable([{ id: 'khs-1' }], 'fetch failed')).toBe(false);
    expect(khsResultUsable([], '')).toBe(false);
    expect(khsResultUsable([{ id: 'khs-1' }], '')).toBe(true);
  });
});

describe('glbGenerator', () => {
  const glb = (json) => {
    const body = Buffer.from(JSON.stringify(json));
    const head = Buffer.alloc(20);
    head.write('glTF', 0, 'latin1');
    head.writeUInt32LE(2, 4);
    head.writeUInt32LE(20 + body.length, 8);
    head.writeUInt32LE(body.length, 12);
    head.write('JSON', 16, 'latin1');
    return Buffer.concat([head, body]);
  };

  it('GLB 를 만든 도구 이름을 읽는다', () => {
    expect(glbGenerator(glb({ asset: { version: '2.0', generator: 'glTF-Transform v4.5.1' } }))).toBe('glTF-Transform v4.5.1');
  });

  it('도구 이름이 없거나 GLB 가 아니면 빈 문자열', () => {
    expect(glbGenerator(glb({ asset: { version: '2.0' } }))).toBe('');
    expect(glbGenerator(Buffer.from('<html>오류</html>'))).toBe('');
    expect(glbGenerator(glb({}).subarray(0, 30))).toBe('');
  });
});
