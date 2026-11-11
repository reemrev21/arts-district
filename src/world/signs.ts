// 실내의 현판과 안내판: 크기와, 벽 기둥 사이 한 칸 안에 놓는 자리 셈.
// 몸체(문 위 이름판과 안내판의 틀)는 scripts/blender/interior_kit.py 가 만든다. 아래 치수는 그 값과 같아야 한다.

/** 편액이 앞으로 숙은 각 (rad) */
export const SIGN_TILT = 0.14;

export type DoorSize = 's' | 'm' | 'l';
export type DoorPart = 'board' | 'frame' | 'iron' | 'glow';
export type BoardKind = 'room' | 'directory' | 'name';

/** 안내판에서 글이 놓이는 면의 크기 (m). 관마다 틀은 달라도 이 크기는 같다. */
export const BOARDS: Record<BoardKind, { w: number; h: number }> = {
  room: { w: 2.4, h: 1.5 },
  directory: { w: 2.2, h: 1.5 },
  name: { w: 2.6, h: 1.1 },
};

/**
 * 관마다 다른 현판 한 벌. 문 위의 이름판은 `${door}_${크기}_${부분}`, 벽의 안내판은 `${board}_${종류}` (고정쇠는 뒤에 _fix) 부품이다.
 */
export interface SignKit {
  door: string;
  board: string;
  /** 문 위 이름판에서 글씨가 놓이는 면의 크기. s 는 계단, m 은 전시실 문과 출구, l 은 로비와 전시 공간을 잇는 큰 문. */
  sizes: Record<DoorSize, { w: number; h: number }>;
  parts: DoorPart[];
  /** 문 위 이름판이 앞으로 숙은 각 */
  tilt: number;
  /** 문 위 이름판의 글씨 면이 벽에서 나온 거리 */
  doorFace: number;
  /** 글씨가 놓일 수 있는 너비는 면의 너비에서 이만큼 뺀 것 (양 끝의 띠쇠나 고정쇠 자리) */
  doorInset: number;
  /** 글씨를 새긴 것처럼 그린다 */
  engrave: boolean;
  /** 글씨와 안내판 면이 스스로 빛난다 (불 켜진 판) */
  lit: boolean;
  /** 안내판에 고정쇠 부품(_fix)이 있다 */
  boardFix: boolean;
  /** 안내판의 글 면이 벽에서 나온 거리 */
  boardFace: number;
  /** 안내판의 틀이 글 면 가장자리에서 옆으로 나온 거리 */
  boardReach: number;
  /** 안내판 면에 종이 결을 넣는다 */
  grain: boolean;
  /** 층을 알리는 표시: 찍은 도장, 테두리만 있는 도장, 글씨만 */
  stamp: 'seal' | 'frame' | 'plain';
}

export const SIGN_KITS = {
  // 한국관: 어두운 널에 벌어진 테두리를 두른 편액, 나무 틀에 한지를 댄 판
  pyeonaek: {
    door: 'pyeonaek', board: 'board',
    sizes: { s: { w: 1.2, h: 0.36 }, m: { w: 2.5, h: 0.46 }, l: { w: 4.2, h: 0.64 } },
    parts: ['board', 'frame', 'iron'], tilt: SIGN_TILT, doorFace: 0.05, doorInset: 0.2, engrave: true, lit: false,
    boardFix: false, boardFace: 0.02, boardReach: 0.15, grain: true, stamp: 'seal',
  },
  // 미술관: 벽에서 띄워 고정쇠 넷으로 잡은 얇은 판
  plate: {
    door: 'plate', board: 'panel',
    sizes: { s: { w: 1.2, h: 0.34 }, m: { w: 2.6, h: 0.46 }, l: { w: 3.6, h: 0.56 } },
    parts: ['board', 'iron'], tilt: 0, doorFace: 0.035, doorInset: 0.3, engrave: false, lit: false,
    boardFix: true, boardFace: 0.036, boardReach: 0.012, grain: false, stamp: 'plain',
  },
  // 기록관: 쇠시리를 두른 나무 바탕에 나사로 박은 황동 명판, 나무 액자에 넣은 카드
  plaque: {
    door: 'plaque', board: 'card',
    sizes: { s: { w: 1.1, h: 0.3 }, m: { w: 2.2, h: 0.38 }, l: { w: 3.4, h: 0.52 } },
    parts: ['board', 'frame', 'iron'], tilt: 0, doorFace: 0.03, doorInset: 0.3, engrave: true, lit: false,
    boardFix: true, boardFace: 0.02, boardReach: 0.09, grain: true, stamp: 'frame',
  },
  // 자연사관: 띠쇠 둘로 잡은 두꺼운 나무 널, 나무 기둥 사이에 건 법랑 판
  plank: {
    door: 'plank', board: 'enamel',
    sizes: { s: { w: 1.2, h: 0.34 }, m: { w: 2.4, h: 0.44 }, l: { w: 3.8, h: 0.6 } },
    parts: ['board', 'iron'], tilt: 0, doorFace: 0.053, doorInset: 0.44, engrave: true, lit: false,
    boardFix: true, boardFace: 0.02, boardReach: 0.085, grain: true, stamp: 'seal',
  },
  // 우주관: 금속 함에 든 불 켜진 판
  lightbox: {
    door: 'lightbox', board: 'screen',
    sizes: { s: { w: 1.2, h: 0.3 }, m: { w: 2.4, h: 0.4 }, l: { w: 4.0, h: 0.56 } },
    parts: ['board', 'frame', 'iron', 'glow'], tilt: 0, doorFace: 0.066, doorInset: 0.3, engrave: false, lit: true,
    boardFix: true, boardFace: 0.034, boardReach: 0.05, grain: false, stamp: 'frame',
  },
} as const satisfies Record<string, SignKit>;
export type SignKitId = keyof typeof SIGN_KITS;

/** 벽 기둥의 반너비 */
export const POST_HALF = 0.11;

export type Span = [number, number];

/**
 * 벽 [from, to] 에 서는 기둥의 자리. 문처럼 기둥이 설 수 없는 구간(openings)이 있으면 그 양옆에 문설주를 세우고,
 * 남은 벽을 따로 고르게 나눈다. 그래서 문 위나 문 뒤로 기둥이 지나가지 않는다.
 */
export function postCentres(from: number, to: number, spacing: number, openings: Span[] = []): number[] {
  const cuts = openings
    .map<Span>(([a, b]) => [Math.max(from, a - POST_HALF), Math.min(to, b + POST_HALF)])
    .filter(([a, b]) => b > a)
    .sort((a, b) => a[0] - b[0]);
  const runs: Span[] = [];
  let start = from;
  for (const [a, b] of cuts) {
    if (a > start) runs.push([start, a]);
    start = Math.max(start, b);
  }
  if (to > start) runs.push([start, to]);
  const centres: number[] = [];
  for (const [a, b] of runs) {
    const count = Math.max(1, Math.round((b - a) / spacing));
    for (let i = 0; i <= count; i++) {
      const c = a + ((b - a) * i) / count;
      if (!centres.some((one) => Math.abs(one - c) < 1e-6)) centres.push(c);
    }
  }
  return centres.sort((a, b) => a - b);
}

/** 기둥 사이의 칸 가운데에서 along 에 가장 가까운 것. width 는 기둥 안쪽 면 사이의 너비. 칸이 없으면 null. */
export function nearestBay(centres: number[], along: number): { centre: number; width: number } | null {
  let best: { centre: number; width: number } | null = null;
  for (let i = 0; i + 1 < centres.length; i++) {
    const centre = (centres[i] + centres[i + 1]) / 2;
    if (!best || Math.abs(centre - along) < Math.abs(best.centre - along)) best = { centre, width: centres[i + 1] - centres[i] - POST_HALF * 2 };
  }
  return best;
}

/** 글줄의 어림 너비 (em): 한글 한 자는 거의 1 em, 빈칸과 문장 부호는 그 삼분의 일쯤, 숫자와 로마자는 반을 조금 넘는다. */
export function ems(text: string): number {
  return [...text].reduce((sum, ch) => sum + (/[\s,.·]/.test(ch) ? 0.32 : /[\x21-\x7e]/.test(ch) ? 0.62 : 1), 0);
}

/** 한 줄에 들어가도록 줄인 글자 크기 (m). 들어가면 want 그대로다. */
export function fitSize(text: string, want: number, width: number): number {
  return Math.min(want, width / (ems(text) * 1.04));
}

/** 편액의 글자 사이 (em): 글자 수가 적으면 벌려 널을 고르게 채운다. */
export function spreadTracking(text: string, size: number, width: number): number {
  const count = [...text].length;
  if (count < 2) return 0;
  const natural = ems(text) * size;
  return Math.min(0.9, Math.max(0.04, (width * 0.62 - natural) / (count * size)));
}
