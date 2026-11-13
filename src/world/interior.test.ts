// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Material, MeshStandardMaterial } from 'three';
import manifest from '../../data/manifest.json';
import { ALL_MUSEUMS, assignArtifacts, assignPaintings, type AssignItem } from '../data/museums';
import { Batcher } from './kit';
import { buildInterior } from './interior';
import { CEILING, FLOOR_H, buildInteriorPlan } from './plan';

const items = manifest as unknown as { items?: AssignItem[] } | AssignItem[];
const all: AssignItem[] = Array.isArray(items) ? items : (items.items ?? []);

interface Box {
  material: Material;
  min: [number, number, number];
  max: [number, number, number];
}

/** 서로 다른 재질의 두 상자가 같은 평면에서 같은 쪽을 보는 면을 겹쳐 가지면 그 면이 떨린다(z-fighting). */
function fightingFaces(boxes: Box[]) {
  const EPS = 1e-4;
  const found: string[] = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      if (a.material === b.material) continue;
      for (let axis = 0; axis < 3; axis++) {
        const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
        const overlapU = Math.min(a.max[u], b.max[u]) - Math.max(a.min[u], b.min[u]);
        const overlapV = Math.min(a.max[v], b.max[v]) - Math.max(a.min[v], b.min[v]);
        if (overlapU < 1e-3 || overlapV < 1e-3) continue;
        for (const side of ['min', 'max'] as const) {
          if (Math.abs(a[side][axis] - b[side][axis]) > EPS) continue;
          // 바닥판·천장판 높이의 위아래 면은 판에 가려 보이지 않는다.
          const y = a[side][1];
          const onSlab = [0, CEILING].some((offset) => Math.abs((y - offset) / FLOOR_H - Math.round((y - offset) / FLOOR_H)) < EPS);
          if (axis === 1 && onSlab) continue;
          // 겹친 자리 바로 바깥이 다른 상자 속이면 묻혀서 보이지 않는다.
          const probe: [number, number, number] = [0, 0, 0];
          probe[axis] = a[side][axis] + (side === 'max' ? 1e-3 : -1e-3);
          probe[u] = (Math.max(a.min[u], b.min[u]) + Math.min(a.max[u], b.max[u])) / 2;
          probe[v] = (Math.max(a.min[v], b.min[v]) + Math.min(a.max[v], b.max[v])) / 2;
          if (boxes.some((box) => probe.every((value, k) => value > box.min[k] && value < box.max[k]))) continue;
          const hex = (m: Material) => (m as MeshStandardMaterial).color?.getHexString() ?? '?';
          found.push(`${'xyz'[axis]}=${a[side][axis].toFixed(3)} ${side} #${hex(a.material)}/#${hex(b.material)} ${overlapU.toFixed(3)}×${overlapV.toFixed(3)}`);
        }
      }
    }
  }
  return found;
}

beforeAll(() => {
  // jsdom 에는 캔버스 그리기가 없다. 텍스처 내용은 이 검사와 무관하므로 아무것도 하지 않는 컨텍스트를 준다.
  const noop: unknown = new Proxy(function () {}, {
    get: (_t, key) => (key === 'data' ? new Uint8ClampedArray(4) : key === 'width' ? 1 : key === Symbol.toPrimitive ? () => 0 : noop),
    apply: () => noop,
    set: () => true,
  });
  HTMLCanvasElement.prototype.getContext = (() => noop) as never;
});

describe('내부 짓기', () => {
  const pictures = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'].flatMap((place) => Array.from({ length: 14 }, (_, i) => ({ id: `${place}-${i}`, place })));
  for (const museum of ALL_MUSEUMS) {
    it(`${museum.id}: 재질이 다른 면이 같은 평면에 겹치지 않는다`, () => {
      const mine = all.filter((item) => item.floor === museum.source);
      const plan = buildInteriorPlan(museum, museum.paintings ? assignPaintings(museum, pictures) : assignArtifacts(museum, mine));
      const boxes: Box[] = [];
      const original = Batcher.prototype.box;
      const spy = vi.spyOn(Batcher.prototype, 'box').mockImplementation(function (this: Batcher, material, x0, y0, z0, x1, y1, z1) {
        boxes.push({ material, min: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], max: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)] });
        return original.call(this, material, x0, y0, z0, x1, y1, z1);
      });
      try {
        buildInterior(plan);
      } finally {
        spy.mockRestore();
      }
      const found = fightingFaces(boxes);
      expect([...new Set(found)].slice(0, 40), `${found.length}곳`).toEqual([]);
    });
  }
});
