// 유물 모델을 화면에 올리기 전의 무거운 계산을 워커에서 한다: 텍스처 풀기와 크기 맞추기, 빠진 법선 계산.
// 화면을 그리는 스레드에서 하면 그때마다 수십 ms 씩 멈춰서, 걷는 동안 가까운 벽과 기둥이 떨려 보인다.
// (브라우저는 그림을 푼 뒤의 크기 조정과 픽셀 변환을 요청한 스레드에서 한다. 그래서 요청부터 워커에서 한다.)
import { vertexNormals } from './normals';
import { decodeSize, imageSize } from './textureSize';

export type ModelRequest =
  | { id: number; kind: 'texture'; blob: Blob; maxSize: number }
  | { id: number; kind: 'normals'; position: Float32Array; index: Uint16Array | Uint32Array | null };
export type ModelReply = { id: number; bitmap: ImageBitmap } | { id: number; normals: Float32Array } | { id: number; error: string };

const options = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' } as const;

async function decode(blob: Blob, maxSize: number): Promise<ImageBitmap> {
  let size = imageSize(new Uint8Array(await blob.slice(0, 32).arrayBuffer()));
  if (!size) {
    // 머리 부분으로 크기를 알 수 없는 형식: 한 번 풀어서 크기를 본다.
    const probe = await createImageBitmap(blob, options);
    size = { width: probe.width, height: probe.height };
    probe.close();
  }
  const fit = decodeSize(size, maxSize);
  return createImageBitmap(blob, { ...options, resizeWidth: fit.width, resizeHeight: fit.height, resizeQuality: 'high' });
}

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<ModelRequest>) => void) | null;
  postMessage(reply: ModelReply, transfer?: Transferable[]): void;
};
scope.onmessage = async ({ data }) => {
  try {
    if (data.kind === 'texture') {
      const bitmap = await decode(data.blob, data.maxSize);
      scope.postMessage({ id: data.id, bitmap }, [bitmap]);
    } else {
      const normals = vertexNormals(data.position, data.index);
      scope.postMessage({ id: data.id, normals }, [normals.buffer]);
    }
  } catch (error) {
    scope.postMessage({ id: data.id, error: String(error) });
  }
};
