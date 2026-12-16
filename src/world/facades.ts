// 박물관 다섯 곳의 외관. 건물 기준 좌표(문이 원점, 앞이 +z)로 짓고 자리에 놓는다.
// 형태를 서로 다르게: 원통과 돔 / 둥근 단과 옥상 정원 / 흰 상자와 캔틸레버 / 열주와 엔타블러처 / 기단과 처마 지붕.
import { BoxGeometry, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, Material, Mesh, Object3D, PlaneGeometry, Shape, SphereGeometry, TorusGeometry } from 'three';
import { MUSEUMS, type MuseumDef, type DistrictId } from '../data/museums';
import { COSMOS_DRUM, PAVE, parapets, type Site } from './districtPlan';
import { detailMatrix, frameEdges, sectionRun, type Detail } from './facadeDetails';
import type { FacadeKit } from './facadeKit';
import { Batcher, mat, raisedText, worldUV, type TextLine } from './kit';
import { placePoint } from './types';
import { t } from '../i18n/lang';

export interface FacadeMaterials {
  /** 유리창: 낮에는 어둡고 해질녘에는 불이 켜진다 */
  window: Material;
  /** 한지 창 */
  paper: Material;
  /** 조명 기구 */
  lamp: Material;
}
export interface Facade {
  id: DistrictId;
  group: Group;
  /** 문짝 두 장: 0(닫힘) – 1(열림) */
  setDoor(open: number): void;
  /** 문틀을 채운 유리판. 걸어 들어갈 때 이 판에 문 너머 로비를 비춘다. */
  door: Doorway;
  /** Blender 로 만든 부품(기둥머리, 돌림띠 …)을 얹고, 그 자리에 있던 민 덩어리를 숨긴다. 두 번 불러도 한 번만 얹는다. */
  addDetails(kit: FacadeKit): void;
  /** 옥상 화단에 관목을 심을 자리 (거리 좌표) */
  beds: Bed[];
  /** 거리 모델의 관목이 심기면 참으로: 그 자리의 둥근 덩어리를 숨긴다. */
  setPlanted(planted: boolean): void;
}
/** 문틀 안쪽: 유리판과, 그 판이 놓인 자리 (건물 기준 좌표) */
export interface Doorway {
  glass: Mesh;
  /** 유리판의 z (앞이 +z) */
  z: number;
  /** 문턱 높이 */
  y: number;
  width: number;
  height: number;
}
/** 관목 한 그루의 자리: 흙 윗면의 가운데와 크기 */
export interface Bed {
  x: number;
  y: number;
  z: number;
  r: number;
}

interface Ctx {
  b: Batcher;
  /** 부품이 얹히면 숨길 민 덩어리 (부품을 받기 전이나 받지 못했을 때의 모습) */
  plain: Batcher;
  /** 부품이 놓일 자리 */
  details: Detail[];
  /** 화단의 관목 자리 (건물 기준 좌표) 와, 관목 모델을 받기 전에 보일 둥근 덩어리 */
  beds: Bed[];
  blobs: Batcher;
  labels: Group;
  mats: FacadeMaterials;
  site: Site;
  museum: MuseumDef;
  /** 기단 윗면 높이 */
  top: number;
  /** entrance() 가 채운다 */
  door?: Doorway;
}

/** 기단, 계단, 낮은 담 */
function base(c: Ctx, stone: Material, cap: Material) {
  const { half, depth, height, stairHalf, stairDepth, back = 0 } = c.site.podium;
  c.b.box(stone, -half, 0, back - 0.2, half, c.top, depth);
  const steps = Math.max(2, Math.round(height / 0.16));
  for (let i = 0; i < steps; i++) {
    const z0 = depth + (stairDepth * i) / steps;
    c.b.box(stone, -stairHalf, 0, z0, stairHalf, c.top - (height * (i + 1)) / steps + height / steps, z0 + stairDepth / steps);
  }
  for (const [x0, z0, x1, z1] of parapets(c.site.podium)) {
    c.b.box(stone, x0, 0, z0, x1, c.top + 0.4, z1);
    c.b.box(cap, x0 - 0.04, c.top + 0.4, z0 - 0.04, x1 + 0.04, c.top + 0.48, z1 + 0.04);
  }
}

/** 문틀과 문짝. 문짝은 따로 움직인다. */
function entrance(c: Ctx, width: number, height: number, z: number, frame: Material, leaf: Material, handle: Material): Object3D[] {
  const { b, top } = c;
  b.box(frame, -width / 2 - 0.16, top, z, -width / 2, top + height + 0.16, z + 0.22);
  b.box(frame, width / 2, top, z, width / 2 + 0.16, top + height + 0.16, z + 0.22);
  b.box(frame, -width / 2, top + height, z, width / 2, top + height + 0.16, z + 0.22);
  // 문 뒤를 막는 유리판. 따로 두어, 걸어 들어갈 때 재질을 바꿔 문 너머 로비를 비춘다.
  const glass = new Mesh(new PlaneGeometry(width, height).translate(0, top + height / 2, z + 0.02), c.mats.window);
  glass.name = 'door-glass';
  c.door = { glass, z: z + 0.02, y: top, width, height };
  return [-1, 1].map((side) => {
    const pivot = new Object3D();
    pivot.position.set((side * width) / 2, top, z + 0.12);
    const w = width / 2 - 0.02;
    const panel = new Mesh(new BoxGeometry(w, height - 0.04, 0.07).translate((-side * w) / 2, height / 2, 0), leaf);
    panel.castShadow = true;
    const bar = new Mesh(new BoxGeometry(0.05, 1.1, 0.06).translate(-side * (w - 0.22), 1.25, 0.07), handle);
    pivot.add(panel, bar);
    pivot.userData.side = side;
    return pivot;
  });
}

function sign(c: Ctx, lines: TextLine[], width: number, height: number, x: number, y: number, z: number, color: string, align: 'left' | 'center' = 'center') {
  // 글자 높이에 맞춰 벽에서 튀어나오는 두께를 정한다 (큰 글자는 6 cm 안팎).
  const depth = Math.min(0.07, Math.max(0.035, Math.max(...lines.map((line) => line.size)) * 0.08));
  const raised = raisedText(lines, { width, height, color, align, depth });
  raised.position.set(x, y, z);
  c.labels.add(raised);
}

/** 결(재질의 u 방향)이 위아래로 가도록 UV 를 돌린다. 세워 놓는 나무 부재에 쓴다. */
function grainUp<T extends BufferGeometry>(geometry: T): T {
  const uv = worldUV(geometry).getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
  return geometry;
}

/** 세워 놓는 나무 부재 (결이 위아래로 간다) */
function upright(b: Batcher, material: Material, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  b.add(material, grainUp(new BoxGeometry(x1 - x0, y1 - y0, z1 - z0).toNonIndexed().translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)), false);
}

/** 돌림띠: 꼭짓점을 잇는 변마다 토막을 이어 놓고, 꺾이는 곳에 모서리를 둔다. 변은 가는 방향의 왼쪽을 본다. */
function cornice(c: Ctx, model: string, material: Material, points: [number, number][], y: number, closed: boolean) {
  const count = closed ? points.length : points.length - 1;
  for (let i = 0; i < count; i++) {
    const [ax, az] = points[i];
    const [bx, bz] = points[(i + 1) % points.length];
    const run = sectionRun(ax, az, bx, bz);
    for (const piece of run) c.details.push({ model, material, at: [piece.x, y, piece.z], scale: [piece.stretch, 1, 1], yaw: piece.yaw });
    if (closed || i < count - 1) c.details.push({ model: `${model}_corner`, material, at: [bx, y, bz], yaw: run[0].yaw });
  }
}

const roundedSlab = (width: number, depth: number, radius: number, height: number): BufferGeometry => {
  const shape = new Shape();
  const x0 = -width / 2;
  const x1 = width / 2;
  shape.moveTo(x0 + radius, 0);
  shape.lineTo(x1 - radius, 0);
  shape.absarc(x1 - radius, radius, radius, -Math.PI / 2, 0, false);
  shape.lineTo(x1, depth - radius);
  shape.absarc(x1 - radius, depth - radius, radius, 0, Math.PI / 2, false);
  shape.lineTo(x0 + radius, depth);
  shape.absarc(x0 + radius, depth - radius, radius, Math.PI / 2, Math.PI, false);
  shape.lineTo(x0, radius);
  shape.absarc(x0 + radius, radius, radius, Math.PI, Math.PI * 1.5, false);
  return new ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 8 }).rotateX(-Math.PI / 2);
};

const BUILD: Record<DistrictId, (c: Ctx) => Object3D[]> = {
  // 05 COSMOS — 콘크리트 원통에 유리 띠와 금속 날개, 얕은 돔
  cosmos(c) {
    const { b, top, mats, details } = c;
    const concrete = mat('panel', 0xb3b8be, { roughness: 0.85 });
    const metal = mat('metal', 0x9099a3, { roughness: 0.32, metalness: 0.85, bump: 0.2 });
    const dark = mat('metal', 0x23272e, { roughness: 0.45, metalness: 0.6, bump: 0.2 });
    base(c, mat('concrete', 0x8f9499), dark);
    const { x, z, r } = COSMOS_DRUM;
    // 원통 벽: 패널 줄눈이 둘레를 한 바퀴 돌아 제자리에서 만나도록 둘레 길이를 무늬 폭(4.8 m)의 배수로 맞춘다.
    const around = Math.round((Math.PI * 2 * r) / 4.8) * 4.8;
    const drum = (y0: number, height: number) => {
      const g = new CylinderGeometry(r, r, height, 72, 1, true);
      const uv = g.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * around, y0 + uv.getY(i) * height);
      b.add(concrete, g.translate(x, y0 + height / 2, z), false);
    };
    drum(0, 9);
    b.cylinder(mat(null, 0x31475c, { roughness: 0.12, metalness: 0.7 }), x, 9, z, r - 0.3, 2.2, 72);
    drum(11.2, 4.8);
    // 유리 띠의 멀리언
    for (let i = 0; i < 96; i++) {
      const a = ((i + 0.5) / 96) * Math.PI * 2;
      details.push({ model: 'cosmos_mullion', material: dark, at: [x + Math.sin(a) * (r - 0.3), 9, z + Math.cos(a) * (r - 0.3)], scale: [1, 2.2, 1], yaw: a });
    }
    b.cylinder(metal, x, 8.85, z, r + 0.12, 0.15, 72);
    b.cylinder(metal, x, 11.2, z, r + 0.12, 0.15, 72);
    b.cylinder(metal, x, 16, z, r + 0.5, 0.5, 72);
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      const fx = x + Math.sin(a) * (r + 0.3);
      const fz = z + Math.cos(a) * (r + 0.3);
      if (fz > z && Math.abs(fx) < 8.5) continue;
      b.block(metal, fx, 0.5, fz, 0.1, 15.5, 0.7, a);
    }
    b.add(metal, new SphereGeometry(15.5, 48, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.5, 1).translate(x, 16.5, z));
    // 돔의 리브와 꼭대기 고리
    for (let i = 0; i < 32; i++) details.push({ model: 'cosmos_rib', material: metal, at: [x, 16.5, z], yaw: (i / 32) * Math.PI * 2 });
    b.cylinder(metal, x, 16.5 + 7.5, z, 2.45, 0.4, 32, 2.1);
    b.add(mats.lamp, new TorusGeometry(18.4, 0.1, 8, 96).rotateX(Math.PI / 2 - 0.32).translate(x, 20.5, z), false);
    b.cylinder(metal, x, 24, z, 0.12, 7, 8, 0.03);
    // 입구: 어두운 금속 틀
    b.box(dark, -6.5, 0, -4, -2.4, 7.4, 0.3);
    b.box(dark, 2.4, 0, -4, 6.5, 7.4, 0.3);
    b.box(dark, -2.4, top + 3.8, -4, 2.4, 7.4, 0.3);
    b.box(dark, -2.4, 0, -4, 2.4, top + 3.8, -0.4);
    b.box(metal, -5.2, top + 3.95, 0.3, 5.2, top + 4.1, 3.2);
    for (const sx of [-2.75, 2.7]) b.box(mats.lamp, sx, top + 0.3, 0.3, sx + 0.05, top + 3.6, 0.32);
    sign(
      c,
      [
        { text: '05', size: 0.34, weight: 500, tracking: 0.2, color: '#7fc4ff', gap: 0.05 },
        { text: 'COSMOS', size: 0.86, weight: 700, tracking: 0.22, gap: 0.04 },
        { text: t('우주와 과학', 'Space & Science'), size: 0.26, weight: 400, tracking: 0.3, opacity: 0.8 },
      ],
      9,
      2.4,
      0,
      top + 5.55,
      0.33,
      '#eef5fc',
    );
    return entrance(c, 4.4, 3.7, -0.4, metal, mat(null, 0x7f95a8, { roughness: 0.1, metalness: 0.5, opacity: 0.45 }), metal);
  },

  // 04 NATURA — 모서리가 둥근 단이 층층이 물러나고, 단마다 옥상 정원과 나무 살이 있다
  natura(c) {
    const { b, top, plain, details, beds, blobs } = c;
    const stone = mat('stone', 0xcdbf9f, { roughness: 0.95 });
    const wood = mat('wood', 0x9a7248, { roughness: 0.7 });
    const woodDark = mat('wood', 0x6a4c33, { roughness: 0.7 });
    const green = mat('grass', 0x6f8d4c, { roughness: 1 });
    const leaf = mat('grass', 0x55783f, { roughness: 1 });
    base(c, mat('stone', 0xb9ad94), woodDark);
    const tiers: [number, number, number, number, number][] = [
      [48, 39, -1, 0, 6.6],
      [41, 32, -4.5, 6.6, 11.4],
      [32, 23, -9, 11.4, 15],
    ];
    for (const [w, d, z0, y0, y1] of tiers) {
      b.add(stone, roundedSlab(w, d, 6, y1 - y0).translate(0, y0, z0));
      b.add(green, roundedSlab(w - 1.4, d - 1.4, 5.3, 0.3).translate(0, y1, z0 - 0.7));
      b.add(woodDark, roundedSlab(w + 0.3, d + 0.3, 6.1, 0.22).translate(0, y1 - 0.22, z0 + 0.15));
      // 단마다 앞과 두 옆의 가장자리를 따라 관목을 심는다.
      const plant = (x: number, z: number) => {
        const r = 0.6 + ((((x + z) * 7.3) % 1) + 1) % 1 * 0.3;
        beds.push({ x, y: y1 + 0.3, z, r });
        blobs.add(leaf, new IcosahedronGeometry(r, 1).scale(1.25, 0.8, 1).translate(x, y1 + 0.55, z));
      };
      for (let x = -w / 2 + 6.5; x <= w / 2 - 6.5; x += 2.7) plant(x, z0 - 1.5);
      for (let z = z0 - 7; z >= z0 - d + 7; z -= 2.7) for (const side of [-1, 1]) plant(side * (w / 2 - 1.5), z);
    }
    // 나무 살: 부품을 받기 전에는 네모 살이다.
    for (let x = -17.4; x <= 17.4; x += 0.72) {
      if (Math.abs(x) > 5.4) {
        upright(plain, wood, x - 0.07, top, -1, x + 0.07, 6.2, -0.55);
        details.push({ model: 'natura_fin', material: wood, at: [x, top, -1], scale: [1, 6.2 - top, 1], grain: true });
      }
      if (Math.abs(x) < 14) {
        upright(plain, wood, x - 0.07, 7, -4.5, x + 0.07, 11.1, -4.1);
        details.push({ model: 'natura_fin', material: wood, at: [x, 7, -4.5], scale: [1, 4.1, 0.4 / 0.45], grain: true });
      }
    }
    // 유리 입구와 나무 캐노피
    b.add(c.mats.window, new PlaneGeometry(10.4, 5.2).translate(0, top + 2.6, -0.97), false);
    // 가운데 살은 문틀 위에서 시작한다. 바닥부터 세우면 열린 문 한가운데를 막는다.
    for (let x = -5.2; x <= 5.2; x += 2.6) upright(b, woodDark, x - 0.06, Math.abs(x) < 2 ? top + 3.66 : top, -0.99, x + 0.06, top + 5.2, -0.9);
    b.box(wood, -6.6, top + 3.95, -1, 6.6, top + 4.2, 4.4);
    for (let x = -6; x <= 6; x += 1.5) b.box(woodDark, x - 0.09, top + 3.65, -1, x + 0.09, top + 3.95, 4.3);
    for (const [px, pz] of c.site.pillars) b.cylinder(woodDark, px, top, pz, 0.2, 3.7, 12);
    b.box(woodDark, -3.9, top + 4.2, 4.1, 3.9, top + 5.3, 4.32);
    sign(
      c,
      [
        { text: '04   NATURA', size: 0.52, weight: 700, tracking: 0.22, font: 'serif', gap: 0.05 },
        { text: t('자연사', 'Natural History'), size: 0.2, weight: 400, tracking: 0.5, opacity: 0.85 },
      ],
      7.4,
      1.05,
      0,
      top + 4.75,
      4.34,
      '#fff3df',
    );
    return entrance(c, 4, 3.5, -0.98, woodDark, mat(null, 0x9fb0a4, { roughness: 0.1, metalness: 0.3, opacity: 0.4 }), woodDark);
  },

  // 02 ATELIER — 흰 상자 위로 내민 덩어리와 탑, 큰 정사각 창
  atelier(c) {
    const { b, top, mats, plain, details } = c;
    const white = mat('plaster', 0xf2f0ea, { roughness: 0.95, bump: 0.25 });
    const pale = mat('concrete', 0xdedcd6, { roughness: 0.85, bump: 0.3 });
    const dark = mat(null, 0x26282b, { roughness: 0.5, metalness: 0.4 });
    base(c, mat('concrete', 0xc9c7c1), mat('concrete', 0xb9b7b1));
    b.box(white, -22, 0, -38, 22, 12, 0);
    b.box(pale, -24, 7.6, -30, 9, 13.6, 4.6);
    b.box(white, 12, 0, -14, 22, 22, 1.2);
    b.box(dark, -22.05, 12, -38.05, 22.05, 12.12, 0.05);
    b.box(dark, 11.95, 22, -14.05, 22.05, 22.12, 1.25);
    // 벽의 수평 줄눈 (4 m 마다 가는 그림자 선)
    const joint = mat(null, 0xb5b3ad, { roughness: 1 });
    for (const y of [4, 8]) b.box(joint, -22.004, y, -38.004, 22.004, y + 0.025, 0.004);
    for (const y of [4, 8, 12, 16, 20]) b.box(joint, 11.996, y, -14.004, 22.004, y + 0.025, 1.204);
    // 창: 벽에서 내민 얇은 금속 틀 안에 유리가 들어가 있고, 가는 살이 유리를 나눈다 (xs, ys 는 살의 자리).
    const pane = (x0: number, y0: number, x1: number, y1: number, z: number, xs: number[] = [], ys: number[] = []) => {
      b.add(mats.window, new PlaneGeometry(x1 - x0, y1 - y0).translate((x0 + x1) / 2, (y0 + y1) / 2, z + 0.02), false);
      plain.box(dark, x0 - 0.1, y0 - 0.1, z, x1 + 0.1, y0, z + 0.14);
      plain.box(dark, x0 - 0.1, y1, z, x1 + 0.1, y1 + 0.1, z + 0.14);
      plain.box(dark, x0 - 0.1, y0, z, x0, y1, z + 0.14);
      plain.box(dark, x1, y0, z, x1 + 0.1, y1, z + 0.14);
      for (const edge of frameEdges(x0, y0, x1, y1, z)) details.push({ model: 'atelier_frame', material: dark, ...edge });
      for (const x of xs) b.box(dark, x - 0.025, y0, z, x + 0.025, y1, z + 0.07);
      for (const y of ys) b.box(dark, x0, y - 0.025, z, x1, y + 0.025, z + 0.07);
    };
    pane(-20, top + 1, -15, top + 6, 0, [-17.5], [top + 4.4]);
    pane(-12.5, top + 1, -7.5, top + 6, 0, [-10], [top + 4.4]);
    pane(-22, 9.6, -3, 11.8, 4.6, [-19.625, -17.25, -14.875, -12.5, -10.125, -7.75, -5.375]);
    pane(16.4, 3, 17.6, 20, 1.2, [], [6.4, 9.8, 13.2, 16.6]);
    for (const sx of [-2.9, 2.85]) b.box(mats.lamp, sx, top + 0.2, 0.01, sx + 0.05, top + 3.7, 0.03);
    b.box(mats.lamp, -8, 7.56, 0.4, 8, 7.6, 0.5);
    sign(
      c,
      [
        { text: '02', size: 0.3, weight: 500, tracking: 0.2, gap: 0.08, opacity: 0.6 },
        { text: 'ATELIER', size: 0.74, weight: 700, tracking: 0.16, gap: 0.06 },
        { text: t('세계의 예술', 'World Art'), size: 0.24, weight: 400, tracking: 0.25, opacity: 0.75 },
      ],
      7,
      2.3,
      7.1,
      top + 2.7,
      0.03,
      '#1b1b1a',
      'left',
    );
    return entrance(c, 4.4, 3.8, 0, dark, mat(null, 0xa9b6c0, { roughness: 0.08, metalness: 0.4, opacity: 0.4 }), dark);
  },

  // 03 ARCHIVE — 높은 기단 위의 열주와 엔타블러처, 벽기둥이 늘어선 석조 건물
  archive(c) {
    const { b, top, mats, plain, details } = c;
    const stone = mat('ashlar', 0xd6d0c2, { roughness: 0.9 });
    const smooth = mat('plaster', 0xdcd6c8, { roughness: 0.9, bump: 0.3 });
    const bronze = mat('metal', 0x5a4a34, { roughness: 0.45, metalness: 0.8, bump: 0.25 });
    base(c, stone, smooth);
    b.box(stone, -24, 0, -40, 24, 15, 0);
    b.box(smooth, -24.3, 0, -40.3, 24.3, top, 0.3);
    // 지붕 돌림띠 (높이 0.9 m, 0.7 m 나온다)
    plain.box(smooth, -24.7, 14.1, -40.7, 24.7, 15, 0.7);
    cornice(c, 'archive_cornice', smooth, [[-24, 0], [24, 0], [24, -40], [-24, -40]], 14.1, true);
    b.box(stone, -20, 15, -36, 20, 17.4, -3);
    b.box(smooth, -20.3, 17.4, -36.3, 20.3, 17.8, -2.7);
    for (const side of [-1, 1]) {
      for (const x of [17.4, 20.5, 23.55]) {
        b.box(smooth, side * x - 0.45, top, 0, side * x + 0.45, 14.1, 0.36);
        details.push({ model: 'archive_pilaster_base', material: smooth, at: [side * x, top, 0] }, { model: 'archive_pilaster_cap', material: smooth, at: [side * x, 13.4, 0] });
      }
      for (const x of [18.95, 22.03]) {
        b.add(mats.window, new PlaneGeometry(1.3, 7.4).translate(side * x, top + 5.3, 0.02), false);
        b.box(smooth, side * x - 0.85, top + 1.4, 0, side * x + 0.85, top + 1.6, 0.3);
      }
    }
    // 열주: 주춧돌 0.75 m + 홈이 파인 몸통 8.95 m + 기둥머리 0.95 m. 부품을 받기 전에는 민 원기둥이다.
    for (const [x, z, r] of c.site.pillars) {
      plain.box(smooth, x - 0.98, top, z - 0.98, x + 0.98, top + 0.4, z + 0.98);
      plain.cylinder(smooth, x, top + 0.4, z, r - 0.06, 9.8, 28, r - 0.17);
      plain.box(smooth, x - 0.92, top + 10.2, z - 0.92, x + 0.92, top + 10.65, z + 0.92);
      details.push(
        { model: 'archive_base', material: smooth, at: [x, top, z] },
        { model: 'archive_flute', material: smooth, at: [x, top + 0.75, z] },
        { model: 'archive_capital', material: smooth, at: [x, top + 9.7, z] },
      );
    }
    b.box(stone, -15.4, top + 10.65, 0, 15.4, top + 12.5, 5.5);
    b.box(smooth, -15.4, top + 12.5, 0, 15.4, top + 13.4, 5.5);
    plain.box(smooth, -16.1, top + 12.5, 0, 16.1, top + 13.4, 6.2);
    cornice(c, 'archive_cornice', smooth, [[-15.4, 0], [-15.4, 5.5], [15.4, 5.5], [15.4, 0]], top + 12.5, false);
    // 문 둘레의 돌 테: 문 자리는 비워 둔다 (막으면 열린 문 뒤로 돌 면이 보인다).
    for (const side of [-1, 1]) b.box(smooth, side > 0 ? 1.7 : -3, top, 0, side > 0 ? 3 : -1.7, top + 5.9, 0.34);
    b.box(smooth, -1.7, top + 4.9, 0, 1.7, top + 5.9, 0.34);
    for (const sx of [-3.7, 3.4]) {
      b.box(bronze, sx, top + 2.6, 0.34, sx + 0.3, top + 3.5, 0.62);
      b.box(mats.lamp, sx + 0.04, top + 2.7, 0.62, sx + 0.26, top + 3.4, 0.64);
    }
    // 글씨는 모두 열주 앞쪽 엔타블러처에 둔다. 문 위(열주 뒤)에 두면 비스듬히 볼 때 기둥에 가린다.
    sign(
      c,
      [
        { text: 'ARCHIVE', size: 0.85, weight: 600, tracking: 0.55, font: 'serif', gap: 0.06 },
        { text: t('03  ·  미국의 역사', '03  ·  American History'), size: 0.24, weight: 500, tracking: 0.3, font: 'serif' },
      ],
      22,
      1.8,
      0.3,
      top + 11.58,
      5.53,
      '#3b362c',
    );
    return entrance(c, 3.4, 4.9, 0.3, bronze, bronze, mat('metal', 0xb89b62, { roughness: 0.3, metalness: 0.9, bump: 0.1 }));
  },

  // 01 HERITAGE — 돌 기단, 나무 기둥과 창살, 끝이 살짝 들린 기와지붕
  heritage(c) {
    const { b, top, mats, plain, details } = c;
    const granite = mat('ashlar', 0xbdb7aa, { roughness: 0.95 });
    const wood = mat('wood', 0x6b4a2f, { roughness: 0.7 });
    const plaster = mat('plaster', 0xeee6d3, { roughness: 0.98, bump: 0.3 });
    const tile = mat('roof', 0x565c63, { roughness: 0.7, bump: 1.2 });
    const eave = 8.2;
    base(c, granite, granite);
    b.box(plaster, -22, 0, -40, 22, eave, 0);
    for (const y of [top, top + 3.5, eave - 0.45]) b.box(wood, -22.1, y, -40.1, 22.1, y + 0.3, 0.1);
    // 문 자리(가운데)의 기둥은 문틀 위에서 시작한다. 바닥부터 세우면 열린 문 한가운데를 막는다.
    for (let x = -21; x <= 21.01; x += 3) upright(b, wood, x - 0.16, Math.abs(x) < 1.8 ? top + 3.76 : top, 0, x + 0.16, eave, 0.14);
    for (let z = -40; z <= 0.01; z += 4) for (const x of [-22.14, 22]) upright(b, wood, x, top, z - 0.16, x + 0.14, eave, z + 0.16);
    // 창살
    for (let x = -19.5; x <= 19.51; x += 3) {
      if (Math.abs(x) > 3.1) {
        b.add(mats.paper, new PlaneGeometry(2.4, 2.3).translate(x, top + 1.9, 0.02), false);
        for (let i = -4; i <= 4; i++) plain.box(wood, x + i * 0.3 - 0.018, top + 0.75, 0.02, x + i * 0.3 + 0.018, top + 3.05, 0.06);
        for (const y of [0.75, 1.3, 2.5, 3.05]) plain.box(wood, x - 1.2, top + y - 0.02, 0.02, x + 1.2, top + y + 0.02, 0.07);
        details.push({ model: 'heritage_lattice', material: wood, at: [x, top + 0.75, 0] });
      }
      b.add(mats.paper, new PlaneGeometry(2.4, 2.2).translate(x, top + 5.2, 0.02), false);
      for (let i = -2; i <= 2; i++) plain.box(wood, x + i * 0.6 - 0.02, top + 4.1, 0.02, x + i * 0.6 + 0.02, top + 6.3, 0.06);
      plain.box(wood, x - 1.2, top + 5.18, 0.02, x + 1.2, top + 5.22, 0.07);
      details.push({ model: 'heritage_lattice', material: wood, at: [x, top + 4.1, 0], scale: [1, 2.2 / 2.3, 1] });
    }
    for (const [x, z, r] of c.site.pillars) {
      b.cylinder(granite, x, top, z, r + 0.16, 0.24, 14);
      // 나무 기둥: 결이 위아래로 가도록 UV 를 (높이, 둘레) 로 입힌다.
      const height = eave - top - 0.24;
      const post = new CylinderGeometry(r, r, height, 14, 1, true);
      const uv = post.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * height, uv.getX(i) * Math.PI * 2 * r);
      b.add(wood, post.translate(x, top + 0.24 + height / 2, z), false);
    }
    b.box(wood, -20, eave - 0.5, 1.3, 20, eave, 1.7);
    // 지붕: 네 면이 기울고 처마 끝이 들린다
    const halfW = 26.5;
    const halfD = 24.5;
    const zc = -19.5;
    /** 지붕면의 높이 (x 는 건물 가운데, z 는 지붕 가운데 기준) */
    const roofY = (x: number, z: number) => {
      const u = Math.abs(x) / halfW;
      const v = Math.abs(z) / halfD;
      const t = Math.max(0, Math.min(1 - v, (halfW - Math.abs(x)) / 17));
      const lift = 1.7 * u ** 5 * v ** 5 + 0.35 * (u ** 4 + v ** 4) * (1 - t) ** 2;
      return eave - 0.1 + 7.6 * (0.4 * t + 0.6 * t * t) + lift * (1 - t);
    };
    const roof = (drop: number) => {
      const g = new PlaneGeometry(halfW * 2, halfD * 2, 44, 36).rotateX(-Math.PI / 2);
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) p.setY(i, roofY(p.getX(i), p.getZ(i)) - drop);
      g.computeVertexNormals();
      return g;
    };
    // 기와: 기와 줄이 경사를 따라 내려가도록 면마다 UV 를 정한다 (앞뒤 면은 z 로, 양 옆 면은 x 로 내려간다).
    const tiles = roof(0).toNonIndexed();
    {
      const p = tiles.getAttribute('position');
      const uv = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i += 3) {
        const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
        const cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
        const side = (halfW - Math.abs(cx)) / 17 < 1 - Math.abs(cz) / halfD;
        for (let k = i; k < i + 3; k++) uv.set(side ? [p.getZ(k), p.getX(k)] : [p.getX(k), p.getZ(k)], k * 2);
      }
      tiles.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    }
    b.add(tile, tiles.translate(0, 0, zc), false);
    b.add(mat('wood', 0x553b26, { roughness: 0.8, doubleSide: true }), roof(0.28).translate(0, 0, zc));
    // 서까래: 처마 밑에 0.55 m 마다, 끝이 처마 끝에서 0.35 m 들어온 자리에 온다.
    const rafter = mat('wood', 0x7a5a3c, { roughness: 0.75 });
    for (const [length, half, alongX] of [[halfW, halfD, true], [halfD, halfW, false]] as const) {
      const count = Math.floor((length * 2 - 1.6) / 0.55);
      for (let i = 0; i <= count; i++) {
        const along = -length + 0.8 + ((length * 2 - 1.6) * i) / count;
        for (const sign of [-1, 1]) {
          const x = alongX ? along : sign * (half - 0.35);
          const z = alongX ? sign * (half - 0.35) : along;
          details.push({ model: 'heritage_rafter', material: rafter, at: [x, roofY(x, z) - 0.28 - 0.11, z + zc], yaw: alongX ? (sign > 0 ? 0 : Math.PI) : (sign * Math.PI) / 2 });
        }
      }
    }
    b.box(mat('plaster', 0xd6d1c6, { bump: 0.2 }), -10.2, eave + 7.3, zc - 0.32, 10.2, eave + 7.95, zc + 0.32);
    // 현판: 기둥 앞, 처마 도리 바로 아래에 건다. 벽에 붙이면 비스듬히 볼 때 기둥이 글씨를 가린다.
    b.box(mat('wood', 0x2f2219, { roughness: 0.6 }), -3, top + 4.8, 1.8, 3, top + 6.5, 1.94);
    sign(
      c,
      [
        { text: 'HERITAGE', size: 0.62, weight: 600, tracking: 0.3, font: 'serif', gap: 0.06 },
        { text: t('01  ·  한국 국가유산', '01  ·  Korean Heritage'), size: 0.22, weight: 400, tracking: 0.3, font: 'serif', opacity: 0.85 },
      ],
      5.6,
      1.5,
      0,
      top + 5.65,
      1.96,
      '#f3e6c8',
    );
    for (const sx of [-2.5, 2.3]) b.box(mats.lamp, sx, top + 2.4, 0.15, sx + 0.2, top + 2.9, 0.3);
    return entrance(c, 3.6, 3.6, 0, wood, mat('wood', 0x7a5636, { roughness: 0.65 }), mat('metal', 0x2a2420, { metalness: 0.7, roughness: 0.5 }));
  },
};

export function buildFacade(site: Site, mats: FacadeMaterials): Facade {
  const museum = MUSEUMS.find((one) => one.id === site.id)!;
  const group = new Group();
  group.name = `facade-${site.id}`;
  const b = new Batcher();
  const plain = new Batcher();
  const details: Detail[] = [];
  const beds: Bed[] = [];
  const blobs = new Batcher();
  const labels = new Group();
  const ctx: Ctx = { b, plain, details, beds, blobs, labels, mats, site, museum, top: PAVE + site.podium.height };
  const leaves = BUILD[site.id](ctx);
  const door = ctx.door!;
  const plainGroup = plain.build({ cast: true, name: 'facade-plain' });
  const blobGroup = blobs.build({ cast: true, name: 'facade-blobs' });
  group.add(b.build({ cast: true, name: 'facade' }), plainGroup, blobGroup, labels, door.glass, ...leaves);
  group.position.set(site.placement.x, 0, site.placement.z);
  group.rotation.y = site.placement.flip ? Math.PI : 0;
  group.updateMatrixWorld(true);
  let detailed = false;
  return {
    id: site.id,
    group,
    door,
    setDoor(open) {
      for (const leaf of leaves) leaf.rotation.y = leaf.userData.side * open * 1.45;
    },
    addDetails(kit) {
      if (detailed || !details.length) return;
      detailed = true;
      // 부품을 자리에 구워 재질별로 한 메시로 합친다. UV 는 벽과 같이 m 단위로 다시 입힌다.
      const batch = new Batcher();
      try {
        for (const detail of details) {
          const placed = kit.part(detail.model, 'stone').clone().applyMatrix4(detailMatrix(detail));
          if (detail.grain) batch.add(detail.material, grainUp(placed.index ? placed.toNonIndexed() : placed), false);
          else batch.add(detail.material, placed);
        }
      } catch (error) {
        console.warn(`${site.id} 외관의 부품을 얹지 못해 기본 모습으로 보입니다.`, error);
        return;
      }
      const built = batch.build({ cast: true, name: 'facade-details' });
      built.updateMatrixWorld(true);
      group.add(built);
      plainGroup.visible = false;
    },
    beds: beds.map(({ x, y, z, r }) => {
      const [wx, wz] = placePoint(site.placement, x, z);
      return { x: wx, y, z: wz, r };
    }),
    setPlanted(planted) {
      blobGroup.visible = !planted;
    },
  };
}
