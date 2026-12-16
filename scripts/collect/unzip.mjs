// 받아 온 zip 을 한 폴더에 푼다. 받은 파일은 믿지 않는다:
// 항목 이름의 폴더 부분은 버려 정해 둔 폴더 밖에 쓰지 않고, 항목 수와 풀린 크기에 상한을 둔다.
import { writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import AdmZip from 'adm-zip';

const MAX_ENTRIES = 5000;
const MAX_UNPACKED_BYTES = 4 * 1024 ** 3;

/**
 * zip 안의 파일을 outDir 바로 아래에 푼다(폴더 구조는 버린다). 파일명은 EUC-KR 로 읽는다.
 * 풀기 전에 항목마다 적힌 크기를 더해 상한을 넘으면 멈춘다(adm-zip 은 적힌 크기까지만 풀어 준다).
 * @param {string} zipPath
 * @param {string} outDir
 * @param {{maxEntries?: number, maxBytes?: number, encoding?: string}} [limits]
 * @returns {string[]} 쓴 파일의 경로
 */
export function extractFlat(zipPath, outDir, limits = {}) {
  const { maxEntries = MAX_ENTRIES, maxBytes = MAX_UNPACKED_BYTES, encoding = 'euc-kr' } = limits;
  const decoder = new TextDecoder(encoding);
  const entries = new AdmZip(zipPath).getEntries();
  if (entries.length > maxEntries) throw new Error(`압축 파일의 항목이 너무 많음 (${entries.length}개)`);
  const files = [];
  for (const entry of entries) {
    if (entry.isDirectory) continue;
    const name = basename(decoder.decode(entry.rawEntryName).replaceAll('\\', '/'));
    if (!name || name.startsWith('.') || name.includes('\0')) continue;
    files.push({ entry, name });
  }
  const total = files.reduce((sum, { entry }) => sum + entry.header.size, 0);
  if (total > maxBytes) throw new Error(`압축을 풀면 너무 큼 (${Math.round(total / 1e6)}MB)`);
  return files.map(({ entry, name }) => {
    const target = join(outDir, name);
    writeFileSync(target, entry.getData());
    return target;
  });
}
