// 실내에 얹는 Blender 부품(public/street/interior.glb)의 자리를 평면에서 셈한다.
// 부품은 scripts/blender/interior_kit.py 가 만든다. 재질은 interior.ts 가 tone 을 보고 입힌다.
import { CEILING, type InteriorPlan } from './plan';

export interface FinishPiece {
  model: 'downlight' | 'track_head' | 'door_frame' | 'plinth_edge';
  /** frame: 문틀(걸레받이와 같은 재질), lamp: 조명 기구의 검은 몸통, metal: 금속 */
  tone: 'frame' | 'lamp' | 'metal';
  at: [number, number, number];
  scale?: [number, number, number];
  yaw?: number;
  roll?: number;
}

export interface FinishOptions {
  /** 천장 보의 높이 (없으면 0). 전시 조명은 보 아래에 달린다. */
  beamDepth: number;
  beams?: { spacing: number; cross?: boolean };
  /** 빛나는 천장 판이 있는 양식 (천장 조명을 따로 놓지 않는다) */
  panels?: boolean;
}

/** 전시 조명이 전시 자리에서 앞으로 나온 거리 */
const LAMP_REACH = 1.1;
/** 천장 조명 사이의 거리 */
const DOWNLIGHT_GAP = 3.6;
/** 문틀 윗변이 양옆 문틀의 너비(0.1 m)까지 덮도록 더하는 길이 */
const HEAD_LAP = 0.2;
/** 전시대 밑 띠가 모서리에서 옆 띠(나온 길이 0.014 m)와 만나도록 더하는 길이 */
const EDGE_LAP = 0.028;

/** lo..hi 를 따라 놓을 자리. gap 이 있으면 보 사이 칸의 가운데만 고른다. */
function spread(lo: number, hi: number, gap?: number): number[] {
  if (!gap) {
    const count = Math.max(1, Math.round((hi - lo) / DOWNLIGHT_GAP));
    return Array.from({ length: count }, (_, i) => lo + ((hi - lo) * (i + 0.5)) / count);
  }
  const count = Math.max(1, Math.round((hi - lo) / gap));
  const bay = (hi - lo) / count;
  const step = Math.max(1, Math.round(DOWNLIGHT_GAP / bay));
  const out: number[] = [];
  for (let i = Math.floor(step / 2); i < count; i += step) out.push(lo + bay * (i + 0.5));
  return out.length ? out : [lo + bay * (Math.floor(count / 2) + 0.5)];
}

/** lo..hi 의 가운데. gap 이 있으면 가운데에 가장 가까운 칸의 가운데. */
function middle(lo: number, hi: number, gap?: number): number {
  if (!gap) return (lo + hi) / 2;
  const count = Math.max(1, Math.round((hi - lo) / gap));
  return lo + ((hi - lo) / count) * (Math.floor(count / 2) + 0.5);
}

export function interiorFinish(plan: InteriorPlan, options: FinishOptions): FinishPiece[] {
  const pieces: FinishPiece[] = [];

  // 문틀: 토막은 x 방향 1 m 짜리이고 벽 속 쪽이 -y 다. 길이만큼 늘이고 굴려 위와 양옆에 놓는다.
  for (const door of plan.doors) {
    if (door.kind === 'portal') continue;
    const yaw = door.line === 'z' ? 0 : -Math.PI / 2;
    const at = (along: number, y: number): [number, number, number] => (door.line === 'z' ? [along, y, door.at] : [door.at, y, along]);
    const mid = door.y + door.height / 2;
    pieces.push(
      { model: 'door_frame', tone: 'frame', at: at(door.center, door.y + door.height), scale: [door.width + HEAD_LAP, 1, 1], roll: Math.PI, yaw },
      { model: 'door_frame', tone: 'frame', at: at(door.center - door.width / 2, mid), scale: [door.height, 1, 1], roll: -Math.PI / 2, yaw },
      { model: 'door_frame', tone: 'frame', at: at(door.center + door.width / 2, mid), scale: [door.height, 1, 1], roll: Math.PI / 2, yaw },
    );
  }

  // 전시 조명
  for (const slot of plan.slots) {
    const room = plan.rooms.find((one) => one.id === slot.roomId)!;
    const y = slot.position[1] + CEILING - (room.open ? 0 : options.beamDepth + 0.07);
    pieces.push({ model: 'track_head', tone: 'lamp', at: [slot.position[0] + slot.facing[0] * LAMP_REACH, y, slot.position[2] + slot.facing[1] * LAMP_REACH] });
  }

  // 천장 조명: 로비와 홀의 긴 쪽을 따라 한 줄 (두 줄의 레일 조명 사이)
  if (!options.panels) {
    for (const room of plan.rooms) {
      if ((room.kind !== 'lobby' && room.kind !== 'hall') || room.open) continue;
      const [x0, z0, x1, z1] = room.rect;
      const longZ = z1 - z0 >= x1 - x0;
      // 보는 긴 쪽을 따라 늘어서고, 격자 천장이면 짧은 쪽으로도 놓인다.
      const gap = options.beams?.spacing;
      const crossGap = options.beams?.cross ? gap : undefined;
      const y = room.y + CEILING;
      if (longZ) {
        const x = middle(x0, x1, crossGap);
        for (const z of spread(z0, z1, gap)) pieces.push({ model: 'downlight', tone: 'metal', at: [x, y, z] });
      } else {
        const z = middle(z0, z1, crossGap);
        for (const x of spread(x0, x1, gap)) pieces.push({ model: 'downlight', tone: 'metal', at: [x, y, z] });
      }
    }
  }

  // 전시대 밑 띠: 앞, 뒤, 양옆
  for (const slot of plan.slots) {
    const [w, d, h] = slot.stand;
    // 벽에 건 그림은 받침이 없다.
    if (h < 0.05 || slot.display === 'hung') continue;
    const [x, y, z] = slot.position;
    const [fx, fz] = slot.facing;
    // 앞을 보고 오른쪽 (facing 을 y 축으로 -90° 돌린 방향)
    const [sx, sz] = [-fz, fx];
    for (const [nx, nz, reach, length] of [
      [fx, fz, d / 2, w],
      [-fx, -fz, d / 2, w],
      [sx, sz, w / 2, d],
      [-sx, -sz, w / 2, d],
    ]) {
      pieces.push({ model: 'plinth_edge', tone: 'metal', at: [x + nx * reach, y, z + nz * reach], scale: [length + EDGE_LAP, 1, 1], yaw: Math.atan2(nx, nz) });
    }
  }
  return pieces;
}
