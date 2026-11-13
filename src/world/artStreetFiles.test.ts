import { describe, expect, it } from 'vitest';
import { ART_STREET_ENV, artStreetUrl, colorMapsOf, filesFor, filesToFetch, readLoadList, type LoadList } from './artStreetFiles';

const LIST: LoadList = {
  lightRange: 4,
  common: ['street.glb', 'probe.hdr', 'sky.webp'],
  zones: ['a1', 'b'],
  low: { light: 'light_{zone}_1k.webp', maps: ['c'] },
  medium: { light: 'light_{zone}_2k.webp', maps: ['c', 'n', 'orm'] },
  high: { light: 'light_{zone}_4k.webp', maps: ['c', 'n', 'orm'] },
  materials: ['cobble', 'paving'],
};
const answer = (status: number, body: unknown): typeof fetch =>
  (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
/** filesFor 가 고른 파일 이름을 모두 편다. */
const picked = (files: ReturnType<typeof filesFor>): string[] =>
  [files.scene, files.probe, files.sky, ...Object.values(files.lights), ...Object.values(files.textures).flatMap((maps) => Object.values(maps))].sort();
/** load.json 이 말하는 그 품질의 파일(용량 테스트와 같은 계산). */
const listed = (list: LoadList, tier: 'low' | 'medium' | 'high'): string[] =>
  [...list.common, ...list.zones.map((zone) => list[tier].light.replace('{zone}', zone)), ...list.materials.flatMap((m) => list[tier].maps.map((map) => `tex/${m}_${map}.webp`))].sort();

describe('readLoadList', () => {
  it('404 면 "예술의 거리 에셋을 찾을 수 없다"를 담아 던진다', async () => {
    await expect(readLoadList(answer(404, {}))).rejects.toThrow('예술의 거리 에셋을 찾을 수 없다');
  });
  it('lightRange·common·zones·세 품질·materials 가운데 하나라도 없으면 던진다', async () => {
    for (const key of ['lightRange', 'common', 'zones', 'low', 'medium', 'high', 'materials'] as const) {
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
  it('품질의 tex·probe 가 글자가 아니면 던진다', async () => {
    for (const extra of [{ tex: 3 }, { probe: ['probe.hdr'] }]) {
      const answer = { ok: true, status: 200, json: async () => ({ ...LIST, low: { ...LIST.low, ...extra } }) } as unknown as Response;
      await expect(readLoadList(async () => answer)).rejects.toThrow('low');
    }
  });
  it('lightRange 가 0 이하이거나 숫자가 아니면 던진다', async () => {
    await expect(readLoadList(answer(200, { ...LIST, lightRange: 0 }))).rejects.toThrow('lightRange');
    await expect(readLoadList(answer(200, { ...LIST, lightRange: '4' }))).rejects.toThrow('lightRange');
  });
});

describe('filesFor', () => {
  it('구역마다 구운 빛을 한 장씩 고른다', () => {
    expect(filesFor(LIST, 'medium', 8192).lights).toEqual({ a1: 'light_a1_2k.webp', b: 'light_b_2k.webp' });
  });
  it('보통 품질은 재질마다 c·n·orm 세 장', () => {
    const files = filesFor(LIST, 'medium', 8192);
    expect(files.textures.cobble).toEqual({ c: 'tex/cobble_c.webp', n: 'tex/cobble_n.webp', orm: 'tex/cobble_orm.webp' });
    expect(Object.keys(files.textures)).toEqual(['cobble', 'paving']);
  });
  it('낮음 품질은 1k 빛과 재질마다 c 한 장', () => {
    const files = filesFor(LIST, 'low', 8192);
    expect(files.lights).toEqual({ a1: 'light_a1_1k.webp', b: 'light_b_1k.webp' });
    expect(files.textures.paving).toEqual({ c: 'tex/paving_c.webp' });
  });
  // 낮음 품질은 받는 양을 줄이려고 작은 재질 그림과 작은 반사 그림을 따로 가질 수 있다.
  it('품질이 재질 그림의 이름 틀(tex)을 정하면 그 이름으로 고른다', () => {
    const list = { ...LIST, low: { ...LIST.low, tex: 'tex/{material}_{map}_1k.webp' } };
    expect(filesFor(list, 'low', 8192).textures).toEqual({ cobble: { c: 'tex/cobble_c_1k.webp' }, paving: { c: 'tex/paving_c_1k.webp' } });
    expect(filesFor(list, 'medium', 8192).textures.cobble!.c).toBe('tex/cobble_c.webp');
  });
  it('품질이 반사 그림(probe)을 정하면 common 의 것 대신 그것을 고른다', () => {
    const list = { ...LIST, low: { ...LIST.low, probe: 'probe_1k.hdr' } };
    expect(filesFor(list, 'low', 8192).probe).toBe('probe_1k.hdr');
    expect(filesFor(list, 'medium', 8192).probe).toBe('probe.hdr');
  });
  it('높음 품질이라도 maxTextureSize 가 4096 보다 작으면 보통 품질의 구운 빛을 고른다', () => {
    expect(filesFor(LIST, 'high', 2048).lights.a1).toBe('light_a1_2k.webp');
    expect(filesFor(LIST, 'high', 4096).lights.a1).toBe('light_a1_4k.webp');
  });
  it('고른 파일의 합은 load.json 이 말하는 그 품질의 파일과 같다', () => {
    for (const tier of ['low', 'medium', 'high'] as const) expect(picked(filesFor(LIST, tier, 8192)), tier).toEqual(listed(LIST, tier));
  });
  it('장면·반사·하늘은 common 에서 확장자로 찾는다', () => {
    const files = filesFor({ ...LIST, common: ['sky.webp', 'probe.hdr', 'street.glb'] }, 'medium', 8192);
    expect([files.scene, files.probe, files.sky]).toEqual(['street.glb', 'probe.hdr', 'sky.webp']);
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

describe('filesToFetch', () => {
  it('처음에는 고른 파일을 모두 받는다', () => {
    const want = filesFor(LIST, 'low', 8192);
    expect(filesToFetch(null, want).sort()).toEqual(picked(want));
  });
  it('보통에서 낮음으로 내리면 이미 가진 색 그림은 다시 받지 않는다', () => {
    expect(filesToFetch(filesFor(LIST, 'medium', 8192), filesFor(LIST, 'low', 8192))).toEqual(['light_a1_1k.webp', 'light_b_1k.webp']);
  });
  it('낮음에서 보통으로 올리면 구운 빛과 법선·ORM 그림만 받는다', () => {
    expect(filesToFetch(filesFor(LIST, 'low', 8192), filesFor(LIST, 'medium', 8192))).toEqual([
      'light_a1_2k.webp', 'light_b_2k.webp', 'tex/cobble_n.webp', 'tex/cobble_orm.webp', 'tex/paving_n.webp', 'tex/paving_orm.webp',
    ]);
  });
  it('같은 품질이면 받을 것이 없다', () => {
    expect(filesToFetch(filesFor(LIST, 'high', 8192), filesFor(LIST, 'high', 8192))).toEqual([]);
  });
});

// 색 그림을 sRGB 로 읽지 않으면 거리 전체가 허옇게 뜬다. 이름의 꼬리가 아니라 그림의 종류(c)로 가린다.
describe('colorMapsOf', () => {
  const small: LoadList = { ...LIST, low: { ...LIST.low, tex: 'tex/{material}_{map}_1k.webp' } };
  it('이름 틀이 다른 낮음 품질의 색 그림도 색 그림이다', () => {
    expect([...colorMapsOf(filesFor(small, 'low', 8192))].sort()).toEqual(['tex/cobble_c_1k.webp', 'tex/paving_c_1k.webp']);
  });
  it('법선·ORM 그림과 구운 빛은 들어가지 않는다', () => {
    expect([...colorMapsOf(filesFor(small, 'high', 8192))].sort()).toEqual(['tex/cobble_c.webp', 'tex/paving_c.webp']);
  });
});
