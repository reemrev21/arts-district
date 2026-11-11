import { describe, expect, it } from 'vitest';
import { decodeSize, imageSize } from './textureSize';

const bytes = (...parts: (string | number[])[]) =>
  new Uint8Array(parts.flatMap((part) => (typeof part === 'string' ? [...part].map((c) => c.charCodeAt(0)) : part)));
const pad = (data: Uint8Array, length = 32) => new Uint8Array([...data, ...new Array(Math.max(0, length - data.length)).fill(0)]);

describe('imageSize', () => {
  it('WebP (VP8X) 의 크기를 읽는다', () => {
    // 2048 x 1024: 각 값에서 1 을 뺀 24비트 리틀엔디언
    const head = bytes('RIFF', [0, 0, 0, 0], 'WEBP', 'VP8X', [10, 0, 0, 0], [0, 0, 0, 0], [0xff, 0x07, 0x00], [0xff, 0x03, 0x00]);
    expect(imageSize(pad(head))).toEqual({ width: 2048, height: 1024 });
  });
  it('WebP (VP8, 손실) 의 크기를 읽는다', () => {
    const head = bytes('RIFF', [0, 0, 0, 0], 'WEBP', 'VP8 ', [0, 0, 0, 0], [0, 0, 0], [0x9d, 0x01, 0x2a], [0x00, 0x08], [0x00, 0x04]);
    expect(imageSize(pad(head))).toEqual({ width: 2048, height: 1024 });
  });
  it('WebP (VP8L, 무손실) 의 크기를 읽는다', () => {
    // 14비트씩: (2048-1) | (1024-1) << 14
    const packed = 2047 | (1023 << 14);
    const head = bytes('RIFF', [0, 0, 0, 0], 'WEBP', 'VP8L', [0, 0, 0, 0], [0x2f], [packed & 255, (packed >> 8) & 255, (packed >> 16) & 255, (packed >> 24) & 255]);
    expect(imageSize(pad(head))).toEqual({ width: 2048, height: 1024 });
  });
  it('PNG 의 크기를 읽는다', () => {
    const head = bytes([0x89], 'PNG', [0x0d, 0x0a, 0x1a, 0x0a], [0, 0, 0, 13], 'IHDR', [0, 0, 8, 0], [0, 0, 4, 0]);
    expect(imageSize(pad(head))).toEqual({ width: 2048, height: 1024 });
  });
  it('모르는 형식이나 잘린 자료는 null 이다', () => {
    expect(imageSize(pad(bytes([0xff, 0xd8, 0xff, 0xe0])))).toBeNull();
    expect(imageSize(bytes('RIFF'))).toBeNull();
  });
});

describe('decodeSize', () => {
  it('한도를 넘는 그림은 비율을 지켜 줄인다', () => {
    expect(decodeSize({ width: 2048, height: 1024 }, 1024)).toEqual({ width: 1024, height: 512 });
  });
  it('한도 안의 큰 그림도 1px 줄여서, 브라우저가 미리 풀어 두게 한다', () => {
    expect(decodeSize({ width: 2048, height: 2048 }, 2048)).toEqual({ width: 2047, height: 2047 });
    expect(decodeSize({ width: 1024, height: 2048 }, 4096)).toEqual({ width: 1024, height: 2047 });
  });
  it('작은 그림은 그대로 둔다', () => {
    expect(decodeSize({ width: 512, height: 256 }, 1024)).toEqual({ width: 512, height: 256 });
  });
});
