// 시작 화면: 처마 밑에서 거리를 내다보는 풍경을 화면 가득 두고, 그 위에 제목 · 입장 글 · 박물관 안내만 얹는다.
// 출처와 비공식 안내는 이용조건이므로 이 화면에서 지우거나 숨기지 않는다(맨 아래 작은 글로 첫 화면에 그대로 둔다).
import { ALL_MUSEUMS, MUSEUMS, countLabel, type MuseumDef, type MuseumId } from '../data/museums';
import { t } from '../i18n/lang';
import { CONTACT_EMAIL, SITE_NAME } from '../site';
import { CREDITS_TITLE, CREDITS_URL, DISCLAIMER } from './credits';
import { languageSwitch } from './langSwitch';

export interface Start {
  show(): void;
  hide(): void;
}

/** 자료 출처: 기관 이름은 출처를 밝히는 문구로만 쓴다. [앞 글, [주소, 링크 글]...] */
const SOURCES: { holder: string; links: [string, string][] }[] = [
  {
    holder: t('스미스소니언 협회', 'Smithsonian Institution'),
    links: [
      ['https://www.si.edu/openaccess', 'Smithsonian Open Access'],
      [t('https://creativecommons.org/publicdomain/zero/1.0/deed.ko', 'https://creativecommons.org/publicdomain/zero/1.0/deed.en'), 'CC0'],
    ],
  },
  {
    holder: t('국가유산청', 'Korea Heritage Service'),
    links: [
      ['https://www.data.go.kr', t('공공데이터포털 공공데이터', 'Public Data Portal (data.go.kr)')],
      ['https://www.kogl.or.kr/info/license.do', t('공공누리 제1유형(출처표시)', 'KOGL Type 1 (attribution)')],
    ],
  },
];
/** 제목: 사이트 이름을 낱말로 나눠 적는다 */
const TITLE = SITE_NAME.split(' ');
const CHANGE_NOTE = t(
  '모델은 화면에 맞게 형식과 용량을 바꿔 실었고, 유물마다 소장처와 원본 주소를 함께 적습니다.',
  'The models were converted in format and reduced in size for the screen, and each artifact is shown with its holder and a link to the original.',
);
/** 오른쪽 위를 가리키는 가는 화살표: 글자 화살표(↗)는 글꼴에 따라 그림 문자로 바뀌므로 직접 그린다 */
const ARROW =
  '<svg class="start-arrow" viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="square" aria-hidden="true"><path d="M1.5 10.5 10.5 1.5M3.5 1.5h7v7"/></svg>';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};

/** 안내에 적는 이름: 건물에 새긴 대문자 이름을 첫 글자만 크게 적는다 (HERITAGE → Heritage) */
const directoryName = (museum: MuseumDef): string => museum.name.charAt(0) + museum.name.slice(1).toLowerCase();

export function createStart(options: {
  counts: Record<MuseumId, number>;
  webgl: boolean;
  onEnter: () => void;
  /** 안내에서 고른 박물관 앞으로 바로 들어간다. 없으면 안내는 글자로만 보인다 */
  onVisit?: (id: MuseumId) => void;
}): Start {
  const root = el('main', 'start');
  root.hidden = true;
  // 합계는 3D 유물과 그림을 따로 센다 (회화관에 건 것은 유물이 아니라 그림이다).
  const total = MUSEUMS.reduce((sum, museum) => sum + options.counts[museum.id], 0);
  const paintings = ALL_MUSEUMS.reduce((sum, museum) => sum + (museum.paintings ? options.counts[museum.id] : 0), 0);

  // 서비스 이름은 거리의 표지판과 같은 지구 이름이다. 낱말마다 줄을 나눌 수 있게 따로 싼다.
  const title = el('h1', 'start-title');
  title.lang = 'en';
  title.setAttribute('aria-label', TITLE.join(' '));
  for (const word of TITLE) {
    const line = el('span', 'start-title-word');
    line.setAttribute('aria-hidden', 'true');
    line.append(el('span', '', word));
    title.append(line);
  }

  // 입장: 채운 버튼 대신 밑줄 그은 글 한 줄. 그 아래에 무엇이 몇 점 있는지만 적는다.
  const entry = el('section', 'start-entry');
  const enter = el('button', 'start-enter');
  enter.type = 'button';
  enter.append(el('span', 'start-enter-text', t('거리로 들어가기', 'Enter the district')));
  enter.insertAdjacentHTML('beforeend', ARROW);
  enter.addEventListener('click', options.onEnter);
  const tally = el(
    'p',
    'start-tally',
    [
      t(`3D 유물 ${total}점`, `${total} 3D artifact${total === 1 ? '' : 's'}`),
      ...(paintings > 0 ? [t(`그림 ${paintings}점`, `${paintings} painting${paintings === 1 ? '' : 's'}`)] : []),
    ].join(' · '),
  );
  if (options.webgl) {
    entry.append(enter, tally);
  } else {
    entry.append(
      el(
        'p',
        'start-fallback',
        t(
          '이 브라우저에서는 3D 화면(WebGL)을 쓸 수 없어 박물관에 들어갈 수 없습니다. 최신 Chrome, Edge, Safari, Firefox 에서 다시 열어 주세요.',
          'This browser cannot show 3D graphics (WebGL), so you cannot enter the museums. Please open the site again in a recent version of Chrome, Edge, Safari or Firefox.',
        ),
      ),
      tally,
    );
  }

  // 박물관 안내: 가는 선 하나 아래에 번호와 이름만 한 줄로 늘어놓는다. 누르면 그 박물관 앞으로 들어간다.
  const visit = options.webgl ? options.onVisit : undefined;
  const board = el('ol', 'directory');
  board.setAttribute('aria-label', t('박물관 안내', 'Museum directory'));
  for (const museum of ALL_MUSEUMS) {
    const row = el('li');
    row.dataset.museum = museum.id;
    const label = visit ? el('button', 'directory-item') : el('span', 'directory-item');
    label.append(el('span', 'directory-no', museum.no), el('span', 'directory-name', directoryName(museum)));
    // 무엇을 모은 곳이고 몇 점인지는 가리켰을 때 보인다.
    label.title = `${museum.title} · ${countLabel(museum, options.counts[museum.id])}`;
    if (label instanceof HTMLButtonElement) {
      label.type = 'button';
      label.addEventListener('click', () => visit?.(museum.id));
    }
    row.append(label);
    board.append(row);
  }

  const legal = el('footer', 'start-legal');
  const sources = el('div', 'start-sources');
  // 아직 거리에 들어가기 전이므로 같은 창에서 출처 페이지로 넘어간다.
  const credits = el('a', 'start-credits', CREDITS_TITLE);
  credits.href = CREDITS_URL;
  const head = el('div', 'start-sources-head');
  head.append(el('h2', '', t('자료 출처', 'Data sources')), credits);
  const list = el('ul');
  for (const source of SOURCES) {
    const item = el('li');
    item.append(el('span', 'start-source-holder', source.holder));
    for (const [href, text] of source.links) {
      const a = el('a', '', text);
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      item.append(a);
    }
    list.append(item);
  }
  sources.append(head, list);
  const notice = el('div', 'start-notice');
  // 협업 제안과 문의를 받는 주소.
  const contact = el('p', 'start-contact');
  const mail = el('a', '', CONTACT_EMAIL);
  mail.href = `mailto:${CONTACT_EMAIL}`;
  contact.append(el('span', 'start-contact-label', t('협업 및 문의', 'Collaboration and contact')), mail);
  notice.append(el('p', 'start-disclaimer', DISCLAIMER), el('p', '', CHANGE_NOTE), contact);
  legal.append(sources, notice);

  const foot = el('div', 'start-foot');
  foot.append(board, legal);
  root.append(title, languageSwitch('start-lang', { short: true }), entry, foot);
  if (!options.webgl) root.classList.add('is-flat');
  document.body.append(root);

  return {
    show() {
      root.hidden = false;
      if (options.webgl) enter.focus();
    },
    hide() {
      root.hidden = true;
    },
  };
}
