import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, describe, expect, it } from 'vitest';
import { shrink } from './picture.mjs';

const dir = mkdtempSync(join(tmpdir(), 'picture-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const source = (width, height) => sharp({ create: { width, height, channels: 3, background: { r: 180, g: 120, b: 60 } } }).jpeg().toBuffer();
const sizeOf = async (file) => {
  const { width, height, format } = await sharp(file).metadata();
  return [width, height, format];
};

describe('shrink', () => {
  it('긴 변 2048·1024·4096 이하의 WebP 세 장을 쓰고 전시용의 크기를 돌려준다', async () => {
    const base = join(dir, 'wide');
    expect(await shrink(await source(6000, 4000), base)).toEqual([2048, 1365]);
    expect(await sizeOf(`${base}.webp`)).toEqual([2048, 1365, 'webp']);
    expect(await sizeOf(`${base}_1k.webp`)).toEqual([1024, 683, 'webp']);
    expect(await sizeOf(`${base}_4k.webp`)).toEqual([4096, 2731, 'webp']);
  });

  it('세로로 긴 그림도 자르지 않고 비율을 지킨다', async () => {
    const base = join(dir, 'tall');
    const [width, height] = await shrink(await source(1500, 3000), base);
    expect([width, height]).toEqual([1024, 2048]);
    expect(Math.abs(width / height - 0.5)).toBeLessThan(0.005);
  });

  it('원본보다 크게 늘리지 않는다', async () => {
    const base = join(dir, 'small');
    expect(await shrink(await source(900, 600), base)).toEqual([900, 600]);
    expect(await sizeOf(`${base}_4k.webp`)).toEqual([900, 600, 'webp']);
    expect(await sizeOf(`${base}_1k.webp`)).toEqual([900, 600, 'webp']);
  });

  it('그림이 아닌 데이터는 거절한다', async () => {
    await expect(shrink(Buffer.from('<html>not found</html>'), join(dir, 'bad'))).rejects.toThrow();
  });
});
