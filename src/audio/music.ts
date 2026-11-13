// 전시관마다 다른 배경 음악의 악보. 음원 파일 없이 Web Audio 로 그때그때 지어 연주한다:
// 길게 깔리는 화음(pad) 위에, 음계 안에서 가까운 음으로 옮겨 다니는 가락(voice)을 드문드문 얹는다.
import type { MuseumId } from '../data/museums';

export interface Score {
  /** 0번 음의 주파수 (Hz) */
  root: number;
  /** 한 옥타브 안의 음계 (반음 수) */
  scale: number[];
  /** 한 박의 길이 (초) */
  step: number;
  pad: {
    /** 차례로 도는 화음. 음은 음계의 몇 번째 음인지로 적는다 (음계 길이를 넘으면 윗옥타브) */
    chords: number[][];
    /** 화음 하나가 이어지는 박 수 */
    steps: number;
    wave: OscillatorType;
    /** 저역 통과 필터 주파수: 낮을수록 어둡고 멀다 */
    cutoff: number;
    level: number;
  };
  voice: {
    wave: OscillatorType;
    attack: number;
    decay: number;
    level: number;
    /** 가락이 움직이는 범위 (음계의 몇 번째 음인지) */
    low: number;
    high: number;
    /** 한 박에 음을 낼 확률 */
    density: number;
    /** 떨림의 깊이 (센트). 가야금의 농현이나 관악기의 떨림 */
    vibrato?: number;
    /** 한 옥타브 위 배음을 얹어 종소리처럼 만든다 (0–1) */
    shimmer?: number;
  };
  echo: { time: number; feedback: number; level: number };
}

export const SCORES: Record<MuseumId, Score> = {
  // 국가유산관: 계면조에 가까운 5음 음계, 낮은 지속음 위에 뜯는 현 소리가 떨며 사라진다.
  heritage: {
    root: 146.83,
    scale: [0, 3, 5, 7, 10],
    step: 0.8,
    pad: { chords: [[0, 3], [0, 3], [-2, 2], [0, 3]], steps: 10, wave: 'sine', cutoff: 520, level: 0.045 },
    voice: { wave: 'triangle', attack: 0.004, decay: 2.6, level: 0.15, low: 5, high: 13, density: 0.42, vibrato: 22 },
    echo: { time: 0.42, feedback: 0.28, level: 0.25 },
  },
  // 예술관: 리디아 선법의 맑은 화음과, 여백이 많은 피아노 같은 가락.
  atelier: {
    root: 130.81,
    scale: [0, 2, 4, 6, 7, 9, 11],
    step: 0.95,
    pad: { chords: [[0, 4, 6, 9], [1, 5, 7, 10], [-2, 2, 4, 8], [-3, 1, 4, 7]], steps: 8, wave: 'sine', cutoff: 900, level: 0.032 },
    voice: { wave: 'sine', attack: 0.008, decay: 3.2, level: 0.13, low: 9, high: 19, density: 0.36, shimmer: 0.3 },
    echo: { time: 0.57, feedback: 0.34, level: 0.3 },
  },
  // 역사관: 장조의 따뜻한 화음 진행(I–vi–IV–V)과 느긋한 가락. 오래된 사진 같은 분위기.
  archive: {
    root: 98,
    scale: [0, 2, 4, 5, 7, 9, 11],
    step: 0.85,
    pad: { chords: [[7, 9, 11], [5, 7, 9], [3, 5, 7], [4, 6, 8]], steps: 8, wave: 'triangle', cutoff: 640, level: 0.04 },
    voice: { wave: 'triangle', attack: 0.02, decay: 2.2, level: 0.1, low: 14, high: 23, density: 0.4, vibrato: 6 },
    echo: { time: 0.38, feedback: 0.22, level: 0.2 },
  },
  // 자연사관: 도리아 선법, 나무 건반(칼림바·마림바) 같은 짧은 소리가 물방울처럼 이어진다.
  natura: {
    root: 110,
    scale: [0, 2, 3, 5, 7, 9, 10],
    step: 0.42,
    pad: { chords: [[7, 9, 11, 13], [3, 5, 7, 11], [5, 7, 9, 13], [4, 6, 8, 11]], steps: 16, wave: 'sine', cutoff: 480, level: 0.034 },
    voice: { wave: 'sine', attack: 0.003, decay: 0.9, level: 0.14, low: 14, high: 25, density: 0.46, shimmer: 0.15 },
    echo: { time: 0.63, feedback: 0.4, level: 0.35 },
  },
  // 우주·과학관: 아주 느리게 바뀌는 낮고 넓은 화음, 멀리서 길게 울리는 높은 음.
  cosmos: {
    root: 87.31,
    scale: [0, 2, 4, 6, 7, 9, 11],
    step: 1.5,
    pad: { chords: [[0, 7, 11, 13], [-2, 5, 9, 11], [1, 8, 11, 14]], steps: 8, wave: 'sawtooth', cutoff: 340, level: 0.03 },
    voice: { wave: 'sine', attack: 0.7, decay: 5.5, level: 0.07, low: 20, high: 30, density: 0.34, shimmer: 0.2 },
    echo: { time: 0.78, feedback: 0.58, level: 0.5 },
  },
  // 회화관: 직접 지은 선율이다. 믹솔리디아 선법의 느린 네 화음(I–VII–IV–I) 위에, 하프처럼 뜯는 소리가 띄엄띄엄 놓인다.
  salon: {
    root: 116.54,
    scale: [0, 2, 4, 5, 7, 9, 10],
    step: 1.05,
    pad: { chords: [[7, 9, 11, 14], [6, 8, 10, 13], [3, 5, 7, 12], [7, 9, 11, 15]], steps: 8, wave: 'triangle', cutoff: 560, level: 0.036 },
    voice: { wave: 'sine', attack: 0.006, decay: 3.6, level: 0.11, low: 12, high: 21, density: 0.3, vibrato: 4, shimmer: 0.22 },
    echo: { time: 0.66, feedback: 0.36, level: 0.32 },
  },
};

// 예술의 거리의 골목에서 들리는 음악. 직접 지은 선율이다: 가단조의 느린 3박자 여덟 마디로,
// 단조(i–iv–i–v)에서 시작해 나란한 장조(VI–III–VII–III)로 풀린다. 한 마디에 화음 하나, 그 위에 뜯는 현 소리.
export const ALLEY_SCORE: Score = {
  root: 110,
  scale: [0, 2, 3, 5, 7, 8, 10],
  step: 0.62,
  pad: {
    chords: [[7, 9, 11], [3, 5, 7], [7, 9, 11], [4, 6, 8], [5, 7, 9], [2, 4, 6], [6, 8, 10], [2, 4, 6, 9]],
    steps: 3,
    wave: 'triangle',
    cutoff: 700,
    level: 0.05,
  },
  voice: { wave: 'triangle', attack: 0.003, decay: 1.5, level: 0.2, low: 9, high: 18, density: 0.62, vibrato: 7 },
  echo: { time: 0.31, feedback: 0.2, level: 0.18 },
};

/** 음계의 몇 번째 음인지를 주파수로 바꾼다 (음수는 아랫옥타브) */
export function degreeHz(score: Score, degree: number): number {
  const size = score.scale.length;
  const octave = Math.floor(degree / size);
  const semitone = score.scale[degree - octave * size]! + octave * 12;
  return score.root * 2 ** (semitone / 12);
}

/** 다음 음: 대개 이웃한 음으로 걷고 가끔 건너뛴다. 범위 끝에 닿으면 안쪽으로 돌아선다. */
export function nextDegree(current: number, low: number, high: number, random: () => number = Math.random): number {
  const r = random();
  const size = r < 0.6 ? 1 : r < 0.88 ? 2 : 4;
  let direction = random() < 0.5 ? -1 : 1;
  if (current + direction * size > high) direction = -1;
  else if (current + direction * size < low) direction = 1;
  return Math.min(high, Math.max(low, current + direction * size));
}
