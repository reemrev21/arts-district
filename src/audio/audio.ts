// 은은한 환경음. 음원 파일 없이 Web Audio 로 직접 만든다:
// 거리는 먼 도시의 낮은 소음과 바람, 실내는 조용한 공간의 울림, 그리고 발소리와 문소리.
export type Place = 'street' | 'indoor';

export interface Audio {
  /** 첫 사용자 입력 뒤에 불러야 소리가 난다 (브라우저 정책) */
  start(): void;
  /** 0–1 */
  setVolume(volume: number): void;
  setPlace(place: Place): void;
  /** 메뉴를 열었을 때처럼 잠시 줄인다 */
  setMuted(muted: boolean): void;
  step(): void;
  door(): void;
}

type Ctor = typeof AudioContext;

export function createAudio(): Audio {
  const Context: Ctor | undefined =
    typeof window === 'undefined' ? undefined : (window.AudioContext ?? (window as unknown as { webkitAudioContext?: Ctor }).webkitAudioContext);
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  let street: GainNode | null = null;
  let indoor: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let volume = 0.5;
  let muted = false;
  let place: Place = 'street';

  const ramp = (param: AudioParam, value: number, seconds: number) => {
    if (!context) return;
    param.cancelScheduledValues(context.currentTime);
    param.setTargetAtTime(value, context.currentTime, seconds / 3);
  };
  const apply = () => {
    if (!master || !street || !indoor) return;
    ramp(master.gain, muted ? volume * 0.25 : volume, 0.4);
    ramp(street.gain, place === 'street' ? 1 : 0, 1.2);
    ramp(indoor.gain, place === 'indoor' ? 1 : 0, 1.2);
  };

  /** 잡음을 걸러 계속 흐르는 소리 한 줄기를 만든다 */
  const bed = (ctx: AudioContext, out: AudioNode, type: BiquadFilterType, frequency: number, q: number, level: number, sway: number, swayRate: number) => {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    source.playbackRate.value = 0.6 + Math.random() * 0.3;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = level;
    // 느리게 커졌다 작아지게 해서 바람이나 먼 차 소리처럼 들리게 한다.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = swayRate;
    const depth = ctx.createGain();
    depth.gain.value = level * sway;
    lfo.connect(depth).connect(gain.gain);
    source.connect(filter).connect(gain).connect(out);
    source.start();
    lfo.start();
  };

  const burst = (frequency: number, q: number, level: number, attack: number, decay: number, type: BiquadFilterType = 'bandpass') => {
    if (!context || !master || !noise || context.state !== 'running') return;
    const now = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(level, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + attack + decay);
    source.connect(filter).connect(gain).connect(master);
    source.start(now, Math.random() * 1.5, attack + decay + 0.05);
  };

  return {
    start() {
      if (!Context) return;
      if (context) {
        void context.resume();
        return;
      }
      try {
        context = new Context();
      } catch {
        return; // 소리 없이도 쓸 수 있다.
      }
      const ctx = context;
      // 2초짜리 갈색 잡음 (낮은 소리가 많은 부드러운 잡음)
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = noise.getChannelData(0);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        last = (last + (Math.random() * 2 - 1) * 0.02) / 1.02;
        data[i] = last * 3.5;
      }
      master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);
      street = ctx.createGain();
      street.gain.value = 0;
      street.connect(master);
      indoor = ctx.createGain();
      indoor.gain.value = 0;
      indoor.connect(master);
      // 거리: 먼 도시의 낮은 소음, 지나가는 바람, 나뭇잎
      bed(ctx, street, 'lowpass', 220, 0.4, 0.5, 0.25, 0.05);
      bed(ctx, street, 'bandpass', 620, 0.7, 0.16, 0.7, 0.083);
      bed(ctx, street, 'highpass', 3200, 0.3, 0.035, 0.8, 0.13);
      // 실내: 큰 방의 낮은 울림과 공조기 소리
      bed(ctx, indoor, 'lowpass', 140, 0.5, 0.36, 0.15, 0.04);
      bed(ctx, indoor, 'bandpass', 420, 1.4, 0.035, 0.4, 0.07);
      apply();
      void ctx.resume();
    },
    setVolume(next) {
      volume = Math.min(1, Math.max(0, next));
      apply();
    },
    setPlace(next) {
      place = next;
      apply();
    },
    setMuted(next) {
      muted = next;
      apply();
    },
    step() {
      if (place === 'indoor') burst(900 + Math.random() * 300, 1.2, 0.22, 0.004, 0.09);
      else burst(1500 + Math.random() * 500, 0.8, 0.14, 0.004, 0.07);
    },
    door() {
      burst(260, 0.8, 0.5, 0.25, 0.9, 'lowpass');
      burst(1800, 0.6, 0.08, 0.3, 0.7);
    },
  };
}
