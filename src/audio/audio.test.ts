// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { alleyLevel } from './alley';
import { createAudio } from './audio';

/** 마지막으로 정한 값만 기억하는 가짜 AudioParam */
class FakeParam {
  value = 0;
  target: number | null = null;
  setTargetAtTime(value: number) {
    this.target = value;
  }
  cancelScheduledValues() {}
  setValueAtTime() {}
  linearRampToValueAtTime() {}
  exponentialRampToValueAtTime() {}
  get level() {
    return this.target ?? this.value;
  }
}

/** 연결만 기록하는 가짜 노드 */
class FakeNode {
  targets: unknown[] = [];
  gain = new FakeParam();
  frequency = new FakeParam();
  detune = new FakeParam();
  Q = new FakeParam();
  delayTime = new FakeParam();
  playbackRate = new FakeParam();
  constructor(public kind: string) {}
  connect<T>(target: T): T {
    this.targets.push(target);
    return target;
  }
  disconnect() {}
  start() {}
  stop() {}
}

const nodes: FakeNode[] = [];
class FakeContext {
  currentTime = 0;
  sampleRate = 8000;
  state = 'running';
  destination = new FakeNode('destination');
  private make(kind: string) {
    const node = new FakeNode(kind);
    nodes.push(node);
    return node;
  }
  createGain() {
    return this.make('gain');
  }
  createBufferSource() {
    return this.make('source');
  }
  createBiquadFilter() {
    return this.make('filter');
  }
  createOscillator() {
    return this.make('oscillator');
  }
  createDelay() {
    return this.make('delay');
  }
  createStereoPanner() {
    const node = this.make('panner');
    (node as FakeNode & { pan: FakeParam }).pan = new FakeParam();
    return node;
  }
  createBuffer(_channels: number, length: number) {
    return { getChannelData: () => new Float32Array(length) };
  }
  resume() {
    return Promise.resolve();
  }
}

/** 음악 줄기의 출력(울림 지연이 되돌아 들어가는 gain)에서 master 까지 가는 gain 들 */
const musicPath = () => {
  const delay = nodes.find((node) => node.kind === 'delay')!;
  const damp = delay.targets[0] as FakeNode;
  const gains = damp.targets as FakeNode[];
  // 되먹임 gain 은 다시 지연으로 들어가므로 빼면 음악 출력만 남는다.
  const out = gains.find((node) => node.kind === 'gain' && !node.targets.includes(delay))!;
  const path: FakeNode[] = [];
  let at: FakeNode | undefined = out.targets[0] as FakeNode;
  while (at && at.kind !== 'destination') {
    path.push(at);
    at = at.targets[0] as FakeNode | undefined;
  }
  return path;
};
const masterOf = () =>
  nodes.find((node) => node.targets.some((target) => (target as FakeNode).kind === 'destination'))!;

describe('createAudio 의 setDucked', () => {
  afterEach(() => {
    nodes.length = 0;
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const setup = () => {
    vi.useFakeTimers();
    vi.stubGlobal('AudioContext', FakeContext);
    const audio = createAudio();
    audio.start();
    audio.setVolume(0.6);
    audio.setPlace('indoor', 'cosmos');
    return audio;
  };

  it('켜면 음악만 0.35 배로 줄이고, 끄면 되돌린다(발소리·환경음이 지나는 master 는 그대로)', () => {
    const audio = setup();
    const master = masterOf();
    const before = master.gain.level;
    const path = musicPath();
    expect(path.at(-1)).toBe(master);
    const product = () => path.slice(0, -1).reduce((k, node) => k * node.gain.level, 1);
    const normal = product();

    audio.setDucked(true);
    expect(product()).toBeCloseTo(normal * 0.35);
    expect(master.gain.level).toBe(before);

    audio.setDucked(false);
    expect(product()).toBeCloseTo(normal);
    expect(master.gain.level).toBe(before);
  });

  it('줄인 동안 음량을 바꾸거나 음소거를 켜고 꺼도 음악은 줄인 채로 남는다', () => {
    const audio = setup();
    const path = musicPath();
    const bus = () => path.slice(0, -1).reduce((k, node) => k * node.gain.level, 1);
    const normal = bus();
    audio.setDucked(true);
    audio.setVolume(0.9);
    expect(bus()).toBeCloseTo(normal * 0.35);
    audio.setMuted(true);
    expect(bus()).toBeCloseTo(normal * 0.35);
    audio.setMuted(false);
    audio.setVolume(0.3);
    expect(bus()).toBeCloseTo(normal * 0.35);
    audio.setDucked(false);
    expect(bus()).toBeCloseTo(normal);
  });

  it('소리를 시작하기 전에 불러도 오류 없이 기억했다가 시작할 때 적용한다', () => {
    vi.useFakeTimers();
    vi.stubGlobal('AudioContext', FakeContext);
    const audio = createAudio();
    audio.setDucked(true);
    audio.start();
    audio.setPlace('indoor', 'cosmos');
    const path = musicPath();
    expect(path.slice(0, -1).reduce((k, node) => k * node.gain.level, 1)).toBeCloseTo(0.35);
  });
});

describe('createAudio 의 골목 음악', () => {
  afterEach(() => {
    nodes.length = 0;
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const setup = () => {
    vi.useFakeTimers();
    vi.stubGlobal('AudioContext', FakeContext);
    const audio = createAudio();
    audio.start();
    audio.setVolume(0.6);
    return audio;
  };
  const panner = () => nodes.find((node) => node.kind === 'panner') as (FakeNode & { pan: FakeParam }) | undefined;
  /** 방향 노드로 들어가는 크기 gain */
  const level = () => nodes.find((node) => node.kind === 'gain' && node.targets.includes(panner()))!;

  it('예술의 거리에서 악기 자리를 주면 거리와 방향에 맞춘 소리가 마스터로 간다', () => {
    const audio = setup();
    audio.setPlace('artstreet');
    audio.setSource({ x: 71, z: -44 });
    audio.setListener(71, -34, Math.PI / 2); // 서쪽을 보면 북쪽의 악기는 오른쪽
    expect(panner()!.targets).toEqual([masterOf()]);
    expect(level().gain.level).toBeCloseTo(alleyLevel(10));
    expect(panner()!.pan.level).toBeGreaterThan(0.5);
  });

  it('음악 줄기(해설 중 줄이는 줄기)를 거치지 않는다', () => {
    const audio = setup();
    audio.setPlace('artstreet');
    audio.setSource({ x: 71, z: -44 });
    audio.setListener(71, -41, 0);
    const before = level().gain.level;
    audio.setDucked(true);
    expect(level().gain.level).toBe(before);
  });

  it('악기 자리를 거두거나 거리를 떠나면 들리지 않는다', () => {
    const audio = setup();
    audio.setPlace('artstreet');
    audio.setSource({ x: 71, z: -44 });
    audio.setListener(71, -41, 0);
    expect(level().gain.level).toBe(1);
    audio.setSource(null);
    expect(level().gain.level).toBe(0);
    audio.setSource({ x: 71, z: -44 });
    audio.setListener(71, -41, 0);
    audio.setPlace('street');
    expect(level().gain.level).toBe(0);
  });

  it('예술의 거리에서는 지구의 거리 소리 대신 저녁 소리가 깔린다', () => {
    const audio = setup();
    const master = masterOf();
    const buses = () => nodes.filter((node) => node.kind === 'gain' && node.targets.length === 1 && node.targets[0] === master);
    audio.setPlace('street');
    const district = buses().filter((node) => node.gain.level === 1);
    audio.setPlace('artstreet');
    const street = buses().filter((node) => node.gain.level === 1);
    // 저녁 소리 줄기가 새로 열리고, 지구의 거리 소리 줄기는 닫힌다.
    expect(street.some((node) => !district.includes(node))).toBe(true);
    expect(district.some((node) => !street.includes(node))).toBe(true);
  });

  it('소리를 시작하기 전에 불러도 오류가 없다', () => {
    vi.stubGlobal('AudioContext', FakeContext);
    const audio = createAudio();
    expect(() => {
      audio.setSource({ x: 71, z: -44 });
      audio.setListener(0, 0, 0);
      audio.setPlace('artstreet');
      audio.start();
    }).not.toThrow();
  });
});
