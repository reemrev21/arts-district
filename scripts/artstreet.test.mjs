// 예술의 거리(public/artstreet/street.glb)가 사이트가 기대하는 모양으로 나왔는지 본다.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// 폴더가 없으면(에셋 없이 받은 저장소) 건너뛴다.
const DIR = 'public/artstreet';
const SCENE = `${DIR}/street.glb`;
const ZONES = ['a1', 'a2', 'sq', 'b'];
const LIT = ZONES.flatMap((zone) => [`ground_${zone}`, `lit_${zone}`]);
// ends: 길 끝을 막는 어두운 면
const UNLIT = ['glow', 'window_glass', 'ends', 'wires'];
// 그림 재질 여섯과 매끈한 칠(flat), 쇠, 물, 유리, 빛나는 면, 실루엣. 벽·칠·꽃·잎의 색은 재질이 아니라 꼭짓점 색이다.
const MATERIALS = ['cobble', 'paving', 'plaster', 'stone', 'wood', 'roof', 'flat', 'iron', 'water', 'glass', 'glow_warm', 'silhouette'];

/** GLB 의 JSON 덩어리를 읽는다. */
function jsonOf(file) {
  const buf = readFileSync(file);
  const length = buf.readUInt32LE(12);
  return JSON.parse(buf.subarray(20, 20 + length).toString('utf8'));
}

describe.skipIf(!existsSync(DIR))('예술의 거리', () => {
  const json = existsSync(SCENE) ? jsonOf(SCENE) : { meshes: [], materials: [], accessors: [] };
  const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
  const mesh = (name) => json.meshes.find((one) => one.name === name) ?? { primitives: [] };
  const nameOf = (prim) => json.materials[prim.material].name;
  /** 메시들의 꼭짓점 자리 범위 [x0, z0, x1, z1] */
  const span = (names) => {
    const all = names.flatMap((name) => mesh(name).primitives.map((prim) => json.accessors[prim.attributes.POSITION]));
    return [Math.min(...all.map((one) => one.min[0])), Math.min(...all.map((one) => one.min[2])),
      Math.max(...all.map((one) => one.max[0])), Math.max(...all.map((one) => one.max[2]))];
  };

  it('메시는 구역마다 바닥과 빛 받는 것 하나씩, 그리고 구역과 무관한 넷이다', () => {
    expect(json.meshes.map((one) => one.name).sort()).toEqual([...LIT, ...UNLIT].sort());
  });

  it('빛을 받는 메시는 TEXCOORD_1 이 있다', () => {
    for (const name of LIT) {
      expect(mesh(name).primitives.length, name).toBeGreaterThan(0);
      for (const prim of mesh(name).primitives) expect(Object.keys(prim.attributes), name).toContain('TEXCOORD_1');
    }
  });

  it('빛을 내는 면과 유리, 실루엣은 TEXCOORD_1 이 없다', () => {
    for (const name of UNLIT) {
      expect(mesh(name).primitives.length, name).toBeGreaterThan(0);
      for (const prim of mesh(name).primitives) expect(Object.keys(prim.attributes), name).not.toContain('TEXCOORD_1');
    }
  });

  it('칠과 회벽은 꼭짓점 색(COLOR_0)을 가진다', () => {
    const painted = ZONES.flatMap((zone) => mesh(`lit_${zone}`).primitives).filter((prim) => ['flat', 'plaster'].includes(nameOf(prim)));
    expect(painted.length).toBeGreaterThanOrEqual(2);
    for (const prim of painted) expect(Object.keys(prim.attributes), nameOf(prim)).toContain('COLOR_0');
  });

  it('삼각형은 100만 개 이하', () => {
    const indices = json.meshes.flatMap((one) => one.primitives).reduce((sum, prim) => sum + json.accessors[prim.indices].count, 0);
    expect(indices).toBeGreaterThan(0);
    expect(indices / 3).toBeLessThanOrEqual(1_000_000);
  });

  it('재질 이름은 정해진 열두 가지만 쓴다', () => {
    expect(json.materials.length).toBeGreaterThan(0);
    for (const material of json.materials) expect(MATERIALS).toContain(material.name);
  });

  it('GLB 에 이미지가 들어 있지 않다', () => {
    expect(json.images ?? []).toEqual([]);
    expect(json.textures ?? []).toEqual([]);
  });

  it('구역 a1 의 것은 x −12 ~ 30 안에 있다', () => {
    const [x0, , x1] = span(['lit_a1']);
    expect(x0).toBeGreaterThanOrEqual(-12.05);
    expect(x1).toBeLessThanOrEqual(30.05);
  });

  // 걷는 바닥(통로, 큰길 둘, 광장, 골목, 앞마당)을 합친 범위. 계획에는 x 가 85 까지로 적혀 있으나 앞마당은 83 까지다.
  it('바닥 넷을 합치면 거리 전체를 덮는다', () => {
    const [x0, z0, x1, z1] = span(ZONES.map((zone) => `ground_${zone}`));
    expect(Math.abs(x0 - -12)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(z0 - -46)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(x1 - 83)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(z1 - 69)).toBeLessThanOrEqual(0.5);
  });

  // 바닥 면들이 만나는 자리의 실틈으로 바닥 밑의 하늘이 흰 점선처럼 비친다. 바닥 바로 밑에 어두운 깔판을 깐다.
  it('바닥 밑에 어두운 깔판이 거리 전체에 깔려 있다', () => {
    const under = mesh('ends').primitives.map((prim) => json.accessors[prim.attributes.POSITION]);
    const [x0, z0, x1, z1] = span(['ends']);
    expect(x0).toBeLessThanOrEqual(-11.5);
    expect(z0).toBeLessThanOrEqual(-45.5);
    expect(x1).toBeGreaterThanOrEqual(82.5);
    expect(z1).toBeGreaterThanOrEqual(68.5);
    const low = Math.min(...under.map((one) => one.min[1]));
    expect(low).toBeLessThan(0);
    expect(low).toBeGreaterThanOrEqual(-0.1);
  });

  it('네 구역 모두 건물과 소품이 지어져 있다', () => {
    // 가로등만 서 있는 구역은 삼각형이 몇천 개뿐이다.
    for (const zone of ZONES) {
      const triangles = mesh(`lit_${zone}`).primitives.reduce((sum, prim) => sum + json.accessors[prim.indices].count / 3, 0);
      expect(triangles, zone).toBeGreaterThan(30_000);
      expect(mesh(`lit_${zone}`).primitives.map(nameOf), zone).toContain('plaster');
    }
  });

  it('분수의 물은 광장 가운데 (71, 0) 에서 2.5m 안에 있다', () => {
    const water = mesh('lit_sq').primitives.filter((prim) => nameOf(prim) === 'water');
    expect(water.length).toBeGreaterThan(0);
    for (const prim of water) {
      const { min, max } = json.accessors[prim.attributes.POSITION];
      expect(Math.hypot((min[0] + max[0]) / 2 - 71, (min[2] + max[2]) / 2)).toBeLessThanOrEqual(2.5);
    }
  });

  it('큰길 B 쪽은 미술관(z 69)까지, 골목 쪽은 끝(z −46)까지 지어져 있다', () => {
    expect(span(['lit_b'])[3]).toBeGreaterThanOrEqual(69);
    expect(span(['lit_sq'])[1]).toBeLessThanOrEqual(-46);
  });

  it('잎과 꽃은 한 덩어리가 아니라 낱장 여러 개로 되어 있다', () => {
    const painted = mesh('lit_a1').primitives.filter((prim) => nameOf(prim) === 'flat');
    const triangles = painted.reduce((sum, prim) => sum + json.accessors[prim.indices].count / 3, 0);
    expect(triangles).toBeGreaterThan(20_000);
  });

  // 거리의 화분과 덩굴은 모두 종이 정해진 식물이다(잎 뭉치를 쓰지 않는다).
  it('화분마다 심은 종이 정해져 있다', () => {
    const planters = read('data/artstreet-layout.json').planters;
    for (const one of planters) expect(['olive', 'lavender', 'rosemary'], `${one.x},${one.z}`).toContain(one.plant);
    expect(new Set(planters.map((one) => one.plant)).size).toBe(3);
  });

  it('덩굴마다 종이 정해져 있다', () => {
    for (const one of read('data/artstreet-layout.json').climbers) expect(['ivy', 'wisteria'], one.building).toContain(one.kind);
  });

  it('load.json 의 lightRange 는 4', () => {
    expect(read(`${DIR}/load.json`).lightRange).toBe(4);
  });

  it('load.json 은 구역 넷과 구역마다의 구운 빛 이름을 적는다', () => {
    const load = read(`${DIR}/load.json`);
    expect(load.zones).toEqual(ZONES);
    expect(load.common).toEqual(['street.glb', 'probe.hdr', 'sky.webp']);
    expect([load.low.light, load.medium.light, load.high.light]).toEqual(['light_{zone}_1k.webp', 'light_{zone}_2k.webp', 'light_{zone}_4k.webp']);
  });

  // 낮음 품질은 들어설 때 받는 양(8MB)을 지키려고 1k 색 그림과 작은 반사 그림을 받는다.
  it('낮음 품질은 1k 색 그림과 작은 반사 그림을 받고, 보통·높음은 그대로다', () => {
    const load = read(`${DIR}/load.json`);
    expect(load.low).toEqual({ light: 'light_{zone}_1k.webp', maps: ['c'], tex: 'tex/{material}_{map}_1k.webp', probe: 'probe_1k.hdr' });
    for (const tier of ['medium', 'high']) expect(Object.keys(load[tier]).sort(), tier).toEqual(['light', 'maps']);
    expect(existsSync(`${DIR}/probe_1k.hdr`)).toBe(true);
    for (const material of load.materials) expect(existsSync(`${DIR}/tex/${material}_c_1k.webp`), material).toBe(true);
  });

  it('구운 빛 열두 장이 모두 있다', () => {
    for (const zone of ZONES) {
      for (const size of ['1k', '2k', '4k']) expect(existsSync(`${DIR}/light_${zone}_${size}.webp`), `${zone} ${size}`).toBe(true);
    }
  });

  it('옛 시험 토막의 파일이 남아 있지 않다', () => {
    for (const name of ['slice.glb', 'light_1k.webp', 'light_2k.webp', 'light_4k.webp']) expect(existsSync(`${DIR}/${name}`), name).toBe(false);
  });

  // 굽기가 중간에 실패하면 새 GLB 옆에 지난번 구운 빛과 load.json 이 남는다(빛이 엉뚱한 면에 찍힌다).
  it('load.json 은 지금의 street.glb 와 같은 굽기에서 나왔다', () => {
    expect(read(`${DIR}/load.json`).sceneBytes).toBe(statSync(SCENE).size);
  });

  it('굽는 명령은 스크립트가 예외로 끝나면 실패한다', () => {
    const command = read('package.json').scripts['assets:artstreet'];
    expect(command).toContain('--python-exit-code 1');
    expect(command).toContain('scripts/blender/artstreet.py');
  });

  it('load.json 의 materials 는 wanted.json 의 쓰임새와 같다', () => {
    const uses = Object.keys(read('scripts/street-sources/wanted.json'));
    expect([...read(`${DIR}/load.json`).materials].sort()).toEqual([...uses].sort());
  });
});
