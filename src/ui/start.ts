// 시작 화면: 로비의 층별 안내판.
import type { FloorNo } from '../data/types';
import { FLOOR_NAMES } from '../world/layout';

export interface Start {
  show(): void;
  hide(): void;
}

const HELP: [string, string][] = [
  ['W A S D', '이동'],
  ['마우스', '시점'],
  ['Shift', '달리기'],
  ['클릭', '유물 살펴보기'],
  ['Esc', '나가기'],
];

export function createStart(options: {
  counts: Record<FloorNo, number>;
  webgl: boolean;
  onEnter: () => void;
  onCredits: () => void;
}): Start {
  const root = document.createElement('main');
  root.className = 'start';
  root.hidden = true;
  const total = Object.values(options.counts).reduce((sum, count) => sum + count, 0);

  const head = document.createElement('header');
  const title = document.createElement('h1');
  title.textContent = '열린 유물관';
  const lead = document.createElement('p');
  lead.className = 'start-lead';
  lead.textContent = `스미스소니언과 국가유산청이 공개한 3D 유물 ${total}점을 다섯 층에 걸쳐 걸어서 둘러봅니다.`;
  head.append(title, lead);

  const board = document.createElement('ol');
  board.className = 'directory';
  board.setAttribute('aria-label', '층별 안내');
  for (const floor of [5, 4, 3, 2, 1] as FloorNo[]) {
    const row = document.createElement('li');
    const no = document.createElement('span');
    no.className = 'directory-floor';
    no.textContent = `${floor}층`;
    const name = document.createElement('span');
    name.className = 'directory-name';
    name.textContent = FLOOR_NAMES[floor];
    const count = document.createElement('span');
    count.className = 'directory-count';
    count.textContent = `${options.counts[floor]}점`;
    row.append(no, name, count);
    if (floor === 1) {
      const here = document.createElement('span');
      here.className = 'directory-here';
      here.textContent = '입구';
      row.append(here);
    }
    board.append(row);
  }

  const actions = document.createElement('div');
  actions.className = 'start-actions';
  const enter = document.createElement('button');
  enter.type = 'button';
  enter.className = 'primary';
  enter.textContent = '입장하기';
  enter.addEventListener('click', options.onEnter);
  const credits = document.createElement('button');
  credits.type = 'button';
  credits.textContent = '출처와 라이선스';
  credits.addEventListener('click', options.onCredits);
  actions.append(enter, credits);

  const help = document.createElement('dl');
  help.className = 'start-help';
  for (const [key, what] of HELP) {
    const group = document.createElement('div');
    const dt = document.createElement('dt');
    dt.textContent = key;
    const dd = document.createElement('dd');
    dd.textContent = what;
    group.append(dt, dd);
    help.append(group);
  }

  root.append(head, board);
  if (options.webgl) root.append(actions, help);
  else {
    const fallback = document.createElement('p');
    fallback.className = 'start-fallback';
    fallback.textContent =
      '이 브라우저에서는 3D 화면(WebGL)을 쓸 수 없어 박물관에 들어갈 수 없습니다. 최신 Chrome, Edge, Safari, Firefox 에서 다시 열어 주세요.';
    root.append(fallback, actions);
    enter.remove();
  }
  const note = document.createElement('p');
  note.className = 'start-note';
  note.textContent = '공개 3D 데이터를 활용한 비공식 가상 박물관입니다.';
  root.append(note);
  document.body.append(root);

  return {
    show() {
      root.hidden = false;
      enter.focus();
    },
    hide() {
      root.hidden = true;
    },
  };
}
