// 그림 파일을 전시용 크기로 줄인다. 크기 줄이기와 WebP 압축만 하고, 자르거나 색을 바꾸지 않는다.
import sharp from 'sharp';

/** [파일 이름 꼬리, 긴 변, WebP 품질] */
const SIZES = [['', 2048, 82], ['_1k', 1024, 80], ['_4k', 4096, 80]];

/**
 * @param input 원본 이미지(Buffer)
 * @param outBase 확장자를 뺀 출력 경로. outBase.webp, outBase_1k.webp, outBase_4k.webp 를 쓴다.
 * @returns {Promise<[number, number]>} 전시용(outBase.webp)의 [너비, 높이]
 */
export async function shrink(input, outBase) {
  let shown = null;
  for (const [suffix, side, quality] of SIZES) {
    const info = await sharp(input, { limitInputPixels: 400_000_000 })
      .rotate()
      .resize({ width: side, height: side, fit: 'inside', withoutEnlargement: true })
      .webp({ quality })
      .toFile(`${outBase}${suffix}.webp`);
    if (suffix === '') shown = [info.width, info.height];
  }
  return shown;
}
