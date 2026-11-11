import { describe, expect, it } from 'vitest';
import { LINE_GAP, STOP_PAUSE, type DocentCourse } from './script';
import { createTour, type TourDriver, type TourState } from './tour';

const course: DocentCourse = {
  intro: ['여는 말'],
  stops: [
    { id: 'a', lines: ['a1', 'a2'] },
    { id: 'b', lines: ['b1'] },
  ],
  outro: ['맺음말'],
};

/** 손으로 풀어 주는 가짜 드라이버. cancel 해도 대기 중인 Promise 는 그대로 두어 늦게 끝나는 경우를 흉내 낸다. */
function setup(c: DocentCourse = course) {
  const calls: string[] = [];
  const pending: ((value?: boolean) => void)[] = [];
  const rejects: (() => void)[] = [];
  const hold = <T>(label: string, fallback: T) =>
    new Promise<T>((resolve, reject) => {
      calls.push(label);
      pending.push((value) => resolve((value ?? fallback) as T));
      rejects.push(() => reject(new Error('boom')));
    });
  const driver: TourDriver = {
    move: (id) => hold(`move:${id}`, true),
    speak: (text) => hold<void>(`speak:${text}`, undefined),
    wait: (s) => hold<void>(`wait:${s}`, undefined),
    cancel: () => {
      calls.push('cancel');
    },
  };
  const changes: TourState[] = [];
  const tour = createTour(c, driver, (s) => changes.push(s));
  /** 가장 먼저 걸린 대기를 푼다 */
  const settle = async (value?: boolean) => {
    rejects.shift();
    pending.shift()?.(value);
    await new Promise((r) => setTimeout(r, 0));
  };
  const settleAll = async (n: number) => {
    for (let i = 0; i < n; i++) await settle();
  };
  /** 가장 먼저 걸린 대기를 거절로 끝낸다 */
  const rejectNext = () => {
    pending.shift();
    rejects.shift()?.();
  };
  return { tour, calls, settle, settleAll, changes, pending, rejectNext };
}

describe('createTour', () => {
  it('여는 말, 정류장, 맺음말 순서로 진행하고 done 으로 끝난다', async () => {
    const { tour, calls, settleAll } = setup();
    tour.start();
    await settleAll(20);
    expect(calls).toEqual([
      'speak:여는 말',
      'move:a',
      'speak:a1',
      `wait:${LINE_GAP}`,
      'speak:a2',
      `wait:${STOP_PAUSE}`,
      'move:b',
      'speak:b1',
      `wait:${STOP_PAUSE}`,
      'speak:맺음말',
    ]);
    expect(tour.state.phase).toBe('done');
    expect(tour.state.text).toBe('');
  });

  it('이동 중에는 text 가 비고 phase 가 moving 이다', async () => {
    const { tour, settle } = setup();
    tour.start();
    expect(tour.state.phase).toBe('speaking');
    expect(tour.state.text).toBe('여는 말');
    await settle();
    expect(tour.state.phase).toBe('moving');
    expect(tour.state.text).toBe('');
    expect(tour.state.artifactId).toBe('a');
    await settle();
    expect(tour.state.phase).toBe('speaking');
    expect(tour.state.text).toBe('a1');
  });

  it('stopNumber 는 여는 말 1, 정류장 1..N, 맺음말 N 이다', async () => {
    const { tour, settle } = setup();
    tour.start();
    expect(tour.state).toMatchObject({ step: 0, stopNumber: 1, stopCount: 2, artifactId: null });
    await settle(); // 여는 말 끝
    expect(tour.state).toMatchObject({ step: 1, stopNumber: 1, artifactId: 'a' });
    await settle(); // move a
    await settle(); // a1
    await settle(); // gap
    await settle(); // a2
    await settle(); // pause
    expect(tour.state).toMatchObject({ step: 2, stopNumber: 2, artifactId: 'b' });
    await settle(); // move b
    await settle(); // b1
    await settle(); // pause
    expect(tour.state).toMatchObject({ step: 3, stopNumber: 2, artifactId: 'b', text: '맺음말' });
  });

  it('pause 는 cancel 을 부르고, 그 뒤 풀린 speak 는 진행시키지 않는다', async () => {
    const { tour, calls, settle } = setup();
    tour.start();
    await settle();
    await settle(); // move a -> speak a1
    tour.pause();
    expect(calls.at(-1)).toBe('cancel');
    expect(tour.state).toMatchObject({ phase: 'paused', step: 1, line: 0 });
    const before = calls.length;
    await settle(); // 늦게 끝난 a1
    expect(calls.length).toBe(before);
    expect(tour.state.phase).toBe('paused');
  });

  it('resume 은 그 정류장으로 다시 이동한 뒤 끊긴 문장부터 읽는다', async () => {
    const { tour, calls, settle } = setup();
    tour.start();
    await settle(); // 여는 말
    await settle(); // move a
    await settle(); // a1
    await settle(); // gap -> speak a2
    expect(tour.state.line).toBe(1);
    tour.pause();
    calls.length = 0;
    tour.resume();
    expect(calls).toEqual(['move:a']);
    await settle(); // 이전 세대의 늦은 a2 는 무시
    await settle(); // 새 move a
    expect(calls).toEqual(['move:a', 'speak:a2']);
    expect(tour.state).toMatchObject({ phase: 'speaking', line: 1, text: 'a2' });
  });

  it('멈춘 채 next 를 누르면 다음 정류장으로 가서 진행한다', async () => {
    const { tour, calls, settle } = setup();
    tour.start();
    await settle();
    await settle(); // speak a1
    tour.pause();
    calls.length = 0;
    tour.next();
    expect(calls).toContain('move:b');
    expect(tour.state).toMatchObject({ phase: 'moving', step: 2, artifactId: 'b' });
  });

  it('첫 정류장에서 prev 는 그 정류장을 처음부터 다시 한다', async () => {
    const { tour, calls, settle } = setup();
    tour.start();
    await settle();
    await settle();
    await settle(); // a1 끝, gap
    await settle(); // speak a2
    calls.length = 0;
    tour.prev();
    expect(calls).toEqual(['cancel', 'move:a']);
    expect(tour.state).toMatchObject({ step: 1, line: 0 });
  });

  it('두 번째 정류장에서 prev 는 첫 정류장으로, 여는 말에서는 여는 말을 다시 한다', () => {
    const { tour, calls } = setup();
    tour.start();
    calls.length = 0;
    tour.prev();
    expect(calls).toEqual(['cancel', 'speak:여는 말']);
    tour.next();
    tour.next();
    expect(tour.state.step).toBe(2);
    tour.prev();
    expect(tour.state.step).toBe(1);
  });

  it('이동 중에 next 를 두 번 누르면 마지막 것만 진행된다', async () => {
    const { tour, calls, settle } = setup();
    tour.start();
    await settle(); // move a 시작
    tour.next(); // -> b
    tour.next(); // -> 맺음말
    expect(tour.state.step).toBe(3);
    calls.length = 0;
    await settle();
    await settle(); // 이전 세대들(move a, move b)
    expect(calls).toEqual([]);
    expect(tour.state).toMatchObject({ phase: 'speaking', text: '맺음말' });
  });

  it('맺음말에서 next 는 done 이다', () => {
    const { tour } = setup();
    tour.start();
    tour.next();
    tour.next();
    tour.next();
    expect(tour.state.step).toBe(3);
    tour.next();
    expect(tour.state.phase).toBe('done');
  });

  it('move 가 false 인 정류장은 건너뛴다', async () => {
    const { tour, calls, settle } = setup();
    tour.start();
    await settle(); // 여는 말
    await settle(false); // move a 실패
    expect(calls.at(-1)).toBe('move:b');
    expect(calls).not.toContain('speak:a1');
  });

  it('모든 정류장이 건너뛰어지면 맺음말로 간다', async () => {
    const { tour, settle } = setup();
    tour.start();
    await settle();
    await settle(false);
    await settle(false);
    expect(tour.state).toMatchObject({ step: 3, text: '맺음말', phase: 'speaking' });
  });

  it('end 뒤에 풀린 단계는 상태를 바꾸지 않는다', async () => {
    const { tour, calls, settle, changes } = setup();
    tour.start();
    await settle();
    tour.end();
    expect(tour.state.phase).toBe('done');
    const n = changes.length;
    const c = calls.length;
    await settle();
    expect(changes.length).toBe(n);
    expect(calls.length).toBe(c);
    expect(tour.state.phase).toBe('done');
  });

  it('done 에서 next/prev/pause/resume 은 아무 일도 하지 않는다', () => {
    const { tour, calls, changes } = setup();
    tour.start();
    tour.end();
    const n = changes.length;
    const c = calls.length;
    tour.next();
    tour.prev();
    tour.pause();
    tour.resume();
    tour.toggle();
    expect(changes.length).toBe(n);
    expect(calls.length).toBe(c);
    expect(tour.state.phase).toBe('done');
  });

  it('idle 에서 next/prev/pause/resume 은 아무 일도 하지 않는다', () => {
    const { tour, calls } = setup();
    tour.next();
    tour.prev();
    tour.pause();
    tour.resume();
    expect(calls).toEqual([]);
    expect(tour.state.phase).toBe('idle');
  });

  it('start 는 done 뒤에도 처음부터 다시 한다', () => {
    const { tour, calls } = setup();
    tour.start();
    tour.end();
    calls.length = 0;
    tour.start();
    expect(calls).toContain('speak:여는 말');
    expect(tour.state).toMatchObject({ phase: 'speaking', step: 0, line: 0 });
  });

  it('toggle 은 진행 중이면 멈추고, 멈춘 상태면 다시 한다', () => {
    const { tour } = setup();
    tour.start();
    tour.toggle();
    expect(tour.state.phase).toBe('paused');
    tour.toggle();
    expect(tour.state.phase).toBe('speaking');
  });

  it('move 가 거절되면 그 정류장을 건너뛰고 이어 간다', async () => {
    const { tour, calls, settle, rejectNext } = setup();
    tour.start();
    await settle(); // 여는 말
    rejectNext();
    await new Promise((r) => setTimeout(r, 0));
    expect(calls.at(-1)).toBe('move:b');
    expect(tour.state).toMatchObject({ phase: 'moving', step: 2 });
  });

  it('speak 가 거절되면 끝난 것으로 보고 이어 간다', async () => {
    const { tour, calls, rejectNext } = setup();
    tour.start();
    rejectNext(); // 여는 말
    await new Promise((r) => setTimeout(r, 0));
    expect(calls.at(-1)).toBe('move:a');
  });

  it('onChange 안에서 pause 를 불러도 낡은 루프는 드라이버 일을 더 시작하지 않는다', () => {
    const calls: string[] = [];
    const driver: TourDriver = {
      move: (id) => {
        calls.push(`move:${id}`);
        return new Promise(() => {});
      },
      speak: (t) => {
        calls.push(`speak:${t}`);
        return new Promise(() => {});
      },
      wait: () => new Promise(() => {}),
      cancel: () => {},
    };
    const t: { tour?: ReturnType<typeof createTour> } = {};
    t.tour = createTour(course, driver, (s) => {
      if (s.phase === 'speaking') t.tour?.pause();
    });
    t.tour.start();
    expect(calls).toEqual([]);
    expect(t.tour.state.phase).toBe('paused');
  });

  it('문장 사이 쉼에서 next 를 눌러도 낡은 루프는 진행하지 않는다', async () => {
    const { tour, calls, settle } = setup();
    tour.start();
    await settle(); // 여는 말
    await settle(); // move a
    await settle(); // a1 -> wait 걸림
    expect(calls.at(-1)).toBe(`wait:${LINE_GAP}`);
    tour.next(); // move b
    calls.length = 0;
    await settle(); // 낡은 wait
    expect(calls).toEqual([]);
    expect(tour.state).toMatchObject({ phase: 'moving', step: 2 });
  });

  it('정류장 사이 쉼에서 pause 해도 낡은 루프는 진행하지 않는다', async () => {
    const { tour, calls, settle } = setup();
    tour.start();
    await settle();
    await settle();
    await settle();
    await settle();
    await settle(); // a2 -> wait STOP_PAUSE 걸림
    expect(calls.at(-1)).toBe(`wait:${STOP_PAUSE}`);
    tour.pause();
    calls.length = 0;
    await settle();
    expect(calls).toEqual([]);
    expect(tour.state).toMatchObject({ phase: 'paused', step: 1 });
  });

  it('이미 done 이면 end 는 onChange 를 다시 부르지 않는다', () => {
    const { tour, changes } = setup();
    tour.start();
    tour.end();
    const n = changes.length;
    tour.end();
    expect(changes.length).toBe(n);
  });
});
