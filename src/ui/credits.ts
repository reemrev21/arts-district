// 출처와 라이선스 페이지. 전시 중인 모든 유물의 출처표시 문구를 빠짐없이 싣는다.
import type { ExhibitInfo } from '../data/catalog';
import { EXTERNAL_REL, externalUrl } from '../data/links';
import { MUSEUMS } from '../data/museums';
import type { PaintingInfo } from '../data/paintings';

export const DISCLAIMER =
  '이 사이트는 공개 3D 데이터를 활용한 비공식 가상 박물관이며, 스미스소니언 협회나 국가유산청의 공식 서비스가 아닙니다.';
// 도슨트 화면의 UNOFFICIAL_NOTE 와 같은 글자다(docent/ui.ts 는 스타일을 끌어와 출처 페이지에서는 가져오지 않고, 시험이 같은지 본다).
export const DOCENT_NOTE =
  '도슨트 해설은 각 유물의 출처 설명을 이 사이트가 간추려 고쳐 쓴 것이며, 소장 기관의 공식 해설이 아닙니다.';
/** 출처와 라이선스 페이지의 주소 */
export const CREDITS_URL = '/credits/';
export const CREDITS_TITLE = '출처와 라이선스';

/** 예술의 거리에 쓴 외부 공개 자료 한 건 (data/street-sources.json 의 sources) */
export interface StreetSource {
  name: string;
  pageUrl: string;
  license: string;
  licenseEvidenceUrl: string;
  verifiedAt: string;
}

const DISTRICT = '다섯 박물관과 회화관의 건물, 바닥·벽의 질감, 박물관 상징 무늬, 환경음은 모두 이 사이트의 코드로 직접 만들었습니다.';
const NAMES = '박물관 이름(COSMOS, NATURA, ATELIER, ARCHIVE, HERITAGE, SALON)은 이 가상 지구를 위해 지은 이름으로 실제 기관과 관계가 없습니다.';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};

const link = (href: string, text: string) => {
  const a = el('a', '', text);
  a.href = href;
  a.target = '_blank';
  a.rel = EXTERNAL_REL;
  return a;
};

/** 데이터에 적힌 주소로 가는 링크. 주소가 http(s) 가 아니면 링크를 만들지 않는다(빈 배열). */
const dataLink = (url: string, text: string): HTMLAnchorElement[] => {
  const href = externalUrl(url);
  return href ? [link(href, text)] : [];
};

function source(title: string, body: string, links: [string, string][]) {
  const section = el('section', 'credits-source');
  section.append(el('h3', '', title), el('p', '', body));
  const list = el('ul');
  for (const [href, text] of links) {
    const li = el('li');
    li.append(link(href, text));
    list.append(li);
  }
  section.append(list);
  return section;
}

/** 거리에 쓴 공개 자료: 자료마다 이름·라이선스·확인한 날짜와 자료 페이지 링크를 싣는다. */
function streetSection(street: StreetSource[]): HTMLElement {
  const section = el('section', 'credits-source');
  section.append(
    el('h3', '', '거리에 쓴 공개 자료'),
    el('p', '', '예술의 거리의 바닥·벽·나무·지붕 재질에 쓴 자료입니다. 모두 CC0 로 공개된 것만 썼고, 화면에 맞게 크기를 줄이고 WebP 로 바꿨습니다. CC0 자료는 출처표시 의무가 없지만 이 사이트는 자료 이름과 주소를 함께 적습니다.'),
  );
  const list = el('ul');
  for (const one of street) {
    const li = el('li', 'credits-item');
    li.append(el('strong', '', one.name), el('span', 'credits-license', `${one.license === 'CC0' ? 'CC0 (퍼블릭 도메인)' : one.license} · 확인일 ${one.verifiedAt}`));
    li.append(...dataLink(one.pageUrl, '자료 페이지 열기'), ...dataLink(one.licenseEvidenceUrl, '이용조건 안내'));
    list.append(li);
  }
  section.append(list);
  return section;
}

/** 전시 그림: 그림마다 제목·작가·출처표시·라이선스·확인한 날짜와 원본 링크를 싣는다. */
function paintingSection(paintings: PaintingInfo[]): HTMLElement {
  const section = el('section', 'credits-museum credits-paintings');
  section.append(
    el('h2', '', `전시 그림 ${paintings.length}점`),
    el('p', '', '예술의 거리와 회화관(06 SALON)에 건 그림입니다. 출처의 기록과 이미지의 이용조건이 CC0 로 표시된 것 가운데, 작가가 세상을 떠난 지 70년이 넘었거나 작가를 알 수 없는 1880년 이전의 작품만 실었습니다. 그림은 화면에 맞게 크기를 줄이고 WebP 로 바꿨을 뿐, 자르거나 색을 고치지 않았습니다. CC0 자료는 출처표시 의무가 없지만 이 사이트는 작가와 소장처, 원본 주소를 함께 적습니다. 갤러리 이름(들녘 화랑, 식탁 화랑, 물결 화랑)은 이 거리를 위해 지은 이름으로 실제 화랑이나 기관과 관계가 없습니다.'),
  );
  const list = el('ul');
  for (const one of paintings) {
    // 유물 줄(.credits-item)과 세는 이름을 달리한다. 모양은 같은 규칙을 함께 쓴다.
    const li = el('li', 'credits-painting');
    li.append(el('strong', '', one.titleKo));
    if (one.titleKo !== one.title) li.append(el('span', 'credits-original', one.title));
    li.append(
      el('span', 'credits-attribution', [one.artist || '작가 미상', one.date].filter(Boolean).join(', ')),
      el('span', 'credits-attribution', one.attribution),
      el('span', 'credits-license', `${one.licenseLabel} · 확인일 ${one.verifiedAt}`),
    );
    li.append(...dataLink(one.sourceUrl, '원본 페이지 열기'));
    list.append(li);
  }
  section.append(list);
  return section;
}

export function renderCredits(catalog: ExhibitInfo[], street: StreetSource[] = [], paintings: PaintingInfo[] = []): HTMLElement {
  const root = el('div', 'credits');
  root.append(el('h1', '', CREDITS_TITLE), el('p', 'credits-disclaimer', DISCLAIMER));

  root.append(
    source(
      'Smithsonian Open Access (CC0)',
      'COSMOS · NATURA · ATELIER · ARCHIVE 네 박물관의 3D 모델은 스미스소니언 협회가 Smithsonian Open Access 로 공개한 자료 가운데, 3D 파일의 이용조건이 CC0 로 표시된 것만 골라 실었습니다. CC0 자료는 출처표시 의무가 없지만 이 사이트는 소장처와 원본 주소를 함께 적습니다.',
      [
        ['https://www.si.edu/openaccess', 'Smithsonian Open Access 안내'],
        ['https://creativecommons.org/publicdomain/zero/1.0/deed.ko', 'CC0 1.0 전문'],
      ],
    ),
    source(
      '국가유산청 공공데이터 (공공누리 제1유형)',
      'HERITAGE(한국 국가유산관)의 3D 모델은 국가유산청이 공공데이터포털에 공공누리 제1유형(출처표시)으로 개방한 실측 모델링 자료입니다. 출처를 표시하면 자유롭게 이용할 수 있으며, 이 사이트는 화면에 맞게 크기와 용량을 줄여 싣고 유물마다 출처를 적습니다.',
      [
        ['https://www.kogl.or.kr/info/license.do', '공공누리 이용조건 안내'],
        ['https://www.data.go.kr', '공공데이터포털'],
      ],
    ),
    source(
      '도슨트 해설',
      `${DOCENT_NOTE} 해설 음성은 미리 만든 파일이 아니라 방문자 기기의 내장 음성 합성으로 재생됩니다.`,
      [],
    ),
    source(
      '건물과 거리, 소리',
      street.length
        ? `박물관 지구의 거리와 ${DISTRICT} 예술의 거리는 직접 만든 모델에 CC0 로 공개된 재질을 함께 썼고, 쓴 자료는 아래 '거리에 쓴 공개 자료'에 적었습니다. ${NAMES}`
        : `거리와 ${DISTRICT} 외부 이미지·음원·건축 모델은 쓰지 않았고, ${NAMES}`,
      [],
    ),
    ...(street.length ? [streetSection(street)] : []),
    source('소프트웨어', '화면은 three.js (MIT 라이선스)로 그립니다.', [
      ['https://github.com/mrdoob/three.js/blob/dev/LICENSE', 'three.js 라이선스'],
    ]),
  );

  root.append(el('h2', '', `전시 유물 ${catalog.length}건`));
  for (const museum of MUSEUMS) {
    const items = catalog.filter((info) => info.floor === museum.source);
    if (!items.length) continue;
    const section = el('section', 'credits-museum');
    section.append(el('h3', '', `${museum.no} ${museum.name} ${museum.title} (${items.length}건)`));
    const list = el('ul');
    for (const info of items) {
      const li = el('li', 'credits-item');
      li.append(el('strong', '', info.titleKo));
      if (info.titleKo !== info.title) li.append(el('span', 'credits-original', info.title));
      li.append(el('span', 'credits-attribution', info.attribution), el('span', 'credits-license', info.licenseLabel));
      li.append(...dataLink(info.sourceUrl, '원본 페이지 열기'));
      list.append(li);
    }
    section.append(list);
    root.append(section);
  }
  if (paintings.length) root.append(paintingSection(paintings));
  return root;
}

/** 페이지 전체: 위에 사이트로 돌아가는 링크를 두고, 그 아래에 출처 목록을 싣는다. */
export function renderCreditsPage(catalog: ExhibitInfo[], street: StreetSource[] = [], paintings: PaintingInfo[] = []): HTMLElement {
  const root = el('main', 'credits-page');
  const nav = el('nav', 'credits-nav');
  nav.setAttribute('aria-label', '사이트');
  const home = el('a', 'credits-home', 'Museum District 로 돌아가기');
  home.href = '/';
  nav.append(home);
  root.append(nav, renderCredits(catalog, street, paintings));
  return root;
}
