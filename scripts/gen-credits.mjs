// data/manifest.json 에서 CREDITS.md 를 만든다. 실행: npm run credits
import { readFileSync, writeFileSync } from 'node:fs';
import { creditsMarkdown } from './gen-credits-lib.mjs';

const root = new URL('..', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('data/manifest.json', root), 'utf8'));
writeFileSync(new URL('CREDITS.md', root), creditsMarkdown(manifest));
console.log(`CREDITS.md: 유물 ${manifest.length}건`);
