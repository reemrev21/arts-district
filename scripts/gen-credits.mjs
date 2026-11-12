// data/manifest.json 과 data/street-sources.json 에서 CREDITS.md 를 만든다. 실행: npm run credits
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { creditsMarkdown } from './gen-credits-lib.mjs';

const root = new URL('..', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('data/manifest.json', root), 'utf8'));
// 예술의 거리에 쓴 외부 공개 자료. scripts/street-sources/ 가 받아 적은 파일이며, 없으면 거리 항목 없이 만든다.
const streetFile = new URL('data/street-sources.json', root);
const street = existsSync(streetFile) ? JSON.parse(readFileSync(streetFile, 'utf8')).sources : [];
writeFileSync(new URL('CREDITS.md', root), creditsMarkdown(manifest, street));
console.log(`CREDITS.md: 유물 ${manifest.length}건, 거리 자료 ${street.length}건`);
