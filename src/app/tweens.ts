// 한 프레임씩 진행하는 움직임 (문 열림, 걸어 들어가기, 도슨트의 다가가기)

export interface Tweens {
  /** seconds 동안 프레임마다 step(0..1)을 부른다. 다 끝나면 풀린다 */
  tween(seconds: number, step: (k: number) => void): Promise<void>;
  /** 그 step 의 움직임을 다음 프레임에 끝낸다 (step 이 1 로 한 번 더 불린다) */
  finish(step: (k: number) => void): void;
  /** 프레임마다 dt 초만큼 나아간다 */
  update(dt: number): void;
}

export const ease = (k: number) => k * k * (3 - 2 * k);

export const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

export function createTweens(): Tweens {
  const tweens: { time: number; duration: number; step: (k: number) => void; done: () => void }[] = [];
  const tween = (seconds: number, step: (k: number) => void) =>
    new Promise<void>((done) => {
      tweens.push({ time: 0, duration: seconds, step, done });
    });
  return {
    tween,
    finish(step) {
      const one = tweens.find((each) => each.step === step);
      if (one) one.time = one.duration;
    },
    update(dt) {
      for (let i = tweens.length - 1; i >= 0; i--) {
        const one = tweens[i];
        one.time += dt;
        const k = Math.min(1, one.time / one.duration);
        one.step(k);
        if (k >= 1) {
          tweens.splice(i, 1);
          one.done();
        }
      }
    },
  };
}
