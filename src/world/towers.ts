// 거리 둘레의 건물. 외벽은 Blender 로 만든 네 가지 세트(public/street/tex/tower_*)를 입힌다.
// 세트는 scripts/blender/textures.py 가 만든다 (외부 자료 없음). 받기 전이나 받지 못했을 때는 캔버스 그림으로 보인다.
import { CanvasTexture, Group, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, Texture, TextureLoader } from 'three';
import { assetUrl, pbrMaps } from './assets';
import type { Tower } from './districtPlan';
import { Batcher, disposeGroup } from './kit';
import type { Quality } from './lighting';
import { seeded } from './types';

/** 외벽 한 장의 크기 (m). 3 m 층 8개. */
const TILE = 24;
const PARAPET_HEIGHT = 0.9;
const PARAPET_THICK = 0.3;
const BASE_HEIGHT = 4.5;
const BASE_PROUD = 0.15;
/** 해질녘 켜진 창의 밝기 */
const DUSK_GLOW = 1.2;

interface Style {
  name: string;
  /** 세트를 받기 전의 벽 색 */
  fallback: number;
  /** 난간과 아랫단 */
  trim: number;
  /** 낮은 품질(ORM 없음)에서 쓰는 거칠기 */
  rough: number;
}
const STYLES: Style[] = [
  { name: 'tower_stone', fallback: 0xc2beb5, trim: 0x9c978d, rough: 0.9 },
  { name: 'tower_brick', fallback: 0xa98774, trim: 0x8d8982, rough: 0.9 },
  { name: 'tower_panel', fallback: 0xcfc6b6, trim: 0x7e8388, rough: 0.8 },
  { name: 'tower_glass', fallback: 0x8f949b, trim: 0x4a4f55, rough: 0.35 },
];

/** 건물의 tone (0..1) 으로 외벽 종류를 고른다. */
export const towerStyle = (tone: number): number => Math.floor(tone * STYLES.length) % STYLES.length;

export interface TowerBox {
  part: 'wall' | 'trim';
  /** x0, y0, z0, x1, y1, z1 */
  box: [number, number, number, number, number, number];
}

/** 건물 하나를 이루는 상자: 몸통, 옥상 난간 넷, 아랫단. */
export function towerBoxes(rect: Tower['rect'], height: number): TowerBox[] {
  const [x0, z0, x1, z1] = rect;
  const t = PARAPET_THICK;
  const top = height + PARAPET_HEIGHT;
  const boxes: TowerBox[] = [
    { part: 'wall', box: [x0, 0, z0, x1, height, z1] },
    { part: 'trim', box: [x0, height, z0, x1, top, z0 + t] },
    { part: 'trim', box: [x0, height, z1 - t, x1, top, z1] },
    { part: 'trim', box: [x0, height, z0 + t, x0 + t, top, z1 - t] },
    { part: 'trim', box: [x1 - t, height, z0 + t, x1, top, z1 - t] },
  ];
  if (height > BASE_HEIGHT) boxes.push({ part: 'trim', box: [x0 - BASE_PROUD, 0, z0 - BASE_PROUD, x1 + BASE_PROUD, BASE_HEIGHT, z1 + BASE_PROUD] });
  return boxes;
}

/** 세트를 받기 전의 벽: 창 8칸 × 8층을 그린 캔버스. lit 은 해질녘에 켜지는 창. */
function fallbackTextures(): { wall: Texture; lit: Texture } {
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
    map.repeat.setScalar(1 / TILE);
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

export interface Towers {
  group: Group;
  /** 해질녘이면 창에 불을 켠다. */
  setDusk(on: boolean): void;
  /** 낮은 품질에서는 색과 켜진 창만 입힌다 (법선·ORM 없음). */
  setQuality(quality: Quality): void;
  dispose(): void;
}

export function buildTowers(towers: Tower[], quality: Quality = 'medium'): Towers {
  const fallback = fallbackTextures();
  const owned: Texture[] = [fallback.wall, fallback.lit];
  const walls = STYLES.map(
    (style) => new MeshStandardMaterial({ color: style.fallback, map: fallback.wall, roughness: 0.9, emissive: 0xffffff, emissiveMap: fallback.lit, emissiveIntensity: 0 }),
  );
  const trims = STYLES.map((style) => new MeshStandardMaterial({ color: style.trim, roughness: 0.85 }));

  const batch = new Batcher();
  for (const tower of towers) {
    const style = towerStyle(tower.tone);
    for (const { part, box } of towerBoxes(tower.rect, tower.height)) batch.box(part === 'wall' ? walls[style] : trims[style], ...box);
  }
  const group = batch.build({ cast: false, name: 'towers' });

  let gone = false;
  let level = quality;
  const loads = new Map<string, Promise<Texture | null>>();
  const load = (style: Style, suffix: string): Promise<Texture | null> => {
    const key = `${style.name}_${suffix}`;
    let found = loads.get(key);
    if (!found) {
      found = new TextureLoader().loadAsync(assetUrl(`tex/${key}.webp`)).then(
        (map) => {
          if (gone) {
            map.dispose();
            return null;
          }
          map.wrapS = map.wrapT = RepeatWrapping;
          map.repeat.setScalar(1 / TILE);
          if (suffix === 'c' || suffix === 'e') map.colorSpace = SRGBColorSpace;
          map.anisotropy = 4;
          owned.push(map);
          return map;
        },
        (error) => {
          console.warn(`건물 외벽 텍스처(${key})를 받지 못해 기본 그림으로 보입니다.`, error);
          return null;
        },
      );
      loads.set(key, found);
    }
    return found;
  };

  /** 법선·ORM 을 품질에 맞게 붙이거나 뗀다. 색 세트가 입혀진 벽에만 붙인다. */
  const dressed = new Set<MeshStandardMaterial>();
  const applyDetail = (material: MeshStandardMaterial, style: Style) => {
    if (!dressed.has(material)) return;
    if (!pbrMaps(level).includes('n')) {
      if (!material.normalMap && !material.roughnessMap) return;
      material.normalMap = material.roughnessMap = material.aoMap = material.metalnessMap = null;
      material.roughness = style.rough;
      material.metalness = 0;
      material.needsUpdate = true;
      return;
    }
    void Promise.all([load(style, 'n'), load(style, 'orm')]).then(([normal, orm]) => {
      // 받는 사이에 품질이 낮아졌거나 치워졌으면 붙이지 않는다.
      if (gone || !normal || !orm || !pbrMaps(level).includes('n')) return;
      material.normalMap = normal;
      material.roughnessMap = material.aoMap = material.metalnessMap = orm;
      material.roughness = 1;
      material.metalness = 1;
      material.needsUpdate = true;
    });
  };

  STYLES.forEach((style, i) => {
    const material = walls[i];
    void Promise.all([load(style, 'c'), load(style, 'e')]).then(([color, lit]) => {
      // 색과 켜진 창은 창 자리가 맞아야 하므로 둘 다 받았을 때만 바꾼다.
      if (gone || !color || !lit) return;
      material.map = color;
      material.emissiveMap = lit;
      material.color.set(0xffffff);
      material.roughness = style.rough;
      material.needsUpdate = true;
      dressed.add(material);
      applyDetail(material, style);
    });
  });

  return {
    group,
    setDusk(on) {
      for (const material of walls) material.emissiveIntensity = on ? DUSK_GLOW : 0;
    },
    setQuality(next) {
      if (next === level) return;
      level = next;
      STYLES.forEach((style, i) => applyDetail(walls[i], style));
    },
    dispose() {
      gone = true;
      disposeGroup(group);
      for (const map of owned) map.dispose();
      for (const material of [...walls, ...trims]) material.dispose();
    },
  };
}
