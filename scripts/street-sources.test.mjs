// 예술의 거리에 쓴 외부 자료의 기록(data/street-sources.json)과 받는 스크립트를 본다.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALLOWED_HOSTS, assertHost, planDownloads, recordSource, run, saveSources, validateSources } from './street-sources/lib.mjs';

const good = () => ({
  id: 'some_stone',
  name: 'Some Stone',
  pageUrl: 'https://polyhaven.com/a/some_stone',
  license: 'CC0',
  licenseEvidenceUrl: 'https://polyhaven.com/license',
  verifiedAt: '2026-11-12',
  usedIn: ['cobble'],
  files: ['some_stone/diffuse.jpg', 'some_stone/normal.jpg', 'some_stone/arm.jpg'],
});
// 실제 응답(https://api.polyhaven.com/files/<id>)에서 쓰는 부분만 남긴 조각
const filesOf = (id) => ({
  Diffuse: { '2k': { jpg: { url: `https://dl.polyhaven.org/x/${id}_diff_2k.jpg` } }, '4k': { jpg: { url: 'no' } } },
  nor_gl: { '2k': { jpg: { url: `https://dl.polyhaven.org/x/${id}_nor_gl_2k.jpg` } } },
  nor_dx: { '2k': { jpg: { url: 'no' } } },
  arm: { '2k': { jpg: { url: `https://dl.polyhaven.org/x/${id}_arm_2k.jpg` } } },
});

describe('거리 외부 자료 기록', () => {
  it('받는 곳은 Poly Haven 하나다', () => {
    expect(ALLOWED_HOSTS).toEqual(['polyhaven.com']);
  });
  it('Poly Haven 이 아닌 주소의 파일은 받지 않는다', () => {
    expect(() => assertHost('https://example.com/a.jpg')).toThrow(/polyhaven/);
    expect(() => assertHost('https://polyhaven.com.example.com/a.jpg')).toThrow(/polyhaven/);
    expect(() => assertHost('http://dl.polyhaven.org/a.jpg')).toThrow(/polyhaven/);
    expect(() => assertHost('https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/x/x_diff_2k.jpg')).not.toThrow();
    expect(() => assertHost('https://api.polyhaven.com/info/x')).not.toThrow();
  });
  it('기록이 검사를 통과하지 못하면 파일을 쓰지 않는다', async () => {
    const writes = [];
    await expect(saveSources([{ ...good(), license: 'CC-BY' }], (sources) => writes.push(sources))).rejects.toThrow(/CC0/);
    expect(writes).toEqual([]);
    await saveSources([good()], (sources) => writes.push(sources));
    expect(writes).toEqual([[good()]]);
  });
  it('validateSources: 온전한 항목은 문제가 없다', () => {
    expect(validateSources([good()])).toEqual([]);
  });
  it('validateSources: license 가 CC0 가 아니면 문제로 잡는다', () => {
    expect(validateSources([{ ...good(), license: 'CC-BY-4.0' }]).length).toBe(1);
  });
  it('validateSources: pageUrl 의 호스트가 ALLOWED_HOSTS 밖이면 문제로 잡는다', () => {
    expect(validateSources([{ ...good(), pageUrl: 'https://example.com/a/some_stone' }]).length).toBe(1);
    expect(validateSources([{ ...good(), pageUrl: 'https://polyhaven.com.example.com/a/x' }]).length).toBe(1);
  });
  it.each(['name', 'pageUrl', 'licenseEvidenceUrl', 'verifiedAt', 'usedIn', 'files'])('validateSources: %s 가 비면 문제로 잡는다', (key) => {
    const empty = Array.isArray(good()[key]) ? [] : '';
    expect(validateSources([{ ...good(), [key]: empty }]).length).toBeGreaterThan(0);
  });
  it('validateSources: verifiedAt 이 YYYY-MM-DD 가 아니면 문제로 잡는다', () => {
    expect(validateSources([{ ...good(), verifiedAt: '12/11/2026' }]).length).toBe(1);
  });
  it('recordSource: 같은 id 를 다시 적으면 항목이 늘지 않고 바뀐다', () => {
    const once = recordSource([], good());
    const twice = recordSource(once, { ...good(), verifiedAt: '2026-12-01' });
    expect(twice.length).toBe(1);
    expect(twice[0].verifiedAt).toBe('2026-12-01');
  });
  it('planDownloads: Diffuse·nor_gl·arm 의 2k jpg 세 개를 diffuse.jpg·normal.jpg·arm.jpg 로 받는다', () => {
    expect(planDownloads('some_stone', filesOf('some_stone'))).toEqual([
      { url: 'https://dl.polyhaven.org/x/some_stone_diff_2k.jpg', to: 'some_stone/diffuse.jpg' },
      { url: 'https://dl.polyhaven.org/x/some_stone_nor_gl_2k.jpg', to: 'some_stone/normal.jpg' },
      { url: 'https://dl.polyhaven.org/x/some_stone_arm_2k.jpg', to: 'some_stone/arm.jpg' },
    ]);
  });
  it('planDownloads: 셋 중 하나라도 없으면 던진다', () => {
    const files = filesOf('some_stone');
    delete files.arm;
    expect(() => planDownloads('some_stone', files)).toThrow(/arm/);
  });
});

// 받는 흐름: 네트워크와 파일을 주입해 본다.
function fakeWorld({ failOn = null, have = [] } = {}) {
  const disk = new Map(have.map((path) => [path, 'old']));
  const requests = [];
  let saved = null;
  const io = {
    getJson: async (url) => {
      requests.push(url);
      const id = url.split('/').pop();
      return url.includes('/info/') ? { name: `Name of ${id}` } : filesOf(id);
    },
    download: async (url, to) => {
      requests.push(url);
      if (failOn && url.includes(failOn)) throw new Error('끊김');
      disk.set(to, 'new');
    },
    exists: (path) => disk.has(path),
    remove: (path) => disk.delete(path),
    readSources: () => [],
    writeSources: (sources) => {
      saved = sources;
    },
    today: () => '2026-11-12',
    pause: async () => {},
    log: () => {},
  };
  return { io, disk, requests, saved: () => saved };
}

describe('거리 외부 자료 받기', () => {
  const wanted = { cobble: 'aaa', plaster: 'bbb' };

  it('모두 받으면 쓰임새마다 항목을 적는다', async () => {
    const world = fakeWorld();
    await run(wanted, world.io);
    const saved = world.saved();
    expect(saved.map((one) => one.id)).toEqual(['aaa', 'bbb']);
    expect(saved[0]).toEqual({
      id: 'aaa',
      name: 'Name of aaa',
      pageUrl: 'https://polyhaven.com/a/aaa',
      license: 'CC0',
      licenseEvidenceUrl: 'https://polyhaven.com/license',
      verifiedAt: '2026-11-12',
      usedIn: ['cobble'],
      files: ['aaa/diffuse.jpg', 'aaa/normal.jpg', 'aaa/arm.jpg'],
    });
    expect(validateSources(saved)).toEqual([]);
  });
  it('한 자료를 받다가 실패하면 그 자료는 기록에 남지 않고 run 이 던진다', async () => {
    const world = fakeWorld({ failOn: 'bbb_nor_gl' });
    await expect(run(wanted, world.io)).rejects.toThrow(/bbb/);
    expect(world.saved().map((one) => one.id)).toEqual(['aaa']);
    expect(world.disk.has('bbb/diffuse.jpg')).toBe(false);
  });
  it('이미 세 파일이 있는 자료는 다시 받지 않는다', async () => {
    const world = fakeWorld({ have: ['aaa/diffuse.jpg', 'aaa/normal.jpg', 'aaa/arm.jpg'] });
    await run(wanted, world.io);
    expect(world.requests.some((url) => url.includes('aaa_'))).toBe(false);
    expect(world.disk.get('aaa/diffuse.jpg')).toBe('old');
    expect(world.saved().map((one) => one.id)).toEqual(['aaa', 'bbb']);
  });
  it('한 자료를 두 쓰임새에 쓰면 항목은 하나이고 usedIn 에 둘 다 적힌다', async () => {
    const world = fakeWorld();
    await run({ cobble: 'aaa', paving: 'aaa' }, world.io);
    expect(world.saved()).toHaveLength(1);
    expect(world.saved()[0].usedIn).toEqual(['cobble', 'paving']);
  });
});

describe.skipIf(!existsSync('data/street-sources.json'))('기록과 실제 파일', () => {
  const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
  it('data/street-sources.json 은 validateSources 를 통과한다', () => {
    expect(validateSources(read('data/street-sources.json').sources)).toEqual([]);
  });
  it('wanted.json 의 모든 쓰임새가 어느 항목의 usedIn 에 있다', () => {
    const used = read('data/street-sources.json').sources.flatMap((one) => one.usedIn);
    for (const use of Object.keys(read('scripts/street-sources/wanted.json'))) expect(used).toContain(use);
  });
  it.skipIf(!existsSync('public/artstreet/tex'))('public/artstreet/tex 의 재질 이름은 모두 wanted.json 의 쓰임새다', () => {
    const uses = Object.keys(read('scripts/street-sources/wanted.json'));
    // 낮음 품질용 작은 색 그림은 <쓰임새>_c_1k.webp 다. 같은 자료를 줄인 것이므로 쓰임새 이름은 같아야 한다.
    for (const file of readdirSync('public/artstreet/tex')) expect(uses, file).toContain(file.replace(/_(c|n|orm|c_1k)\.webp$/, ''));
  });
});
