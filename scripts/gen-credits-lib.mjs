// CREDITS.md 본문을 만든다. 유물마다 "- " 로 시작하는 줄이 정확히 하나씩 나온다.
const FLOOR_NAMES = { 1: '한국 국가유산', 2: '미국의 역사', 3: '세계의 예술', 4: '자연사', 5: '우주와 과학' };
const LICENSE_LABELS = { CC0: 'CC0 (퍼블릭 도메인)', 'KOGL-1': '공공누리 제1유형 (출처표시)' };

const escape = (text) => String(text).replace(/\s+/g, ' ').replace(/([\\|\[\]<>*_`])/g, '\\$1');

export function creditsMarkdown(manifest) {
  const out = [
    '# 출처와 라이선스',
    '',
    '이 사이트는 공개 3D 데이터를 활용한 비공식 가상 박물관이며, 스미스소니언 협회나 국가유산청의 공식 서비스가 아닙니다.',
    '',
    '## 데이터',
    '',
    '**Smithsonian Open Access (CC0)**: 2층부터 5층까지의 3D 모델. 3D 파일의 이용조건이 CC0 로 표시된 것만 실었습니다. 안내: <https://www.si.edu/openaccess>, CC0 1.0: <https://creativecommons.org/publicdomain/zero/1.0/deed.ko>',
    '',
    '**국가유산청 공공데이터 (공공누리 제1유형, 출처표시)**: 1층의 3D 모델. 공공데이터포털에 공공누리 제1유형으로 개방된 자료이며, 화면에 맞게 크기와 용량을 줄였습니다. 안내: <https://www.kogl.or.kr/info/license.do>, 공공데이터포털: <https://www.data.go.kr>',
    '',
    '## 소프트웨어',
    '',
    'three.js (MIT 라이선스): <https://github.com/mrdoob/three.js/blob/dev/LICENSE>',
    '',
    `## 전시 유물 ${manifest.length}건`,
  ];
  for (const floor of [1, 2, 3, 4, 5]) {
    const items = manifest.filter((item) => item.floor === floor);
    if (!items.length) continue;
    out.push('', `### ${floor}층 ${FLOOR_NAMES[floor]} (${items.length}건)`, '');
    for (const item of items) {
      out.push(`- **${escape(item.title)}** / ${escape(item.attribution)} / ${LICENSE_LABELS[item.license] ?? escape(item.license)} / 원본 <${item.sourceUrl}> / 확인일 ${item.verifiedAt}`);
    }
  }
  return `${out.join('\n')}\n`;
}
