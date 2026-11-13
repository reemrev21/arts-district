// 은은한 환경음. 음원 파일 없이 Web Audio 로 직접 만든다:
// 거리는 먼 도시의 낮은 소음과 바람, 실내는 조용한 공간의 울림, 그리고 발소리와 문소리.
// 전시관 안에서는 그 위에 전시관마다 다른 음악(music.ts 의 악보)을 얹는다.
// 예술의 거리는 조용한 저녁 소리 위에, 골목의 악기 자리에서 나는 음악이 거리와 방향에 맞춰 들린다.
import type { MuseumId } from '../data/museums';
import { alleyLevel, alleyPan } from './alley';
import { ALLEY_SCORE, SCORES, degreeHz, nextDegree, type Score } from './music';

export type Place = 'street' | 'indoor' | 'artstreet';
/** 흐르는 음악: 전시관의 것이거나 골목의 것 */
type Tune = MuseumId | 'alley';

export interface Audio {
  /** 첫 사용자 입력 뒤에 불러야 소리가 난다 (브라우저 정책) */
  start(): void;
  /** 0–1 */
  setVolume(volume: number): void;
  /** museum 을 주면 그 전시관의 음악이 흐른다. 거리에서는 음악 없이 거리 소리만 난다 */
  setPlace(place: Place, museum?: MuseumId): void;
  /** 메뉴를 열었을 때처럼 잠시 줄인다 */
  setMuted(muted: boolean): void;
  /** 도슨트가 말하는 동안 음악만 줄인다(발소리·환경음은 그대로) */
  setDucked(ducked: boolean): void;
  /** 듣는 사람의 자리와 보는 방향. 예술의 거리에서 프레임마다 부른다 */
  setListener(x: number, z: number, yaw: number): void;
  /** 골목 음악이 나는 자리. null 이면 음악이 없다 */
  setSource(source: { x: number; z: number } | null): void;
  step(): void;
  door(): void;
}

type Ctor = typeof AudioContext;

/** 전체 출력 배율: 음량 설정이 같아도 소리 자체를 이만큼 줄여 낸다 */
const OUTPUT_LEVEL = 0.9;
/** 도슨트 해설 중 음악 배율 */
const DUCK_LEVEL = 0.35;

export function createAudio(): Audio {
  const Context: Ctor | undefined =
    typeof window === 'undefined' ? undefined : (window.AudioContext ?? (window as unknown as { webkitAudioContext?: Ctor }).webkitAudioContext);
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  /** 음악만 지나는 줄기: 해설 중에 줄인다 */
  let music: GainNode | null = null;
  let street: GainNode | null = null;
  let indoor: GainNode | null = null;
  /** 예술의 거리의 저녁 소리 */
  let evening: GainNode | null = null;
  /** 골목 음악의 크기와 좌우. 마스터로 바로 가므로 음량·음소거·메뉴 줄임을 그대로 따른다 */
  let alley: GainNode | null = null;
  let alleySide: StereoPannerNode | null = null;
  let listener = { x: 0, z: 0, yaw: 0 };
  let source: { x: number; z: number } | null = null;
  let noise: AudioBuffer | null = null;
  let volume = 0.5;
  let muted = false;
  let ducked = false;
  let place: Place = 'street';
  let museum: MuseumId | null = null;
  /** 지금 흐르는 음악: 전시관을 옮기면 이 줄기를 줄여 없애고 새 줄기를 만든다 */
  let playing: { id: Tune; score: Score; out: GainNode; send: GainNode; next: number; beat: number; chord: number; degree: number } | null = null;
  let timer = 0;

  const ramp = (param: AudioParam, value: number, seconds: number) => {
    if (!context) return;
    param.cancelScheduledValues(context.currentTime);
    param.setTargetAtTime(value, context.currentTime, seconds / 3);
  };
  const apply = () => {
    if (!master || !street || !indoor) return;
    ramp(master.gain, (muted ? volume * 0.25 : volume) * OUTPUT_LEVEL, 0.4);
    ramp(street.gain, place === 'street' ? 1 : 0, 1.2);
    ramp(indoor.gain, place === 'indoor' ? 1 : 0, 1.2);
    if (evening) ramp(evening.gain, place === 'artstreet' ? 1 : 0, 1.2);
    if (music) ramp(music.gain, ducked ? DUCK_LEVEL : 1, 0.6);
    hear(0.5);
  };
  /** 골목 음악을 지금 자리에서 들리는 크기와 방향으로 맞춘다 */
  const hear = (seconds: number) => {
    if (!alley || !alleySide) return;
    const on = place === 'artstreet' && source;
    const level = on ? alleyLevel(Math.hypot(on.x - listener.x, on.z - listener.z)) : 0;
    const side = on ? alleyPan(listener, on) : 0;
    // 프레임마다 불리므로 바뀐 때만 다시 건다.
    if (level !== heard.level) ramp(alley.gain, level, seconds);
    if (side !== heard.side) ramp(alleySide.pan, side, seconds);
    heard = { level, side };
  };
  let heard = { level: -1, side: 2 };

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

  /** 길게 깔리는 화음 한 음: 살짝 어긋난 두 소리를 천천히 키웠다 줄인다 */
  const padTone = (ctx: AudioContext, score: Score, out: AudioNode, hz: number, at: number, seconds: number) => {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = score.pad.cutoff;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(score.pad.level, at + seconds * 0.45);
    gain.gain.linearRampToValueAtTime(score.pad.level * 0.8, at + seconds);
    gain.gain.linearRampToValueAtTime(0, at + seconds * 1.4);
    filter.connect(gain).connect(out);
    for (const cents of [-6, 6]) {
      const osc = ctx.createOscillator();
      osc.type = score.pad.wave;
      osc.frequency.value = hz;
      osc.detune.value = cents;
      osc.connect(filter);
      osc.start(at);
      osc.stop(at + seconds * 1.4 + 0.1);
    }
  };

  /** 가락의 한 음: 빠르게 울리고 길게 사라진다. 울림(send)으로도 조금 보낸다 */
  const note = (ctx: AudioContext, score: Score, out: AudioNode, send: AudioNode, hz: number, at: number) => {
    const { wave, attack, decay, level, vibrato, shimmer } = score.voice;
    const end = at + attack + decay;
    const gain = ctx.createGain();
    // 높은 음일수록 조금 작게, 그리고 음마다 세기를 조금씩 달리한다.
    const peak = level * Math.min(1, Math.sqrt(440 / hz)) * (0.7 + Math.random() * 0.3);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(peak, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    gain.connect(out);
    gain.connect(send);
    const partials: [number, number][] = shimmer ? [[1, 1], [2, shimmer]] : [[1, 1]];
    for (const [ratio, amount] of partials) {
      const osc = ctx.createOscillator();
      osc.type = ratio === 1 ? wave : 'sine';
      osc.frequency.value = hz * ratio;
      const amp = ctx.createGain();
      amp.gain.value = amount;
      osc.connect(amp).connect(gain);
      if (vibrato) {
        // 소리가 난 조금 뒤부터 떨린다.
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 5.2;
        const depth = ctx.createGain();
        depth.gain.setValueAtTime(0, at);
        depth.gain.linearRampToValueAtTime(vibrato, at + attack + 0.35);
        lfo.connect(depth).connect(osc.detune);
        lfo.start(at);
        lfo.stop(end + 0.05);
      }
      osc.start(at);
      osc.stop(end + 0.05);
    }
  };

  const stopMusic = () => {
    if (!context || !playing) return;
    const { out, send } = playing;
    playing = null;
    ramp(out.gain, 0, 1.6);
    ramp(send.gain, 0, 1.6);
    // 남은 울림이 사라진 뒤에 끊는다.
    window.setTimeout(() => out.disconnect(), 6000);
  };

  const startMusic = (id: Tune) => {
    if (!context || !music || !alley) return;
    const ctx = context;
    const score = id === 'alley' ? ALLEY_SCORE : SCORES[id];
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(id === 'alley' ? alley : music);
    // 울림: 되먹임이 있는 지연으로 넓은 방처럼 들리게 한다.
    const send = ctx.createGain();
    send.gain.value = score.echo.level;
    const delay = ctx.createDelay(2);
    delay.delayTime.value = score.echo.time;
    const feedback = ctx.createGain();
    feedback.gain.value = score.echo.feedback;
    const damp = ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 2400;
    send.connect(delay).connect(damp).connect(feedback).connect(delay);
    damp.connect(out);
    ramp(out.gain, 1, 3);
    const { low, high } = score.voice;
    // 문이 닫히는 소리가 지나간 뒤에 시작한다.
    playing = { id, score, out, send, next: ctx.currentTime + 1, beat: 0, chord: 0, degree: Math.round((low + high) / 2) };
  };

  /** 조금 앞의 박까지 미리 예약한다 (타이머는 정확하지 않으므로 시각은 오디오 시계로 잡는다) */
  const schedule = () => {
    if (!context || !playing || context.state !== 'running') return;
    const ctx = context;
    const now = ctx.currentTime;
    const one = playing;
    const { score } = one;
    // 탭이 가려져 타이머가 밀렸으면 지나간 박은 건너뛴다.
    if (one.next < now) one.next = now + 0.05;
    while (one.next < now + 0.5) {
      if (one.beat % score.pad.steps === 0) {
        const chord = score.pad.chords[one.chord % score.pad.chords.length]!;
        for (const degree of chord) padTone(ctx, score, one.out, degreeHz(score, degree), one.next, score.pad.steps * score.step);
        one.chord++;
      }
      if (Math.random() < score.voice.density) {
        one.degree = nextDegree(one.degree, score.voice.low, score.voice.high);
        // 박에 딱 맞지 않게 조금 늦춰 사람이 치는 것처럼 들리게 한다.
        note(ctx, score, one.out, one.send, degreeHz(score, one.degree), one.next + Math.random() * 0.04);
      }
      one.beat++;
      one.next += score.step;
    }
  };

  /** 있는 곳에 맞는 음악이 흐르게 한다 */
  const syncMusic = () => {
    if (!context) return;
    const want: Tune | null = place === 'indoor' ? museum : place === 'artstreet' && source ? 'alley' : null;
    if (playing?.id === want) return;
    if (playing) stopMusic();
    if (want) startMusic(want);
    if (!timer) timer = window.setInterval(schedule, 120);
  };

  const burst = (frequency: number, q: number, level: number, attack: number, decay: number, type: BiquadFilterType = 'bandpass', delay = 0) => {
    if (!context || !master || !noise || context.state !== 'running') return;
    const now = context.currentTime + delay;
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
      music = ctx.createGain();
      music.connect(master);
      evening = ctx.createGain();
      evening.gain.value = 0;
      evening.connect(master);
      alley = ctx.createGain();
      alley.gain.value = 0;
      alleySide = ctx.createStereoPanner();
      alley.connect(alleySide).connect(master);
      // 거리: 먼 도시의 낮은 소음, 지나가는 바람, 나뭇잎
      bed(ctx, street, 'lowpass', 220, 0.4, 0.5, 0.25, 0.05);
      bed(ctx, street, 'bandpass', 620, 0.7, 0.16, 0.7, 0.083);
      bed(ctx, street, 'highpass', 3200, 0.3, 0.035, 0.8, 0.13);
      // 실내: 큰 방의 낮은 울림과 공조기 소리
      bed(ctx, indoor, 'lowpass', 140, 0.5, 0.36, 0.15, 0.04);
      bed(ctx, indoor, 'bandpass', 420, 1.4, 0.035, 0.4, 0.07);
      // 예술의 거리: 지구보다 조용한 저녁. 낮은 바람 한 겹과 잔잔한 소음 한 겹
      bed(ctx, evening, 'lowpass', 180, 0.4, 0.3, 0.3, 0.04);
      bed(ctx, evening, 'bandpass', 520, 0.6, 0.07, 0.6, 0.06);
      apply();
      syncMusic();
      void ctx.resume();
    },
    setVolume(next) {
      volume = Math.min(1, Math.max(0, next));
      apply();
    },
    setPlace(next, nextMuseum) {
      place = next;
      museum = nextMuseum ?? null;
      apply();
      syncMusic();
    },
    setMuted(next) {
      muted = next;
      apply();
    },
    setDucked(next) {
      ducked = next;
      apply();
    },
    setListener(x, z, yaw) {
      listener = { x, z, yaw };
      hear(0.12);
    },
    setSource(next) {
      source = next;
      hear(0.5);
      syncMusic();
    },
    step() {
      // 돌바닥: 더 낮고 짧게, 뒤꿈치와 앞꿈치가 두 번 닿는다.
      if (place === 'artstreet') {
        burst(1000 + Math.random() * 250, 1.6, 0.13, 0.003, 0.04);
        burst(1250 + Math.random() * 250, 1.6, 0.08, 0.003, 0.035, 'bandpass', 0.07);
      } else if (place === 'indoor') burst(900 + Math.random() * 300, 1.2, 0.22, 0.004, 0.09);
      else burst(1500 + Math.random() * 500, 0.8, 0.14, 0.004, 0.07);
    },
    door() {
      burst(260, 0.8, 0.5, 0.25, 0.9, 'lowpass');
      burst(1800, 0.6, 0.08, 0.3, 0.7);
    },
  };
}
