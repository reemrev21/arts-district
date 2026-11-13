// Blender 로 만든 에셋(public/street)이 한도를 넘지 않는지 본다. 폴더가 없으면(에셋 없이 받은 저장소) 건너뛴다.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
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

// 예술의 거리(public/artstreet). 받을 파일은 load.json 이 품질별로 정한다. 구운 빛은 구역마다 한 장이다.
const ART = 'public/artstreet';

describe.skipIf(!existsSync(ART))('예술의 거리 에셋 용량', () => {
  const files = existsSync(ART) ? walk(ART) : [];
  const size = (name) => statSync(join(ART, name)).size;
  const load = () => JSON.parse(readFileSync(join(ART, 'load.json'), 'utf8'));
  /** 그 품질로 들어설 때 받는 파일 이름. 품질이 반사 그림(probe)이나 재질 그림의 이름 틀(tex)을 따로 정하면 그것을 받는다. */
  const arrival = (plan, tier) => [
    ...plan.common.map((name) => (name.endsWith('.hdr') ? (plan[tier].probe ?? name) : name)),
    ...plan.zones.map((zone) => plan[tier].light.replace('{zone}', zone)),
    ...plan.materials.flatMap((material) =>
      plan[tier].maps.map((map) => (plan[tier].tex ?? 'tex/{material}_{map}.webp').replace('{material}', material).replace('{map}', map))),
  ];
  const TIERS = ['low', 'medium', 'high'];

  it('예술의 거리 에셋 폴더는 40MB 이하', () => {
    expect(files.reduce((sum, file) => sum + statSync(file).size, 0)).toBeLessThanOrEqual(40 * MB);
  });
  it('보통 품질로 들어설 때 받는 양은 20MB 이하', () => {
    expect(arrival(load(), 'medium').reduce((sum, name) => sum + size(name), 0)).toBeLessThanOrEqual(20 * MB);
  });
  it('낮음 품질로 들어설 때 받는 양은 8MB 이하', () => {
    expect(arrival(load(), 'low').reduce((sum, name) => sum + size(name), 0)).toBeLessThanOrEqual(8 * MB);
  });
  it('load.json 이 가리키는 파일이 모두 있다', () => {
    const plan = load();
    for (const tier of TIERS) for (const name of arrival(plan, tier)) expect(existsSync(join(ART, name)), `${tier}: ${name}`).toBe(true);
  });
  it('폴더의 모든 파일은 load.json 의 어느 품질에선가 쓰인다', () => {
    const plan = load();
    const used = new Set(['load.json', ...TIERS.flatMap((tier) => arrival(plan, tier))].map((name) => join(ART, name)));
    for (const file of files) expect(used.has(file), file).toBe(true);
  });
});
