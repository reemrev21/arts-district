// 박물관 내부의 평면: 방, 벽, 문, 계단, 전시 자리, 가구를 순수 계산으로 정한다 (three.js 없음).
// 좌표는 건물마다 따로 쓴다: 정문이 원점, 안쪽이 -z, 층 바닥 높이는 층 번호 × FLOOR_H.
import { itemCount, roomKey, type DisplayMode, type MuseumDef, type MuseumId } from '../data/museums';
import { t } from '../i18n/lang';
import { EXIT_TO_STREET, GUIDE_LABEL, SIT_LABEL } from '../i18n/words';
import type { PictureSlot } from './artStreetPlan';
import { box, groundHeight, inRect, yawToward, type Box, type Flat, type Interactable, type Ramp, type Rect, type Terrain, type Walkable } from './types';

export const FLOOR_H = 6;
/** 천장 높이 (바닥에서) */
export const CEILING = 5.2;
export const WALL_T = 0.3;
export const RAIL_H = 1.1;
const LOBBY: Rect = [-11, -16, 11, 0];
const CORE: Rect = [11, -16, 16, 0];
/** 계단 한 줄의 z 범위 */
export const STAIR_Z: [number, number] = [-13.8, -2.2];
const SPINE_X = 13.5;

export type RoomKind = 'lobby' | 'hall' | 'gallery' | 'court' | 'core';
type Line = 'x' | 'z';

interface DoorTemplate {
  /** 'z' 면 z = at 인 벽(동서로 뻗음)에 난 문이고 center 는 x 좌표. 'x' 면 그 반대. */
  line: Line;
  at: number;
  center: number;
  width: number;
  /** 문짝 없이 크게 트인 입구 */
  portal?: boolean;
}
interface Template {
  rooms: Record<string, { rect: Rect; kind: RoomKind }>;
  doors: DoorTemplate[];
  /** 기둥이 늘어서는 홀: 긴 벽에서 떨어진 거리와 간격 */
  columns?: { slot: string; inset: number; spacing: number };
}

const door = (line: Line, at: number, center: number, width: number, portal = false): DoorTemplate => ({ line, at, center, width, portal });

/** 박물관마다 다른 평면 틀. 로비와 계단실은 모든 건물이 같은 자리에 둔다. */
export const TEMPLATES: Record<MuseumId, Template> = {
  // 둥근 홀을 가운데 두고 전시실이 둘러싼다. 2층에서는 홀이 뚫려 있어 고리 모양으로 돈다.
  cosmos: {
    rooms: {
      hall: { rect: [-8, -42, 8, -16], kind: 'hall' },
      gW: { rect: [-24, -42, -8, -16], kind: 'gallery' },
      gE: { rect: [8, -42, 24, -16], kind: 'gallery' },
      gN: { rect: [-24, -54, 24, -42], kind: 'gallery' },
    },
    doors: [
      door('z', -16, 0, 8, true),
      door('z', -16, -9.5, 2.4),
      door('z', -16, 9.5, 2.4),
      door('x', -8, -29, 3),
      door('x', 8, -29, 3),
      door('z', -42, 0, 4),
      door('z', -42, -16, 3.2),
      door('z', -42, 16, 3.2),
    ],
  },
  // 세 층 높이로 뚫린 긴 복도 양옆에 전시실이 줄지어 있다.
  natura: {
    rooms: {
      nave: { rect: [-7, -64, 7, -16], kind: 'hall' },
      bW1: { rect: [-25, -40, -7, -16], kind: 'gallery' },
      bW2: { rect: [-25, -64, -7, -40], kind: 'gallery' },
      bE1: { rect: [7, -40, 25, -16], kind: 'gallery' },
      bE2: { rect: [7, -64, 25, -40], kind: 'gallery' },
    },
    doors: [
      door('z', -16, 0, 8, true),
      door('z', -16, -9, 2.6),
      door('z', -16, 9, 2.6),
      door('x', -7, -28, 4, true),
      door('x', -7, -52, 4, true),
      door('x', 7, -28, 4, true),
      door('x', 7, -52, 4, true),
      door('z', -40, -16, 3.2),
      door('z', -40, 16, 3.2),
    ],
    columns: { slot: 'nave', inset: 1.3, spacing: 6 },
  },
  // 한쪽으로 긴 회랑이 지나고, 흰 전시실이 차례로 이어진다.
  atelier: {
    rooms: {
      corridor: { rect: [-11, -60, -5, -16], kind: 'hall' },
      gA: { rect: [-5, -30, 22, -16], kind: 'gallery' },
      gB: { rect: [-5, -44, 22, -30], kind: 'gallery' },
      gC: { rect: [-5, -60, 22, -44], kind: 'gallery' },
    },
    doors: [
      door('z', -16, -8, 5, true),
      door('z', -16, 3, 3),
      door('x', -5, -23, 2.8),
      door('x', -5, -37, 2.8),
      door('x', -5, -52, 2.8),
      door('z', -30, 14, 3.2),
      door('z', -44, 14, 3.2),
    ],
  },
  // 가운데 홀을 축으로 좌우가 같고, 축 끝에 방이 하나 놓인다.
  archive: {
    rooms: {
      hall: { rect: [-6, -48, 6, -16], kind: 'hall' },
      gW: { rect: [-24, -48, -6, -16], kind: 'gallery' },
      gE: { rect: [6, -48, 24, -16], kind: 'gallery' },
      gR: { rect: [-12, -62, 12, -48], kind: 'gallery' },
    },
    doors: [
      door('z', -16, 0, 8, true),
      door('x', -6, -24, 3),
      door('x', -6, -40, 3),
      door('x', 6, -24, 3),
      door('x', 6, -40, 3),
      door('z', -48, 0, 4, true),
    ],
    columns: { slot: 'hall', inset: 1.3, spacing: 5.4 },
  },
  // 짧은 가운데 홀의 양옆과 끝에 그림 방이 하나씩 있다. 그림은 벽에만 건다.
  salon: {
    rooms: {
      hall: { rect: [-6, -38, 6, -16], kind: 'hall' },
      gW: { rect: [-26, -38, -6, -16], kind: 'gallery' },
      gE: { rect: [6, -38, 26, -16], kind: 'gallery' },
      gN: { rect: [-16, -56, 16, -38], kind: 'gallery' },
    },
    doors: [door('z', -16, 0, 8, true), door('x', -6, -27, 3.4, true), door('x', 6, -27, 3.4, true), door('z', -38, 0, 4, true)],
  },
  // 안마당을 둘러싼 ㅁ자 평면.
  heritage: {
    rooms: {
      hall: { rect: [-9, -24, 9, -16], kind: 'hall' },
      court: { rect: [-9, -48, 9, -24], kind: 'court' },
      gW: { rect: [-27, -60, -9, -16], kind: 'gallery' },
      gE: { rect: [9, -60, 27, -16], kind: 'gallery' },
      gN: { rect: [-9, -60, 9, -48], kind: 'gallery' },
    },
    doors: [
      door('z', -16, 0, 8, true),
      door('x', -9, -20, 3.4, true),
      door('x', 9, -20, 3.4, true),
      door('x', -9, -54, 3.4, true),
      door('x', 9, -54, 3.4, true),
      door('z', -24, 0, 2.4),
      // 안마당 건너편: 뒤뜰 마루로 나가는 문
      door('z', -48, 0, 2.4),
    ],
  },
};

export interface PlanRoom {
  id: string;
  slot: string;
  floor: number;
  kind: RoomKind;
  rect: Rect;
  /** 바닥 높이 */
  y: number;
  title: string;
  subtitle: string;
  display: DisplayMode;
  note: string;
  artifactIds: string[];
  /** 위층이 뚫려 있어 천장이 없다 */
  open: boolean;
}
export interface WallSeg {
  line: Line;
  at: number;
  from: number;
  to: number;
  y0: number;
  y1: number;
  kind: 'wall' | 'rail' | 'glass';
}
export interface PlanDoor {
  line: Line;
  at: number;
  center: number;
  width: number;
  height: number;
  floor: number;
  y: number;
  kind: 'door' | 'portal' | 'glass';
  /** [낮은 좌표 쪽 방, 높은 좌표 쪽 방] */
  rooms: [string, string];
}
/** 'hung' 은 벽에 거는 그림: 받침이 없고 걸음을 막지 않는다 */
export type SlotDisplay = 'pedestal' | 'vitrine' | 'wall' | 'large' | 'hung';
export interface Slot {
  artifactId: string;
  roomId: string;
  display: SlotDisplay;
  /** 바닥 위의 자리 */
  position: [number, number, number];
  /** 앞쪽(명판이 놓이는 쪽) */
  facing: [number, number];
  /** 받침 크기: 가로(앞에서 본 너비), 깊이, 높이. 'hung' 은 그림이 들어갈 가장 큰 폭과 높이(깊이 0) */
  stand: [number, number, number];
  /** 모델의 가장 긴 변 */
  size: number;
}
export interface Furniture {
  kind: 'bench' | 'desk' | 'directory' | 'elevator' | 'exit' | 'graphic' | 'lintel' | 'column' | 'panel' | 'garden' | 'ring';
  floor: number;
  roomId: string;
  position: [number, number, number];
  /** 앞을 보는 방향 (벽에 붙는 것은 방 안쪽) */
  normal: [number, number];
  /** 가로, 깊이, 높이 */
  size: [number, number, number];
  text?: string[];
  rect?: Rect;
}
export interface StairRun {
  /** 아래층 번호 */
  from: number;
  rect: Rect;
  /** 오르는 방향 (z) */
  dir: 1 | -1;
  y0: number;
  y1: number;
}
export interface Stop {
  floor: number;
  position: [number, number, number];
  yaw: number;
}
export interface InteriorPlan {
  museum: MuseumDef;
  floors: number;
  bounds: Rect;
  rooms: PlanRoom[];
  walls: WallSeg[];
  doors: PlanDoor[];
  slots: Slot[];
  furniture: Furniture[];
  stairs: StairRun[];
  /** 뚫린 자리 맨 위를 덮는 천창 */
  skylights: { rect: Rect; y: number }[];
  colliders: Box[];
  terrain: Terrain;
  interactables: Interactable[];
  spawn: Stop;
  /** 층마다 엘리베이터 앞 */
  stops: Stop[];
  walkable: Walkable;
  warnings: string[];
}

// ── 구간 계산 ────────────────────────────────────────────────────────────────
type Span = [number, number];
const EPS = 1e-6;
function union(spans: Span[]): Span[] {
  const sorted = spans.filter(([a, b]) => b - a > EPS).sort((p, q) => p[0] - q[0]);
  const out: Span[] = [];
  for (const [a, b] of sorted) {
    const last = out[out.length - 1];
    if (last && a <= last[1] + EPS) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}
function intersect(a: Span[], b: Span[]): Span[] {
  const out: Span[] = [];
  for (const [a0, a1] of a) for (const [b0, b1] of b) if (Math.min(a1, b1) - Math.max(a0, b0) > EPS) out.push([Math.max(a0, b0), Math.min(a1, b1)]);
  return union(out);
}
function subtract(a: Span[], b: Span[]): Span[] {
  let out = union(a);
  for (const [b0, b1] of b) {
    const next: Span[] = [];
    for (const [a0, a1] of out) {
      if (b1 <= a0 + EPS || b0 >= a1 - EPS) next.push([a0, a1]);
      else {
        if (b0 - a0 > EPS) next.push([a0, b0]);
        if (a1 - b1 > EPS) next.push([b1, a1]);
      }
    }
    out = next;
  }
  return out;
}

interface Edge {
  line: Line;
  at: number;
  span: Span;
  /** 방 안쪽을 가리키는 방향 */
  normal: [number, number];
}
const edgesOf = (rect: Rect): Edge[] => [
  { line: 'z', at: rect[1], span: [rect[0], rect[2]], normal: [0, 1] },
  { line: 'x', at: rect[2], span: [rect[1], rect[3]], normal: [-1, 0] },
  { line: 'z', at: rect[3], span: [rect[0], rect[2]], normal: [0, -1] },
  { line: 'x', at: rect[0], span: [rect[1], rect[3]], normal: [1, 0] },
];
const lineKey = (line: Line, at: number) => `${line}${at.toFixed(3)}`;
/** 벽 위의 한 점을 (x, z) 로 */
const onLine = (line: Line, at: number, along: number, off = 0, normal: [number, number] = [0, 0]): [number, number] =>
  line === 'z' ? [along + normal[0] * off, at + normal[1] * off] : [at + normal[0] * off, along + normal[1] * off];

const DOOR_HEIGHT = { door: 3.2, portal: 4.2, glass: 2.7 } as const;

interface DisplaySpec {
  spacing: number;
  wallOffset: number;
  minDistance: number;
  doorDepth: number;
}
/** 벽에 거는 그림: 벽면에서 뜬 거리, 가운데 높이, 살펴보는 자리까지의 거리 */
export const HUNG = { lift: 0.04, centerY: 1.65, reach: 1.5, radius: 1.9, corner: 1.9 };
const SPECS: Record<'standard' | 'large' | 'hung', DisplaySpec> = {
  standard: { spacing: 3.5, wallOffset: 0.62, minDistance: 2.7, doorDepth: 3.2 },
  hung: { spacing: 3.1, wallOffset: WALL_T / 2 + HUNG.lift, minDistance: 0, doorDepth: 3.2 },
  large: { spacing: 6.8, wallOffset: 3.3, minDistance: 5.8, doorDepth: 4.6 },
};
const STANDS: Record<SlotDisplay, { stand: [number, number, number]; size: number }> = {
  pedestal: { stand: [1, 1, 0.95], size: 1.35 },
  vitrine: { stand: [1.15, 1.15, 0.9], size: 1.0 },
  wall: { stand: [1.4, 0.8, 0.85], size: 1.25 },
  large: { stand: [4.4, 4.4, 0.3], size: 3.9 },
  hung: { stand: [2.0, 0, 1.5], size: 2.0 },
};

export function buildInteriorPlan(museum: MuseumDef, assignment: Map<string, string[]>): InteriorPlan {
  const template = TEMPLATES[museum.id];
  const floors = museum.floors.length;
  const rooms: PlanRoom[] = [];
  const walls: WallSeg[] = [];
  const doors: PlanDoor[] = [];
  const slots: Slot[] = [];
  const furniture: Furniture[] = [];
  const colliders: Box[] = [];
  const flats: Flat[] = [];
  const ramps: Ramp[] = [];
  const stairs: StairRun[] = [];
  const skylights: { rect: Rect; y: number }[] = [];
  const interactables: Interactable[] = [];
  const stops: Stop[] = [];
  const warnings: string[] = [];

  const voidsOf = (floor: number) => museum.floors[floor]?.voids ?? [];

  for (let floor = 0; floor < floors; floor++) {
    const def = museum.floors[floor];
    const y = floor * FLOOR_H;
    const base = { floor, y, display: 'mixed' as DisplayMode, note: '', artifactIds: [] as string[], open: false };
    const present: PlanRoom[] = [
      { ...base, id: roomKey(floor, 'lobby'), slot: 'lobby', kind: 'lobby', rect: LOBBY, title: floor === 0 ? t('로비', 'Lobby') : t('라운지', 'Lounge'), subtitle: def.title },
      { ...base, id: roomKey(floor, 'core'), slot: 'core', kind: 'core', rect: CORE, title: t('계단', 'Stairs'), subtitle: '' },
    ];
    for (const room of def.rooms) {
      const slot = template.rooms[room.slot];
      if (!slot) {
        warnings.push(`${museum.name} ${floor + 1}층: 평면에 없는 자리 ${room.slot}`);
        continue;
      }
      present.push({
        ...base,
        id: roomKey(floor, room.slot),
        slot: room.slot,
        kind: slot.kind,
        rect: slot.rect,
        title: room.title,
        subtitle: room.subtitle ?? '',
        display: room.display ?? 'mixed',
        note: room.note ?? '',
        artifactIds: assignment.get(roomKey(floor, room.slot)) ?? [],
        open: voidsOf(floor + 1).includes(room.slot),
      });
    }
    rooms.push(...present);
    const voids = voidsOf(floor).map((slot) => template.rooms[slot]).filter(Boolean);
    for (const hole of voids) {
      const slot = Object.keys(template.rooms).find((key) => template.rooms[key] === hole)!;
      if (hole.kind !== 'court' && !voidsOf(floor + 1).includes(slot)) skylights.push({ rect: hole.rect, y: y + FLOOR_H - 0.5 });
    }

    const roomAtPoint = (x: number, z: number) => present.find((room) => inRect(room.rect, x, z));

    // 이 층의 문: 양쪽에 방이 모두 있을 때만 낸다.
    const floorDoors: PlanDoor[] = [];
    const candidates: DoorTemplate[] = [...template.doors, door('x', CORE[0], floor % 2 === 0 ? -1.1 : -14.9, 1.8)];
    for (const one of candidates) {
      const [ax, az] = onLine(one.line, one.at, one.center, -0.6, one.line === 'z' ? [0, 1] : [1, 0]);
      const [bx, bz] = onLine(one.line, one.at, one.center, 0.6, one.line === 'z' ? [0, 1] : [1, 0]);
      const a = roomAtPoint(ax, az);
      const b = roomAtPoint(bx, bz);
      if (!a || !b) continue;
      const kind = a.kind === 'court' || b.kind === 'court' ? 'glass' : one.portal ? 'portal' : 'door';
      floorDoors.push({ line: one.line, at: one.at, center: one.center, width: one.width, height: DOOR_HEIGHT[kind], floor, y, kind, rooms: [a.id, b.id] });
    }
    doors.push(...floorDoors);

    // 벽·난간·유리벽: 방 테두리를 선마다 모아 겹치는 부분을 한 번만 세운다.
    const lines = new Map<string, { line: Line; at: number; solid: Span[]; court: Span[]; hole: Span[] }>();
    const collect = (rect: Rect, bucket: 'solid' | 'court' | 'hole') => {
      for (const edge of edgesOf(rect)) {
        const key = lineKey(edge.line, edge.at);
        if (!lines.has(key)) lines.set(key, { line: edge.line, at: edge.at, solid: [], court: [], hole: [] });
        lines.get(key)![bucket].push(edge.span);
      }
    };
    for (const room of present) collect(room.rect, room.kind === 'court' ? 'court' : 'solid');
    for (const hole of voids) collect(hole.rect, hole.kind === 'court' ? 'court' : 'hole');
    const wallSpans = new Map<string, { wall: Span[]; glass: Span[] }>();
    for (const [key, { line, at, solid, court, hole }] of lines) {
      const openings: Span[] = floorDoors.filter((one) => one.line === line && Math.abs(one.at - at) < EPS).map((one) => [one.center - one.width / 2, one.center + one.width / 2]);
      const rail = intersect(solid, hole);
      const glass = subtract(intersect(solid, court), openings);
      const wall = subtract(subtract(subtract(union([...solid, ...court, ...hole]), rail), intersect(solid, court)), openings);
      wallSpans.set(key, { wall, glass });
      for (const [from, to] of wall) walls.push({ line, at, from, to, y0: y, y1: y + FLOOR_H, kind: 'wall' });
      for (const [from, to] of glass) walls.push({ line, at, from, to, y0: y, y1: y + FLOOR_H, kind: 'glass' });
      for (const [from, to] of rail) walls.push({ line, at, from, to, y0: y, y1: y + RAIL_H, kind: 'rail' });
    }
    for (const one of floorDoors) {
      walls.push({ line: one.line, at: one.at, from: one.center - one.width / 2, to: one.center + one.width / 2, y0: y + one.height, y1: y + FLOOR_H, kind: one.kind === 'glass' ? 'glass' : 'wall' });
    }

    // 바닥
    if (floor > 0) for (const room of present) if (room.kind !== 'core') flats.push({ rect: room.rect, y });

    // 문 위 이름: 문을 보는 쪽에서 건너편 방 이름이 보인다.
    for (const one of floorDoors) {
      if (one.kind === 'glass') continue;
      const [low, high] = one.rooms.map((id) => present.find((room) => room.id === id)!);
      if (low.kind === 'core' || high.kind === 'core') {
        const outside = low.kind === 'core' ? high : low;
        const normal: [number, number] = one.line === 'z' ? [0, low.kind === 'core' ? 1 : -1] : [low.kind === 'core' ? 1 : -1, 0];
        const [x, z] = onLine(one.line, one.at, one.center, WALL_T / 2 + 0.02, normal);
        furniture.push({ kind: 'lintel', floor, roomId: outside.id, position: [x, y + one.height + 0.45, z], normal, size: [one.width + 1.2, 0, 0.5], text: [t('계단', 'Stairs'), floor < floors - 1 ? (floor > 0 ? t('위층 · 아래층', 'Up · Down') : t('위층', 'Up')) : t('아래층', 'Down')] });
        continue;
      }
      for (const [seenFrom, target, sign] of [
        [low, high, -1],
        [high, low, 1],
      ] as const) {
        const normal: [number, number] = one.line === 'z' ? [0, sign] : [sign, 0];
        const [x, z] = onLine(one.line, one.at, one.center, WALL_T / 2 + 0.02, normal);
        const main = seenFrom.kind === 'lobby' && one.kind === 'portal';
        // 셋째는 현판에 쓰는 이름: 큰 문은 그 층의 전시 주제를 쓴다.
        const text = target.kind === 'lobby' ? [target.title, `${museum.no} ${museum.name}`] : main ? [`${museum.no} ${museum.name}`, `${floor + 1}F · ${def.title}`, def.title] : [target.title, target.subtitle];
        const height = one.kind === 'portal' ? 1.0 : 0.6;
        furniture.push({ kind: 'lintel', floor, roomId: seenFrom.id, position: [x, y + one.height + (FLOOR_H - 0.8 - one.height) / 2 + 0.05, z], normal, size: [Math.min(one.width + 2.4, 9), 0, height], text });
      }
    }

    // 로비
    const lobby = present[0];
    const lift: [number, number, number] = [LOBBY[0] + WALL_T / 2, y, -6];
    furniture.push({ kind: 'elevator', floor, roomId: lobby.id, position: lift, normal: [1, 0], size: [2.2, 0.2, 2.9] });
    interactables.push({ id: `elevator-${floor}`, kind: 'elevator', position: [lift[0] + 0.3, y + 1.4, lift[2]], radius: 2.8, label: t('엘리베이터 · 층 선택', 'Elevator · Choose a floor') });
    stops.push({ floor, position: [lift[0] + 1.9, y, lift[2]], yaw: yawToward(1, 0) });
    furniture.push({ kind: 'directory', floor, roomId: lobby.id, position: [LOBBY[2] - WALL_T / 2, y + 1.9, -8], normal: [-1, 0], size: [3.2, 0.08, 2.3] });
    interactables.push({ id: `directory-${floor}`, kind: 'sign', position: [LOBBY[2] - 0.4, y + 1.6, -8], radius: 3, label: t('층별 안내 보기', 'View the floor guide') });
    const benches: { x: number; z: number; along: Line; face: [number, number] }[] = [
      { x: LOBBY[0] + 0.75, z: -12.4, along: 'x', face: [1, 0] },
      { x: -6.5, z: -0.75, along: 'z', face: [0, -1] },
      { x: 6.5, z: -0.75, along: 'z', face: [0, -1] },
    ];
    if (floor === 0) {
      furniture.push({ kind: 'exit', floor, roomId: lobby.id, position: [0, y, -WALL_T / 2], normal: [0, -1], size: [3.4, 0.2, 3.3] });
      interactables.push({ id: 'exit', kind: 'exit', position: [0, 1.4, -0.5], radius: 3, label: EXIT_TO_STREET });
      furniture.push({ kind: 'desk', floor, roomId: lobby.id, position: [6.4, y, -12.2], normal: [0, 1], size: [4, 0.9, 1.05], text: [GUIDE_LABEL] });
      colliders.push(box(4.4, y, -12.65, 8.4, y + 1.05, -11.75));
    } else {
      benches.push({ x: 0, z: -9, along: 'z', face: [0, -1] });
    }
    for (const bench of benches) addBench(bench.x, y, bench.z, bench.along, bench.face, floor, lobby.id);

    // 홀의 기둥
    const columnXs: number[] = [];
    if (template.columns) {
      const hall = present.find((room) => room.slot === template.columns!.slot);
      if (hall) {
        const { inset, spacing } = template.columns;
        const [x0, z0, x1, z1] = hall.rect;
        const count = Math.floor((z1 - z0 - 4) / spacing);
        const start = (z0 + z1) / 2 - (count * spacing) / 2;
        for (let i = 0; i <= count; i++) {
          const z = start + i * spacing;
          const blockedByDoor = floorDoors.some((one) => one.line === 'x' && (Math.abs(one.at - x0) < EPS || Math.abs(one.at - x1) < EPS) && Math.abs(one.center - z) < one.width / 2 + 0.7);
          if (blockedByDoor) continue;
          for (const x of [x0 + inset, x1 - inset]) {
            furniture.push({ kind: 'column', floor, roomId: hall.id, position: [x, y, z], normal: [0, 1], size: [0.7, 0.7, hall.open ? FLOOR_H * (floors - floor) - 0.6 : CEILING] });
            colliders.push(box(x - 0.36, y, z - 0.36, x + 0.36, y + CEILING, z + 0.36));
          }
        }
        columnXs.push(x0 + inset, x1 - inset);
      }
    }

    // 방마다: 전시 자리, 벽 글씨, 의자
    for (const room of present) {
      if (room.kind === 'lobby' || room.kind === 'core') continue;
      const roomDoors = floorDoors.filter((one) => one.rooms.includes(room.id));
      const large = room.display === 'large';
      const hung = room.display === 'hung';
      const spec = SPECS[large ? 'large' : hung ? 'hung' : 'standard'];
      const blocked: Rect[] = roomDoors.map((one) => {
        const half = one.width / 2 + 0.9;
        return one.line === 'z' ? [one.center - half, one.at - spec.doorDepth, one.center + half, one.at + spec.doorDepth] : [one.at - spec.doorDepth, one.center - half, one.at + spec.doorDepth, one.center + half];
      });
      const edges = edgesOf(room.rect).map((edge) => {
        const spans = wallSpans.get(lineKey(edge.line, edge.at))!;
        return { edge, wall: intersect([edge.span], spans.wall), glass: intersect([edge.span], spans.glass) };
      });

      if (room.kind === 'court') {
        furniture.push({ kind: 'garden', floor, roomId: room.id, position: [(room.rect[0] + room.rect[2]) / 2, y, (room.rect[1] + room.rect[3]) / 2], normal: [0, 1], size: [0, 0, 0], rect: room.rect });
        const [cx, cz] = [(room.rect[0] + room.rect[2]) / 2, (room.rect[1] + room.rect[3]) / 2];
        colliders.push(box(cx - 0.5, y, cz - 0.5, cx + 0.5, y + 4, cz + 0.5));
        addBench(cx - 4.5, y, cz + 5, 'z', [0, -1], floor, room.id);
        addBench(cx + 4.5, y, cz + 5, 'z', [0, -1], floor, room.id);
        continue;
      }

      // 입구 옆 벽의 큰 글씨: 가장 긴 벽의 한쪽 끝을 비워 둔다.
      const longest = edges
        .flatMap(({ edge, wall }) => wall.map((span) => ({ edge, span })))
        .filter(({ span }) => span[1] - span[0] >= 6)
        .sort((a, b) => b.span[1] - b.span[0] - (a.span[1] - a.span[0]))[0];
      if (longest && room.kind === 'gallery') {
        const along = longest.span[0] + 3;
        const [x, z] = onLine(longest.edge.line, longest.edge.at, along, WALL_T / 2 + 0.02, longest.edge.normal);
        const count = room.artifactIds.length;
        furniture.push({
          kind: 'graphic',
          floor,
          roomId: room.id,
          position: [x, y + 2.5, z],
          normal: longest.edge.normal,
          size: [4.6, 0, 3],
          text: [`${floor + 1}F`, room.title, room.subtitle, count ? itemCount(count, hung) : room.note],
        });
        const depth = spec.wallOffset + (large ? 2.6 : 1.2);
        const [px, pz] = onLine(longest.edge.line, longest.edge.at, along, depth / 2, longest.edge.normal);
        blocked.push(longest.edge.line === 'z' ? [px - 2.9, pz - depth / 2, px + 2.9, pz + depth / 2] : [px - depth / 2, pz - 2.9, px + depth / 2, pz + 2.9]);
      }

      const isBlocked = (x: number, z: number, margin: number) =>
        blocked.some((rect) => inRect(rect, x, z, margin)) || (room.slot === template.columns?.slot && columnXs.some((cx) => Math.abs(cx - x) < margin + 0.9));

      const ids = room.artifactIds;
      let chosen: Candidate[] = [];
      let spare: Candidate[] = [];
      if (ids.length) {
        const grand = large && room.kind === 'hall' && ids.length <= 3;
        for (const tighten of [1, 0.86, 0.74, 0.64]) {
          const all = grand ? centerLine(room.rect, ids.length) : hung ? hungCandidates(edges, spec, tighten, isBlocked) : candidatesFor(room.rect, edges, spec, tighten, large, isBlocked);
          if (all.length >= ids.length || tighten === 0.64) {
            const take = Math.min(ids.length, all.length);
            const picked = new Set<number>();
            for (let i = 0; i < take; i++) picked.add(Math.min(all.length - 1, Math.floor(((i + 0.5) * all.length) / take)));
            chosen = [...picked].map((index) => all[index]);
            spare = all.filter((_, index) => !picked.has(index));
            break;
          }
        }
        // 대형 유물 두 점이 좁은 방에서 바짝 마주 보게 되면 대각선으로 벌려 놓는다.
        if (large && !grand && chosen.length === 2 && Math.hypot(chosen[0].x - chosen[1].x, chosen[0].z - chosen[1].z) < spec.spacing) {
          const apart = diagonalPair(room.rect, spec.wallOffset).find((pair) => pair.every((spot) => !isBlocked(spot.x, spot.z, 0)));
          if (apart) {
            chosen = apart;
            spare = [];
          }
        }
        if (chosen.length < ids.length) warnings.push(`${museum.name} ${room.title}: 자리가 모자라 ${ids.length - chosen.length}점을 놓지 못했습니다.`);
        chosen.forEach((spot, index) => {
          const grandSize = large && room.kind === 'hall' && ids.length <= 3;
          const display: SlotDisplay = hung ? 'hung' : large ? 'large' : spot.wall ? 'wall' : room.display === 'vitrine' || index % 2 === 1 ? 'vitrine' : 'pedestal';
          const dims = grandSize ? { stand: [6.4, 6.4, 0.35] as [number, number, number], size: 5.6 } : STANDS[display];
          slots.push({ artifactId: ids[index], roomId: room.id, display, position: [spot.x, y, spot.z], facing: spot.facing, stand: dims.stand, size: dims.size });
          if (hung) return;
          const [w, d] = dims.stand;
          const [hw, hd] = spot.facing[0] !== 0 ? [d / 2, w / 2] : [w / 2, d / 2];
          const top = display === 'large' ? dims.stand[2] + 0.5 : display === 'vitrine' ? 2.5 : dims.stand[2] + 0.8;
          colliders.push(box(spot.x - hw, y, spot.z - hd, spot.x + hw, y + top, spot.z + hd));
        });
      }

      // 의자: 방 가운데 남는 자리에 둔다.
      const [x0, z0, x1, z1] = room.rect;
      const longZ = z1 - z0 >= x1 - x0;
      const seats: [number, number][] = [];
      if (room.kind === 'hall') {
        const length = longZ ? z1 - z0 : x1 - x0;
        const count = Math.max(1, Math.floor(length / 11));
        for (let i = 0; i < count; i++) {
          const t = (i + 0.5) / count;
          seats.push(longZ ? [(x0 + x1) / 2, z0 + length * t] : [x0 + length * t, (z0 + z1) / 2]);
        }
      } else {
        const free = spare.filter((spot) => !spot.wall);
        if (free.length) seats.push(...free.slice(0, 2).map((spot): [number, number] => [spot.x, spot.z]));
        else if (large || hung || !ids.length) seats.push([(x0 + x1) / 2, (z0 + z1) / 2 - 3], [(x0 + x1) / 2, (z0 + z1) / 2 + 3]);
      }
      for (const [x, z] of seats) {
        const taken = slots.some((slot) => slot.roomId === room.id && Math.abs(slot.position[0] - x) < slot.stand[0] / 2 + 1.6 && Math.abs(slot.position[2] - z) < slot.stand[1] / 2 + 1.6);
        if (taken || isBlocked(x, z, 0.4)) continue;
        addBench(x, y, z, longZ ? 'x' : 'z', longZ ? [1, 0] : [0, 1], floor, room.id);
      }
      if (room.slot === 'hall' && museum.id === 'cosmos') {
        furniture.push({ kind: 'ring', floor, roomId: room.id, position: [(x0 + x1) / 2, y, (z0 + z1) / 2], normal: [0, 1], size: [Math.min(x1 - x0, z1 - z0) / 2 - 1.2, 0, 0] });
      }
    }
  }

  function addBench(x: number, y: number, z: number, along: Line, face: [number, number], floor: number, roomId: string) {
    // along 은 벤치가 놓인 선: 'z' 면 동서로, 'x' 면 남북으로 길다.
    const [hx, hz] = along === 'z' ? [1, 0.28] : [0.28, 1];
    furniture.push({ kind: 'bench', floor, roomId, position: [x, y, z], normal: face, size: [2, 0.56, 0.45] });
    colliders.push(box(x - hx, y, z - hz, x + hx, y + 0.45, z + hz));
    interactables.push({
      id: `bench-${floor}-${x.toFixed(1)}-${z.toFixed(1)}`,
      kind: 'bench',
      position: [x, y + 0.6, z],
      radius: 2.4,
      label: SIT_LABEL,
      seat: { position: [x + face[0] * 0.05, y, z + face[1] * 0.05], yaw: yawToward(face[0], face[1]) },
    });
  }

  // 벽 충돌
  for (const wall of walls) {
    const t = wall.kind === 'wall' ? WALL_T / 2 : wall.kind === 'rail' ? 0.1 : 0.08;
    colliders.push(wall.line === 'z' ? box(wall.from, wall.y0, wall.at - t, wall.to, wall.y1, wall.at + t) : box(wall.at - t, wall.y0, wall.from, wall.at + t, wall.y1, wall.to));
  }

  // 계단실: 두 줄을 층마다 번갈아 쓴다.
  const top = floors * FLOOR_H;
  const lanes: [number, number][] = [
    [SPINE_X + 0.1, CORE[2]],
    [CORE[0], SPINE_X - 0.1],
  ];
  colliders.push(box(SPINE_X - 0.1, 0, STAIR_Z[0], SPINE_X + 0.1, top, STAIR_Z[1]));
  for (let floor = 0; floor < floors; floor++) {
    const y = floor * FLOOR_H;
    const low = floor % 2 === 0;
    if (floor > 0) flats.push({ rect: low ? [CORE[0], STAIR_Z[1], CORE[2], CORE[3]] : [CORE[0], CORE[1], CORE[2], STAIR_Z[0]], y });
    if (floor < floors - 1) {
      const lane = lanes[floor % 2];
      const run: StairRun = { from: floor, rect: [lane[0], STAIR_Z[0], lane[1], STAIR_Z[1]], dir: low ? -1 : 1, y0: y, y1: y + FLOOR_H };
      stairs.push(run);
      ramps.push({ rect: run.rect, axis: 'z', dir: run.dir, y0: run.y0, y1: run.y1 });
    }
    // 이 층에서 쓰지 않는 줄은 막는다.
    const used = new Set<number>();
    if (floor < floors - 1) used.add(floor % 2);
    if (floor > 0) used.add((floor - 1) % 2);
    lanes.forEach((lane, index) => {
      if (used.has(index)) return;
      const z = low ? STAIR_Z[1] : STAIR_Z[0];
      const blockBox = low ? box(lane[0], y, z - 0.3, lane[1], y + FLOOR_H, z) : box(lane[0], y, z, lane[1], y + FLOOR_H, z + 0.3);
      colliders.push(blockBox);
      furniture.push({ kind: 'panel', floor, roomId: roomKey(floor, 'core'), position: [(lane[0] + lane[1]) / 2, y, low ? z - 0.15 : z + 0.15], normal: [0, low ? 1 : -1], size: [lane[1] - lane[0], 0.3, FLOOR_H] });
    });
  }

  const terrain: Terrain = { flats, ramps };
  const xs = rooms.flatMap((room) => [room.rect[0], room.rect[2]]);
  const zs = rooms.flatMap((room) => [room.rect[1], room.rect[3]]);
  return {
    museum,
    floors,
    bounds: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)],
    rooms,
    walls,
    doors,
    slots,
    furniture,
    stairs,
    skylights,
    colliders,
    terrain,
    interactables,
    spawn: { floor: 0, position: [0, 0, -3.2], yaw: 0 },
    stops,
    walkable: { colliders, groundHeightAt: (x, z, y) => groundHeight(terrain, x, z, y) },
    warnings,
  };
}

interface Candidate {
  x: number;
  z: number;
  facing: [number, number];
  wall: boolean;
}

/** 큰 홀에 대형 유물 몇 점만 놓을 때: 긴 축을 따라 가운데 줄에 놓는다 */
function centerLine(rect: Rect, count: number): Candidate[] {
  const [x0, z0, x1, z1] = rect;
  const out: Candidate[] = [];
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    out.push({ x: (x0 + x1) / 2, z: z1 + (z0 - z1) * (0.16 + t * 0.68), facing: [0, 1], wall: false });
  }
  return out;
}

/** 대형 유물 두 점을 마주 보는 두 벽에 엇갈려 놓는 자리. 방향이 다른 두 가지를 돌려준다. */
function diagonalPair(rect: Rect, wallOffset: number): [Candidate, Candidate][] {
  const [x0, z0, x1, z1] = rect;
  const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
  const alongX = x1 - x0 >= z1 - z0;
  const shift = (alongX ? x1 - x0 : z1 - z0) * 0.22;
  return [1, -1].map((side): [Candidate, Candidate] =>
    alongX
      ? [
          { x: cx + side * shift, z: z0 + wallOffset, facing: [0, 1], wall: true },
          { x: cx - side * shift, z: z1 - wallOffset, facing: [0, -1], wall: true },
        ]
      : [
          { x: x0 + wallOffset, z: cz + side * shift, facing: [1, 0], wall: true },
          { x: x1 - wallOffset, z: cz - side * shift, facing: [-1, 0], wall: true },
        ],
  );
}

function candidatesFor(
  rect: Rect,
  edges: { edge: Edge; wall: Span[]; glass: Span[] }[],
  spec: DisplaySpec,
  tighten: number,
  large: boolean,
  isBlocked: (x: number, z: number, margin: number) => boolean,
): Candidate[] {
  const spacing = spec.spacing * tighten;
  const minDistance = spec.minDistance * tighten;
  const out: Candidate[] = [];
  const far = (x: number, z: number) => out.every((one) => Math.hypot(one.x - x, one.z - z) >= minDistance - EPS);
  const corner = large ? 3.4 : 1.7;
  for (const { edge, wall, glass } of edges) {
    for (const [from, to] of large ? union([...wall, ...glass]) : wall) {
      // 방 모서리에서는 떨어뜨린다.
      const a = Math.max(from, edge.span[0] + corner);
      const b = Math.min(to, edge.span[1] - corner);
      if (b - a < 0) continue;
      const count = Math.floor((b - a) / spacing);
      const start = (a + b) / 2 - (count * spacing) / 2;
      const points = Array.from({ length: count + 1 }, (_, i) => start + i * spacing);
      // 돌아가는 순서가 이어지도록 남쪽·서쪽 벽은 거꾸로 훑는다.
      if (edge.normal[1] < 0 || edge.normal[0] > 0) points.reverse();
      for (const along of points) {
        const [x, z] = onLine(edge.line, edge.at, along, spec.wallOffset, edge.normal);
        if (!isBlocked(x, z, large ? 1.6 : 0.3) && far(x, z)) out.push({ x, z, facing: edge.normal, wall: true });
      }
    }
  }
  if (!large) {
    const inset = 4.6;
    const grid = 4.3 * tighten;
    const [x0, z0, x1, z1] = [rect[0] + inset, rect[1] + inset, rect[2] - inset, rect[3] - inset];
    if (x1 - x0 >= 0 && z1 - z0 >= 0) {
      const nx = Math.floor((x1 - x0) / grid);
      const nz = Math.floor((z1 - z0) / grid);
      for (let iz = 0; iz <= nz; iz++) {
        for (let ix = 0; ix <= nx; ix++) {
          const x = (x0 + x1) / 2 - (nx * grid) / 2 + ix * grid;
          const z = (z0 + z1) / 2 - (nz * grid) / 2 + iz * grid;
          if (!isBlocked(x, z, 0.6) && far(x, z)) out.push({ x, z, facing: [0, 1], wall: false });
        }
      }
    }
  }
  return out;
}

/** 그림을 거는 자리: 문과 방 이름 글씨를 비우고 벽을 따라 늘어놓는다 (바닥 자리는 없다) */
function hungCandidates(edges: { edge: Edge; wall: Span[] }[], spec: DisplaySpec, tighten: number, isBlocked: (x: number, z: number, margin: number) => boolean): Candidate[] {
  const spacing = spec.spacing * tighten;
  const out: Candidate[] = [];
  for (const { edge, wall } of edges) {
    for (const [from, to] of wall) {
      const a = Math.max(from, edge.span[0] + HUNG.corner);
      const b = Math.min(to, edge.span[1] - HUNG.corner);
      if (b - a < 0) continue;
      const count = Math.floor((b - a) / spacing);
      const start = (a + b) / 2 - (count * spacing) / 2;
      const points = Array.from({ length: count + 1 }, (_, i) => start + i * spacing);
      if (edge.normal[1] < 0 || edge.normal[0] > 0) points.reverse();
      for (const along of points) {
        const [x, z] = onLine(edge.line, edge.at, along, spec.wallOffset, edge.normal);
        if (!isBlocked(x, z, 0.3)) out.push({ x, z, facing: edge.normal, wall: true });
      }
    }
  }
  return out;
}

/** 벽에 건 그림 자리를 그림 거는 쪽(artStreetPictures)이 쓰는 모양으로. id 는 그림의 id 다. */
export function hungSlots(plan: InteriorPlan): PictureSlot[] {
  return plan.slots
    .filter((slot) => slot.display === 'hung')
    .map((slot) => {
      const [x, y, z] = slot.position;
      const [fx, fz] = slot.facing;
      return {
        id: slot.artifactId,
        kind: 'wall' as const,
        position: [x, y + HUNG.centerY, z],
        face: slot.facing,
        yaw: Math.atan2(fx, fz),
        width: slot.stand[0],
        height: slot.stand[2],
        widest: slot.stand[0],
        reach: [x + fx * HUNG.reach, y + 1.5, z + fz * HUNG.reach],
        radius: HUNG.radius,
      };
    });
}

/** 벽에 건 자리의 그림 판(가운데와 크기, 월드 좌표). 도슨트가 다가설 자리를 잡는 데 쓴다. 벽에 건 자리가 아니면 null */
export function hungBounds(slot: Slot): { center: [number, number, number]; size: [number, number, number] } | null {
  if (slot.display !== 'hung') return null;
  const [x, y, z] = slot.position;
  const [width, , height] = slot.stand;
  const deep = HUNG.lift * 2;
  return { center: [x, y + HUNG.centerY, z], size: slot.facing[0] !== 0 ? [deep, height, width] : [width, height, deep] };
}

/** (x, z, 발 높이) 가 있는 방 */
export function roomAt(plan: InteriorPlan, x: number, z: number, y: number): PlanRoom | null {
  const floor = Math.min(plan.floors - 1, Math.max(0, Math.round(y / FLOOR_H)));
  return plan.rooms.find((room) => room.floor === floor && inRect(room.rect, x, z)) ?? null;
}

/** 발 높이로 본 층 번호 (0 부터). 계단 중간은 가까운 층. */
export const floorAt = (plan: InteriorPlan, y: number): number => Math.min(plan.floors - 1, Math.max(0, Math.round(y / FLOOR_H)));
