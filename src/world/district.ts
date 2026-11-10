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
  RepeatWrapping,
  SRGBColorSpace,
  SphereGeometry,
  Texture,
  Vector3,
} from 'three';
import { MUSEUMS, type MuseumId } from '../data/museums';
import type { Theme } from '../ui/theme';
import { BOUNDS, PAVE, POOL, REACH, ROAD, type DistrictPlan } from './districtPlan';
import { MUSEUM_TINT, drawEmblem } from './emblem';
import { buildFacade, type Facade } from './facades';
import { Batcher, FONTS, disposeGroup, faceAlong, mat, textPlane } from './kit';
import { placeRect, seeded, type Environment } from './types';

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
  setDoor(id: MuseumId, open: number): void;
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

/** 둘레 건물의 벽: 한 장이 24 m (창 8칸 × 8층). lit 은 해질녘에 켜지는 창. */
function towerTextures(): { wall: Texture; lit: Texture } {
  const rand = seeded(7);
  const make = (draw: (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => void, base: string) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 512, 512);
    for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) draw(ctx, col * 64 + 14, row * 64 + 14, 36, 40);
    const map = new CanvasTexture(canvas);
    map.wrapS = map.wrapT = RepeatWrapping;
    map.repeat.setScalar(1 / 24);
    map.colorSpace = SRGBColorSpace;
    return map;
  };
  const wall = make((ctx, x, y, w, h) => {
    ctx.fillStyle = 'rgb(74,84,96)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x, y, w, 3);
  }, 'rgb(226,224,218)');
  const lit = make((ctx, x, y, w, h) => {
    if (rand() > 0.38) return;
    const warm = 200 + Math.round(rand() * 55);
    ctx.fillStyle = `rgb(${warm},${Math.round(warm * 0.78)},${Math.round(warm * 0.5)})`;
    ctx.fillRect(x, y, w, h);
  }, '#000');
  return { wall, lit };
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
  ctx.fillText('박물관 다섯 곳이 모인 거리', ox, 94);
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
  ctx.fillStyle = '#ff5a4d';
  ctx.beginPath();
  ctx.arc(px(here[0]), pz(here[1]), 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.font = `600 18px ${FONTS.sans}`;
  ctx.fillStyle = '#ff8d82';
  ctx.fillText('현재 위치', px(here[0]) + 14, pz(here[1]) + 6);
  ctx.fillStyle = 'rgba(242,239,232,0.55)';
  ctx.font = `400 18px ${FONTS.sans}`;
  ctx.fillText('가까이에서 누르면 큰 지도가 열립니다', 760, 706);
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
  const rand = seeded(4242);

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
  const shrubs: BufferGeometry[] = [];
  for (const [x0, z0, x1, z1] of plan.planters) {
    b.box(curb, x0, PAVE, z0, x1, PAVE + 0.55, z1);
    b.floor(soil, x0 + 0.12, z0 + 0.12, x1 - 0.12, z1 - 0.12, PAVE + 0.56);
    if (x1 - x0 > 3) continue;
    const long = Math.max(x1 - x0, z1 - z0);
    const alongX = x1 - x0 > z1 - z0;
    for (let at = 0.6; at < long - 0.3; at += 0.85) {
      const r = 0.42 + rand() * 0.2;
      const x = alongX ? x0 + at : (x0 + x1) / 2;
      const z = alongX ? (z0 + z1) / 2 : z0 + at;
      shrubs.push(new IcosahedronGeometry(r, 1).scale(1.1, 0.85, 1.1).translate(x, PAVE + 0.55 + r * 0.6, z));
    }
  }
  const shrubMat = mat(null, 0x587a3c, { roughness: 1 });
  for (const g of shrubs) b.add(shrubMat, g);

  // ── 의자 ──
  for (const bench of plan.benches) {
    const yaw = yawOf(bench.face);
    const put = (material: Material, g: BufferGeometry) => b.add(material, g.rotateY(yaw).translate(bench.x, PAVE, bench.z));
    put(wood, lbox(-0.95, 0.4, -0.2, 0.95, 0.47, 0.24));
    put(wood, lbox(-0.95, 0.58, -0.27, 0.95, 0.9, -0.21));
    for (const x of [-0.78, 0.78]) {
      put(metal, lbox(x - 0.03, 0, -0.2, x + 0.03, 0.4, 0.2));
      put(metal, lbox(x - 0.03, 0.4, -0.27, x + 0.03, 0.9, -0.2));
    }
  }

  // ── 가로등 ──
  for (const [x, z] of plan.lamps) {
    b.cylinder(metal, x, PAVE, z, 0.075, 4.5, 8, 0.05);
    b.cylinder(metal, x, PAVE, z, 0.16, 0.25, 8);
    b.cylinder(metal, x, PAVE + 4.5, z, 0.46, 0.07, 14);
    b.cylinder(lampMat, x, PAVE + 4.42, z, 0.34, 0.08, 14);
  }

  // ── 안내판과 이름 기둥 ──
  const labels = new Group();
  plan.signs.forEach((sign) => {
    const yaw = yawOf(sign.face);
    const put = (material: Material, g: BufferGeometry) => b.add(material, g.rotateY(yaw).translate(sign.x, PAVE, sign.z));
    put(metal, lbox(-0.86, 0.75, -0.05, 0.86, 2.05, 0.05));
    for (const x of [-0.7, 0.7]) put(metal, lbox(x - 0.04, 0, -0.04, x + 0.04, 0.75, 0.04));
    const board = new Mesh(new PlaneGeometry(1.6, 1.1), own(new MeshBasicMaterial({ map: own(mapTexture(plan, [sign.x, sign.z])), toneMapped: false })));
    labels.add(faceAlong(board, sign.x + sign.face[0] * 0.06, PAVE + 1.4, sign.z + sign.face[1] * 0.06, sign.face));
  });
  const slab = mat('metal', 0x1d1f23, { roughness: 0.55, metalness: 0.5, bump: 0.15 });
  for (const totem of plan.totems) {
    const museum = MUSEUMS.find((one) => one.id === totem.id)!;
    const tint = MUSEUM_TINT[totem.id];
    b.box(slab, totem.x - 0.6, PAVE, totem.z - 0.14, totem.x + 0.6, PAVE + 3.4, totem.z + 0.14);
    b.box(lampMat, totem.x - 0.6, PAVE + 3.4, totem.z - 0.14, totem.x + 0.6, PAVE + 3.43, totem.z + 0.14);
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

  // ── 나무 (InstancedMesh) ──
  const trunkGeo = new CylinderGeometry(0.7, 1, 1, 7).translate(0, 0.5, 0);
  const blobGeo = new IcosahedronGeometry(1, 1);
  const coneGeo = new ConeGeometry(1, 1, 9).translate(0, 0.5, 0);
  const trunkMat = own(new MeshStandardMaterial({ color: 0x5b4636, roughness: 1 }));
  const leafMat = own(new MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }));
  type Inst = { p: [number, number, number]; s: [number, number, number]; c?: Color };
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
  const trees = new Group();
  trees.add(instanced(trunkGeo, trunkMat, trunks), instanced(blobGeo, leafMat, blobs), instanced(coneGeo, leafMat, cones));

  // ── 해질녘의 가로등 불빛 ──
  const poolMat = own(new MeshBasicMaterial({ map: own(poolTexture()), color: 0xffc27a, transparent: true, opacity: 0.42, depthWrite: false, blending: AdditiveBlending }));
  const night = instanced(
    new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    poolMat,
    plan.lamps.map(([x, z]) => ({ p: [x, (z > ROAD[1] && z < ROAD[3] ? 0 : PAVE) + 0.03, z] as [number, number, number], s: [11, 1, 11] as [number, number, number] })),
    false,
  );
  night.renderOrder = 2;

  // ── 둘레의 건물 ──
  const maps = towerTextures();
  own(maps.wall);
  own(maps.lit);
  const towerMats = [0xc2beb5, 0xa4a7ab, 0xcfc6b6, 0x8f949b].map((color) =>
    own(new MeshStandardMaterial({ color, map: maps.wall, roughness: 0.9, emissive: 0xffffff, emissiveMap: maps.lit, emissiveIntensity: 0 })),
  );
  const far = new Batcher();
  for (const tower of plan.towers) {
    const [x0, z0, x1, z1] = tower.rect;
    far.box(towerMats[Math.floor(tower.tone * towerMats.length) % towerMats.length], x0, 0, z0, x1, tower.height, z1);
  }

  // ── 하늘 ──
  const skies: Record<Theme, Texture> = {
    light: own(skyTexture([[0, '#5f8fc6'], [0.3, '#9dbde0'], [0.5, '#c6d6e4'], [1, '#c6d6e4']])),
    dark: own(skyTexture([[0, '#0f1730'], [0.28, '#263055'], [0.42, '#6a5a78'], [0.485, '#e39a6c'], [0.505, '#2b3048'], [1, '#2b3048']])),
  };
  const skyMat = own(new MeshBasicMaterial({ map: skies.light, side: BackSide, fog: false, depthWrite: false }));
  const sky = new Mesh(new SphereGeometry(520, 24, 16), skyMat);
  sky.renderOrder = -1;
  sky.frustumCulled = false;

  // ── 박물관 ──
  const facades = new Map<MuseumId, Facade>();
  for (const site of plan.sites) {
    const facade = buildFacade(site, { window: windowMat, paper: paperMat, lamp: lampMat });
    facades.set(site.id, facade);
    group.add(facade.group);
  }

  group.add(flat.build({ cast: false, name: 'ground' }), b.build({ cast: true, name: 'street' }), far.build({ cast: false, name: 'towers' }), trees, night, labels, sky);
  group.updateMatrixWorld(true);

  return {
    group,
    setTheme(theme) {
      const dusk = theme === 'dark';
      windowMat.emissiveIntensity = dusk ? 0.9 : 0;
      paperMat.emissiveIntensity = dusk ? 0.75 : 0;
      lampMat.color.set(dusk ? 0xffe6bd : 0xe8e4da);
      for (const material of towerMats) material.emissiveIntensity = dusk ? 1.2 : 0;
      night.visible = dusk;
      skyMat.map = skies[theme];
      skyMat.needsUpdate = true;
    },
    setDoor(id, open) {
      facades.get(id)?.setDoor(open);
    },
    dispose() {
      disposeGroup(group);
      for (const thing of owned) thing.dispose();
    },
  };
}
