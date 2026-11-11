// 유물 텍스처를 어떤 크기로 풀지 정한다. 그림 파일의 머리 부분만 읽어 크기를 알아낸다(전체를 풀지 않는다).

export interface Size {
  width: number;
  height: number;
}

/** 이보다 작은 텍스처는 받은 그대로 써도 부담이 없다 */
export const SMALL_TEXTURE = 512;

/** WebP·PNG 파일 앞부분(30바이트 이상)에서 그림 크기를 읽는다. 모르는 형식이면 null */
export function imageSize(head: Uint8Array): Size | null {
  const text = (from: number, length: number) => String.fromCharCode(...head.subarray(from, from + length));
  if (head.length >= 30 && text(0, 4) === 'RIFF' && text(8, 4) === 'WEBP') {
    const kind = text(12, 4);
    if (kind === 'VP8X') {
      return { width: 1 + (head[24] | (head[25] << 8) | (head[26] << 16)), height: 1 + (head[27] | (head[28] << 8) | (head[29] << 16)) };
    }
    if (kind === 'VP8 ') {
      return { width: (head[26] | (head[27] << 8)) & 0x3fff, height: (head[28] | (head[29] << 8)) & 0x3fff };
    }
    if (kind === 'VP8L' && head[20] === 0x2f) {
      return {
        width: 1 + (head[21] | ((head[22] & 0x3f) << 8)),
        height: 1 + ((head[22] >> 6) | (head[23] << 2) | ((head[24] & 0x0f) << 10)),
      };
    }
    return null;
  }
  if (head.length >= 24 && head[0] === 0x89 && text(1, 3) === 'PNG' && text(12, 4) === 'IHDR') {
    const u32 = (at: number) => ((head[at] << 24) | (head[at + 1] << 16) | (head[at + 2] << 8) | head[at + 3]) >>> 0;
    return { width: u32(16), height: u32(20) };
  }
  return null;
}

/**
 * 텍스처를 풀 크기. 긴 변이 maxSize 를 넘으면 비율을 지켜 줄인다.
 *
 * 줄일 필요가 없는 큰 그림도 1px 줄인다. 브라우저는 원래 크기 그대로 달라고 하면 GPU 에 올리는 순간
 * 메인 스레드에서 그림을 다루는데(2048px 한 장에 40ms 쯤), 크기를 바꿔 달라고 하면 그 일을 다른 스레드에서 미리 해 둔다.
 */
export function decodeSize(size: Size, maxSize: number): Size {
  const longest = Math.max(size.width, size.height);
  if (longest <= SMALL_TEXTURE) return size;
  const ratio = Math.min(maxSize, longest - 1) / longest;
  return { width: Math.max(1, Math.round(size.width * ratio)), height: Math.max(1, Math.round(size.height * ratio)) };
}
