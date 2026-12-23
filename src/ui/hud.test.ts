// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALL_MUSEUMS, MUSEUMS, SALON, type MuseumId } from '../data/museums';
import { LANG_CODES, LANG_NAMES, lang } from '../i18n/lang';
import { DISTRICT_NAME, createHud, floorFromKey } from './hud';

const natura = MUSEUMS.find((museum) => museum.id === 'natura')!;
const make = () => {
  const onMenu = vi.fn();
  const onMap = vi.fn();
  const onGuide = vi.fn();
  const onTheme = vi.fn();
  const onSound = vi.fn();
  const onInteract = vi.fn();
  const onEnter = vi.fn();
  const onTravel = vi.fn();
  const onExit = vi.fn();
  const onDocent = vi.fn();
  const counts = Object.fromEntries(ALL_MUSEUMS.map((museum, index) => [museum.id, index + 1])) as Record<MuseumId, number>;
  const onArtStreet = vi.fn();
  const hud = createHud({ theme: 'dark', onTheme, sound: true, onSound, onMenu, onMap, onGuide, onInteract, counts, onEnter, onTravel, onExit, onDocent, onArtStreet });
  return { hud, onDocent, onArtStreet, onMenu, onMap, onGuide, onTheme, onSound, onInteract, onEnter, onTravel, onExit };
};
const text = (selector: string) => document.querySelector(selector)!.textContent;

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('현재 위치', () => {
  it('거리에서는 지구 이름을 보인다', () => {
    const { hud } = make();
    hud.setPlace(null);
    expect(text('.hud-place-name')).toBe(DISTRICT_NAME);
  });

  it('박물관 안에서는 박물관 이름과 지금 층의 주제를 보인다', () => {
    const { hud } = make();
    hud.setPlace(natura, 1);
    expect(text('.hud-place-name')).toBe('04 NATURA');
    expect(text('.hud-place-floor')).toBe(`2F · ${natura.floors[1].title}`);
  });
});

describe('위쪽 가운데의 글', () => {
  it('곳 이름, 조작 안내, 소리 안내를 한 칸에 차례로 쌓아 서로 겹치지 않게 한다', () => {
    make();
    const names = [...document.querySelector('.hud-notices')!.children].map((one) => one.classList[0]);
    expect(names).toEqual(['hud-room', 'hud-hint', 'hud-sound']);
  });
});

describe('안내 바의 폭', () => {
  /** 바의 폭을 줄이는 단계 수에 따라 정해 두고, 화면 폭을 바꿔 가며 붙은 단계를 읽는다. */
  const fitsAt = (width: number) => {
    document.body.innerHTML = '';
    make();
    const bar = document.querySelector<HTMLElement>('.hud-bar')!;
    const fits = () => [...bar.classList].filter((one) => one.startsWith('is-'));
    Object.defineProperty(bar, 'offsetWidth', { get: () => [1300, 1150, 850, 700][fits().length] });
    vi.stubGlobal('innerWidth', width);
    window.dispatchEvent(new Event('resize'));
    return { bar, fits };
  };
  afterEach(() => vi.unstubAllGlobals());

  it('바가 화면에 들어가면 줄이지 않는다', () => {
    expect(fitsAt(1300).fits()).toEqual([]);
  });

  it('바가 화면보다 넓으면 들어갈 때까지만 차례로 줄인다', () => {
    expect(fitsAt(1299).fits()).toEqual(['is-tight']);
    expect(fitsAt(1024).fits()).toEqual(['is-tight', 'is-numbers']);
    expect(fitsAt(768).fits()).toEqual(['is-tight', 'is-numbers', 'is-icons']);
  });

  it('화면이 다시 넓어지면 원래 모습으로 돌아온다', () => {
    const { fits } = fitsAt(768);
    vi.stubGlobal('innerWidth', 1440);
    window.dispatchEvent(new Event('resize'));
    expect(fits()).toEqual([]);
  });
});

describe('박물관 바로가기', () => {
  const cells = () => [...document.querySelectorAll<HTMLLIElement>('.hud-nav li')];

  it('여섯째로 회화관을 싣고, 수는 유물이 아니라 그림으로 적는다', () => {
    make();
    expect(cells()[5].querySelector('.hud-nav-button')!.textContent).toBe('06SALON');
    expect(cells()[5].querySelector('.hud-nav-card-meta')!.textContent).toBe(`그림 6점 · ${SALON.floors.length}개 층`);
  });

  it('회화관을 누르면 그곳으로 들어가고, 문 앞으로 가기도 고를 수 있다', () => {
    const { hud, onEnter, onTravel } = make();
    hud.setPlace(null);
    cells()[5].querySelector<HTMLButtonElement>('.hud-nav-button')!.click();
    cells()[5].querySelector<HTMLButtonElement>('.hud-nav-door')!.click();
    expect(onEnter).toHaveBeenCalledExactlyOnceWith('salon');
    expect(onTravel).toHaveBeenCalledExactlyOnceWith('salon');
  });

  it('지구의 다섯 박물관을 번호·이름과 함께 싣고, 안내에 주제와 유물 수·층 수를 적는다', () => {
    make();
    expect(cells()).toHaveLength(6);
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

describe('예술의 거리', () => {
  const art = () => document.querySelector<HTMLButtonElement>('.hud-nav-art')!;

  it('안내 바 끝에 "예술의 거리" 단추가 있고, 누르면 onArtStreet 를 부른다', () => {
    const { hud, onArtStreet } = make();
    hud.setPlace(null);
    expect(art().textContent).toBe('예술의 거리');
    expect(document.querySelector('.hud-nav')!.lastElementChild).toBe(art());
    art().click();
    expect(onArtStreet).toHaveBeenCalledOnce();
  });

  it('예술의 거리에서는 그 이름을 보이고 단추를 지금 있는 곳으로 표시하며, 다시 눌러도 아무 일도 하지 않는다', () => {
    const { hud, onArtStreet } = make();
    hud.setPlace(null, 0, true);
    expect(text('.hud-place-name')).toBe('예술의 거리');
    expect(art().getAttribute('aria-current')).toBe('true');
    art().click();
    expect(onArtStreet).not.toHaveBeenCalled();
    hud.setPlace(null);
    expect(art().hasAttribute('aria-current')).toBe(false);
    expect(text('.hud-place-name')).toBe(DISTRICT_NAME);
  });

  it('갤러리 안에서는 갤러리 이름과 걸린 그림의 갈래를 보이고, 여전히 예술의 거리로 표시한다', () => {
    const { hud } = make();
    hud.setPlace(null, 0, true, { name: '들녘 화랑', about: '들과 숲의 풍경' });
    expect(text('.hud-place-name')).toBe('들녘 화랑');
    expect(text('.hud-place-floor')).toBe('예술의 거리 · 들과 숲의 풍경');
    expect(art().getAttribute('aria-current')).toBe('true');
    hud.setPlace(null, 0, true);
    expect(text('.hud-place-name')).toBe('예술의 거리');
  });

  it('예술의 거리에서는 "거리" 단추가 박물관 지구로 나가는 단추가 된다', () => {
    const { hud, onExit } = make();
    hud.setPlace(null, 0, true);
    const street = document.querySelector<HTMLButtonElement>('.hud-street')!;
    expect(street.classList.contains('is-current')).toBe(false);
    expect(street.getAttribute('aria-label')).toBe('박물관 지구로 나가기');
    street.click();
    expect(onExit).toHaveBeenCalledOnce();
  });

  // 좁은 화면에서는 안내 바에 자리가 없어 곳 이름 칸의 단추로 간다(넓은 화면에서는 CSS 가 숨긴다).
  it('곳 이름 칸에도 "예술의 거리" 단추가 있고, 지구의 거리에 있을 때만 보인다', () => {
    const { hud, onArtStreet } = make();
    const button = document.querySelector<HTMLButtonElement>('.hud-place-art')!;
    hud.setPlace(null);
    expect(button.textContent).toBe('예술의 거리');
    expect(button.hidden).toBe(false);
    button.click();
    expect(onArtStreet).toHaveBeenCalledOnce();
    hud.setPlace(null, 0, true);
    expect(button.hidden).toBe(true);
    hud.setPlace(MUSEUMS[0], 0);
    expect(button.hidden).toBe(true);
  });

  it('받는 동안 띠에 문구와 진행률을 보이고, null 이면 숨긴다', () => {
    const { hud } = make();
    const band = document.querySelector<HTMLElement>('.hud-loading')!;
    expect(band.hidden).toBe(true);
    hud.setLoading('예술의 거리를 준비하는 중 · 40%', 0.4);
    expect(band.hidden).toBe(false);
    expect(band.textContent).toBe('예술의 거리를 준비하는 중 · 40%');
    expect(band.querySelector<HTMLElement>('.hud-loading-bar')!.style.transform).toBe('scaleX(0.4)');
    hud.setLoading(null);
    expect(band.hidden).toBe(true);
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

describe('소리', () => {
  it('켜져 있으면 끄기를 보여 주고, 누르면 onSound(false) 를 부른다', () => {
    const { onSound } = make();
    const button = document.querySelector<HTMLButtonElement>('.hud-sound-toggle')!;
    expect(button.textContent).toBe('소리 끄기');
    button.click();
    expect(onSound).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('setSound(false) 뒤에는 켜기를 보여 주고, 누르면 onSound(true) 를 부른다', () => {
    const { hud, onSound } = make();
    hud.setSound(false);
    const button = document.querySelector<HTMLButtonElement>('.hud-sound-toggle')!;
    expect(button.getAttribute('aria-label')).toBe('소리 켜기');
    button.click();
    expect(onSound).toHaveBeenCalledExactlyOnceWith(true);
  });
});

describe('전체 화면', () => {
  const button = () => document.querySelector<HTMLButtonElement>('.hud-fullscreen')!;

  it('onFullscreen 을 주지 않으면(못 쓰는 브라우저) 버튼이 숨는다', () => {
    make();
    expect(button().hidden).toBe(true);
  });

  it('버튼을 누르면 onFullscreen 을 부르고, setFullscreen 에 따라 이름이 바뀐다', () => {
    const onFullscreen = vi.fn();
    const counts = Object.fromEntries(MUSEUMS.map((museum) => [museum.id, 1])) as Record<MuseumId, number>;
    const noop = () => {};
    const hud = createHud({ theme: 'dark', onTheme: noop, sound: true, onSound: noop, onFullscreen, onMenu: noop, onMap: noop, onGuide: noop, onInteract: noop, counts, onEnter: noop, onTravel: noop, onExit: noop });
    expect(button().hidden).toBe(false);
    expect(button().getAttribute('aria-label')).toBe('전체 화면');
    expect(button().getAttribute('aria-pressed')).toBe('false');
    button().click();
    expect(onFullscreen).toHaveBeenCalledOnce();
    hud.setFullscreen(true);
    expect(button().getAttribute('aria-label')).toBe('전체 화면 끝내기');
    expect(button().getAttribute('aria-pressed')).toBe('true');
    hud.setFullscreen(false);
    expect(button().textContent).toBe('전체 화면');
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

describe('도슨트 버튼', () => {
  it('도슨트 버튼은 처음에 숨어 있고 setDocent 로 보이며 누르면 onDocent 를 부른다', () => {
    const { hud, onDocent } = make();
    const button = document.querySelector<HTMLButtonElement>('.hud-docent')!;
    expect(button.hidden).toBe(true);
    hud.setDocent('off');
    expect(button.hidden).toBe(false);
    expect(button.textContent).toContain('도슨트');
    button.click();
    expect(onDocent).toHaveBeenCalledTimes(1);
    hud.setDocent('hidden');
    expect(button.hidden).toBe(true);
  });

  it("setDocent('on') 이면 aria-pressed 가 true 다", () => {
    const { hud } = make();
    const button = document.querySelector<HTMLButtonElement>('.hud-docent')!;
    hud.setDocent('off');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    hud.setDocent('on');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    hud.setDocent('paused');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.textContent).toContain('도슨트 이어서');
  });

  it('좁은 화면용 두 번째 버튼이 상태마다 상단 버튼과 같고, 누르면 onDocent 를 부른다', () => {
    const { hud, onDocent } = make();
    const top = document.querySelector<HTMLButtonElement>('.hud-docent')!;
    const place = document.querySelector<HTMLButtonElement>('.hud-place-docent')!;
    for (const state of ['hidden', 'off', 'on', 'paused'] as const) {
      hud.setDocent(state);
      expect(place.hidden).toBe(top.hidden);
      expect(place.textContent).toBe(top.textContent);
      expect(place.getAttribute('aria-pressed')).toBe(top.getAttribute('aria-pressed'));
    }
    hud.setDocent('off');
    place.click();
    expect(onDocent).toHaveBeenCalledTimes(1);
  });

  it('누른 뒤 초점을 내려놓아, 이어 누른 스페이스바가 버튼을 다시 누르지 않고 도슨트 멈춤으로 간다', () => {
    const { hud, onDocent } = make();
    hud.setDocent('off');
    for (const selector of ['.hud-docent', '.hud-place-docent']) {
      const button = document.querySelector<HTMLButtonElement>(selector)!;
      button.focus();
      expect(document.activeElement).toBe(button);
      button.click();
      expect(document.activeElement).not.toBe(button);
    }
    expect(onDocent).toHaveBeenCalledTimes(2);
  });
});

describe('언어 버튼', () => {
  const counts = Object.fromEntries(ALL_MUSEUMS.map((museum) => [museum.id, 1])) as Record<MuseumId, number>;
  const noop = () => {};
  const base = { theme: 'dark' as const, onTheme: noop, sound: true, onSound: noop, onMenu: noop, onMap: noop, onGuide: noop, onInteract: noop, counts, onEnter: noop, onTravel: noop, onExit: noop };

  it('누르면 지금과 다른 언어를 고른다. 버튼에는 그 언어의 짧은 표기를, 풍선에는 그 언어의 이름을 적는다', () => {
    const onLang = vi.fn();
    createHud({ ...base, onLang });
    const other = lang === 'en' ? 'ko' : 'en';
    const button = document.querySelector<HTMLButtonElement>('.hud-lang')!;
    expect(button.hidden).toBe(false);
    expect(button.querySelector('.hud-lang-code')!.textContent).toBe(LANG_CODES[other]);
    expect(button.querySelector('.hud-tip')!.textContent).toBe(LANG_NAMES[other]);
    button.click();
    expect(onLang).toHaveBeenCalledWith(other);
  });

  it('바꿀 곳을 주지 않으면 버튼을 숨긴다', () => {
    createHud(base);
    expect(document.querySelector<HTMLButtonElement>('.hud-lang')!.hidden).toBe(true);
  });
});
