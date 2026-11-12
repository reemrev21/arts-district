import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lineSeconds } from './script';
import { createNarrator, pickVoice } from './speech';

const voice = (name: string, lang = 'ko-KR', isDefault = false, localService = true) =>
  ({ name, lang, default: isDefault, localService, voiceURI: name }) as SpeechSynthesisVoice;

class FakeUtterance {
  text: string;
  lang = '';
  voice: SpeechSynthesisVoice | null = null;
  rate = 1;
  volume = 1;
  onend: (() => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  onboundary: ((e: { charIndex: number }) => void) | null = null;
  constructor(text: string) {
    this.text = text;
  }
}

function fakeSynth(initial: SpeechSynthesisVoice[] = [voice('Yuna')]) {
  let voices = initial;
  const listeners = new Set<() => void>();
  const synth = {
    spoken: [] as FakeUtterance[],
    speaking: false,
    pending: false,
    cancel: vi.fn(() => {
      synth.speaking = false;
    }),
    speak(u: FakeUtterance) {
      synth.spoken.push(u);
      synth.speaking = true;
    },
    getVoices: () => voices,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
    setVoices(next: SpeechSynthesisVoice[]) {
      voices = next;
      listeners.forEach((fn) => fn());
    },
  };
  return synth;
}

const Utterance = FakeUtterance as unknown as typeof SpeechSynthesisUtterance;
const text = '안녕하세요, 오늘은 함께 유물을 살펴보겠습니다.';

function make(synth: ReturnType<typeof fakeSynth> | undefined, over: { audible?: boolean; rate?: number } = {}) {
  return createNarrator({
    synth: synth as unknown as SpeechSynthesis | undefined,
    Utterance,
    audible: () => over.audible ?? true,
    volume: () => 0.6,
    rate: () => over.rate ?? 1,
  });
}

async function settled(p: Promise<void>) {
  let done = false;
  void p.then(() => (done = true));
  await Promise.resolve();
  await Promise.resolve();
  return done;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('pickVoice', () => {
  it('한국어 목소리만 고르고, 없으면 null 이다', () => {
    expect(pickVoice([voice('Alex', 'en-US')])).toBeNull();
    expect(pickVoice([voice('Alex', 'en-US'), voice('Yuna', 'ko-KR')])?.name).toBe('Yuna');
    expect(pickVoice([voice('Old', 'ko_KR')])?.name).toBe('Old');
    expect(pickVoice([voice('Konkani', 'kok-IN')])).toBeNull();
  });

  it('이름에 Premium 이 든 목소리를 먼저 고른다', () => {
    const list = [voice('Plain', 'ko-KR', true), voice('Yuna (Premium)'), voice('Other')];
    expect(pickVoice(list)?.name).toBe('Yuna (Premium)');
  });

  it('고급 목소리가 없으면 default, 그것도 없으면 첫 번째를 고른다', () => {
    expect(pickVoice([voice('A'), voice('B', 'ko-KR', true)])?.name).toBe('B');
    expect(pickVoice([voice('A'), voice('B')])?.name).toBe('A');
  });

  it('장난감 목소리(Grandma, Eddy 같은 macOS 효과 목소리)는 앞에 있어도 피하고 보통 목소리를 고른다', () => {
    // macOS 는 효과 목소리를 한국어로도 내놓고, 목록 앞쪽에 오기도 한다
    const list = [voice('Grandma (한국어(대한민국))'), voice('Eddy (한국어(대한민국))'), voice('Yuna')];
    expect(pickVoice(list)?.name).toBe('Yuna');
    expect(pickVoice([voice('Rocko (Enhanced)'), voice('Yuna')])?.name).toBe('Yuna');
    expect(pickVoice([voice('Shelley', 'ko-KR', true), voice('Sora')])?.name).toBe('Sora');
    // 효과 목소리뿐이면 그래도 읽는다
    expect(pickVoice([voice('Grandpa (한국어(대한민국))')])?.name).toBe('Grandpa (한국어(대한민국))');
  });

  it('고급 목소리와 default 가 없으면 기기 안의 목소리를 네트워크 목소리보다 먼저 고른다', () => {
    expect(pickVoice([voice('Remote', 'ko-KR', false, false), voice('Local')])?.name).toBe('Local');
    expect(pickVoice([voice('Remote', 'ko-KR', false, false), voice('Local'), voice('Sys', 'ko-KR', true)])?.name).toBe(
      'Sys',
    );
  });
});

describe('createNarrator', () => {
  it('한국어 목소리로 읽고 end 에서 끝난다', async () => {
    const synth = fakeSynth();
    const n = make(synth, { rate: 1.25 });
    expect(n.voiced).toBe(true);
    const p = n.speak(text);
    expect(synth.spoken).toHaveLength(1);
    const u = synth.spoken[0];
    expect(u.text).toBe(text);
    expect(u.lang).toBe('ko-KR');
    expect(u.voice?.name).toBe('Yuna');
    expect(u.rate).toBe(1.25);
    expect(u.volume).toBe(0.6);
    expect(await settled(p)).toBe(false);
    u.onend?.();
    await p;
  });

  it('목소리가 없으면 자막 시간만큼 기다린 뒤 끝난다', async () => {
    const synth = fakeSynth([voice('Alex', 'en-US')]);
    const n = make(synth);
    expect(n.voiced).toBe(false);
    const p = n.speak(text);
    expect(synth.spoken).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(lineSeconds(text) * 1000 - 10);
    expect(await settled(p)).toBe(false);
    await vi.advanceTimersByTimeAsync(10);
    await p;
  });

  it('synth 가 없어도 끝난다', async () => {
    const n = make(undefined);
    expect(n.voiced).toBe(false);
    const p = n.speak(text);
    await vi.advanceTimersByTimeAsync(lineSeconds(text) * 1000);
    await p;
  });

  it('소리를 꺼 두면 synth.speak 를 부르지 않는다', async () => {
    const synth = fakeSynth();
    const n = make(synth, { audible: false });
    expect(n.voiced).toBe(false);
    const p = n.speak(text);
    expect(synth.spoken).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(lineSeconds(text) * 1000);
    await p;
  });

  it('end 가 오지 않으면 감시 타이머가 끝낸다', async () => {
    const synth = fakeSynth();
    const n = make(synth);
    const p = n.speak(text);
    const limit = (lineSeconds(text) * 2.5 + 3) * 1000;
    await vi.advanceTimersByTimeAsync(limit - 10);
    expect(await settled(p)).toBe(false);
    expect(synth.cancel).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(10);
    await p;
    expect(synth.cancel).toHaveBeenCalled();
  });

  it('error(synthesis-failed) 면 남은 시간을 타이머로 채우고 끝난다', async () => {
    const synth = fakeSynth();
    const n = make(synth);
    const p = n.speak(text);
    synth.spoken[0].onerror?.({ error: 'synthesis-failed' });
    expect(await settled(p)).toBe(false);
    await vi.advanceTimersByTimeAsync(lineSeconds(text) * 1000);
    await p;
  });

  it('error(interrupted/canceled) 면 바로 끝난다', async () => {
    const synth = fakeSynth();
    const n = make(synth);
    const p = n.speak(text);
    synth.spoken[0].onerror?.({ error: 'interrupted' });
    await p;
    const q = n.speak(text);
    synth.spoken[1].onerror?.({ error: 'canceled' });
    await q;
  });

  it('소리를 꺼서 읽던 문장이 끊기면(interrupted) 그 자막의 남은 시간만큼 기다린 뒤 끝난다', async () => {
    const synth = fakeSynth();
    let on = true;
    const n = createNarrator({
      synth: synth as unknown as SpeechSynthesis,
      Utterance,
      audible: () => on,
      volume: () => 0.6,
      rate: () => 1,
    });
    const p = n.speak(text);
    const total = lineSeconds(text) * 1000;
    await vi.advanceTimersByTimeAsync(1000);
    on = false;
    synth.spoken[0].onerror?.({ error: 'interrupted' });
    expect(await settled(p)).toBe(false);
    await vi.advanceTimersByTimeAsync(total - 1000 - 10);
    expect(await settled(p)).toBe(false);
    await vi.advanceTimersByTimeAsync(10);
    await p;
  });

  it('silence 는 읽던 목소리를 멈추고, 그 자막은 남은 시간만큼 둔 뒤 끝낸다(음량을 0 으로 내린 경우)', async () => {
    const synth = fakeSynth();
    const n = make(synth);
    const p = n.speak(text);
    const total = lineSeconds(text) * 1000;
    await vi.advanceTimersByTimeAsync(1000);
    n.silence();
    expect(synth.cancel).toHaveBeenCalledTimes(1);
    // 합성기를 비워 생기는 interrupted 와 늦은 end 는 자막을 일찍 끝내지 않는다
    synth.spoken[0].onerror?.({ error: 'interrupted' });
    synth.spoken[0].onend?.();
    expect(await settled(p)).toBe(false);
    await vi.advanceTimersByTimeAsync(total - 1000 - 10);
    expect(await settled(p)).toBe(false);
    await vi.advanceTimersByTimeAsync(10);
    await p;
    expect(vi.getTimerCount()).toBe(0);
  });

  it('silence 는 읽는 중이 아니면(자막 전용, 대기 없음) 아무것도 바꾸지 않는다', async () => {
    const synth = fakeSynth();
    const n = make(synth, { audible: false });
    expect(() => n.silence()).not.toThrow();
    const p = n.speak(text);
    n.silence();
    expect(synth.cancel).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(lineSeconds(text) * 1000);
    await p;
  });

  it('cancel 은 synth.cancel 을 부르고 대기 중인 speak 를 끝내며, 두 번 불러도 안전하다', async () => {
    const synth = fakeSynth();
    const n = make(synth);
    const p = n.speak(text);
    n.cancel();
    await p;
    expect(synth.cancel).toHaveBeenCalledTimes(1);
    expect(() => n.cancel()).not.toThrow();
    expect(vi.getTimerCount()).toBe(0);
    // 취소된 발화의 늦은 end 는 아무 일도 일으키지 않는다
    expect(() => synth.spoken[0].onend?.()).not.toThrow();
  });

  it('자막 전용 대기도 cancel 로 끝나고 타이머가 남지 않는다', async () => {
    const n = make(undefined);
    const p = n.speak(text);
    n.cancel();
    await p;
    expect(vi.getTimerCount()).toBe(0);
  });

  it('speak 를 겹쳐 부르면 앞의 것을 끝내고, 앞 발화의 늦은 콜백은 뒤의 것에 영향이 없다', async () => {
    const synth = fakeSynth();
    const n = make(synth);
    const first = n.speak('첫 문장입니다.');
    const second = n.speak('둘째 문장입니다.');
    await first;
    expect(synth.cancel).toHaveBeenCalledTimes(1);
    synth.spoken[0].onend?.();
    synth.spoken[0].onerror?.({ error: 'canceled' });
    synth.spoken[0].onerror?.({ error: 'synthesis-failed' });
    expect(await settled(second)).toBe(false);
    synth.spoken[1].onend?.();
    await second;
  });

  it('읽는 중이 아니면 speak 앞에서 synth.cancel 을 부르지 않는다', async () => {
    const synth = fakeSynth();
    const n = make(synth);
    const p = n.speak(text);
    expect(synth.cancel).not.toHaveBeenCalled();
    synth.speaking = false;
    synth.spoken[0].onend?.();
    await p;
    const q = n.speak(text);
    expect(synth.cancel).not.toHaveBeenCalled();
    synth.spoken[1].onend?.();
    await q;
  });

  it('end 와 interrupted 오류 뒤에는 타이머가 남지 않는다', async () => {
    const synth = fakeSynth();
    const n = make(synth);
    const p = n.speak(text);
    synth.spoken[0].onend?.();
    await p;
    expect(vi.getTimerCount()).toBe(0);
    const q = n.speak(text);
    synth.spoken[1].onerror?.({ error: 'interrupted' });
    await q;
    expect(vi.getTimerCount()).toBe(0);
  });

  it('배속은 자막 전용 타이머와 감시 타이머에 반영된다', async () => {
    const fast = make(undefined, { rate: 2 });
    const p = fast.speak(text);
    await vi.advanceTimersByTimeAsync((lineSeconds(text, 2) * 1000) - 10);
    expect(await settled(p)).toBe(false);
    await vi.advanceTimersByTimeAsync(10);
    await p;

    const synth = fakeSynth();
    const n = make(synth, { rate: 2 });
    const q = n.speak(text);
    const limit = (lineSeconds(text, 2) * 2.5 + 3) * 1000;
    await vi.advanceTimersByTimeAsync(limit - 10);
    expect(await settled(q)).toBe(false);
    await vi.advanceTimersByTimeAsync(10);
    await q;
  });

  it('읽다가 중간에 error 가 나면 남은 시간만 기다린다', async () => {
    const synth = fakeSynth();
    const n = make(synth);
    const p = n.speak(text);
    const total = lineSeconds(text) * 1000;
    await vi.advanceTimersByTimeAsync(total / 2);
    synth.spoken[0].onerror?.({ error: 'synthesis-failed' });
    await vi.advanceTimersByTimeAsync(total / 2 - 10);
    expect(await settled(p)).toBe(false);
    await vi.advanceTimersByTimeAsync(10);
    await p;
    expect(vi.getTimerCount()).toBe(0);
  });

  it('retune 은 읽던 문장을 마지막으로 읽은 낱말부터 새 속도로 다시 읽는다', async () => {
    const synth = fakeSynth();
    const over = { rate: 1 };
    const n = make(synth, over);
    const p = n.speak(text);
    const first = synth.spoken[0];
    const at = text.indexOf('함께');
    first.onboundary!({ charIndex: at });
    over.rate = 1.5;
    n.retune();
    expect(synth.cancel).toHaveBeenCalledTimes(1);
    // 앞 발화의 늦은 콜백은 문장을 끝내지 못한다
    expect(first.onend).toBeNull();
    expect(first.onerror).toBeNull();
    await vi.advanceTimersByTimeAsync(100);
    expect(synth.spoken).toHaveLength(2);
    expect(synth.spoken[1].text).toBe(text.slice(at));
    expect(synth.spoken[1].rate).toBe(1.5);
    expect(await settled(p)).toBe(false);
    // 이어 읽는 조각의 낱말 자리는 문장 기준으로 더해진다
    synth.spoken[1].onboundary!({ charIndex: 3 });
    over.rate = 2;
    n.retune();
    await vi.advanceTimersByTimeAsync(100);
    expect(synth.spoken[2].text).toBe(text.slice(at + 3));
    expect(synth.spoken[2].rate).toBe(2);
    synth.spoken[2].onend!();
    expect(await settled(p)).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('낱말 자리를 알려 주지 않는 목소리는 retune 때 문장 처음부터 다시 읽는다', async () => {
    const synth = fakeSynth();
    const over = { rate: 1 };
    const n = make(synth, over);
    const p = n.speak(text);
    over.rate = 0.75;
    n.retune();
    await vi.advanceTimersByTimeAsync(100);
    expect(synth.spoken[1].text).toBe(text);
    expect(synth.spoken[1].rate).toBe(0.75);
    n.cancel();
    expect(await settled(p)).toBe(true);
  });

  it('낱말 자리를 알려 주지 않는 목소리는 지나간 시간으로 읽은 자리를 어림해 그 낱말의 처음부터 이어 읽는다', async () => {
    const synth = fakeSynth();
    const over = { rate: 1 };
    const n = make(synth, over);
    const p = n.speak(text);
    const full = lineSeconds(text, 1) * 1000;
    await vi.advanceTimersByTimeAsync(full / 2);
    over.rate = 1.5;
    n.retune();
    await vi.advanceTimersByTimeAsync(100);
    const rest = synth.spoken[1].text;
    const at = text.length - rest.length;
    expect(text.endsWith(rest)).toBe(true);
    // 문장 처음이 아니라 절반 언저리의 낱말 처음부터 읽고, 어림한 자리를 넘겨 건너뛰지 않는다
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThanOrEqual(Math.floor(text.length / 2));
    expect(at === 0 || text[at - 1] === ' ').toBe(true);
    expect(synth.spoken[1].rate).toBe(1.5);
    synth.spoken[1].onend!();
    await p;
  });

  it('retune 뒤 다시 읽기 전에 cancel 하면 다시 읽지 않고, 읽는 문장이 없을 때의 retune 은 아무것도 하지 않는다', async () => {
    const synth = fakeSynth();
    const n = make(synth);
    const p = n.speak(text);
    n.retune();
    n.cancel();
    await vi.advanceTimersByTimeAsync(500);
    expect(synth.spoken).toHaveLength(1);
    expect(await settled(p)).toBe(true);
    n.retune();
    await vi.advanceTimersByTimeAsync(500);
    expect(synth.spoken).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('자막으로만 진행할 때 retune 은 남은 글만큼을 새 속도로 기다린다', async () => {
    const over = { audible: false, rate: 1 };
    const n = make(fakeSynth(), over);
    const p = n.speak(text);
    const full = lineSeconds(text, 1) * 1000;
    const half = Math.round(full / 2);
    await vi.advanceTimersByTimeAsync(half);
    over.rate = 2;
    n.retune();
    const left = lineSeconds(text.slice(Math.floor(text.length * (half / full))), 2) * 1000;
    expect(left).toBeLessThan(full - half);
    await vi.advanceTimersByTimeAsync(left - 50);
    expect(await settled(p)).toBe(false);
    await vi.advanceTimersByTimeAsync(100);
    expect(await settled(p)).toBe(true);
  });

  it('getVoices 가 처음엔 비어 있다가 나중에 채워지면 그때부터 소리로 읽는다', async () => {
    const synth = fakeSynth([]);
    const n = make(synth);
    expect(n.voiced).toBe(false);
    const p = n.speak(text);
    expect(synth.spoken).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(lineSeconds(text) * 1000);
    await p;
    synth.setVoices([voice('Yuna')]);
    expect(n.voiced).toBe(true);
    const q = n.speak(text);
    expect(synth.spoken).toHaveLength(1);
    synth.spoken[0].onend?.();
    await q;
  });

  it('missingVoice 는 synth 는 있고 한국어 목소리가 없을 때만 true 다', () => {
    expect(make(undefined).missingVoice).toBe(false);
    expect(make(fakeSynth([voice('Alex', 'en-US')])).missingVoice).toBe(true);
    expect(make(fakeSynth([voice('Yuna')])).missingVoice).toBe(false);
  });
});
