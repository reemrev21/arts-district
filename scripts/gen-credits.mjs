// data/manifest.json, data/street-sources.json, data/paintings.json 에서 CREDITS.md 를 만든다. 실행: npm run credits
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { creditsMarkdown } from './gen-credits-lib.mjs';

const root = new URL('..', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('data/manifest.json', root), 'utf8'));
// 예술의 거리에 쓴 외부 공개 자료. scripts/street-sources/ 가 받아 적은 파일이며, 없으면 거리 항목 없이 만든다.
const streetFile = new URL('data/street-sources.json', root);
const street = existsSync(streetFile) ? JSON.parse(readFileSync(streetFile, 'utf8')).sources : [];
// 예술의 거리에 건 그림. 그림 수집 스크립트가 쓴 파일이며, 없으면 그림 항목 없이 만든다.
const paintingFile = new URL('data/paintings.json', root);
const paintings = existsSync(paintingFile) ? JSON.parse(readFileSync(paintingFile, 'utf8')) : [];
writeFileSync(new URL('CREDITS.md', root), creditsMarkdown(manifest, street, paintings));
console.log(`CREDITS.md: 유물 ${manifest.length}건, 거리 자료 ${street.length}건, 그림 ${paintings.length}점`);
