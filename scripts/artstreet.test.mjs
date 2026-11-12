// 예술의 거리 시험 토막(public/artstreet/slice.glb)이 사이트가 기대하는 모양으로 나왔는지 본다.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// 폴더가 없으면(에셋 없이 받은 저장소) 건너뛴다.
const SLICE = 'public/artstreet/slice.glb';
const MESHES = ['ground', 'building_n1', 'building_n2', 'building_s1', 'building_s2', 'lamps', 'window_glass', 'frame', 'glow', 'ends', 'props', 'wires'];
const LIT = ['ground', 'building_n1', 'building_n2', 'building_s1', 'building_s2', 'lamps', 'frame', 'props'];
const UNLIT = ['glow', 'window_glass', 'ends', 'wires'];
const MATERIALS = ['cobble', 'paving', 'plaster', 'stone', 'wood', 'roof', 'iron', 'glass', 'glow_warm', 'frame_gilt', 'canvas_blank', 'silhouette',
  'awning_red', 'awning_cream', 'awning_blue', 'leaf', 'flower_red', 'flower_yellow', 'marble',
  'flower_pink', 'flower_purple', 'flower_white', 'paint_navy', 'paint_cream', 'paint_burgundy', 'paint_grey',
  'plaster@butter', 'plaster@rose', 'plaster@sky', 'plaster@cream'];

/** GLB 의 JSON 덩어리를 읽는다. */
function jsonOf(file) {
  const buf = readFileSync(file);
  const length = buf.readUInt32LE(12);
  return JSON.parse(buf.subarray(20, 20 + length).toString('utf8'));
}

describe.skipIf(!existsSync(SLICE))('예술의 거리 시험 토막', () => {
  const json = existsSync(SLICE) ? jsonOf(SLICE) : { meshes: [], materials: [], accessors: [] };
  const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
  const mesh = (name) => json.meshes.find((one) => one.name === name);

  it('정해진 메시 이름이 모두 있다', () => {
    expect(json.meshes.map((one) => one.name)).toEqual(expect.arrayContaining(MESHES));
  });

  it('빛을 받는 메시는 TEXCOORD_1 이 있다', () => {
    for (const name of LIT) {
      for (const prim of mesh(name).primitives) expect(Object.keys(prim.attributes), name).toContain('TEXCOORD_1');
    }
  });

  it('빛을 내는 면과 유리, 실루엣은 TEXCOORD_1 이 없다', () => {
    for (const name of UNLIT) {
      for (const prim of mesh(name).primitives) expect(Object.keys(prim.attributes), name).not.toContain('TEXCOORD_1');
    }
  });

  it('삼각형은 100만 개 이하', () => {
    const indices = json.meshes.flatMap((one) => one.primitives).reduce((sum, prim) => sum + json.accessors[prim.indices].count, 0);
    expect(indices).toBeGreaterThan(0);
    expect(indices / 3).toBeLessThanOrEqual(1_000_000);
  });

  it('재질 이름은 정해진 것만 쓴다', () => {
    for (const material of json.materials) expect(MATERIALS).toContain(material.name);
  });

  it('GLB 에 이미지가 들어 있지 않다', () => {
    expect(json.images ?? []).toEqual([]);
    expect(json.textures ?? []).toEqual([]);
  });

  it('건물 메시의 x 범위가 배치 수치와 0.05m 안에서 맞는다', () => {
    for (const building of read('data/artstreet-layout.json').buildings) {
      const positions = mesh(`building_${building.id}`).primitives.map((prim) => json.accessors[prim.attributes.POSITION]);
      const min = Math.min(...positions.map((one) => one.min[0]));
      const max = Math.max(...positions.map((one) => one.max[0]));
      expect(Math.abs(min - building.x0), `${building.id} x0`).toBeLessThanOrEqual(0.05);
      expect(Math.abs(max - building.x1), `${building.id} x1`).toBeLessThanOrEqual(0.05);
    }
  });

  it('load.json 의 lightRange 는 4', () => {
    expect(read('public/artstreet/load.json').lightRange).toBe(4);
  });

  // 굽기가 중간에 실패하면 새 GLB 옆에 지난번 구운 빛과 load.json 이 남는다(빛이 엉뚱한 면에 찍힌다).
  it('load.json 은 지금의 slice.glb 와 같은 굽기에서 나왔다', () => {
    expect(read('public/artstreet/load.json').sceneBytes).toBe(statSync(SLICE).size);
  });

  it('굽는 명령은 스크립트가 예외로 끝나면 실패한다', () => {
    expect(read('package.json').scripts['assets:artstreet']).toContain('--python-exit-code 1');
  });

  it('load.json 의 materials 는 wanted.json 의 쓰임새와 같다', () => {
    const uses = Object.keys(read('scripts/street-sources/wanted.json'));
    expect([...read('public/artstreet/load.json').materials].sort()).toEqual([...uses].sort());
  });
});
