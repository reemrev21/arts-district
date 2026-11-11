// 이미 받아 둔 스미스소니언 모델(public/models/si)을 압축한다. 이미 압축된 파일은 건너뛴다.
//   node scripts/optimize-models.mjs
// 원본은 data/raw/si-original/ 로 옮겨 둔다(결과를 확인한 뒤 지워도 된다).
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isOptimized, optimizeGlb } from './collect/optimize.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const MODEL_DIR = join(ROOT, 'public/models/si');
const BACKUP_DIR = join(ROOT, 'data/raw/si-original');
const WORK_DIR = join(ROOT, 'data/raw/si-work');
const CONCURRENCY = 4;

if (!existsSync(MODEL_DIR)) {
  console.error('public/models/si 가 없습니다. 먼저 `npm run collect` 를 실행하세요.');
  process.exit(1);
}
mkdirSync(BACKUP_DIR, { recursive: true });
mkdirSync(WORK_DIR, { recursive: true });

const names = readdirSync(MODEL_DIR).filter((name) => name.endsWith('.glb'));
const todo = names.filter((name) => !isOptimized(join(MODEL_DIR, name)));
console.log(`모델 ${names.length}개 중 ${todo.length}개를 압축합니다.`);

let before = 0;
let after = 0;
const failed = [];
let next = 0;
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    while (next < todo.length) {
      const name = todo[next++];
      const source = join(MODEL_DIR, name);
      const work = join(WORK_DIR, name);
      try {
        await optimizeGlb(source, work);
        if (!isOptimized(work)) throw new Error('압축 결과를 읽을 수 없음');
        before += statSync(source).size;
        after += statSync(work).size;
        renameSync(source, join(BACKUP_DIR, name));
        renameSync(work, source);
      } catch (error) {
        rmSync(work, { force: true });
        failed.push(name);
        console.warn(`  압축하지 못함: ${name} (${String(error.message).split('\n')[0]})`);
      }
    }
  }),
);
rmSync(WORK_DIR, { recursive: true, force: true });

const mb = (bytes) => `${(bytes / 1e6).toFixed(0)}MB`;
console.log(`압축 ${todo.length - failed.length}개: ${mb(before)} → ${mb(after)}. 실패 ${failed.length}개.`);
if (failed.length) process.exit(1);
