// 시작 화면: 거리 풍경을 위에 그대로 두고, 아래에 제목과 입장, 다섯 박물관 안내, 자료 출처를 차례로 놓는다.
// 출처와 비공식 안내는 이용조건이므로 이 화면에서 지우거나 숨기지 않는다.
import { MUSEUMS, type MuseumId } from '../data/museums';
import { MUSEUM_TINT } from '../world/emblem';
import { DISCLAIMER } from './credits';
import { DISTRICT_NAME } from './hud';

export interface Start {
  show(): void;
  hide(): void;
}

const HELP: [string, string][] = [
  ['끌기', '둘러보기'],
  ['바닥 누르기', '걸어가기'],
  ['W A S D', '걷기'],
  ['Shift', '달리기'],
  ['E', '입장, 앉기, 살펴보기'],
  ['Esc', '메뉴와 지도'],
];

/** 자료 출처: 기관 이름은 출처를 밝히는 문구로만 쓴다. [앞 글, [주소, 링크 글]...] */
const SOURCES: { holder: string; links: [string, string][] }[] = [
  {
    holder: '스미스소니언 협회',
    links: [
      ['https://www.si.edu/openaccess', 'Smithsonian Open Access'],
      ['https://creativecommons.org/publicdomain/zero/1.0/deed.ko', 'CC0'],
    ],
  },
  {
    holder: '국가유산청',
    links: [
      ['https://www.data.go.kr', '공공데이터포털 공공데이터'],
      ['https://www.kogl.or.kr/info/license.do', '공공누리 제1유형(출처표시)'],
    ],
  },
];
const CHANGE_NOTE = '모델은 화면에 맞게 형식과 용량을 바꿔 실었고, 유물마다 소장처와 원본 주소를 함께 적습니다.';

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
  onCredits: () => void;
}): Start {
  const root = el('main', 'start');
  root.hidden = true;
  const total = Object.values(options.counts).reduce((sum, count) => sum + count, 0);

  // 맨 위: 어디인지와, 공식 서비스가 아니라는 점을 가장 먼저 보인다.
  const top = el('header', 'start-top');
  top.append(el('p', 'start-tag', '비공식 가상 박물관'));

  const intro = el('section', 'start-intro');
  const headline = el('div', 'start-headline');
  // 서비스 이름은 거리의 표지판과 같은 지구 이름이다.
  const title = el('h1', '', DISTRICT_NAME);
  title.lang = 'en';
  headline.append(
    title,
    el('p', 'start-lead', `스미스소니언 협회와 국가유산청이 공개한 3D 유물 ${total}점을,\n거리를 따라 선 다섯 박물관에서 걸어서 둘러봅니다.`),
  );
  const entry = el('div', 'start-entry');
  const enter = el('button', 'primary', '거리로 들어가기');
  enter.type = 'button';
  enter.addEventListener('click', options.onEnter);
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
        '이 브라우저에서는 3D 화면(WebGL)을 쓸 수 없어 박물관에 들어갈 수 없습니다. 최신 Chrome, Edge, Safari, Firefox 에서 다시 열어 주세요.',
      ),
    );
  }
  intro.append(headline, entry);

  const board = el('ol', 'directory');
  board.setAttribute('aria-label', '박물관 안내');
  for (const museum of MUSEUMS) {
    const row = el('li');
    row.style.setProperty('--tint', MUSEUM_TINT[museum.id]);
    row.append(
      el('span', 'directory-no', museum.no),
      el('strong', 'directory-name', museum.name),
      el('span', 'directory-title', museum.title),
      el('span', 'directory-theme', museum.theme),
      el('span', 'directory-count', `${options.counts[museum.id]}점`),
    );
    board.append(row);
  }

  const legal = el('footer', 'start-legal');
  const sources = el('div', 'start-sources');
  sources.append(el('h2', '', '자료 출처'));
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
  const credits = el('button', 'start-credits', '출처와 라이선스');
  credits.type = 'button';
  credits.addEventListener('click', options.onCredits);
  notice.append(el('p', 'start-disclaimer', DISCLAIMER), el('p', '', CHANGE_NOTE), credits);
  legal.append(sources, notice);

  const plinth = el('div', 'start-plinth');
  plinth.append(intro, board, legal);
  root.append(top, plinth);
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
