// 출처와 라이선스 화면. 전시 중인 모든 유물의 출처표시 문구를 빠짐없이 싣는다.
import type { ExhibitInfo } from '../data/catalog';
import type { FloorNo } from '../data/types';
import { FLOOR_NAMES } from '../world/layout';

export const DISCLAIMER =
  '이 사이트는 공개 3D 데이터를 활용한 비공식 가상 박물관이며, 스미스소니언 협회나 국가유산청의 공식 서비스가 아닙니다.';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};

const isHttp = (url: string) => /^https?:\/\//i.test(url);

const link = (href: string, text: string) => {
  const a = el('a', '', text);
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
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

export function renderCredits(catalog: ExhibitInfo[]): HTMLElement {
  const root = el('div', 'credits');
  root.append(el('h2', '', '출처와 라이선스'), el('p', 'credits-disclaimer', DISCLAIMER));

  root.append(
    source(
      'Smithsonian Open Access (CC0)',
      '2층부터 5층까지의 3D 모델은 스미스소니언 협회가 Smithsonian Open Access 로 공개한 자료 가운데, 3D 파일의 이용조건이 CC0 로 표시된 것만 골라 실었습니다. CC0 자료는 출처표시 의무가 없지만 이 사이트는 소장처와 원본 주소를 함께 적습니다.',
      [
        ['https://www.si.edu/openaccess', 'Smithsonian Open Access 안내'],
        ['https://creativecommons.org/publicdomain/zero/1.0/deed.ko', 'CC0 1.0 전문'],
      ],
    ),
    source(
      '국가유산청 공공데이터 (공공누리 제1유형)',
      '1층의 3D 모델은 국가유산청이 공공데이터포털에 공공누리 제1유형(출처표시)으로 개방한 실측 모델링 자료입니다. 출처를 표시하면 자유롭게 이용할 수 있으며, 이 사이트는 화면에 맞게 크기와 용량을 줄여 싣고 유물마다 출처를 적습니다.',
      [
        ['https://www.kogl.or.kr/info/license.do', '공공누리 이용조건 안내'],
        ['https://www.data.go.kr', '공공데이터포털'],
      ],
    ),
    source('소프트웨어', '화면은 three.js (MIT 라이선스)로 그립니다.', [
      ['https://github.com/mrdoob/three.js/blob/dev/LICENSE', 'three.js 라이선스'],
    ]),
  );

  root.append(el('h2', '', `전시 유물 ${catalog.length}건`));
  for (const floor of [1, 2, 3, 4, 5] as FloorNo[]) {
    const items = catalog.filter((info) => info.floor === floor);
    if (!items.length) continue;
    const section = el('section', 'credits-floor');
    section.append(el('h3', '', `${floor}층 ${FLOOR_NAMES[floor]} (${items.length}건)`));
    const list = el('ul');
    for (const info of items) {
      const li = el('li', 'credits-item');
      li.append(el('strong', '', info.titleKo));
      if (info.titleKo !== info.title) li.append(el('span', 'credits-original', info.title));
      li.append(el('span', 'credits-attribution', info.attribution), el('span', 'credits-license', info.licenseLabel));
      if (isHttp(info.sourceUrl)) li.append(link(info.sourceUrl, '원본 페이지 열기'));
      list.append(li);
    }
    section.append(list);
    root.append(section);
  }
  return root;
}
