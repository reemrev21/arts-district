import { Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { pickEnvironment, type Sky } from './sky';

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
