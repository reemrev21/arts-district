import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import AdmZip from 'adm-zip';
import { afterAll, describe, expect, it } from 'vitest';
import { extractFlat } from './unzip.mjs';

const root = mkdtempSync(join(tmpdir(), 'unzip-test-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

let serial = 0;
/** [이름, 내용] 목록으로 zip 을 만들고, zip 경로와 풀 폴더를 돌려준다. */
function zipOf(files) {
  const zip = new AdmZip();
  files.forEach(([name, body], index) => {
    // addFile 은 이름의 ../ 를 걸러 내므로, 받은 파일에 그런 이름이 든 경우를 만들려면 넣은 뒤에 이름을 바꾼다.
    const placeholder = `placeholder-${index}`;
    zip.addFile(placeholder, Buffer.from(body));
    zip.getEntries().find((entry) => entry.entryName === placeholder).entryName = name;
  });
  const dir = join(root, String(serial++));
  const out = join(dir, 'out');
  mkdirSync(out, { recursive: true });
  const path = join(dir, 'source.zip');
  zip.writeZip(path);
  return { path, out, dir };
}

describe('extractFlat', () => {
  it('폴더 구조를 버리고 한 폴더에 푼다', () => {
    const { path, out } = zipOf([
      ['model/a.obj', 'v 0 0 0'],
      ['model/tex/a.jpg', 'jpg'],
    ]);
    const written = extractFlat(path, out);
    expect(readdirSync(out).sort()).toEqual(['a.jpg', 'a.obj']);
    expect(written.sort()).toEqual([join(out, 'a.jpg'), join(out, 'a.obj')]);
    expect(readFileSync(join(out, 'a.obj'), 'utf8')).toBe('v 0 0 0');
  });

  it('폴더 밖을 가리키는 이름도 정해 둔 폴더 안에만 쓴다', () => {
    const { path, out, dir } = zipOf([
      ['../../escape.obj', 'x'],
      ['..\\..\\windows.obj', 'y'],
      ['/abs/root.obj', 'z'],
    ]);
    extractFlat(path, out);
    expect(readdirSync(out).sort()).toEqual(['escape.obj', 'root.obj', 'windows.obj']);
    expect(existsSync(join(dir, 'escape.obj'))).toBe(false);
    expect(existsSync(join(root, 'escape.obj'))).toBe(false);
  });

  it('점으로 시작하는 이름은 풀지 않는다', () => {
    const { path, out } = zipOf([
      ['.env', 'secret'],
      ['dir/.hidden', 'x'],
      ['a.obj', 'ok'],
    ]);
    extractFlat(path, out);
    expect(readdirSync(out)).toEqual(['a.obj']);
  });

  it('항목이 너무 많으면 풀지 않는다', () => {
    const { path, out } = zipOf([
      ['a.obj', '1'],
      ['b.obj', '2'],
      ['c.obj', '3'],
    ]);
    expect(() => extractFlat(path, out, { maxEntries: 2 })).toThrow('항목이 너무 많음');
    expect(readdirSync(out)).toEqual([]);
  });

  it('풀린 크기의 합이 상한을 넘으면 하나도 풀지 않는다', () => {
    const { path, out } = zipOf([
      ['a.obj', 'a'.repeat(600)],
      ['b.obj', 'b'.repeat(600)],
    ]);
    expect(() => extractFlat(path, out, { maxBytes: 1000 })).toThrow('압축을 풀면 너무 큼');
    expect(readdirSync(out)).toEqual([]);
  });
});
