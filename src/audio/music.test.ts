import { describe, expect, it } from 'vitest';
import { ALL_MUSEUMS } from '../data/museums';
import { ALLEY_SCORE, SCORES, degreeHz, nextDegree } from './music';

describe('전시관 음악', () => {
  it('박물관마다 악보가 있고 서로 다르다', () => {
    const seen = new Set<string>();
    for (const museum of ALL_MUSEUMS) {
      const score = SCORES[museum.id];
      expect(score, museum.id).toBeDefined();
      seen.add(JSON.stringify(score));
    }
    expect(seen.size).toBe(ALL_MUSEUMS.length);
  });

  it('모든 음이 편하게 들리는 높이 안에 있다', () => {
    for (const [id, score] of Object.entries(SCORES)) {
      const degrees = [...score.pad.chords.flat(), score.voice.low, score.voice.high];
      for (const degree of degrees) {
        const hz = degreeHz(score, degree);
        expect(hz, `${id} ${degree}`).toBeGreaterThan(40);
        expect(hz, `${id} ${degree}`).toBeLessThan(2200);
      }
      expect(score.voice.low).toBeLessThan(score.voice.high);
    }
  });

  it('ALLEY_SCORE 는 다른 박물관의 악보와 같은 모양이다', () => {
    expect(degreeHz(ALLEY_SCORE, 0)).toBeGreaterThan(0);
    expect(Object.keys(ALLEY_SCORE).sort()).toEqual(Object.keys(SCORES.heritage).sort());
    for (const degree of [...ALLEY_SCORE.pad.chords.flat(), ALLEY_SCORE.voice.low, ALLEY_SCORE.voice.high]) {
      expect(degreeHz(ALLEY_SCORE, degree)).toBeGreaterThan(40);
      expect(degreeHz(ALLEY_SCORE, degree)).toBeLessThan(2200);
    }
  });

  it('골목 음악은 느린 3박자 여덟 마디이고 단조로 시작해 장조로 풀린다', () => {
    const { pad, scale, step } = ALLEY_SCORE;
    expect(pad.steps).toBe(3);
    expect(pad.chords).toHaveLength(8);
    expect(step).toBeGreaterThanOrEqual(0.55);
    /** 화음의 밑음에서 셋째 음까지의 반음 수: 3 은 단조, 4 는 장조 */
    const third = (chord: number[]) => {
      const semi = (degree: number) => scale[((degree % scale.length) + scale.length) % scale.length]! + Math.floor(degree / scale.length) * 12;
      return semi(chord[1]!) - semi(chord[0]!);
    };
    expect(third(pad.chords[0]!)).toBe(3);
    expect(third(pad.chords.at(-1)!)).toBe(4);
  });

  it('음계의 번호를 주파수로 바꾼다', () => {
    const score = SCORES.heritage;
    expect(degreeHz(score, 0)).toBeCloseTo(score.root);
    expect(degreeHz(score, score.scale.length)).toBeCloseTo(score.root * 2);
    expect(degreeHz(score, -score.scale.length)).toBeCloseTo(score.root / 2);
    expect(degreeHz(score, 3)).toBeCloseTo(score.root * 2 ** (7 / 12));
  });

  it('가락은 범위를 벗어나지 않는다', () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let degree = 10;
    for (let i = 0; i < 500; i++) {
      degree = nextDegree(degree, 8, 12, random);
      expect(degree).toBeGreaterThanOrEqual(8);
      expect(degree).toBeLessThanOrEqual(12);
    }
  });
});
