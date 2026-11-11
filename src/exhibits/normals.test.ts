import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { vertexNormals } from './normals';

const expected = (geometry: THREE.BufferGeometry) => {
  geometry.computeVertexNormals();
  return Array.from(geometry.getAttribute('normal').array);
};
const close = (actual: Float32Array, wanted: number[]) => {
  expect(actual.length).toBe(wanted.length);
  wanted.forEach((value, at) => expect(actual[at]).toBeCloseTo(value, 5));
};

describe('vertexNormals', () => {
  it('꼭짓점을 함께 쓰는 모델에서 three.js 와 같은 법선을 낸다', () => {
    const geometry = new THREE.IcosahedronGeometry(2, 3);
    const indexed = new THREE.BufferGeometry();
    // 같은 자리의 꼭짓점을 합쳐 번호 배열을 만든다.
    const position = geometry.getAttribute('position');
    const seen = new Map<string, number>();
    const points: number[] = [];
    const index: number[] = [];
    for (let i = 0; i < position.count; i++) {
      const key = [position.getX(i), position.getY(i), position.getZ(i)].map((v) => v.toFixed(5)).join(',');
      if (!seen.has(key)) {
        seen.set(key, points.length / 3);
        points.push(position.getX(i), position.getY(i), position.getZ(i));
      }
      index.push(seen.get(key)!);
    }
    indexed.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    indexed.setIndex(index);
    close(vertexNormals(new Float32Array(points), new Uint32Array(index)), expected(indexed));
  });

  it('번호 배열이 없으면 세 꼭짓점씩 삼각형으로 본다', () => {
    const points = [0, 0, 0, 1, 0, 0, 0, 0, 5, 0, 0, 0, 0, 2, 0, 1, 0, 0];
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    close(vertexNormals(new Float32Array(points), null), expected(geometry));
  });

  it('넓이가 없는 삼각형의 꼭짓점은 0 으로 둔다', () => {
    expect(Array.from(vertexNormals(new Float32Array([0, 0, 0, 1, 0, 0, 2, 0, 0]), null))).toEqual(new Array(9).fill(0));
  });
});
