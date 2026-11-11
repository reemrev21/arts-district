// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MUSEUMS, type MuseumId } from '../data/museums';
import { DISTRICT_NAME, createHud, floorFromKey } from './hud';

const natura = MUSEUMS.find((museum) => museum.id === 'natura')!;
const make = (onFloor = vi.fn()) => {
  const onMenu = vi.fn();
  const onMap = vi.fn();
  const onGuide = vi.fn();
  const onTheme = vi.fn();
  const onInteract = vi.fn();
  const onEnter = vi.fn();
  const onTravel = vi.fn();
  const onExit = vi.fn();
  const counts = Object.fromEntries(MUSEUMS.map((museum, index) => [museum.id, index + 1])) as Record<MuseumId, number>;
  const hud = createHud({ theme: 'dark', onTheme, onMenu, onMap, onGuide, onFloor, onInteract, counts, onEnter, onTravel, onExit });
  return { hud, onFloor, onMenu, onMap, onGuide, onTheme, onInteract, onEnter, onTravel, onExit };
};
const railItems = () => [...document.querySelectorAll<HTMLElement>('.hud-floors li')];
const text = (selector: string) => document.querySelector(selector)!.textContent;

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('현재 위치', () => {
  it('거리에서는 지구 이름을 보이고 층 이동은 숨긴다', () => {
    const { hud } = make();
    hud.setPlace(null);
    expect(text('.hud-place-name')).toBe(DISTRICT_NAME);
    expect(document.querySelector<HTMLElement>('.hud-floors')!.hidden).toBe(true);
  });

  it('박물관 안에서는 박물관 이름과 지금 층의 주제를 보인다', () => {
    const { hud } = make();
    hud.setPlace(natura, 1);
    expect(text('.hud-place-name')).toBe('04 NATURA');
    expect(text('.hud-place-floor')).toBe(`2F · ${natura.floors[1].title}`);
  });
});

describe('층 이동', () => {
  it('그 박물관의 층만큼, 위층이 위에 오게 놓는다', () => {
    const { hud } = make();
    hud.setPlace(natura, 0);
    expect(railItems()).toHaveLength(natura.floors.length);
    expect(railItems().map((item) => item.querySelector('.hud-floors-key')!.textContent)).toEqual(
      natura.floors.map((_, index) => `${index + 1}F`).reverse(),
    );
  });

  it('지금 있는 층 하나에만 표시와 aria-current 가 붙는다', () => {
    const { hud } = make();
    hud.setPlace(natura, 2);
    hud.setPlace(natura, 1);
    const current = railItems().filter((item) => item.classList.contains('is-current'));
    expect(current.map((item) => item.querySelector('.hud-floors-key')!.textContent)).toEqual(['2F']);
    expect(railItems().filter((item) => item.querySelector('button')!.getAttribute('aria-current') === 'true')).toHaveLength(1);
  });

  it('층을 누르면 그 층 번호(0부터)로 onFloor 를 부른다', () => {
    const { hud, onFloor } = make();
    hud.setPlace(natura, 0);
    railItems()[0].querySelector('button')!.click();
    expect(onFloor).toHaveBeenCalledExactlyOnceWith(natura.floors.length - 1);
  });

  it('다른 박물관으로 옮기면 층 목록을 새로 만든다', () => {
    const { hud } = make();
    const cosmos = MUSEUMS.find((museum) => museum.id === 'cosmos')!;
    hud.setPlace(natura, 0);
    hud.setPlace(cosmos, 0);
    expect(railItems()).toHaveLength(cosmos.floors.length);
  });
});

describe('박물관 바로가기', () => {
  const cells = () => [...document.querySelectorAll<HTMLLIElement>('.hud-nav li')];

  it('다섯 박물관을 번호·이름과 함께 싣고, 안내에 주제와 유물 수·층 수를 적는다', () => {
    make();
    expect(cells()).toHaveLength(5);
    expect(cells()[3].querySelector('.hud-nav-button')!.textContent).toBe('04NATURA');
    expect(cells()[3].querySelector('.hud-nav-card-theme')!.textContent).toBe(natura.theme);
    expect(cells()[3].querySelector('.hud-nav-card-meta')!.textContent).toBe(`유물 4점 · ${natura.floors.length}개 층`);
  });

  it('박물관을 누르면 그곳으로 바로 들어가고, 문 앞으로 가기도 고를 수 있다', () => {
    const { hud, onEnter, onTravel } = make();
    hud.setPlace(null);
    cells()[0].querySelector<HTMLButtonElement>('.hud-nav-button')!.click();
    cells()[4].querySelector<HTMLButtonElement>('.hud-nav-door')!.click();
    expect(onEnter).toHaveBeenCalledExactlyOnceWith('heritage');
    expect(onTravel).toHaveBeenCalledExactlyOnceWith('cosmos');
  });

  it('지금 있는 박물관 하나만 강조하고, 누르면 다시 들어가는 대신 전시 안내를 연다', () => {
    const { hud, onEnter, onGuide } = make();
    hud.setPlace(natura, 0);
    expect(cells().filter((cell) => cell.classList.contains('is-current'))).toEqual([cells()[3]]);
    expect(cells()[3].querySelector<HTMLElement>('.hud-nav-enter')!.hidden).toBe(true);
    cells()[3].querySelector<HTMLButtonElement>('.hud-nav-button')!.click();
    expect(onEnter).not.toHaveBeenCalled();
    expect(onGuide).toHaveBeenCalledOnce();
    hud.setPlace(null);
    expect(cells().some((cell) => cell.classList.contains('is-current'))).toBe(false);
  });
});

describe('걷는 화면', () => {
  it('메뉴와 지도 버튼이 각각의 콜백을 부른다', () => {
    const { onMenu, onMap } = make();
    document.querySelector<HTMLButtonElement>('.hud-menu')!.click();
    document.querySelector<HTMLButtonElement>('.hud-map')!.click();
    expect(onMenu).toHaveBeenCalledOnce();
    expect(onMap).toHaveBeenCalledOnce();
  });

  it('전시 안내 버튼은 이름이 적혀 있고 전시 안내를 바로 연다', () => {
    const { onGuide, onMenu } = make();
    const guide = document.querySelector<HTMLButtonElement>('.hud-guide')!;
    expect(guide.querySelector('.hud-guide-label')!.textContent).toBe('전시 안내');
    guide.click();
    document.querySelector<HTMLButtonElement>('.hud-place-guide')!.click();
    expect(onGuide).toHaveBeenCalledTimes(2);
    expect(onMenu).not.toHaveBeenCalled();
  });

  it('박물관 안에서는 거리 버튼으로 바로 나가고, 거리에서는 지금 있는 곳으로만 표시한다', () => {
    const { hud, onExit } = make();
    const street = document.querySelector<HTMLButtonElement>('.hud-street')!;
    const placeStreet = document.querySelector<HTMLButtonElement>('.hud-place-street')!;
    hud.setPlace(null);
    expect(street.getAttribute('aria-current')).toBe('true');
    expect(placeStreet.hidden).toBe(true);
    street.click();
    expect(onExit).not.toHaveBeenCalled();

    hud.setPlace(natura, 0);
    expect(street.hasAttribute('aria-current')).toBe(false);
    expect(street.getAttribute('aria-label')).toBe('거리로 나가기');
    expect(placeStreet.hidden).toBe(false);
    street.click();
    placeStreet.click();
    expect(onExit).toHaveBeenCalledTimes(2);
  });

  it('조작 안내를 보였다가 숨길 수 있다', () => {
    const { hud } = make();
    const hint = document.querySelector<HTMLElement>('.hud-hint')!;
    expect(hint.textContent).toBe('끌어서 둘러보고, 바닥을 눌러 걸어갑니다');
    hud.setHint(true);
    expect(hint.hidden).toBe(false);
    hud.setHint(false);
    expect(hint.hidden).toBe(true);
  });

  it('할 수 있는 일을 안내하고, 안내를 누르면 그 일을 한다', () => {
    const { hud, onInteract } = make();
    const prompt = document.querySelector<HTMLButtonElement>('.hud-prompt')!;
    expect(prompt.hidden).toBe(true);
    hud.setPrompt('04 NATURA · 자연사관 들어가기');
    expect(prompt.hidden).toBe(false);
    expect(prompt.textContent).toBe('E04 NATURA · 자연사관 들어가기');
    prompt.click();
    expect(onInteract).toHaveBeenCalledOnce();
    hud.setPrompt(null);
    expect(prompt.hidden).toBe(true);
  });

  it('전시실에 들어서면 제목을 잠깐 보여 준다', () => {
    vi.useFakeTimers();
    const { hud } = make();
    hud.showRoom('고생물 Ⅰ', '화석 표본');
    const room = document.querySelector('.hud-room')!;
    expect(room.classList.contains('is-shown')).toBe(true);
    expect(text('.hud-room-title')).toBe('고생물 Ⅰ');
    expect(text('.hud-room-subtitle')).toBe('화석 표본');
    vi.advanceTimersByTime(4000);
    expect(room.classList.contains('is-shown')).toBe(false);
    vi.useRealTimers();
  });
});

describe('floorFromKey', () => {
  it('숫자 키와 숫자패드를 0부터 세는 층 번호로 바꾼다', () => {
    expect(floorFromKey('Digit1', 3)).toBe(0);
    expect(floorFromKey('Digit3', 3)).toBe(2);
    expect(floorFromKey('Numpad2', 3)).toBe(1);
  });
  it('그 박물관에 없는 층과 그 밖의 키는 null 이다', () => {
    expect(floorFromKey('Digit4', 3)).toBeNull();
    expect(floorFromKey('Digit0', 3)).toBeNull();
    expect(floorFromKey('KeyW', 3)).toBeNull();
  });
});

describe('화면 모드', () => {
  it('걷는 화면의 버튼은 바꿀 모드 이름을 보여 주고, 누르면 그 모드로 onTheme 을 부른다', () => {
    const { onTheme } = make();
    const button = document.querySelector<HTMLButtonElement>('.hud-theme')!;
    expect(button.textContent).toBe('밝게');
    button.click();
    expect(onTheme).toHaveBeenCalledExactlyOnceWith('light');
  });

  it('setTheme 뒤에는 반대 모드 이름으로 바뀐다', () => {
    const { hud } = make();
    hud.setTheme('light');
    expect(document.querySelector('.hud-theme')!.textContent).toBe('어둡게');
  });
});
