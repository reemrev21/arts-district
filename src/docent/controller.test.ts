// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExhibitInfo } from '../data/catalog';
import type { MuseumId } from '../data/museums';
import type { Slot } from '../world/plan';
import type { Box, Rect } from '../world/types';
import { ARRIVE, WALK_LIMIT, WALK_TIMEOUT, createDocent, type DocentHost } from './controller';
import type { DocentCourse, DocentScript } from './script';
import type { Narrator } from './speech';
import { loadDocentPrefs } from './store';
import { WAITING_NOTE } from './ui';
import { viewSpot, type ModelBounds, type ViewSpot } from './view';

const course: DocentCourse = {
  intro: ['어서 오세요.'],
  stops: [
    { id: 'a', lines: ['a 첫 문장', 'a 둘째 문장'] },
    { id: 'b', lines: ['b 문장'] },
  ],
  outro: ['마칩니다.'],
};
const script = { cosmos: course, natura: course, atelier: course, archive: course, heritage: course } as DocentScript;

/** 말하기는 1초가 걸린다 */
const SPEAK_MS = 1000;
const FOV = 60;
const ASPECT = 1.5;

const slot = (id: string, roomId: string, x: number, z: number): Slot => ({
  artifactId: id,
  roomId,
  display: 'pedestal',
  position: [x, 0, z],
  facing: [0, 1],
  stand: [0.6, 0.6, 0.9],
  size: 1,
});
const info = (id: string) =>
  ({
    id,
    title: `Title ${id}`,
    titleLocal: `유물 ${id}`,
    attribution: `출처 ${id}, CC0`,
    sourceUrl: `https://example.org/${id}`,
  }) as ExhibitInfo;

function setup(options: { missingVoice?: boolean; defaultNarrator?: boolean } = {}) {
  const world = {
    museum: 'cosmos' as MuseumId | null,
    room: 'r1',
    busy: false,
    walking: false,
    inspecting: false,
    inspected: null as string | null,
    reduced: false,
    /** 소리 버튼이 켜져 있고 음량이 0 이 아닌지 */
    audible: true,
    pos: { x: 0, y: 0, z: 10 },
    yaw: 0,
    pitch: 0,
    slots: { a: slot('a', 'r1', 0, 0), b: slot('b', 'r2', 30, 0) } as Record<string, Slot | null>,
    /** 불러온 모델의 실제 경계(없으면 아직 불러오는 중) */
    bounds: {} as Record<string, ModelBounds | undefined>,
    /** 방 사각형과 부딪는 것(없으면 거리만으로 잡는다) */
    rooms: {} as Record<string, Rect | undefined>,
    colliders: [] as Box[],
    /** jump 를 손으로 끝내고 싶을 때 */
    holdJump: false,
    releaseJump: [] as (() => void)[],
    /** tween 을 손으로 끝내고 싶을 때 */
    holdTween: false,
    tweenStops: [] as ReturnType<typeof vi.fn>[],
  };
  const host: DocentHost = {
    museum: () => world.museum,
    roomId: () => world.room,
    busy: () => world.busy,
    slotOf: (id) => world.slots[id] ?? null,
    slots: () => Object.values(world.slots).filter((one): one is Slot => !!one),
    roomRect: (id) => world.rooms[id] ?? null,
    colliders: () => world.colliders,
    bounds: (id) => world.bounds[id] ?? null,
    info: (id) => info(id),
    camera: () => ({ fov: FOV, aspect: ASPECT }),
    position: () => ({ ...world.pos }),
    yaw: () => world.yaw,
    pitch: () => world.pitch,
    walkTo: vi.fn((x: number, z: number) => {
      world.walking = Math.hypot(x - world.pos.x, z - world.pos.z) > 0.25;
    }),
    walking: () => world.walking,
    place: vi.fn((x: number, y: number, z: number, yaw: number, pitch: number) => {
      world.pos = { x, y, z };
      world.yaw = yaw;
      world.pitch = pitch;
      world.walking = false;
    }),
    jump: vi.fn((spot: ViewSpot) => {
      const apply = () => {
        world.pos = { x: spot.x, y: spot.y, z: spot.z };
        world.yaw = spot.yaw;
        world.pitch = spot.pitch;
        world.walking = false;
      };
      if (!world.holdJump) {
        apply();
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => world.releaseJump.push(() => (apply(), resolve())));
    }),
    tween: vi.fn((_seconds: number, step: (k: number) => void) => {
      const stop = vi.fn();
      world.tweenStops.push(stop);
      if (!world.holdTween) {
        step(0);
        step(1);
        return { done: Promise.resolve(), stop };
      }
      return { done: new Promise<void>(() => {}), stop };
    }),
    openInspect: vi.fn(),
    closeInspect: vi.fn(() => {
      world.inspecting = false;
    }),
    inspecting: () => world.inspecting,
    inspected: () => (world.inspecting ? world.inspected : null),
    duck: vi.fn(),
    audible: () => world.audible,
    volume: () => 1,
    reducedMotion: () => world.reduced,
    setButton: vi.fn(),
    setQuiet: vi.fn(),
    inviteClosed: vi.fn(),
  };
  const narrator = {
    speak: vi.fn(() => new Promise<void>((resolve) => setTimeout(resolve, SPEAK_MS))),
    cancel: vi.fn(),
    silence: vi.fn(),
    retune: vi.fn(),
    voiced: !options.missingVoice,
    missingVoice: !!options.missingVoice,
  } satisfies Narrator;
  const docent = createDocent(host, script, options.defaultNarrator ? undefined : narrator);
  document.body.append(docent.root);
  const q = <T extends HTMLElement = HTMLElement>(selector: string) => docent.root.querySelector<T>(selector)!;
  const spoken = () => narrator.speak.mock.calls.map((call) => (call as unknown as [string])[0]);
  return { world, host, narrator, docent, q, spoken };
}

const flush = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
/** 조건이 맞을 때까지(길어도 60초) 시간을 흘려보낸다 */
const until = async (met: () => boolean) => {
  for (let i = 0; i < 600 && !met(); i++) await flush(100);
};
const spotOf = (s: Slot) => viewSpot(s, FOV, ASPECT);
const lastCall = (fn: unknown) => (fn as ReturnType<typeof vi.fn>).mock.calls.at(-1);

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  document.body.innerHTML = '';
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('처음 안내', () => {
  it('처음 들어서면 안내를 띄우고, 한 번 답하면 다시 띄우지 않는다', () => {
    const { docent, host, q } = setup();
    docent.entered({ invite: true });
    expect(docent.inviteOpen).toBe(true);
    expect(host.setButton).toHaveBeenLastCalledWith('off');
    expect(q('.docent-invite-body').textContent).toContain('유물 2점');
    q('.docent-solo').click();
    expect(docent.inviteOpen).toBe(false);
    expect(loadDocentPrefs().invited).toBe(true);
    expect(docent.active).toBe(false);

    docent.left();
    docent.entered({ invite: true });
    expect(docent.inviteOpen).toBe(false);
    // 다시 방문해도(새로 만들어도) 저장된 값을 따른다
    const again = setup();
    again.docent.entered({ invite: true });
    expect(again.docent.inviteOpen).toBe(false);
  });

  it('invite 가 false 면(디버그 진입) 안내를 띄우지 않는다', () => {
    const { docent, host } = setup();
    docent.entered({ invite: false });
    expect(docent.inviteOpen).toBe(false);
    expect(host.setButton).toHaveBeenLastCalledWith('off');
  });

  it('함께 보기를 누르면 투어가 시작되고 버튼이 on 이 된다', async () => {
    const { docent, host, q, spoken } = setup();
    docent.entered({ invite: true });
    q('.docent-join').click();
    await flush();
    expect(docent.inviteOpen).toBe(false);
    expect(host.inviteClosed).toHaveBeenCalledTimes(1);
    expect(loadDocentPrefs().invited).toBe(true);
    expect(docent.active).toBe(true);
    expect(docent.state?.phase).toBe('speaking');
    expect(spoken()).toEqual(['어서 오세요.']);
    expect(host.setButton).toHaveBeenLastCalledWith('on');
    expect(host.setQuiet).toHaveBeenLastCalledWith(true);
  });
});

describe('이동', () => {
  it('다른 전시실의 유물로는 jump 로 간다', async () => {
    const { docent, host, world, spoken } = setup();
    world.room = 'r0';
    const spot = spotOf(world.slots.a!);
    docent.start();
    await flush(SPEAK_MS);
    expect(host.walkTo).not.toHaveBeenCalled();
    expect(host.jump).toHaveBeenCalledTimes(1);
    expect(host.jump).toHaveBeenCalledWith({ ...spot, x: spot.from[0], z: spot.from[1] });
    // 그 자리에서 1.6초 동안 다가간 뒤 해설한다
    expect(host.tween).toHaveBeenCalledWith(1.6, expect.any(Function));
    expect(lastCall(host.place)).toEqual([spot.x, spot.y, spot.z, spot.yaw, spot.pitch]);
    expect(docent.state?.phase).toBe('speaking');
    expect(spoken().at(-1)).toBe('a 첫 문장');
  });

  it('모델이 불러와져 있으면(옮겨 가는 사이에 불러와져도) 실제 경계로 관람 자리를 잡는다', async () => {
    const { docent, host, world } = setup();
    world.room = 'r0';
    world.holdJump = true;
    const bounds = { center: [0, 1.1, 0], size: [0.8, 0.3, 1] } as const;
    const plain = spotOf(world.slots.a!);
    const fitted = viewSpot(world.slots.a!, FOV, ASPECT, host.slots(), { bounds });
    expect(fitted.pitch).not.toBeCloseTo(plain.pitch, 3);
    docent.start();
    await flush(SPEAK_MS);
    // 옮겨 갈 때는 아직 경계가 없어 예전 자리 앞으로 간다
    expect(host.jump).toHaveBeenCalledWith({ ...plain, x: plain.from[0], z: plain.from[1] });
    world.bounds.a = bounds;
    world.releaseJump.shift()!();
    await flush();
    expect(lastCall(host.place)).toEqual([fitted.x, fitted.y, fitted.z, fitted.yaw, fitted.pitch]);
  });

  it('관람 자리는 host 가 준 방 사각형과 부딪는 것을 피해 잡는다', async () => {
    const { docent, host, world } = setup();
    world.room = 'r0';
    world.rooms.r1 = [-5, -5, 5, 2];
    world.colliders = [{ min: [-1, 0, 1.6], max: [1, 0.45, 1.9] }];
    const area = { room: world.rooms.r1, colliders: world.colliders };
    const spot = viewSpot(world.slots.a!, FOV, ASPECT, host.slots(), area);
    expect(spot.z).not.toBeCloseTo(spotOf(world.slots.a!).z, 3);
    docent.start();
    await flush(SPEAK_MS);
    expect(host.jump).toHaveBeenCalledWith({ ...spot, x: spot.from[0], z: spot.from[1] });
    expect(lastCall(host.place)).toEqual([spot.x, spot.y, spot.z, spot.yaw, spot.pitch]);
  });

  it('경계 없이 잡은 정류장을 보는 동안 모델이 불러와지면 한 번 다시 잡고, 그 뒤에는 움직이지 않는다', async () => {
    const { docent, host, world } = setup();
    world.room = 'r0';
    const bounds = { center: [0, 1.1, 0], size: [0.8, 0.3, 1] } as const;
    const plain = spotOf(world.slots.a!);
    const fitted = viewSpot(world.slots.a!, FOV, ASPECT, host.slots(), { bounds });
    docent.start();
    await flush(SPEAK_MS);
    expect(lastCall(host.place)).toEqual([plain.x, plain.y, plain.z, plain.yaw, plain.pitch]);
    expect(docent.state?.text).toBe('a 첫 문장');
    const tweens = (host.tween as ReturnType<typeof vi.fn>).mock.calls.length;
    world.bounds.a = bounds;
    await flush(500);
    expect((host.tween as ReturnType<typeof vi.fn>).mock.calls.length).toBe(tweens + 1);
    expect(lastCall(host.place)).toEqual([fitted.x, fitted.y, fitted.z, fitted.yaw, fitted.pitch]);
    await flush(2000);
    expect((host.tween as ReturnType<typeof vi.fn>).mock.calls.length).toBe(tweens + 1);
  });

  it('관람객이 손을 댄 뒤에는 모델이 불러와져도 다시 잡지 않는다', async () => {
    const { docent, host, world } = setup();
    world.room = 'r0';
    docent.start();
    await flush(SPEAK_MS);
    expect(docent.state?.text).toBe('a 첫 문장');
    docent.touched();
    expect(docent.state?.phase).toBe('paused');
    const places = (host.place as ReturnType<typeof vi.fn>).mock.calls.length;
    const tweens = (host.tween as ReturnType<typeof vi.fn>).mock.calls.length;
    world.bounds.a = { center: [0, 1.1, 0], size: [0.8, 0.3, 1] };
    await flush(2000);
    expect((host.place as ReturnType<typeof vi.fn>).mock.calls.length).toBe(places);
    expect((host.tween as ReturnType<typeof vi.fn>).mock.calls.length).toBe(tweens);
  });

  it('같은 전시실이어도 WALK_LIMIT 보다 멀면 jump 로 간다', async () => {
    const { docent, host, world } = setup();
    world.pos = { x: 0, y: 0, z: 3 + WALK_LIMIT + 1 };
    docent.start();
    await flush(SPEAK_MS);
    expect(host.walkTo).not.toHaveBeenCalled();
    expect(host.jump).toHaveBeenCalledTimes(1);
  });

  it('같은 전시실이어도 높이가 0.5m 이상 다르면(다른 층) jump 로 간다', async () => {
    const { docent, host, world } = setup();
    world.pos = { x: 0, y: 4, z: 6 };
    docent.start();
    await flush(SPEAK_MS);
    expect(host.walkTo).not.toHaveBeenCalled();
    expect(host.jump).toHaveBeenCalledTimes(1);
  });

  it('같은 전시실의 가까운 유물로는 walkTo 로 간다', async () => {
    const { docent, host, world, spoken } = setup();
    const spot = spotOf(world.slots.a!);
    docent.start();
    await flush(SPEAK_MS);
    expect(host.walkTo).toHaveBeenCalledWith(spot.from[0], spot.from[1]);
    expect(docent.state?.phase).toBe('moving');
    await flush(500);
    expect(docent.state?.phase).toBe('moving');
    // 걸어서 도착한다
    world.pos = { x: spot.from[0], y: 0, z: spot.from[1] + ARRIVE / 2 };
    await flush(50);
    expect(host.jump).not.toHaveBeenCalled();
    expect(lastCall(host.place)).toEqual([spot.x, spot.y, spot.z, spot.yaw, spot.pitch]);
    expect(docent.state?.phase).toBe('speaking');
    expect(spoken().at(-1)).toBe('a 첫 문장');
  });

  it('host.position 이 place 로 바뀌는 살아 있는 객체여도 다가가기의 출발점은 처음 자리로 고정된다', async () => {
    const { docent, host, world } = setup();
    const spot = spotOf(world.slots.a!);
    // three.js 의 controls.position 처럼 같은 객체를 돌려주고 place 가 그 객체를 고친다
    const live = { x: spot.from[0], y: 0, z: spot.from[1] };
    host.position = () => live;
    vi.mocked(host.place).mockImplementation((x, y, z) => Object.assign(live, { x, y, z }));
    const steps: ((k: number) => void)[] = [];
    vi.mocked(host.tween).mockImplementation((_seconds, step) => {
      steps.push(step);
      return { done: new Promise<void>(() => {}), stop: vi.fn() };
    });
    docent.start();
    await flush(SPEAK_MS);
    expect(steps).toHaveLength(1);
    steps[0](0.5);
    const first = lastCall(host.place);
    steps[0](0.5);
    expect(lastCall(host.place)).toEqual(first);
  });

  it('다가가기는 지금 카메라의 위아래 각도(host.pitch)에서 시작한다', async () => {
    const { docent, host, world } = setup();
    world.pitch = 0.8;
    const spot = spotOf(world.slots.a!);
    docent.start();
    await flush(SPEAK_MS);
    world.pos = { x: spot.from[0], y: 0, z: spot.from[1] };
    const before = (host.place as ReturnType<typeof vi.fn>).mock.calls.length;
    await flush(50);
    const calls = (host.place as ReturnType<typeof vi.fn>).mock.calls.slice(before);
    expect(calls[0][4]).toBeCloseTo(0.8);
    expect(calls.at(-1)![4]).toBe(spot.pitch);
  });

  it('멈춘 동안 관람객이 고개를 들었다 숙이면, 이어서 보기는 그 바뀐 각도에서 다가간다', async () => {
    const { docent, host, world } = setup();
    const spot = spotOf(world.slots.a!);
    docent.start();
    await flush(SPEAK_MS);
    expect(docent.state?.phase).toBe('moving');
    docent.touched();
    // 관람객이 둘러본다
    world.pitch = -0.4;
    docent.press();
    await flush();
    world.pos = { x: spot.from[0], y: 0, z: spot.from[1] };
    const before = (host.place as ReturnType<typeof vi.fn>).mock.calls.length;
    await flush(50);
    const calls = (host.place as ReturnType<typeof vi.fn>).mock.calls.slice(before);
    expect(host.jump).not.toHaveBeenCalled();
    expect(calls[0][4]).toBeCloseTo(-0.4);
    expect(calls.at(-1)![4]).toBe(spot.pitch);
  });

  it('걷다가 WALK_TIMEOUT 안에 도착하지 못하면 jump 로 옮기고 해설을 시작한다', async () => {
    const { docent, host, world, spoken } = setup();
    const spot = spotOf(world.slots.a!);
    docent.start();
    await flush(SPEAK_MS);
    expect(host.walkTo).toHaveBeenCalledTimes(1);
    // 벽에 걸려 제자리걸음: 걷기는 계속되지만 가까워지지 않는다
    await flush(WALK_TIMEOUT * 1000 - 200);
    expect(host.jump).not.toHaveBeenCalled();
    expect(docent.state?.phase).toBe('moving');
    await flush(400);
    expect(host.jump).toHaveBeenCalledWith({ ...spot, x: spot.from[0], z: spot.from[1] });
    expect(docent.state?.phase).toBe('speaking');
    expect(spoken().at(-1)).toBe('a 첫 문장');
  });

  it('걷기가 도착 전에 끝나 버리면(막힘) 기다리지 않고 jump 로 옮긴다', async () => {
    const { docent, host, world } = setup();
    docent.start();
    await flush(SPEAK_MS);
    world.walking = false;
    await flush(50);
    expect(host.jump).toHaveBeenCalledTimes(1);
    expect(docent.state?.phase).toBe('speaking');
  });

  it('reducedMotion 이면 walkTo 와 tween 을 쓰지 않는다', async () => {
    const { docent, host, world } = setup();
    world.reduced = true;
    const spot = spotOf(world.slots.a!);
    docent.start();
    await flush(SPEAK_MS);
    expect(host.jump).toHaveBeenCalledWith(spot);
    expect(docent.state?.phase).toBe('speaking');
    // 두 번째 정류장까지: 두 문장 + 문장 사이 쉼 + 정류장 뒤 쉼
    await flush(SPEAK_MS * 2 + 350 + 1000 + 10);
    expect(host.jump).toHaveBeenCalledTimes(2);
    expect(host.walkTo).not.toHaveBeenCalled();
    expect(host.tween).not.toHaveBeenCalled();
  });

  it('slotOf 가 null 인 정류장은 건너뛴다', async () => {
    const { docent, host, world, spoken } = setup();
    world.slots.a = null;
    docent.start();
    await flush(SPEAK_MS);
    expect(docent.state?.artifactId).toBe('b');
    expect(host.jump).toHaveBeenCalledTimes(1);
    expect(spoken()).not.toContain('a 첫 문장');
    expect(spoken().at(-1)).toBe('b 문장');
  });

  it('busy 인 동안에는 jump 를 부르지 않고 기다린다', async () => {
    const { docent, host, world } = setup();
    world.room = 'r0';
    world.busy = true;
    docent.start();
    await flush(SPEAK_MS + 2000);
    expect(host.jump).not.toHaveBeenCalled();
    world.busy = false;
    await flush(50);
    expect(host.jump).toHaveBeenCalledTimes(1);
    expect(docent.state?.phase).toBe('speaking');
  });

  it('busy 가 3초 넘게 풀리지 않으면 jump 를 겹쳐 부르지 않고 투어를 멈춘다(그 정류장은 남는다)', async () => {
    const { docent, host, world } = setup();
    world.room = 'r0';
    world.busy = true;
    docent.start();
    await flush(SPEAK_MS + 3200);
    expect(host.jump).not.toHaveBeenCalled();
    expect(docent.state?.artifactId).toBe('a');
    expect(docent.state?.phase).toBe('paused');
    expect(host.setButton).toHaveBeenLastCalledWith('paused');
    expect(host.setQuiet).toHaveBeenLastCalledWith(false);
    // 멈춘 뒤에도 스스로 이어 가지 않는다
    world.busy = false;
    await flush(5000);
    expect(host.jump).not.toHaveBeenCalled();
    // 관람객이 이어서 보기를 누르면 같은 정류장으로 간다
    docent.press();
    await flush(50);
    expect(host.jump).toHaveBeenCalledTimes(1);
    expect(docent.state?.artifactId).toBe('a');
    expect(docent.state?.phase).toBe('speaking');
  });

  it('진행 중인 jump 는 끝까지 두되, 멈춘 뒤에는 다가가기를 잇지 않고 다음 jump 를 겹쳐 부르지 않는다', async () => {
    const { docent, host, world } = setup();
    world.room = 'r0';
    world.holdJump = true;
    docent.start();
    await flush(SPEAK_MS);
    expect(host.jump).toHaveBeenCalledTimes(1);
    docent.touched();
    expect(docent.state?.phase).toBe('paused');
    docent.press(); // 바로 이어서 보기
    await flush(500);
    expect(host.jump).toHaveBeenCalledTimes(1);
    world.releaseJump.shift()!();
    await flush(50);
    expect(host.jump).toHaveBeenCalledTimes(2);
    world.releaseJump.shift()!();
    await flush(50);
    // 첫 jump 뒤에는 다가가기가 이어지지 않았다: tween 은 두 번째 jump 뒤의 한 번뿐
    expect(host.tween).toHaveBeenCalledTimes(1);
    expect(docent.state?.phase).toBe('speaking');
  });
});

describe('멈춤', () => {
  it('touched 는 진행 중인 투어를 멈추고 narrator.cancel 을 부른다', async () => {
    const { docent, narrator, host } = setup();
    docent.start();
    await flush();
    docent.touched();
    expect(docent.state?.phase).toBe('paused');
    expect(narrator.cancel).toHaveBeenCalled();
    expect(host.setButton).toHaveBeenLastCalledWith('paused');
  });

  it('걷는 중에 멈추면 걷기 목표를 지운다', async () => {
    const { docent, host, world } = setup();
    docent.start();
    await flush(SPEAK_MS);
    expect(world.walking).toBe(true);
    world.pos = { x: 0, y: 0, z: 7 };
    docent.touched();
    expect(lastCall(host.walkTo)).toEqual([0, 7]);
    expect(world.walking).toBe(false);
  });

  it('다가가는 중에 멈추면 tween 을 그 자리에서 멈춘다', async () => {
    const { docent, world } = setup();
    world.room = 'r0';
    world.holdTween = true;
    docent.start();
    await flush(SPEAK_MS);
    expect(world.tweenStops).toHaveLength(1);
    docent.touched();
    expect(world.tweenStops[0]).toHaveBeenCalled();
  });

  it('touched 는 멈춰 있거나 꺼져 있을 때 아무것도 하지 않는다', async () => {
    const { docent, narrator } = setup();
    docent.touched();
    expect(docent.state).toBeNull();
    docent.start();
    await flush();
    docent.touched();
    const cancels = narrator.cancel.mock.calls.length;
    docent.touched();
    expect(narrator.cancel.mock.calls.length).toBe(cancels);
    expect(docent.state?.phase).toBe('paused');
  });

  it('멈춘 뒤에는 스스로 다시 시작하지 않는다', async () => {
    const { docent, host, world, narrator } = setup();
    docent.start();
    await flush(SPEAK_MS);
    expect(docent.state?.phase).toBe('moving');
    docent.touched();
    // 늦게라도 도착하고, 살펴보기를 열었다 닫아도 그대로다
    world.pos = { x: 0, y: 0, z: 2.6 };
    world.inspecting = true;
    docent.refresh();
    world.inspecting = false;
    docent.refresh();
    const speaks = narrator.speak.mock.calls.length;
    await flush(60_000);
    expect(docent.state?.phase).toBe('paused');
    expect(narrator.speak.mock.calls.length).toBe(speaks);
    expect(host.jump).not.toHaveBeenCalled();
    expect(host.tween).not.toHaveBeenCalled();
  });

  it('press 는 off→시작, on→멈춤, paused→이어서 순으로 동작한다', async () => {
    const { docent, host } = setup();
    docent.press();
    await flush();
    expect(docent.state?.phase).toBe('speaking');
    expect(host.setButton).toHaveBeenLastCalledWith('on');
    docent.press();
    expect(docent.state?.phase).toBe('paused');
    expect(host.setButton).toHaveBeenLastCalledWith('paused');
    docent.press();
    await flush();
    expect(docent.state?.phase).toBe('speaking');
    expect(host.setButton).toHaveBeenLastCalledWith('on');
  });

  it('박물관 밖에서는 press 가 아무것도 하지 않는다', () => {
    const { docent, world } = setup();
    world.museum = null;
    docent.press();
    expect(docent.state).toBeNull();
  });

  it('스페이스바는 투어 중에만 true 를 돌려주고 멈춤/이어서를 바꾼다', async () => {
    const { docent } = setup();
    expect(docent.key('Space')).toBe(false);
    docent.start();
    await flush();
    expect(docent.key('KeyW')).toBe(false);
    expect(docent.key('Space')).toBe(true);
    expect(docent.state?.phase).toBe('paused');
    expect(docent.key('Space')).toBe(true);
    await flush();
    expect(docent.state?.phase).toBe('speaking');
    docent.end();
    expect(docent.key('Space')).toBe(false);
  });

  it('초점이 도슨트 버튼에 있으면 스페이스바를 그 버튼에 맡기고, 다른 곳이면 멈춤/이어서를 바꾼다', async () => {
    // 도슨트 버튼에서 keydown 으로 바꾸면 keyup 의 click 이 한 번 더 바꾸는 브라우저가 있다
    const { docent, q } = setup();
    docent.start();
    await flush();
    const hudButton = document.createElement('button');
    hudButton.className = 'hud-docent';
    const placeButton = document.createElement('button');
    placeButton.className = 'hud-place-docent';
    for (const target of [hudButton, placeButton, q('.docent-next'), q('.docent-toggle')]) {
      expect(docent.key('Space', target)).toBe(false);
    }
    expect(docent.state?.phase).toBe('speaking');
    // 다른 버튼(소리, 지도)에 마우스로 누른 초점이 남아 있어도 스페이스바는 도슨트를 멈춘다
    const other = document.createElement('button');
    expect(docent.key('Space', other)).toBe(true);
    expect(docent.state?.phase).toBe('paused');
    expect(docent.key('Space', document.body)).toBe(true);
    expect(docent.key('Space', null)).toBe(true);
  });

  it('멈춘 동안에는 setQuiet(false), 이어서 보면 true, 끝내면 false', async () => {
    const { docent, host } = setup();
    docent.start();
    await flush();
    expect(host.setQuiet).toHaveBeenLastCalledWith(true);
    docent.touched();
    expect(host.setQuiet).toHaveBeenLastCalledWith(false);
    docent.press();
    await flush();
    expect(host.setQuiet).toHaveBeenLastCalledWith(true);
    docent.end();
    expect(host.setQuiet).toHaveBeenLastCalledWith(false);
  });

  it('살펴보기 버튼은 해설을 끊지 않고 host.openInspect 를 부르며, 살펴보는 동안에도 자막 줄이 보인다', async () => {
    const { docent, host, world, narrator, q } = setup();
    world.room = 'r0';
    docent.start();
    await flush(SPEAK_MS);
    await until(() => docent.state?.artifactId === 'a' && docent.state.phase === 'speaking');
    q('.docent-inspect').click();
    expect(host.openInspect).toHaveBeenCalledWith('a');
    expect(docent.state?.phase).toBe('speaking');
    expect(narrator.cancel).not.toHaveBeenCalled();
    world.inspecting = true;
    world.inspected = 'a';
    docent.moved();
    docent.refresh();
    expect(docent.state?.phase).toBe('speaking');
    expect(q('.docent-bar').hidden).toBe(false);
    expect(docent.root.classList.contains('is-inspect')).toBe(true);
    expect(q('.docent-next').hidden).toBe(true);
    expect(q('.docent-caption').textContent).toBe('a 첫 문장');
    expect(q('.docent-source').textContent).toBe('출처 a, CC0');
    world.inspecting = false;
    docent.refresh();
    expect(docent.root.classList.contains('is-inspect')).toBe(false);
    expect(q('.docent-next').hidden).toBe(false);
  });

  it('moved 는 해설을 읽는 중이면 끊지 않고, 도슨트가 자리를 옮기는 중이면 멈춘다', async () => {
    const { docent, narrator } = setup();
    docent.start();
    await flush();
    expect(docent.state?.phase).toBe('speaking');
    docent.moved();
    expect(docent.state?.phase).toBe('speaking');
    expect(narrator.cancel).not.toHaveBeenCalled();
    await flush(SPEAK_MS);
    expect(docent.state?.phase).toBe('moving');
    docent.moved();
    expect(docent.state?.phase).toBe('paused');
  });

  it('살펴보는 동안 정류장 해설이 끝나면 닫힐 때까지 다음 유물로 옮기지 않는다', async () => {
    const { docent, host, world, q, spoken } = setup();
    world.room = 'r0';
    docent.start();
    await flush(SPEAK_MS);
    await until(() => docent.state?.artifactId === 'a' && docent.state.phase === 'speaking');
    world.inspecting = true;
    world.inspected = 'a';
    docent.refresh();
    const jumps = (host.jump as ReturnType<typeof vi.fn>).mock.calls.length;
    await until(() => docent.state?.artifactId === 'b');
    await flush(5000);
    expect(spoken()).toContain('a 둘째 문장');
    expect(spoken()).not.toContain('b 문장');
    expect(docent.state?.phase).toBe('moving');
    // 줄 대신 작은 띠로 기다린다고 알린다. 살펴보는 a 는 방금 들은 유물이지만 대본이 있어 다시 들을 수 있다
    expect(q('.docent-bar').hidden).toBe(true);
    expect(q('.docent-chip').hidden).toBe(false);
    expect(q('.docent-chip-text').textContent).toBe(WAITING_NOTE);
    expect((host.jump as ReturnType<typeof vi.fn>).mock.calls.length).toBe(jumps);
    world.inspecting = false;
    docent.refresh();
    await until(() => spoken().includes('b 문장'));
    expect(spoken()).toContain('b 문장');
    expect((host.jump as ReturnType<typeof vi.fn>).mock.calls.length).toBe(jumps + 1);
  });

  it('다른 유물을 살펴보는 동안에는 누구의 해설인지 이름을 보이고, 해설이 끝나 기다릴 때 살펴보는 유물의 해설로 넘어갈 수 있다', async () => {
    const { docent, world, q, spoken } = setup();
    world.slots.c = slot('c', 'r1', 5, 0);
    world.room = 'r0';
    docent.start();
    await flush(SPEAK_MS);
    await until(() => docent.state?.artifactId === 'a' && docent.state.phase === 'speaking');
    world.inspecting = true;
    world.inspected = 'b';
    docent.refresh();
    expect(docent.root.classList.contains('is-other')).toBe(true);
    expect(q('.docent-name').textContent).toBe('유물 a 해설 중');
    expect(q('.docent-source').textContent).toBe('출처 a, CC0');
    // 대본이 없는 유물을 살펴보면 기다리는 띠에 듣기 버튼이 없다
    world.inspected = 'c';
    docent.refresh();
    await until(() => docent.state?.artifactId === 'b');
    expect(q('.docent-chip').hidden).toBe(false);
    expect(q('.docent-chip-listen').hidden).toBe(true);
    world.inspected = 'b';
    docent.refresh();
    expect(q('.docent-chip-listen').hidden).toBe(false);
    q('.docent-chip-listen').click();
    await flush(50);
    // 코스 투어는 멈춰 두고 살펴보는 유물의 해설을 읽는다
    expect(docent.state).toMatchObject({ phase: 'paused', artifactId: 'b' });
    expect(spoken().at(-1)).toBe('b 문장');
    expect(docent.root.classList.contains('is-solo')).toBe(true);
    expect(q('.docent-caption').textContent).toBe('b 문장');
    await until(() => !q('.docent-offer').hidden);
    world.inspecting = false;
    docent.refresh();
    expect(q('.docent-chip').hidden).toBe(false);
    expect(q('.docent-chip-text').textContent).toContain('도슨트가 기다리고 있습니다');
    expect(q('.docent-resume').hidden).toBe(false);
  });

  it('살펴보는 유물이 지금 정류장이면 자리를 옮기지 않고 그 자리에서 해설한다', async () => {
    const { docent, host, world, spoken } = setup();
    world.room = 'r0';
    docent.start();
    await flush();
    world.inspecting = true;
    world.inspected = 'a';
    docent.refresh();
    await until(() => spoken().includes('a 첫 문장'));
    expect(spoken()).toContain('a 첫 문장');
    expect(host.jump).not.toHaveBeenCalled();
    expect(host.walkTo).not.toHaveBeenCalled();
  });

  it('해설하는 유물을 살펴보다 멈추면 멈춤 띠가 남고, 이어서 보기로 그 자리에서 다시 읽는다', async () => {
    const { docent, host, world, q, spoken } = setup();
    world.room = 'r0';
    docent.start();
    await flush(SPEAK_MS);
    await until(() => docent.state?.artifactId === 'a' && docent.state.phase === 'speaking');
    world.inspecting = true;
    world.inspected = 'a';
    docent.refresh();
    q('.docent-toggle').click();
    await flush(50);
    expect(docent.state).toMatchObject({ phase: 'paused', artifactId: 'a' });
    // 투어가 끝난 것처럼 보이지 않게 멈춤 띠를 보인다. 같은 유물이라 따로 듣기 버튼은 두지 않는다
    expect(q('.docent-chip').hidden).toBe(false);
    expect(q('.docent-resume').hidden).toBe(false);
    expect(q('.docent-chip-listen').hidden).toBe(true);
    expect(q('.docent-offer').hidden).toBe(true);
    // 대본이 있는 다른 유물을 살펴보면 그 유물의 해설도 들을 수 있다
    world.inspected = 'b';
    docent.refresh();
    expect(q('.docent-chip-listen').hidden).toBe(false);
    // 멈춘 유물을 살펴보는 중이면 살펴보기를 닫지 않고 그 자리에서 이어 읽는다
    world.inspected = 'a';
    docent.refresh();
    const before = spoken().length;
    q('.docent-resume').click();
    await until(() => docent.state?.phase === 'speaking');
    expect(host.closeInspect).not.toHaveBeenCalled();
    expect(docent.state).toMatchObject({ phase: 'speaking', artifactId: 'a' });
    expect(spoken().length).toBeGreaterThan(before);
    expect(q('.docent-bar').hidden).toBe(false);
    // 다른 유물을 살펴보는 중에 이어 보면, 기다린다는 띠 대신 살펴보기를 닫고 대본 순서대로 이어 간다
    q('.docent-toggle').click();
    await flush(50);
    world.inspected = 'b';
    docent.refresh();
    const mid = spoken().length;
    q('.docent-resume').click();
    expect(host.closeInspect).toHaveBeenCalledTimes(1);
    await until(() => docent.state?.phase === 'speaking');
    expect(docent.state).toMatchObject({ phase: 'speaking', artifactId: 'a' });
    expect(spoken().length).toBeGreaterThan(mid);
    expect(docent.root.classList.contains('is-inspect')).toBe(false);
    expect(q('.docent-chip').hidden).toBe(true);
  });

  it('살펴보는 유물에 해설이 있으면 그 해설만 들을 수 있고, 다 들으면 다시 들을 수 있다', async () => {
    const { docent, host, world, q, spoken } = setup();
    world.inspecting = true;
    world.inspected = 'b';
    docent.refresh();
    expect(q('.docent-offer').hidden).toBe(false);
    q('.docent-offer').click();
    await flush(50);
    expect(spoken()).toEqual(['b 문장']);
    expect(host.walkTo).not.toHaveBeenCalled();
    expect(host.jump).not.toHaveBeenCalled();
    expect(q('.docent-offer').hidden).toBe(true);
    expect(q('.docent-bar').hidden).toBe(false);
    expect(docent.root.classList.contains('is-solo')).toBe(true);
    expect(q('.docent-caption').textContent).toBe('b 문장');
    expect(q('.docent-source').textContent).toBe('출처 b, CC0');
    expect(host.duck).toHaveBeenLastCalledWith(true);
    // 코스 투어와 상단 버튼은 건드리지 않는다
    expect(docent.state).toBeNull();
    expect(host.setButton).not.toHaveBeenCalled();
    await until(() => !q('.docent-offer').hidden);
    expect(q('.docent-bar').hidden).toBe(true);
    expect(q('.docent-offer').hidden).toBe(false);
    expect(spoken()).toEqual(['b 문장']);
    expect(host.duck).toHaveBeenLastCalledWith(false);
  });

  it('해설이 없는 유물이면 듣기 버튼이 없고, 살펴보기를 닫으면 듣던 해설을 끝낸다', async () => {
    const { docent, world, narrator, q } = setup();
    world.inspecting = true;
    world.inspected = 'zzz';
    docent.refresh();
    expect(q('.docent-offer').hidden).toBe(true);
    world.inspected = 'a';
    docent.refresh();
    q('.docent-offer').click();
    await flush(50);
    expect(q('.docent-bar').hidden).toBe(false);
    world.inspecting = false;
    docent.refresh();
    expect(narrator.cancel).toHaveBeenCalled();
    expect(q('.docent-bar').hidden).toBe(true);
    expect(q('.docent-offer').hidden).toBe(true);
    const speaks = narrator.speak.mock.calls.length;
    await flush(20000);
    expect(narrator.speak.mock.calls.length).toBe(speaks);
  });

  it('멈춰 둔 코스 투어는 유물 하나의 해설을 들은 뒤에도 그 자리에 남는다', async () => {
    const { docent, world, q } = setup();
    world.room = 'r0';
    docent.start();
    await flush(SPEAK_MS);
    await until(() => docent.state?.artifactId === 'a' && docent.state.phase === 'speaking');
    docent.touched();
    expect(docent.state?.phase).toBe('paused');
    world.inspecting = true;
    world.inspected = 'b';
    docent.refresh();
    q('.docent-offer').click();
    await flush(50);
    expect(q('.docent-caption').textContent).toBe('b 문장');
    await until(() => !q('.docent-offer').hidden);
    world.inspecting = false;
    docent.refresh();
    expect(docent.state).toMatchObject({ phase: 'paused', artifactId: 'a' });
    expect(q('.docent-chip').hidden).toBe(false);
  });

  it('출처 링크를 누르면 투어를 멈춘다', async () => {
    const { docent, world, q } = setup();
    world.room = 'r0';
    docent.start();
    await flush(SPEAK_MS);
    q<HTMLAnchorElement>('.docent-source').dispatchEvent(new MouseEvent('click', { cancelable: true }));
    expect(docent.state?.phase).toBe('paused');
  });

  it('끝내기 버튼은 투어를 끝내고 버튼을 off 로 돌린다', async () => {
    const { docent, host, q, narrator } = setup();
    docent.start();
    await flush();
    q('.docent-end').click();
    expect(docent.state?.phase).toBe('done');
    expect(docent.active).toBe(false);
    expect(narrator.cancel).toHaveBeenCalled();
    expect(host.setButton).toHaveBeenLastCalledWith('off');
    expect(host.setQuiet).toHaveBeenLastCalledWith(false);
    expect(host.duck).toHaveBeenLastCalledWith(false);
    expect(q('.docent-bar').hidden).toBe(true);
  });
});

describe('박물관과 화면', () => {
  it('left 는 투어를 끝내고 버튼을 숨긴다', async () => {
    const { docent, host, narrator, q } = setup();
    docent.entered({ invite: false });
    docent.start();
    await flush();
    docent.left();
    expect(docent.active).toBe(false);
    expect(docent.state).toBeNull();
    expect(narrator.cancel).toHaveBeenCalled();
    expect(host.setButton).toHaveBeenLastCalledWith('hidden');
    expect(host.setQuiet).toHaveBeenLastCalledWith(false);
    expect(host.duck).toHaveBeenLastCalledWith(false);
    expect(q('.docent-bar').hidden).toBe(true);
    // 끝난 투어의 남은 타이머가 다시 화면을 바꾸지 않는다
    await flush(10_000);
    expect(host.setButton).toHaveBeenLastCalledWith('hidden');
    expect(q('.docent-bar').hidden).toBe(true);
  });

  it('left 는 떠 있는 처음 안내도 닫는다(답한 것으로 치지 않는다)', () => {
    const { docent } = setup();
    docent.entered({ invite: true });
    docent.left();
    expect(docent.inviteOpen).toBe(false);
    expect(loadDocentPrefs().invited).toBe(false);
  });

  it('해설 중에만 duck(true) 다', async () => {
    const { docent, host } = setup();
    docent.start();
    await flush();
    expect(host.duck).toHaveBeenLastCalledWith(true);
    await flush(SPEAK_MS);
    expect(docent.state?.phase).toBe('moving');
    expect(host.duck).toHaveBeenLastCalledWith(false);
    docent.touched();
    expect(host.duck).toHaveBeenLastCalledWith(false);
  });

  it('자막으로만 진행할 때(목소리 없음·소리 꺼짐)는 음악을 줄이지 않고, 자막을 화면 낭독기에 알린다', async () => {
    const { docent, host, narrator, q } = setup();
    narrator.voiced = false;
    docent.start();
    await flush();
    expect(docent.state?.phase).toBe('speaking');
    expect(host.duck).not.toHaveBeenCalledWith(true);
    expect(q('.docent-caption').getAttribute('aria-live')).toBe('polite');
    // 목소리로 읽으면 음악을 줄이고, 같은 말을 낭독기가 겹쳐 읽지 않게 한다
    narrator.voiced = true;
    await flush(SPEAK_MS);
    expect(docent.state?.phase).toBe('moving');
    for (let i = 0; i < 100 && docent.state?.phase !== 'speaking'; i++) await flush(100);
    expect(docent.state?.phase).toBe('speaking');
    expect(host.duck).toHaveBeenLastCalledWith(true);
    expect(q('.docent-caption').getAttribute('aria-live')).toBe('off');
  });

  it('읽는 중에 음량을 0 으로 내리면 목소리만 멈추고 자막은 이어지며, 음악도 다시 키운다', async () => {
    const { docent, host, world, narrator, q } = setup();
    docent.start();
    await flush();
    expect(host.duck).toHaveBeenLastCalledWith(true);
    world.audible = false;
    narrator.voiced = false;
    docent.soundChanged();
    expect(narrator.silence).toHaveBeenCalledTimes(1);
    expect(narrator.cancel).not.toHaveBeenCalled();
    expect(docent.state?.phase).toBe('speaking');
    expect(host.duck).toHaveBeenLastCalledWith(false);
    expect(q('.docent-caption').getAttribute('aria-live')).toBe('polite');
    // 소리를 다시 켜는 것은 지금 문장을 건드리지 않는다(다음 문장부터 소리로 읽는다)
    world.audible = true;
    docent.soundChanged();
    expect(narrator.silence).toHaveBeenCalledTimes(1);
  });

  it('이동 중에도 해설 중에도 유물 이름과 출처 링크가 도슨트 줄에 있다', async () => {
    const { docent, world, q } = setup();
    docent.start();
    await flush(SPEAK_MS);
    expect(docent.state?.phase).toBe('moving');
    expect(q('.docent-bar').hidden).toBe(false);
    expect(q('.docent-name').textContent).toBe('유물 a');
    expect(q('.docent-source').textContent).toBe('출처 a, CC0');
    expect(q<HTMLAnchorElement>('.docent-source').href).toBe('https://example.org/a');
    world.pos = { x: 0, y: 0, z: spotOf(world.slots.a!).from[1] };
    await flush(50);
    expect(docent.state?.phase).toBe('speaking');
    expect(q('.docent-caption').textContent).toBe('a 첫 문장');
    expect(q('.docent-source').textContent).toBe('출처 a, CC0');
  });

  it('속도 버튼은 투어를 멈추지 않고 저장된다', async () => {
    const { docent, narrator, q } = setup();
    docent.start();
    await flush();
    q('.docent-rate').click();
    expect(docent.state?.phase).toBe('speaking');
    expect(narrator.cancel).not.toHaveBeenCalled();
    // 읽던 문장도 새 속도로 이어 읽게 한다
    expect(narrator.retune).toHaveBeenCalledTimes(1);
    expect(loadDocentPrefs().rate).toBe(1.25);
    expect(q('.docent-rate').textContent).toBe('1.25×');
  });

  it('기본 narrator 로는 속도를 바꾸면 읽던 문장을 새 속도로 다시 읽고, 다음 문장도 그 속도로 읽는다', async () => {
    const said: { text: string; rate: number; onend: (() => void) | null }[] = [];
    vi.stubGlobal('speechSynthesis', {
      getVoices: () => [{ lang: 'ko-KR', name: 'Yuna', default: true }],
      speak: (u: (typeof said)[number]) => said.push(u),
      cancel: vi.fn(),
      addEventListener: vi.fn(),
      speaking: false,
      pending: false,
    });
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        rate = 1;
        onend: (() => void) | null = null;
        constructor(public text: string) {}
      },
    );
    const { docent, world, q } = setup({ defaultNarrator: true });
    world.room = 'r0';
    docent.start();
    await flush();
    expect(said.map((u) => u.text)).toEqual(['어서 오세요.']);
    expect(said[0].rate).toBe(1);
    q('.docent-rate').click();
    await flush(100);
    // 낱말 자리를 알려 오지 않았으므로 문장 처음부터 다시 읽는다
    expect(said.map((u) => u.text)).toEqual(['어서 오세요.', '어서 오세요.']);
    expect(said[1].rate).toBe(1.25);
    expect(docent.state?.phase).toBe('speaking');
    said[1].onend!();
    await flush(50);
    expect(said.at(-1)!.text).toBe('a 첫 문장');
    expect(said.at(-1)!.rate).toBe(1.25);
  });

  it('한국어 목소리가 없으면 한 번만 알린다', async () => {
    const { docent, q } = setup({ missingVoice: true });
    docent.start();
    await flush();
    expect(q('.docent-notice').hidden).toBe(false);
    expect(q('.docent-notice').textContent).toBe('이 기기에는 한국어 목소리가 없어 자막으로만 진행합니다.');
    await flush(5000);
    expect(q('.docent-notice').hidden).toBe(true);
    docent.end();
    docent.start();
    await flush(SPEAK_MS);
    expect(q('.docent-notice').hidden).toBe(true);
  });

  it('목소리가 있으면 알리지 않는다', async () => {
    const { docent, q } = setup();
    docent.start();
    await flush();
    expect(q('.docent-notice').hidden).toBe(true);
  });

  it('목소리 목록이 늦게 오는 브라우저(Chrome)에서 첫 speak 전의 missingVoice 로 알리지 않는다', async () => {
    const { docent, narrator, q } = setup();
    // 목록을 받기 전에는 missingVoice 가 true 였다가, 첫 speak 가 목록을 다시 읽으면 false 가 된다
    let loaded = false;
    Object.defineProperty(narrator, 'missingVoice', { get: () => !loaded, configurable: true });
    const speak = narrator.speak.getMockImplementation()!;
    narrator.speak.mockImplementation(() => {
      loaded = true;
      return speak();
    });
    expect(narrator.missingVoice).toBe(true);
    docent.start();
    await flush(SPEAK_MS * 3);
    expect(narrator.speak).toHaveBeenCalled();
    expect(q('.docent-notice').hidden).toBe(true);
  });

  it('마지막 맺음말까지 마치면 done 이 되고 버튼이 off 로 돌아온다', async () => {
    const { docent, host, world, q } = setup();
    world.reduced = true;
    docent.start();
    await flush(60_000);
    expect(docent.state?.phase).toBe('done');
    expect(host.setButton).toHaveBeenLastCalledWith('off');
    expect(host.setQuiet).toHaveBeenLastCalledWith(false);
    expect(q('.docent-bar').hidden).toBe(true);
  });
});
