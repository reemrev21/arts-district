// 시작 화면: 제목은 하늘에 걸고 거리 풍경은 가운데에 그대로 비워 두며, 아래에 입장, 다섯 박물관 안내, 자료 출처를 놓는다.
// 출처와 비공식 안내는 이용조건이므로 이 화면에서 지우거나 숨기지 않는다.
import { ALL_MUSEUMS, MUSEUMS, countLabel, pieceCount, type MuseumId } from '../data/museums';
import { t } from '../i18n/lang';
import { MUSEUM_TINT } from '../world/emblem';
import { CREDITS_TITLE, CREDITS_URL, DISCLAIMER } from './credits';
import { DISTRICT_NAME } from './hud';
import { languageSwitch } from './langSwitch';

export interface Start {
  show(): void;
  hide(): void;
}

const HELP: [string, string][] = t(
  [
    ['끌기', '둘러보기'],
    ['바닥 누르기', '걸어가기'],
    ['지도 누르기', '바로 이동'],
    ['W A S D', '걷기'],
    ['Shift', '달리기'],
    ['E', '입장, 앉기, 살펴보기'],
    ['Esc', '메뉴와 지도'],
  ],
  [
    ['Drag', 'Look around'],
    ['Click the floor', 'Walk there'],
    ['Click the map', 'Jump there'],
    ['W A S D', 'Walk'],
    ['Shift', 'Run'],
    ['E', 'Enter, sit, inspect'],
    ['Esc', 'Menu and map'],
  ],
);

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
/** 제목: 지구 이름을 낱말로 나눠 적는다 (대소문자는 글꼴에 맞춰 화면에서만 바꾼다) */
const TITLE = DISTRICT_NAME.split(' ').map((word) => word[0] + word.slice(1).toLowerCase());
const CHANGE_NOTE = t(
  '모델은 화면에 맞게 형식과 용량을 바꿔 실었고, 유물마다 소장처와 원본 주소를 함께 적습니다.',
  'The models were converted in format and reduced in size for the screen, and each artifact is shown with its holder and a link to the original.',
);

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};

export function createStart(options: {
  counts: Record<MuseumId, number>;
  webgl: boolean;
  onEnter: () => void;
}): Start {
  const root = el('main', 'start');
  root.hidden = true;
  // 소개 글의 합계는 3D 유물만 센다 (회화관의 그림은 안내 목록에 따로 적는다).
  const total = MUSEUMS.reduce((sum, museum) => sum + options.counts[museum.id], 0);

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

  const intro = el('section', 'start-intro');
  const lead = el(
    'p',
    'start-lead',
    t(
      `스미스소니언 협회와 국가유산청이 공개한 3D 유물 ${total}점을,\n거리를 따라 선 다섯 박물관에서 걸어서 둘러봅니다.`,
      `Walk through five museums along one street and see ${total} 3D artifacts\nreleased as open data by the Smithsonian Institution and the Korea Heritage Service.`,
    ),
  );
  const entry = el('div', 'start-entry');
  const enter = el('button', 'primary', t('거리로 들어가기', 'Enter the street'));
  enter.type = 'button';
  enter.addEventListener('click', options.onEnter);
  // 들어가는 방향을 가리키는 가는 화살표: 가리키면 앞으로 조금 나아간다.
  enter.insertAdjacentHTML(
    'beforeend',
    '<svg class="start-arrow" viewBox="0 0 28 12" width="28" height="12" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 6h26M21.5 1 27 6l-5.5 5"/></svg>',
  );
  if (options.webgl) {
    const help = el('dl', 'start-help');
    for (const [key, what] of HELP) {
      const group = el('div');
      group.append(el('dt', '', key), el('dd', '', what));
      help.append(group);
    }
    entry.append(enter, help);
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
    );
  }
  intro.append(lead, entry);

  const board = el('ol', 'directory');
  board.setAttribute('aria-label', t('박물관 안내', 'Museum directory'));
  for (const museum of ALL_MUSEUMS) {
    const row = el('li');
    row.style.setProperty('--tint', MUSEUM_TINT[museum.id]);
    row.append(
      el('span', 'directory-no', museum.no),
      el('strong', 'directory-name', museum.name),
      el('span', 'directory-count', museum.paintings ? countLabel(museum, options.counts[museum.id]) : pieceCount(options.counts[museum.id])),
      el('span', 'directory-title', museum.title),
      el('span', 'directory-theme', museum.theme),
    );
    board.append(row);
  }

  const legal = el('footer', 'start-legal');
  const sources = el('div', 'start-sources');
  sources.append(el('h2', '', t('자료 출처', 'Data sources')));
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
  sources.append(list);
  const notice = el('div', 'start-notice');
  // 아직 거리에 들어가기 전이므로 같은 창에서 출처 페이지로 넘어간다.
  const credits = el('a', 'start-credits', CREDITS_TITLE);
  credits.href = CREDITS_URL;
  notice.append(el('p', 'start-disclaimer', DISCLAIMER), el('p', '', CHANGE_NOTE), credits);
  legal.append(sources, notice);

  const plinth = el('div', 'start-plinth');
  plinth.append(intro, board, legal);
  root.append(title, languageSwitch('start-lang'), plinth);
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
