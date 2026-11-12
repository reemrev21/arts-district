import { describe, expect, it } from 'vitest';
import { ART_STREET_ENV, ART_TINTS, artStreetUrl, filesFor, paintOf, readLoadList, type LoadList } from './artStreetFiles';

const LIST: LoadList = {
  lightRange: 4,
  common: ['slice.glb', 'probe.hdr', 'sky.webp'],
  low: { light: 'light_1k.webp', maps: ['c'] },
  medium: { light: 'light_2k.webp', maps: ['c', 'n', 'orm'] },
  high: { light: 'light_4k.webp', maps: ['c', 'n', 'orm'] },
  materials: ['cobble', 'paving'],
};
const answer = (status: number, body: unknown): typeof fetch =>
  (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
/** filesFor 가 고른 파일 이름을 모두 편다. */
const picked = (files: ReturnType<typeof filesFor>): string[] =>
  [files.scene, files.probe, files.sky, files.light, ...Object.values(files.textures).flatMap((maps) => Object.values(maps))].sort();
/** load.json 이 말하는 그 품질의 파일(용량 테스트와 같은 계산). */
const listed = (list: LoadList, tier: 'low' | 'medium' | 'high'): string[] =>
  [...list.common, list[tier].light, ...list.materials.flatMap((m) => list[tier].maps.map((map) => `tex/${m}_${map}.webp`))].sort();

describe('readLoadList', () => {
  it('404 면 "예술의 거리 에셋을 찾을 수 없다"를 담아 던진다', async () => {
    await expect(readLoadList(answer(404, {}))).rejects.toThrow('예술의 거리 에셋을 찾을 수 없다');
  });
  it('lightRange·common·세 품질·materials 가운데 하나라도 없으면 던진다', async () => {
    for (const key of ['lightRange', 'common', 'low', 'medium', 'high', 'materials'] as const) {
      const broken: Partial<LoadList> = { ...LIST };
      delete broken[key];
      await expect(readLoadList(answer(200, broken)), key).rejects.toThrow(key);
    }
  });
  it('모양이 맞으면 그대로 돌려준다', async () => {
    await expect(readLoadList(answer(200, LIST))).resolves.toEqual(LIST);
  });
  it('JSON 이 아닌 답(개발 서버가 대신 준 HTML)이면 찾을 수 없다고 던진다', async () => {
    const html = (async () => new Response('<!doctype html>', { status: 200 })) as unknown as typeof fetch;
    await expect(readLoadList(html)).rejects.toThrow('예술의 거리 에셋을 찾을 수 없다');
  });
  it('lightRange 가 0 이하이거나 숫자가 아니면 던진다', async () => {
    await expect(readLoadList(answer(200, { ...LIST, lightRange: 0 }))).rejects.toThrow('lightRange');
    await expect(readLoadList(answer(200, { ...LIST, lightRange: '4' }))).rejects.toThrow('lightRange');
  });
});

describe('filesFor', () => {
  it('보통 품질은 light_2k 와 재질마다 c·n·orm 세 장', () => {
    const files = filesFor(LIST, 'medium', 8192);
    expect(files.light).toBe('light_2k.webp');
    expect(files.textures.cobble).toEqual({ c: 'tex/cobble_c.webp', n: 'tex/cobble_n.webp', orm: 'tex/cobble_orm.webp' });
    expect(Object.keys(files.textures)).toEqual(['cobble', 'paving']);
  });
  it('낮음 품질은 light_1k 와 재질마다 c 한 장', () => {
    const files = filesFor(LIST, 'low', 8192);
    expect(files.light).toBe('light_1k.webp');
    expect(files.textures.paving).toEqual({ c: 'tex/paving_c.webp' });
  });
  it('높음 품질이라도 maxTextureSize 가 4096 보다 작으면 보통 품질의 구운 빛을 고른다', () => {
    expect(filesFor(LIST, 'high', 2048).light).toBe('light_2k.webp');
    expect(filesFor(LIST, 'high', 4096).light).toBe('light_4k.webp');
  });
  it('고른 파일의 합은 load.json 이 말하는 그 품질의 파일과 같다', () => {
    for (const tier of ['low', 'medium', 'high'] as const) expect(picked(filesFor(LIST, tier, 8192)), tier).toEqual(listed(LIST, tier));
  });
  it('장면·반사·하늘은 common 에서 확장자로 찾는다', () => {
    const files = filesFor({ ...LIST, common: ['sky.webp', 'probe.hdr', 'slice.glb'] }, 'medium', 8192);
    expect([files.scene, files.probe, files.sky]).toEqual(['slice.glb', 'probe.hdr', 'sky.webp']);
  });
});

describe('ART_STREET_ENV', () => {
  it('실외이고, 해의 세기는 0', () => {
    expect(ART_STREET_ENV.indoor).toBe(false);
    expect(ART_STREET_ENV.sunIntensity).toBe(0);
  });
});

describe('artStreetUrl', () => {
  it('사이트의 기준 경로 아래 artstreet/ 를 가리킨다', () => {
    expect(artStreetUrl('load.json')).toBe(`${import.meta.env.BASE_URL}artstreet/load.json`);
  });
});

describe('paintOf', () => {
  it('"plaster@rose" 는 plaster 의 그림을 쓰고 rose 색을 곱한다', () => {
    expect(paintOf('plaster@rose')).toEqual({ base: 'plaster', tint: ART_TINTS.rose });
  });
  it('@ 가 없는 이름은 그대로이고 색을 곱하지 않는다', () => {
    expect(paintOf('cobble')).toEqual({ base: 'cobble', tint: null });
  });
  it('모르는 색 이름은 색을 곱하지 않는다', () => {
    expect(paintOf('plaster@nope')).toEqual({ base: 'plaster', tint: null });
  });
  it('벽 색은 아이보리·모래·테라코타를 가운데에 둔 여섯 가지', () => {
    expect(Object.keys(ART_TINTS).sort()).toEqual(['cream', 'ivory', 'ochre', 'rose', 'sand', 'terracotta']);
  });
});
