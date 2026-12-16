// 박물관 한 곳의 내부를 평면(plan)대로 짓는다. 박물관마다 재질·천장·조명이 다르다.
// 유물과 전시대는 exhibits 가 따로 올린다.
import { BoxGeometry, BufferGeometry, CircleGeometry, Color, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, RingGeometry, SphereGeometry, TorusGeometry, Vector3, CanvasTexture, SRGBColorSpace, type Material } from 'three';
import type { MuseumId } from '../data/museums';
import type { Theme } from '../ui/theme';
import { COURT, courtColumns, courtPieces, courtSides, deckTop, gardenLayout, modules, tileY, type CourtPiece } from './courtyard';
import { drawEmblem } from './emblem';
import { detailMatrix } from './facadeDetails';
import type { FacadeKit } from './facadeKit';
import { interiorFinish } from './interiorFinish';
import { Batcher, FONTS, disposeGroup, faceAlong, glow, mat, textPlane, type TexName, type TextLine } from './kit';
import { CEILING, FLOOR_H, RAIL_H, STAIR_Z, WALL_T, type Furniture, type InteriorPlan, type PlanRoom } from './plan';
import { BOARDS, SIGN_KITS, nearestBay, postCentres, fitSize, spreadTracking, type BoardKind, type DoorSize, type SignKit, type SignKitId, type Span } from './signs';
import type { StreetKit } from './streetKit';
import { seeded, type Environment, type Rect } from './types';
import { t } from '../i18n/lang';
import { EXIT_TO_STREET, GUIDE_LABEL } from '../i18n/words';

/** 층별 안내에서 지금 층을 적는 글씨 색의 영어 이름 */
const SEAL_EN: Record<string, string> = { 푸른: 'blue', 노란: 'yellow', 붉은: 'red' };
const FLOOR_GUIDE = t('층별 안내', 'Floor guide');
const OPEN_MAP = t('가까이에서 누르면 지도가 열립니다', 'Press up close to open the map');

interface Surface {
  tex: TexName | null;
  color: number;
  roughness?: number;
  metalness?: number;
  bump?: number;
}
const m = (s: Surface) => mat(s.tex, s.color, { roughness: s.roughness, metalness: s.metalness, bump: s.bump });

export interface InteriorStyle {
  wall: Surface;
  floor: Surface;
  hallFloor: Surface;
  lobbyFloor: Surface;
  ceiling: Surface;
  /** 걸레받이, 문틀, 창살 */
  trim: Surface;
  metal: Surface;
  /** 빛나는 선과 표시의 색 */
  accent: number;
  /** 벽 글씨 */
  ink: string;
  inkSoft: string;
  /** 문 위 띠 글씨 */
  sign: string;
  font: 'sans' | 'serif';
  roundColumns: boolean;
  column: Surface;
  beams?: { spacing: number; depth: number; width: number; surface: Surface; cross?: boolean };
  /** 벽 아래위의 빛나는 선 */
  cove?: number;
  wainscot?: Surface;
  posts?: { spacing: number; surface: Surface };
  /**
   * 현판과 안내판을 몸체가 있는 것으로 만든다 (모양은 kit 이 정한다). 벽 기둥이 있으면 안내판을 기둥 사이 한 칸 안에 건다.
   * 없으면 벽에 바로 쓴 글씨다.
   */
  signs?: {
    kit: SignKitId;
    /** 문 위 이름판에서 글씨가 놓이는 면 */
    board: Surface;
    /** 이름판의 바탕과 안내판의 틀. 없으면 trim */
    frame?: Surface;
    /** 고정쇠. 없으면 metal */
    fix?: Surface;
    /** 이름판의 글씨 */
    letter: string;
    /** 안내판의 바탕 */
    paper: string;
    /** 안내판의 글씨. 없으면 ink, inkSoft */
    ink?: string;
    inkSoft?: string;
    /** 지금 있는 층과 도장의 색, 그 색의 이름 */
    seal: string;
    sealName: string;
  };
  /** 천장의 빛나는 판 */
  panels?: number;
  /** 천장 조명 띠의 색 */
  strip: number;
  skylight: number;
  lattice: { spacing: number; bars: number[] };
  /** 안마당을 나무 뼈대(두 층을 꿰는 기둥, 툇마루와 난간, 처마)로 두른다. 창은 아래에 머름, 위에 살창을 둔다. */
  court?: { timber: Surface; stone: Surface; tile: Surface; paper: number };
  /** 벽 아래에 두르는 Blender 부품 (돌 띠, 금속 벽판) */
  dado?: { model: 'stone_dado' | 'metal_dado'; surface: Surface };
  /** 벽과 천장이 만나는 자리의 돌림띠 */
  cornice?: Surface;
  /** 빛나는 천장 판을 두르는 천창 틀 */
  laylight?: Surface;
  /** 둥근 기둥의 밑동과 머리 부품. 없으면 돌 주초를 놓는다. */
  columnKit?: { base: string; cap: string; surface: Surface };
  /** 둥근 기둥머리에서 네 방향으로 뻗는 버팀목 */
  braces?: Surface;
  seat: Surface;
  env: Record<Theme, Omit<Environment, 'indoor' | 'sunDir'>>;
}

const WOOD_DARK: Surface = { tex: 'timber', color: 0x4f3828, roughness: 0.6 };
const TIMBER: Surface = { tex: 'timber', color: 0x6a482e, roughness: 0.65 };
const STEEL: Surface = { tex: 'metal', color: 0x8d949c, roughness: 0.35, metalness: 0.85, bump: 0.2 };

export const STYLES: Record<MuseumId, InteriorStyle> = {
  // 어두운 콘크리트와 금속, 푸른 간접 조명
  cosmos: {
    wall: { tex: 'concrete', color: 0x3a4250, roughness: 0.85 },
    floor: { tex: 'concrete', color: 0x23272f, roughness: 0.32, bump: 0.15 },
    hallFloor: { tex: 'concrete', color: 0x1b1e25, roughness: 0.22, bump: 0.1 },
    lobbyFloor: { tex: 'concrete', color: 0x262a32, roughness: 0.3, bump: 0.15 },
    ceiling: { tex: null, color: 0x101318, roughness: 1 },
    trim: { tex: 'metal', color: 0x1c2026, roughness: 0.4, metalness: 0.7, bump: 0.2 },
    metal: STEEL,
    accent: 0x58b4ff,
    ink: '#eaf3ff',
    inkSoft: '#8fb6dc',
    sign: '#d9ecff',
    font: 'sans',
    roundColumns: true,
    column: STEEL,
    cove: 0x4aa6ff,
    strip: 0x9fd0ff,
    skylight: 0x16335c,
    lattice: { spacing: 2.4, bars: [] },
    dado: { model: 'metal_dado', surface: { tex: 'metal', color: 0x5a6472, roughness: 0.5, metalness: 0.45, bump: 0.2 } },
    columnKit: { base: 'steel_base', cap: 'steel_collar', surface: { tex: 'metal', color: 0x5d646d, roughness: 0.4, metalness: 0.85, bump: 0.2 } },
    signs: { kit: 'lightbox', board: { tex: null, color: 0x0b0f15, roughness: 0.3 }, letter: '#d9ecff', paper: '#0c121b', seal: '#58b4ff', sealName: '푸른' },
    seat: { tex: 'metal', color: 0x3c424b, roughness: 0.5, metalness: 0.5, bump: 0.2 },
    env: {
      dark: { background: 0x05070b, fog: 0x070a10, fogNear: 30, fogFar: 120, hemiSky: 0x9fc4ff, hemiGround: 0x1b2230, hemi: 0.75, sun: 0xbcd8ff, sunIntensity: 0.55, exposure: 1.0, bloom: 0.5, spot: 0xdcecff },
      light: { background: 0x0b0f16, fog: 0x0d121b, fogNear: 34, fogFar: 130, hemiSky: 0xbdd6ff, hemiGround: 0x2a3344, hemi: 1.25, sun: 0xcfe2ff, sunIntensity: 0.8, exposure: 1.05, bloom: 0.4, spot: 0xe6f1ff },
    },
  },
  // 돌과 나무, 따뜻한 빛
  natura: {
    wall: { tex: 'stone', color: 0xcbbfa9, roughness: 0.95 },
    floor: { tex: 'wood', color: 0xa57c52, roughness: 0.55 },
    hallFloor: { tex: 'stone', color: 0xb9ad98, roughness: 0.7 },
    lobbyFloor: { tex: 'stone', color: 0xbdb19b, roughness: 0.65 },
    ceiling: { tex: 'wood', color: 0x8b6a47, roughness: 0.8 },
    trim: { tex: 'timber', color: 0x76553a, roughness: 0.6 },
    metal: { tex: 'metal', color: 0x5b5346, roughness: 0.45, metalness: 0.7, bump: 0.2 },
    accent: 0xffc983,
    ink: '#2f2619',
    inkSoft: '#6b5a44',
    sign: '#fff3df',
    font: 'serif',
    roundColumns: true,
    column: { tex: 'timber', color: 0x8a6240, roughness: 0.7 },
    beams: { spacing: 3, depth: 0.42, width: 0.26, surface: { tex: 'timber', color: 0x7c583a, roughness: 0.7 } },
    strip: 0xffe3b5,
    skylight: 0xfff1d4,
    lattice: { spacing: 1.8, bars: [] },
    dado: { model: 'stone_dado', surface: { tex: 'granite', color: 0xb3a791, roughness: 0.9 } },
    braces: { tex: 'timber', color: 0x7c583a, roughness: 0.7 },
    signs: { kit: 'plank', board: { tex: 'timber', color: 0x4e3623, roughness: 0.7 }, letter: '#f1e6cc', paper: '#34463a', ink: '#f3ecd8', inkSoft: '#c5cbb2', seal: '#ffcf8a', sealName: '노란' },
    seat: { tex: 'timber', color: 0x9a7048, roughness: 0.55 },
    env: {
      dark: { background: 0x17120d, fog: 0x1a140e, fogNear: 34, fogFar: 140, hemiSky: 0xffe1b8, hemiGround: 0x4a3a2a, hemi: 1.0, sun: 0xffd9a6, sunIntensity: 1.0, exposure: 0.95, bloom: 0.35, spot: 0xffe6c2 },
      light: { background: 0xe9dfcd, fog: 0xe6dccb, fogNear: 40, fogFar: 170, hemiSky: 0xfff3df, hemiGround: 0x9a8468, hemi: 1.75, sun: 0xfff0d6, sunIntensity: 1.5, exposure: 0.92, bloom: 0.18, spot: 0xfff0d8 },
    },
  },
  // 흰 벽과 오크 바닥, 고른 밝은 빛
  atelier: {
    wall: { tex: 'stucco', color: 0xf0eadf, roughness: 0.95, bump: 0.25 },
    floor: { tex: 'wood', color: 0xc8a676, roughness: 0.5 },
    hallFloor: { tex: 'tile', color: 0xd4d0c8, roughness: 0.45, bump: 0.3 },
    lobbyFloor: { tex: 'tile', color: 0xcfcbc3, roughness: 0.45, bump: 0.3 },
    ceiling: { tex: 'stucco', color: 0xf4f1ea, roughness: 1, bump: 0.2 },
    trim: { tex: null, color: 0xd8d2c6, roughness: 0.8 },
    metal: { tex: 'metal', color: 0xb9bcc0, roughness: 0.4, metalness: 0.7, bump: 0.2 },
    accent: 0xffffff,
    ink: '#1c1b19',
    inkSoft: '#77726a',
    sign: '#1c1b19',
    font: 'sans',
    roundColumns: false,
    column: { tex: 'stucco', color: 0xf0eadf },
    panels: 0xe0dbcf,
    strip: 0xe6e0d3,
    skylight: 0xe9e6df,
    lattice: { spacing: 2.2, bars: [] },
    laylight: { tex: 'metal', color: 0xc9c6bf, roughness: 0.5, metalness: 0.4, bump: 0.1 },
    signs: { kit: 'plate', board: { tex: null, color: 0x242423, roughness: 0.55 }, frame: { tex: null, color: 0xe4e1da, roughness: 0.5 }, letter: '#f4f1ea', paper: '#fbfaf6', seal: '#b5422c', sealName: '붉은' },
    seat: { tex: 'timber', color: 0x94704c, roughness: 0.5 },
    env: {
      // 흰 벽이 빛을 많이 되받으므로 다른 관보다 빛을 낮춘다. 전시대 윗면과 천장 판이 하얗게 뜨지 않는 값이다.
      dark: { background: 0x1b1a18, fog: 0x1d1c1a, fogNear: 40, fogFar: 160, hemiSky: 0xfff6ea, hemiGround: 0x8a8378, hemi: 0.95, sun: 0xfff4e4, sunIntensity: 0.65, exposure: 0.9, bloom: 0.1, spot: 0xfff6e8, spotLevel: 0, poolLevel: 0.35 },
      light: { background: 0xefeae0, fog: 0xefeae0, fogNear: 50, fogFar: 190, hemiSky: 0xffffff, hemiGround: 0xcfc6b6, hemi: 1.55, sun: 0xffffff, sunIntensity: 0.95, exposure: 0.86, bloom: 0.06, spot: 0xffffff, spotLevel: 0, poolLevel: 0.35 },
    },
  },
  // 회색 벽과 짙은 나무, 격자 천장
  archive: {
    wall: { tex: 'stucco', color: 0x8f9296, roughness: 0.95, bump: 0.3 },
    floor: { tex: 'wood', color: 0x5b4130, roughness: 0.5 },
    hallFloor: { tex: 'stone', color: 0xa9a9a6, roughness: 0.5 },
    lobbyFloor: { tex: 'stone', color: 0xa3a3a0, roughness: 0.5 },
    ceiling: { tex: 'stucco', color: 0xb9bab8, roughness: 1, bump: 0.2 },
    trim: WOOD_DARK,
    metal: { tex: 'metal', color: 0x8a7650, roughness: 0.4, metalness: 0.8, bump: 0.2 },
    accent: 0xe9d3a4,
    ink: '#f3efe6',
    inkSoft: '#c9c2b2',
    sign: '#f3efe6',
    font: 'serif',
    roundColumns: false,
    column: { tex: 'granite', color: 0xc4c2bc, roughness: 0.6 },
    beams: { spacing: 3.6, depth: 0.38, width: 0.34, surface: { tex: 'stucco', color: 0xa5a6a5, bump: 0.2 }, cross: true },
    wainscot: WOOD_DARK,
    cornice: { tex: 'stucco', color: 0xb4b5b3, bump: 0.15 },
    signs: { kit: 'plaque', board: { tex: 'metal', color: 0xd2ad62, roughness: 0.42, metalness: 0.55, bump: 0.1 }, letter: '#15100a', paper: '#ece4d2', ink: '#2b2420', inkSoft: '#6a5f52', seal: '#8c2f22', sealName: '붉은' },
    strip: 0xfff0d2,
    skylight: 0xf4efe2,
    lattice: { spacing: 2, bars: [] },
    seat: { tex: 'timber', color: 0x5a4030, roughness: 0.5 },
    env: {
      dark: { background: 0x121212, fog: 0x151515, fogNear: 36, fogFar: 140, hemiSky: 0xf2ead8, hemiGround: 0x3c3832, hemi: 0.9, sun: 0xffe9c8, sunIntensity: 0.9, exposure: 0.95, bloom: 0.3, spot: 0xffeccc },
      light: { background: 0xcfcfcc, fog: 0xcfcfcc, fogNear: 44, fogFar: 170, hemiSky: 0xffffff, hemiGround: 0x8b867c, hemi: 1.6, sun: 0xfff4e0, sunIntensity: 1.3, exposure: 0.9, bloom: 0.16, spot: 0xfff2dc },
    },
  },
  // 짙은 포도주빛 벽과 헤링본 느낌의 나무 바닥, 따뜻한 빛. 그림이 걸리는 벽이라 징두리는 두지 않는다.
  salon: {
    wall: { tex: 'stucco', color: 0x5a3236, roughness: 0.96, bump: 0.22 },
    floor: { tex: 'wood', color: 0x7a5636, roughness: 0.45 },
    hallFloor: { tex: 'wood', color: 0x6c4a2e, roughness: 0.42 },
    lobbyFloor: { tex: 'stone', color: 0xb9ad9a, roughness: 0.55 },
    ceiling: { tex: 'stucco', color: 0xe6dcc8, roughness: 1, bump: 0.2 },
    trim: WOOD_DARK,
    metal: { tex: 'metal', color: 0x9a7d48, roughness: 0.4, metalness: 0.8, bump: 0.2 },
    accent: 0xf0d59a,
    ink: '#f5eedd',
    inkSoft: '#d3c3a4',
    sign: '#f5eedd',
    font: 'serif',
    roundColumns: false,
    column: { tex: 'stucco', color: 0xe6dcc8 },
    cornice: { tex: 'stucco', color: 0xe0d5bf, bump: 0.15 },
    signs: { kit: 'plaque', board: { tex: 'metal', color: 0xcfa85c, roughness: 0.42, metalness: 0.55, bump: 0.1 }, letter: '#1a120a', paper: '#efe6d2', ink: '#2b221c', inkSoft: '#6c5f50', seal: '#7c2a2e', sealName: '붉은' },
    strip: 0xffe9c4,
    skylight: 0xf6ecd8,
    lattice: { spacing: 2, bars: [] },
    seat: { tex: 'timber', color: 0x5a4030, roughness: 0.5 },
    env: {
      dark: { background: 0x140e0d, fog: 0x171010, fogNear: 36, fogFar: 140, hemiSky: 0xffe6c4, hemiGround: 0x4a3530, hemi: 1.0, sun: 0xffe2b8, sunIntensity: 0.9, exposure: 0.98, bloom: 0.25, spot: 0xffecd0 },
      light: { background: 0xd9cfc0, fog: 0xd9cfc0, fogNear: 44, fogFar: 170, hemiSky: 0xfff6e6, hemiGround: 0x94806c, hemi: 1.6, sun: 0xfff2dc, sunIntensity: 1.2, exposure: 0.92, bloom: 0.14, spot: 0xfff2dc },
    },
  },
  // 한지 벽과 나무 기둥, 서까래 천장
  heritage: {
    wall: { tex: 'plaster', color: 0xe6dcc6, roughness: 0.98, bump: 0.35 },
    floor: { tex: 'wood', color: 0x9b7249, roughness: 0.5 },
    hallFloor: { tex: 'wood', color: 0x8c6641, roughness: 0.5 },
    lobbyFloor: { tex: 'stone', color: 0xb3a995, roughness: 0.7 },
    ceiling: { tex: 'plaster', color: 0xd9ceb6, roughness: 1, bump: 0.3 },
    trim: { tex: 'timber', color: 0x5e4029, roughness: 0.6 },
    metal: { tex: 'metal', color: 0x4a4038, roughness: 0.5, metalness: 0.6, bump: 0.2 },
    accent: 0xffc27a,
    ink: '#33261a',
    inkSoft: '#75614b',
    sign: '#fff1dc',
    font: 'serif',
    roundColumns: true,
    column: TIMBER,
    beams: { spacing: 1.2, depth: 0.22, width: 0.16, surface: TIMBER },
    posts: { spacing: 3.2, surface: { tex: 'timber', color: 0x644429, roughness: 0.65 } },
    signs: { kit: 'pyeonaek', board: { tex: 'timber', color: 0x2a211b, roughness: 0.72 }, letter: '#eadfc6', paper: '#efe6d0', seal: '#a23a2a', sealName: '붉은' },
    cove: 0xffc98a,
    strip: 0xffddb0,
    skylight: 0xfff0d6,
    lattice: { spacing: 1.2, bars: [] },
    court: {
      timber: TIMBER,
      stone: { tex: 'granite', color: 0xb9b4a8, roughness: 0.95 },
      tile: { tex: 'asphalt', color: 0x5a5d62, roughness: 0.8 },
      paper: 0xf1e5ca,
    },
    seat: { tex: 'timber', color: 0x7c5a3a, roughness: 0.55 },
    env: {
      dark: { background: 0x0f1622, fog: 0x121722, fogNear: 40, fogFar: 150, hemiSky: 0xffe0b4, hemiGround: 0x4a3a2c, hemi: 0.95, sun: 0xffd29a, sunIntensity: 1.0, exposure: 0.95, bloom: 0.35, spot: 0xffe2bb },
      light: { background: 0xbcd3e6, fog: 0xd9dfe2, fogNear: 50, fogFar: 190, hemiSky: 0xfff4e2, hemiGround: 0x9c8468, hemi: 1.7, sun: 0xfff0d8, sunIntensity: 1.55, exposure: 0.92, bloom: 0.16, spot: 0xfff0d8 },
    },
  },
};

export const interiorEnvironment = (id: MuseumId, theme: Theme): Environment => ({ ...STYLES[id].env[theme], indoor: true, sunDir: [0.22, 1, 0.16] });

export interface ExitDoor {
  glass: Mesh;
  z: number;
  /** 0(닫힘) – 1(열림) */
  setOpen(open: number): void;
}
export interface InteriorView {
  group: Group;
  style: InteriorStyle;
  /** 거리로 나가는 문: 문짝과, 그 뒤에서 문밖을 비출 판 (z 는 그 판의 자리) */
  exit: ExitDoor;
  dispose(): void;
}

function emblemPlane(id: MuseumId, size: number, color: string): Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  drawEmblem(canvas.getContext('2d')!, id, 256, color);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const mesh = new Mesh(new PlaneGeometry(size, size), new MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
  mesh.userData.ownsMaterial = true;
  return mesh;
}

/**
 * kit 을 주면 받아지는 대로 Blender 부품(문틀, 조명 기구, 전시대 밑 띠)을 얹고, 그 자리의 민 상자를 감춘다.
 * 받지 못하면 민 상자 그대로 보인다.
 * street 는 안마당이 있을 때만 불러, 거리의 나무·관목·풀 모델을 정원에 심는다.
 */
export function buildInterior(plan: InteriorPlan, kit?: Promise<FacadeKit>, street?: () => Promise<StreetKit>): InteriorView {
  const { museum } = plan;
  const style = STYLES[museum.id];
  const group = new Group();
  group.name = `interior-${museum.id}`;
  // 빛을 가리는 것(가구·기둥)과 가리지 않는 것(벽·바닥·천장)을 따로 모은다.
  const shell = new Batcher();
  const solid = new Batcher();
  // 부품이 얹히면 감출 민 상자 (문틀, 조명 몸통, 의자, 기둥의 머리와 밑동, 징두리 널)
  const plain = new Batcher();
  /** 부품으로 얹을 가구. 나무는 Blender 가 결 방향으로 펴 둔 UV 를 그대로 쓴다. */
  const fittings: { model: string; material: Material; at: [number, number, number]; scale?: [number, number, number]; yaw?: number; cast?: boolean }[] = [];
  const [bx0, bz0, bx1, bz1] = plan.bounds;
  const labels = new Group();
  const top = plan.floors * FLOOR_H;
  let exit: ExitDoor | undefined;

  const wall = m(style.wall);
  const trim = m(style.trim);
  const metal = m(style.metal);
  const ceiling = m(style.ceiling);
  const glass = mat(null, 0xcfe0ea, { roughness: 0.08, metalness: 0.1, opacity: 0.16 });
  const strip = glow(style.strip);
  const track = mat(null, 0x15171a, { roughness: 0.6 });
  // 벽과 천장이 만나는 자리의 그림자 홈
  const gap = mat(null, 0x0b0c0e, { roughness: 1 });
  const seat = m(style.seat);
  const beamDepth = style.beams?.depth ?? 0;

  /** 선 위의 상자: along 범위 [a, b], 선에서 양쪽으로 half 두께 */
  const along = (b: Batcher, material: Parameters<Batcher['box']>[0], line: 'x' | 'z', at: number, a: number, c: number, y0: number, y1: number, half: number) =>
    line === 'z' ? b.box(material, a, y0, at - half, c, y1, at + half) : b.box(material, at - half, y0, a, at + half, y1, c);

  // ── 벽 ──
  // 재질이 다른 두 면이 같은 평면에 놓이면 번갈아 그려져 떨린다(z-fighting). 그래서 벽에 덧대는 것
  // (걸레받이·징두리·기둥)은 벽 끝보다 조금 더 나오게 하고, 두꺼운 것일수록 더 나오게 해 서로도 어긋나게 한다.
  const LIP = 0.004;
  const clad = (material: Parameters<Batcher['box']>[0], line: 'x' | 'z', at: number, a: number, c: number, y0: number, y1: number, half: number) => {
    const lip = (half - WALL_T / 2) * 0.2;
    return along(shell, material, line, at, a - lip, c + lip, y0, y1, half);
  };
  /** 벽을 따라 1.2 m 토막 부품을 양쪽 면에 댄다. 건물 밖을 보는 면에는 대지 않는다. */
  const wallRun = (model: string, material: Material, line: 'x' | 'z', at: number, from: number, to: number, y: number, cast = true) => {
    const run = modules(from, to);
    for (const face of [1, -1]) {
      const off = at + face * (WALL_T / 2);
      if (line === 'z' ? off < bz0 + 0.01 || off > bz1 - 0.01 : off < bx0 + 0.01 || off > bx1 - 0.01) continue;
      for (const c of run.centres) {
        fittings.push(
          line === 'z'
            ? { model, material, at: [c, y, off], scale: [run.scale, 1, 1], yaw: face > 0 ? 0 : Math.PI, cast }
            : { model, material, at: [off, y, c], scale: [run.scale, 1, 1], yaw: (face * Math.PI) / 2, cast },
        );
      }
    }
  };
  // 벽 기둥은 문(출구, 엘리베이터)을 피해 선다.
  const openings: { line: 'x' | 'z'; at: number; y: number; span: Span }[] = [];
  for (const item of plan.furniture) {
    const [x, y, z] = item.position;
    const half = item.size[0] / 2 + 0.12;
    if (item.kind === 'exit') openings.push({ line: 'z', at: z + WALL_T / 2, y, span: [x - half, x + half] });
    else if (item.kind === 'elevator') openings.push({ line: 'x', at: x - WALL_T / 2, y, span: [z - half, z + half] });
  }
  type WallSeg = InteriorPlan['walls'][number];
  const postsOn = (seg: WallSeg): number[] =>
    postCentres(seg.from, seg.to, style.posts?.spacing ?? 0, openings.filter((one) => one.line === seg.line && Math.abs(one.at - seg.at) < 0.01 && Math.abs(one.y - seg.y0) < 0.01).map((one) => one.span));
  /** 벽에 붙는 것이 놓일 기둥 사이 칸. 기둥이 없는 양식이거나 맞는 벽이 없으면 null. */
  const bayAt = (item: Furniture): { centre: number; width: number } | null => {
    if (!style.posts) return null;
    const line = item.normal[0] !== 0 ? 'x' : 'z';
    const [across, alongAt] = line === 'x' ? [item.position[0], item.position[2]] : [item.position[2], item.position[0]];
    const y = item.floor * FLOOR_H;
    const seg = plan.walls.find((one) => one.kind === 'wall' && one.line === line && Math.abs(one.at - across) < WALL_T && one.from <= alongAt && one.to >= alongAt && Math.abs(one.y0 - y) < 0.01 && one.y1 - one.y0 > FLOOR_H - 0.01);
    return seg ? nearestBay(postsOn(seg), alongAt) : null;
  };
  for (const seg of plan.walls) {
    const { line, at, from, to, y0, y1 } = seg;
    const full = y1 - y0 > FLOOR_H - 0.01;
    if (seg.kind === 'wall') {
      along(shell, wall, line, at, from, to, y0, y1, WALL_T / 2);
      if (!full) continue;
      clad(trim, line, at, from, to, y0, y0 + 0.14, WALL_T / 2 + 0.025);
      clad(gap, line, at, from, to, y0 + CEILING - 0.03, y0 + CEILING, WALL_T / 2 + 0.006);
      if (style.cove !== undefined) {
        clad(glow(style.cove), line, at, from, to, y0 + 0.16, y0 + 0.2, WALL_T / 2 + 0.03);
        clad(glow(style.cove, 0.85), line, at, from, to, y0 + CEILING - 0.1, y0 + CEILING - 0.06, WALL_T / 2 + 0.03);
      }
      if (style.wainscot) {
        const board = m(style.wainscot);
        const lip = 0.02 * 0.2;
        along(plain, board, line, at, from - lip, to + lip, y0 + 0.14, y0 + 1.1, WALL_T / 2 + 0.02);
        along(plain, board, line, at, from - lip * 2, to + lip * 2, y0 + 1.1, y0 + 1.16, WALL_T / 2 + 0.045);
        // 울거미를 짠 징두리 널을 벽의 양쪽 면에 댄다.
        wallRun('wainscot', board, line, at, from, to, y0);
      }
      if (style.dado) wallRun(style.dado.model, m(style.dado.surface), line, at, from, to, y0);
      if (style.cornice) wallRun('cornice', m(style.cornice), line, at, from, to, y0 + CEILING, false);
      if (style.posts) {
        const post = m(style.posts.surface);
        clad(post, line, at, from, to, y0 + CEILING - 0.62, y0 + CEILING - 0.34, WALL_T / 2 + 0.035);
        for (const c of postsOn(seg)) clad(post, line, at, Math.max(from, c - 0.11), Math.min(to, c + 0.11), y0, y0 + CEILING, WALL_T / 2 + 0.045);
      }
    } else if (seg.kind === 'glass' && style.court) {
      // 안마당을 보는 창: 아래에 머름(나무 널), 가운데는 맑은 유리, 위에는 한지를 바른 살창. 층 사이는 굵은 창방이 가린다.
      const timber = m(style.court.timber);
      const yb = Math.floor(y0 / FLOOR_H + 1e-6) * FLOOR_H;
      const head = yb + CEILING - 0.1;
      const y2 = Math.min(y1, head);
      if (y1 > head) along(solid, timber, line, at, from, to, head, y1, 0.16);
      let sill = y0;
      if (y0 - yb < 0.01) {
        sill = yb + 0.53;
        along(shell, timber, line, at, from, to, yb, yb + 0.1, 0.085);
        along(shell, timber, line, at, from, to, yb + 0.1, yb + 0.45, 0.04);
        along(shell, timber, line, at, from, to, yb + 0.45, sill, 0.085);
      }
      const yl = Math.max(sill, yb + 3.8);
      along(shell, glass, line, at, from + LIP, to - LIP, sill, yl, 0.02);
      const count = Math.max(1, Math.round((to - from) / style.lattice.spacing));
      const step = (to - from) / count;
      for (let i = 0; i <= count; i++) {
        const c = from + step * i;
        along(shell, timber, line, at, Math.max(from, c - 0.04), Math.min(to, c + 0.04), sill, y2, 0.06);
      }
      if (y2 - yl > 0.3) {
        const paper = mat(null, style.court.paper, { roughness: 1, emissive: style.court.paper, emissiveIntensity: 0.22 });
        along(shell, timber, line, at, from, to, yl - 0.04, yl + 0.04, 0.07);
        along(shell, paper, line, at, from + LIP, to - LIP, yl + 0.04, y2, 0.008);
        const fine = Math.max(1, Math.round(step / 0.24));
        for (let i = 0; i < count; i++) {
          for (let j = 1; j < fine; j++) {
            const c = from + step * (i + j / fine);
            along(shell, timber, line, at, c - 0.011, c + 0.011, yl + 0.04, y2, 0.03);
          }
        }
        for (const t of [0.22, 0.78]) {
          const h = yl + 0.04 + (y2 - yl - 0.04) * t;
          along(shell, timber, line, at, from, to, h - 0.011, h + 0.011, 0.034);
        }
      }
    } else if (seg.kind === 'glass') {
      const y2 = full ? y0 + CEILING : y1;
      along(shell, glass, line, at, from + LIP, to - LIP, y0, y2 - LIP, 0.02);
      along(shell, trim, line, at, from, to, y2 - 0.12, y2, 0.06);
      if (full) along(shell, trim, line, at, from, to, y0, y0 + 0.12, 0.06);
      const count = Math.max(1, Math.round((to - from) / style.lattice.spacing));
      for (let i = 0; i <= count; i++) {
        const c = from + ((to - from) * i) / count;
        along(shell, trim, line, at, Math.max(from, c - 0.035), Math.min(to, c + 0.035), y0, y2, 0.05);
      }
      if (full) for (const bar of style.lattice.bars) along(shell, trim, line, at, from, to, y0 + bar - 0.03, y0 + bar + 0.03, 0.045);
    } else {
      // 난간: 유리판과 손잡이, 그 아래 바닥판의 옆면
      along(shell, glass, line, at, from, to, y0 + 0.08, y0 + RAIL_H - 0.08, 0.015);
      along(solid, metal, line, at, from, to, y0 + RAIL_H - 0.06, y0 + RAIL_H, 0.04);
      along(shell, trim, line, at, from, to, y0, y0 + 0.08, 0.05);
      const count = Math.max(1, Math.round((to - from) / 2));
      for (let i = 0; i <= count; i++) {
        const c = from + ((to - from) * i) / count;
        along(shell, metal, line, at, c - 0.025, c + 0.025, y0, y0 + RAIL_H - 0.06, 0.03);
      }
      along(shell, wall, line, at, from, to, y0 - (FLOOR_H - CEILING), y0, WALL_T / 2);
    }
  }

  // ── 문틀과 문지방 ──
  for (const door of plan.doors) {
    const a = door.center - door.width / 2;
    const b = door.center + door.width / 2;
    const half = WALL_T / 2 + 0.05;
    const frame = door.kind === 'glass' ? trim : door.kind === 'portal' ? wall : trim;
    if (door.kind !== 'portal') {
      along(plain, frame, door.line, door.at, a - 0.1, a + 0.01, door.y, door.y + door.height + 0.1, half);
      along(plain, frame, door.line, door.at, b - 0.01, b + 0.1, door.y, door.y + door.height + 0.1, half);
      along(plain, frame, door.line, door.at, a, b, door.y + door.height - 0.01, door.y + door.height + 0.1, half);
    }
    along(shell, m({ ...style.trim, bump: 0 }), door.line, door.at, a, b, door.y - 0.02, door.y + 0.006, WALL_T / 2 + 0.02);
  }

  // ── 바닥과 천장 ──
  const rail = (room: PlanRoom, y: number) => {
    // 천장 레일 조명: 긴 쪽으로 두 줄
    const [x0, z0, x1, z1] = room.rect;
    const longZ = z1 - z0 >= x1 - x0;
    for (const t of [0.27, 0.73]) {
      if (longZ) {
        const x = x0 + (x1 - x0) * t;
        shell.box(track, x - 0.03, y - 0.05, z0 + 0.8, x + 0.03, y, z1 - 0.8);
        shell.box(strip, x + 0.5, y - 0.012, z0 + 1.6, x + 0.62, y, z1 - 1.6);
      } else {
        const z = z0 + (z1 - z0) * t;
        shell.box(track, x0 + 0.8, y - 0.05, z - 0.03, x1 - 0.8, y, z + 0.03);
        shell.box(strip, x0 + 1.6, y - 0.012, z + 0.5, x1 - 1.6, y, z + 0.62);
      }
    }
  };
  // ── 안마당의 나무 뼈대 ──
  // 주춧돌에서 처마까지 한 번에 올라가는 기둥과, 위층마다 마당으로 내민 툇마루가 두 층이 한 마당을 둘러싼다는 것을 보여 준다.
  // 난간·처마·주춧돌은 Blender 부품이 얹힌다 (courtyard.ts).
  const courts: Rect[] = [];
  const courtDoors = plan.doors.filter((door) => door.kind === 'glass' && door.floor === 0);
  const courtFrame = (rect: Rect) => {
    if (!style.court) return;
    courts.push(rect);
    const timber = m(style.court.timber);
    const stone = m(style.court.stone);
    for (const [cx, cz] of courtColumns(rect, courtDoors)) {
      solid.cylinder(timber, cx, COURT.baseH - 0.04, cz, COURT.columnR, top + 0.1 - COURT.baseH, 20, COURT.columnR - 0.02);
      plain.cylinder(stone, cx, 0, cz, 0.3, COURT.baseH, 16, 0.24);
    }
    // 처마 밑의 댓돌
    const [x0, z0, x1, z1] = rect;
    solid.box(stone, x0 + 0.2, 0, z0 + 0.2, x1 - 0.2, 0.045, z0 + 1.15);
    solid.box(stone, x0 + 0.2, 0, z1 - 1.15, x1 - 0.2, 0.045, z1 - 0.2);
    solid.box(stone, x0 + 0.2, 0, z0 + 1.15, x0 + 1.15, 0.045, z1 - 1.15);
    solid.box(stone, x1 - 1.15, 0, z0 + 1.15, x1 - 0.2, 0.045, z1 - 1.15);
    for (const side of courtSides(rect)) {
      /** 변을 따라 a..c, 벽 선에서 마당 쪽으로 o0..o1 인 상자 */
      const out = (a: number, c: number, o0: number, o1: number, y0: number, y1: number) => {
        const [p, q] = [side.at + side.into * o0, side.at + side.into * o1];
        if (side.line === 'z') solid.box(timber, a, y0, Math.min(p, q), c, y1, Math.max(p, q));
        else solid.box(timber, Math.min(p, q), y0, a, Math.max(p, q), y1, c);
      };
      // 모서리에서는 z 변의 마루가 끝까지 가고 x 변의 마루가 거기에 닿는다.
      const trim = side.line === 'x' ? COURT.deck : 0;
      for (let floor = 1; floor < plan.floors; floor++) {
        const y = deckTop(floor);
        out(side.from + trim, side.to - trim, 0.1, COURT.deck, y - 0.11, y);
        out(side.from + trim * 0.9, side.to - trim * 0.9, COURT.deck - 0.13, COURT.deck + 0.05, y - 0.3, y - 0.06);
        const count = Math.max(1, Math.round((side.to - side.from - trim * 2) / 0.6));
        for (let i = 0; i <= count; i++) {
          const c = side.from + trim + ((side.to - side.from - trim * 2) * i) / count;
          out(c - 0.045, c + 0.045, 0.12, COURT.deck - 0.1, y - 0.27, y - 0.08);
        }
      }
    }
  };
  for (const room of plan.rooms) {
    const [x0, z0, x1, z1] = room.rect;
    const y = room.y;
    if (room.kind === 'core') {
      if (room.floor === 0) shell.floor(m(style.lobbyFloor), x0, z0, x1, z1, 0);
      continue;
    }
    if (room.kind === 'court') {
      if (room.floor === 0) {
        shell.floor(mat('gravel', 0xcfc8b8, { roughness: 1 }), x0, z0, x1, z1, y);
        if (style.court) courtFrame(room.rect);
      }
      continue;
    }
    const surface = room.kind === 'lobby' ? style.lobbyFloor : room.kind === 'hall' ? style.hallFloor : style.floor;
    shell.floor(m(surface), x0, z0, x1, z1, y);
    if (room.open) continue;
    const cy = y + CEILING;
    shell.floor(ceiling, x0, z0, x1, z1, cy, true);
    if (style.beams) {
      const { spacing, depth, width, surface: beamSurface, cross } = style.beams;
      const beam = m(beamSurface);
      const acrossX = z1 - z0 >= x1 - x0;
      const lay = (acrossXAxis: boolean, gap: number) => {
        const [lo, hi] = acrossXAxis ? [z0, z1] : [x0, x1];
        const count = Math.max(1, Math.round((hi - lo) / gap));
        for (let i = 1; i < count; i++) {
          const c = lo + ((hi - lo) * i) / count;
          if (acrossXAxis) shell.box(beam, x0, cy - depth, c - width / 2, x1, cy, c + width / 2);
          else shell.box(beam, c - width / 2, cy - depth, z0, c + width / 2, cy, z1);
        }
      };
      lay(acrossX, spacing);
      if (cross) lay(!acrossX, spacing);
    }
    if (style.panels !== undefined) {
      // 빛나는 천장 판
      const panel = glow(style.panels);
      const nx = Math.max(1, Math.round((x1 - x0) / 4.5));
      const nz = Math.max(1, Math.round((z1 - z0) / 4.5));
      for (let ix = 0; ix < nx; ix++) {
        for (let iz = 0; iz < nz; iz++) {
          const cx = x0 + ((x1 - x0) * (ix + 0.5)) / nx;
          const cz = z0 + ((z1 - z0) * (iz + 0.5)) / nz;
          shell.floor(panel, cx - 1.3, cz - 1.3, cx + 1.3, cz + 1.3, cy - 0.015, true);
          if (style.laylight) fittings.push({ model: 'laylight', material: m(style.laylight), at: [cx, cy, cz], cast: false });
        }
      }
    }
    rail(room, cy - beamDepth - 0.02);
  }
  // 전시 자리 위의 조명 기구
  for (const slot of plan.slots) {
    const room = plan.rooms.find((one) => one.id === slot.roomId)!;
    const y = room.open ? slot.position[1] + CEILING : slot.position[1] + CEILING - beamDepth - 0.07;
    const [x, , z] = slot.position;
    const [fx, fz] = slot.facing;
    const lx = x + fx * 1.1;
    const lz = z + fz * 1.1;
    if (room.open) shell.box(track, lx - 0.02, y, lz - 0.02, lx + 0.02, plan.skylights[0]?.y ?? y + 1, lz + 0.02);
    plain.cylinder(track, lx, y - 0.24, lz, 0.075, 0.24, 10);
    shell.add(glow(style.strip), new CircleGeometry(0.06, 10).rotateX(Math.PI / 2).translate(lx, y - 0.245, lz), false);
  }

  // ── 천창 ──
  for (const light of plan.skylights) {
    const [x0, z0, x1, z1] = light.rect;
    shell.floor(glow(style.skylight), x0, z0, x1, z1, light.y, true);
    const nx = Math.max(1, Math.round((x1 - x0) / 3.2));
    const nz = Math.max(1, Math.round((z1 - z0) / 3.2));
    for (let i = 0; i <= nx; i++) {
      const x = x0 + ((x1 - x0) * i) / nx;
      shell.box(trim, x - 0.07, light.y - 0.3, z0, x + 0.07, light.y - 0.02, z1);
    }
    for (let i = 0; i <= nz; i++) {
      const z = z0 + ((z1 - z0) * i) / nz;
      shell.box(trim, x0, light.y - 0.22, z - 0.05, x1, light.y - 0.02, z + 0.05);
    }
    // 위층 천장과 천창 사이의 턱
    const lip = light.y - (FLOOR_H - 0.5) + CEILING;
    shell.box(wall, x0, lip, z0, x1, light.y + 0.1, z0 + 0.15);
    shell.box(wall, x0, lip, z1 - 0.15, x1, light.y + 0.1, z1);
    shell.box(wall, x0, lip, z0, x0 + 0.15, light.y + 0.1, z1);
    shell.box(wall, x1 - 0.15, lip, z0, x1, light.y + 0.1, z1);
  }

  // ── 계단실 ──
  const core = plan.rooms.find((room) => room.kind === 'core')!;
  const [cx0, cz0, cx1, cz1] = core.rect;
  const spine = (cx0 + cx1) / 2;
  shell.box(wall, spine - 0.1, 0, STAIR_Z[0], spine + 0.1, top - 0.8, STAIR_Z[1]);
  shell.floor(ceiling, cx0, cz0, cx1, cz1, top - (FLOOR_H - CEILING), true);
  shell.box(strip, spine - 1.6, top - (FLOOR_H - CEILING) - 0.02, cz0 + 1, spine - 1.48, top - (FLOOR_H - CEILING), cz1 - 1);
  const stepSurface = m(style.lobbyFloor);
  for (let floor = 1; floor < plan.floors; floor++) {
    const y = floor * FLOOR_H;
    const south = floor % 2 === 0;
    shell.box(stepSurface, cx0, y - 0.3, south ? STAIR_Z[1] : cz0, cx1, y, south ? cz1 : STAIR_Z[0]);
    // 계단참 위의 조명
    shell.box(strip, spine - 1.2, y - 0.34, south ? STAIR_Z[1] + 1 : cz0 + 1, spine + 1.2, y - 0.31, south ? STAIR_Z[1] + 1.1 : cz0 + 1.1);
  }
  const STEPS = 30;
  for (const run of plan.stairs) {
    const [x0, z0, x1, z1] = run.rect;
    const rise = (run.y1 - run.y0) / STEPS;
    const going = (z1 - z0) / STEPS;
    for (let i = 0; i < STEPS; i++) {
      const a = run.dir < 0 ? z1 - (i + 1) * going : z0 + i * going;
      const stepTop = run.y0 + (i + 1) * rise;
      solid.box(stepSurface, x0, Math.max(run.y0, stepTop - 0.6), a, x1, stepTop, a + going);
      solid.box(trim, x0, stepTop - 0.03, run.dir < 0 ? a + going - 0.05 : a - LIP, x1, stepTop + 0.004, run.dir < 0 ? a + going + LIP : a + 0.05);
    }
    const length = Math.hypot(z1 - z0, run.y1 - run.y0);
    const angle = Math.atan2(run.y1 - run.y0, z1 - z0) * (run.dir < 0 ? 1 : -1);
    for (const x of [x0 + 0.07, x1 - 0.07]) {
      solid.add(metal, new BoxGeometry(0.05, 0.05, length).rotateX(angle).translate(x, (run.y0 + run.y1) / 2 + 0.95, (z0 + z1) / 2));
    }
  }

  // ── 안마당의 정원 ──
  // 이끼 둔덕은 바로 짓고, 디딤돌·돌·석등은 Blender 부품이, 나무·관목·풀은 거리 모델이 받아지면 그것으로 바꾼다.
  const gardens: { layout: ReturnType<typeof gardenLayout>; y: number }[] = [];
  const greenPlain = new Batcher();
  const garden = (rect: Rect, y: number) => {
    const layout = gardenLayout(rect);
    gardens.push({ layout, y });
    const stone = m(style.court?.stone ?? { tex: 'stone', color: 0x8f8a80, roughness: 0.95 });
    const moss = mat('grass', 0x6f8a4e, { roughness: 1 });
    const bark = mat('wood', 0x4a3829, { roughness: 0.9 });
    const leaf = mat('grass', 0x4f7440, { roughness: 1 });
    for (const mound of layout.mounds) {
      solid.add(moss, new SphereGeometry(mound.s, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.2, 1).translate(mound.x, y, mound.z));
    }
    for (const one of layout.stones) plain.add(stone, new BoxGeometry(1.1 * one.s, 0.07, 0.84 * one.s).rotateY(one.yaw).translate(one.x, y + 0.035, one.z));
    for (const rock of layout.rocks) plain.add(stone, new IcosahedronGeometry(rock.s * 0.6, 1).scale(1.2, 0.7, 1).rotateY(rock.yaw).translate(rock.x, y + rock.s * 0.3, rock.z));
    for (const { x: lx, z: lz, s } of layout.lanterns) {
      plain.cylinder(stone, lx, y, lz, 0.32 * s, 0.2 * s, 8);
      plain.cylinder(stone, lx, y + 0.2 * s, lz, 0.13 * s, 1.0 * s, 8);
      plain.box(glow(style.accent, 0.9), lx - 0.17 * s, y + 1.2 * s, lz - 0.17 * s, lx + 0.17 * s, y + 1.56 * s, lz + 0.17 * s);
      plain.cylinder(stone, lx, y + 1.56 * s, lz, 0.42 * s, 0.3 * s, 8, 0.08 * s);
    }
    const { tree } = layout;
    greenPlain.cylinder(bark, tree.x, y, tree.z, 0.26, 4.6, 10, 0.16);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const r = 1.5 + rand() * 0.9;
      greenPlain.add(leaf, new IcosahedronGeometry(1.4 + rand() * 0.6, 1).scale(1, 0.6, 1).translate(tree.x + Math.cos(a) * r, y + 5 + rand() * 1.6, tree.z + Math.sin(a) * r));
    }
    greenPlain.add(leaf, new IcosahedronGeometry(2, 1).scale(1, 0.62, 1).translate(tree.x, y + 6.9, tree.z));
  };

  // ── 가구와 글씨 ──
  const ink = style.ink;
  const addLabel = (lines: TextLine[], width: number, height: number, item: Furniture, options: { background?: string; align?: 'left' | 'center'; padding?: number; rule?: boolean; color?: string; lift?: number } = {}) => {
    const plane = textPlane(lines, { width, height, color: options.color ?? ink, background: options.background, align: options.align, padding: options.padding, rule: options.rule });
    const off = options.lift ?? 0.06;
    faceAlong(plane, item.position[0] + item.normal[0] * off, item.position[1], item.position[2] + item.normal[1] * off, item.normal);
    labels.add(plane);
    return plane;
  };
  const rand = seeded(museum.no.length * 97 + museum.name.length);

  // ── 현판과 안내판 (몸체는 Blender 부품, 글씨는 여기서 쓴다) ──
  const signs = style.signs;
  const signKit: SignKit | null = signs ? SIGN_KITS[signs.kit] : null;
  // 불 켜진 판은 조명에 번들거리지 않게 스스로 보이는 재질로 둔다.
  const signBoard = signs ? (signKit?.lit ? glow(typeof signs.board === 'number' ? signs.board : signs.board.color) : m(signs.board)) : null;
  const signFrame = signs?.frame ? m(signs.frame) : trim;
  const signFix = signs?.fix ? m(signs.fix) : metal;
  const boardInk = signs?.ink ?? ink;
  const boardSoft = signs?.inkSoft ?? style.inkSoft;
  /** 문 위에 거는 이름판. (x, z) 는 벽면에서 2 cm 나온 자리, cy 는 글씨 면 가운데의 높이. */
  const hangDoorSign = (text: string, size: DoorSize, x: number, cy: number, z: number, normal: [number, number]) => {
    if (!signs || !signKit || !signBoard) return;
    const { w, h } = signKit.sizes[size];
    const yaw = Math.atan2(normal[0], normal[1]);
    const at: [number, number, number] = [x - normal[0] * 0.019, cy, z - normal[1] * 0.019];
    const materials = { board: signBoard, frame: signFrame, iron: signFix, glow: glow(style.accent) };
    for (const part of signKit.parts) fittings.push({ model: `${signKit.door}_${size}_${part}`, material: materials[part], at, yaw, cast: part === 'board' || part === 'frame' });
    // 부품을 받기 전에 보이는 민 널
    plain.add(signBoard, new BoxGeometry(w, h, 0.03).translate(0, h / 2, signKit.doorFace - 0.02).rotateX(signKit.tilt).translate(0, -h / 2, 0).rotateY(yaw).translate(...at));
    const room = w - signKit.doorInset;
    const letter = fitSize(text, h * 0.56, room * 0.94);
    const plane = textPlane([{ text, size: letter, weight: style.font === 'sans' ? 600 : 700, font: style.font, tracking: spreadTracking(text, letter, room) }], { width: room + 0.08, height: h - 0.04, color: signs.letter, engrave: signKit.engrave, lit: !signKit.lit });
    plane.position.set(0, h / 2, signKit.doorFace);
    const lean = new Group();
    lean.rotation.x = signKit.tilt;
    lean.add(plane);
    const holder = new Group();
    holder.add(lean);
    faceAlong(holder, at[0], cy - h / 2, at[2], normal);
    labels.add(holder);
  };
  /** 틀에 든 안내판. 벽 기둥이 있으면 기둥 사이 칸의 가운데로 옮겨 건다. 돌려주는 것은 글 면의 가운데 자리. */
  const hangBoard = (kind: BoardKind, item: Furniture, cy: number, lines: TextLine[], options: { padding?: number; align?: 'left' | 'center'; after?: Parameters<typeof textPlane>[1]['after'] } = {}) => {
    const { w, h } = BOARDS[kind];
    const model = `${signKit!.board}_${kind}`;
    const [nx, nz] = item.normal;
    const bay = bayAt(item);
    // 틀까지 칸 안에 들어갈 때만 옮긴다.
    const fits = bay && bay.width >= w + signKit!.boardReach * 2;
    const x = nx === 0 && fits ? bay.centre : item.position[0];
    const z = nx !== 0 && fits ? bay.centre : item.position[2];
    const yaw = Math.atan2(nx, nz);
    const frame: [number, number, number] = [x, cy, z];
    fittings.push({ model, material: signFrame, at: frame, yaw, cast: false });
    if (signKit!.boardFix) fittings.push({ model: `${model}_fix`, material: signFix, at: frame, yaw, cast: false });
    const paper = textPlane(lines, { width: w, height: h, color: boardInk, background: signs!.paper, paper: signKit!.grain, lit: !signKit!.lit, align: options.align ?? 'left', padding: options.padding ?? 0.22, after: options.after });
    faceAlong(paper, x + nx * signKit!.boardFace, cy, z + nz * signKit!.boardFace, item.normal);
    labels.add(paper);
    return { x, z };
  };
  /** 안내판 오른쪽 아래에 층을 알리는 표시 */
  const seal = (text: string) => (ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, density: number) => {
    const side = 0.2 * density;
    const [sx, sy] = [canvas.width - 0.2 * density - side, canvas.height - 0.18 * density - side];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${side * 0.46}px ${FONTS[style.font]}`;
    if (signKit!.stamp === 'seal') {
      ctx.fillStyle = signs!.seal;
      ctx.globalAlpha = 0.9;
      ctx.fillRect(sx, sy, side, side);
      ctx.globalAlpha = 1;
      ctx.fillStyle = signs!.paper;
    } else if (signKit!.stamp === 'frame') {
      ctx.strokeStyle = signs!.seal;
      ctx.lineWidth = Math.max(2, side * 0.07);
      ctx.strokeRect(sx, sy, side, side);
      ctx.fillStyle = signs!.seal;
    } else {
      ctx.fillStyle = boardInk;
      ctx.font = `600 ${side * 0.6}px ${FONTS[style.font]}`;
    }
    ctx.fillText(text, sx + side / 2, sy + side / 2 + side * 0.03);
  };
  /** 벽에 붙는 것의 벽면 자리 (벽면에서 조금 띄워 둔 것을 되돌린다) */
  const onWall = (item: Furniture, lift: number): Furniture => ({ ...item, position: [item.position[0] - item.normal[0] * lift, item.position[1], item.position[2] - item.normal[1] * lift] });

  for (const item of plan.furniture) {
    const [x, y, z] = item.position;
    const [nx, nz] = item.normal;
    if (item.kind === 'bench') {
      const longX = nx === 0;
      const [hx, hz] = longX ? [1, 0.24] : [0.24, 1];
      plain.box(seat, x - hx, y + 0.38, z - hz, x + hx, y + 0.46, z + hz);
      for (const s of [-0.8, 0.8]) {
        const [px, pz] = longX ? [x + s, z] : [x, z + s];
        const [lx, lz] = longX ? [0.04, 0.2] : [0.2, 0.04];
        plain.box(metal, px - lx, y, pz - lz, px + lx, y + 0.38, pz + lz);
      }
      const yaw = longX ? 0 : Math.PI / 2;
      fittings.push({ model: 'bench_seat', material: seat, at: [x, y, z], yaw }, { model: 'bench_legs', material: metal, at: [x, y, z], yaw });
    } else if (item.kind === 'column') {
      const h = item.size[2];
      if (style.roundColumns) {
        solid.cylinder(m(style.column), x, y, z, 0.3, h, 20, museum.id === 'natura' ? 0.24 : 0.3);
        plain.cylinder(m(style.lobbyFloor), x, y, z, 0.42, 0.16, 20);
        if (style.columnKit) {
          const steel = m(style.columnKit.surface);
          fittings.push({ model: style.columnKit.base, material: steel, at: [x, y, z] }, { model: style.columnKit.cap, material: steel, at: [x, y + h, z] });
        } else fittings.push({ model: 'column_base', material: m(style.lobbyFloor), at: [x, y, z], scale: [1.5, 1.1, 1.5] });
        if (style.braces) fittings.push({ model: 'brace', material: m(style.braces), at: [x, y + h, z] });
      } else {
        solid.box(m(style.column), x - 0.3, y, z - 0.3, x + 0.3, y + h, z + 0.3);
        plain.box(m(style.column), x - 0.4, y, z - 0.4, x + 0.4, y + 0.36, z + 0.4);
        plain.box(m(style.column), x - 0.4, y + h - 0.4, z - 0.4, x + 0.4, y + h, z + 0.4);
        fittings.push({ model: 'pier_base', material: m(style.column), at: [x, y, z] }, { model: 'pier_cap', material: m(style.column), at: [x, y + h, z] });
      }
    } else if (item.kind === 'panel') {
      const w = item.size[0] / 2;
      shell.box(wall, x - w, y, z - 0.15, x + w, y + FLOOR_H, z + 0.15);
      shell.box(trim, x - w, y, z - 0.17, x + w, y + 0.14, z + 0.17);
    } else if (item.kind === 'lintel') {
      const [w, , full] = item.size;
      const [first, second, plainName] = item.text ?? [];
      if (signs) {
        const size: DoorSize = w <= 3.2 ? 's' : w >= 8 ? 'l' : 'm';
        const boardH = signKit!.sizes[size].h;
        // 보 아래에 들어가게 건다. 편액은 문 위의 벽에 바짝 올려 건다.
        const under = item.floor * FLOOR_H + CEILING - beamDepth - 0.08 - boardH / 2 - 0.1;
        const cy = size === 's' ? y : signs.kit === 'pyeonaek' ? under + 0.1 - (size === 'l' ? 0.1 : 0.09) : Math.min(y, under);
        hangDoorSign(plainName ?? first, size, x, cy, z, item.normal);
        continue;
      }
      // 천장에 보가 있으면 보 끝이 벽까지 닿아 글씨 윗부분을 가린다. 보 아래까지만 쓴다.
      const bottom = y - full / 2;
      const upper = beamDepth ? Math.min(y + full / 2, item.floor * FLOOR_H + CEILING - beamDepth - 0.08) : y + full / 2;
      const h = upper - bottom;
      // 줄어든 자리에서는 글씨가 차지하는 몫을 늘려 너무 작아지지 않게 한다.
      const big = Math.min(h * (h < full ? 0.5 : 0.42), (w * 0.9) / Math.max(4, first.length * 0.62));
      addLabel(
        [
          { text: first, size: big, weight: 600, tracking: /^[\x20-\x7e]+$/.test(first) ? 0.14 : 0.04, font: style.font, gap: h * 0.06 },
          { text: second ?? '', size: Math.min(big * 0.42, 0.16), weight: 400, tracking: 0.06, opacity: 0.72 },
        ],
        w,
        h,
        { ...item, position: [x, (bottom + upper) / 2, z] },
        { color: ink },
      );
    } else if (item.kind === 'graphic') {
      const [w, , h] = item.size;
      const [floor, title, subtitle, note] = item.text ?? [];
      if (signs) {
        hangBoard(
          'room',
          onWall(item, 0.02),
          y - 0.55,
          [
            { text: title, size: fitSize(title, 0.32, BOARDS.room.w - 0.56), weight: 700, font: style.font, gap: 0.16 },
            { text: subtitle, size: 0.12, weight: 500, color: boardSoft, gap: 0.07 },
            { text: note, size: 0.1, weight: 400, color: boardSoft },
          ],
          { padding: 0.26, after: seal(t(`${item.floor + 1}층`, `${item.floor + 1}F`)) },
        );
        continue;
      }
      addLabel(
        [
          { text: `${museum.no} ${museum.name}  ·  ${floor}`, size: 0.12, weight: 600, tracking: 0.18, color: style.inkSoft, gap: 0.2 },
          { text: title, size: title.length > 9 ? 0.38 : 0.5, weight: 700, font: style.font, gap: 0.12 },
          { text: subtitle, size: 0.15, weight: 400, color: style.inkSoft, gap: 0.22 },
          { text: note, size: 0.115, weight: 500, tracking: 0.04, color: style.inkSoft },
        ],
        w,
        h,
        item,
        { align: 'left', padding: 0.25, rule: true },
      );
    } else if (item.kind === 'directory') {
      const [w, , h] = item.size;
      if (signs) {
        // 세 층이 넘으면 글을 줄여 판 안에 다 넣는다.
        const k = plan.floors > 2 ? 0.76 : 1;
        const lines: TextLine[] = [{ text: FLOOR_GUIDE, size: 0.19 * k, weight: 700, font: style.font, gap: 0.1 * k }];
        for (let floor = plan.floors - 1; floor >= 0; floor--) {
          const here = floor === item.floor;
          const def = museum.floors[floor];
          const head = t(`${floor + 1}층  ${def.title}`, `${floor + 1}F  ${def.title}`);
          const rooms = def.rooms.map((room) => room.title).join(' · ');
          lines.push({ text: head, size: fitSize(head, 0.14 * k, BOARDS.directory.w - 0.44), weight: here ? 700 : 500, font: style.font, color: here ? signs.seal : boardInk, gap: 0.03 * k });
          lines.push({ text: rooms, size: fitSize(rooms, 0.08 * k, BOARDS.directory.w - 0.44), weight: 400, color: boardSoft, gap: 0.08 * k });
        }
        lines.push({ text: t(`${signs.sealName} 글씨가 지금 계신 층입니다`, `The floor in ${SEAL_EN[signs.sealName] ?? signs.sealName} is where you are`), size: 0.07 * k, weight: 400, color: boardSoft });
        lines.push({ text: OPEN_MAP, size: 0.07 * k, weight: 400, color: boardSoft });
        hangBoard('directory', item, y - 0.1, lines, { padding: 0.2 });
        continue;
      }
      solid.box(trim, x - (nx ? 0.05 : w / 2 + 0.06), y - h / 2 - 0.06, z - (nz ? 0.05 : w / 2 + 0.06), x + (nx ? 0.05 : w / 2 + 0.06), y + h / 2 + 0.06, z + (nz ? 0.05 : w / 2 + 0.06));
      const lines: TextLine[] = [
        { text: `${museum.no} ${museum.name}`, size: 0.1, weight: 600, tracking: 0.2, color: '#9aa3ad', gap: 0.03 },
        { text: FLOOR_GUIDE, size: 0.2, weight: 700, gap: 0.14 },
      ];
      for (let floor = plan.floors - 1; floor >= 0; floor--) {
        const here = floor === item.floor;
        const def = museum.floors[floor];
        lines.push({ text: `${floor + 1}F   ${def.title}${here ? t('   ● 현재 층', '   ● You are here') : ''}`, size: 0.135, weight: here ? 700 : 500, color: here ? `#${style.accent.toString(16).padStart(6, '0')}` : '#f2f2f0', gap: 0.02 });
        lines.push({ text: def.rooms.map((room) => room.title).join(' · '), size: 0.082, weight: 400, color: '#aab0b7', gap: 0.1 });
      }
      lines.push({ text: OPEN_MAP, size: 0.07, weight: 400, color: '#7d848c' });
      addLabel(lines, w, h, item, { background: '#14171b', align: 'left', padding: 0.2, color: '#f2f2f0', lift: 0.11 });
    } else if (item.kind === 'elevator') {
      const [w, , h] = item.size;
      // 문틀과 문짝 (서쪽 벽에 붙어 동쪽을 본다)
      solid.box(metal, x, y, z - w / 2 - 0.12, x + 0.2, y + h, z - w / 2);
      solid.box(metal, x, y, z + w / 2, x + 0.2, y + h, z + w / 2 + 0.12);
      solid.box(metal, x, y + h - 0.5, z - w / 2, x + 0.2, y + h, z + w / 2);
      const leaf = mat('metal', 0x9ea5ad, { roughness: 0.3, metalness: 0.9, bump: 0.15 });
      solid.box(leaf, x + 0.08, y, z - w / 2, x + 0.12, y + h - 0.5, z - 0.01);
      solid.box(leaf, x + 0.08, y, z + 0.01, x + 0.12, y + h - 0.5, z + w / 2);
      shell.box(glow(style.accent), x + 0.2, y + 1.15, z + w / 2 + 0.3, x + 0.215, y + 1.27, z + w / 2 + 0.38);
      addLabel(
        [
          { text: t(`엘리베이터 ${item.floor + 1}층`, `Elevator · ${item.floor + 1}F`), size: 0.17, weight: 600 },
        ],
        1.6,
        0.42,
        { ...item, position: [x + 0.2, y + h - 0.25, z] },
        { color: '#ffffff', lift: 0.01 },
      );
    } else if (item.kind === 'exit') {
      const [w, , h] = item.size;
      solid.box(trim, x - w / 2 - 0.12, y, z - 0.12, x - w / 2, y + h, z + 0.05);
      solid.box(trim, x + w / 2, y, z - 0.12, x + w / 2 + 0.12, y + h, z + 0.05);
      solid.box(trim, x - w / 2, y + h - 0.14, z - 0.12, x + w / 2, y + h, z + 0.05);
      // 문짝 두 장은 따로 움직인다 (나갈 때 로비 쪽으로 열린다). 그 뒤의 판에는 나가는 동안 문밖 거리를 비춘다.
      const hw = w / 2;
      const pane = glow(0xdfe9f2, 0.82);
      const leaves = [-1, 1].map((side) => {
        const pivot = new Group();
        pivot.position.set(x + side * hw, y, z - 0.06);
        const part = (material: Material, sx: number, sy: number, sz: number, cx: number, cy: number, cz: number, cast = true) => {
          const mesh = new Mesh(new BoxGeometry(sx, sy, sz).translate(-side * cx, cy, cz), material);
          mesh.castShadow = cast;
          pivot.add(mesh);
        };
        part(pane, hw, h - 0.24, 0.02, hw / 2, 0.1 + (h - 0.24) / 2, 0.01, false);
        part(metal, 0.06, h - 0.14, 0.06, 0.06, (h - 0.14) / 2, 0);
        part(metal, 0.03, h - 0.14, 0.06, hw - 0.015, (h - 0.14) / 2, 0);
        part(metal, hw, 0.1, 0.06, hw / 2, 0.05, 0);
        part(metal, 0.05, 0.55, 0.05, hw - 0.25, 1.225, -0.075);
        pivot.userData.side = side;
        return pivot;
      });
      const outside = new Mesh(new PlaneGeometry(w, h - 0.14).rotateY(Math.PI).translate(x, y + (h - 0.14) / 2, z - 0.03), pane);
      outside.name = 'exit-glass';
      outside.visible = false;
      group.add(outside, ...leaves);
      exit = {
        glass: outside,
        z: z - 0.03,
        setOpen(open) {
          for (const leaf of leaves) leaf.rotation.y = -leaf.userData.side * open * 1.45;
        },
      };
      if (signs) hangDoorSign(EXIT_TO_STREET, 'm', x, y + h + 0.5, z - WALL_T / 2 + 0.02, item.normal);
      else
        addLabel(
          [
            { text: EXIT_TO_STREET, size: 0.2, weight: 600, gap: 0.02 },
            { text: 'EXIT', size: 0.09, weight: 500, tracking: 0.4, opacity: 0.7 },
          ],
          3.2,
          0.6,
          { ...item, position: [x, y + h + 0.5, z] },
          { color: ink, lift: 0.03 },
        );
    } else if (item.kind === 'desk') {
      const [w, d, h] = item.size;
      solid.box(trim, x - w / 2, y, z + d / 2 - 0.1, x + w / 2, y + h, z + d / 2);
      solid.box(trim, x - w / 2, y, z - d / 2, x - w / 2 + 0.1, y + h, z + d / 2);
      solid.box(trim, x + w / 2 - 0.1, y, z - d / 2, x + w / 2, y + h, z + d / 2);
      solid.box(m(style.lobbyFloor), x - w / 2 - 0.05, y + h, z - d / 2, x + w / 2 + 0.05, y + h + 0.05, z + d / 2 + 0.05);
      shell.box(glow(style.strip), x - w / 2 + 0.1, y + 0.02, z + d / 2, x + w / 2 - 0.1, y + 0.05, z + d / 2 + 0.012);
      const face = -16 + WALL_T / 2;
      if (signs) {
        const front = textPlane([{ text: GUIDE_LABEL, size: 0.24, weight: 700, font: style.font, tracking: 0.5 }], { width: 2.4, height: 0.5, color: signs.kit === 'pyeonaek' ? signs.letter : style.sign, engrave: signKit!.engrave, lit: !signKit!.lit });
        faceAlong(front, x, y + 0.56, z + d / 2 + 0.012, item.normal);
        labels.add(front);
        // 데스크 뒤 벽의 이름판: 기둥 사이 한 칸 안에 건다.
        const board = hangBoard('name', { ...item, position: [x, y, face] }, y + 2.75, []);
        const back = face + signKit!.boardFace + 0.004;
        const emblem = emblemPlane(museum.id, 0.62, boardInk);
        emblem.position.set(board.x - 0.92, y + 2.75, back);
        labels.add(emblem);
        const name = textPlane(
          [
            { text: museum.title, size: fitSize(museum.title, 0.24, 1.66), weight: 700, font: style.font, gap: 0.05 },
            { text: museum.name, size: 0.105, weight: 500, tracking: 0.08, font: style.font, color: boardSoft },
          ],
          { width: 1.7, height: 0.9, color: boardInk, align: 'left' },
        );
        name.position.set(board.x + 0.4, y + 2.75, back);
        labels.add(name);
        continue;
      }
      addLabel(
        [
          { text: GUIDE_LABEL, size: 0.2, weight: 700, gap: 0.02 },
          { text: 'INFORMATION', size: 0.07, weight: 500, tracking: 0.3, opacity: 0.7 },
        ],
        2.4,
        0.5,
        { ...item, position: [x, y + 0.62, z + d / 2] },
        { color: style.sign, lift: 0.012 },
      );
      // 데스크 뒤 벽의 박물관 이름과 상징
      const emblem = emblemPlane(museum.id, 0.9, style.ink);
      emblem.position.set(4.9, y + 2.75, face + 0.07);
      labels.add(emblem);
      const name = textPlane(
        [
          { text: museum.name, size: 0.34, weight: 700, tracking: 0.16, font: style.font, gap: 0.03 },
          { text: museum.title, size: 0.13, weight: 400, color: style.inkSoft },
        ],
        { width: 2.3, height: 0.9, color: ink, align: 'left' },
      );
      name.position.set(6.65, y + 2.75, face + 0.07);
      labels.add(name);
    } else if (item.kind === 'ring') {
      const radius = item.size[0];
      const accent = glow(style.accent);
      shell.add(accent, new TorusGeometry(radius, 0.07, 8, 72).rotateX(Math.PI / 2).translate(x, y + FLOOR_H + 3.5, z), false);
      shell.add(accent, new TorusGeometry(radius * 0.66, 0.05, 8, 64).rotateX(Math.PI / 2).translate(x, y + FLOOR_H + 4.4, z), false);
      shell.add(glow(style.accent, 0.5), new RingGeometry(radius - 0.06, radius, 72).rotateX(-Math.PI / 2).translate(x, y + 0.012, z), false);
    } else if (item.kind === 'garden' && item.rect) {
      garden(item.rect, y);
    }
  }

  const shellGroup = shell.build({ cast: false, name: 'shell' });
  const solidGroup = solid.build({ cast: true, name: 'solid' });
  const plainGroup = plain.build({ cast: false, name: 'finish-plain' });
  const greenPlainGroup = greenPlain.build({ cast: true, name: 'garden-plain' });
  group.add(shellGroup, solidGroup, plainGroup, greenPlainGroup, labels);
  group.updateMatrixWorld(true);

  let disposed = false;
  /** 마당을 두르는 부품(주춧돌·난간·처마)과 정원의 돌을 얹는다. */
  const courtFinish = (finish: Batcher, parts: FacadeKit, court: NonNullable<InteriorStyle['court']>) => {
    const timber = m(court.timber);
    const stone = m(court.stone);
    const tile = mat(court.tile.tex, court.tile.color, { roughness: court.tile.roughness, doubleSide: true });
    const under = mat(court.timber.tex, court.timber.color, { roughness: court.timber.roughness, doubleSide: true });
    const put = (piece: CourtPiece) => {
      const geometry = parts.part(piece.model, 'body').clone().applyMatrix4(detailMatrix(piece));
      // 나무는 Blender 가 결 방향으로 펴 둔 UV 를 그대로 쓴다.
      if (piece.tone === 'timber') finish.add(timber, geometry, false);
      else finish.add(piece.tone === 'stone' ? stone : tile, geometry);
    };
    for (const rect of courts) {
      for (const piece of courtPieces(rect, plan.floors, courtDoors)) put(piece);
      // 모서리의 처마: 두 변의 지붕이 만나는 골. 토막이 비워 둔 네모를 세모 두 장으로 덮는다.
      const [x0, z0, x1, z1] = rect;
      const [low, high] = [tileY(top, COURT.eaveOut), tileY(top, -COURT.eaveBack)];
      for (const [cx, sx] of [[x0, 1], [x1, -1]] as const) {
        for (const [cz, sz] of [[z0, 1], [z1, -1]] as const) {
          const c = [cx + sx * COURT.eaveOut, low, cz + sz * COURT.eaveOut];
          const o = [cx - sx * COURT.eaveBack, high, cz - sz * COURT.eaveBack];
          const rn = [c[0], high, o[2]];
          const rw = [o[0], high, c[2]];
          for (const [material, drop] of [[tile, 0], [under, 0.14]] as const) {
            const g = new BufferGeometry();
            g.setAttribute('position', new Float32BufferAttribute([c, o, rn, c, rw, o].flatMap(([px, py, pz]) => [px, py - drop, pz]), 3));
            g.computeVertexNormals();
            finish.add(material, g);
          }
        }
      }
      // 용마루
      const b = COURT.eaveBack;
      finish.box(tile, x0 - b - 0.16, high - 0.1, z0 - b - 0.16, x1 + b + 0.16, high + 0.2, z0 - b + 0.16);
      finish.box(tile, x0 - b - 0.16, high - 0.1, z1 + b - 0.16, x1 + b + 0.16, high + 0.2, z1 + b + 0.16);
      finish.box(tile, x0 - b - 0.16, high - 0.1, z0 - b, x0 - b + 0.16, high + 0.2, z1 + b);
      finish.box(tile, x1 + b - 0.16, high - 0.1, z0 - b, x1 + b + 0.16, high + 0.2, z1 + b);
    }
    const light = glow(style.accent, 0.95);
    for (const { layout, y } of gardens) {
      for (const one of layout.stones) put({ model: one.model, tone: 'stone', at: [one.x, y, one.z], scale: [one.s, 1, one.s], yaw: one.yaw });
      for (const rock of layout.rocks) put({ model: rock.model, tone: 'stone', at: [rock.x, y - rock.s * 0.08, rock.z], scale: [rock.s, rock.s, rock.s], yaw: rock.yaw });
      for (const { x, z, s } of layout.lanterns) {
        put({ model: 'stone_lantern', tone: 'stone', at: [x, y, z], scale: [s, s, s] });
        // 불 켜진 창 네 곳
        for (let i = 0; i < 4; i++) {
          finish.add(light, new PlaneGeometry(0.2 * s, 0.24 * s).translate(0, 1.39 * s, 0.186 * s).rotateY((i * Math.PI) / 2).translate(x, y, z), false);
        }
      }
    }
  };
  // 거리 모델의 나무·관목·풀
  let streetKit: StreetKit | null = null;
  if (gardens.length && street) {
    street().then(
      (parts) => {
        if (disposed) return parts.dispose();
        streetKit = parts;
        type Inst = { p: [number, number, number]; s: number; yaw: number; c?: Color };
        const instanced = (geometry: BufferGeometry, material: Material, list: Inst[], cast = true) => {
          const mesh = new InstancedMesh(geometry, material, list.length);
          const matrix = new Matrix4();
          const turn = new Quaternion();
          const up = new Vector3(0, 1, 0);
          list.forEach((one, i) => {
            matrix.compose(new Vector3(...one.p), turn.setFromAxisAngle(up, one.yaw), new Vector3(one.s, one.s, one.s));
            mesh.setMatrixAt(i, matrix);
            if (one.c) mesh.setColorAt(i, one.c);
          });
          mesh.castShadow = cast;
          mesh.receiveShadow = cast;
          mesh.frustumCulled = false;
          return mesh;
        };
        const tint = seeded(77);
        const green = new Group();
        green.name = 'garden';
        try {
          for (const { layout, y } of gardens) {
            const { tree } = layout;
            const at: Inst = { p: [tree.x, y, tree.z], s: tree.s, yaw: tree.yaw, c: new Color().setHSL(0.24, 0.3, 0.86) };
            green.add(instanced(parts.part('tree_round_b', 'bark'), parts.barkMat, [at]), instanced(parts.part('tree_round_b', 'leaves'), parts.leafMat, [at]));
            const shrubs = layout.shrubs.map<Inst>(({ x, z, s, yaw }) => ({ p: [x, y + 0.5 * s, z], s: s * 0.75, yaw, c: new Color().setHSL(0.22 + tint() * 0.08, 0.3, 0.78 + tint() * 0.12) }));
            green.add(instanced(parts.part('shrub', 'leaves'), parts.leafMat, shrubs), instanced(parts.part('shrub', 'shrub_core'), mat(null, 0x2c4420, { roughness: 1 }), shrubs));
            const tufts = layout.tufts.map<Inst>(({ x, z, s, yaw }) => ({ p: [x, y, z], s, yaw, c: new Color().setHSL(0.27 + tint() * 0.06, 0.42 + tint() * 0.12, 0.17 + tint() * 0.08) }));
            green.add(instanced(parts.part('tuft', 'blade'), parts.bladeMat, tufts, false));
          }
        } catch (error) {
          console.warn('안마당에 거리 모델을 심지 못해 기본 모습으로 보입니다.', error);
          disposeGroup(green);
          return;
        }
        green.updateMatrixWorld(true);
        group.add(green);
        greenPlainGroup.visible = false;
      },
      (error) => console.warn('안마당의 나무 모델을 받지 못해 기본 모습으로 보입니다.', error),
    );
  }
  kit?.then(
    (parts) => {
      if (disposed) return;
      const tones = { frame: trim, lamp: track, metal };
      const finish = new Batcher();
      // 그림자를 드리우는 부품 (가구, 기둥, 안마당의 뼈대). 천장의 조명 기구는 드리우지 않는다.
      const heavy = new Batcher();
      try {
        if (style.court) courtFinish(heavy, parts, style.court);
        for (const one of fittings) (one.cast === false ? finish : heavy).add(one.material, parts.part(one.model, 'body').clone().applyMatrix4(detailMatrix(one)), !one.material.userData.grain);
        for (const piece of interiorFinish(plan, { beamDepth, beams: style.beams, panels: style.panels !== undefined })) {
          finish.add(tones[piece.tone], parts.part(piece.model, 'body').clone().applyMatrix4(detailMatrix(piece)));
          // 천장 조명의 빛나는 가운데
          if (piece.model === 'downlight') finish.add(strip, new CircleGeometry(0.066, 20).rotateX(Math.PI / 2).translate(piece.at[0], piece.at[1] - 0.005, piece.at[2]), false);
        }
      } catch (error) {
        console.warn(`${museum.id} 실내의 마감 부품을 얹지 못해 기본 모습으로 보입니다.`, error);
        disposeGroup(finish.build());
        disposeGroup(heavy.build());
        return;
      }
      for (const built of [finish.build({ cast: false, name: 'finish' }), heavy.build({ cast: true, name: 'finish-solid' })]) {
        built.updateMatrixWorld(true);
        group.add(built);
      }
      plainGroup.visible = false;
    },
    (error) => console.warn('실내 마감 부품을 받지 못해 기본 모습으로 보입니다.', error),
  );
  return {
    group,
    style,
    exit: exit!,
    dispose: () => {
      disposed = true;
      disposeGroup(group);
      streetKit?.dispose();
    },
  };
}
