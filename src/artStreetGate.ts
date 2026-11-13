// 예술의 거리를 받는 상태: 가까이 왔을 때 한 번만 받고, 실패하면 다시 받을 수 있게 한다 (순수 계산, 화면을 모른다).
export type GateState = 'idle' | 'loading' | 'ready' | 'failed';
export interface Gate {
  readonly state: GateState;
  /** 0~1 */
  readonly progress: number;
  /** 가까이 왔거나 안내 바에서 눌렀다. idle·failed 일 때만 받기를 시작한다 */
  want(): void;
  /** 지금 받는 것이 끝나면 받았는지를 알린다. 받기를 시작하지 않았으면 false */
  whenReady(): Promise<boolean>;
}

export function createGate(load: (onProgress: (done: number, total: number) => void) => Promise<void>, onChange: (gate: Gate) => void): Gate {
  let state: GateState = 'idle';
  let progress = 0;
  let pending: Promise<boolean> = Promise.resolve(false);
  const gate: Gate = {
    get state() {
      return state;
    },
    get progress() {
      return progress;
    },
    want() {
      if (state !== 'idle' && state !== 'failed') return;
      state = 'loading';
      progress = 0;
      onChange(gate);
      const report = (done: number, total: number) => {
        // 진행률은 뒤로 가지 않는다 (파일이 끝나는 순서가 섞여도 띠가 줄어들지 않게).
        const next = total > 0 ? Math.min(1, done / total) : progress;
        if (state !== 'loading' || next <= progress) return;
        progress = next;
        onChange(gate);
      };
      // 받기는 바로 시작한다. load 가 그 자리에서 던져도 실패로 다룬다.
      let started: Promise<void>;
      try {
        started = load(report);
      } catch (error) {
        started = Promise.reject(error);
      }
      pending = started.then(
        () => {
          state = 'ready';
          progress = 1;
          onChange(gate);
          return true;
        },
        (error) => {
          console.warn('예술의 거리를 받지 못했습니다.', error);
          state = 'failed';
          onChange(gate);
          return false;
        },
      );
    },
    whenReady: () => pending,
  };
  return gate;
}

/** 받기 시작할 때의 품질로 받고, 받는 사이에 품질이 바뀌었으면 받은 뒤에 그 품질로 맞춘다. */
export async function loadFollowing<Q, V>(current: () => Q, load: (quality: Q) => Promise<V>, apply: (view: V, quality: Q) => Promise<void>): Promise<V> {
  const started = current();
  const view = await load(started);
  const now = current();
  if (now !== started) await apply(view, now);
  return view;
}

/** 안내 바에서 누른 뒤 받기를 기다리는 사이에 방문자가 다른 일을 시작했는지 본다 */
export interface JumpScene {
  /** 들어가 있는 박물관의 id. 바깥이면 null */
  place: string | null;
  inspecting: boolean;
  menuOpen: boolean;
  touring: boolean;
}
/** 받은 뒤에도 거리로 옮겨도 되는가: 누를 때와 같은 곳에 있고, 그 뒤로 살펴보기·메뉴·해설을 새로 시작하지 않았을 때만. */
export const jumpStands = (pressed: JumpScene, now: JumpScene): boolean =>
  now.place === pressed.place &&
  !(now.inspecting && !pressed.inspecting) &&
  !(now.menuOpen && !pressed.menuOpen) &&
  !(now.touring && !pressed.touring);
