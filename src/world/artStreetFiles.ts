// 예술의 거리(public/artstreet)에서 무엇을 받을지 정한다 (순수 계산, three 를 쓰지 않는다).
// 파일은 scripts/blender/artstreet.py 가 만들고, 품질별 목록은 그 스크립트가 쓴 load.json 에 있다.
import type { Quality } from './lighting';
import type { Environment } from './types';

export const artStreetUrl = (path: string): string => `${import.meta.env.BASE_URL}artstreet/${path}`;

/** 재질 그림의 종류: 색(c), 법선(n), ORM(R=AO, G=거칠기, B=금속) */
export type ArtMap = 'c' | 'n' | 'orm';
export interface Tier {
  /** 구운 빛 그림. {zone} 자리에 구역 이름이 들어간다. */
  light: string;
  maps: ArtMap[];
  /** 재질 그림의 이름 틀({material}, {map}). 없으면 tex/{material}_{map}.webp */
  tex?: string;
  /** 이 품질만 따로 받는 반사 그림. 없으면 common 의 것 */
  probe?: string;
}
const TEX = 'tex/{material}_{map}.webp';
export interface LoadList {
  /** 구운 빛 그림의 1.0 이 뜻하는 빛의 양 */
  lightRange: number;
  common: string[];
  /** 구운 빛을 따로 가진 구역 */
  zones: string[];
  low: Tier;
  medium: Tier;
  high: Tier;
  materials: string[];
}
export interface ArtStreetFileSet {
  scene: string;
  probe: string;
  sky: string;
  /** 구역 → 구운 빛 파일 */
  lights: Record<string, string>;
  textures: Record<string, Partial<Record<ArtMap, string>>>;
}

const MISSING = '예술의 거리 에셋을 찾을 수 없다';
const isNames = (value: unknown): value is string[] => Array.isArray(value) && value.every((one) => typeof one === 'string');
const isTier = (value: unknown): value is Tier => {
  const tier = value as Tier | null;
  const optional = (value: unknown): boolean => value === undefined || typeof value === 'string';
  return typeof tier === 'object' && tier !== null && typeof tier.light === 'string' && isNames(tier.maps) && optional(tier.tex) && optional(tier.probe);
};

/** load.json 을 받아 모양을 확인한다. 200 이 아니거나 모양이 틀리면 이유를 담아 던진다. */
export async function readLoadList(fetchFn: typeof fetch = fetch): Promise<LoadList> {
  const response = await fetchFn(artStreetUrl('load.json'));
  if (!response.ok) throw new Error(`${MISSING} (load.json: ${response.status})`);
  let raw: Record<string, unknown>;
  try {
    raw = (await response.json()) as Record<string, unknown>;
  } catch {
    // 파일이 없을 때 개발 서버는 404 대신 index.html 을 준다.
    throw new Error(`${MISSING} (load.json 이 JSON 이 아니다)`);
  }
  const wrong = (key: string): Error => new Error(`load.json 의 ${key} 가 없거나 모양이 틀리다`);
  if (typeof raw.lightRange !== 'number' || !(raw.lightRange > 0)) throw wrong('lightRange');
  if (!isNames(raw.common)) throw wrong('common');
  if (!isNames(raw.zones) || raw.zones.length === 0) throw wrong('zones');
  for (const tier of ['low', 'medium', 'high']) if (!isTier(raw[tier])) throw wrong(tier);
  if (!isNames(raw.materials)) throw wrong('materials');
  return raw as unknown as LoadList;
}

/** 4k 구운 빛을 올릴 수 있는 기기의 최소 텍스처 한도 */
const LIGHT_4K = 4096;

/** 그 품질에서 받을 파일. 높음이라도 기기가 4096 텍스처를 못 올리면 구운 빛만 보통의 것을 쓴다. */
export function filesFor(list: LoadList, quality: Quality, maxTextureSize: number): ArtStreetFileSet {
  const common = (extension: string): string => {
    const found = list.common.find((name) => name.endsWith(extension));
    if (!found) throw new Error(`load.json 의 common 에 ${extension} 파일이 없다`);
    return found;
  };
  const tier = list[quality];
  const light = quality === 'high' && maxTextureSize < LIGHT_4K ? list.medium.light : tier.light;
  const lights = Object.fromEntries(list.zones.map((zone) => [zone, light.replace('{zone}', zone)]));
  const textures: ArtStreetFileSet['textures'] = {};
  for (const material of list.materials) {
    textures[material] = Object.fromEntries(tier.maps.map((map) => [map, (tier.tex ?? TEX).replace('{material}', material).replace('{map}', map)]));
  }
  return { scene: common('.glb'), probe: tier.probe ?? common('.hdr'), sky: common('.webp'), lights, textures };
}

/** 한 품질에서 받는 구운 빛과 재질 그림의 이름 */
export const texturesOf = (files: ArtStreetFileSet): string[] => [
  ...Object.values(files.lights),
  ...Object.values(files.textures).flatMap((maps) => Object.values(maps)),
];

/** 색 그림(c)의 이름: sRGB 로 읽어야 하는 것. 이름 틀이 품질마다 달라 이름의 꼬리로는 가릴 수 없다. */
export const colorMapsOf = (files: ArtStreetFileSet): Set<string> =>
  new Set(Object.values(files.textures).flatMap((maps) => (maps.c ? [maps.c] : [])));

/** 품질을 바꿀 때 새로 받아야 하는 파일만 (이미 가진 것은 뺀다). have 가 없으면 장면·반사·하늘까지 모두다. */
export function filesToFetch(have: ArtStreetFileSet | null, want: ArtStreetFileSet): string[] {
  if (!have) return [want.scene, want.probe, want.sky, ...texturesOf(want)];
  const had = new Set(texturesOf(have));
  return texturesOf(want).filter((name) => !had.has(name));
}

/** 구운 빛이 주인공이므로 실시간 빛은 거의 없다. 화면 모드(밝게·어둡게)와 무관하다. */
export const ART_STREET_ENV: Environment = {
  indoor: false,
  // 해 질 녘의 옅고 따뜻한 연무. 멀리 있는 것이 이 색으로 스며든다.
  background: 0xf2d3a0,
  fog: 0xf2d3a0,
  fogNear: 70,
  fogFar: 520,
  hemiSky: 0xbfd0e6,
  hemiGround: 0x8a7458,
  hemi: 0.1,
  sun: 0xffffff,
  sunIntensity: 0,
  sunDir: [0, 1, 0],
  exposure: 1.3,
  bloom: 0.15,
  spot: 0xffe2b8,
};
