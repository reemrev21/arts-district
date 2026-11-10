// 걷는 동안의 화면 표시: 층 선택, 가리킨 유물 이름, 조작 안내, 메뉴(화질·출처).
import type { FloorNo } from '../data/types';
import { FLOOR_COUNT, FLOOR_NAMES } from '../world/layout';
import { QUALITIES, QUALITY_LABELS, type Quality } from '../world/lighting';
import { THEME_LABELS, type Theme } from './theme';

const STORAGE_KEY = 'museum.quality';

export function loadQuality(): Quality {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && (QUALITIES as string[]).includes(saved)) return saved as Quality;
  } catch {
    // 저장소를 못 쓰면 기본값으로 둔다.
  }
  // 휴대전화·태블릿은 가볍게 시작한다.
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 'low' : 'medium';
}

/** 위층이 위에 오도록 5층부터 1층까지 */
const FLOORS = Array.from({ length: FLOOR_COUNT }, (_, index) => (FLOOR_COUNT - index) as FloorNo);

/** 숫자 키(1–5)를 층 번호로 바꾼다. 다른 키는 null */
export function floorFromKey(code: string): FloorNo | null {
  const match = /^(?:Digit|Numpad)([1-9])$/.exec(code);
  const floor = match ? Number(match[1]) : 0;
  return floor >= 1 && floor <= FLOOR_COUNT ? (floor as FloorNo) : null;
}

export interface Hud {
  setVisible(visible: boolean): void;
  setFloor(floor: FloorNo): void;
  /** 조준한 유물 이름. null 이면 안내를 지운다 */
  setTarget(title: string | null): void;
  setPaused(paused: boolean): void;
  /** 처음 들어왔을 때의 조작 안내 */
  setHint(visible: boolean): void;
  setFps(text: string): void;
  /** 지금 화면 모드 (버튼에는 바꿀 모드 이름이 보인다) */
  setTheme(theme: Theme): void;
}

export function createHud(options: {
  quality: Quality;
  onQuality: (quality: Quality) => void;
  onResume: () => void;
  onCredits: () => void;
  /** 층 선택에서 고른 층 */
  onFloor: (floor: FloorNo) => void;
  onMenu: () => void;
  theme: Theme;
  onTheme: (theme: Theme) => void;
}): Hud {
  const root = document.createElement('div');
  root.className = 'hud';
  root.hidden = true;

  // 걷는 동안 보이는 층 선택 (누르거나 숫자 키 1–5)
  const floors = document.createElement('div');
  floors.className = 'hud-floors';
  const rail = document.createElement('ol');
  const railItems = new Map<FloorNo, HTMLLIElement>();
  const railButtons = new Map<FloorNo, HTMLButtonElement>();
  for (const no of FLOORS) {
    const item = document.createElement('li');
    const key = document.createElement('span');
    key.className = 'hud-floors-key';
    key.textContent = String(no);
    const name = document.createElement('span');
    name.className = 'hud-floors-name';
    name.textContent = FLOOR_NAMES[no];
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', `${no}층 ${FLOOR_NAMES[no]}`);
    button.append(key, name);
    button.addEventListener('click', () => options.onFloor(no));
    item.append(button);
    railItems.set(no, item);
    railButtons.set(no, button);
    rail.append(item);
  }
  floors.append(rail);
  const menu = document.createElement('button');
  menu.type = 'button';
  menu.className = 'hud-menu';
  menu.textContent = '메뉴';
  menu.addEventListener('click', options.onMenu);
  let theme = options.theme;
  const other = (): Theme => (theme === 'light' ? 'dark' : 'light');
  const themeButton = document.createElement('button');
  themeButton.type = 'button';
  themeButton.className = 'hud-theme';
  themeButton.addEventListener('click', () => options.onTheme(other()));
  const showTheme = () => {
    themeButton.textContent = THEME_LABELS[other()];
    themeButton.setAttribute('aria-label', `화면을 ${THEME_LABELS[other()]}`);
  };
  showTheme();
  const hint = document.createElement('p');
  hint.className = 'hud-hint';
  hint.textContent = '끌어서 둘러보고, 바닥을 눌러 걸어갑니다';
  hint.hidden = true;
  const target = document.createElement('p');
  target.className = 'hud-target';
  target.setAttribute('aria-live', 'polite');
  target.hidden = true;
  const fps = document.createElement('p');
  fps.className = 'hud-fps';
  fps.hidden = true;
  root.append(floors, themeButton, menu, hint, target, fps);

  const pause = document.createElement('div');
  pause.className = 'pause';
  pause.hidden = true;
  const card = document.createElement('div');
  card.className = 'pause-card';
  const heading = document.createElement('h2');
  heading.textContent = '메뉴';
  const resume = document.createElement('button');
  resume.type = 'button';
  resume.className = 'primary';
  resume.textContent = '돌아가기';
  resume.addEventListener('click', options.onResume);
  const floorHeading = document.createElement('h3');
  floorHeading.textContent = '층 이동';
  const floorList = document.createElement('div');
  floorList.className = 'pause-floors';
  const floorButtons = new Map<FloorNo, HTMLButtonElement>();
  for (const no of FLOORS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = `${no}층 ${FLOOR_NAMES[no]}`;
    button.addEventListener('click', () => options.onFloor(no));
    floorButtons.set(no, button);
    floorList.append(button);
  }
  const label = document.createElement('label');
  label.textContent = '화질';
  const select = document.createElement('select');
  for (const quality of QUALITIES) {
    const option = document.createElement('option');
    option.value = quality;
    option.textContent = QUALITY_LABELS[quality];
    select.append(option);
  }
  select.value = options.quality;
  select.addEventListener('change', () => {
    const quality = select.value as Quality;
    try {
      localStorage.setItem(STORAGE_KEY, quality);
    } catch {
      // 저장하지 못해도 이번 방문에는 적용된다.
    }
    options.onQuality(quality);
  });
  label.append(select);
  const credits = document.createElement('button');
  credits.type = 'button';
  credits.textContent = '출처와 라이선스';
  credits.addEventListener('click', options.onCredits);
  card.append(heading, resume, floorHeading, floorList, label, credits);
  pause.append(card);
  document.body.append(root, pause);

  return {
    setVisible(visible) {
      root.hidden = !visible;
    },
    setFloor(no) {
      for (const [floor, item] of railItems) item.classList.toggle('is-current', floor === no);
      for (const [floor, button] of [...floorButtons, ...railButtons]) {
        if (floor === no) button.setAttribute('aria-current', 'true');
        else button.removeAttribute('aria-current');
      }
    },
    setTarget(title) {
      target.hidden = !title;
      if (title) target.textContent = title;
    },
    setPaused(paused) {
      pause.hidden = !paused;
      if (paused) resume.focus();
    },
    setHint(visible) {
      hint.hidden = !visible;
    },
    setFps(text) {
      fps.hidden = false;
      fps.textContent = text;
    },
    setTheme(next) {
      theme = next;
      showTheme();
    },
  };
}
