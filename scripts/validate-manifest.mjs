// data/manifest.json 을 검증한다. 오류가 있으면 exit 1. (tsx 로 실행)
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateManifest } from '../src/data/validate.ts';
import { validateDocent } from '../src/docent/script.ts';

const root = new URL('../', import.meta.url);
const manifestPath = new URL('data/manifest.json', root);

if (!existsSync(manifestPath)) {
  console.error('data/manifest.json 이 없습니다. 먼저 `npm run collect` 를 실행하세요.');
  process.exit(1);
}

const items = JSON.parse(readFileSync(manifestPath, 'utf8'));
if (!Array.isArray(items)) {
  console.error('data/manifest.json 은 배열이어야 합니다.');
  process.exit(1);
}

const errors = validateManifest(items);

// 모델 파일은 git 에 넣지 않으므로, 폴더가 있을 때만 실제 파일 유무를 확인한다.
const missing = [];
if (existsSync(new URL('public/models/', root))) {
  for (const item of items) {
    if (typeof item?.model !== 'string') continue;
    if (!existsSync(fileURLToPath(new URL(`public${item.model}`, root)))) missing.push(item.id);
  }
}
if (missing.length) {
  errors.push(`모델 파일이 없는 유물 ${missing.length}건 (예: ${missing.slice(0, 5).join(', ')}). \`npm run collect\` 로 받으세요.`);
}

// 도슨트 대본이 매니페스트의 유물만 가리키는지 확인한다.
const docentPath = new URL('data/docent.ko.json', root);
if (!existsSync(docentPath)) {
  errors.push('data/docent.ko.json 이 없습니다');
} else {
  let docent;
  try {
    docent = JSON.parse(readFileSync(docentPath, 'utf8'));
  } catch (error) {
    errors.push(`data/docent.ko.json 을 읽을 수 없습니다: ${error.message}`);
  }
  if (docent !== undefined) errors.push(...validateDocent(docent, items));
}

if (errors.length) {
  console.error(`매니페스트 검증 실패 (${errors.length}건):`);
  for (const error of errors.slice(0, 50)) console.error(`  - ${error}`);
  process.exit(1);
}
console.log(`매니페스트 검증 통과: ${items.length}건, 모두 라이선스·출처 표기 완비, 도슨트 대본 5코스`);
