// 도슨트 투어의 진행 순서: 여는 말 → 정류장(이동, 해설, 쉼)들 → 맺음말. DOM·three.js 없이 드라이버만 부른다.
import { LINE_GAP, STOP_PAUSE, type DocentCourse } from './script';

export type TourPhase = 'idle' | 'moving' | 'speaking' | 'paused' | 'done';
export interface TourState {
  phase: TourPhase;
  /** 0 = 여는 말, 1..N = 정류장, N+1 = 맺음말 */
  step: number;
  line: number;
  /** 지금 문장(자막). 이동 중이면 '' */
  text: string;
  /** 지금 정류장의 유물. 여는 말은 null, 맺음말은 마지막 정류장의 유물 */
  artifactId: string | null;
  /** 1..N (여는 말은 1, 맺음말은 N) */
  stopNumber: number;
  stopCount: number;
}
export interface TourDriver {
  /** 유물의 관람 자리로 간다. 끝나면 resolve. 자리를 못 찾으면 false */
  move(artifactId: string): Promise<boolean>;
  /** 문장을 읽는다. 끝나면 resolve */
  speak(text: string): Promise<void>;
  wait(seconds: number): Promise<void>;
  /** 진행 중인 이동·말하기·기다림을 바로 끊는다 */
  cancel(): void;
}
export interface Tour {
  readonly state: TourState;
  /** 어느 상태에서든 처음부터 */
  start(): void;
  /** moving/speaking 에서만 동작 */
  pause(): void;
  /** paused 에서만 동작 */
  resume(): void;
  toggle(): void;
  next(): void;
  prev(): void;
  /** 어느 상태에서든 done 으로 */
  end(): void;
}

export function createTour(course: DocentCourse, driver: TourDriver, onChange: (state: TourState) => void): Tour {
  const count = course.stops.length;
  const outroStep = count + 1;
  let generation = 0;
  let state: TourState = {
    phase: 'idle',
    step: 0,
    line: 0,
    text: '',
    artifactId: null,
    stopNumber: 1,
    stopCount: count,
  };

  const set = (patch: Partial<TourState>): void => {
    state = { ...state, ...patch };
    onChange({ ...state });
  };

  /** 정류장 번호(1..N)와 유물을 단계에서 구한다 */
  const place = (step: number): Pick<TourState, 'stopNumber' | 'artifactId'> => {
    if (count === 0) return { stopNumber: 0, artifactId: null };
    if (step === 0) return { stopNumber: 1, artifactId: null };
    const n = Math.min(step, count);
    return { stopNumber: n, artifactId: course.stops[n - 1].id };
  };

  const linesOf = (step: number): string[] =>
    step === 0 ? course.intro : step === outroStep ? course.outro : course.stops[step - 1].lines;

  /** 드라이버가 거절하거나 던져도 루프가 깨지지 않게 한다. move 는 실패(false), speak·wait 는 끝난 것으로 본다. */
  const safeMove = async (id: string): Promise<boolean> => {
    try {
      return await driver.move(id);
    } catch {
      return false;
    }
  };
  const safeDone = async (job: () => Promise<void>): Promise<void> => {
    try {
      await job();
    } catch {
      // 끝난 것으로 본다
    }
  };

  /** 지금 step·line 부터 끝까지 진행한다. 매 await·set 뒤 세대가 바뀌었으면 아무것도 바꾸지 않고 물러난다. */
  async function run(gen: number): Promise<void> {
    while (state.step <= outroStep) {
      if (gen !== generation) return;
      const step = state.step;
      const isStop = step >= 1 && step <= count;
      if (isStop) {
        set({ phase: 'moving', text: '', ...place(step) });
        if (gen !== generation) return; // onChange 안에서 pause·end 를 불렀을 수 있다
        const ok = await safeMove(course.stops[step - 1].id);
        if (gen !== generation) return;
        if (!ok) {
          set({ step: step + 1, line: 0, ...place(step + 1) });
          continue;
        }
      }
      const lines = linesOf(step);
      for (let i = state.line; i < lines.length; i++) {
        set({ phase: 'speaking', line: i, text: lines[i], ...place(step) });
        if (gen !== generation) return;
        await safeDone(() => driver.speak(lines[i]));
        if (gen !== generation) return;
        if (i < lines.length - 1) {
          await safeDone(() => driver.wait(LINE_GAP));
          if (gen !== generation) return;
        }
      }
      if (isStop) {
        await safeDone(() => driver.wait(STOP_PAUSE));
        if (gen !== generation) return;
      }
      if (step === outroStep) break;
      // 다음 단계로. 이동 중에는 text 가 비어야 하므로 여기서는 자리 정보만 갱신한다.
      state = { ...state, step: step + 1, line: 0, ...place(step + 1) };
    }
    if (gen !== generation) return;
    set({ phase: 'done', text: '' });
  }

  const active = (): boolean => state.phase === 'moving' || state.phase === 'speaking';

  /** 세대를 바꾸고 진행 중인 단계를 끊은 뒤 step·line 에서부터 다시 진행한다 */
  const go = (step: number, line = 0): void => {
    const gen = ++generation;
    if (active()) driver.cancel();
    state = { ...state, step, line, ...place(step) };
    void run(gen);
  };

  const tour: Tour = {
    get state() {
      return { ...state };
    },
    start() {
      go(0);
    },
    pause() {
      if (!active()) return;
      generation++;
      driver.cancel();
      set({ phase: 'paused' });
    },
    resume() {
      if (state.phase !== 'paused') return;
      // 문장 사이 쉼에서 멈췄어도 line 은 방금 읽은 문장이라, 이어 보면 그 문장을 다시 읽는다.
      go(state.step, state.line);
    },
    toggle() {
      if (state.phase === 'paused') tour.resume();
      else tour.pause();
    },
    next() {
      if (state.phase === 'idle' || state.phase === 'done') return;
      if (state.step >= outroStep) tour.end();
      else go(state.step + 1);
    },
    prev() {
      if (state.phase === 'idle' || state.phase === 'done') return;
      go(state.step <= 1 ? state.step : state.step - 1);
    },
    end() {
      if (state.phase === 'done') return;
      generation++;
      if (active()) driver.cancel();
      set({ phase: 'done', text: '' });
    },
  };
  return tour;
}
