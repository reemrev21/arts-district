// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ALL_MUSEUMS, MUSEUMS, type MuseumId } from '../data/museums';
import { CREDITS_URL } from './credits';
import { createMenu, type GuideRoom, type MapData } from './menu';
import type { Settings } from './settings';

const map: MapData = {
  bounds: [-92, -70, 92, 98],
  road: [-170, 30, 170, 39],
  plaza: [-30, -20, 30, 26],
  pool: [-6, -2, 6, 10],
  sites: MUSEUMS.map((museum, index) => ({ id: museum.id, rect: [index * 20, 0, index * 20 + 10, 10], round: index === 0 })),
};
const settings: Settings = { quality: 'medium', volume: 0.5, sensitivity: 1, invertLook: false, autoRun: false, bob: true };
const counts = Object.fromEntries(ALL_MUSEUMS.map((museum, index) => [museum.id, index + 1])) as Record<MuseumId, number>;
const natura = MUSEUMS.find((museum) => museum.id === 'natura')!;
const rooms: GuideRoom[] = [
  { id: '0:bW1', floor: 0, title: '고생물 Ⅰ', subtitle: '화석 표본', count: 6 },
  { id: '1:bW1', floor: 1, title: '무척추동물 Ⅰ', subtitle: '', count: 0 },
];

const make = () => {
  const handlers = {
    onSettings: vi.fn(),
    onClose: vi.fn(),
    onTravel: vi.fn(),
    onEnter: vi.fn(),
    onFloor: vi.fn(),
    onRoom: vi.fn(),
    onExit: vi.fn(),
  };
  return { menu: createMenu({ map, counts, settings, ...handlers }), ...handlers };
};
const page = (name: string) => document.querySelector<HTMLElement>(`.menu-${name}`)!;
const buttons = (selector: string) => [...document.querySelectorAll<HTMLButtonElement>(selector)];

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('열고 닫기', () => {
  it('처음에는 닫혀 있고, 고른 탭으로 열린다', () => {
    const { menu } = make();
    expect(menu.isOpen).toBe(false);
    menu.open('settings');
    expect(menu.isOpen).toBe(true);
    expect(page('settings').hidden).toBe(false);
    expect(page('map').hidden).toBe(true);
  });

  it('닫으면 onClose 를 한 번 부른다', () => {
    const { menu, onClose } = make();
    menu.open();
    menu.close();
    menu.close();
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe('지도', () => {
  it('지구의 다섯 박물관과 회화관을 이름·주제·점수와 함께 싣는다', () => {
    make();
    const rows = [...document.querySelectorAll('.menu-museums li')];
    expect(rows).toHaveLength(6);
    expect(rows[5].textContent).toContain('SALON');
    expect(rows[5].textContent).toContain('그림 6점');
    expect(rows[0].textContent).toContain('HERITAGE');
    expect(rows[0].textContent).toContain(`${MUSEUMS[0].theme} · 1점`);
    expect(document.querySelectorAll('.chart-site')).toHaveLength(5);
  });

  it('문 앞으로 가기와 입장이 그 박물관으로 불린다', () => {
    const { onTravel, onEnter } = make();
    const row = document.querySelectorAll('.menu-museums li')[0];
    const [go, enter] = [...row.querySelectorAll('button')];
    go.click();
    enter.click();
    expect(onTravel).toHaveBeenCalledExactlyOnceWith('heritage');
    expect(onEnter).toHaveBeenCalledExactlyOnceWith('heritage');
  });

  it('지금 있는 박물관과 위치를 표시한다', () => {
    const { menu } = make();
    menu.setPlace(natura, 0, rooms);
    menu.setPosition(12.34, -5);
    expect([...document.querySelectorAll('.menu-museums li.is-current')].map((row) => row.textContent)).toHaveLength(1);
    expect(document.querySelectorAll('.chart-site.is-current')).toHaveLength(1);
    expect(document.querySelector('.chart-here')!.getAttribute('transform')).toBe('translate(12.3 -5.0)');
  });
});

describe('전시 안내', () => {
  it('메뉴 탭에는 없고, 따로 열면 탭 없이 전시 안내만 보인다', () => {
    const { menu } = make();
    expect(buttons('.menu-tabs button').map((button) => button.textContent)).toEqual(['지도', '설정', '조작법']);
    menu.open('guide');
    expect(page('guide').hidden).toBe(false);
    expect(document.querySelector<HTMLElement>('.menu-tabs')!.hidden).toBe(true);
    menu.close();
    menu.open('map');
    expect(document.querySelector<HTMLElement>('.menu-tabs')!.hidden).toBe(false);
  });

  it('거리에서는 여섯 박물관의 층 구성을 보여 주고 나가기 버튼을 숨긴다', () => {
    const { menu } = make();
    menu.setPlace(null, 0, []);
    expect(page('guide').querySelectorAll('.menu-floor')).toHaveLength(6);
    expect(page('guide').querySelectorAll('.menu-floor')[5].textContent).toContain('그림 6점');
    expect(document.querySelector<HTMLElement>('.menu-exit')!.hidden).toBe(true);
  });

  it('박물관 안에서는 층을 위층부터 싣고 지금 층을 강조한다', () => {
    const { menu } = make();
    menu.setPlace(natura, 1, rooms);
    const floors = buttons('.menu-floor-button');
    expect(floors).toHaveLength(natura.floors.length);
    expect(floors[0].textContent).toContain(`${natura.floors.length}F`);
    expect(floors.filter((button) => button.getAttribute('aria-current') === 'true').map((button) => button.textContent)).toEqual([
      `2F${natura.floors[1].title}현재 층`,
    ]);
  });

  it('층과 전시실을 누르면 그곳으로 간다', () => {
    const { menu, onFloor, onRoom } = make();
    menu.setPlace(natura, 0, rooms);
    buttons('.menu-floor-button')[0].click();
    expect(onFloor).toHaveBeenCalledExactlyOnceWith(natura.floors.length - 1);
    const room = buttons('.menu-rooms button').find((button) => button.textContent!.includes('고생물 Ⅰ'))!;
    expect(room.textContent).toContain('6점');
    room.click();
    expect(onRoom).toHaveBeenCalledExactlyOnceWith('0:bW1');
  });

  it('유물이 없는 방은 준비 중이라고 적는다', () => {
    const { menu } = make();
    menu.setPlace(natura, 0, rooms);
    expect(buttons('.menu-rooms button').find((button) => button.textContent!.includes('무척추동물 Ⅰ'))!.textContent).toContain('준비 중');
  });

  it('거리에서는 전시 안내에서 바로 입장하거나 문 앞으로 갈 수 있다', () => {
    const { menu, onEnter, onTravel } = make();
    menu.setPlace(null, 0, []);
    buttons('.menu-guide-enter')[1].click();
    expect(onEnter).toHaveBeenCalledExactlyOnceWith(MUSEUMS[1].id);
    buttons('.menu-guide-door')[2].click();
    expect(onTravel).toHaveBeenCalledExactlyOnceWith(MUSEUMS[2].id);
  });

  it('지금 있는 전시실을 짚어 주고 부제를 함께 보여 준다', () => {
    const { menu } = make();
    menu.setPlace(natura, 0, rooms, '0:bW1');
    const current = buttons('.menu-rooms button').filter((button) => button.getAttribute('aria-current') === 'true');
    expect(current).toHaveLength(1);
    expect(current[0].textContent).toBe('고생물 Ⅰ화석 표본지금 여기6점');
    expect(document.querySelectorAll('.menu-floor.is-current')).toHaveLength(1);
  });

  it('박물관 안에서는 거리로 나가기 버튼이 보이고 onExit 을 부른다', () => {
    const { menu, onExit } = make();
    menu.setPlace(natura, 0, rooms);
    const exit = document.querySelector<HTMLButtonElement>('.menu-exit')!;
    expect(exit.hidden).toBe(false);
    exit.click();
    expect(onExit).toHaveBeenCalledOnce();
  });
});

describe('설정', () => {
  it('품질을 바꾸면 바뀐 설정 전체를 넘긴다', () => {
    const { onSettings } = make();
    const select = page('settings').querySelector('select')!;
    select.value = 'high';
    select.dispatchEvent(new Event('change'));
    expect(onSettings).toHaveBeenCalledExactlyOnceWith({ ...settings, quality: 'high' });
  });

  it('음량·감도와 이동 설정을 바꿀 수 있다', () => {
    const { onSettings } = make();
    const [volume] = [...page('settings').querySelectorAll<HTMLInputElement>('input[type=range]')];
    volume.value = '0.2';
    volume.dispatchEvent(new Event('input'));
    const [, autoRun] = [...page('settings').querySelectorAll<HTMLInputElement>('input[type=checkbox]')];
    autoRun.checked = true;
    autoRun.dispatchEvent(new Event('change'));
    expect(onSettings).toHaveBeenLastCalledWith({ ...settings, volume: 0.2, autoRun: true });
  });

  it('출처와 라이선스 페이지를 새 창으로 여는 링크를 둔다', () => {
    make();
    const link = document.querySelector<HTMLAnchorElement>('.menu-foot a')!;
    expect(link.textContent).toBe('출처와 라이선스');
    expect(link.getAttribute('href')).toBe(CREDITS_URL);
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
  });
});

describe('예술의 거리', () => {
  const withArt: MapData = { ...map, artStreet: [52, 30, 92, 39] };
  const makeArt = () => {
    const onArtStreet = vi.fn();
    const menu = createMenu({ map: withArt, counts, settings, onSettings: vi.fn(), onClose: vi.fn(), onTravel: vi.fn(), onEnter: vi.fn(), onFloor: vi.fn(), onRoom: vi.fn(), onExit: vi.fn(), onArtStreet });
    return { menu, onArtStreet };
  };

  it('지구 지도의 "예술의 거리 →" 를 누르면 예술의 거리로 가자고 알린다', () => {
    const { onArtStreet } = makeArt();
    const mark = document.querySelector('.chart-art')!;
    expect(mark.textContent).toBe('예술의 거리 →');
    mark.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(onArtStreet).toHaveBeenCalledTimes(1);
  });

  it('거리 지도를 주면 지구 지도 자리에 그것을 보이고, 거두면 지구 지도로 돌아온다', () => {
    const { menu } = makeArt();
    const chart = document.querySelector<SVGElement>('.menu-chart')!;
    const streetMap = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    menu.setStreetMap(streetMap);
    expect(streetMap.parentElement).toBe(page('map'));
    expect(chart.style.display).toBe('none');
    expect(document.querySelector('.menu-where-floor')!.textContent).toBe('해 질 녘의 거리');
    menu.setStreetMap(null);
    expect(streetMap.parentElement).toBeNull();
    expect(chart.style.display).toBe('');
  });
});

describe('키보드와 초점', () => {
  const key = (name: string, shiftKey = false) => new KeyboardEvent('keydown', { key: name, shiftKey, bubbles: true, cancelable: true });

  it('모달 대화상자이고, 닫으면 초점을 열기 전 자리로 돌려놓는다', () => {
    const { menu } = make();
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    menu.open();
    expect(document.querySelector('.menu-panel')!.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement!.textContent).toBe('돌아가기');
    menu.close();
    expect(document.activeElement).toBe(opener);
  });

  it('Tab 이 메뉴 밖으로 나가지 않고, 닫은 뒤에는 막지 않는다', () => {
    const { menu } = make();
    const outside = document.createElement('button');
    document.body.append(outside);
    menu.open();
    const event = key('Tab', true);
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement!.closest('.menu-panel')).not.toBeNull();
    expect(document.activeElement!.textContent).not.toBe('돌아가기');
    menu.close();
    const after = key('Tab');
    window.dispatchEvent(after);
    expect(after.defaultPrevented).toBe(false);
  });

  it('탭은 고른 것 하나만 Tab 으로 닿고, 좌우 방향키로 옮긴다', () => {
    const { menu } = make();
    menu.open();
    const tabs = buttons('.menu-tabs button');
    expect(tabs.map((tab) => tab.tabIndex)).toEqual([0, -1, -1]);
    expect(page('settings').getAttribute('aria-labelledby')).toBe(tabs[1].id);
    expect(tabs[1].getAttribute('aria-controls')).toBe(page('settings').id);
    tabs[0].focus();
    tabs[0].dispatchEvent(key('ArrowRight'));
    expect(document.activeElement).toBe(tabs[1]);
    expect(page('settings').hidden).toBe(false);
    expect(tabs.map((tab) => tab.tabIndex)).toEqual([-1, 0, -1]);
    tabs[1].dispatchEvent(key('End'));
    expect(document.activeElement).toBe(tabs[2]);
    tabs[2].dispatchEvent(key('ArrowRight'));
    expect(document.activeElement).toBe(tabs[0]);
  });

  it('지도의 "예술의 거리 →" 는 키보드로 닿고 Enter 로 눌린다', () => {
    const onArtStreet = vi.fn();
    createMenu({ map: { ...map, artStreet: [52, 30, 92, 39] }, counts, settings, onSettings: vi.fn(), onClose: vi.fn(), onTravel: vi.fn(), onEnter: vi.fn(), onFloor: vi.fn(), onRoom: vi.fn(), onExit: vi.fn(), onArtStreet });
    const mark = document.querySelector('.chart-art')!;
    expect(mark.getAttribute('tabindex')).toBe('0');
    mark.dispatchEvent(key('Enter'));
    expect(onArtStreet).toHaveBeenCalledOnce();
  });
});
