// @vitest-environment jsdom
import { Color, type Mesh, type MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { raisedText, sideColor } from './kit';

// jsdom 에는 캔버스 2D 가 없다. 그리기 호출을 모두 받아 주는 대역을 둔다.
const noop: unknown = new Proxy(function () {}, { get: (_t, key) => (key === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, set: () => true });
HTMLCanvasElement.prototype.getContext = (() => noop) as never;

const lum = (c: Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

describe('두께가 있는 벽 글자', () => {
  const sign = raisedText([{ text: 'ATELIER', size: 0.7 }], { width: 7, height: 2.3, color: '#1b1b1a', depth: 0.06 });
  const [shadow, sides, face] = sign.children as Mesh[];

  it('벽에 닿는 그림자, 옆면, 앞면의 세 부분으로 이루어지고 모두 같은 글자 그림을 쓴다', () => {
    expect(sign.children.map((one) => one.name)).toEqual(['shadow', 'sides', 'face']);
    const map = (face.material as MeshBasicMaterial).map;
    expect(map).toBeTruthy();
    for (const mesh of [shadow, sides]) expect((mesh.material as MeshBasicMaterial).map).toBe(map);
  });

  it('옆면은 벽에서 앞면 바로 뒤까지 12 mm 이하 간격으로 겹겹이 쌓인다', () => {
    const position = sides.geometry.getAttribute('position');
    const zs = [...new Set(Array.from({ length: position.count }, (_, i) => +position.getZ(i).toFixed(5)))].sort((a, b) => a - b);
    expect(zs[0]).toBeGreaterThan(0);
    expect(zs.at(-1)!).toBeLessThan(0.06);
    expect(zs.at(-1)!).toBeGreaterThan(0.06 - 0.013);
    for (let i = 1; i < zs.length; i++) expect(zs[i] - zs[i - 1]).toBeLessThanOrEqual(0.012 + 1e-6);
    expect(position.count).toBe(zs.length * 4);
    expect(face.position.z).toBeCloseTo(0.06);
  });

  it('옆면은 글자를 오려 내어 깊이를 쓰고, 앞면은 매끈하게 섞인다', () => {
    const side = sides.material as MeshBasicMaterial;
    expect(side.alphaTest).toBeGreaterThan(0);
    expect(side.depthWrite).toBe(true);
    expect((face.material as MeshBasicMaterial).transparent).toBe(true);
  });

  it('그림자는 글자보다 아래로 조금 내려와 벽에 깔린다', () => {
    expect(shadow.position.z).toBe(0);
    expect(shadow.position.y).toBeLessThan(0);
    expect((shadow.material as MeshBasicMaterial).opacity).toBeLessThan(0.5);
  });

  it('옆면 색은 어두운 글자면 더 밝게, 밝은 글자면 더 어둡게 잡는다', () => {
    expect(lum(sideColor('#1b1b1a'))).toBeGreaterThan(lum(new Color('#1b1b1a')));
    expect(lum(sideColor('#f3e6c8'))).toBeLessThan(lum(new Color('#f3e6c8')));
  });
});
