// 매니페스트에 있는 유물 모델과 그림 목록의 그림(public/models)을 Vercel Blob 저장소에 올린다.
//   BLOB_READ_WRITE_TOKEN=... node scripts/upload-models.mjs [--all]
//   --all: 이미 올라가 있고 크기가 같은 파일도 다시 올린다.
// 끝나면 Vercel 프로젝트의 환경 변수 VITE_MODEL_BASE_URL 에 넣을 주소를 알려 준다.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { list, put } from '@vercel/blob';
import { uploadList } from './upload-list.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const ALL = process.argv.includes('--all');
const CONCURRENCY = 4;
const YEAR = 365 * 24 * 60 * 60;

const token = process.env.BLOB_READ_WRITE_TOKEN;
if (!token) {
  console.error('환경 변수 BLOB_READ_WRITE_TOKEN 이 필요합니다 (Vercel 대시보드의 Blob 저장소에서 확인).');
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(join(ROOT, 'data/manifest.json'), 'utf8'));
const paintingFile = join(ROOT, 'data/paintings.json');
const paintings = existsSync(paintingFile) ? JSON.parse(readFileSync(paintingFile, 'utf8')) : [];
const entries = uploadList(manifest, paintings);
/** 저장소 안 경로(앞의 / 없음) → 로컬 파일 */
const files = new Map(entries.map((one) => [one.pathname, join(ROOT, one.file)]));
const types = new Map(entries.map((one) => [one.pathname, one.contentType]));
const missing = [...files.values()].filter((path) => !existsSync(path));
if (missing.length) {
  console.error(`파일 ${missing.length}개가 없습니다 (예: ${missing[0]}). \`npm run collect\`, \`npm run collect:paintings\` 로 받으세요.`);
  process.exit(1);
}

const remote = new Map();
let origin = '';
if (!ALL) {
  let cursor;
  do {
    const page = await list({ prefix: 'models/', cursor, limit: 1000, token });
    for (const blob of page.blobs) {
      remote.set(blob.pathname, blob.size);
      origin ||= new URL(blob.url).origin;
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
}

const todo = [...files].filter(([pathname, path]) => remote.get(pathname) !== statSync(path).size);
const bytes = todo.reduce((sum, [, path]) => sum + statSync(path).size, 0);
console.log(`파일 ${files.size}개(유물 ${manifest.length}건, 그림 ${paintings.length}점) 중 ${todo.length}개를 올립니다 (${(bytes / 1e6).toFixed(0)}MB).`);

const failed = [];
let next = 0;
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    while (next < todo.length) {
      const [pathname, path] = todo[next++];
      try {
        const blob = await put(pathname, readFileSync(path), {
          access: 'public',
          addRandomSuffix: false,
          allowOverwrite: true,
          contentType: types.get(pathname),
          cacheControlMaxAge: YEAR,
          token,
        });
        origin ||= new URL(blob.url).origin;
      } catch (error) {
        failed.push(pathname);
        console.warn(`  올리지 못함: ${pathname} (${String(error.message).split('\n')[0]})`);
      }
    }
  }),
);

console.log(`올림 ${todo.length - failed.length}개, 실패 ${failed.length}개.`);
if (origin) console.log(`Vercel 환경 변수: VITE_MODEL_BASE_URL=${origin}`);
if (failed.length) process.exit(1);
