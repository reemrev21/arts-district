// 작은 갤러리의 방: 배치 수치의 갤러리마다 방 하나를 낸다 (순수 계산).
//
// 방은 예술의 거리와 같은 좌표계에 있지만 거리에서 멀리 떨어진 자리(x 200 부근)에 따로 있다.
// 걸어서는 오갈 수 없고, 거리의 문("들어가기")과 방의 문("거리로 나가기")으로 옮겨 다닌다.
// 방의 문은 남쪽 벽에 있고, 그림은 서쪽·북쪽·동쪽 벽에 건다.
import type { ArtStreetLayout, PictureSlot } from './artStreetPlan';
import { box, inRect, yawToward, type Box, type Rect } from './types';

export interface GalleryRoom {
  id: ArtStreetLayout['galleries'][number]['id'];
  /** 가상의 이름 */
  name: string;
  /** 걸린 그림의 갈래 */
  about: string;
  /** 벽의 색 */
  wall: string;
  /** 방의 바닥(벽 안쪽) */
  rect: Rect;
  height: number;
  colliders: Box[];
  /** 그림을 거는 벽 자리 열 곳: 문에서 왼쪽 벽부터 시계 방향 */
  slots: PictureSlot[];
  /** 들어와 서는 자리 */
  entry: { position: [number, number, number]; yaw: number };
  /** 방 안의 나가는 문 */
  exit: { position: [number, number, number]; radius: number };
  /** 방 가운데의 긴 의자: 앉는 자리와 바라보는 쪽 */
  bench: { position: [number, number, number]; yaw: number };
  /** 거리 쪽의 문과, 나와서 서는 자리 */
  door: { position: [number, number, number]; radius: number; stand: { position: [number, number, number]; yaw: number } };
}

/** 방의 크기와 놓이는 자리. 첫 방의 가운데가 x0 이고 gap 만큼씩 동쪽으로 늘어선다. */
export const ROOM = { width: 10, depth: 8, height: 3.8, wall: 0.5, x0: 200, gap: 30 };
/** 벽 자리 하나에 그림이 차지할 수 있는 크기와 가운데 높이 */
export const WALL_SLOT = { width: 1.5, height: 1.15, centerY: 1.6, lift: 0.03 };
/** 긴 의자의 크기 */
export const BENCH = { width: 1.8, depth: 0.5, height: 0.45 };
/** 북쪽 벽의 넷(방 가운데에서 잰 x)과 양옆 벽의 셋(z) */
const ALONG_NORTH = [-3.6, -1.2, 1.2, 3.6];
const ALONG_SIDE = [2.2, 0, -2.2];

export function buildGalleryRooms(layout: Pick<ArtStreetLayout, 'galleries'>): GalleryRoom[] {
  return layout.galleries.map((one, index) => {
    const cx = ROOM.x0 + ROOM.gap * index;
    const [x0, z0, x1, z1]: Rect = [cx - ROOM.width / 2, -ROOM.depth / 2, cx + ROOM.width / 2, ROOM.depth / 2];
    const slot = (n: number, x: number, z: number, face: [number, number]): PictureSlot => ({
      id: `${one.id}-wall-${n}`,
      kind: 'wall',
      position: [x + face[0] * WALL_SLOT.lift, WALL_SLOT.centerY, z + face[1] * WALL_SLOT.lift],
      face,
      yaw: Math.atan2(face[0], face[1]),
      width: WALL_SLOT.width,
      height: WALL_SLOT.height,
      widest: WALL_SLOT.width,
      reach: [x + face[0] * 0.8, 1.5, z + face[1] * 0.8],
      radius: 1.9,
    });
    const slots = [
      ...ALONG_SIDE.map((z, i) => slot(i, x0, z, [1, 0])),
      ...ALONG_NORTH.map((x, i) => slot(3 + i, cx + x, z0, [0, 1])),
      ...[...ALONG_SIDE].reverse().map((z, i) => slot(7 + i, x1, z, [-1, 0])),
    ];
    const t = ROOM.wall;
    const [fx, fz] = one.face;
    return {
      id: one.id,
      name: one.name,
      about: one.about,
      wall: one.wall,
      rect: [x0, z0, x1, z1],
      height: ROOM.height,
      colliders: [
        box(x0 - t, 0, z0 - t, x1 + t, ROOM.height, z0),
        box(x0 - t, 0, z1, x1 + t, ROOM.height, z1 + t),
        box(x0 - t, 0, z0, x0, ROOM.height, z1),
        box(x1, 0, z0, x1 + t, ROOM.height, z1),
        box(cx - BENCH.width / 2, 0, -BENCH.depth / 2, cx + BENCH.width / 2, 0.9, BENCH.depth / 2),
      ],
      slots,
      entry: { position: [cx, 0, z1 - 1.4], yaw: yawToward(0, -1) },
      exit: { position: [cx, 1.5, z1 - 0.3], radius: 2 },
      bench: { position: [cx, 0, 0], yaw: yawToward(0, -1) },
      door: {
        position: [one.door.x + fx * 0.3, 1.5, one.door.z + fz * 0.3],
        radius: 2.2,
        stand: { position: [one.door.x + fx * 1.8, 0, one.door.z + fz * 1.8], yaw: yawToward(fx, fz) },
      },
    };
  });
}

/** (x, z) 가 든 방. 방 안이 아니면 null */
export const roomAt = (rooms: GalleryRoom[], x: number, z: number): GalleryRoom | null => rooms.find((room) => inRect(room.rect, x, z, ROOM.wall)) ?? null;
