// 메뉴 화면: 지구 지도와 빠른 이동, 박물관의 층별 전시 안내, 설정, 조작법.
import { MUSEUMS, floorLabel, type MuseumDef, type MuseumId } from '../data/museums';
import { MUSEUM_TINT } from '../world/emblem';
import { QUALITIES, QUALITY_LABELS, type Quality } from '../world/lighting';
import type { Rect } from '../world/types';
import { DISTRICT_NAME } from './hud';
import type { Settings } from './settings';

export type MenuTab = 'map' | 'guide' | 'settings' | 'help';
const TABS: [MenuTab, string][] = [
  ['map', '지도'],
  ['guide', '전시 안내'],
  ['settings', '설정'],
  ['help', '조작법'],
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
  /** 지금 있는 곳. 박물관 안이면 그 박물관의 전시실 목록도 준다. */
  setPlace(museum: MuseumDef | null, floor: number, rooms: GuideRoom[]): void;
  /** 지도에 찍을 현재 위치 (거리 좌표) */
  setPosition(x: number, z: number): void;
}

const HELP: [string, string][] = [
  ['끌기', '둘러보기'],
  ['바닥 누르기 · 휠', '그 자리로 걸어가기'],
  ['W A S D · 방향키', '걷기, 좌우로 돌기'],
  ['Shift', '달리기'],
  ['E · 안내 누르기', '입장, 나가기, 앉기, 안내판·엘리베이터 쓰기, 유물 살펴보기'],
  ['유물 누르기', '가까이에서 살펴보기 (돌리기, 확대·축소, 설명과 출처)'],
  ['숫자 1–9', '박물관 안에서 그 층으로 이동'],
  ['M', '지도 열기'],
  ['Esc', '메뉴 열기 · 닫기, 살펴보기 끝내기'],
];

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
  onCredits: () => void;
  /** 그 박물관 문 앞으로 간다 */
  onTravel: (id: MuseumId) => void;
  /** 그 박물관으로 들어간다 */
  onEnter: (id: MuseumId) => void;
  onFloor: (floor: number) => void;
  onRoom: (roomId: string) => void;
  onExit: () => void;
}): Menu {
  const settings = { ...options.settings };
  const root = el('div', 'menu');
  root.hidden = true;
  const panel = el('div', 'menu-panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', '메뉴');

  const head = el('header', 'menu-head');
  const where = el('div', 'menu-where');
  const whereName = el('h2');
  const whereFloor = el('p');
  where.append(whereName, whereFloor);
  const resume = el('button', 'primary', '돌아가기');
  resume.addEventListener('click', () => api.close());
  head.append(where, resume);

  const tabs = el('nav', 'menu-tabs');
  tabs.setAttribute('role', 'tablist');
  const tabButtons = new Map<MenuTab, HTMLButtonElement>();
  const pages = new Map<MenuTab, HTMLElement>();
  for (const [id, label] of TABS) {
    const button = el('button', '', label);
    button.setAttribute('role', 'tab');
    button.addEventListener('click', () => show(id));
    tabButtons.set(id, button);
    tabs.append(button);
    const page = el('section', `menu-page menu-${id}`);
    page.setAttribute('role', 'tabpanel');
    page.setAttribute('aria-label', label);
    pages.set(id, page);
  }
  const show = (tab: MenuTab) => {
    for (const [id, button] of tabButtons) button.setAttribute('aria-selected', String(id === tab));
    for (const [id, page] of pages) page.hidden = id !== tab;
  };

  // ── 지도 ──────────────────────────────────────────────────────────────────
  const { bounds } = options.map;
  const chart = svg('svg', { viewBox: `${bounds[0]} ${bounds[1]} ${bounds[2] - bounds[0]} ${bounds[3] - bounds[1]}`, class: 'menu-chart', role: 'img', 'aria-label': '박물관 지구 지도' });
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
  const here = svg('g', { class: 'chart-here' });
  here.append(svg('circle', { r: 5.5, class: 'chart-here-ring' }), svg('circle', { r: 2.2, class: 'chart-here-dot' }));
  chart.append(here);

  const museumList = el('ol', 'menu-museums');
  const museumRows = new Map<MuseumId, HTMLLIElement>();
  for (const museum of MUSEUMS) {
    const row = el('li');
    const text = el('div', 'menu-museum-text');
    const name = el('p', 'menu-museum-name');
    name.append(el('span', 'menu-museum-no', museum.no), document.createTextNode(museum.name), el('span', 'menu-museum-title', museum.title));
    text.append(name, el('p', 'menu-museum-theme', `${museum.theme} · ${options.counts[museum.id]}점 · ${museum.floors.length}개 층`));
    const actions = el('div', 'menu-museum-actions');
    const go = el('button', '', '문 앞으로');
    go.setAttribute('aria-label', `${museum.name} 문 앞으로 이동`);
    go.addEventListener('click', () => options.onTravel(museum.id));
    const enter = el('button', '', '입장');
    enter.setAttribute('aria-label', `${museum.name} 입장`);
    enter.addEventListener('click', () => options.onEnter(museum.id));
    actions.append(go, enter);
    row.append(text, actions);
    museumRows.set(museum.id, row);
    museumList.append(row);
  }
  pages.get('map')!.append(chart, museumList);

  // ── 전시 안내 ────────────────────────────────────────────────────────────
  const guide = pages.get('guide')!;
  const renderGuide = (museum: MuseumDef | null, floor: number, rooms: GuideRoom[]) => {
    guide.replaceChildren();
    if (!museum) {
      guide.append(el('p', 'menu-note', '박물관에 들어가면 그 박물관의 층별 전시와 전시실로 바로 갈 수 있습니다.'));
      for (const one of MUSEUMS) {
        const block = el('section', 'menu-floor');
        block.append(el('h3', '', `${one.no} ${one.name} · ${one.title}`));
        const list = el('ul', 'menu-outline');
        one.floors.forEach((def, index) => list.append(el('li', '', `${floorLabel(index)}  ${def.title}`)));
        block.append(list);
        guide.append(block);
      }
      return;
    }
    guide.append(el('p', 'menu-note', `${museum.title} · ${museum.architecture}`));
    for (let index = museum.floors.length - 1; index >= 0; index--) {
      const block = el('section', 'menu-floor');
      const floorButton = el('button', 'menu-floor-button');
      floorButton.append(el('span', 'menu-floor-no', floorLabel(index)), el('span', '', museum.floors[index].title));
      if (index === floor) {
        floorButton.setAttribute('aria-current', 'true');
        floorButton.append(el('span', 'menu-here', '현재 층'));
      }
      floorButton.addEventListener('click', () => options.onFloor(index));
      block.append(floorButton);
      const list = el('ul', 'menu-rooms');
      for (const room of rooms.filter((one) => one.floor === index)) {
        const item = el('li');
        const button = el('button');
        button.append(el('span', 'menu-room-title', room.title), el('span', 'menu-room-count', room.count ? `${room.count}점` : '준비 중'));
        if (room.subtitle) button.title = room.subtitle;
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
  field('그래픽 품질', quality, '느리면 낮추세요. 높음은 그림자와 음영이 더 곱습니다.');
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
  field('환경음 크기', slider(0, 1, 0.05, settings.volume, (value) => (settings.volume = value)));
  field('둘러보기 감도', slider(0.4, 2, 0.1, settings.sensitivity, (value) => (settings.sensitivity = value)));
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
  field('위아래 뒤집기', toggle('invertLook'));
  field('항상 달리기', toggle('autoRun'), 'Shift 를 누르면 걷습니다.');
  field('걸을 때 화면 흔들림', toggle('bob'));

  // ── 조작법 ────────────────────────────────────────────────────────────────
  const help = el('dl', 'menu-help');
  for (const [key, what] of HELP) {
    const group = el('div');
    group.append(el('dt', '', key), el('dd', '', what));
    help.append(group);
  }
  pages.get('help')!.append(help);

  const foot = el('footer', 'menu-foot');
  const exit = el('button', 'menu-exit', '거리로 나가기');
  exit.addEventListener('click', options.onExit);
  exit.hidden = true;
  const credits = el('button', '', '출처와 라이선스');
  credits.addEventListener('click', options.onCredits);
  foot.append(exit, credits);

  panel.append(head, tabs, ...pages.values(), foot);
  root.append(panel);
  root.addEventListener('pointerdown', (event) => {
    if (event.target === root) api.close();
  });
  document.body.append(root);
  show('map');
  renderGuide(null, 0, []);

  const api: Menu = {
    get isOpen() {
      return !root.hidden;
    },
    open(tab = 'map') {
      show(tab);
      root.hidden = false;
      resume.focus();
    },
    close() {
      if (root.hidden) return;
      root.hidden = true;
      options.onClose();
    },
    setPlace(museum, floor, rooms) {
      whereName.textContent = museum ? `${museum.no} ${museum.name}` : DISTRICT_NAME;
      whereFloor.textContent = museum ? `${museum.title} · ${floorLabel(floor)} ${museum.floors[floor]?.title ?? ''}` : '박물관 지구 · 거리';
      exit.hidden = !museum;
      for (const [id, row] of museumRows) row.classList.toggle('is-current', id === museum?.id);
      for (const [id, shape] of siteShapes) shape.classList.toggle('is-current', id === museum?.id);
      renderGuide(museum, floor, rooms);
    },
    setPosition(x, z) {
      here.setAttribute('transform', `translate(${x.toFixed(1)} ${z.toFixed(1)})`);
    },
  };
  return api;
}
