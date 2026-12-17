// 사이트 아이콘(파비콘)을 만든다: 먹색 바탕에 아이보리색 A 한 글자.
// A 는 워드마크와 같은 글꼴 Bodoni Moda(SIL OFL 1.1, wght 400)의 글리프 외곽선을 그대로 옮긴 것이다.
// 글꼴 파일 @fontsource-variable/bodoni-moda/files/bodoni-moda-latin-opsz-normal.woff2 를 fontTools 로
// 아래 광학 크기(opsz)에서 고정한 뒤 'A' 를 SVG 경로로 뽑았다(단위 2000/em, y 는 위쪽이 +).
//
// - 큰 아이콘(apple-touch-icon): 시작 화면 워드마크가 쓰는 opsz 96 의 실루엣에 같은 색 외곽선을 조금 더했다.
//   opsz 96 의 가는 획은 홈 화면 크기(60pt 안팎)에서 거의 보이지 않는다.
// - 작은 아이콘(favicon.svg, favicon.ico): opsz 11 에 같은 색 외곽선을 더해 가장 얇은 획을 조금 두껍게 했다.
//   opsz 96 의 가는 획은 16px 에서 사라져 A 가 사선 하나로만 보인다.
//
// 실행: node scripts/favicon.mjs  → public/favicon.svg, public/favicon.ico, public/apple-touch-icon.png
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';

const BG = '#121210';
const FG = '#F5EFE3';

const GLYPH = {
  // opsz 96: 워드마크와 같은 모양
  display: {
    bounds: [37, 0, 1437, 1530],
    d: 'M401 486V490H1037V486ZM766 1530 1295 4H1437V0H857V4H1076L672 1256L234 4H477V0H37V4H230L762 1530Z',
  },
  // opsz 11: 작은 글자용으로 가는 획이 두꺼운 모양
  text: {
    bounds: [62, 0, 1482, 1529],
    d: 'M432 469V508H1080V469ZM810 1529 1326 39H1482V0H902V39H1107L714 1256L290 39H502V0H62V39H245L769 1529Z',
  },
};

/**
 * 정사각형 아이콘 SVG.
 * @param {keyof GLYPH} glyph
 * @param {{ size: number, fill: number, extra?: number }} o fill = 글자 높이가 칸에서 차지하는 비율,
 *   extra = 획을 두껍게 하는 같은 색 외곽선 굵기(글꼴 단위)
 */
export function iconSvg(glyph, { size, fill, extra = 0 }) {
  const { bounds: [x0, y0, x1, y1], d } = GLYPH[glyph];
  const s = (size * fill) / (y1 - y0);
  const tx = (size - (x1 - x0) * s) / 2 - x0 * s;
  const ty = (size + (y1 - y0) * s) / 2 + y0 * s;
  const n = (v) => +v.toFixed(5);
  const stroke = extra ? ` stroke="${FG}" stroke-width="${extra}" stroke-miterlimit="8"` : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">` +
    `<rect width="${size}" height="${size}" fill="${BG}"/>` +
    `<path transform="matrix(${n(s)} 0 0 ${n(-s)} ${n(tx)} ${n(ty)})" fill="${FG}"${stroke} d="${d}"/>` +
    `</svg>\n`
  );
}

// 32 칸 격자에 글자 높이 24(fill 0.75): 16px 에서 꼭짓점이 2px, 바닥 세리프가 14px 경계에 맞는다.
const SMALL = iconSvg('text', { size: 32, fill: 0.75, extra: 40 });
// iOS 가 모서리를 둥글게 잘라 내므로 여백을 더 둔다.
const LARGE = iconSvg('display', { size: 180, fill: 0.6, extra: 24 });

const png = (svg, px) => sharp(Buffer.from(svg), { density: 72 * (px / 32) * 4 }).resize(px, px).png().toBuffer();

/** PNG 를 그대로 담는 ICO(Vista 이후 모든 브라우저가 읽는다). */
function ico(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(0, 0);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ px, buf }, i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(px >= 256 ? 0 : px, e);
    head.writeUInt8(px >= 256 ? 0 : px, e + 1);
    head.writeUInt16LE(1, e + 4);
    head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(buf.length, e + 8);
    head.writeUInt32LE(offset, e + 12);
    offset += buf.length;
  });
  return Buffer.concat([head, ...images.map((im) => im.buf)]);
}

writeFileSync('public/favicon.svg', SMALL);
const sizes = [16, 32, 48];
writeFileSync('public/favicon.ico', ico(await Promise.all(sizes.map(async (px) => ({ px, buf: await png(SMALL, px) })))));
writeFileSync('public/apple-touch-icon.png', await sharp(Buffer.from(LARGE), { density: 72 * 4 }).resize(180, 180).png().toBuffer());
console.log('public/favicon.svg, public/favicon.ico (16·32·48), public/apple-touch-icon.png (180) 를 만들었습니다.');
