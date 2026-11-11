// 도슨트 말하기: 브라우저 내장 음성 합성(speechSynthesis)으로 읽고, 쓸 수 없으면 자막 시간만큼 기다린다.
import { lineSeconds } from './script';

export interface Narrator {
  /** 문장을 읽는다(또는 자막 시간만큼 기다린다). 끝나거나 끊기면 resolve */
  speak(text: string): Promise<void>;
  cancel(): void;
  /** 읽던 목소리만 멈춘다(음량을 0 으로 내림 등). 그 문장은 자막 시간 중 남은 만큼 기다린 뒤 끝난다 */
  silence(): void;
  /** 지금 소리로 읽을 수 있는지(한국어 목소리가 있고 소리가 켜져 있음) */
  readonly voiced: boolean;
  /** 음성 합성은 되는데 한국어 목소리가 없는지(안내용) */
  readonly missingVoice: boolean;
}

const BETTER_NAME = /Premium|Enhanced|Natural|Neural|Google/i;
/** macOS 의 효과 목소리(할머니·장난감 소리 등). 한국어로도 나오고 목록 앞에 오기도 해 해설에는 피한다 */
const NOVELTY = [
  'Albert', 'Bad News', 'Bahh', 'Bells', 'Boing', 'Bubbles', 'Cellos', 'Eddy', 'Flo', 'Good News', 'Grandma', 'Grandpa',
  'Jester', 'Organ', 'Reed', 'Rocko', 'Sandy', 'Shelley', 'Superstar', 'Trinoids', 'Whisper', 'Wobble', 'Zarvox',
];
const NOVELTY_NAME = new RegExp(`^(?:${NOVELTY.join('|')})\\b`, 'i');

/**
 * 한국어 목소리만 고른다. 효과 목소리를 빼고 고급 이름 → default → 기기 안의 목소리 → 아무거나 순으로,
 * 효과 목소리뿐이면 그중 default → 첫 번째
 */
export function pickVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const korean = voices.filter((v) => /^ko(?:[-_]|$)/i.test(v.lang));
  if (korean.length === 0) return null;
  const plain = korean.filter((v) => !NOVELTY_NAME.test(v.name));
  return (
    plain.find((v) => BETTER_NAME.test(v.name)) ??
    plain.find((v) => v.default) ??
    plain.find((v) => v.localService) ??
    plain[0] ??
    korean.find((v) => v.default) ??
    korean[0]
  );
}

interface Options {
  synth?: SpeechSynthesis;
  Utterance?: typeof SpeechSynthesisUtterance;
  /** 소리 버튼이 켜져 있고 음량이 0 이 아닌지 */
  audible: () => boolean;
  /** 0–1 */
  volume: () => number;
  rate: () => number;
}

interface Pending {
  finish: () => void;
  /** 끝날 때까지 발화를 붙들어 둔다(Chrome 이 지우면 end 가 오지 않는 문제를 막음) */
  utterance?: SpeechSynthesisUtterance;
  /** 소리로 읽는 중일 때만 있다: 목소리를 떼어 내고 자막의 남은 시간만큼 기다리게 바꾼다 */
  mute?: () => void;
}

export function createNarrator(options: Options): Narrator {
  const synth = options.synth ?? (typeof window !== 'undefined' ? window.speechSynthesis : undefined);
  const Utterance =
    options.Utterance ?? (typeof window !== 'undefined' ? window.SpeechSynthesisUtterance : undefined);

  // 목소리 목록은 늦게 채워지는 브라우저가 있어 voiceschanged 뒤와 speak 때마다 다시 읽는다.
  let voice: SpeechSynthesisVoice | null = null;
  const refreshVoice = () => {
    voice = synth ? pickVoice(synth.getVoices()) : null;
  };
  refreshVoice();
  synth?.addEventListener?.('voiceschanged', refreshVoice);

  let current: Pending | null = null;

  const finishCurrent = () => {
    const pending = current;
    current = null;
    pending?.finish();
  };

  const cancel = () => {
    synth?.cancel();
    finishCurrent();
  };

  const silence = () => {
    const pending = current;
    if (!pending?.mute) return;
    // 콜백을 먼저 떼어 내야 합성기를 비울 때 오는 interrupted 가 자막을 일찍 끝내지 않는다
    pending.mute();
    synth?.cancel();
  };

  const speak = (text: string): Promise<void> => {
    // 읽는 중이거나 대기 중일 때만 합성기를 비운다(곧바로 이어 읽는 speak 를 버리는 브라우저가 있음)
    if (synth && (synth.speaking || synth.pending)) synth.cancel();
    finishCurrent();
    refreshVoice();
    const rate = options.rate();
    const subtitleMs = lineSeconds(text, rate) * 1000;

    return new Promise<void>((resolve) => {
      const timers = new Set<ReturnType<typeof setTimeout>>();
      let done = false;
      const pending: Pending = {
        finish: () => {
          if (done) return;
          done = true;
          timers.forEach(clearTimeout);
          timers.clear();
          pending.utterance = undefined;
          pending.mute = undefined;
          if (current === pending) current = null;
          resolve();
        },
      };
      const wait = (ms: number) => {
        timers.add(setTimeout(pending.finish, ms));
      };
      current = pending;

      if (!synth || !Utterance || !voice || !options.audible()) {
        wait(subtitleMs);
        return;
      }

      const startedAt = Date.now();
      const u = new Utterance(text);
      pending.utterance = u;
      u.lang = 'ko-KR';
      u.voice = voice;
      u.rate = rate;
      u.volume = options.volume();
      u.onend = () => pending.finish();
      pending.mute = () => {
        pending.mute = undefined;
        u.onend = null;
        u.onerror = null;
        timers.forEach(clearTimeout);
        timers.clear();
        wait(Math.max(0, subtitleMs - (Date.now() - startedAt)));
      };
      u.onerror = (e) => {
        if (done) return;
        // 소리를 꺼서 끊긴 것이면 아래처럼 자막을 남은 시간만큼 더 보여 준다.
        if ((e.error === 'interrupted' || e.error === 'canceled') && options.audible()) {
          pending.finish();
          return;
        }
        // 읽기에 실패하면 자막 시간 중 남은 만큼만 기다린다.
        timers.forEach(clearTimeout);
        timers.clear();
        wait(Math.max(0, subtitleMs - (Date.now() - startedAt)));
      };
      // 감시 타이머: end 가 끝내 오지 않는 브라우저에서 도슨트가 멈추지 않게 한다.
      timers.add(
        setTimeout(
          () => {
            if (done) return;
            synth.cancel();
            pending.finish();
          },
          (lineSeconds(text, rate) * 2.5 + 3) * 1000,
        ),
      );
      synth.speak(u);
    });
  };

  return {
    speak,
    cancel,
    silence,
    get voiced() {
      return !!synth && !!Utterance && voice !== null && options.audible();
    },
    get missingVoice() {
      return !!synth && voice === null;
    },
  };
}
