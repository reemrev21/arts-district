// 걷는 동안의 화면 표시: 현재 층, 조준점, 조준한 유물 이름, 화질 선택, 멈춤 화면.
import type { FloorNo } from '../data/types';
import { FLOOR_NAMES } from '../world/layout';
import { QUALITIES, QUALITY_LABELS, type Quality } from '../world/lighting';

const STORAGE_KEY = 'museum.quality';

export function loadQuality(): Quality {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && (QUALITIES as string[]).includes(saved)) return saved as Quality;
  } catch {
    // 저장소를 못 쓰면 기본값으로 둔다.
  }
  return 'medium';
}

export interface Hud {
  setVisible(visible: boolean): void;
  setFloor(floor: FloorNo): void;
  /** 조준한 유물 이름. null 이면 안내를 지운다 */
  setTarget(title: string | null): void;
  setPaused(paused: boolean): void;
  setFps(text: string): void;
}

export function createHud(options: {
  quality: Quality;
  onQuality: (quality: Quality) => void;
  onResume: () => void;
  onCredits: () => void;
}): Hud {
  const root = document.createElement('div');
  root.className = 'hud';
  root.hidden = true;

  const floor = document.createElement('p');
  floor.className = 'hud-floor';
  const cross = document.createElement('div');
  cross.className = 'hud-cross';
  cross.setAttribute('aria-hidden', 'true');
  const target = document.createElement('p');
  target.className = 'hud-target';
  target.setAttribute('aria-live', 'polite');
  target.hidden = true;
  const fps = document.createElement('p');
  fps.className = 'hud-fps';
  fps.hidden = true;
  root.append(floor, cross, target, fps);

  const pause = document.createElement('div');
  pause.className = 'pause';
  pause.hidden = true;
  const card = document.createElement('div');
  card.className = 'pause-card';
  const heading = document.createElement('h2');
  heading.textContent = '잠시 멈춤';
  const resume = document.createElement('button');
  resume.type = 'button';
  resume.className = 'primary';
  resume.textContent = '클릭하여 계속';
  resume.addEventListener('click', options.onResume);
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
  card.append(heading, resume, label, credits);
  pause.append(card);
  document.body.append(root, pause);

  return {
    setVisible(visible) {
      root.hidden = !visible;
    },
    setFloor(no) {
      floor.textContent = `${no}층 ${FLOOR_NAMES[no]}`;
    },
    setTarget(title) {
      target.hidden = !title;
      cross.classList.toggle('is-target', Boolean(title));
      if (title) target.textContent = `${title} — 클릭하여 살펴보기`;
    },
    setPaused(paused) {
      pause.hidden = !paused;
      if (paused) resume.focus();
    },
    setFps(text) {
      fps.hidden = false;
      fps.textContent = text;
    },
  };
}
