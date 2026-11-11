// 거리와 박물관 내부가 함께 쓰는 만들기 도구: 절차 텍스처, 재질, 도형 모으기(Batcher), 글씨 판.
// 텍스처는 이 파일에서 캔버스로 직접 그린다. 바닥·벽에 많이 쓰는 재질은 Blender 로 만든
// 색·노멀·AO/거칠기 세트(public/street/tex, scripts/blender/textures.py)가 받아지면 그것으로 바뀐다.
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
  TextureLoader,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { assetUrl, pbrMaps, type PbrMap } from './assets';
import type { Quality } from './lighting';
import { seeded } from './types';

export type TexName = 'plaster' | 'concrete' | 'stone' | 'ashlar' | 'panel' | 'roof' | 'wood' | 'pavers' | 'asphalt' | 'grass' | 'tile' | 'metal' | 'gravel' | 'timber' | 'granite' | 'stucco';

/** 텍스처 한 장이 덮는 길이 (m). UV 는 m 단위로 만들고 repeat 로 맞춘다. */
const TEX_METRES: Record<TexName, number> = { plaster: 4, concrete: 4.8, stone: 3.2, ashlar: 4.8, panel: 4.8, roof: 1.6, wood: 3, pavers: 2.4, asphalt: 6, grass: 5, tile: 3.2, metal: 2, gravel: 3, timber: 2, granite: 2, stucco: 3 };
const PX = 512;

function speckle(ctx: CanvasRenderingContext2D, amount: number, seed: number) {
  const image = ctx.getImageData(0, 0, PX, PX);
  const rand = seeded(seed);
  for (let i = 0; i < image.data.length; i += 4) {
    const d = (rand() - 0.5) * 2 * amount;
    image.data[i] += d;
    image.data[i + 1] += d;
    image.data[i + 2] += d;
  }
  ctx.putImageData(image, 0, 0);
}
function blotches(ctx: CanvasRenderingContext2D, count: number, strength: number, seed: number) {
  const rand = seeded(seed);
  for (let i = 0; i < count; i++) {
    const x = rand() * PX;
    const y = rand() * PX;
    const r = 30 + rand() * 110;
    const dark = rand() < 0.5;
    // 이어 붙여도 티가 나지 않게 가장자리 너머에도 같이 그린다.
    for (const ox of [-PX, 0, PX]) {
      for (const oy of [-PX, 0, PX]) {
        if (x + ox + r < 0 || x + ox - r > PX || y + oy + r < 0 || y + oy - r > PX) continue;
        const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        g.addColorStop(0, dark ? `rgba(0,0,0,${strength})` : `rgba(255,255,255,${strength})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
    }
  }
}
const gray = (v: number) => `rgb(${v},${v},${v})`;

const DRAW: Record<TexName, (ctx: CanvasRenderingContext2D) => void> = {
  plaster(ctx) {
    ctx.fillStyle = gray(236);
    ctx.fillRect(0, 0, PX, PX);
    blotches(ctx, 26, 0.035, 11);
    speckle(ctx, 5, 12);
  },
  concrete(ctx) {
    ctx.fillStyle = gray(214);
    ctx.fillRect(0, 0, PX, PX);
    blotches(ctx, 46, 0.06, 21);
    // 거푸집 줄눈과 폼타이 자국
    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.lineWidth = 1.5;
    for (const v of [0, PX / 2]) {
      ctx.beginPath();
      ctx.moveTo(0, v + 0.75);
      ctx.lineTo(PX, v + 0.75);
      ctx.moveTo(v + 0.75, 0);
      ctx.lineTo(v + 0.75, PX);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    for (const x of [PX * 0.125, PX * 0.375, PX * 0.625, PX * 0.875]) {
      for (const y of [PX * 0.125, PX * 0.375, PX * 0.625, PX * 0.875]) {
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    speckle(ctx, 9, 22);
  },
  // 세트를 받기 전에는 가장 닮은 그림으로 보인다.
  panel(ctx) {
    DRAW.concrete(ctx);
  },
  roof(ctx) {
    // 기와: 세로로 둥근 골이 이어지고 가로로 겹친 줄이 보인다.
    const cols = 4;
    const w = PX / cols;
    for (let col = 0; col < cols; col++) {
      const g = ctx.createLinearGradient(col * w, 0, (col + 1) * w, 0);
      g.addColorStop(0, gray(96));
      g.addColorStop(0.2, gray(150));
      g.addColorStop(0.42, gray(236));
      g.addColorStop(0.64, gray(160));
      g.addColorStop(0.8, gray(100));
      g.addColorStop(1, gray(84));
      ctx.fillStyle = g;
      ctx.fillRect(col * w, 0, w, PX);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    for (let row = 0; row < 4; row++) ctx.fillRect(0, (row * PX) / 4, PX, 4);
    speckle(ctx, 8, 81);
  },
  ashlar(ctx) {
    // 큰 마름돌: 한 장(4.8 m)에 8단, 한 단에 4장
    const rand = seeded(35);
    const h = PX / 8;
    const w = PX / 4;
    for (let row = 0; row < 8; row++) {
      const shift = (row % 2) * (w / 2);
      for (let col = -1; col <= 4; col++) {
        ctx.fillStyle = gray(Math.round(214 + rand() * 16));
        ctx.fillRect(col * w + shift, row * h, w, h);
      }
    }
    blotches(ctx, 24, 0.035, 36);
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 3;
    for (let row = 0; row < 8; row++) {
      const shift = (row % 2) * (w / 2);
      ctx.beginPath();
      ctx.moveTo(0, row * h + 1.5);
      ctx.lineTo(PX, row * h + 1.5);
      for (let col = 0; col <= 4; col++) {
        ctx.moveTo(col * w + shift, row * h);
        ctx.lineTo(col * w + shift, (row + 1) * h);
      }
      ctx.stroke();
    }
  },
  stone(ctx) {
    const rand = seeded(31);
    const rows = 8;
    const h = PX / rows;
    for (let row = 0; row < rows; row++) {
      const cols = 4;
      const w = PX / cols;
      const shift = (row % 2) * (w / 2);
      for (let col = -1; col <= cols; col++) {
        ctx.fillStyle = gray(Math.round(206 + rand() * 30));
        ctx.fillRect(col * w + shift, row * h, w, h);
      }
    }
    blotches(ctx, 30, 0.04, 32);
    ctx.strokeStyle = 'rgba(0,0,0,0.26)';
    ctx.lineWidth = 2;
    for (let row = 0; row < rows; row++) {
      const w = PX / 4;
      const shift = (row % 2) * (w / 2);
      ctx.beginPath();
      ctx.moveTo(0, row * h + 1);
      ctx.lineTo(PX, row * h + 1);
      for (let col = 0; col <= 4; col++) {
        ctx.moveTo((col * w + shift) % PX, row * h);
        ctx.lineTo((col * w + shift) % PX, row * h + h);
      }
      ctx.stroke();
    }
    speckle(ctx, 7, 33);
  },
  wood(ctx) {
    const rand = seeded(41);
    const rows = 16;
    const h = PX / rows;
    for (let row = 0; row < rows; row++) {
      const offset = rand() * PX;
      const length = PX / 2;
      for (let piece = -1; piece < 3; piece++) {
        const x = piece * length + offset - PX / 2;
        const tone = Math.round(196 + rand() * 44);
        ctx.fillStyle = gray(tone);
        ctx.fillRect(x, row * h, length, h);
        // 나뭇결
        for (let streak = 0; streak < 9; streak++) {
          ctx.strokeStyle = `rgba(0,0,0,${0.03 + rand() * 0.07})`;
          ctx.lineWidth = 0.6 + rand();
          const y = row * h + rand() * h;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.bezierCurveTo(x + length * 0.3, y + (rand() - 0.5) * 5, x + length * 0.7, y + (rand() - 0.5) * 5, x + length, y);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(x, row * h, 1.5, h);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(0, row * h, PX, 1.5);
    }
    speckle(ctx, 4, 42);
  },
  pavers(ctx) {
    const rand = seeded(51);
    const rows = 12;
    const cols = 6;
    const h = PX / rows;
    const w = PX / cols;
    for (let row = 0; row < rows; row++) {
      const shift = (row % 2) * (w / 2);
      for (let col = -1; col <= cols; col++) {
        ctx.fillStyle = gray(Math.round(188 + rand() * 46));
        ctx.fillRect(col * w + shift + 1, row * h + 1, w - 2, h - 2);
      }
    }
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = gray(128);
    ctx.fillRect(0, 0, PX, PX);
    ctx.globalCompositeOperation = 'source-over';
    speckle(ctx, 10, 52);
  },
  asphalt(ctx) {
    ctx.fillStyle = gray(150);
    ctx.fillRect(0, 0, PX, PX);
    blotches(ctx, 30, 0.07, 61);
    speckle(ctx, 26, 62);
  },
  grass(ctx) {
    ctx.fillStyle = gray(176);
    ctx.fillRect(0, 0, PX, PX);
    blotches(ctx, 60, 0.09, 71);
    const rand = seeded(72);
    for (let i = 0; i < 5200; i++) {
      ctx.strokeStyle = rand() < 0.5 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.16)';
      ctx.lineWidth = 1;
      const x = rand() * PX;
      const y = rand() * PX;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 4, y - 3 - rand() * 5);
      ctx.stroke();
    }
    speckle(ctx, 12, 73);
  },
  tile(ctx) {
    // 바닥 타일: 한 장(1.6 m)에 4×4 장과 줄눈
    const rand = seeded(81);
    const cell = PX / 4;
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        ctx.fillStyle = gray(Math.round(214 + rand() * 18));
        ctx.fillRect(col * cell, row * cell, cell, cell);
      }
    }
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(i * cell - 1.5, 0, 3, PX);
      ctx.fillRect(0, i * cell - 1.5, PX, 3);
    }
    speckle(ctx, 6, 82);
  },
  metal(ctx) {
    ctx.fillStyle = gray(204);
    ctx.fillRect(0, 0, PX, PX);
    const rand = seeded(91);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = rand() < 0.5 ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(0, rand() * PX, PX, 0.6 + rand() * 1.4);
    }
  },
  gravel(ctx) {
    ctx.fillStyle = gray(190);
    ctx.fillRect(0, 0, PX, PX);
    const rand = seeded(101);
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = gray(Math.round(150 + rand() * 90));
      ctx.beginPath();
      ctx.ellipse(rand() * PX, rand() * PX, 2 + rand() * 4, 2 + rand() * 3, rand() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    speckle(ctx, 10, 102);
  },
  timber(ctx) {
    // 이음매 없이 가로(u)로 길게 이어지는 나뭇결
    ctx.fillStyle = gray(218);
    ctx.fillRect(0, 0, PX, PX);
    const rand = seeded(111);
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = rand() < 0.4 ? 'rgba(255,255,255,0.06)' : `rgba(0,0,0,${0.03 + rand() * 0.07})`;
      ctx.fillRect(0, rand() * PX, PX, 0.8 + rand() * 2.4);
    }
    speckle(ctx, 4, 112);
  },
  stucco(ctx) {
    ctx.fillStyle = gray(235);
    ctx.fillRect(0, 0, PX, PX);
  },
  granite(ctx) {
    ctx.fillStyle = gray(204);
    ctx.fillRect(0, 0, PX, PX);
    blotches(ctx, 30, 0.04, 121);
    speckle(ctx, 24, 122);
  },
};

/** Blender 로 만든 세트가 있는 재질. 받아지기 전이나 받지 못했을 때는 캔버스 그림으로 보인다. */
const PBR: ReadonlySet<TexName> = new Set<TexName>(['pavers', 'stone', 'ashlar', 'panel', 'roof', 'plaster', 'tile', 'metal', 'gravel', 'concrete', 'asphalt', 'grass', 'wood', 'timber', 'granite', 'stucco']);
export { assetUrl };
const pbrLoads = new Map<string, Promise<Texture | null>>();
/** 세트의 맵 한 장. 한 번만 받고, 받지 못하면 null (기본 그림으로 남는다). */
function loadPbrMap(name: TexName, suffix: PbrMap): Promise<Texture | null> {
  const key = `${name}:${suffix}`;
  let found = pbrLoads.get(key);
  if (!found) {
    found = new TextureLoader().loadAsync(assetUrl(`tex/${name}_${suffix}.webp`)).then(
      (map) => {
        map.wrapS = map.wrapT = RepeatWrapping;
        map.repeat.setScalar(1 / TEX_METRES[name]);
        map.anisotropy = anisotropy;
        if (suffix !== 'c') textures.set(key, map);
        return map;
      },
      (error) => {
        console.warn(`재질 텍스처(${name}_${suffix})를 받지 못해 기본 그림으로 보입니다.`, error);
        return null;
      },
    );
    pbrLoads.set(key, found);
  }
  return found;
}

/** 시작할 때 저장된 품질을 적용(setAssetQuality)하기 전에는 낮음으로 둔다. 낮음으로 시작하는 기기가 법선·ORM 맵을 받지 않게 한다. */
let assetQuality: Quality = 'low';
interface PbrUse {
  material: MeshStandardMaterial;
  tex: TexName;
  bump: number | undefined;
}
const pbrUses: PbrUse[] = [];
/** 품질에 맞게 법선·ORM 맵을 붙이거나 뗀다. 떼면 캔버스 요철(bump)로 돌아간다. */
function applyPbr(use: PbrUse) {
  const { material, tex, bump } = use;
  const detail = pbrMaps(assetQuality).includes('n');
  if (!detail) {
    if (!material.normalMap && !material.roughnessMap) return;
    material.normalMap = material.roughnessMap = material.aoMap = null;
    material.bumpMap = bump !== 0 ? material.map : null;
    material.needsUpdate = true;
    return;
  }
  void Promise.all([loadPbrMap(tex, 'n'), loadPbrMap(tex, 'orm')]).then(([normal, orm]) => {
    // 받는 사이에 품질이 낮아졌으면 붙이지 않는다.
    if (!normal || !orm || !pbrMaps(assetQuality).includes('n')) return;
    material.bumpMap = null;
    if (bump !== 0) {
      material.normalMap = normal;
      material.normalScale.setScalar((bump ?? 0.6) / 0.6);
    }
    material.roughnessMap = orm;
    material.aoMap = orm;
    material.needsUpdate = true;
  });
}
/** 품질 단계가 바뀌면 부른다. 이미 만든 재질에도 적용한다. */
export function setAssetQuality(quality: Quality) {
  if (quality === assetQuality) return;
  assetQuality = quality;
  for (const use of pbrUses) applyPbr(use);
}

const textures = new Map<string, Texture>();
let anisotropy = 4;
export function setAnisotropy(value: number) {
  anisotropy = value;
  for (const texture of textures.values()) {
    texture.anisotropy = value;
    texture.needsUpdate = true;
  }
}
export function texture(name: TexName): Texture {
  let found = textures.get(name);
  if (!found) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = PX;
    DRAW[name](canvas.getContext('2d', { willReadFrequently: true })!);
    found = new CanvasTexture(canvas);
    found.wrapS = found.wrapT = RepeatWrapping;
    found.repeat.setScalar(1 / TEX_METRES[name]);
    found.colorSpace = SRGBColorSpace;
    found.anisotropy = anisotropy;
    textures.set(name, found);
    if (PBR.has(name)) {
      const canvasMap = found;
      void loadPbrMap(name, 'c').then((color) => {
        if (!color) return;
        // 같은 텍스처 객체에 그림만 바꿔 끼운다 (이미 이 텍스처를 쓰는 재질이 그대로 따라온다).
        canvasMap.dispose();
        canvasMap.image = color.image;
        canvasMap.needsUpdate = true;
      });
    }
  }
  return found;
}

export interface MatOptions {
  roughness?: number;
  metalness?: number;
  /** 요철 세기 (0 이면 끔) */
  bump?: number;
  emissive?: number;
  emissiveIntensity?: number;
  opacity?: number;
  doubleSide?: boolean;
}
const materials = new Map<string, MeshStandardMaterial>();
/** 같은 값으로 부르면 같은 재질을 돌려준다 (draw call 과 셰이더를 아낀다). 앱이 끝날 때까지 살아 있다. */
export function mat(tex: TexName | null, color: number, options: MatOptions = {}): MeshStandardMaterial {
  const key = `${tex}|${color}|${JSON.stringify(options)}`;
  let found = materials.get(key);
  if (!found) {
    const map = tex ? texture(tex) : null;
    found = new MeshStandardMaterial({
      color,
      map,
      bumpMap: map && options.bump !== 0 ? map : null,
      bumpScale: options.bump ?? 0.6,
      roughness: options.roughness ?? 0.9,
      metalness: options.metalness ?? 0,
      emissive: options.emissive ?? 0x000000,
      emissiveIntensity: options.emissiveIntensity ?? 1,
      transparent: options.opacity !== undefined,
      opacity: options.opacity ?? 1,
      depthWrite: options.opacity === undefined,
      ...(options.doubleSide ? { side: DoubleSide } : {}),
    });
    // 통나무는 결이 부재의 긴 쪽으로 흐르도록 UV 를 입힌다 (Batcher 가 본다).
    if (tex === 'timber') found.userData.grain = true;
    materials.set(key, found);
    if (tex && PBR.has(tex)) {
      const use: PbrUse = { material: found, tex, bump: options.bump };
      pbrUses.push(use);
      applyPbr(use);
    }
  }
  return found;
}
const glows = new Map<string, MeshBasicMaterial>();
/** 스스로 빛나는 면 (조명 기구, 창) */
export function glow(color: number, opacity = 1): MeshBasicMaterial {
  const key = `${color}|${opacity}`;
  let found = glows.get(key);
  if (!found) {
    found = new MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, side: DoubleSide });
    glows.set(key, found);
  }
  return found;
}

/** 면의 방향에 맞춰 m 단위 UV 를 입힌다 (텍스처가 늘어나지 않게) */
export function worldUV<T extends BufferGeometry>(geometry: T): T {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    const ax = Math.abs(normal.getX(i));
    const ay = Math.abs(normal.getY(i));
    const az = Math.abs(normal.getZ(i));
    if (ay >= ax && ay >= az) {
      uv[i * 2] = position.getX(i);
      uv[i * 2 + 1] = position.getZ(i);
    } else if (ax >= az) {
      uv[i * 2] = position.getZ(i);
      uv[i * 2 + 1] = position.getY(i);
    } else {
      uv[i * 2] = position.getX(i);
      uv[i * 2 + 1] = position.getY(i);
    }
  }
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  return geometry;
}

/** 나무 부재 하나의 UV: u 가 부재의 가장 긴 쪽을 따라가, 결이 기둥에서는 세로로, 보에서는 가로로 흐른다. */
export function grainUV<T extends BufferGeometry>(geometry: T): T {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  const size = [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z];
  const long = size.indexOf(Math.max(...size));
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    const p = [position.getX(i), position.getY(i), position.getZ(i)];
    const n = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i)), Math.abs(normal.getZ(i))];
    const facing = n.indexOf(Math.max(...n));
    // 마구리(결을 가로지른 면)는 남은 두 축으로 입힌다.
    const [a, b] = facing === long ? [0, 1, 2].filter((axis) => axis !== long) : [long, 3 - long - facing];
    uv[i * 2] = p[a];
    uv[i * 2 + 1] = p[b];
  }
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  return geometry;
}

/** 재질별로 도형을 모았다가 한 메시씩으로 합친다 */
export class Batcher {
  private parts = new Map<Material, BufferGeometry[]>();

  /** 이미 제자리에 놓인 도형을 더한다. remap 이 참이면 UV 를 m 단위로 다시 입힌다. */
  add(material: Material, geometry: BufferGeometry, remap = true): this {
    let g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (remap || !g.getAttribute('uv')) g = material.userData.grain ? grainUV(g) : worldUV(g);
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    const list = this.parts.get(material);
    if (list) list.push(g);
    else this.parts.set(material, [g]);
    return this;
  }

  /** 양 끝 좌표로 상자를 더한다 */
  box(material: Material, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): this {
    const w = Math.abs(x1 - x0);
    const h = Math.abs(y1 - y0);
    const d = Math.abs(z1 - z0);
    if (w < 1e-4 || h < 1e-4 || d < 1e-4) return this;
    return this.add(material, new BoxGeometry(w, h, d).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
  }

  /** 가운데 (x, z), 바닥 y 에 놓인 상자. yaw 로 돌릴 수 있다. */
  block(material: Material, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0): this {
    const g = new BoxGeometry(w, h, d);
    if (yaw) g.rotateY(yaw);
    return this.add(material, g.translate(x, y + h / 2, z));
  }

  /** 가운데 (x, z), 바닥 y 에 선 원기둥 */
  cylinder(material: Material, x: number, y: number, z: number, radius: number, height: number, segments = 20, topRadius = radius): this {
    const g = new CylinderGeometry(topRadius, radius, height, segments);
    const uv = g.getAttribute('uv');
    const normal = g.getAttribute('normal');
    const position = g.getAttribute('position');
    for (let i = 0; i < uv.count; i++) {
      if (Math.abs(normal.getY(i)) > 0.9) uv.setXY(i, position.getX(i), position.getZ(i));
      else if (material.userData.grain) uv.setXY(i, uv.getY(i) * height, uv.getX(i) * Math.PI * 2 * radius);
      else uv.setXY(i, uv.getX(i) * Math.PI * 2 * radius, uv.getY(i) * height);
    }
    return this.add(material, g.translate(x, y + height / 2, z), false);
  }

  /** 위를 보는 평평한 판 */
  floor(material: Material, x0: number, z0: number, x1: number, z1: number, y: number, down = false): this {
    const g = new PlaneGeometry(Math.abs(x1 - x0), Math.abs(z1 - z0)).rotateX(down ? Math.PI / 2 : -Math.PI / 2);
    return this.add(material, g.translate((x0 + x1) / 2, y, (z0 + z1) / 2));
  }

  build(options: { cast?: boolean; receive?: boolean; name?: string } = {}): Group {
    const group = new Group();
    group.name = options.name ?? 'batch';
    for (const [material, list] of this.parts) {
      const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
      if (!merged) continue;
      if (list.length > 1) for (const g of list) g.dispose();
      const mesh = new Mesh(merged, material);
      const seeThrough = (material as MeshStandardMaterial).transparent;
      mesh.castShadow = (options.cast ?? true) && !seeThrough && !(material instanceof MeshBasicMaterial);
      mesh.receiveShadow = options.receive ?? true;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
    this.parts.clear();
    return group;
  }
}

// ── 글씨 ─────────────────────────────────────────────────────────────────────
export const FONTS = {
  sans: '"Pretendard", "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", "Helvetica Neue", Arial, sans-serif',
  serif: '"Iowan Old Style", "Palatino Linotype", "Noto Serif KR", "AppleMyungjo", Georgia, serif',
} as const;

export interface TextLine {
  text: string;
  /** 글자 높이 (m) */
  size: number;
  weight?: number;
  color?: string;
  font?: keyof typeof FONTS;
  /** 글자 사이 (em) */
  tracking?: number;
  /** 이 줄 아래 여백 (m) */
  gap?: number;
  opacity?: number;
}
export interface TextOptions {
  /** 판 크기 (m) */
  width: number;
  height: number;
  color?: string;
  background?: string;
  align?: 'left' | 'center';
  valign?: 'top' | 'middle';
  padding?: number;
  /** m 당 픽셀 */
  density?: number;
  /** 위쪽에 긋는 얇은 선 */
  rule?: boolean;
  /** 새긴 글씨처럼 보이게 글자 가장자리에 그늘과 빛을 넣는다 */
  engrave?: boolean;
  /** 바탕에 종이의 섬유와 얼룩을 넣는다 (background 가 있을 때) */
  paper?: boolean;
  /** 글씨를 다 쓴 뒤에 더 그린다 (도장 같은 것). density 는 m 당 픽셀. */
  after?: (ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, density: number) => void;
}

/** 종이 바탕: 흐린 얼룩, 가는 섬유, 가장자리의 옅은 그늘 */
function paperGrain(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const rand = seeded(width * 31 + height);
  for (let i = 0; i < 26; i++) {
    const [x, y, r] = [rand() * width, rand() * height, (0.12 + rand() * 0.3) * Math.max(width, height)];
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rand() < 0.5 ? 'rgba(90,60,20,0.035)' : 'rgba(255,255,255,0.05)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.lineWidth = 1;
  for (let i = 0; i < (width * height) / 900; i++) {
    const [x, y, a, len] = [rand() * width, rand() * height, rand() * Math.PI, 6 + rand() * 26];
    ctx.strokeStyle = rand() < 0.6 ? `rgba(110,80,40,${0.05 + rand() * 0.08})` : `rgba(255,255,255,${0.1 + rand() * 0.12})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a) * len * 0.5 + (rand() - 0.5) * 6, y + Math.sin(a) * len * 0.5 + (rand() - 0.5) * 6, x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
  const edge = Math.min(width, height) * 0.09;
  for (const [x0, y0, x1, y1] of [[0, 0, edge, 0], [width, 0, width - edge, 0], [0, 0, 0, edge], [0, height, 0, height - edge]]) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(70,45,15,0.16)');
    g.addColorStop(1, 'rgba(70,45,15,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
  }
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  if (ctx.measureText(text).width <= maxWidth) return [text];
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth || !current) current = next;
    else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 3);
}

export function textTexture(lines: TextLine[], options: TextOptions): CanvasTexture {
  const density = Math.min(options.density ?? 150, 2048 / Math.max(options.width, options.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(8, Math.round(options.width * density));
  canvas.height = Math.max(8, Math.round(options.height * density));
  const ctx = canvas.getContext('2d')!;
  if (options.background) {
    ctx.fillStyle = options.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (options.paper) paperGrain(ctx, canvas.width, canvas.height);
  }
  const pad = (options.padding ?? 0) * density;
  const maxWidth = canvas.width - pad * 2;
  const laid: { text: string; line: TextLine; px: number }[] = [];
  let total = 0;
  for (const line of lines) {
    if (!line.text) continue;
    const px = line.size * density;
    ctx.font = `${line.weight ?? 500} ${px}px ${FONTS[line.font ?? 'sans']}`;
    if ('letterSpacing' in ctx) (ctx as unknown as { letterSpacing: string }).letterSpacing = `${(line.tracking ?? 0) * px}px`;
    for (const text of fitText(ctx, line.text, maxWidth)) {
      laid.push({ text, line, px });
      total += px * 1.22 + (line.gap ?? 0) * density;
    }
  }
  let y = options.valign === 'top' ? pad : (canvas.height - total) / 2;
  if (options.rule) {
    ctx.fillStyle = options.color ?? '#ffffff';
    ctx.globalAlpha = 0.6;
    ctx.fillRect(pad, Math.max(2, y - 0.14 * density), Math.min(maxWidth, 0.5 * density), Math.max(2, 0.018 * density));
    ctx.globalAlpha = 1;
  }
  ctx.textBaseline = 'middle';
  ctx.textAlign = options.align === 'left' ? 'left' : 'center';
  for (const { text, line, px } of laid) {
    ctx.font = `${line.weight ?? 500} ${px}px ${FONTS[line.font ?? 'sans']}`;
    if ('letterSpacing' in ctx) (ctx as unknown as { letterSpacing: string }).letterSpacing = `${(line.tracking ?? 0) * px}px`;
    const tx = options.align === 'left' ? pad : canvas.width / 2;
    if (options.engrave) {
      // 빛이 위에서 온다: 파인 자리의 위쪽 가장자리는 그늘지고 아래쪽 가장자리는 빛을 받는다.
      const o = Math.max(1, px * 0.03);
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = '#000000';
      ctx.fillText(text, tx - o * 0.5, y + px * 0.61 - o, maxWidth);
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(text, tx + o * 0.5, y + px * 0.61 + o, maxWidth);
    }
    ctx.fillStyle = line.color ?? options.color ?? '#ffffff';
    ctx.globalAlpha = line.opacity ?? 1;
    ctx.fillText(text, tx, y + px * 0.61, maxWidth);
    y += px * 1.22 + (line.gap ?? 0) * density;
  }
  ctx.globalAlpha = 1;
  options.after?.(ctx, canvas, density);
  const result = new CanvasTexture(canvas);
  result.colorSpace = SRGBColorSpace;
  result.anisotropy = anisotropy;
  return result;
}

/**
 * 글씨가 적힌 판. 가운데가 원점이고 +z 를 본다.
 * lit 이 참이면 조명을 받는 판(간판), 아니면 스스로 보이는 글씨(벽 글씨·안내).
 */
export function textPlane(lines: TextLine[], options: TextOptions & { lit?: boolean }): Mesh {
  const map = textTexture(lines, options);
  const material = options.lit
    ? new MeshStandardMaterial({ map, roughness: options.paper ? 0.95 : 0.7, transparent: !options.background })
    : new MeshBasicMaterial({ map, transparent: !options.background, toneMapped: false });
  if (!options.background) material.depthWrite = false;
  const mesh = new Mesh(new PlaneGeometry(options.width, options.height), material);
  mesh.userData.ownsMaterial = true;
  return mesh;
}

/** 글자 옆면의 색: 어두운 글자는 빛을 받은 모서리처럼 밝게, 밝은 글자는 그늘진 옆면처럼 어둡게. */
export function sideColor(face: string): Color {
  const color = new Color(face);
  const lum = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
  return lum < 0.2 ? color.lerp(new Color(0xffffff), 0.22) : color.multiplyScalar(0.42);
}

/** 옆면을 쌓는 간격 (m) */
const LAYER_GAP = 0.012;

/**
 * 벽에서 depth 만큼 튀어나온 글자. 가운데가 원점이고 +z 를 보며, z = 0 이 벽이다.
 * 글꼴 도형 없이 같은 글자 그림을 겹겹이 쌓아 두께를 만든다: 벽에 깔리는 그림자, 오려 낸 옆면 여러 겹, 매끈한 앞면.
 */
export function raisedText(lines: TextLine[], options: TextOptions & { depth: number }): Group {
  const { width, height, depth } = options;
  const map = textTexture(lines, options);
  const group = new Group();
  const own = <T extends Mesh>(mesh: T, name: string) => {
    mesh.name = name;
    mesh.userData.ownsMaterial = true;
    group.add(mesh);
    return mesh;
  };

  // 벽에 닿는 그림자: 글자 바로 아래로 조금 내려와 깔린다.
  const shadow = own(new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ map, color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false })), 'shadow');
  shadow.position.set(depth * 0.35, -depth * 0.6, 0);
  shadow.renderOrder = -1;

  // 옆면: 벽 바로 앞에서 앞면 바로 뒤까지 쌓는다. 글자 모양만 쓰고 색은 한 가지로 칠한다.
  const count = Math.max(2, Math.ceil(depth / LAYER_GAP));
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let i = 0; i < count; i++) {
    const z = (depth * (i + 0.5)) / (count + 0.5);
    position.push(-width / 2, -height / 2, z, width / 2, -height / 2, z, width / 2, height / 2, z, -width / 2, height / 2, z);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  const stack = new BufferGeometry();
  stack.setAttribute('position', new Float32BufferAttribute(position, 3));
  stack.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  stack.setIndex(index);
  const side = new MeshBasicMaterial({ map, color: sideColor(options.color ?? '#ffffff'), alphaTest: 0.45, toneMapped: false });
  side.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.a *= texture2D( map, vMapUv ).a;');
  };
  side.customProgramCacheKey = () => 'raised-text-side';
  own(new Mesh(stack, side), 'sides');

  const face = own(new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false })), 'face');
  face.position.z = depth;
  return group;
}

/** 벽에 붙는 것을 (x, y, z) 에 놓고 normal(x, z) 쪽을 보게 한다 */
export function faceAlong<T extends Object3D>(object: T, x: number, y: number, z: number, normal: [number, number]): T {
  object.position.set(x, y, z);
  object.rotation.y = Math.atan2(normal[0], normal[1]);
  return object;
}

/** 그룹이 가진 도형과, 그 그룹만 쓰는 재질·텍스처를 치운다 (공용 재질은 남긴다) */
export function disposeGroup(root: Object3D) {
  root.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.geometry) return;
    mesh.geometry.dispose();
    if (mesh.userData.ownsMaterial) {
      const material = mesh.material as MeshBasicMaterial;
      material.map?.dispose();
      material.dispose();
    }
  });
  root.removeFromParent();
}
