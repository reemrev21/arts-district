// 걷는 동안의 화면 표시: 지금 있는 박물관과 층, 층 이동, 가리킨 유물 이름, 할 수 있는 일 안내.
import { ALL_MUSEUMS, countLabel, floorCount, floorLabel, type MuseumDef, type MuseumId } from '../data/museums';
import { LANGS, LANG_CODES, LANG_NAMES, LANG_SWITCH_LABEL, lang, t, type Lang } from '../i18n/lang';
import { THEME_ICONS, THEME_LABELS, themeSwitchLabel, type Theme } from './theme';

/** 박물관 다섯 곳이 모인 구역의 이름. 사이트 이름(SITE_NAME)과는 따로다 */
export const DISTRICT_NAME = 'MUSEUM DISTRICT';
/** 예술의 거리에 있을 때 이름 아래에 적는 글 */
export const ART_STREET_SUB = t('해 질 녘의 거리', 'A street at dusk');
export const ART_STREET_NAME = t('예술의 거리', 'Art Street');

/** 숫자 키(1–9)를 층 번호(0부터)로 바꾼다. 그 박물관에 없는 층과 다른 키는 null */
export function floorFromKey(code: string, floors: number): number | null {
  const match = /^(?:Digit|Numpad)([1-9])$/.exec(code);
  const floor = match ? Number(match[1]) : 0;
  return floor >= 1 && floor <= floors ? floor - 1 : null;
}

export interface Hud {
  setVisible(visible: boolean): void;
  /** 지금 있는 곳. museum 이 null 이면 거리이고, 그때 artStreet 가 참이면 예술의 거리다 */
  /** gallery: 예술의 거리의 작은 갤러리 안에 있으면 그 이름과 걸린 그림의 갈래 */
  setPlace(museum: MuseumDef | null, floor?: number, artStreet?: boolean, gallery?: { name: string; about: string }): void;
  /** 화면 아래 가운데의 띠: 예술의 거리를 받는 동안의 문구와 진행률(0~1). null 이면 숨긴다 */
  setLoading(label: string | null, fraction?: number): void;
  /** 가리킨 유물 이름. null 이면 지운다 */
  setTarget(title: string | null): void;
  /** 가까이 있어서 쓸 수 있는 것 (문, 벤치, 안내판, 유물). null 이면 지운다 */
  setPrompt(label: string | null): void;
  /** 전시실에 들어섰을 때 잠깐 보이는 제목 */
  showRoom(title: string, subtitle?: string): void;
  /** 처음 들어왔을 때의 조작 안내 */
  setHint(visible: boolean): void;
  /** 거리에 처음 들어섰을 때, 소리와 함께 감상하라고 잠깐 권한다 */
  showSound(): void;
  setFps(text: string): void;
  /** 지금 화면 모드 (버튼에는 바꿀 모드 이름이 보인다) */
  setTheme(theme: Theme): void;
  /** 지금 소리가 나는지 (버튼의 그림은 지금 상태를, 이름은 누르면 할 일을 보인다) */
  setSound(on: boolean): void;
  /** 지금 장면이 어두운지: 글자 색을 장면에 맞춘다 (밝은 화면 모드에서도 어두운 전시관에서는 밝은 글자) */
  setTone(dark: boolean): void;
  /** 지금 전체 화면인지 (버튼의 그림과 이름은 누르면 할 일을 보인다) */
  setFullscreen(on: boolean): void;
  /** 도슨트 버튼: hidden 은 숨김, off 는 꺼짐, on 은 진행 중, paused 는 멈춤(이어서 보기) */
  setDocent(state: 'hidden' | 'off' | 'on' | 'paused'): void;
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

/** 안내 바를 줄이는 단계: 간격 좁히기, 박물관 이름 빼고 번호만, 남은 글자도 빼고 그림만. 뒤 단계는 앞 단계에 더한다. */
const BAR_FITS = ['is-tight', 'is-numbers', 'is-icons'];
/** 줄인 바와 화면 가장자리 사이에 두는 틈(px) */
const BAR_MARGIN = 8;

export function createHud(options: {
  theme: Theme;
  onTheme: (theme: Theme) => void;
  /** 지금 소리가 나는지 */
  sound: boolean;
  onSound: (on: boolean) => void;
  /** 전체 화면을 켜거나 끈다. 주지 않으면(전체 화면을 못 쓰는 브라우저) 버튼을 두지 않는다. */
  onFullscreen?: () => void;
  onMenu: () => void;
  onMap: () => void;
  /** 전시 안내(층과 전시실 목록)를 바로 연다 */
  onGuide: () => void;
  /** 도슨트를 시작하거나 멈춘 투어를 잇는다 */
  onDocent?: () => void;
  /** 박물관별 유물 수 */
  counts: Record<MuseumId, number>;
  /** 안내 바에서 고른 박물관으로 바로 들어간다 */
  onEnter: (id: MuseumId) => void;
  /** 그 박물관 문 앞(거리)으로 간다 */
  onTravel: (id: MuseumId) => void;
  /** 박물관 안에서 거리(그 박물관 문 앞)로, 예술의 거리에서 박물관 지구로 나간다 */
  onExit: () => void;
  /** 안내 바의 "예술의 거리": 그곳으로 간다 */
  onArtStreet?: () => void;
  /** 안내에 적힌 일을 한다 (E 키와 같다) */
  onInteract: () => void;
  /** 오른쪽 위에 놓을 미니맵 */
  minimap?: HTMLElement;
  /** 같은 자리에 놓을 실내 층 미니맵 (박물관 안에서 거리 미니맵 대신 보인다) */
  floorMap?: HTMLElement;
  /** 화면 언어를 바꾼다. 주지 않으면 언어 버튼을 두지 않는다 */
  onLang?: (next: Lang) => void;
}): Hud {
  const root = el('div', 'hud');
  root.hidden = true;

  // 왼쪽 위: 지금 있는 박물관과 층
  const place = el('div', 'hud-place');
  place.setAttribute('aria-live', 'polite');
  const placeName = el('p', 'hud-place-name');
  const placeFloor = el('p', 'hud-place-floor');
  // 좁은 화면에서는 안내 바에 글자를 둘 자리가 없어, 전시 안내 버튼을 여기에 둔다.
  const placeGuide = el('button', 'hud-place-guide', t('전시 안내', 'Guide'));
  placeGuide.addEventListener('click', options.onGuide);
  // 좁은 화면에서는 안내 바의 거리 버튼 대신 여기에서 거리로 나간다 (박물관 안에서만 보인다).
  const placeStreet = el('button', 'hud-place-street', t('거리로 나가기', 'Exit to the street'));
  placeStreet.addEventListener('click', options.onExit);
  placeStreet.hidden = true;
  // 좁은 화면에서는 바에 둘 자리가 없어 도슨트 버튼도 전시 안내 아래 이 칸에 둔다 (넓은 화면에서는 숨는다).
  const placeDocent = el('button', 'hud-place-docent', t('도슨트', 'Docent'));
  placeDocent.hidden = true;
  // 누른 뒤 초점을 내려놓아 스페이스바(도슨트 멈춤)가 이 버튼을 다시 누르지 않게 한다(아래 상단 버튼도 같다).
  placeDocent.addEventListener('click', () => {
    options.onDocent?.();
    placeDocent.blur();
  });
  // 좁은 화면에서는 안내 바의 "예술의 거리" 단추 대신 여기에서 간다 (지구의 거리에 있을 때만 보인다).
  const placeArt = el('button', 'hud-place-art', ART_STREET_NAME);
  placeArt.addEventListener('click', () => options.onArtStreet?.());
  place.append(placeName, placeFloor, placeGuide, placeDocent, placeArt, placeStreet);

  let museum: MuseumDef | null | undefined;
  let inArt = false;

  // 위쪽 가운데: 안내 바. 지구의 다섯 박물관과 회화관 바로가기, 지도·화면 모드·메뉴를 한 띠에 묶는다.
  const bar = el('div', 'hud-bar');
  const nav = el('nav', 'hud-nav');
  nav.setAttribute('aria-label', t('박물관 바로가기', 'Museum shortcuts'));
  const navList = el('ol');
  nav.append(navList);
  const navItems = ALL_MUSEUMS.map((one) => {
    const item = el('li');
    const button = el('button', 'hud-nav-button');
    button.append(el('span', 'hud-nav-no', one.no), el('span', 'hud-nav-name', one.name));
    button.addEventListener('click', () => (one === museum ? options.onGuide() : options.onEnter(one.id)));
    // 올리면 펼쳐지는 안내: 주제, 유물 수, 층 구성
    const card = el('div', 'hud-nav-card');
    card.append(
      el('p', 'hud-nav-card-title', one.title),
      el('p', 'hud-nav-card-theme', one.theme),
      el('p', 'hud-nav-card-meta', `${countLabel(one, options.counts[one.id])} · ${floorCount(one.floors.length)}`),
    );
    const actions = el('div', 'hud-nav-card-actions');
    const enter = el('button', 'hud-nav-enter', t('입장', 'Enter'));
    enter.addEventListener('click', () => options.onEnter(one.id));
    const here = el('button', 'hud-nav-guide', t('전시 안내', 'Guide'));
    here.addEventListener('click', options.onGuide);
    here.hidden = true;
    const door = el('button', 'hud-nav-door', t('문 앞으로', 'To the door'));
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
  const streetTip = el('span', 'hud-tip', t('거리로 나가기', 'Exit to the street'));
  street.append(el('span', 'hud-street-label', t('거리', 'Street')), streetTip);
  street.addEventListener('click', () => {
    if (museum || inArt) options.onExit();
  });
  // 안내 바 박물관들 뒤: 예술의 거리. 그곳에 있을 때는 지금 있는 곳으로 표시된다.
  const art = el('button', 'hud-nav-art', ART_STREET_NAME);
  art.addEventListener('click', () => {
    if (!inArt) options.onArtStreet?.();
  });
  nav.append(art);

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
    menu: svg('<path d="M3.5 6h13M3.5 10h13M3.5 14h13"/>'),
    sound: svg('<path d="M3 7.8h2.8L10 4.5v11l-4.2-3.3H3z"/><path d="M12.8 7.6a3.4 3.4 0 0 1 0 4.8M15 5.4a6.5 6.5 0 0 1 0 9.2"/>'),
    muted: svg('<path d="M3 7.8h2.8L10 4.5v11l-4.2-3.3H3z"/><path d="M13 7.8l4.4 4.4M17.4 7.8 13 12.2"/>'),
    docent: svg('<path d="M4 9.5a6 6 0 0 1 12 0"/><rect x="3" y="9" width="3" height="5" rx="1"/><rect x="14" y="9" width="3" height="5" rx="1"/><path d="M15.5 14c0 2-1.8 3-4 3"/>'),
    fullscreen: svg('<path d="M3.5 7.5v-4h4M12.5 3.5h4v4M16.5 12.5v4h-4M7.5 16.5h-4v-4"/>'),
    windowed: svg('<path d="M7.5 3.5v4h-4M16.5 7.5h-4v-4M12.5 16.5v-4h4M3.5 12.5h4v4"/>'),
    guide: svg('<path d="M10 5.2C8.2 4 5.8 3.6 3 3.8v11.4c2.8-.2 5.2.2 7 1.4 1.8-1.2 4.2-1.6 7-1.4V3.8c-2.8-.2-5.2.2-7 1.4zM10 5.2v11.4"/>'),
  };
  // 전시 안내는 아이콘만으로는 알아보기 어려워 이름을 늘 적어 둔다.
  const guide = el('button', 'hud-guide');
  guide.innerHTML = ICONS.guide; // 이 파일에 적어 둔 그림뿐이다.
  guide.append(el('span', 'hud-guide-label', t('전시 안내', 'Guide')));
  const guideTip = el('span', 'hud-tip', t('층과 전시실 보기', 'Floors and galleries'));
  guideTip.dataset.key = 'G';
  guide.append(guideTip);
  guide.setAttribute('aria-label', t('전시 안내 열기', 'Open the exhibition guide'));
  guide.addEventListener('click', options.onGuide);
  // 도슨트: 전시 안내 옆에 같은 모양으로 두고, 도슨트를 쓸 수 있을 때만 보인다.
  const docent = el('button', 'hud-docent');
  docent.innerHTML = ICONS.docent; // 이 파일에 적어 둔 그림뿐이다.
  const docentLabel = el('span', 'hud-docent-label', t('도슨트', 'Docent'));
  docent.append(docentLabel);
  docent.hidden = true;
  docent.setAttribute('aria-pressed', 'false');
  docent.addEventListener('click', () => {
    options.onDocent?.();
    docent.blur();
  });
  const map = tool('hud-map', ICONS.map, t('지도', 'Map'), 'M');
  map.button.addEventListener('click', options.onMap);
  let theme = options.theme;
  const other = (): Theme => (theme === 'light' ? 'dark' : 'light');
  const themeTool = tool('hud-theme', THEME_ICONS[other()], THEME_LABELS[other()]);
  themeTool.button.addEventListener('click', () => options.onTheme(other()));
  const showTheme = () => {
    themeTool.button.querySelector('svg')!.outerHTML = THEME_ICONS[other()];
    themeTool.tip.textContent = THEME_LABELS[other()];
    themeTool.button.setAttribute('aria-label', themeSwitchLabel(other()));
  };
  showTheme();
  let soundOn = options.sound;
  const soundTool = tool('hud-sound-toggle', ICONS.sound, t('소리 끄기', 'Mute sound'));
  soundTool.button.addEventListener('click', () => options.onSound(!soundOn));
  const showSoundState = () => {
    soundTool.button.querySelector('svg')!.outerHTML = soundOn ? ICONS.sound : ICONS.muted;
    const soundLabel = soundOn ? t('소리 끄기', 'Mute sound') : t('소리 켜기', 'Turn sound on');
    soundTool.tip.textContent = soundLabel;
    soundTool.button.setAttribute('aria-label', soundLabel);
  };
  showSoundState();
  let fullscreenOn = false;
  const fullscreenTool = tool('hud-fullscreen', ICONS.fullscreen, t('전체 화면', 'Full screen'), 'F');
  // 누른 뒤 초점을 내려놓아, 이어서 누른 스페이스바나 Enter 가 이 버튼을 다시 누르지 않게 한다.
  fullscreenTool.button.addEventListener('click', () => {
    options.onFullscreen?.();
    fullscreenTool.button.blur();
  });
  fullscreenTool.button.hidden = !options.onFullscreen;
  const showFullscreenState = () => {
    const label = fullscreenOn ? t('전체 화면 끝내기', 'Exit full screen') : t('전체 화면', 'Full screen');
    fullscreenTool.button.querySelector('svg')!.outerHTML = fullscreenOn ? ICONS.windowed : ICONS.fullscreen;
    fullscreenTool.tip.textContent = label;
    fullscreenTool.button.setAttribute('aria-label', label);
    fullscreenTool.button.setAttribute('aria-pressed', String(fullscreenOn));
  };
  showFullscreenState();
  // 언어: 누르면 다른 언어로 다시 연다. 버튼에는 바꿀 언어의 짧은 표기(EN / KR)를, 풍선에는 그 언어의 이름을 그 언어로 적는다.
  const otherLang = LANGS.find((one) => one !== lang) ?? lang;
  const langTool = tool('hud-lang', '', LANG_NAMES[otherLang]);
  langTool.button.prepend(el('span', 'hud-lang-code', LANG_CODES[otherLang]));
  langTool.button.lang = otherLang;
  langTool.button.setAttribute('aria-label', `${LANG_SWITCH_LABEL}: ${LANG_NAMES[otherLang]}`);
  langTool.button.addEventListener('click', () => options.onLang?.(otherLang));
  langTool.button.hidden = !options.onLang;
  const menu = tool('hud-menu', ICONS.menu, t('메뉴', 'Menu'), 'Esc');
  menu.button.addEventListener('click', options.onMenu);
  tools.append(guide, docent, map.button, themeTool.button, langTool.button, soundTool.button, fullscreenTool.button, menu.button);
  bar.append(street, nav, tools);

  const hint = el('p', 'hud-hint', t('끌어서 둘러보고, 바닥을 눌러 걸어갑니다', 'Drag to look around, click the floor to walk'));
  hint.hidden = true;
  const sound = el('p', 'hud-sound');
  sound.setAttribute('role', 'status');
  sound.innerHTML = ICONS.sound;
  sound.append(el('span', '', t('소리와 함께 감상해 보세요. 전시관마다 다른 음악이 흐릅니다', 'Try it with sound on. Each museum has its own music')));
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
  const loading = el('div', 'hud-loading');
  loading.setAttribute('role', 'status');
  loading.hidden = true;
  const loadingLabel = el('span', 'hud-loading-label');
  const loadingBar = el('span', 'hud-loading-bar');
  loading.append(loadingLabel, loadingBar);
  // 곳 이름, 조작 안내, 소리 안내는 함께 뜰 수 있어 한 줄기로 쌓는다.
  const notices = el('div', 'hud-notices');
  notices.append(room, hint, sound);
  root.append(place, bar, notices, target, prompt, loading, fps);
  if (options.minimap) root.append(options.minimap);
  if (options.floorMap) root.append(options.floorMap);

  const cover = el('div', 'fade');
  document.body.append(root, cover);

  // 바가 화면보다 넓을 때만 한 단계씩 줄인다. 바의 폭은 언어, 있는 곳, 도슨트 버튼, 터치 여부에 따라 달라 화면 폭만으로는 정할 수 없다.
  const fitBar = () => {
    bar.classList.remove(...BAR_FITS);
    if (bar.offsetWidth <= window.innerWidth) return;
    for (const fit of BAR_FITS) {
      bar.classList.add(fit);
      if (bar.offsetWidth <= window.innerWidth - BAR_MARGIN * 2) return;
    }
  };
  window.addEventListener('resize', fitBar);
  // 버튼이 나타나거나 사라지고 글꼴이 바뀌어 바의 폭이 달라질 때도 다시 맞춘다.
  if ('ResizeObserver' in window) new ResizeObserver(fitBar).observe(bar);

  let roomTimer = 0;

  return {
    setVisible(visible) {
      root.hidden = !visible;
    },
    setPlace(next, floor = 0, artStreet = false, gallery) {
      museum = next;
      inArt = !next && artStreet;
      const room = inArt ? gallery : undefined;
      placeName.textContent = next ? `${next.no} ${next.name}` : room ? room.name : inArt ? ART_STREET_NAME : DISTRICT_NAME;
      placeFloor.textContent = next ? `${floorLabel(floor)} · ${next.floors[floor]?.title ?? ''}` : room ? `${ART_STREET_NAME} · ${room.about}` : inArt ? ART_STREET_SUB : t('박물관 지구 · 거리', 'Museum district · street');
      const onStreet = !next && !inArt;
      street.classList.toggle('is-current', onStreet);
      if (onStreet) street.setAttribute('aria-current', 'true');
      else street.removeAttribute('aria-current');
      street.setAttribute('aria-label', next ? t('거리로 나가기', 'Exit to the street') : inArt ? t('박물관 지구로 나가기', 'Back to the museum district') : t('거리 · 지금 있는 곳', 'Street · you are here'));
      streetTip.textContent = inArt ? t('박물관 지구로 나가기', 'Back to the museum district') : t('거리로 나가기', 'Exit to the street');
      placeStreet.hidden = onStreet;
      placeArt.hidden = !onStreet;
      placeStreet.textContent = inArt ? t('박물관 지구로 나가기', 'Back to the museum district') : t('거리로 나가기', 'Exit to the street');
      art.classList.toggle('is-current', inArt);
      if (inArt) art.setAttribute('aria-current', 'true');
      else art.removeAttribute('aria-current');
      art.setAttribute('aria-label', inArt ? t(`${ART_STREET_NAME} · 지금 있는 곳`, `${ART_STREET_NAME} · you are here`) : t(`${ART_STREET_NAME}로 가기`, `Go to ${ART_STREET_NAME}`));
      for (const one of navItems) {
        const current = one.museum === next;
        one.item.classList.toggle('is-current', current);
        if (current) one.button.setAttribute('aria-current', 'true');
        else one.button.removeAttribute('aria-current');
        one.button.setAttribute('aria-label', current
            ? t(`${one.museum.no} ${one.museum.name} · 지금 있는 곳, 전시 안내 열기`, `${one.museum.no} ${one.museum.name} · you are here, open the exhibition guide`)
            : t(`${one.museum.no} ${one.museum.name} ${one.museum.title} 입장`, `Enter ${one.museum.no} ${one.museum.name}, ${one.museum.title}`));
        one.enter.hidden = current;
        one.here.hidden = !current;
      }
    },
    setLoading(label, fraction = 0) {
      loading.hidden = !label;
      if (!label) return;
      loadingLabel.textContent = label;
      loadingBar.style.transform = `scaleX(${Math.min(1, Math.max(0, fraction))})`;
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
    showSound() {
      sound.classList.add('is-shown');
      window.setTimeout(() => sound.classList.remove('is-shown'), 7000);
    },
    setSound(on) {
      soundOn = on;
      showSoundState();
    },
    setFullscreen(on) {
      fullscreenOn = on;
      showFullscreenState();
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
    setDocent(state) {
      docent.hidden = state === 'hidden';
      docent.setAttribute('aria-pressed', String(state === 'on'));
      const label = state === 'paused' ? t('도슨트 이어서', 'Resume docent') : t('도슨트', 'Docent');
      docentLabel.textContent = label;
      placeDocent.hidden = state === 'hidden';
      placeDocent.textContent = label;
      placeDocent.setAttribute('aria-pressed', String(state === 'on'));
      docent.setAttribute('aria-label', label);
    },
    fade(covered, ms = 420) {
      cover.style.transitionDuration = `${ms}ms`;
      cover.classList.toggle('is-covered', covered);
      return new Promise((resolve) => window.setTimeout(resolve, ms));
    },
  };
}
