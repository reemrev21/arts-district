// data/manifest.json 을 검증한다. 오류가 있으면 exit 1. (tsx 로 실행)
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateManifest } from '../src/data/validate.ts';
import { PACING, sameCourses, validateDocent } from '../src/docent/script.ts';
import { validatePaintings } from '../src/data/validatePaintings.ts';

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
let docent;
if (!existsSync(docentPath)) {
  errors.push('data/docent.ko.json 이 없습니다');
} else {
  try {
    docent = JSON.parse(readFileSync(docentPath, 'utf8'));
  } catch (error) {
    errors.push(`data/docent.ko.json 을 읽을 수 없습니다: ${error.message}`);
  }
}

// 영어 대본: 한국어 대본과 같은 검사를 영어의 문장 길이·읽는 속도로 하고, 정류장이 한국어 대본과 같아야 한다.
const docentEnPath = new URL('data/docent.en.json', root);
let docentEn;
if (!existsSync(docentEnPath)) {
  errors.push('data/docent.en.json 이 없습니다');
} else {
  try {
    docentEn = JSON.parse(readFileSync(docentEnPath, 'utf8'));
  } catch (error) {
    errors.push(`data/docent.en.json 을 읽을 수 없습니다: ${error.message}`);
  }
}

// 그림 매니페스트. 그림을 아직 모으지 않은 저장소에는 없을 수 있다.
const paintingsPath = new URL('data/paintings.json', root);
let paintings = [];
if (existsSync(paintingsPath)) {
  try {
    paintings = JSON.parse(readFileSync(paintingsPath, 'utf8'));
  } catch (error) {
    errors.push(`data/paintings.json 을 읽을 수 없습니다: ${error.message}`);
  }
  if (!Array.isArray(paintings)) {
    errors.push('data/paintings.json 은 배열이어야 합니다');
    paintings = [];
  }
  errors.push(...validatePaintings(paintings, items.map((item) => item?.id)));
  // 그림 파일도 git 에 넣지 않는다. 폴더가 있을 때만 실제 파일 유무를 확인한다.
  if (existsSync(new URL('public/models/paintings/', root))) {
    const lost = paintings.filter((one) => ['image', 'imageSmall', 'imageLarge']
      .some((key) => typeof one?.[key] !== 'string' || !existsSync(fileURLToPath(new URL(`public${one[key]}`, root)))));
    if (lost.length) errors.push(`그림 파일이 없는 그림 ${lost.length}점 (예: ${lost.slice(0, 5).map((one) => one?.id).join(', ')}). \`npm run collect:paintings\` 로 받으세요.`);
  }
}

// 그림 목록이 있으면 회화관 코스도 함께 본다(그 정류장은 회화관에 걸린 그림이어야 한다).
if (docent !== undefined) {
  const pictures = existsSync(paintingsPath) ? paintings.filter((one) => one && typeof one === 'object') : undefined;
  errors.push(...validateDocent(docent, items, pictures));
}
if (docentEn !== undefined) {
  const pictures = existsSync(paintingsPath) ? paintings.filter((one) => one && typeof one === 'object') : undefined;
  errors.push(...validateDocent(docentEn, items, pictures, PACING.en).map((error) => `docent.en › ${error}`));
  if (docent !== undefined) errors.push(...sameCourses(docent, docentEn).map((error) => `docent.en › ${error}`));
}

if (errors.length) {
  console.error(`매니페스트 검증 실패 (${errors.length}건):`);
  for (const error of errors.slice(0, 50)) console.error(`  - ${error}`);
  process.exit(1);
}
console.log(`매니페스트 검증 통과: 유물 ${items.length}건, 그림 ${paintings.length}점, 모두 라이선스·출처 표기 완비, 도슨트 대본 ${docent && typeof docent === 'object' ? Object.keys(docent).length : 0}코스`);
