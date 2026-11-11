// 걷는 동안의 화면 표시: 지금 있는 박물관과 층, 층 이동, 가리킨 유물 이름, 할 수 있는 일 안내.
import { MUSEUMS, floorLabel, type MuseumDef, type MuseumId } from '../data/museums';
import { THEME_LABELS, type Theme } from './theme';

export const DISTRICT_NAME = 'MUSEUM DISTRICT';

/** 숫자 키(1–9)를 층 번호(0부터)로 바꾼다. 그 박물관에 없는 층과 다른 키는 null */
export function floorFromKey(code: string, floors: number): number | null {
  const match = /^(?:Digit|Numpad)([1-9])$/.exec(code);
  const floor = match ? Number(match[1]) : 0;
  return floor >= 1 && floor <= floors ? floor - 1 : null;
}

export interface Hud {
  setVisible(visible: boolean): void;
  /** 지금 있는 곳. museum 이 null 이면 거리 */
  setPlace(museum: MuseumDef | null, floor?: number): void;
  /** 가리킨 유물 이름. null 이면 지운다 */
  setTarget(title: string | null): void;
  /** 가까이 있어서 쓸 수 있는 것 (문, 벤치, 안내판, 유물). null 이면 지운다 */
  setPrompt(label: string | null): void;
  /** 전시실에 들어섰을 때 잠깐 보이는 제목 */
  showRoom(title: string, subtitle?: string): void;
  /** 처음 들어왔을 때의 조작 안내 */
  setHint(visible: boolean): void;
  setFps(text: string): void;
  /** 지금 화면 모드 (버튼에는 바꿀 모드 이름이 보인다) */
  setTheme(theme: Theme): void;
  /** 지금 장면이 어두운지: 글자 색을 장면에 맞춘다 (밝은 화면 모드에서도 어두운 전시관에서는 밝은 글자) */
  setTone(dark: boolean): void;
  /** 장소를 옮길 때 화면을 덮는다. 다 덮이면(걷히면) 끝난다. */
  fade(covered: boolean, ms?: number): Promise<void>;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  if (tag === 'button') (node as HTMLButtonElement).type = 'button';
  return node;
};

export function createHud(options: {
  theme: Theme;
  onTheme: (theme: Theme) => void;
  onMenu: () => void;
  onMap: () => void;
  /** 전시 안내(층과 전시실 목록)를 바로 연다 */
  onGuide: () => void;
  /** 박물관별 유물 수 */
  counts: Record<MuseumId, number>;
  /** 안내 바에서 고른 박물관으로 바로 들어간다 */
  onEnter: (id: MuseumId) => void;
  /** 그 박물관 문 앞(거리)으로 간다 */
  onTravel: (id: MuseumId) => void;
  /** 박물관 안에서 거리(그 박물관 문 앞)로 나간다 */
  onExit: () => void;
  /** 층 선택에서 고른 층 (0부터) */
  onFloor: (floor: number) => void;
  /** 안내에 적힌 일을 한다 (E 키와 같다) */
  onInteract: () => void;
  /** 오른쪽 위에 놓을 미니맵 */
  minimap?: HTMLElement;
}): Hud {
  const root = el('div', 'hud');
  root.hidden = true;

  // 왼쪽 위: 지금 있는 박물관과 층
  const place = el('div', 'hud-place');
  place.setAttribute('aria-live', 'polite');
  const placeName = el('p', 'hud-place-name');
  const placeFloor = el('p', 'hud-place-floor');
  // 좁은 화면에서는 안내 바에 글자를 둘 자리가 없어, 전시 안내 버튼을 여기에 둔다.
  const placeGuide = el('button', 'hud-place-guide', '전시 안내');
  placeGuide.addEventListener('click', options.onGuide);
  // 좁은 화면에서는 안내 바의 거리 버튼 대신 여기에서 거리로 나간다 (박물관 안에서만 보인다).
  const placeStreet = el('button', 'hud-place-street', '거리로 나가기');
  placeStreet.addEventListener('click', options.onExit);
  placeStreet.hidden = true;
  place.append(placeName, placeFloor, placeGuide, placeStreet);

  // 왼쪽 아래: 층 이동 (누르거나 숫자 키)
  const floors = el('nav', 'hud-floors');
  floors.setAttribute('aria-label', '층 이동');
  const rail = el('ol');
  floors.append(rail);
  floors.hidden = true;
  let railItems: { item: HTMLLIElement; button: HTMLButtonElement }[] = [];
  let museum: MuseumDef | null | undefined;

  // 위쪽 가운데: 안내 바. 다섯 박물관 바로가기와 지도·화면 모드·메뉴를 한 띠에 묶는다.
  const bar = el('div', 'hud-bar');
  const nav = el('nav', 'hud-nav');
  nav.setAttribute('aria-label', '박물관 바로가기');
  const navList = el('ol');
  nav.append(navList);
  const navItems = MUSEUMS.map((one) => {
    const item = el('li');
    const button = el('button', 'hud-nav-button');
    button.append(el('span', 'hud-nav-no', one.no), el('span', 'hud-nav-name', one.name));
    button.addEventListener('click', () => (one === museum ? options.onGuide() : options.onEnter(one.id)));
    // 올리면 펼쳐지는 안내: 주제, 유물 수, 층 구성
    const card = el('div', 'hud-nav-card');
    card.append(
      el('p', 'hud-nav-card-title', one.title),
      el('p', 'hud-nav-card-theme', one.theme),
      el('p', 'hud-nav-card-meta', `유물 ${options.counts[one.id]}점 · ${one.floors.length}개 층`),
    );
    const actions = el('div', 'hud-nav-card-actions');
    const enter = el('button', 'hud-nav-enter', '입장');
    enter.addEventListener('click', () => options.onEnter(one.id));
    const here = el('button', 'hud-nav-guide', '전시 안내');
    here.addEventListener('click', options.onGuide);
    here.hidden = true;
    const door = el('button', 'hud-nav-door', '문 앞으로');
    door.addEventListener('click', () => options.onTravel(one.id));
    actions.append(enter, here, door);
    card.append(actions);
    item.append(button, card);
    navList.append(item);
    return { museum: one, item, button, enter, here };
  });

  // 안내 바 맨 앞: 거리. 박물관 안에서 누르면 바로 거리로 나가고, 거리에 있을 때는 지금 있는 곳으로 표시된다.
  const street = el('button', 'hud-street');
  street.innerHTML =
    '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.6 3.5 3.5 16.5M12.4 3.5l4.1 13M10 4.5v2M10 9v2.2M10 13.8v2.2"/></svg>'; // 이 파일에 적어 둔 그림뿐이다.
  street.append(el('span', 'hud-street-label', '거리'), el('span', 'hud-tip', '거리로 나가기'));
  street.addEventListener('click', () => {
    if (museum) options.onExit();
  });

  const tools = el('div', 'hud-tools');
  const tool = (className: string, icon: string, label: string, key = '') => {
    const button = el('button', `hud-tool ${className}`);
    button.innerHTML = icon; // 이 파일에 적어 둔 그림뿐이다.
    const tip = el('span', 'hud-tip', label);
    if (key) tip.dataset.key = key;
    button.append(tip);
    return { button, tip };
  };
  const svg = (body: string) =>
    `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  const ICONS = {
    map: svg('<path d="M2.5 5.2 7.5 3l5 2.2 5-2.2v11.8l-5 2.2-5-2.2-5 2.2z"/><path d="M7.5 3v11.8M12.5 5.2V17"/>'),
    light: svg('<circle cx="10" cy="10" r="3.4"/><path d="M10 2.2v2M10 15.8v2M2.2 10h2M15.8 10h2M4.5 4.5l1.4 1.4M14.1 14.1l1.4 1.4M4.5 15.5l1.4-1.4M14.1 5.9l1.4-1.4"/>'),
    dark: svg('<path d="M16.4 12.1A7 7 0 0 1 7.9 3.6a7 7 0 1 0 8.5 8.5z"/>'),
    menu: svg('<path d="M3.5 6h13M3.5 10h13M3.5 14h13"/>'),
    guide: svg('<path d="M10 5.2C8.2 4 5.8 3.6 3 3.8v11.4c2.8-.2 5.2.2 7 1.4 1.8-1.2 4.2-1.6 7-1.4V3.8c-2.8-.2-5.2.2-7 1.4zM10 5.2v11.4"/>'),
  };
  // 전시 안내는 아이콘만으로는 알아보기 어려워 이름을 늘 적어 둔다.
  const guide = el('button', 'hud-guide');
  guide.innerHTML = ICONS.guide; // 이 파일에 적어 둔 그림뿐이다.
  guide.append(el('span', 'hud-guide-label', '전시 안내'));
  const guideTip = el('span', 'hud-tip', '층과 전시실 보기');
  guideTip.dataset.key = 'G';
  guide.append(guideTip);
  guide.setAttribute('aria-label', '전시 안내 열기');
  guide.addEventListener('click', options.onGuide);
  const map = tool('hud-map', ICONS.map, '지도', 'M');
  map.button.addEventListener('click', options.onMap);
  let theme = options.theme;
  const other = (): Theme => (theme === 'light' ? 'dark' : 'light');
  const themeTool = tool('hud-theme', ICONS[other()], THEME_LABELS[other()]);
  themeTool.button.addEventListener('click', () => options.onTheme(other()));
  const showTheme = () => {
    themeTool.button.querySelector('svg')!.outerHTML = ICONS[other()];
    themeTool.tip.textContent = THEME_LABELS[other()];
    themeTool.button.setAttribute('aria-label', `화면을 ${THEME_LABELS[other()]}`);
  };
  showTheme();
  const menu = tool('hud-menu', ICONS.menu, '메뉴', 'Esc');
  menu.button.addEventListener('click', options.onMenu);
  tools.append(guide, map.button, themeTool.button, menu.button);
  bar.append(street, nav, tools);

  const hint = el('p', 'hud-hint', '끌어서 둘러보고, 바닥을 눌러 걸어갑니다');
  hint.hidden = true;
  const room = el('div', 'hud-room');
  room.setAttribute('aria-live', 'polite');
  const roomTitle = el('p', 'hud-room-title');
  const roomSubtitle = el('p', 'hud-room-subtitle');
  room.append(roomTitle, roomSubtitle);
  const target = el('p', 'hud-target');
  target.setAttribute('aria-live', 'polite');
  target.hidden = true;
  const prompt = el('button', 'hud-prompt');
  prompt.hidden = true;
  const promptKey = el('kbd', '', 'E');
  const promptLabel = el('span');
  prompt.append(promptKey, promptLabel);
  prompt.addEventListener('click', options.onInteract);
  const fps = el('p', 'hud-fps');
  fps.hidden = true;
  root.append(place, floors, bar, hint, room, target, prompt, fps);
  if (options.minimap) root.append(options.minimap);

  const cover = el('div', 'fade');
  document.body.append(root, cover);

  let roomTimer = 0;

  return {
    setVisible(visible) {
      root.hidden = !visible;
    },
    setPlace(next, floor = 0) {
      if (next !== museum) {
        museum = next;
        rail.replaceChildren();
        railItems = [];
        floors.hidden = !next || next.floors.length < 2;
        if (next) {
          // 위층이 위에 오게 놓는다.
          for (let index = next.floors.length - 1; index >= 0; index--) {
            const item = el('li');
            const button = el('button');
            button.setAttribute('aria-label', `${floorLabel(index)} ${next.floors[index].title}`);
            button.append(el('span', 'hud-floors-key', floorLabel(index)), el('span', 'hud-floors-name', next.floors[index].title));
            button.addEventListener('click', () => options.onFloor(index));
            item.append(button);
            rail.append(item);
            railItems[index] = { item, button };
          }
        }
      }
      placeName.textContent = next ? `${next.no} ${next.name}` : DISTRICT_NAME;
      placeFloor.textContent = next ? `${floorLabel(floor)} · ${next.floors[floor]?.title ?? ''}` : '박물관 지구 · 거리';
      street.classList.toggle('is-current', !next);
      if (next) street.removeAttribute('aria-current');
      else street.setAttribute('aria-current', 'true');
      street.setAttribute('aria-label', next ? '거리로 나가기' : '거리 · 지금 있는 곳');
      placeStreet.hidden = !next;
      for (const one of navItems) {
        const current = one.museum === next;
        one.item.classList.toggle('is-current', current);
        if (current) one.button.setAttribute('aria-current', 'true');
        else one.button.removeAttribute('aria-current');
        one.button.setAttribute('aria-label', current ? `${one.museum.no} ${one.museum.name} · 지금 있는 곳, 전시 안내 열기` : `${one.museum.no} ${one.museum.name} ${one.museum.title} 입장`);
        one.enter.hidden = current;
        one.here.hidden = !current;
      }
      railItems.forEach(({ item, button }, index) => {
        item.classList.toggle('is-current', index === floor);
        if (index === floor) button.setAttribute('aria-current', 'true');
        else button.removeAttribute('aria-current');
      });
    },
    setTarget(title) {
      target.hidden = !title;
      if (title) target.textContent = title;
    },
    setPrompt(label) {
      prompt.hidden = !label;
      if (label) promptLabel.textContent = label;
    },
    showRoom(title, subtitle = '') {
      roomTitle.textContent = title;
      roomSubtitle.textContent = subtitle;
      room.classList.add('is-shown');
      window.clearTimeout(roomTimer);
      roomTimer = window.setTimeout(() => room.classList.remove('is-shown'), 3200);
    },
    setHint(visible) {
      hint.hidden = !visible;
    },
    setTone(dark) {
      root.dataset.tone = dark ? 'dark' : 'light';
    },
    setFps(text) {
      fps.hidden = false;
      fps.textContent = text;
    },
    setTheme(next) {
      theme = next;
      showTheme();
    },
    fade(covered, ms = 420) {
      cover.style.transitionDuration = `${ms}ms`;
      cover.classList.toggle('is-covered', covered);
      return new Promise((resolve) => window.setTimeout(resolve, ms));
    },
  };
}
