import { describe, expect, it } from 'vitest';
import docentJson from '../../data/docent.ko.json';
import manifest from '../../data/manifest.json';
import { MUSEUMS, assignArtifacts, museumOf, type AssignItem } from '../data/museums';
import { standAt } from '../player/stepPlayer';
import { buildInteriorPlan, roomAt, type Slot } from '../world/plan';
import { box, yawToward } from '../world/types';
import type { DocentScript } from './script';
import { APPROACH, MIN_DISTANCE, viewSpot, type ModelBounds } from './view';

const slot = (patch: Partial<Slot> = {}): Slot => ({
  artifactId: 'a',
  roomId: 'r',
  display: 'pedestal',
  position: [4, 0, 6],
  facing: [0, 1],
  stand: [1, 1, 0.95],
  size: 1.35,
  ...patch,
});

const FOV = 60;
const distanceOf = (spot: { x: number; z: number }, s: Slot) => Math.hypot(spot.x - s.position[0], spot.z - s.position[2]);

describe('viewSpot', () => {
  it('유물의 앞쪽(facing)에 서서 유물을 본다', () => {
    const s = slot();
    const spot = viewSpot(s, FOV, 16 / 9);
    expect(spot.x).toBeCloseTo(4);
    expect(spot.z).toBeGreaterThan(6);
    expect(spot.y).toBe(0);
    expect(spot.yaw).toBeCloseTo(yawToward(0, -1), 9);
  });

  it('큰 유물일수록 멀리 선다', () => {
    const small = viewSpot(slot({ size: 1 }), FOV, 16 / 9);
    const big = viewSpot(slot({ size: 3 }), FOV, 16 / 9);
    expect(distanceOf(big, slot())).toBeGreaterThan(distanceOf(small, slot()));
  });

  it('아주 작은 유물도 MIN_DISTANCE 보다 가까이 가지 않는다', () => {
    const s = slot({ size: 0.05 });
    const spot = viewSpot(s, FOV, 16 / 9);
    expect(distanceOf(spot, s)).toBeGreaterThanOrEqual(MIN_DISTANCE + s.stand[1] / 2 - 1e-9);
  });

  it('large 는 유물 전체가 화면에 들어오는 거리에 선다', () => {
    const s = slot({ display: 'large', size: 3.9, stand: [4.4, 4.4, 0.3] });
    const spot = viewSpot(s, FOV, 16 / 9);
    const distance = distanceOf(spot, s) - s.stand[1] / 2;
    const visible = 2 * distance * Math.tan((FOV * Math.PI) / 360);
    expect(s.size / visible).toBeLessThanOrEqual(0.8 + 1e-9);
  });

  it('세로로 좁은 화면(aspect 0.5)에서는 가로 기준으로 더 물러선다', () => {
    const s = slot({ size: 2.5 });
    const wide = viewSpot(s, FOV, 16 / 9);
    const narrow = viewSpot(s, FOV, 0.5);
    expect(distanceOf(narrow, s)).toBeGreaterThan(distanceOf(wide, s));
  });

  it('from 은 같은 방향으로 APPROACH 만큼 뒤다', () => {
    const s = slot({ facing: [1, 0], position: [2, 0, 3] });
    const spot = viewSpot(s, FOV, 16 / 9);
    expect(spot.from[0] - spot.x).toBeCloseTo(APPROACH);
    expect(spot.from[1] - spot.z).toBeCloseTo(0);
  });

  it('pitch 는 ±0.35 를 넘지 않는다', () => {
    // 가운데가 눈높이보다 훨씬 높거나 낮아 자르는 값에 닿는 경우
    const high = viewSpot(slot({ size: 1, stand: [1, 1, 6] }), FOV, 16 / 9);
    const low = viewSpot(slot({ size: 0.1, stand: [1, 1, 0.1] }), FOV, 16 / 9);
    expect(high.pitch).toBeCloseTo(0.35, 9);
    expect(low.pitch).toBeCloseTo(-0.35, 9);
  });

  it('벽에 걸린 것도 받침 위 바닥 + size/2 가운데를 보고, 층 높이를 눈높이에 더한다', () => {
    const s = slot({ display: 'wall', position: [4, 3, 6], stand: [1.4, 0.8, 0.85], size: 1.25 });
    const spot = viewSpot(s, FOV, 16 / 9);
    const center = 3 + 0.85 + 0.04 + 1.25 / 2;
    expect(spot.y).toBe(3);
    expect(spot.pitch).toBeCloseTo(Math.atan2(center - (3 + 1.7), distanceOf(spot, s)), 9);
  });

  it('앞쪽에 다른 큰 받침이 있으면 그 받침 앞에서 멈춘다(다가가기 시작 자리까지)', () => {
    // 우주 박물관 중앙 홀처럼 큰 유물 둘이 한 줄로 선 경우: 뒤쪽 유물의 관람 자리가 앞쪽 받침 안에 잡히면 안 된다
    const big = { display: 'large' as const, stand: [6.4, 6.4, 0.35] as [number, number, number], size: 5.6 };
    const back = slot({ ...big, artifactId: 'back', position: [0, 0, -33.42] });
    const front = slot({ ...big, artifactId: 'front', position: [0, 0, -24.58] });
    const alone = viewSpot(back, 68, 1.6);
    expect(alone.z).toBeGreaterThan(-24.58 - 3.2);
    const spot = viewSpot(back, 68, 1.6, [back, front]);
    const frontFace = -24.58 - 3.2;
    expect(spot.z).toBeLessThan(frontFace);
    expect(spot.from[1]).toBeLessThan(frontFace);
    expect(spot.z).toBeGreaterThan(-33.42 + 3.2);
  });

  it('다른 층이나 앞쪽이 아닌 자리의 받침은 거리를 바꾸지 않는다', () => {
    const s = slot();
    const plain = viewSpot(s, FOV, 16 / 9);
    const others = [
      slot({ artifactId: 'up', position: [4, 6, 8] }),
      slot({ artifactId: 'side', position: [8, 0, 8] }),
      slot({ artifactId: 'behind', position: [4, 0, 3] }),
    ];
    expect(viewSpot(s, FOV, 16 / 9, [s, ...others])).toEqual(plain);
  });

  it('유물 가운데가 눈높이보다 높으면 위를, 낮으면 아래를 본다', () => {
    expect(viewSpot(slot({ stand: [1, 1, 2.2], size: 1 }), FOV, 16 / 9).pitch).toBeGreaterThan(0);
    expect(viewSpot(slot({ stand: [1, 1, 0.3], size: 0.3 }), FOV, 16 / 9).pitch).toBeLessThan(0);
  });

  describe('실제 모델 경계와 도슨트 줄(fit)', () => {
    const half = Math.tan((FOV * Math.PI) / 360);
    // 우주선처럼 길고 납작한 큰 유물: 가장 긴 변(size)은 5.6m 지만 높이는 1.2m
    const flat = slot({ display: 'large', position: [0, 0, 0], stand: [6.4, 6.4, 0.35], size: 5.6 });
    const flatBounds = { center: [0, 0.35 + 0.6, 0] as const, size: [3.6, 1.2, 5.6] as const };

    it('경계가 없으면(아직 불러오는 중) 예전과 같은 자리다', () => {
      for (const s of [slot(), flat, slot({ display: 'wall', position: [4, 3, 6], size: 1.25 })]) {
        const plain = viewSpot(s, FOV, 16 / 9);
        expect(viewSpot(s, FOV, 16 / 9, [], {})).toEqual(plain);
        expect(viewSpot(s, FOV, 16 / 9, [], { bounds: null })).toEqual(plain);
        expect(viewSpot(s, FOV, 16 / 9, [], { bounds: null, cover: 0 })).toEqual(plain);
      }
    });

    it('납작한 모델은 실제 가운데(바닥 + 높이/2)를 보고, 예전보다 멀리 서지 않는다', () => {
      const plain = viewSpot(flat, FOV, 16 / 9);
      const fitted = viewSpot(flat, FOV, 16 / 9, [], { bounds: flatBounds });
      // 예전에는 바닥 + 5.6/2 = 3.15m 를 가운데로 봐서 위를 봤다. 실제 가운데 0.95m 는 눈높이 아래다
      expect(plain.pitch).toBeGreaterThan(0);
      expect(fitted.pitch).toBeLessThan(0);
      expect(fitted.pitch).toBeCloseTo(Math.atan2(0.95 - 1.7, distanceOf(fitted, flat)), 9);
      expect(distanceOf(fitted, flat)).toBeLessThanOrEqual(distanceOf(plain, flat) + 1e-9);
      // 실제 높이와 폭은 화면 안에 들어온다
      const distance = distanceOf(fitted, flat);
      expect(1.2 / (2 * distance * half)).toBeLessThanOrEqual(0.8 + 1e-9);
      expect(3.6 / (2 * distance * half * (16 / 9))).toBeLessThanOrEqual(0.8 + 1e-9);
    });

    it('옆을 보는 자리는 깊이(z) 쪽 크기를 보이는 폭으로 쓴다', () => {
      const side = slot({ ...flat, facing: [1, 0] });
      const wideAcross = viewSpot(side, FOV, 0.5, [], { bounds: { ...flatBounds, size: [0.5, 1.2, 5.6] } });
      const narrowAcross = viewSpot(side, FOV, 0.5, [], { bounds: { ...flatBounds, size: [5.6, 1.2, 0.5] } });
      expect(distanceOf(wideAcross, side)).toBeGreaterThan(distanceOf(narrowAcross, side));
    });

    it('벽에 걸린 것도 경계가 있으면 그 가운데 높이를 본다', () => {
      const s = slot({ display: 'wall', position: [4, 3, 6], stand: [1.4, 0.8, 0.85], size: 1.25 });
      const spot = viewSpot(s, FOV, 16 / 9, [], { bounds: { center: [4, 4.6, 5.95], size: [1.25, 0.9, 0.05] } });
      const ahead = spot.z - 5.95;
      expect(spot.pitch).toBeCloseTo(Math.atan2(4.6 - (3 + 1.7), ahead), 9);
    });

    it('도슨트 줄이 덮는 만큼 아래를 봐서 유물이 줄 위에 남은 화면 가운데에 온다', () => {
      const s = slot();
      const plain = viewSpot(s, FOV, 16 / 9);
      const covered = viewSpot(s, FOV, 16 / 9, [], { cover: 0.25 });
      expect(covered.x).toBe(plain.x);
      expect(covered.z).toBe(plain.z);
      expect(covered.pitch).toBeCloseTo(plain.pitch - Math.atan(0.25 * half), 9);
      // 가운데가 NDC y = cover 에 투영된다
      const center = 0.95 + 0.04 + 1.35 / 2;
      const angle = Math.atan2(center - 1.7, distanceOf(covered, s)) - covered.pitch;
      expect(Math.tan(angle) / half).toBeCloseTo(0.25, 9);
    });

    it('도슨트 줄을 덮는 몫이 커도 pitch 는 ±0.35 안이고, 0.5 보다 크게 잰 값은 0.5 로 본다', () => {
      const low = viewSpot(slot({ size: 0.1, stand: [1, 1, 0.1] }), FOV, 16 / 9, [], { cover: 0.4 });
      expect(low.pitch).toBeCloseTo(-0.35, 9);
      const s = slot();
      expect(viewSpot(s, FOV, 16 / 9, [], { cover: 0.9 })).toEqual(viewSpot(s, FOV, 16 / 9, [], { cover: 0.5 }));
    });
  });

  describe('방과 부딪는 것(fit.room, fit.colliders)', () => {
    const room: [number, number, number, number] = [-8, -42, 8, -16];
    // 방 남쪽 벽(z = -16) 가까이, 벽을 보고 선 큰 유물: 거리만으로 잡으면 벽 너머에 선다
    const big = slot({ display: 'large', position: [0, 0, -22], facing: [0, 1], stand: [4.4, 4.4, 0.3], size: 5 });

    it('관람 자리와 다가가기 시작 자리가 방 안(벽에서 CLEARANCE 안쪽)에 남는다', () => {
      const free = viewSpot(big, 68, 390 / 844);
      expect(free.z).toBeGreaterThan(-16);
      const spot = viewSpot(big, 68, 390 / 844, [], { room });
      expect(spot.z).toBeLessThan(-16);
      expect(spot.from[1]).toBeLessThanOrEqual(-16 - 0.5 + 1e-9);
    });

    it('앞쪽에 낮은 의자 같은 부딪는 것이 있으면 그 앞에서 멈추고, 발목 아래 판이나 다른 층의 것은 보지 않는다', () => {
      const s = slot({ position: [0, 0, 0] });
      const plain = viewSpot(s, FOV, 16 / 9);
      const bench = box(-1, 0, 3, 1, 0.45, 3.6);
      const spot = viewSpot(s, FOV, 16 / 9, [], { colliders: [bench] });
      expect(plain.from[1]).toBeGreaterThan(3);
      expect(spot.from[1]).toBeCloseTo(3 - 0.5, 9);
      const ignored = [box(-1, 0, 3, 1, 0.2, 3.6), box(-1, 6, 3, 1, 6.45, 3.6)];
      expect(viewSpot(s, FOV, 16 / 9, [], { colliders: ignored })).toEqual(plain);
    });

    it('size 로 잡은 거리보다 높이 쪽(도슨트 줄을 뺀 화면)이 더 멀어야 하면 그만큼 물러선다', () => {
      // 키 큰 모델: 높이가 size 와 같아, 줄이 화면 아래 40% 를 덮으면 size 로 잡은 거리로는 줄 위에 다 들어오지 않는다
      const tall = slot({ display: 'large', position: [0, 0, 0], stand: [3, 3, 0.3], size: 4 });
      const bounds: ModelBounds = { center: [0, 2.3, 0], size: [1.2, 4, 1.2] };
      const half = Math.tan((FOV * Math.PI) / 360);
      const spot = viewSpot(tall, FOV, 16 / 9, [], { bounds, cover: 0.4 });
      const ahead = spot.z;
      expect(4 / (2 * ahead * half * (1 - 0.4))).toBeLessThanOrEqual(0.8 + 1e-9);
    });
  });
});

describe('다섯 코스의 모든 정류장', () => {
  const items = manifest as unknown as { items?: AssignItem[] } | AssignItem[];
  const all: AssignItem[] = Array.isArray(items) ? items : (items.items ?? []);
  const script = docentJson as unknown as DocentScript;
  const plans = MUSEUMS.map((museum) => {
    const mine = all.filter((item) => museumOf(item.floor)?.id === museum.id);
    return { museum, plan: buildInteriorPlan(museum, assignArtifacts(museum, mine)) };
  });
  /** 불러온 모델 경계를 흉내: 받침 위에 size 만 한 정육면체, 그리고 size 만큼 키 큰 기둥 */
  const boundsFor = (s: Slot): (ModelBounds | null)[] => {
    const bottom = s.position[1] + s.stand[2];
    const center = [s.position[0], bottom + s.size / 2, s.position[2]] as const;
    return [null, { center, size: [s.size, s.size, s.size] }, { center, size: [s.size * 0.35, s.size, s.size * 0.35] }];
  };
  const screens = [
    { name: '세로 390×844', aspect: 390 / 844, cover: 0.35 },
    { name: '가로 1440×900', aspect: 1440 / 900, cover: 0.25 },
  ];

  it.each(screens)('$name: 관람 자리와 다가가기 시작 자리가 그 유물의 방 안이고, 받침이나 부딪는 것 안이 아니다', ({ aspect, cover }) => {
    let checked = 0;
    const wrong: string[] = [];
    for (const { museum, plan } of plans) {
      for (const stop of script[museum.id].stops) {
        const s = plan.slots.find((one) => one.artifactId === stop.id)!;
        const rect = plan.rooms.find((one) => one.id === s.roomId)!.rect;
        for (const bounds of boundsFor(s)) {
          const spot = viewSpot(s, 68, aspect, plan.slots, { bounds, cover, room: rect, colliders: plan.colliders });
          for (const [x, z, what] of [[spot.x, spot.z, '자리'], [...spot.from, '시작']] as [number, number, string][]) {
            const label = `${museum.id} ${stop.id} ${bounds ? 'bounds' : 'slot'} ${what}`;
            if (roomAt(plan, x, z, spot.y)?.id !== s.roomId) wrong.push(`${label}: 방 밖`);
            if (!standAt(plan.walkable, x, z, spot.y)) wrong.push(`${label}: 부딪는 것 안`);
          }
          checked++;
        }
      }
    }
    expect(wrong).toEqual([]);
    expect(checked).toBe(41 * 3);
  });
});
