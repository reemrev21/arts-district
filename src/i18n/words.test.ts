import { describe, expect, it } from 'vitest';
import layout from '../../data/artstreet-layout.json';
import manifest from '../../data/manifest.json';
import paintings from '../../data/paintings.json';
import { FACT_LABELS_EN, STREET_TEXT_EN } from './words';

const HANGUL = /[ㄱ-ㆎ가-힣]/;

/** JSON 안의 모든 문자열 */
function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const one of value) strings(one, out);
  else if (value && typeof value === 'object') for (const one of Object.values(value)) strings(one, out);
  return out;
}

describe('영어 화면의 이름표', () => {
  it('유물과 그림의 모든 항목 이름에 영어 이름이 있다', () => {
    const labels = new Set<string>();
    for (const one of [...manifest, ...paintings] as { facts?: string[][] }[]) for (const [label] of one.facts ?? []) labels.add(label);
    expect(labels.size).toBeGreaterThan(0);
    expect([...labels].filter((label) => !(label in FACT_LABELS_EN))).toEqual([]);
  });

  it('예술의 거리 배치에 적힌 한국어 글에 모두 영어 글이 있다', () => {
    const korean = [...new Set(strings(layout).filter((text) => HANGUL.test(text)))];
    expect(korean.length).toBeGreaterThan(0);
    expect(korean.filter((text) => !(text in STREET_TEXT_EN))).toEqual([]);
  });

  it('영어 이름표에는 한글이 없다', () => {
    expect(Object.values({ ...FACT_LABELS_EN, ...STREET_TEXT_EN }).filter((text) => HANGUL.test(text))).toEqual([]);
  });
});
