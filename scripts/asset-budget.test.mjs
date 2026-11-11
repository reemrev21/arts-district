// Blender 로 만든 에셋(public/street)이 한도를 넘지 않는지 본다. 폴더가 없으면(에셋 없이 받은 저장소) 건너뛴다.
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = 'public/street';
const MB = 1024 * 1024;
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]));

describe.skipIf(!existsSync(ROOT))('거리 에셋 용량', () => {
  const files = existsSync(ROOT) ? walk(ROOT) : [];
  const tex = files.filter((file) => file.includes(`${join(ROOT, 'tex')}`));

  it('에셋 폴더는 25MB 이하', () => {
    const total = files.reduce((sum, file) => sum + statSync(file).size, 0);
    expect(total).toBeLessThanOrEqual(25 * MB);
  });
  it('PBR 세트는 색·법선·ORM 세 장이 모두 있다', () => {
    const names = tex.filter((file) => file.endsWith('_c.webp')).map((file) => file.slice(0, -'_c.webp'.length));
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) for (const suffix of ['n', 'orm']) expect(files, `${name}_${suffix}.webp`).toContain(`${name}_${suffix}.webp`);
  });
  it('텍스처 한 장은 1.5MB 이하', () => {
    for (const file of tex) expect(statSync(file).size, file).toBeLessThanOrEqual(1.5 * MB);
  });
});
