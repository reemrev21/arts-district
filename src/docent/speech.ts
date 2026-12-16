// 도슨트 말하기: 브라우저 내장 음성 합성(speechSynthesis)으로 읽고, 쓸 수 없으면 자막 시간만큼 기다린다.
import { lang, type Lang } from '../i18n/lang';
import { lineSeconds } from './script';

export interface Narrator {
  /** 문장을 읽는다(또는 자막 시간만큼 기다린다). 끝나거나 끊기면 resolve */
  speak(text: string): Promise<void>;
  cancel(): void;
  /** 읽던 목소리만 멈춘다(음량을 0 으로 내림 등). 그 문장은 자막 시간 중 남은 만큼 기다린 뒤 끝난다 */
  silence(): void;
  /**
   * 속도가 바뀌었다: 읽던 문장을 마지막으로 읽은 낱말부터 새 속도로 이어 읽는다.
   * 낱말 자리를 알려 주지 않는 목소리는 지나간 시간으로 읽은 자리를 어림해 그 낱말의 처음부터 읽는다
   */
  retune(): void;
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

/** 대본 언어마다 목소리에 붙이는 언어 태그 */
export const SPEECH_LANG: Record<Lang, string> = { ko: 'ko-KR', en: 'en-US' };

/**
 * 대본 언어(기본은 이 페이지의 언어)의 목소리만 고른다. 효과 목소리를 빼고 고급 이름 → default → 기기 안의 목소리 → 아무거나 순으로,
 * 효과 목소리뿐이면 그중 default → 첫 번째
 */
export function pickVoice(voices: SpeechSynthesisVoice[], language: Lang = lang): SpeechSynthesisVoice | null {
  const prefix = new RegExp(`^${language}(?:[-_]|$)`, 'i');
  const korean = voices.filter((v) => prefix.test(v.lang));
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
  /** 끝나지 않은 문장을 새 속도로 이어 읽는다 */
  retune?: () => void;
}

/** 속도를 바꿔 다시 읽기 전의 쉼(ms) */
const RETUNE_GAP_MS = 60;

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

    return new Promise<void>((resolve) => {
      const timers = new Set<ReturnType<typeof setTimeout>>();
      let done = false;
      const clear = () => {
        timers.forEach(clearTimeout);
        timers.clear();
      };
      const pending: Pending = {
        finish: () => {
          if (done) return;
          done = true;
          clear();
          pending.utterance = undefined;
          pending.mute = undefined;
          pending.retune = undefined;
          if (current === pending) current = null;
          resolve();
        },
      };
      const wait = (ms: number) => {
        timers.add(setTimeout(pending.finish, ms));
      };
      current = pending;

      /** 지금 읽는 조각이 문장의 몇 번째 글자에서 시작했는지 */
      let from = 0;
      /** 목소리가 마지막으로 알려 온 낱말의 자리(문장 기준) */
      let spoken = 0;
      /** 지금 조각에서 목소리가 낱말 자리를 한 번이라도 알려 왔는지 */
      let bounded = false;
      /** 목소리가 실제로 소리를 내기 시작한 때(아직이면 0) */
      let voicedAt = 0;
      let startedAt = 0;
      let subtitleMs = 0;
      const remaining = () => Math.max(0, subtitleMs - (Date.now() - startedAt));

      /** 문장의 at 번째 글자부터 지금 속도로 읽는다(또는 그만큼의 자막 시간을 기다린다) */
      const start = (at: number) => {
        clear();
        from = spoken = at;
        bounded = false;
        voicedAt = 0;
        const rest = text.slice(at);
        const rate = options.rate();
        startedAt = Date.now();
        subtitleMs = lineSeconds(rest, rate) * 1000;
        pending.utterance = undefined;
        pending.mute = undefined;

        if (!synth || !Utterance || !voice || !options.audible()) {
          wait(subtitleMs);
          return;
        }

        const u = new Utterance(rest);
        pending.utterance = u;
        u.lang = SPEECH_LANG[lang];
        u.voice = voice;
        u.rate = rate;
        u.volume = options.volume();
        u.onend = () => pending.finish();
        u.onstart = () => {
          if (pending.utterance === u) voicedAt = Date.now();
        };
        u.onboundary = (e) => {
          if (pending.utterance !== u || typeof e.charIndex !== 'number') return;
          bounded = true;
          spoken = at + e.charIndex;
        };
        const detach = () => {
          u.onstart = null;
          u.onend = null;
          u.onerror = null;
          u.onboundary = null;
        };
        pending.mute = () => {
          pending.mute = undefined;
          pending.utterance = undefined;
          detach();
          clear();
          wait(remaining());
        };
        u.onerror = (e) => {
          if (done) return;
          // 소리를 꺼서 끊긴 것이면 아래처럼 자막을 남은 시간만큼 더 보여 준다.
          if ((e.error === 'interrupted' || e.error === 'canceled') && options.audible()) {
            pending.finish();
            return;
          }
          // 읽기에 실패하면 자막 시간 중 남은 만큼만 기다린다.
          clear();
          wait(remaining());
        };
        // 감시 타이머: end 가 끝내 오지 않는 브라우저에서 도슨트가 멈추지 않게 한다.
        timers.add(
          setTimeout(
            () => {
              if (done) return;
              synth.cancel();
              pending.finish();
            },
            (lineSeconds(rest, rate) * 2.5 + 3) * 1000,
          ),
        );
        synth.speak(u);
      };

      /**
       * 낱말 자리를 알려 주지 않는 목소리(한국어 목소리 대부분)가 어디까지 읽었는지 지나간 시간으로 어림한다.
       * 읽던 낱말의 처음으로 물려, 건너뛰기보다 한두 낱말을 다시 듣게 한다
       */
      const guess = () => {
        const since = voicedAt || startedAt;
        const read = subtitleMs > 0 ? Math.min(1, (Date.now() - since) / subtitleMs) : 0;
        const reached = Math.min(text.length - 1, from + Math.floor((text.length - from) * read));
        return Math.max(from, text.lastIndexOf(' ', reached) + 1);
      };

      pending.retune = () => {
        if (done) return;
        const u = pending.utterance;
        if (!u) {
          // 자막으로만 진행 중: 지나간 시간만큼 읽은 것으로 보고 남은 글을 새 속도로 기다린다
          const rest = text.length - from;
          const read = subtitleMs > 0 ? Math.min(1, (Date.now() - startedAt) / subtitleMs) : 1;
          start(from + Math.floor(rest * read));
          return;
        }
        // 읽던 발화의 콜백을 떼어 낸 뒤 비워야 interrupted 가 문장을 끝내지 않는다
        u.onstart = null;
        u.onend = null;
        u.onerror = null;
        u.onboundary = null;
        pending.utterance = undefined;
        pending.mute = undefined;
        clear();
        synth?.cancel();
        const at = bounded ? spoken : guess();
        // 비우자마자 이어 읽으면 버리는 브라우저가 있어 한 박자 쉰다
        timers.add(setTimeout(() => start(at), RETUNE_GAP_MS));
      };

      start(0);
    });
  };

  const retune = () => current?.retune?.();

  return {
    speak,
    cancel,
    silence,
    retune,
    get voiced() {
      return !!synth && !!Utterance && voice !== null && options.audible();
    },
    get missingVoice() {
      return !!synth && voice === null;
    },
  };
}
