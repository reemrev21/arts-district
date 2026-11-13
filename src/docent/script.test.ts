import { describe, expect, it } from 'vitest';
import manifestJson from '../../data/manifest.json';
import scriptJson from '../../data/docent.ko.json';
import paintingsJson from '../../data/paintings.json';
import { MUSEUMS } from '../data/museums';
import type { Artifact } from '../data/types';
import { courseMinutes, courseSeconds, lineSeconds, validateDocent, type DocentPainting } from './script';

// 박물관마다 유물 5점을 가진 작은 가짜 매니페스트
const manifest: Pick<Artifact, 'id' | 'floor' | 'description' | 'facts'>[] = MUSEUMS.flatMap((m) =>
  [0, 1, 2, 3, 4].map((n) => ({
    id: `${m.id}-${n}`,
    floor: m.source,
    description: n === 4 ? '' : '설명이 있는 유물',
    facts: n === 4 ? ([['재료', '나무']] as [string, string][]) : [],
  })),
);

// 한 군데씩 망가뜨리기 쉽도록 느슨한 타입으로 둔다.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function good(): any {
  return Object.fromEntries(
    MUSEUMS.map((m) => [
      m.id,
      {
        intro: ['시작합니다.'],
        stops: [0, 1, 2, 3].map((n) => ({ id: `${m.id}-${n}`, lines: ['첫 문장입니다.', '둘째 문장입니다.'] })),
        outro: ['마칩니다.'],
      },
    ]),
  );
}

describe('validateDocent', () => {
  it('올바른 대본은 오류가 없다', () => expect(validateDocent(good(), manifest)).toEqual([]));
  it('박물관 다섯 곳 모두 코스가 있어야 한다', () => {
    const s = good();
    delete s.natura;
    expect(validateDocent(s, manifest)).toContainEqual(expect.stringContaining('natura'));
  });
  it('객체가 아닌 입력은 예외 없이 오류다', () => {
    expect(validateDocent(null, manifest)).toContainEqual(expect.stringContaining('객체가 아닙니다'));
    expect(validateDocent('x', manifest)).toContainEqual(expect.stringContaining('객체가 아닙니다'));
  });
  it('stops 가 배열이 아니면 오류다', () => {
    const s = good();
    s.cosmos.stops = {};
    expect(validateDocent(s, manifest)).toContainEqual(expect.stringContaining('stops 가 배열이 아닙니다'));
  });
  it('매니페스트에 없는 유물은 오류다', () => {
    const s = good();
    s.cosmos.stops[0].id = 'gone';
    expect(validateDocent(s, manifest)).toContainEqual(expect.stringContaining('gone'));
  });
  it('다른 박물관의 유물은 오류다', () => {
    const s = good();
    s.heritage.stops[0].id = 'cosmos-4';
    expect(validateDocent(s, manifest)).toContainEqual(expect.stringContaining('cosmos-4'));
  });
  it('설명도 facts 도 없는 유물은 오류다', () => {
    const m = manifest.map((a) => (a.id === 'cosmos-0' ? { ...a, description: '', facts: [] } : a));
    expect(validateDocent(good(), m)).toContainEqual(expect.stringContaining('cosmos-0'));
  });
  it('같은 유물이 두 번 나오면 오류다', () => {
    const s = good();
    s.cosmos.stops[1].id = 'cosmos-0';
    expect(validateDocent(s, manifest)).toContainEqual(expect.stringContaining('cosmos-0'));
  });
  it.each([
    ['빈 문장', '', '비어 있습니다'],
    ['너무 긴 문장', '가'.repeat(91), '넘습니다'],
    ['문자열이 아닌 문장', 3, '문자열이 아닙니다'],
  ])('정류장의 %s 은 오류다', (_n, line, reason) => {
    const s = good();
    s.cosmos.stops[0].lines[0] = line;
    expect(validateDocent(s, manifest)).toContainEqual(expect.stringContaining(reason));
  });
  it.each(['intro', 'outro'])('%s 의 빈 문장과 긴 문장은 오류다', (key) => {
    for (const [bad, reason] of [['', '비어 있습니다'], ['가'.repeat(91), '넘습니다']]) {
      const s = good();
      s.atelier[key] = [bad];
      expect(validateDocent(s, manifest)).toContainEqual(expect.stringContaining(`atelier › ${key}`));
      expect(validateDocent(s, manifest)).toContainEqual(expect.stringContaining(reason));
    }
  });
  it('intro 와 outro 는 한 문장 이상이어야 한다', () => {
    for (const key of ['intro', 'outro']) {
      const s = good();
      s.archive[key] = [];
      expect(validateDocent(s, manifest)).toContainEqual(expect.stringContaining(`archive › ${key}: 문장이 한 개 이상`));
    }
  });
  it('정류장이 3점이거나 15점이면 오류다', () => {
    const s = good();
    s.cosmos.stops.pop();
    expect(validateDocent(s, manifest)).toContainEqual(expect.stringContaining('정류장은 4~14점이어야 합니다 (3점)'));
    const t = good();
    t.cosmos.stops = Array.from({ length: 15 }, (_, i) => ({ id: `cosmos-${i}`, lines: ['가.'] }));
    expect(validateDocent(t, manifest)).toContainEqual(expect.stringContaining('정류장은 4~14점이어야 합니다 (15점)'));
  });
  it('description 이 문자열이 아니어도 예외 없이 처리한다', () => {
    const m = manifest.map((a) => (a.id === 'cosmos-0' ? { ...a, description: undefined as unknown as string, facts: [] } : a));
    expect(validateDocent(good(), m)).toContainEqual(expect.stringContaining('cosmos-0: 설명도 facts 도 없는'));
  });
  it('예상 시간이 300초를 넘으면 오류다', () => {
    const s = good();
    s.cosmos.stops[0].lines = Array.from({ length: 40 }, () => '가'.repeat(80));
    expect(validateDocent(s, manifest)).toContainEqual(expect.stringContaining('초'));
  });
});

describe('validateDocent: 회화관', () => {
  const paintings = [0, 1, 2, 3, 4, 5].map((n) => ({
    id: `p-${n}`,
    place: n === 5 ? 'g1' : `m${n + 1}`,
    description: n === 4 ? '' : '출처의 설명',
    facts: n === 4 ? [] : ([['재료', 'oil on canvas']] as [string, string][]),
  }));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const withSalon = (): any => ({
    ...good(),
    salon: { intro: ['시작합니다.'], stops: [0, 1, 2, 3].map((n) => ({ id: `p-${n}`, lines: ['한 문장입니다.'] })), outro: ['마칩니다.'] },
  });

  it('회화관 코스가 그림 목록의 회화관 그림만 가리키면 오류가 없다', () => expect(validateDocent(withSalon(), manifest, paintings)).toEqual([]));
  it('그림 목록을 주지 않으면 회화관은 보지 않는다 (그림을 모으지 않은 저장소)', () => {
    expect(validateDocent(good(), manifest)).toEqual([]);
  });
  it('그림 목록이 있으면 회화관 코스가 있어야 한다', () => {
    expect(validateDocent(good(), manifest, paintings)).toContainEqual(expect.stringContaining('salon: 코스가 없습니다'));
  });
  it('그림 목록에 없는 그림은 오류다', () => {
    const s = withSalon();
    s.salon.stops[0].id = 'cosmos-0';
    expect(validateDocent(s, manifest, paintings)).toContainEqual(expect.stringContaining('그림 목록에 없는 그림입니다'));
  });
  it('거리나 작은 갤러리에 걸린 그림은 오류다', () => {
    const s = withSalon();
    s.salon.stops[0].id = 'p-5';
    expect(validateDocent(s, manifest, paintings)).toContainEqual(expect.stringContaining('회화관에 걸린 그림이 아닙니다'));
  });
  it('설명도 facts 도 없는 그림은 오류다', () => {
    const s = withSalon();
    s.salon.stops[0].id = 'p-4';
    expect(validateDocent(s, manifest, paintings)).toContainEqual(expect.stringContaining('설명도 facts 도 없는 그림입니다'));
  });
  it('유물 박물관의 정류장에 그림을 넣으면 오류다', () => {
    const s = withSalon();
    s.cosmos.stops[0].id = 'p-0';
    expect(validateDocent(s, manifest, paintings)).toContainEqual(expect.stringContaining('매니페스트에 없는 유물입니다'));
  });
});

describe('읽는 시간', () => {
  it('lineSeconds 는 속도에 반비례하고 1.2초보다 짧지 않다', () => {
    expect(lineSeconds('가'.repeat(65))).toBeCloseTo(10);
    expect(lineSeconds('가'.repeat(65), 1.25)).toBeCloseTo(8);
    expect(lineSeconds('네.')).toBe(1.2);
  });
  it('courseSeconds 와 courseMinutes', () => {
    const c = good().cosmos;
    expect(courseSeconds(c)).toBeGreaterThan(4 * 7);
    expect(courseMinutes(c)).toBeGreaterThanOrEqual(1);
  });
});

describe('실제 대본', () => {
  it('실제 대본 파일이 실제 매니페스트로 통과한다', () => {
    expect(validateDocent(scriptJson, manifestJson as unknown as Artifact[])).toEqual([]);
  });
  it('실제 대본의 회화관 코스가 실제 그림 목록으로 통과한다', () => {
    expect(validateDocent(scriptJson, manifestJson as unknown as Artifact[], paintingsJson as unknown as DocentPainting[])).toEqual([]);
  });
});
