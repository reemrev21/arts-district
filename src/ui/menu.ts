// 메뉴 화면: 지구 지도와 빠른 이동, 설정, 조작법.
// 전시 안내(층별 전시와 전시실)는 같은 판을 쓰지만 탭 없이 따로 열린다 (안내 바의 전시 안내 버튼).
import { ALL_MUSEUMS, MUSEUMS, countLabel, floorCount, floorLabel, pieceCount, type MuseumDef, type MuseumId } from '../data/museums';
import { LANGS, LANG_NAMES, LANG_SWITCH_LABEL, lang, switchLang, t, type Lang } from '../i18n/lang';
import { MUSEUM_TINT } from '../world/emblem';
import { QUALITIES, QUALITY_LABELS, type Quality } from '../world/lighting';
import type { Rect } from '../world/types';
import { CREDITS_TITLE, CREDITS_URL } from './credits';
import { ART_STREET_NAME, ART_STREET_SUB, DISTRICT_NAME } from './hud';
import { ART_STREET_MARK, mapView } from './minimap';
import { rememberFocus, trapTab } from './focusTrap';
import type { Settings } from './settings';

export type MenuTab = 'map' | 'guide' | 'settings' | 'help';
const TABS: [MenuTab, string][] = [
  ['map', t('지도', 'Map')],
  ['guide', t('전시 안내', 'Exhibition Guide')],
  ['settings', t('설정', 'Settings')],
  ['help', t('조작법', 'Controls')],
];

/** 지도에 그릴 지구의 모양 (거리 좌표) */
export interface MapData {
  bounds: Rect;
  road: Rect;
  plaza: Rect;
  pool: Rect;
  /** door: 문이 있는 자리 (미니맵에 표시한다) */
  sites: { id: MuseumId; rect: Rect; round: boolean; door?: [number, number] }[];
  /** 잔디밭 (미니맵에 그린다) */
  lawns?: Rect[];
  /** 차도 동쪽 끝의 "예술의 거리 →" 표시가 놓이는 자리. 누르면 예술의 거리로 간다 */
  artStreet?: Rect;
}
export interface GuideRoom {
  id: string;
  floor: number;
  title: string;
  subtitle: string;
  count: number;
}

export interface Menu {
  open(tab?: MenuTab): void;
  close(): void;
  readonly isOpen: boolean;
  /** 지금 있는 곳. 박물관 안이면 그 박물관의 전시실 목록과 지금 있는 전시실도 준다. */
  setPlace(museum: MuseumDef | null, floor: number, rooms: GuideRoom[], roomId?: string | null): void;
  /** 지도에 찍을 현재 위치 (거리 좌표) */
  setPosition(x: number, z: number): void;
  /** 예술의 거리에 있는 동안 지구 지도 자리에 보일 거리 지도. null 이면 지구 지도로 돌아온다 */
  setStreetMap(map: Element | null): void;
  /** 메뉴 밖(상단 소리 버튼)에서 음량이 바뀌었을 때 설정 화면을 맞춘다 */
  setVolume(volume: number): void;
}

const HELP: [string, string][] = t(
  [
    ['끌기', '둘러보기'],
    ['바닥 누르기 · 휠', '그 자리로 걸어가기'],
    ['W A S D · 방향키', '걷기, 좌우로 돌기'],
    ['Shift', '달리기'],
    ['E · 안내 누르기', '입장, 나가기, 앉기, 안내판·엘리베이터 쓰기, 유물 살펴보기'],
    ['유물 누르기', '가까이에서 살펴보기 (돌리기, 확대·축소, 설명과 출처)'],
    ['살펴보는 중 방향키 · + − · 0', '돌리기(그림은 옮기기), 확대·축소, 처음 위치로'],
    ['숫자 1–9', '박물관 안에서 그 층으로 이동'],
    ['M', '지도 열기'],
    ['G', '전시 안내 열기 (층과 전시실 목록)'],
    ['F', '전체 화면 켜기 · 끄기 (전체 화면에서는 Esc 로도 끝납니다)'],
    ['Esc', '메뉴 열기 · 닫기, 살펴보기 끝내기'],
  ],
  [
    ['Drag', 'Look around'],
    ['Click the floor · wheel', 'Walk to that spot'],
    ['W A S D · arrow keys', 'Walk, turn left and right'],
    ['Shift', 'Run'],
    ['E · click the prompt', 'Enter, exit, sit, use signs and elevators, inspect an artifact'],
    ['Click an artifact', 'Inspect it up close (rotate, zoom, description and source)'],
    ['While inspecting: arrow keys · + − · 0', 'Rotate (move a painting), zoom, reset the view'],
    ['Number keys 1–9', 'Go to that floor inside a museum'],
    ['M', 'Open the map'],
    ['G', 'Open the exhibition guide (floors and galleries)'],
    ['F', 'Turn full screen on or off (Esc also leaves full screen)'],
    ['Esc', 'Open or close the menu, leave the inspect view'],
  ],
);

const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag: string, attrs: Record<string, string | number>, text = '') => {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (text) node.textContent = text;
  return node;
};
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  if (tag === 'button') (node as HTMLButtonElement).type = 'button';
  return node;
};
const rectAttrs = (rect: Rect) => ({ x: rect[0], y: rect[1], width: rect[2] - rect[0], height: rect[3] - rect[1] });

export function createMenu(options: {
  map: MapData;
  /** 박물관마다 전시 중인 유물 수 */
  counts: Record<MuseumId, number>;
  settings: Settings;
  onSettings: (settings: Settings) => void;
  onClose: () => void;
  /** 그 박물관 문 앞으로 간다 */
  onTravel: (id: MuseumId) => void;
  /** 그 박물관으로 들어간다 */
  onEnter: (id: MuseumId) => void;
  onFloor: (floor: number) => void;
  onRoom: (roomId: string) => void;
  onExit: () => void;
  /** 지도의 "예술의 거리 →" 를 눌렀다 */
  onArtStreet?: () => void;
  /** 언어를 골랐다. 주지 않으면 그대로 다시 연다(switchLang) */
  onLang?: (next: Lang) => void;
}): Menu {
  const settings = { ...options.settings };
  const root = el('div', 'menu');
  root.hidden = true;
  const panel = el('div', 'menu-panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', t('메뉴', 'Menu'));

  const head = el('header', 'menu-head');
  const where = el('div', 'menu-where');
  const whereName = el('h2');
  const whereFloor = el('p', 'menu-where-floor');
  where.append(whereName, whereFloor);
  const resume = el('button', 'primary', t('돌아가기', 'Resume'));
  resume.addEventListener('click', () => api.close());
  head.append(where, resume);

  const tabs = el('nav', 'menu-tabs');
  tabs.setAttribute('role', 'tablist');
  const tabButtons = new Map<MenuTab, HTMLButtonElement>();
  const pages = new Map<MenuTab, HTMLElement>();
  for (const [id, label] of TABS) {
    // 전시 안내는 탭에 두지 않는다: 안내 바의 버튼으로 따로 연다.
    if (id !== 'guide') {
      const button = el('button', '', label);
      button.id = `menu-tab-${id}`;
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-controls', `menu-page-${id}`);
      button.addEventListener('click', () => show(id));
      tabButtons.set(id, button);
      tabs.append(button);
    }
    const page = el('section', `menu-page menu-${id}`);
    page.id = `menu-page-${id}`;
    page.setAttribute('role', 'tabpanel');
    if (id === 'guide') page.setAttribute('aria-label', label);
    else page.setAttribute('aria-labelledby', `menu-tab-${id}`);
    pages.set(id, page);
  }
  // 탭 줄에는 Tab 으로 한 번만 들르고, 그 안에서는 좌우 방향키와 Home · End 로 옮긴다.
  tabs.addEventListener('keydown', (event) => {
    const ids = [...tabButtons.keys()];
    const at = ids.findIndex((id) => tabButtons.get(id) === document.activeElement);
    if (at < 0) return;
    const to = event.key === 'ArrowRight' ? (at + 1) % ids.length : event.key === 'ArrowLeft' ? (at + ids.length - 1) % ids.length : event.key === 'Home' ? 0 : event.key === 'End' ? ids.length - 1 : -1;
    if (to < 0) return;
    event.preventDefault();
    show(ids[to]);
    tabButtons.get(ids[to])!.focus();
  });
  const show = (tab: MenuTab) => {
    for (const [id, button] of tabButtons) {
      button.setAttribute('aria-selected', String(id === tab));
      button.tabIndex = id === tab ? 0 : -1;
    }
    for (const [id, page] of pages) page.hidden = id !== tab;
    tabs.hidden = tab === 'guide';
    panel.setAttribute('aria-label', tab === 'guide' ? t('전시 안내', 'Exhibition Guide') : t('메뉴', 'Menu'));
  };

  // ── 지도 ──────────────────────────────────────────────────────────────────
  const bounds = mapView(options.map);
  const chart = svg('svg', { viewBox: `${bounds[0]} ${bounds[1]} ${bounds[2] - bounds[0]} ${bounds[3] - bounds[1]}`, class: 'menu-chart', role: 'img', 'aria-label': t('박물관 지구 지도', 'Map of the museum district') });
  chart.append(
    svg('rect', { ...rectAttrs(bounds), class: 'chart-ground' }),
    svg('rect', { ...rectAttrs([bounds[0], options.map.road[1], bounds[2], options.map.road[3]]), class: 'chart-road' }),
    svg('rect', { ...rectAttrs(options.map.plaza), class: 'chart-plaza' }),
    svg('rect', { ...rectAttrs(options.map.pool), class: 'chart-pool' }),
  );
  const siteShapes = new Map<MuseumId, Element>();
  for (const site of options.map.sites) {
    const museum = MUSEUMS.find((one) => one.id === site.id)!;
    const { x, y, width, height } = rectAttrs(site.rect);
    const shape = svg('rect', { x, y, width, height, rx: site.round ? Math.min(width, height) / 2 : 1.5, class: 'chart-site', fill: MUSEUM_TINT[site.id] });
    siteShapes.set(site.id, shape);
    chart.append(
      shape,
      svg('text', { x: x + width / 2, y: y + height / 2 - 1.5, class: 'chart-no' }, museum.no),
      svg('text', { x: x + width / 2, y: y + height / 2 + 5.5, class: 'chart-name' }, museum.name),
    );
  }
  if (options.map.artStreet) {
    const [, z0, x1, z1] = options.map.artStreet;
    const mark = svg('text', { x: x1 - 2, y: (z0 + z1) / 2 + 2, class: 'chart-art', role: 'button', tabindex: 0, 'aria-label': t('예술의 거리로 이동', 'Go to Art Street') }, ART_STREET_MARK);
    mark.addEventListener('click', () => options.onArtStreet?.());
    mark.addEventListener('keydown', (event) => {
      const key = (event as KeyboardEvent).key;
      if (key !== 'Enter' && key !== ' ') return;
      event.preventDefault();
      options.onArtStreet?.();
    });
    chart.append(mark);
  }
  let streetMap: Element | null = null;
  const here = svg('g', { class: 'chart-here' });
  here.append(svg('circle', { r: 5.5, class: 'chart-here-ring' }), svg('circle', { r: 2.2, class: 'chart-here-dot' }));
  chart.append(here);

  const museumList = el('ol', 'menu-museums');
  const museumRows = new Map<MuseumId, HTMLLIElement>();
  for (const museum of ALL_MUSEUMS) {
    const row = el('li');
    const text = el('div', 'menu-museum-text');
    const name = el('p', 'menu-museum-name');
    name.append(el('span', 'menu-museum-no', museum.no), document.createTextNode(museum.name), el('span', 'menu-museum-title', museum.title));
    text.append(name, el('p', 'menu-museum-theme', `${museum.theme} · ${museum.paintings ? countLabel(museum, options.counts[museum.id]) : pieceCount(options.counts[museum.id])} · ${floorCount(museum.floors.length)}`));
    const actions = el('div', 'menu-museum-actions');
    const go = el('button', '', t('문 앞으로', 'To the door'));
    go.setAttribute('aria-label', t(`${museum.name} 문 앞으로 이동`, `Go to the door of ${museum.name}`));
    go.addEventListener('click', () => options.onTravel(museum.id));
    const enter = el('button', '', t('입장', 'Enter'));
    enter.setAttribute('aria-label', t(`${museum.name} 입장`, `Enter ${museum.name}`));
    enter.addEventListener('click', () => options.onEnter(museum.id));
    actions.append(go, enter);
    row.append(text, actions);
    museumRows.set(museum.id, row);
    museumList.append(row);
  }
  pages.get('map')!.append(chart, museumList);

  // ── 전시 안내 ────────────────────────────────────────────────────────────
  const guide = pages.get('guide')!;
  /** 박물관 이름 줄: 색 점, 번호, 이름, 주제를 적은 이름 */
  const guideName = (museum: MuseumDef) => {
    const name = el('h3', 'menu-guide-name');
    const dot = el('span', 'menu-guide-dot');
    dot.style.background = MUSEUM_TINT[museum.id];
    name.append(dot, el('span', 'menu-guide-no', museum.no), document.createTextNode(museum.name), el('span', 'menu-guide-title', museum.title));
    return name;
  };
  const renderGuide = (museum: MuseumDef | null, floor: number, rooms: GuideRoom[], roomId: string | null = null) => {
    guide.replaceChildren();
    if (!museum) {
      // 거리: 박물관마다 층 구성을 보여 주고, 여기서 바로 들어갈 수 있게 한다.
      guide.append(el('p', 'menu-note', t('둘러볼 박물관을 고르세요. 들어가면 층과 전시실로 바로 이동할 수 있습니다.', 'Choose a museum to visit. Once inside, you can jump straight to any floor or gallery.')));
      for (const one of ALL_MUSEUMS) {
        const block = el('section', 'menu-floor menu-guide-museum');
        const head = el('div', 'menu-guide-museum-head');
        const text = el('div');
        text.append(guideName(one), el('p', 'menu-guide-theme', `${one.theme} · ${countLabel(one, options.counts[one.id])} · ${floorCount(one.floors.length)}`));
        const actions = el('div', 'menu-guide-actions');
        const door = el('button', 'menu-guide-door', t('문 앞으로', 'To the door'));
        door.setAttribute('aria-label', t(`${one.name} 문 앞으로 이동`, `Go to the door of ${one.name}`));
        door.addEventListener('click', () => options.onTravel(one.id));
        const enter = el('button', 'menu-guide-enter', t('입장', 'Enter'));
        enter.setAttribute('aria-label', t(`${one.name} 입장`, `Enter ${one.name}`));
        enter.addEventListener('click', () => options.onEnter(one.id));
        actions.append(door, enter);
        head.append(text, actions);
        const list = el('ul', 'menu-outline');
        one.floors.forEach((def, index) => {
          const item = el('li');
          const galleries = def.rooms.filter((room) => room.match || room.rest).map((room) => room.title);
          item.append(el('span', 'menu-floor-no', floorLabel(index)), el('span', 'menu-outline-title', def.title), el('span', 'menu-outline-rooms', galleries.join(' · ')));
          list.append(item);
        });
        block.append(head, list);
        guide.append(block);
      }
      return;
    }
    guide.style.setProperty('--tint', MUSEUM_TINT[museum.id]);
    const total = rooms.reduce((sum, one) => sum + one.count, 0);
    const head = el('div', 'menu-guide-head');
    head.append(guideName(museum), el('p', 'menu-guide-theme', `${museum.theme} · ${museum.architecture}`), el('p', 'menu-guide-meta', `${countLabel(museum, total)} · ${floorCount(museum.floors.length)}`));
    guide.append(head, el('p', 'menu-note', t('층이나 전시실을 누르면 그곳으로 바로 이동합니다.', 'Click a floor or a gallery to go straight there.')));
    for (let index = museum.floors.length - 1; index >= 0; index--) {
      const block = el('section', 'menu-floor');
      const floorButton = el('button', 'menu-floor-button');
      floorButton.append(el('span', 'menu-floor-no', floorLabel(index)), el('span', 'menu-floor-title', museum.floors[index].title));
      if (index === floor) {
        block.classList.add('is-current');
        floorButton.setAttribute('aria-current', 'true');
        floorButton.append(el('span', 'menu-here', t('현재 층', 'This floor')));
      } else {
        floorButton.append(el('span', 'menu-go', t('이 층으로', 'Go to this floor')));
      }
      floorButton.addEventListener('click', () => options.onFloor(index));
      block.append(floorButton);
      const list = el('ul', 'menu-rooms');
      for (const room of rooms.filter((one) => one.floor === index)) {
        const item = el('li');
        const button = el('button');
        const text = el('span', 'menu-room-text');
        text.append(el('span', 'menu-room-title', room.title));
        if (room.subtitle) text.append(el('span', 'menu-room-subtitle', room.subtitle));
        const side = el('span', 'menu-room-side');
        if (room.id === roomId) {
          button.setAttribute('aria-current', 'true');
          side.append(el('span', 'menu-room-here', t('지금 여기', 'You are here')));
        }
        // 홀·회랑·쉼터처럼 유물을 두지 않는 곳에는 유물 수를 적지 않는다.
        const def = museum.floors[index].rooms.find((one) => one.title === room.title);
        const gallery = room.count > 0 || !def || Boolean(def.match || def.rest);
        if (gallery) side.append(el('span', 'menu-room-count', room.count ? pieceCount(room.count) : t('준비 중', 'Coming soon')));
        if (!room.count) button.classList.add(gallery ? 'is-empty' : 'is-passage');
        button.append(text, side);
        button.addEventListener('click', () => options.onRoom(room.id));
        item.append(button);
        list.append(item);
      }
      block.append(list);
      guide.append(block);
    }
  };

  // ── 설정 ──────────────────────────────────────────────────────────────────
  const settingsPage = pages.get('settings')!;
  const change = () => options.onSettings({ ...settings });
  const field = (label: string, control: HTMLElement, note = '') => {
    const row = el('label', 'menu-field');
    row.append(el('span', 'menu-field-label', label), control);
    if (note) row.append(el('span', 'menu-field-note', note));
    settingsPage.append(row);
  };
  const quality = el('select');
  for (const one of QUALITIES) {
    const option = el('option', '', QUALITY_LABELS[one]);
    option.value = one;
    quality.append(option);
  }
  quality.value = settings.quality;
  quality.addEventListener('change', () => {
    settings.quality = quality.value as Quality;
    change();
  });
  field(t('그래픽 품질', 'Graphics quality'), quality, t('느리면 낮추세요. 높음은 그림자와 음영이 더 곱습니다.', 'Lower this if things run slowly. High gives finer shadows and shading.'));
  const slider = (min: number, max: number, step: number, value: number, onInput: (value: number) => void) => {
    const input = el('input');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(value);
    input.addEventListener('input', () => {
      onInput(Number(input.value));
      change();
    });
    return input;
  };
  const volume = slider(0, 1, 0.05, settings.volume, (value) => (settings.volume = value));
  field(t('환경음 크기', 'Ambient sound volume'), volume);
  field(t('둘러보기 감도', 'Look sensitivity'), slider(0.4, 2, 0.1, settings.sensitivity, (value) => (settings.sensitivity = value)));
  const toggle = (key: 'invertLook' | 'autoRun' | 'bob') => {
    const input = el('input');
    input.type = 'checkbox';
    input.checked = settings[key];
    input.addEventListener('change', () => {
      settings[key] = input.checked;
      change();
    });
    return input;
  };
  field(t('시점 상하 반전', 'Invert vertical look'), toggle('invertLook'), t('켜면 화면을 끄는 쪽으로 시선이 움직입니다.', 'When on, the view moves in the direction you drag.'));
  field(t('항상 달리기', 'Always run'), toggle('autoRun'), t('Shift 를 누르면 걷습니다.', 'Hold Shift to walk.'));
  field(t('걸을 때 화면 흔들림', 'View bobbing while walking'), toggle('bob'));
  // 언어: 글자가 3D 간판에도 그려져 있어, 바꾸면 선택을 저장하고 페이지를 다시 연다(서 있던 자리로 돌아온다). 이름은 두 언어로 적어 어느 화면에서든 찾을 수 있게 한다.
  const language = el('select');
  for (const one of LANGS) {
    const option = el('option', '', LANG_NAMES[one]);
    option.value = one;
    option.lang = one;
    language.append(option);
  }
  language.value = lang;
  language.addEventListener('change', () => (options.onLang ?? switchLang)(language.value as Lang));
  field(LANG_SWITCH_LABEL, language, t('바꾸면 화면을 다시 불러온 뒤 지금 있던 자리로 돌아옵니다.', 'Changing this reloads the page and brings you back to where you were.'));

  // ── 조작법 ────────────────────────────────────────────────────────────────
  const help = el('dl', 'menu-help');
  for (const [key, what] of HELP) {
    const group = el('div');
    group.append(el('dt', '', key), el('dd', '', what));
    help.append(group);
  }
  pages.get('help')!.append(help);

  const foot = el('footer', 'menu-foot');
  const exit = el('button', 'menu-exit', t('거리로 나가기', 'Exit to the street'));
  exit.addEventListener('click', options.onExit);
  exit.hidden = true;
  // 출처 페이지는 새 창으로 연다: 걷던 자리와 불러온 전시실을 잃지 않게 한다.
  const credits = el('a', 'menu-credits', CREDITS_TITLE);
  credits.href = CREDITS_URL;
  credits.target = '_blank';
  credits.rel = 'noopener';
  foot.append(exit, credits);

  panel.append(head, tabs, ...pages.values(), foot);
  root.append(panel);
  root.addEventListener('pointerdown', (event) => {
    if (event.target === root) api.close();
  });
  document.body.append(root);
  // 메뉴가 떠 있는 동안 Tab 이 뒤에 가려진 안내 바로 나가지 않게 한다.
  const onKey = (event: KeyboardEvent) => {
    if (root.isConnected) trapTab(event, [panel]);
  };
  /** 닫을 때 초점을 열기 전 자리로 돌려놓는다 */
  let restoreFocus = () => {};
  show('map');
  renderGuide(null, 0, []);

  const api: Menu = {
    get isOpen() {
      return !root.hidden;
    },
    open(tab = 'map') {
      show(tab);
      if (root.hidden) {
        restoreFocus = rememberFocus();
        window.addEventListener('keydown', onKey);
      }
      root.hidden = false;
      resume.focus();
      // 전시 안내는 지금 있는 층이 보이는 데서 시작한다.
      if (tab === 'guide') guide.querySelector<HTMLElement>('.menu-floor.is-current')?.scrollIntoView?.({ block: 'nearest' });
    },
    close() {
      if (root.hidden) return;
      root.hidden = true;
      window.removeEventListener('keydown', onKey);
      options.onClose();
      restoreFocus();
      restoreFocus = () => {};
    },
    setPlace(museum, floor, rooms, roomId = null) {
      const art = !museum && Boolean(streetMap);
      whereName.textContent = museum ? `${museum.no} ${museum.name}` : art ? ART_STREET_NAME : DISTRICT_NAME;
      whereFloor.textContent = museum ? `${museum.title} · ${floorLabel(floor)} ${museum.floors[floor]?.title ?? ''}` : art ? ART_STREET_SUB : t('박물관 지구 · 거리', 'Museum district · street');
      exit.hidden = !museum;
      for (const [id, row] of museumRows) row.classList.toggle('is-current', id === museum?.id);
      for (const [id, shape] of siteShapes) shape.classList.toggle('is-current', id === museum?.id);
      renderGuide(museum, floor, rooms, roomId);
    },
    setPosition(x, z) {
      here.setAttribute('transform', `translate(${x.toFixed(1)} ${z.toFixed(1)})`);
    },
    setStreetMap(map) {
      streetMap?.remove();
      streetMap = map;
      (chart as SVGElement).style.display = map ? 'none' : '';
      if (map) pages.get('map')!.prepend(map);
      api.setPlace(null, 0, []);
    },
    setVolume(next) {
      settings.volume = next;
      volume.value = String(next);
    },
  };
  return api;
}
