// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHud, floorFromKey } from './hud';

const make = (onFloor = vi.fn()) => {
  const onMenu = vi.fn();
  const onTheme = vi.fn();
  const hud = createHud({ quality: 'medium', onQuality: () => {}, onResume: () => {}, onCredits: () => {}, onFloor, onMenu, theme: 'dark', onTheme });
  return { hud, onFloor, onMenu, onTheme };
};
const pauseButtons = () => [...document.querySelectorAll<HTMLButtonElement>('.pause-floors button')];
const railItems = () => [...document.querySelectorAll<HTMLElement>('.hud-floors li')];

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('층 선택', () => {
  it('멈춤 화면에 5층부터 1층까지 층 이름이 적힌 버튼이 있다', () => {
    make();
    expect(pauseButtons().map((button) => button.textContent)).toEqual([
      '5층 우주와 과학',
      '4층 자연사',
      '3층 세계의 예술',
      '2층 미국의 역사',
      '1층 한국 국가유산',
    ]);
  });

  it('층 버튼을 누르면 그 층 번호로 onFloor 를 부른다', () => {
    const { onFloor } = make();
    pauseButtons()[2].click();
    expect(onFloor).toHaveBeenCalledExactlyOnceWith(3);
  });

  it('지금 있는 층을 멈춤 화면과 걷는 화면 양쪽에 표시한다', () => {
    const { hud } = make();
    hud.setFloor(4);
    expect(pauseButtons().filter((button) => button.getAttribute('aria-current') === 'true').map((button) => button.textContent)).toEqual(['4층 자연사']);
    expect(railItems().filter((item) => item.classList.contains('is-current')).map((item) => item.textContent)).toEqual(['4자연사']);
    hud.setFloor(1);
    expect(pauseButtons().filter((button) => button.getAttribute('aria-current') === 'true')).toHaveLength(1);
    expect(railItems().filter((item) => item.classList.contains('is-current')).map((item) => item.textContent)).toEqual(['1한국 국가유산']);
  });

  it('걷는 화면의 층 표시는 위층이 위에 온다', () => {
    make();
    expect(railItems().map((item) => item.textContent?.[0])).toEqual(['5', '4', '3', '2', '1']);
  });

  it('걷는 화면의 층 표시를 누르면 그 층으로 간다', () => {
    const { onFloor } = make();
    railItems()[1].querySelector('button')!.click();
    expect(onFloor).toHaveBeenCalledExactlyOnceWith(4);
  });

  it('지금 있는 층의 버튼에 aria-current 가 붙는다', () => {
    const { hud } = make();
    hud.setFloor(2);
    expect(railItems().filter((item) => item.querySelector('button')?.getAttribute('aria-current') === 'true').map((item) => item.textContent)).toEqual(['2미국의 역사']);
  });
});

describe('걷는 화면', () => {
  it('메뉴 버튼을 누르면 onMenu 를 부른다', () => {
    const { onMenu } = make();
    document.querySelector<HTMLButtonElement>('.hud-menu')!.click();
    expect(onMenu).toHaveBeenCalledOnce();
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
});

describe('floorFromKey', () => {
  it('숫자 키와 숫자패드 1–5 를 층 번호로 바꾼다', () => {
    expect(floorFromKey('Digit1')).toBe(1);
    expect(floorFromKey('Digit5')).toBe(5);
    expect(floorFromKey('Numpad3')).toBe(3);
  });
  it('그 밖의 키는 null 이다', () => {
    expect(floorFromKey('Digit6')).toBeNull();
    expect(floorFromKey('Digit0')).toBeNull();
    expect(floorFromKey('KeyW')).toBeNull();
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
