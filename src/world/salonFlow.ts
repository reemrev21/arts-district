/** 회화관(SALON)을 드나드는 흐름에서 장면과 관계없이 정해지는 것들 */

/**
 * 그림을 걸어 둘 방: 지금 들어선 그림 방과 바로 앞에 있던 그림 방만 남긴다(지금 방이 먼저).
 * 방 하나의 그림이 열네 점이라, 지나온 방을 모두 두면 그림 메모리가 계속 쌓인다.
 */
export function roomsToKeep(previous: string | null, next: string | null): string[] {
  const keep: string[] = [];
  for (const id of [next, previous]) if (id !== null && !keep.includes(id)) keep.push(id);
  return keep;
}

/** 회화관에서 나가 서는 곳: 예술의 거리를 받아 두었으면 앞마당의 문 앞, 아니면 박물관 지구의 통로 입구 앞 */
export const exitTarget = (streetReady: boolean): 'forecourt' | 'passage' => (streetReady ? 'forecourt' : 'passage');
