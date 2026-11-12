// 예술의 거리 시험 토막(public/artstreet/slice.glb)이 사이트가 기대하는 모양으로 나왔는지 본다.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// 폴더가 없으면(에셋 없이 받은 저장소) 건너뛴다.
const SLICE = 'public/artstreet/slice.glb';
const BUILDINGS = JSON.parse(readFileSync('data/artstreet-layout.json', 'utf8')).buildings.map((one) => `building_${one.id}`);
// backdrop: 걷는 구간 밖의 배경(서쪽 난간과 아랫마을, 동쪽 작은 광장의 건물과 조형물)
const MESHES = ['ground', ...BUILDINGS, 'lamps', 'window_glass', 'frame', 'glow', 'backdrop', 'props', 'wires'];
const LIT = ['ground', ...BUILDINGS, 'lamps', 'frame', 'props', 'backdrop'];
const UNLIT = ['glow', 'window_glass', 'wires'];
const MATERIALS = ['cobble', 'paving', 'plaster', 'stone', 'wood', 'roof', 'iron', 'glass', 'glow_warm', 'frame_gilt', 'canvas_blank', 'silhouette',
  'awning_red', 'awning_cream', 'awning_ochre', 'awning_burgundy', 'leaf', 'leaf_dark', 'leaf_light', 'leaf_olive', 'leaf_sage', 'bark', 'flower_red', 'flower_yellow', 'marble',
  'flower_pink', 'flower_purple', 'flower_white', 'paint_navy', 'paint_cream', 'paint_burgundy', 'paint_grey', 'paint_sage',
  'terracotta', 'terracotta_old', 'bronze', 'art_sky', 'art_ochre', 'art_rose', 'art_teal', 'art_ink', 'art_cream',
  'plaster@ivory', 'plaster@sand', 'plaster@terracotta', 'plaster@cream', 'plaster@ochre', 'plaster@rose'];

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

  it('건물의 높이·너비가 한 줄 안에서 서로 다르다', () => {
    const buildings = read('data/artstreet-layout.json').buildings;
    for (const side of ['n', 's']) {
      const row = buildings.filter((one) => one.side === side);
      expect(row.length, side).toBeGreaterThanOrEqual(4);
      expect(new Set(row.map((one) => one.floors * one.floorHeight)).size, side).toBe(row.length);
      expect(new Set(row.map((one) => one.x1 - one.x0)).size, side).toBe(row.length);
    }
  });

  it('잎은 한 덩어리가 아니라 밝기가 다른 잎 여러 장으로 되어 있다', () => {
    const names = mesh('props').primitives.map((prim) => json.materials[prim.material].name);
    expect(names).toEqual(expect.arrayContaining(['leaf', 'leaf_dark', 'leaf_light']));
    const leaves = mesh('props').primitives.filter((prim) => json.materials[prim.material].name.startsWith('leaf'));
    const triangles = leaves.reduce((sum, prim) => sum + json.accessors[prim.indices].count / 3, 0);
    expect(triangles).toBeGreaterThan(20_000);
  });

  // 대표 식물: 종마다 제 구조(줄기·가지·잔가지·잎)로 만든다. 올리브는 회갈색 줄기에 올리브빛 잎과 은빛 잎 뒷면이 섞인다.
  it('올리브나무는 나무껍질 줄기와 두 빛깔의 잎으로 되어 있다', () => {
    const names = mesh('props').primitives.map((prim) => json.materials[prim.material].name);
    expect(names).toEqual(expect.arrayContaining(['bark', 'leaf_olive', 'leaf_sage']));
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

  it('라벤더의 보라색 꽃과 오래된 토분이 있다', () => {
    const names = mesh('props').primitives.map((prim) => json.materials[prim.material].name);
    expect(names).toEqual(expect.arrayContaining(['flower_purple', 'terracotta_old']));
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
