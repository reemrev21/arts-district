// 외관에 얹는 Blender 부품(public/street/facades.glb)의 자리를 적는 목록과, 그 자리를 셈하는 함수.
import { Euler, Matrix4, Quaternion, Vector3, type Material } from 'three';

/** 부품 하나의 자리 (건물 기준 좌표). 부품의 원점은 밑면 가운데다. */
export interface Detail {
  model: string;
  material: Material;
  at: [number, number, number];
  scale?: [number, number, number];
  /** y 축 둘레로 도는 각. 0 이면 부품의 앞(+z)이 건물의 앞을 본다. */
  yaw?: number;
  /** z 축 둘레로 굴리는 각. 늘린 다음 굴리고, 그다음 yaw 로 돌린다. */
  roll?: number;
  /** 참이면 결(재질의 u 방향)이 위아래로 가도록 UV 를 돌려 입힌다 (세워 놓는 나무 부재). */
  grain?: boolean;
}

/** 부품을 제자리에 놓는 행렬: 늘이기 → z 축으로 굴리기 → y 축으로 돌리기 → 옮기기 */
export function detailMatrix({ at, scale, yaw = 0, roll = 0 }: Pick<Detail, 'at' | 'scale' | 'yaw' | 'roll'>): Matrix4 {
  const turn = new Quaternion().setFromEuler(new Euler(0, yaw, roll, 'YZX'));
  return new Matrix4().compose(new Vector3(...at), turn, scale ? new Vector3(...scale) : new Vector3(1, 1, 1));
}

/** 창틀 토막 하나의 자리 */
export type FrameEdge = Required<Pick<Detail, 'at' | 'scale' | 'roll'>>;

/** 가로 변의 토막이 모서리에서 세로 변의 판(두께 0.045 m)까지 덮도록 더하는 길이 */
const FRAME_LAP = 0.09;

/**
 * 창 (x0..x1, y0..y1, 벽면 z) 의 네 변에 놓을 창틀 토막. 토막은 아랫변용 1 m 짜리라서
 * 길이만큼 늘이고, 판이 창 바깥쪽에 오도록 z 축으로 굴린다. 순서는 아래, 위, 왼쪽, 오른쪽.
 */
export function frameEdges(x0: number, y0: number, x1: number, y1: number, z: number): FrameEdge[] {
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const wide: [number, number, number] = [x1 - x0 + FRAME_LAP, 1, 1];
  const tall: [number, number, number] = [y1 - y0, 1, 1];
  return [
    { at: [cx, y0, z], scale: wide, roll: 0 },
    { at: [cx, y1, z], scale: wide, roll: Math.PI },
    { at: [x0, cy, z], scale: tall, roll: -Math.PI / 2 },
    { at: [x1, cy, z], scale: tall, roll: Math.PI / 2 },
  ];
}

/** 이어 놓는 부품(돌림띠) 한 토막의 길이 (m) */
export const SECTION = 1.12;

export interface RunPiece {
  x: number;
  z: number;
  yaw: number;
  /** 길이 방향으로 늘이는 비율 */
  stretch: number;
}

/**
 * 벽의 한 변 (a → b) 을 따라 토막을 이어 놓을 자리.
 * 토막은 가는 방향의 왼쪽(-dz, dx)을 본다: +x 로 가면 +z 를, -z 로 가면 +x 를 본다.
 */
export function sectionRun(ax: number, az: number, bx: number, bz: number): RunPiece[] {
  const length = Math.hypot(bx - ax, bz - az);
  const count = Math.max(1, Math.round(length / SECTION));
  const yaw = Math.atan2(-(bz - az), bx - ax);
  const stretch = length / count / SECTION;
  return Array.from({ length: count }, (_, i) => {
    const t = (i + 0.5) / count;
    return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, yaw, stretch };
  });
}
