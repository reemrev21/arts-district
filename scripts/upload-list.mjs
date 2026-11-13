// Blob 저장소에 올릴 파일 목록. 매니페스트와 그림 목록에 적힌 파일만 올린다.

const SAFE = /^\/models\/[A-Za-z0-9._\-/]+$/;

function entry(path, contentType) {
  if (typeof path !== 'string' || !SAFE.test(path) || path.includes('..')) {
    throw new Error(`올릴 경로가 /models/ 아래가 아닙니다: ${path}`);
  }
  return { pathname: path.slice(1), file: `public${path}`, contentType };
}

/**
 * manifest: data/manifest.json, paintings: data/paintings.json.
 * 돌려주는 값: 저장소 안 경로(pathname), 저장소 루트에서 본 로컬 파일(file), 형식(contentType).
 */
export function uploadList(manifest, paintings = []) {
  return [
    ...manifest.map((item) => entry(item.model, 'model/gltf-binary')),
    ...paintings.flatMap((one) => [one.image, one.imageSmall, one.imageLarge].map((path) => entry(path, 'image/webp'))),
  ];
}
