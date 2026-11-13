import { describe, expect, it } from 'vitest';
import { createGate, jumpStands, loadFollowing, type Gate } from './artStreetGate';

type Progress = (done: number, total: number) => void;
/** 바깥에서 끝내는 받기 */
function loader() {
  const calls: { onProgress: Progress; resolve: () => void; reject: (error: Error) => void }[] = [];
  const load = (onProgress: Progress) => new Promise<void>((resolve, reject) => calls.push({ onProgress, resolve, reject }));
  return { calls, load };
}

describe('예술의 거리 받기', () => {
  it('want 를 여러 번 불러도 한 번만 받는다', async () => {
    const { calls, load } = loader();
    const gate = createGate(load, () => {});
    expect(gate.state).toBe('idle');
    gate.want();
    gate.want();
    expect(gate.state).toBe('loading');
    calls[0].resolve();
    expect(await gate.whenReady()).toBe(true);
    gate.want();
    expect(calls.length).toBe(1);
  });

  it('받는 동안 진행률이 0→1 로 오르고 끝나면 ready', async () => {
    const { calls, load } = loader();
    const seen: [string, number][] = [];
    const gate = createGate(load, (one: Gate) => seen.push([one.state, one.progress]));
    gate.want();
    expect(gate.progress).toBe(0);
    calls[0].onProgress(1, 4);
    expect(gate.progress).toBe(0.25);
    calls[0].onProgress(4, 4);
    calls[0].resolve();
    await gate.whenReady();
    expect(gate.state).toBe('ready');
    expect(gate.progress).toBe(1);
    expect(seen).toEqual([['loading', 0], ['loading', 0.25], ['loading', 1], ['ready', 1]]);
  });

  it('실패하면 failed 가 되고 whenReady 는 false, 다시 want 하면 다시 받는다', async () => {
    const { calls, load } = loader();
    const gate = createGate(load, () => {});
    gate.want();
    calls[0].onProgress(2, 4);
    calls[0].reject(new Error('끊김'));
    expect(await gate.whenReady()).toBe(false);
    expect(gate.state).toBe('failed');
    gate.want();
    expect(calls.length).toBe(2);
    expect([gate.state, gate.progress]).toEqual(['loading', 0]);
    calls[1].resolve();
    expect(await gate.whenReady()).toBe(true);
    expect(gate.state).toBe('ready');
  });

  it('아직 받기를 시작하지 않았으면 whenReady 는 false', async () => {
    const gate = createGate(loader().load, () => {});
    expect(await gate.whenReady()).toBe(false);
  });

  it('진행률은 뒤로 가지 않고 1 을 넘지 않는다', () => {
    const { calls, load } = loader();
    const gate = createGate(load, () => {});
    gate.want();
    calls[0].onProgress(3, 4);
    calls[0].onProgress(1, 4);
    expect(gate.progress).toBe(0.75);
    calls[0].onProgress(9, 4);
    expect(gate.progress).toBe(1);
    calls[0].onProgress(1, 0);
    expect(gate.progress).toBe(1);
  });
});

describe('받는 동안 바뀐 품질 따라가기', () => {
  it('받는 동안 품질이 바뀌면 받은 뒤 그 품질로 맞춘다', async () => {
    let now = 'medium';
    const applied: string[] = [];
    let finish = (): void => {};
    const job = loadFollowing(
      () => now,
      (quality) => new Promise<{ quality: string }>((resolve) => (finish = () => resolve({ quality }))),
      async (_view, quality) => void applied.push(quality),
    );
    now = 'low';
    finish();
    expect(await job).toEqual({ quality: 'medium' });
    expect(applied).toEqual(['low']);
  });
  it('품질이 그대로면 다시 맞추지 않는다', async () => {
    const applied: string[] = [];
    await loadFollowing(() => 'high', async (quality) => ({ quality }), async (_view, quality) => void applied.push(quality));
    expect(applied).toEqual([]);
  });
});

describe('받은 뒤에 거리로 옮길지', () => {
  const calm = { place: null, inspecting: false, menuOpen: false, touring: false };
  it('누른 뒤 아무것도 하지 않았으면 옮긴다', () => {
    expect(jumpStands(calm, calm)).toBe(true);
    expect(jumpStands({ ...calm, place: 'cosmos' }, { ...calm, place: 'cosmos' })).toBe(true);
  });
  it('그사이 박물관에 들어갔거나 나왔으면 옮기지 않는다', () => {
    expect(jumpStands(calm, { ...calm, place: 'cosmos' })).toBe(false);
    expect(jumpStands({ ...calm, place: 'cosmos' }, calm)).toBe(false);
  });
  it('그사이 유물을 살펴보거나 메뉴를 열었거나 해설을 듣기 시작했으면 옮기지 않는다', () => {
    expect(jumpStands(calm, { ...calm, inspecting: true })).toBe(false);
    expect(jumpStands(calm, { ...calm, menuOpen: true })).toBe(false);
    expect(jumpStands(calm, { ...calm, touring: true })).toBe(false);
  });
  it('해설을 듣다가 누른 것이면 해설 중이어도 옮긴다', () => {
    const touring = { ...calm, place: 'cosmos', touring: true };
    expect(jumpStands(touring, touring)).toBe(true);
  });
});
