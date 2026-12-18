import { describe, expect, it } from 'vitest';
import { inspectKey, orbitStep } from './inspectKeys';

describe('inspectKey', () => {
  it('방향키는 돌리기, + − 는 확대·축소, 0 과 Home 은 처음 위치다', () => {
    expect(inspectKey('ArrowLeft')).toEqual({ kind: 'turn', x: -1, y: 0 });
    expect(inspectKey('ArrowDown')).toEqual({ kind: 'turn', x: 0, y: 1 });
    expect(inspectKey('Equal')).toEqual({ kind: 'zoom', dir: 1 });
    expect(inspectKey('NumpadSubtract')).toEqual({ kind: 'zoom', dir: -1 });
    expect(inspectKey('Digit0')).toEqual({ kind: 'reset' });
    expect(inspectKey('Home')).toEqual({ kind: 'reset' });
  });
  it('다른 키는 받지 않는다', () => {
    expect(inspectKey('KeyW')).toBeNull();
    expect(inspectKey('Escape')).toBeNull();
  });
});

describe('orbitStep', () => {
  const target = { x: 0, y: 1, z: 0 };
  const start = { x: 0, y: 1, z: 4 };
  const distance = (p: { x: number; y: number; z: number }) => Math.hypot(p.x - target.x, p.y - target.y, p.z - target.z);

  it('좌우로 돌려도 거리와 높이는 그대로다', () => {
    const next = orbitStep(start, target, Math.PI / 2, 0, 1, 1, 10);
    expect(next.x).toBeCloseTo(4);
    expect(next.y).toBeCloseTo(1);
    expect(next.z).toBeCloseTo(0);
    expect(distance(next)).toBeCloseTo(4);
  });
  it('위로 돌리면 카메라가 올라가고 거리는 그대로다', () => {
    const next = orbitStep(start, target, 0, -Math.PI / 6, 1, 1, 10);
    expect(next.y).toBeGreaterThan(1);
    expect(distance(next)).toBeCloseTo(4);
  });
  it('꼭대기를 넘어가지 않는다', () => {
    const next = orbitStep(start, target, 0, -Math.PI, 1, 1, 10);
    expect(next.y).toBeLessThan(target.y + 4);
    expect(next.y).toBeGreaterThan(target.y + 3.9);
    expect(distance(next)).toBeCloseTo(4);
  });
  it('확대·축소는 거리 한계 안에서만 한다', () => {
    expect(distance(orbitStep(start, target, 0, 0, 0.5, 1, 10))).toBeCloseTo(2);
    expect(distance(orbitStep(start, target, 0, 0, 0.1, 1, 10))).toBeCloseTo(1);
    expect(distance(orbitStep(start, target, 0, 0, 5, 1, 10))).toBeCloseTo(10);
  });
});
