import { Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { domeMapping, domeSize, pickEnvironment, type Sky } from './sky';

describe('pickEnvironment', () => {
  const room = new Texture();
  const sky: Sky = {
    dome: { light: new Texture(), dark: new Texture() },
    env: { light: new Texture(), dark: new Texture() },
    dispose() {},
  };

  it('실내에서는 방 환경을 쓴다', () => expect(pickEnvironment(sky, room, 'light', true)).toBe(room));
  it('하늘을 못 받았으면 방 환경을 쓴다', () => expect(pickEnvironment(null, room, 'dark', false)).toBe(room));
  it('거리에서는 화면 모드에 맞는 하늘을 쓴다', () => {
    expect(pickEnvironment(sky, room, 'dark', false)).toBe(sky.env.dark);
    expect(pickEnvironment(sky, room, 'light', false)).toBe(sky.env.light);
  });
});

describe('domeMapping', () => {
  const v = (lat: number) => (lat + 90) / 180;
  const { repeatY, offsetY } = domeMapping(-22.5);

  it('꼭대기는 그림의 맨 위, 고도 -22.5° 는 맨 아래에 온다', () => {
    expect(v(90) * repeatY + offsetY).toBeCloseTo(1);
    expect(v(-22.5) * repeatY + offsetY).toBeCloseTo(0);
  });
  it('지평선은 그림의 아래에서 1/5 높이에 온다', () => expect(v(0) * repeatY + offsetY).toBeCloseTo(0.2));
});

describe('domeSize', () => {
  it('품질이 보통 이상이고 큰 텍스처를 쓸 수 있으면 8K 를 받는다', () => {
    expect(domeSize('medium', 16384)).toBe('8k');
    expect(domeSize('high', 8192)).toBe('8k');
  });
  it('품질이 낮음이거나 큰 텍스처를 못 쓰면 4K 를 받는다', () => {
    expect(domeSize('low', 16384)).toBe('4k');
    expect(domeSize('high', 4096)).toBe('4k');
  });
});
