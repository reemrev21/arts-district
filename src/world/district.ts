// 박물관 거리: 땅과 길, 광장, 나무·가로등·의자·안내판, 둘레의 건물, 하늘을 만든다.
// 낮(밝게)과 해질녘(어둡게) 두 가지 모습이 있다.
import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Shape,
  SphereGeometry,
  Texture,
  Vector3,
} from 'three';
import { MUSEUMS, type DistrictId } from '../data/museums';
import type { Theme } from '../ui/theme';
import { BOUNDS, PAVE, POOL, REACH, ROAD, type DistrictPlan } from './districtPlan';
import { MUSEUM_TINT, drawEmblem } from './emblem';
import { loadFacadeKit } from './facadeKit';
import { buildFacade, type Doorway, type Facade } from './facades';
import { Batcher, FONTS, disposeGroup, faceAlong, mat, raisedText, textPlane, worldUV } from './kit';
import type { Quality } from './lighting';
import { PASSAGE, setGateBox } from './passagePlan';
import { loadStreetKit, type StreetKit } from './streetKit';
import { buildTowers } from './towers';
import { tuftSpots } from './tufts';
import { placeRect, seeded, type Environment } from './types';
import { t } from '../i18n/lang';
import { ART_STREET_LABEL } from '../i18n/words';

const ENV: Record<Theme, Environment> = {
  light: {
    indoor: false,
    background: 0xc6d6e4,
    fog: 0xc6d6e4,
    fogNear: 110,
    fogFar: 460,
    hemiSky: 0xdce9f6,
    hemiGround: 0x8f8877,
    hemi: 1.15,
    sun: 0xfff0da,
    sunIntensity: 2.7,
    // 해 방향은 scripts/blender/sky.py 의 SUN 과 같아야 한다 (하늘 그림의 해 자리).
    sunDir: [-0.5, 0.78, 0.48],
    exposure: 0.92,
    bloom: 0.08,
    spot: 0xffffff,
  },
  dark: {
    indoor: false,
    background: 0x2b3048,
    fog: 0x2b3048,
    fogNear: 70,
    fogFar: 340,
    hemiSky: 0x6c7fa8,
    hemiGround: 0x35302b,
    hemi: 0.5,
    sun: 0xffb48a,
    sunIntensity: 0.75,
    sunDir: [-0.82, 0.3, 0.42],
    exposure: 0.98,
    bloom: 0.5,
    spot: 0xffe9cc,
  },
};
export const districtEnvironment = (theme: Theme): Environment => ENV[theme];

export interface DistrictView {
  group: Group;
  setTheme(theme: Theme): void;
  /** 박물관 문: 0(닫힘) – 1(열림) */
  setDoor(id: DistrictId, open: number): void;
  /** 박물관 문틀의 유리판과 건물이 놓인 자리 */
  doorway(id: DistrictId): { door: Doorway; matrix: Matrix4; window: Material };
  /** 낮은 품질에서는 가벼운 나무를 세우고 풀 포기를 뿌리지 않는다. */
  setQuality(quality: Quality): void;
  /** 받아 온 하늘 그림을 하늘 돔에 입힌다 (지금 화면 모드의 것을 바로 쓴다). 그림은 넘긴 쪽이 치운다. */
  setSky(dome: Record<Theme, Texture>): void;
  /** 예술의 거리로 가는 통로의 철문을 열거나 닫는다 (모양과 충돌을 함께 바꾼다). 처음에는 닫혀 있다 */
  setGate(open: boolean): void;
  dispose(): void;
}

const lbox = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) =>
  new BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
const yawOf = (face: [number, number]) => Math.atan2(face[0], face[1]);

function skyTexture(stops: [number, string][]): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  for (const [at, color] of stops) g.addColorStop(at, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 512);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}

function poolTexture(): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new CanvasTexture(canvas);
}

/** 안내판에 붙는 지구 지도. here 는 이 안내판이 선 자리. */
function mapTexture(plan: DistrictPlan, here: [number, number]): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 1120;
  canvas.height = 770;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#12151a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const scale = 3.6;
  const ox = 40;
  const oy = 120;
  const px = (x: number) => ox + (x - BOUNDS[0]) * scale;
  const pz = (z: number) => oy + (z - BOUNDS[1]) * scale;
  const rect = (r: readonly number[], fill: string) => {
    ctx.fillStyle = fill;
    ctx.fillRect(px(r[0]), pz(r[1]), (r[2] - r[0]) * scale, (r[3] - r[1]) * scale);
  };
  ctx.font = `600 30px ${FONTS.sans}`;
  ctx.fillStyle = '#f2efe8';
  (ctx as unknown as { letterSpacing: string }).letterSpacing = '8px';
  ctx.fillText('MUSEUM DISTRICT', ox, 62);
  (ctx as unknown as { letterSpacing: string }).letterSpacing = '0px';
  ctx.font = `400 20px ${FONTS.sans}`;
  ctx.fillStyle = 'rgba(242,239,232,0.6)';
  ctx.fillText(t('박물관 다섯 곳이 모인 거리', 'A street of five museums'), ox, 94);
  rect(BOUNDS, '#1d2127');
  for (const zone of plan.zones) {
    if (zone.surface === 'grass') rect(clip(zone.rect), '#27382a');
    if (zone.surface === 'plaza') rect(zone.rect, '#2b3038');
    if (zone.surface === 'water') rect(zone.rect, '#2f5870');
    if (zone.surface === 'asphalt') rect(clip(zone.rect), '#0b0c0f');
  }
  plan.sites.forEach((site, index) => {
    const tint = MUSEUM_TINT[site.id];
    for (const r of site.footprint) rect(placeRect(site.placement, r), tint);
    const museum = MUSEUMS.find((one) => one.id === site.id)!;
    const bounds = site.footprint.map((r) => placeRect(site.placement, r));
    const cx = (Math.min(...bounds.map((r) => r[0])) + Math.max(...bounds.map((r) => r[2]))) / 2;
    const cz = (Math.min(...bounds.map((r) => r[1])) + Math.max(...bounds.map((r) => r[3]))) / 2;
    ctx.fillStyle = '#12151a';
    ctx.font = `700 26px ${FONTS.sans}`;
    ctx.textAlign = 'center';
    ctx.fillText(museum.no, px(cx), pz(cz) + 9);
    ctx.textAlign = 'left';
    const y = 190 + index * 96;
    ctx.fillStyle = tint;
    ctx.fillRect(760, y - 24, 6, 58);
    ctx.font = `700 26px ${FONTS.sans}`;
    ctx.fillStyle = '#f2efe8';
    ctx.fillText(`${museum.no}  ${museum.name}`, 784, y);
    ctx.font = `400 20px ${FONTS.sans}`;
    ctx.fillStyle = 'rgba(242,239,232,0.62)';
    ctx.fillText(museum.title, 784, y + 30);
  });
  // 차도 동쪽 끝: 입구 건물 너머가 예술의 거리다.
  ctx.font = `600 20px ${FONTS.sans}`;
  ctx.fillStyle = '#f0cf96';
  ctx.textAlign = 'right';
  ctx.fillText(`${ART_STREET_LABEL} →`, px(BOUNDS[2]) - 10, pz((PASSAGE.z0 + PASSAGE.z1) / 2) + 7);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ff5a4d';
  ctx.beginPath();
  ctx.arc(px(here[0]), pz(here[1]), 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.font = `600 18px ${FONTS.sans}`;
  ctx.fillStyle = '#ff8d82';
  ctx.fillText(t('현재 위치', 'You are here'), px(here[0]) + 14, pz(here[1]) + 6);
  ctx.fillStyle = 'rgba(242,239,232,0.55)';
  ctx.font = `400 18px ${FONTS.sans}`;
  ctx.fillText(t('가까이에서 누르면 큰 지도가 열립니다', 'Press up close to open the full map'), 760, 706);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
const clip = (r: readonly number[]): number[] => [Math.max(r[0], BOUNDS[0]), Math.max(r[1], BOUNDS[1]), Math.min(r[2], BOUNDS[2]), Math.min(r[3], BOUNDS[3])];

export function buildDistrict(plan: DistrictPlan): DistrictView {
  const group = new Group();
  group.name = 'district';
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(thing: T): T => {
    owned.push(thing);
    return thing;
  };

  // 테마에 따라 바뀌는 재질
  const windowMat = own(new MeshStandardMaterial({ color: 0x27323e, roughness: 0.12, metalness: 0.55, emissive: 0xffd6a0, emissiveIntensity: 0 }));
  const paperMat = own(new MeshStandardMaterial({ color: 0xf0e6d0, roughness: 0.95, emissive: 0xffc47f, emissiveIntensity: 0 }));
  const lampMat = own(new MeshBasicMaterial({ color: 0xe8e4da }));

  const b = new Batcher();
  const flat = new Batcher();

  // ── 땅 ──
  const SURFACE: Record<string, Material> = {
    pavers: mat('pavers', 0xb9b3a8, { roughness: 0.95, bump: 0.5 }),
    plaza: mat('stone', 0xcfc8ba, { roughness: 0.9, bump: 0.4 }),
    asphalt: mat('asphalt', 0x4a4c50, { roughness: 0.95, bump: 0.8 }),
    grass: mat('grass', 0x6c8f4a, { roughness: 1, bump: 0.9 }),
    water: mat(null, 0x24475c, { roughness: 0.06, metalness: 0.75, opacity: 0.86 }),
  };
  const curb = mat('concrete', 0xa7a39b, { roughness: 0.9 });
  const metal = mat('metal', 0x2b2e33, { roughness: 0.5, metalness: 0.7, bump: 0.2 });
  const wood = mat('wood', 0x8a6238, { roughness: 0.7 });
  for (const zone of plan.zones) flat.floor(SURFACE[zone.surface], zone.rect[0], zone.rect[1], zone.rect[2], zone.rect[3], zone.y);
  // 연석
  flat.box(curb, -REACH, 0, ROAD[1] - 0.3, REACH, PAVE + 0.02, ROAD[1]);
  flat.box(curb, -REACH, 0, ROAD[3], REACH, PAVE + 0.02, ROAD[3] + 0.3);
  for (const [x0, z0, x1, z1] of plan.lawns) {
    flat.box(curb, x0, PAVE, z0, x1, PAVE + 0.1, z0 + 0.18);
    flat.box(curb, x0, PAVE, z1 - 0.18, x1, PAVE + 0.1, z1);
    flat.box(curb, x0, PAVE, z0, x0 + 0.18, PAVE + 0.1, z1);
    flat.box(curb, x1 - 0.18, PAVE, z0, x1, PAVE + 0.1, z1);
  }
  // 차도 표시
  const paint = own(new MeshStandardMaterial({ color: 0xe6e3da, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  for (const cx of plan.crossings) for (let x = cx - 3; x < cx + 3; x += 1) flat.floor(paint, x + 0.2, ROAD[1] + 0.5, x + 0.8, ROAD[3] - 0.5, 0.012);
  const mid = (ROAD[1] + ROAD[3]) / 2;
  for (let x = -REACH + 2; x < REACH; x += 7) {
    if (plan.crossings.some((cx) => Math.abs(x + 1.5 - cx) < 6)) continue;
    // 통로 안은 돌바닥이라 차선을 긋지 않는다.
    if (x + 3 > PASSAGE.x0 - 2) continue;
    flat.floor(paint, x, mid - 0.07, x + 3, mid + 0.07, 0.012);
  }

  // ── 광장의 못 ──
  const rim = mat('stone', 0xbdb6a8, { roughness: 0.85 });
  const [px0, pz0, px1, pz1] = POOL;
  b.box(rim, px0, PAVE, pz0, px1, PAVE + 0.42, pz0 + 0.45);
  b.box(rim, px0, PAVE, pz1 - 0.45, px1, PAVE + 0.42, pz1);
  b.box(rim, px0, PAVE, pz0 + 0.45, px0 + 0.45, PAVE + 0.42, pz1 - 0.45);
  b.box(rim, px1 - 0.45, PAVE, pz0 + 0.45, px1, PAVE + 0.42, pz1 - 0.45);
  flat.floor(mat(null, 0x16242c, { roughness: 0.9 }), px0, pz0, px1, pz1, PAVE + 0.02);

  // ── 화단 ──
  const soil = mat('grass', 0x4f6b3a, { roughness: 1 });
  for (const [x0, z0, x1, z1] of plan.planters) {
    b.box(curb, x0, PAVE, z0, x1, PAVE + 0.55, z1);
    b.floor(soil, x0 + 0.12, z0 + 0.12, x1 - 0.12, z1 - 0.12, PAVE + 0.56);
  }

  // ── 안내판과 이름 기둥의 그림과 글자 (틀과 몸통은 buildProps 가 세운다) ──
  const labels = new Group();
  plan.signs.forEach((sign) => {
    const board = new Mesh(new PlaneGeometry(1.6, 1.1), own(new MeshBasicMaterial({ map: own(mapTexture(plan, [sign.x, sign.z])), toneMapped: false })));
    labels.add(faceAlong(board, sign.x + sign.face[0] * 0.06, PAVE + 1.4, sign.z + sign.face[1] * 0.06, sign.face));
  });
  // 간판의 금속은 분체 도장한 느낌으로, 가로등보다 덜 번쩍이고 조금 밝게 해 모서리와 테가 읽히게 한다.
  const slab = mat('metal', 0x454a52, { roughness: 0.6, metalness: 0.25, bump: 0.15 });
  const signMetal = mat('metal', 0x545a63, { roughness: 0.58, metalness: 0.3, bump: 0.2 });
  for (const totem of plan.totems) {
    const museum = MUSEUMS.find((one) => one.id === totem.id)!;
    const tint = MUSEUM_TINT[totem.id];
    const text = textPlane(
      [
        { text: museum.no, size: 0.2, weight: 500, tracking: 0.2, color: tint, gap: 0.1 },
        { text: museum.name, size: 0.21, weight: 700, tracking: 0.12, gap: 0.08 },
        { text: museum.title, size: 0.12, weight: 400, opacity: 0.75 },
      ],
      { width: 1.1, height: 1.5, color: '#f2efe8' },
    );
    labels.add(faceAlong(text, totem.x, PAVE + 1.45, totem.z + totem.face[1] * 0.15, totem.face));
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 192;
    drawEmblem(canvas.getContext('2d')!, totem.id, 192, tint);
    const emblemMap = own(new CanvasTexture(canvas));
    emblemMap.colorSpace = SRGBColorSpace;
    const emblem = new Mesh(new PlaneGeometry(0.62, 0.62), own(new MeshBasicMaterial({ map: emblemMap, transparent: true, depthWrite: false, toneMapped: false })));
    labels.add(faceAlong(emblem, totem.x, PAVE + 2.75, totem.z + totem.face[1] * 0.15, totem.face));
  }

  // ── 예술의 거리로 가는 입구: 차도 동쪽 끝을 막아 선 낡은 4층 건물과 그 밑의 아치 통로 ──
  // 간판의 글자는 장소 이름뿐이다(기관 이름·로고를 쓰지 않는다).
  const gateLeaves: Group[] = [];
  {
    const { x0, x1, z0, z1, height, swapX, building, buildingHeight: top } = PASSAGE;
    const [, bz0, , bz1] = building;
    const mid = (z0 + z1) / 2;
    const half = (z1 - z0) / 2;
    /** 아치가 시작하는 높이 */
    const spring = height - half;
    /** 돌로 쌓은 1층의 높이 */
    const base = height + 0.3;
    const stucco = mat('stucco', 0xd8c49c, { roughness: 0.95, bump: 0.4 });
    const ashlar = mat('ashlar', 0xb9ad97, { roughness: 0.9, bump: 0.5 });
    const trim = mat('stone', 0xcabfa9, { roughness: 0.85, bump: 0.3 });
    const slate = mat('roof', 0x4b4a50, { roughness: 0.8, bump: 0.4 });
    const shutter = mat('wood', 0x58705f, { roughness: 0.8 });
    const dark = mat(null, 0x08090c, { roughness: 1 });
    // 몸통: 통로 양옆과 그 위
    for (const [a, c] of [[bz0, z0], [z1, bz1]]) {
      b.box(ashlar, x0, 0, a, x1, base, c);
      b.box(stucco, x0, base, a, x1, top, c);
    }
    b.box(stucco, x0, base, z0, x1, top, z1);
    // 둥근 천장: 아치 위쪽을 채운 덩어리를 통로 길이만큼 민다.
    const spandrel = new Shape();
    spandrel.moveTo(-half, 0);
    spandrel.absarc(0, 0, half, Math.PI, 0, true);
    spandrel.lineTo(half, base - spring);
    spandrel.lineTo(-half, base - spring);
    spandrel.closePath();
    b.add(ashlar, new ExtrudeGeometry(spandrel, { depth: x1 - x0, bevelEnabled: false, curveSegments: 24 }).rotateY(Math.PI / 2).translate(x0, spring, mid));
    // 아치 둘레의 쐐기돌과 문설주
    const ring = 11;
    for (let i = 0; i < ring; i++) {
      const a = ((i + 0.5) / ring) * Math.PI;
      const key = i === (ring - 1) / 2;
      const long = key ? 0.95 : 0.62;
      const r = half + long / 2;
      b.add(trim, new BoxGeometry(key ? 0.44 : 0.3, long, (Math.PI * half) / ring + 0.06).rotateX(Math.PI / 2 - a).translate(x0 - (key ? 0.06 : 0.02), spring + Math.sin(a) * r, mid + Math.cos(a) * r));
    }
    for (const z of [z0 - 0.62, z1]) {
      b.box(trim, x0 - 0.17, 0, z, x0 + 0.13, spring, z + 0.62);
      b.box(trim, x0 - 0.24, spring - 0.22, z - 0.04, x0 + 0.13, spring, z + 0.66);
    }
    // 띠와 처마, 지붕
    b.box(trim, x0 - 0.14, base, bz0, x0, base + 0.26, bz1);
    b.box(trim, x0 - 0.3, top - 0.55, bz0 - 0.1, x1, top, bz1 + 0.1);
    b.box(slate, x0 - 0.35, top, bz0 - 0.2, x1 + 0.1, top + 0.3, bz1 + 0.2);
    b.box(slate, x0 + 1.2, top + 0.3, bz0 + 1.2, x1 - 1, top + 2.1, bz1 - 1.2);
    // 창: 세 층, 덧문을 열어 둔 모습
    const floor = (top - 0.55 - base) / 3;
    for (let level = 0; level < 3; level++) {
      const sill = base + level * floor + 0.95;
      for (let z = bz0 + 2; z < bz1 - 1; z += 3) {
        // 글자 판이 붙는 자리(통로 바로 위 첫 층)는 비운다.
        if (level === 0 && Math.abs(z + 0.6 - mid) < 3.2) continue;
        b.box(windowMat, x0 - 0.03, sill, z, x0 + 0.02, sill + 1.9, z + 1.2);
        b.box(trim, x0 - 0.12, sill - 0.14, z - 0.1, x0, sill, z + 1.3);
        b.box(trim, x0 - 0.1, sill + 1.9, z - 0.06, x0, sill + 2.04, z + 1.26);
        for (const side of [z - 0.62, z + 1.22]) b.box(shutter, x0 - 0.07, sill, side, x0, sill + 1.9, side + 0.6);
      }
    }
    // 통로 바닥과 막힌 끝 (면 너머의 모습은 예술의 거리를 받은 뒤에 보인다)
    flat.floor(SURFACE.pavers, x0 - 0.6, z0, x1, z1, 0.03);
    b.box(dark, x1 - 0.1, 0, z0, x1, height, z1);
    // 벽등: 아치 양옆과 통로 안. 해질녘에 켜진다.
    for (const z of [z0 - 1.5, z1 + 1.5]) {
      b.box(metal, x0 - 0.5, 3.52, z - 0.03, x0, 3.58, z + 0.03);
      b.box(metal, x0 - 0.62, 3.0, z - 0.15, x0 - 0.32, 3.06, z + 0.15);
      b.box(metal, x0 - 0.64, 3.44, z - 0.17, x0 - 0.3, 3.52, z + 0.17);
      b.box(lampMat, x0 - 0.58, 3.06, z - 0.11, x0 - 0.36, 3.44, z + 0.11);
    }
    b.box(metal, x0 + 3 - 0.02, height - 0.75, mid - 0.02, x0 + 3 + 0.02, height - 0.05, mid + 0.02);
    b.box(lampMat, x0 + 3 - 0.14, height - 1.15, mid - 0.14, x0 + 3 + 0.14, height - 0.75, mid + 0.14);
    // 글자: 아치 위의 짙은 판에 금빛 글자 (낮에도 해질녘에도 읽힌다)
    const board = mat(null, 0x1d2622, { roughness: 0.7 });
    b.box(trim, x0 - 0.09, base + 0.86, mid - 3.5, x0, base + 2.24, mid + 3.5);
    b.box(board, x0 - 0.12, base + 0.95, mid - 3.41, x0, base + 2.15, mid + 3.41);
    const title = raisedText([{ text: ART_STREET_LABEL, size: 0.62, weight: 600, tracking: 0.22, font: 'serif' }], { width: 6, height: 1, color: '#ecd9a4', depth: 0.04 });
    labels.add(faceAlong(title, x0 - 0.125, base + 1.55, mid, [-1, 0]));
    // 철문: 살로 된 두 짝이 설주에 달려 바깥쪽(서쪽)으로 열리고, 그 위 부채꼴 살은 붙박이다.
    const leafTop = 2.3;
    const gx = swapX - 0.2;
    for (const sign of [-1, 1]) {
      const leaf = new Batcher();
      // 짝의 좌표: 경첩이 원점, 문 폭이 +z·sign 쪽
      for (let i = 0; i <= 12; i++) {
        const d = 0.06 + (i / 12) * (half - 0.12);
        leaf.box(metal, -0.014, 0.08, sign * d - 0.014, 0.014, leafTop + (i % 2 ? 0 : 0.14), sign * d + 0.014);
      }
      for (const y of [0.1, 0.42, leafTop - 0.3, leafTop - 0.04]) leaf.box(metal, -0.02, y, 0, 0.02, y + 0.05, sign * (half - 0.03));
      leaf.box(metal, -0.03, 0, sign * 0.005, 0.03, leafTop + 0.04, sign * 0.07);
      const hung = leaf.build({ cast: true, name: 'gate-leaf' });
      // Batcher 는 제자리에 놓인 도형을 묶으므로 묶음을 통째로 옮기려면 행렬을 다시 쓰게 한다.
      const pivot = new Group();
      pivot.add(hung);
      pivot.position.set(gx, 0, sign < 0 ? z1 - 0.02 : z0 + 0.02);
      pivot.userData.sign = sign;
      gateLeaves.push(pivot);
    }
    b.box(metal, gx - 0.03, leafTop + 0.05, z0, gx + 0.03, leafTop + 0.12, z1);
    for (let i = 1; i < 10; i++) {
      const a = (i / 10) * Math.PI;
      // 가운데에서 아치까지 뻗는 살: 가로대 높이에서 시작한다.
      const reach = Math.hypot(Math.cos(a) * half, spring + Math.sin(a) * half - leafTop - 0.12) - 0.04;
      const tilt = Math.atan2(Math.cos(a) * half, spring + Math.sin(a) * half - leafTop - 0.12);
      b.add(metal, new BoxGeometry(0.028, reach, 0.028).translate(0, reach / 2, 0).rotateX(tilt).translate(gx, leafTop + 0.12, mid));
    }
  }

  // ── 나무·관목·의자·가로등 ──
  // 처음에는 코드로 만든 단순한 모양으로 세우고, Blender 로 만든 모델(kit)이 받아지면 그것으로 바꿔 세운다.
  type Inst = { p: [number, number, number]; s: [number, number, number]; c?: Color };
  const instanced = (geo: BufferGeometry, material: Material, list: Inst[], cast = true) => {
    const mesh = new InstancedMesh(geo, material, list.length);
    const m = new Matrix4();
    const q = new Quaternion();
    list.forEach((one, i) => {
      q.setFromAxisAngle(new Vector3(0, 1, 0), i * 1.7);
      m.compose(new Vector3(...one.p), q, new Vector3(...one.s));
      mesh.setMatrixAt(i, m);
      if (one.c) mesh.setColorAt(i, one.c);
    });
    mesh.castShadow = cast;
    mesh.receiveShadow = cast;
    mesh.frustumCulled = false;
    return mesh;
  };
  const trunkMat = own(new MeshStandardMaterial({ color: 0x5b4636, roughness: 1 }));
  const leafMat = own(new MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }));
  const shrubMat = mat(null, 0x587a3c, { roughness: 1 });
  const shrubCore = mat(null, 0x2c4420, { roughness: 1 });
  const buildProps = (kit: StreetKit | null): Group => {
    const rand = seeded(4242);
    const root = new Group();
    root.name = 'props';
    const pb = new Batcher();
    /** 모델의 한 부분을 제 자리 기준 UV 로 준비해 둔다 (돌려 놓아도 나뭇결이 널 방향을 따라간다) */
    const local = new Map<string, BufferGeometry>();
    const part = (model: string, material: string) => {
      const key = `${model}/${material}`;
      let found = local.get(key);
      if (!found) local.set(key, (found = worldUV(kit!.part(model, material).clone())));
      return found;
    };

    // 화단의 관목
    const shrubs: Inst[] = [];
    for (const [x0, z0, x1, z1] of plan.planters) {
      if (x1 - x0 > 3) continue;
      const long = Math.max(x1 - x0, z1 - z0);
      const alongX = x1 - x0 > z1 - z0;
      for (let at = 0.6; at < long - 0.3; at += 0.85) {
        const r = 0.42 + rand() * 0.2;
        const x = alongX ? x0 + at : (x0 + x1) / 2;
        const z = alongX ? (z0 + z1) / 2 : z0 + at;
        if (kit) shrubs.push({ p: [x, PAVE + 0.55, z], s: [r * 1.3, r * 1.3, r * 1.3], c: new Color().setHSL(0.22 + rand() * 0.1, 0.3, 0.78 + rand() * 0.14) });
        else pb.add(shrubMat, new IcosahedronGeometry(r, 1).scale(1.1, 0.85, 1.1).translate(x, PAVE + 0.55 + r * 0.6, z));
      }
    }
    // 박물관 옥상 화단의 관목 (거리 모델을 받은 뒤에만: 그 전에는 건물이 둥근 덩어리를 보여 준다)
    if (kit) {
      for (const facade of facades.values()) {
        for (const bed of facade.beds) {
          const size = bed.r * 1.7;
          shrubs.push({ p: [bed.x, bed.y, bed.z], s: [size, size, size], c: new Color().setHSL(0.22 + rand() * 0.1, 0.3, 0.78 + rand() * 0.14) });
        }
        facade.setPlanted(true);
      }
    }
    if (kit) root.add(instanced(kit.part('shrub', 'leaves'), kit.leafMat, shrubs), instanced(kit.part('shrub', 'shrub_core'), shrubCore, shrubs));

    // 의자
    for (const bench of plan.benches) {
      const yaw = yawOf(bench.face);
      const put = (material: Material, g: BufferGeometry, remap = true) => pb.add(material, g.rotateY(yaw).translate(bench.x, PAVE, bench.z), remap);
      if (kit) {
        put(wood, part('bench', 'wood').clone(), false);
        put(metal, part('bench', 'metal').clone(), false);
        continue;
      }
      put(wood, lbox(-0.95, 0.4, -0.2, 0.95, 0.47, 0.24));
      put(wood, lbox(-0.95, 0.58, -0.27, 0.95, 0.9, -0.21));
      for (const x of [-0.78, 0.78]) {
        put(metal, lbox(x - 0.03, 0, -0.2, x + 0.03, 0.4, 0.2));
        put(metal, lbox(x - 0.03, 0.4, -0.27, x + 0.03, 0.9, -0.2));
      }
    }

    // 지도 안내판의 틀
    for (const sign of plan.signs) {
      const yaw = yawOf(sign.face);
      const put = (material: Material, g: BufferGeometry, remap = true) => pb.add(material, g.rotateY(yaw).translate(sign.x, PAVE, sign.z), remap);
      if (kit) {
        put(signMetal, part('map_sign', 'metal').clone(), false);
        put(lampMat, part('map_sign', 'glow').clone(), false);
        continue;
      }
      put(metal, lbox(-0.86, 0.75, -0.05, 0.86, 2.05, 0.05));
      for (const x of [-0.7, 0.7]) put(metal, lbox(x - 0.04, 0, -0.04, x + 0.04, 0.75, 0.04));
    }

    // 박물관 이름 기둥의 몸통
    for (const totem of plan.totems) {
      if (kit) {
        const yaw = yawOf(totem.face);
        const put = (material: Material, model: string) => pb.add(material, part('totem', model).clone().rotateY(yaw).translate(totem.x, PAVE, totem.z), false);
        put(slab, 'metal');
        put(curb, 'stone');
        put(lampMat, 'glow');
        continue;
      }
      pb.box(slab, totem.x - 0.6, PAVE, totem.z - 0.14, totem.x + 0.6, PAVE + 3.4, totem.z + 0.14);
      pb.box(lampMat, totem.x - 0.6, PAVE + 3.4, totem.z - 0.14, totem.x + 0.6, PAVE + 3.43, totem.z + 0.14);
    }

    // 가로등
    for (const [x, z] of plan.lamps) {
      if (kit) {
        pb.add(metal, part('lamp', 'metal').clone().translate(x, PAVE, z), false);
        pb.add(lampMat, part('lamp', 'glow').clone().translate(x, PAVE, z), false);
        continue;
      }
      pb.cylinder(metal, x, PAVE, z, 0.075, 4.5, 8, 0.05);
      pb.cylinder(metal, x, PAVE, z, 0.16, 0.25, 8);
      pb.cylinder(metal, x, PAVE + 4.5, z, 0.46, 0.07, 14);
      pb.cylinder(lampMat, x, PAVE + 4.42, z, 0.34, 0.08, 14);
    }
    for (const g of local.values()) g.dispose();
    root.add(pb.build({ cast: true, name: 'furniture' }));

    // 나무
    if (kit) {
      const lists = new Map<string, Inst[]>();
      plan.trees.forEach((tree, index) => {
        const model = tree.kind === 'pine' ? 'tree_pine' : tree.kind === 'tall' ? 'tree_tall' : index % 2 ? 'tree_round_b' : 'tree_round_a';
        const s = tree.scale;
        const tone = new Color().setHSL(0.2 + rand() * 0.12, 0.28, 0.8 + rand() * 0.14);
        const list = lists.get(model) ?? [];
        list.push({ p: [tree.x, PAVE, tree.z], s: [s, s * (0.94 + rand() * 0.14), s], c: tone });
        lists.set(model, list);
      });
      for (const [model, list] of lists) {
        root.add(instanced(kit.part(model, 'bark'), kit.barkMat, list.map(({ p, s }) => ({ p, s }))), instanced(kit.part(model, 'leaves'), kit.leafMat, list));
      }
      // 풀 포기: 잔디밭이 포장과 만나는 선과 나무 밑동을 가린다.
      if (!lite) {
        const tufts = tuftSpots(plan.lawns, plan.trees, rand).map<Inst>(({ x, z, s }) => ({
          p: [x, PAVE, z],
          s: [s, s * (0.8 + rand() * 0.5), s],
          c: new Color().setHSL(0.27 + rand() * 0.06, 0.42 + rand() * 0.12, 0.17 + rand() * 0.08),
        }));
        root.add(instanced(kit.part('tuft', 'blade'), kit.bladeMat, tufts, false));
      }
    } else {
      const trunks: Inst[] = [];
      const blobs: Inst[] = [];
      const cones: Inst[] = [];
      for (const tree of plan.trees) {
        const s = tree.scale;
        const tone = new Color().setHSL(0.24 + rand() * 0.07, 0.34 + rand() * 0.12, 0.27 + rand() * 0.08);
        if (tree.kind === 'pine') {
          trunks.push({ p: [tree.x, PAVE, tree.z], s: [0.16 * s, 1.6 * s, 0.16 * s] });
          const dark = tone.clone().offsetHSL(0.04, 0, -0.07);
          cones.push({ p: [tree.x, PAVE + 1.2 * s, tree.z], s: [2 * s, 3.4 * s, 2 * s], c: dark });
          cones.push({ p: [tree.x, PAVE + 3.3 * s, tree.z], s: [1.45 * s, 3 * s, 1.45 * s], c: dark });
        } else if (tree.kind === 'tall') {
          trunks.push({ p: [tree.x, PAVE, tree.z], s: [0.2 * s, 3.2 * s, 0.2 * s] });
          blobs.push({ p: [tree.x, PAVE + 6 * s, tree.z], s: [1.7 * s, 3.5 * s, 1.7 * s], c: tone });
        } else {
          trunks.push({ p: [tree.x, PAVE, tree.z], s: [0.22 * s, 3 * s, 0.22 * s] });
          blobs.push({ p: [tree.x, PAVE + 4.3 * s, tree.z], s: [2.3 * s, 1.9 * s, 2.3 * s], c: tone });
          blobs.push({ p: [tree.x + 1.1 * s, PAVE + 3.7 * s, tree.z + 0.5 * s], s: [1.5 * s, 1.25 * s, 1.5 * s], c: tone.clone().offsetHSL(0, 0, -0.03) });
          blobs.push({ p: [tree.x - 0.9 * s, PAVE + 3.9 * s, tree.z - 0.7 * s], s: [1.6 * s, 1.3 * s, 1.6 * s], c: tone.clone().offsetHSL(0, 0, 0.03) });
        }
      }
      root.add(
        instanced(new CylinderGeometry(0.7, 1, 1, 7).translate(0, 0.5, 0), trunkMat, trunks),
        instanced(new IcosahedronGeometry(1, 1), leafMat, blobs),
        instanced(new ConeGeometry(1, 1, 9).translate(0, 0.5, 0), leafMat, cones),
      );
    }
    root.updateMatrixWorld(true);
    return root;
  };
  let props = buildProps(null);
  let kit: StreetKit | null = null;
  let lite = false;
  let disposed = false;
  const rebuildProps = () => {
    const next = buildProps(kit);
    group.remove(props);
    disposeGroup(props);
    props = next;
    group.add(props);
  };
  loadStreetKit().then(
    (loaded) => {
      if (disposed) return loaded.dispose();
      kit = loaded;
      loaded.setLite(lite);
      rebuildProps();
    },
    (error) => console.warn('거리 모델을 받지 못해 단순한 모양으로 보입니다.', error),
  );

  // ── 해질녘의 가로등 불빛 ──
  const poolMat = own(new MeshBasicMaterial({ map: own(poolTexture()), color: 0xffc27a, transparent: true, opacity: 0.42, depthWrite: false, blending: AdditiveBlending }));
  const night = instanced(
    new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    poolMat,
    [
      ...plan.lamps.map(([x, z]) => ({ p: [x, (z > ROAD[1] && z < ROAD[3] ? 0 : PAVE) + 0.03, z] as [number, number, number], s: [11, 1, 11] as [number, number, number] })),
      // 통로 입구의 벽등
      ...[PASSAGE.z0 - 1.5, PASSAGE.z1 + 1.5].map((z) => ({ p: [PASSAGE.x0 - 1.4, 0.04, z] as [number, number, number], s: [6, 1, 6] as [number, number, number] })),
    ],
    false,
  );
  night.renderOrder = 2;

  // ── 둘레의 건물 ──
  const towers = own(buildTowers(plan.towers, lite ? 'low' : 'medium'));

  // ── 하늘 ──
  const skies: Record<Theme, Texture> = {
    light: own(skyTexture([[0, '#5f8fc6'], [0.3, '#9dbde0'], [0.5, '#c6d6e4'], [1, '#c6d6e4']])),
    dark: own(skyTexture([[0, '#0f1730'], [0.28, '#263055'], [0.42, '#6a5a78'], [0.485, '#e39a6c'], [0.505, '#2b3048'], [1, '#2b3048']])),
  };
  const skyMat = own(new MeshBasicMaterial({ map: skies.light, side: BackSide, fog: false, depthWrite: false }));
  const sky = new Mesh(new SphereGeometry(520, 48, 24), skyMat);
  let domes: Record<Theme, Texture> = skies;
  let current: Theme = 'light';
  sky.renderOrder = -1;
  sky.frustumCulled = false;

  // ── 박물관 ──
  const facades = new Map<DistrictId, Facade>();
  for (const site of plan.sites) {
    const facade = buildFacade(site, { window: windowMat, paper: paperMat, lamp: lampMat });
    facades.set(site.id, facade);
    group.add(facade.group);
  }
  // 외관 부품은 받아지면 얹는다. 받지 못하면 민 덩어리 그대로 보인다.
  loadFacadeKit().then(
    (parts) => {
      if (!disposed) for (const facade of facades.values()) facade.addDetails(parts);
      // 부품은 건물마다 구워 넣었으므로 원본은 바로 버린다.
      parts.dispose();
    },
    (error) => console.warn('외관 부품을 받지 못해 기본 모습으로 보입니다.', error),
  );

  group.add(flat.build({ cast: false, name: 'ground' }), b.build({ cast: true, name: 'street' }), towers.group, props, night, labels, sky, ...gateLeaves);

  // 철문은 0.9초에 걸쳐 열리고 닫힌다. 충돌은 바로 바뀐다.
  let gateOpen = 0;
  let gateWant = 0;
  let gateFrame = 0;
  let gateAt = 0;
  const swingGate = (now: number) => {
    const step = Math.min(0.1, (now - gateAt) / 1000) / 0.9;
    gateAt = now;
    gateOpen = gateWant > gateOpen ? Math.min(gateWant, gateOpen + step) : Math.max(gateWant, gateOpen - step);
    const k = gateOpen * gateOpen * (3 - 2 * gateOpen);
    // 안쪽(동쪽, +x)으로 벽에 붙을 때까지 돈다.
    // 바깥(서쪽, 박물관 지구 쪽)으로 열린다. 안쪽으로 열리면 장소가 바뀌는 면에 걸친다.
    for (const leaf of gateLeaves) leaf.rotation.y = -leaf.userData.sign * k * (Math.PI / 2 - 0.04);
    gateFrame = gateOpen === gateWant ? 0 : requestAnimationFrame(swingGate);
  };
  group.updateMatrixWorld(true);

  return {
    group,
    setQuality(quality) {
      towers.setQuality(quality);
      const next = quality === 'low';
      if (next === lite) return;
      lite = next;
      if (!kit) return;
      kit.setLite(lite);
      rebuildProps();
    },
    setTheme(theme) {
      const dusk = theme === 'dark';
      windowMat.emissiveIntensity = dusk ? 0.9 : 0;
      paperMat.emissiveIntensity = dusk ? 0.75 : 0;
      lampMat.color.set(dusk ? 0xffe6bd : 0xe8e4da);
      towers.setDusk(dusk);
      night.visible = dusk;
      current = theme;
      skyMat.map = domes[theme];
      skyMat.needsUpdate = true;
    },
    setSky(dome) {
      domes = dome;
      skyMat.map = domes[current];
      skyMat.needsUpdate = true;
    },
    setGate(open) {
      setGateBox(plan.passage.gate, open);
      gateWant = open ? 1 : 0;
      if (gateFrame || disposed) return;
      gateAt = performance.now();
      gateFrame = requestAnimationFrame(swingGate);
    },
    setDoor(id, open) {
      facades.get(id)?.setDoor(open);
    },
    doorway(id) {
      const facade = facades.get(id)!;
      return { door: facade.door, matrix: facade.group.matrixWorld, window: windowMat };
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(gateFrame);
      kit?.dispose();
      disposeGroup(group);
      for (const thing of owned) thing.dispose();
    },
  };
}
