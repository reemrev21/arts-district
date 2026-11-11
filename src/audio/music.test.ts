import { describe, expect, it } from 'vitest';
import { MUSEUMS } from '../data/museums';
import { SCORES, degreeHz, nextDegree } from './music';

describe('전시관 음악', () => {
  it('박물관마다 악보가 있고 서로 다르다', () => {
    const seen = new Set<string>();
    for (const museum of MUSEUMS) {
      const score = SCORES[museum.id];
      expect(score, museum.id).toBeDefined();
      seen.add(JSON.stringify(score));
    }
    expect(seen.size).toBe(MUSEUMS.length);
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
