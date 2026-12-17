// 거리 모델 묶음(public/street/kit.glb)에 사이트가 찾는 부품이 들어 있는지 본다.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// 폴더가 없으면(에셋 없이 받은 저장소) 건너뛴다.
const KIT = 'public/street/kit.glb';

/** GLB 의 JSON 덩어리에서 '모델/재질' 이름과 삼각형 수를 읽는다. */
function partsOf(file) {
  const buf = readFileSync(file);
  const length = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + length).toString('utf8'));
  const parts = new Map();
  for (const mesh of json.meshes) {
    for (const prim of mesh.primitives) {
      parts.set(`${mesh.name}/${json.materials[prim.material].name}`, json.accessors[prim.indices].count / 3);
    }
  }
  return parts;
}

describe.skipIf(!existsSync(KIT))('거리 모델 묶음의 부품', () => {
  const parts = existsSync(KIT) ? partsOf(KIT) : new Map();

  it('지도 안내판은 금속 틀과 불빛 띠로 이루어진다', () => {
    expect([...parts.keys()]).toEqual(expect.arrayContaining(['map_sign/metal', 'map_sign/glow']));
  });

  it('박물관 이름 기둥은 금속 몸통, 돌 받침, 불빛 띠로 이루어진다', () => {
    expect([...parts.keys()]).toEqual(expect.arrayContaining(['totem/metal', 'totem/stone', 'totem/glow']));
  });

  it('안마당 나무는 줄기와 잎으로 이루어지고, 낮은 품질용이 따로 있다', () => {
    expect([...parts.keys()]).toEqual(expect.arrayContaining(['tree_garden/bark', 'tree_garden/leaves', 'tree_garden_lite/bark', 'tree_garden_lite/leaves']));
    const tris = (model) => parts.get(`${model}/bark`) + parts.get(`${model}/leaves`);
    expect(tris('tree_garden')).toBeLessThanOrEqual(30000);
    expect(tris('tree_garden_lite')).toBeLessThanOrEqual(3000);
  });

  it('간판 부품은 가볍다 (하나에 삼각형 2,500개 이하)', () => {
    for (const model of ['map_sign', 'totem']) {
      const total = [...parts].filter(([key]) => key.startsWith(`${model}/`)).reduce((sum, [, tris]) => sum + tris, 0);
      expect(total).toBeGreaterThan(0);
      expect(total).toBeLessThanOrEqual(2500);
    }
  });
});
