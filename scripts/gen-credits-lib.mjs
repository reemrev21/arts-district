// CREDITS.md 본문을 만든다. 영어 문단 바로 아래에 같은 뜻의 한국어 문단을 둔다.
// 목록은 두 언어가 함께 쓰도록 한 번만 적고, 유물마다 "- " 로 시작하는 줄이 정확히 하나씩 나온다.
// 도슨트 해설 문구는 src/docent/ui.ts 의 UNOFFICIAL_NOTE 두 언어와 같은 글자여야 한다(gen-credits.test.mjs 가 맞는지 본다).
// 화면의 출처 페이지(src/ui/credits.ts)와 같은 문장을 쓴다.

// 매니페스트의 분류 번호(floor)마다 그 유물이 전시되는 박물관. src/data/museums.ts 와 같은 번호·순서·이름이다.
const MUSEUMS = [
  { source: 1, label: '01 HERITAGE · Korean Heritage · 한국 국가유산관' },
  { source: 3, label: '02 ATELIER · World Art · 세계 예술관' },
  { source: 2, label: '03 ARCHIVE · American History · 미국 역사관' },
  { source: 4, label: '04 NATURA · Natural History · 자연사관' },
  { source: 5, label: '05 COSMOS · Space & Science · 우주·과학관' },
];
const LICENSE_LABELS = { CC0: 'CC0 (public domain · 퍼블릭 도메인)', 'KOGL-1': 'KOGL Type 1, attribution · 공공누리 제1유형 (출처표시)' };

const escape = (text) => String(text).replace(/\s+/g, ' ').replace(/([\\|\[\]<>*_`])/g, '\\$1');

/**
 * 주소를 <…> 꼴의 링크로 적는다. http(s) 주소이고 계정 정보가 없으며 링크 밖으로 샐 글자(공백·꺾쇠·따옴표)가 없을 때만 링크로 만들고,
 * 아니면 눌러지지 않는 글자로만 적는다. http 주소는 https 로 적는다(화면의 링크와 같다: src/data/links.ts).
 */
const autolink = (value) => {
  const text = String(value ?? '');
  if (/[\s\u0000-\u001f\u007f<>"`\\]/.test(text)) return escape(text);
  let url;
  try {
    url = new URL(text);
  } catch {
    return escape(text);
  }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password) return escape(text);
  url.protocol = 'https:';
  return `<${url.href}>`;
};

const license = (value) => LICENSE_LABELS[value] ?? escape(value);
/** 제목: 영어 · 한국어 */
const heading = (level, en, ko) => `${'#'.repeat(level)} ${en} · ${ko}`;
/** 영어 문단 바로 아래에 한국어 문단 */
const both = (en, ko) => [en, '', ko];

const DISCLAIMER = {
  en: 'This site is an unofficial virtual museum built with open 3D data. It is not an official service of the Smithsonian Institution or the Korea Heritage Service.',
  ko: '이 사이트는 공개 3D 데이터를 활용한 비공식 가상 박물관이며, 스미스소니언 협회나 국가유산청의 공식 서비스가 아닙니다.',
};
const DOCENT_NOTE = {
  en: "The docent commentary is this site's own summary and rewording of each artifact's source description; it is not the official commentary of the holding institution.",
  ko: '도슨트 해설은 각 유물의 출처 설명을 이 사이트가 간추려 고쳐 쓴 것이며, 소장 기관의 공식 해설이 아닙니다.',
};
const DISTRICT = {
  en: 'the buildings of the five museums and the paintings museum, the floor and wall textures, the museum emblems and the ambient sound were all made directly with the code in this repository.',
  ko: '다섯 박물관과 회화관의 건물, 바닥·벽의 질감, 박물관 상징 무늬, 환경음은 모두 이 저장소의 코드로 직접 만들었습니다.',
};
const NAMES = {
  en: 'The museum names (COSMOS, NATURA, ATELIER, ARCHIVE, HERITAGE, SALON) were invented for this virtual district and have no connection to any real institution.',
  ko: '박물관 이름(COSMOS, NATURA, ATELIER, ARCHIVE, HERITAGE, SALON)은 이 가상 지구를 위해 지은 이름으로 실제 기관과 관계가 없습니다.',
};

/**
 * paintings: data/paintings.json 의 항목 (예술의 거리에 건 그림). 없으면 그 항목을 쓰지 않는다.
 * street: data/street-sources.json 의 sources (예술의 거리에 쓴 외부 공개 자료). 없으면 그 항목을 쓰지 않는다.
 * 거리 자료의 줄은 "* ", 그림의 줄은 "+ " 로 시작해 유물의 "- " 줄과 섞이지 않는다.
 */
export function creditsMarkdown(manifest, street = [], paintings = []) {
  const paintingLines = paintings.length
    ? [
        '',
        heading(2, `Paintings on display (${paintings.length})`, `전시 그림 ${paintings.length}점`),
        '',
        ...both(
          'These are the paintings hung on Art Street and in the paintings museum (06 SALON). Of the works whose source record and image are both marked CC0, only those whose artist died more than 70 years ago, or works made before 1880 whose artist is unknown, are included. The paintings were only reduced in size for the screen and converted to WebP; they were not cropped or color-corrected. CC0 materials carry no attribution requirement, but this site lists each painting’s artist, holder and original address. The gallery names (Deulnyeok Gallery, Siktak Gallery, Mulgyeol Gallery) were invented for this street and have no connection to any real gallery or institution.',
          '예술의 거리와 회화관(06 SALON)에 건 그림입니다. 출처의 기록과 이미지의 이용조건이 CC0 로 표시된 것 가운데, 작가가 세상을 떠난 지 70년이 넘었거나 작가를 알 수 없는 1880년 이전의 작품만 실었습니다. 그림은 화면에 맞게 크기를 줄이고 WebP 로 바꿨을 뿐, 자르거나 색을 고치지 않았습니다. CC0 자료는 출처표시 의무가 없지만 이 사이트는 작가와 소장처, 원본 주소를 함께 적습니다. 갤러리 이름(들녘 화랑, 식탁 화랑, 물결 화랑)은 이 거리를 위해 지은 이름으로 실제 화랑이나 기관과 관계가 없습니다.',
        ),
        '',
        'Each line: title / artist, date / attribution / license / original / date verified  \n각 줄: 제목 / 작가, 연대 / 출처표시 / 이용조건 / 원본 / 확인일',
        '',
        ...paintings.map(
          (one) =>
            `+ **${escape(one.title)}** / ${escape([one.artist || 'Artist unknown · 작가 미상', one.date].filter(Boolean).join(', '))} / ${escape(one.attribution)} / ${license(one.license)} / ${autolink(one.sourceUrl)} / ${escape(one.verifiedAt)}`,
        ),
      ]
    : [];
  const built = street.length
    ? both(
        `The streets of the museum district, ${DISTRICT.en} Art Street combines models made here with materials released under CC0, listed below under “Open materials used on the street”. ${NAMES.en}`,
        `박물관 지구의 거리와 ${DISTRICT.ko} 예술의 거리는 직접 만든 모델에 CC0 로 공개된 재질을 함께 썼고, 쓴 자료는 아래 '거리에 쓴 공개 자료'에 적었습니다. ${NAMES.ko}`,
      )
    : both(
        `The streets, ${DISTRICT.en} No outside images, audio or architectural models were used. ${NAMES.en}`,
        `거리와 ${DISTRICT.ko} 외부 이미지·음원·건축 모델은 쓰지 않았고, ${NAMES.ko}`,
      );
  const streetLines = street.length
    ? [
        heading(2, 'Open materials used on the street', '거리에 쓴 공개 자료'),
        '',
        ...both(
          'These are the materials used for the ground, walls, trees and roofs of Art Street. Only materials released under CC0 were used, reduced in size for the screen and converted to WebP. CC0 materials carry no attribution requirement, but this site lists each material’s name and address.',
          '예술의 거리의 바닥·벽·나무·지붕 재질에 쓴 자료입니다. 모두 CC0 로 공개된 것만 썼고, 화면에 맞게 크기를 줄이고 WebP 로 바꿨습니다. CC0 자료는 출처표시 의무가 없지만 이 사이트는 자료 이름과 주소를 함께 적습니다.',
        ),
        '',
        'Each line: name / license / material page / license terms / date verified  \n각 줄: 이름 / 이용조건 / 자료 페이지 / 이용조건 안내 / 확인일',
        '',
        ...street.map(
          (one) => `* **${escape(one.name)}** / ${license(one.license)} / ${autolink(one.pageUrl)} / ${autolink(one.licenseEvidenceUrl)} / ${escape(one.verifiedAt)}`,
        ),
        '',
      ]
    : [];
  const out = [
    heading(1, 'Sources and Licenses', '출처와 라이선스'),
    '',
    ...both(DISCLAIMER.en, DISCLAIMER.ko),
    '',
    heading(2, 'Data', '데이터'),
    '',
    ...both(
      '**Smithsonian Open Access (CC0)**: the 3D models in the four museums COSMOS · NATURA · ATELIER · ARCHIVE. Only those whose 3D files are marked CC0 are included. About: <https://www.si.edu/openaccess>, CC0 1.0: <https://creativecommons.org/publicdomain/zero/1.0/>',
      '**Smithsonian Open Access (CC0)**: COSMOS · NATURA · ATELIER · ARCHIVE 네 박물관의 3D 모델. 3D 파일의 이용조건이 CC0 로 표시된 것만 실었습니다. 안내: <https://www.si.edu/openaccess>, CC0 1.0: <https://creativecommons.org/publicdomain/zero/1.0/deed.ko>',
    ),
    '',
    ...both(
      '**Korea Heritage Service public data (KOGL Type 1, attribution)**: the 3D models in HERITAGE (Korean Heritage). They were opened on the Public Data Portal under KOGL Type 1 and reduced in size for the screen. The attribution lines below are kept in the original Korean. About: <https://www.kogl.or.kr/info/license.do>, Public Data Portal: <https://www.data.go.kr>',
      '**국가유산청 공공데이터 (공공누리 제1유형, 출처표시)**: HERITAGE(한국 국가유산관)의 3D 모델. 공공데이터포털에 공공누리 제1유형으로 개방된 자료이며, 화면에 맞게 크기와 용량을 줄였습니다. 안내: <https://www.kogl.or.kr/info/license.do>, 공공데이터포털: <https://www.data.go.kr>',
    ),
    '',
    heading(2, 'Docent commentary', '도슨트 해설'),
    '',
    ...both(
      `${DOCENT_NOTE.en} The narration is not a pre-recorded file; it is spoken by the speech synthesis built into the visitor’s device.`,
      `${DOCENT_NOTE.ko} 해설 음성은 미리 만든 파일이 아니라 방문자 기기의 내장 음성 합성으로 재생됩니다.`,
    ),
    '',
    heading(2, 'Buildings, streets and sound', '건물과 거리, 소리'),
    '',
    ...built,
    '',
    ...streetLines,
    heading(2, 'Software', '소프트웨어'),
    '',
    'three.js (MIT License · MIT 라이선스): <https://github.com/mrdoob/three.js/blob/dev/LICENSE>',
    '',
    heading(2, `Artifacts on display (${manifest.length})`, `전시 유물 ${manifest.length}건`),
    '',
    'Each line: title / attribution / license / original / date verified  \n각 줄: 제목 / 출처표시 / 이용조건 / 원본 / 확인일',
  ];
  for (const museum of MUSEUMS) {
    const items = manifest.filter((item) => item.floor === museum.source);
    if (!items.length) continue;
    out.push('', `### ${museum.label} (${items.length})`, '');
    for (const item of items) {
      out.push(`- **${escape(item.title)}** / ${escape(item.attribution)} / ${license(item.license)} / ${autolink(item.sourceUrl)} / ${escape(item.verifiedAt)}`);
    }
  }
  out.push(...paintingLines);
  return `${out.join('\n')}\n`;
}
