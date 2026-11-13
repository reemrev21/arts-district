import { describe, expect, it } from 'vitest';
import paintings from '../../data/paintings.json';
import rooms from '../../data/painting-rooms.json';
import { ALL_MUSEUMS, MUSEUMS, SALON, assignPaintings, countLabel, museumById, roomKey, salonCount } from './museums';

describe('회화관(SALON)', () => {
  it('지구의 박물관은 그대로 다섯이고, 회화관은 여섯째로 따로 있다', () => {
    expect(MUSEUMS.map((one) => one.id)).toEqual(['heritage', 'atelier', 'archive', 'natura', 'cosmos']);
    expect(ALL_MUSEUMS.map((one) => one.no)).toEqual(['01', '02', '03', '04', '05', '06']);
    expect(museumById('salon')).toBe(SALON);
    expect(SALON.name).toBe('SALON');
    expect(SALON.paintings).toBe(true);
    expect(SALON.source).toBeUndefined();
  });

  it('2층이고 그림 방은 여섯, 자리 이름 m1~m6 이 한 번씩 나온다', () => {
    expect(SALON.floors).toHaveLength(2);
    const hung = SALON.floors.flatMap((floor) => floor.rooms.filter((room) => room.place));
    expect(hung.map((room) => room.place).sort()).toEqual(['m1', 'm2', 'm3', 'm4', 'm5', 'm6']);
    for (const room of hung) expect(room.display).toBe('hung');
  });

  it('그림 방은 유물 조건을 갖지 않는다 (유물이 들어오지 않는다)', () => {
    for (const floor of SALON.floors) for (const room of floor.rooms) expect(room.match ?? room.rest).toBeUndefined();
  });
});

describe('회화관의 그림 수', () => {
  it('방 나눔 파일에서 회화관 방(m1~m6)의 수만 더한다', () => {
    expect(salonCount([{ place: 'm1', count: 3 }, { place: 'g1', count: 10 }, { place: 'street', count: 9 }, { place: 'm6', count: 4 }])).toBe(7);
  });
  it('실제 그림 목록에서 회화관에 걸린 수와 같다', () => {
    const hung = [...assignPaintings(SALON, paintings as { id: string; place: string }[]).values()].flat();
    expect(salonCount(rooms)).toBe(hung.length);
    expect(hung.length).toBeGreaterThan(0);
  });
  it('수를 적는 말은 회화관이면 그림, 아니면 유물이다', () => {
    expect(countLabel(SALON, 84)).toBe('그림 84점');
    expect(countLabel(MUSEUMS[0], 28)).toBe('유물 28점');
  });
});

describe('assignPaintings', () => {
  const items = [
    { id: 'a', place: 'm1' },
    { id: 'b', place: 'g1' },
    { id: 'c', place: 'm4' },
    { id: 'd', place: 'm1' },
    { id: 'e', place: 'street' },
  ];

  it('방의 자리 이름과 같은 그림을 목록 차례대로 넣는다', () => {
    const out = assignPaintings(SALON, items);
    expect(out.get(roomKey(0, 'gW'))).toEqual(['a', 'd']);
    expect(out.get(roomKey(1, 'gW'))).toEqual(['c']);
  });

  it('거리와 작은 갤러리의 그림은 어느 방에도 들어가지 않는다', () => {
    const all = [...assignPaintings(SALON, items).values()].flat();
    expect(all.sort()).toEqual(['a', 'c', 'd']);
  });

  it('모든 방의 키가 있다 (그림이 없으면 빈 목록)', () => {
    const out = assignPaintings(SALON, []);
    expect(out.size).toBe(SALON.floors.reduce((sum, floor) => sum + floor.rooms.length, 0));
    expect([...out.values()].every((ids) => ids.length === 0)).toBe(true);
  });
});
