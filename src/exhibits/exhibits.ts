// 전시대·진열장·명판과 유물 모델. 들어간 박물관의 것만 만들고,
// 모델은 플레이어 근처의 것만 불러와 멀어지면 메모리에서 내린다.
import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ExhibitInfo } from '../data/catalog';
import { modelUrl } from '../data/modelUrl';
import type { MuseumId } from '../data/museums';
import { PALETTES, type Theme } from '../ui/theme';
import type { InteriorStyle } from '../world/interior';
import { textPlane, type TextLine } from '../world/kit';
import type { InteriorPlan, Slot } from '../world/plan';
import { fitTransform } from './fitTransform';
import { prepareModel } from './modelFixes';
import type { ModelReply, ModelRequest } from './modelWorker';

const LOAD_RADIUS = 24;
const UNLOAD_RADIUS = 30;
const LABEL_RADIUS = 13;
const MAX_LOADED = 32;
const MAX_CONCURRENT = 3;
const PICK_DISTANCE = 6;
/** 화면에서 직접 눌러 고를 수 있는 거리 */
export const TAP_DISTANCE = 16;
const UPDATE_INTERVAL = 0.25;
/** 다른 층의 유물은 이만큼 더 멀리 있는 것으로 친다 (높이 1 m 당) */
const FLOOR_PENALTY = 1.5;
const PLATE = 0.04;
const LABEL = { width: 0.64, height: 0.42, y: 0.84, tilt: 0.95, gap: 0.32 };
const MAX_SPOTS = 4;

type Entry = { state: 'loading' | 'loaded' | 'failed'; wanted: boolean; object: THREE.Object3D | null };

export interface Exhibits {
  /** 들어간 박물관의 전시를 올린다. null 이면 모두 치운다 (거리로 나왔을 때). */
  setPlan(plan: InteriorPlan | null, style?: InteriorStyle): void;
  /** 플레이어 위치(발)에 맞춰 불러올 모델과 내릴 모델을 정한다 */
  update(playerPos: THREE.Vector3, dt?: number): void;
  /** 조준선이 닿은 6m 이내의 유물 */
  pick(raycaster: THREE.Raycaster): ExhibitInfo | null;
  /** 광선이 닿은 maxDistance 이내의 유물과 거리 */
  pickHit(raycaster: THREE.Raycaster, maxDistance: number): { info: ExhibitInfo; distance: number } | null;
  /** 발 위치에서 가장 가까운 유물 (maxDistance 이내, 같은 층) */
  nearest(playerPos: THREE.Vector3, maxDistance: number): ExhibitInfo | null;
  /** 불러온 모델. 아직 없거나 실패했으면 null */
  getObject(id: string): THREE.Object3D | null;
  /** 유물이 놓인 자리 */
  slotOf(id: string): Slot | null;
  /** 가리킨 전시대를 밝힌다 */
  highlight(id: string | null): void;
  /** 텍스처 최대 크기 (품질 단계에 따라) */
  maxTextureSize: number;
  /** 텍스처를 미리 GPU 에 올리는 함수 (renderer.initTexture). 있으면 모델을 보이기 전에 한 프레임에 한 장씩 올린다 */
  uploadTexture: ((texture: THREE.Texture) => void) | null;
  /** 유물을 비추는 실제 조명의 수 (0 이면 끔) */
  spots: number;
  /** 화면 모드와 조명 색에 맞춰 유물 밝기를 바꾼다 */
  setTheme(theme: Theme, spotColor?: number, spotLevel?: number, poolLevel?: number): void;
  readonly loadedCount: number;
}

interface Look {
  base: number;
  plate: number;
  panel: number;
  card: string;
  ink: string;
  soft: string;
}
/** 박물관마다 다른 전시대의 색 */
const LOOKS: Record<MuseumId, Look> = {
  cosmos: { base: 0x1d2128, plate: 0x343a44, panel: 0x161a20, card: '#12151a', ink: '#eaf3ff', soft: '#8fb6dc' },
  natura: { base: 0xe6dfd0, plate: 0xf4efe4, panel: 0x5f6b4c, card: '#f4efe4', ink: '#2a2620', soft: '#6f6657' },
  atelier: { base: 0xdcd9d3, plate: 0xe4e1db, panel: 0xcfcbc3, card: '#efede8', ink: '#1c1b1a', soft: '#6d6a65' },
  archive: { base: 0xe2dacb, plate: 0xf0eadc, panel: 0x4a3a2c, card: '#f3eee2', ink: '#2a231b', soft: '#75695a' },
  heritage: { base: 0xe9e1cf, plate: 0xf5efe0, panel: 0x6b3b2a, card: '#f6f0e2', ink: '#2b211a', soft: '#7a6654' },
  salon: { base: 0x3a2a26, plate: 0x4a3832, panel: 0x2c1f1c, card: '#f3ecdd', ink: '#2a211b', soft: '#7a6a58' },
};

function disposeObject(object: THREE.Object3D) {
  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    mesh.geometry?.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) {
          (value.image as ImageBitmap | undefined)?.close?.();
          value.dispose();
        }
      }
      material.dispose();
    }
  });
}

/**
 * 유물 모델을 화면에 올리기 전의 무거운 계산을 맡는 워커 (modelWorker.ts).
 *
 * 텍스처를 기본 로더로 받거나 빠진 법선을 그 자리에서 계산하면 화면을 그리는 스레드가 수십 ms 씩 붙잡혀서,
 * 걷는 동안 유물이 나타날 때마다 화면이 멈칫하고 가까운 벽과 기둥이 떨려 보였다.
 */
function modelWorker() {
  let worker: Worker | null = null;
  let nextId = 0;
  const waiting = new Map<number, { resolve: (reply: ModelReply) => void; reject: (error: unknown) => void }>();
  const start = () => {
    const made = new Worker(new URL('./modelWorker.ts', import.meta.url), { type: 'module' });
    made.onmessage = ({ data }: MessageEvent<ModelReply>) => {
      const job = waiting.get(data.id);
      waiting.delete(data.id);
      if ('error' in data) job?.reject(new Error(data.error));
      else job?.resolve(data);
    };
    made.onerror = () => {
      for (const job of waiting.values()) job.reject(new Error('모델 워커가 멈췄습니다'));
      waiting.clear();
      worker = null;
    };
    return made;
  };
  const ask = (request: ModelRequest) =>
    new Promise<ModelReply>((resolve, reject) => {
      waiting.set(request.id, { resolve, reject });
      (worker ??= start()).postMessage(request);
    });
  return {
    /** 그림 파일을 풀어 긴 변이 maxSize 이하인 비트맵으로 */
    async texture(blob: Blob, maxSize: number): Promise<ImageBitmap> {
      const reply = await ask({ id: nextId++, kind: 'texture', blob, maxSize });
      if (!('bitmap' in reply)) throw new Error('텍스처를 풀지 못했습니다');
      return reply.bitmap;
    },
    /** 법선이 없는 메시에 법선을 만들어 붙인다. 워커에 맡길 수 없는 형식은 그대로 둔다 (prepareModel 이 마저 한다). */
    async addNormals(object: THREE.Object3D): Promise<void> {
      const jobs: Promise<void>[] = [];
      const seen = new Set<THREE.BufferGeometry>();
      object.traverse((child) => {
        const geometry = (child as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
        if (!geometry || seen.has(geometry) || geometry.getAttribute('normal')) return;
        seen.add(geometry);
        const position = geometry.getAttribute('position');
        const index = geometry.getIndex();
        const indices = index ? index.array : null;
        if (!(position instanceof THREE.BufferAttribute) || !(position.array instanceof Float32Array) || position.itemSize !== 3) return;
        if (indices && !(indices instanceof Uint16Array) && !(indices instanceof Uint32Array)) return;
        jobs.push(
          ask({ id: nextId++, kind: 'normals', position: position.array, index: indices }).then(
            (reply) => {
              if ('normals' in reply) geometry.setAttribute('normal', new THREE.BufferAttribute(reply.normals, 3));
            },
            () => {}, // 실패하면 prepareModel 이 그 자리에서 계산한다.
          ),
        );
      });
      await Promise.all(jobs);
    },
  };
}

/** 유물 텍스처를 받는 로더: 그림을 워커에서 풀고 쓸 크기로 맞춘 뒤 넘겨받는다. */
function sizedTextureLoader(worker: ReturnType<typeof modelWorker>, maxSize: () => number) {
  const decode = async (url: string) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`텍스처를 받지 못했습니다 (${response.status})`);
    return worker.texture(await response.blob(), maxSize());
  };
  return {
    isImageBitmapLoader: true,
    load(url: string, onLoad: (image: ImageBitmap) => void, _onProgress: unknown, onError: (error: unknown) => void) {
      decode(url).then(onLoad, onError);
    },
  };
}

/** 모델의 텍스처를 한 프레임에 한 장씩 GPU 에 올린다 (큰 텍스처 여러 장이 한 프레임에 몰리면 그 프레임이 길어진다). */
async function uploadTextures(object: THREE.Object3D, upload: (texture: THREE.Texture) => void): Promise<void> {
  const textures = new Set<THREE.Texture>();
  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const material of materials) for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
  });
  for (const texture of textures) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
    upload(texture);
  }
}

/** 큰 텍스처를 줄여 GPU 메모리를 아낀다 (비트맵을 못 쓰는 브라우저용. 그 밖에는 받을 때 이미 맞는 크기다) */
function shrinkTextures(object: THREE.Object3D, maxSize: number) {
  const seen = new Set<THREE.Texture>();
  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (!(value instanceof THREE.Texture) || seen.has(value)) continue;
        seen.add(value);
        const image = value.image as { width?: number; height?: number; close?: () => void } | undefined;
        if (!image?.width || !image.height || Math.max(image.width, image.height) <= maxSize) continue;
        const ratio = maxSize / Math.max(image.width, image.height);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * ratio));
        canvas.height = Math.max(1, Math.round(image.height * ratio));
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        ctx.drawImage(image as CanvasImageSource, 0, 0, canvas.width, canvas.height);
        image.close?.();
        value.image = canvas;
        value.needsUpdate = true;
      }
    }
  });
}

/** 전시 조명을 받은 것처럼 모델 자체를 조금 밝힌다 (모든 유물에 실시간 광원을 두지 않기 위해) */
function spotlight(object: THREE.Object3D, glow: [number, number]) {
  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    mesh.castShadow = false;
    const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const material of materials) {
      const standard = material as THREE.MeshStandardMaterial;
      if (!standard.isMeshStandardMaterial) continue;
      standard.emissiveIntensity = standard.map ? glow[0] : glow[1];
      if (standard.emissiveMap) continue;
      if (standard.map) {
        standard.emissiveMap = standard.map;
        standard.emissive.set(0xffffff);
      } else {
        // 텍스처 없는 모델은 음영으로 형태가 읽히도록 조금만 밝힌다.
        standard.emissive.copy(standard.color);
      }
    }
  });
}

const PERIOD_FACTS = ['제작 시기', '연대', '지질 시대', '채집일'];
const MATERIAL_FACTS = ['재질', '재료'];
const fact = (info: ExhibitInfo, names: string[]): string => {
  for (const name of names) {
    const found = info.facts.find(([key]) => key === name);
    if (found?.[1]) return found[1];
  }
  return '';
};

/** 명판에 적는 줄: 유물명, 시대, 재질, 출처 (자료에 있는 것만) */
export function labelLines(info: ExhibitInfo): { title: string; details: string[]; source: string } {
  return {
    title: info.titleLocal,
    details: [fact(info, PERIOD_FACTS), fact(info, MATERIAL_FACTS)].filter(Boolean),
    source: `${info.holderLocal} · ${info.licenseLabel}`,
  };
}

export function createExhibits(scene: THREE.Scene, catalog: ExhibitInfo[]): Exhibits {
  const infoById = new Map(catalog.map((info) => [info.id, info]));
  const group = new THREE.Group();
  group.name = 'exhibits';
  scene.add(group);

  // 모든 박물관이 함께 쓰는 도형과 재질
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitPlane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const baseMaterial = new THREE.MeshStandardMaterial({ roughness: 0.82 });
  const plateMaterial = new THREE.MeshStandardMaterial({ roughness: 0.6 });
  const panelMaterial = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  const metalMaterial = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.4, metalness: 0.8 });
  const glassMaterial = new THREE.MeshStandardMaterial({
    color: 0xdfeaf0,
    roughness: 0.04,
    metalness: 0.1,
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
  });
  const poolCanvas = document.createElement('canvas');
  poolCanvas.width = poolCanvas.height = 128;
  const poolCtx = poolCanvas.getContext('2d')!;
  const gradient = poolCtx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(255,240,222,0.5)');
  gradient.addColorStop(0.35, 'rgba(255,240,222,0.24)');
  gradient.addColorStop(1, 'rgba(255,240,222,0)');
  poolCtx.fillStyle = gradient;
  poolCtx.fillRect(0, 0, 128, 128);
  const poolMaterial = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(poolCanvas),
    transparent: true,
    opacity: 0.4,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // 가리킨 전시대 윗면을 두르는 밝은 테두리
  // 가리킨 유물 표시: 받침 윗면 가장자리를 두르는 가는 테 (면 전체를 덮지 않는다)
  const ringMaterial = new THREE.MeshBasicMaterial();
  const ring = new THREE.Group();
  const ringBars = [0, 1, 2, 3].map(() => new THREE.Mesh(unitBox, ringMaterial));
  ring.add(...ringBars);
  ring.visible = false;
  group.add(ring);

  // 가까운 유물 몇 점만 실제 조명으로 비춘다.
  const spots: THREE.SpotLight[] = [];
  for (let i = 0; i < MAX_SPOTS; i++) {
    const light = new THREE.SpotLight(0xffffff, 0, 11, 0.52, 0.7, 1.6);
    light.visible = false;
    group.add(light, light.target);
    spots.push(light);
  }

  const draco = new DRACOLoader().setDecoderPath('/draco/');
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const canWork = typeof Worker !== 'undefined';
  const worker = modelWorker();
  loader.register((parser) => {
    const textures = parser as unknown as { textureLoader: { isImageBitmapLoader?: boolean } };
    if (canWork && textures.textureLoader.isImageBitmapLoader) textures.textureLoader = sizedTextureLoader(worker, () => api.maxTextureSize);
    return { name: 'MUSEUM_sized_textures' };
  });
  let active = 0;
  let queue: Slot[] = [];
  let timer = UPDATE_INTERVAL;
  let modelGlow = PALETTES.dark.glow;
  let spotCount = 0;
  let spotLevel = 1;

  let slots: Slot[] = [];
  let slotById = new Map<string, Slot>();
  let entries = new Map<string, Entry>();
  let labels = new Map<string, THREE.Mesh>();
  let look = LOOKS.atelier;
  let fixtures: THREE.InstancedMesh[] = [];

  const yawOf = (slot: Slot) => Math.atan2(slot.facing[0], slot.facing[1]);
  const top = (slot: Slot) => slot.position[1] + slot.stand[2] + (slot.display === 'large' ? 0 : PLATE);

  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const tilt = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const point = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3(1, 0, 0);

  function instanced(geometry: THREE.BufferGeometry, material: THREE.Material, list: Slot[], place: (slot: Slot) => THREE.Matrix4, shadows = true) {
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach((slot, index) => mesh.setMatrixAt(index, place(slot)));
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    // 방 여러 개에 흩어져 있어 한 덩어리로는 시야 판정을 할 수 없다.
    mesh.frustumCulled = false;
    fixtures.push(mesh);
    group.add(mesh);
  }
  /** 받침 기준으로 (옆, 위, 앞) 만큼 떨어진 자리에 (w, h, d) 크기 상자 */
  const boxAt = (slot: Slot, right: number, y: number, forward: number, w: number, h: number, d: number) => {
    const [fx, fz] = slot.facing;
    quaternion.setFromAxisAngle(up, yawOf(slot));
    point.set(slot.position[0] + fx * forward + fz * right, slot.position[1] + y + h / 2, slot.position[2] + fz * forward - fx * right);
    return matrix.compose(point, quaternion, scale.set(w, h, d));
  };
  const labelPose = (slot: Slot, lift: number) => {
    const [fx, fz] = slot.facing;
    const out = slot.stand[1] / 2 + LABEL.gap;
    quaternion.setFromAxisAngle(up, yawOf(slot)).multiply(tilt.setFromAxisAngle(side, -LABEL.tilt));
    point.set(slot.position[0] + fx * out, slot.position[1] + LABEL.y, slot.position[2] + fz * out);
    // 판의 앞면 쪽으로 조금 띄운다.
    point.x += fx * Math.cos(LABEL.tilt) * lift;
    point.y += Math.sin(LABEL.tilt) * lift;
    point.z += fz * Math.cos(LABEL.tilt) * lift;
  };

  function buildFixtures() {
    const raised = slots.filter((slot) => slot.display !== 'large');
    instanced(unitBox, baseMaterial, slots, (slot) => boxAt(slot, 0, 0, 0, slot.stand[0], slot.stand[2], slot.stand[1]));
    instanced(unitBox, plateMaterial, raised, (slot) => boxAt(slot, 0, slot.stand[2], 0, slot.stand[0] + 0.06, PLATE, slot.stand[1] + 0.06));
    // 벽면 전시: 뒤에 세운 판
    instanced(
      unitBox,
      panelMaterial,
      slots.filter((slot) => slot.display === 'wall'),
      (slot) => boxAt(slot, 0, 0, -slot.stand[1] / 2 - 0.05, slot.stand[0] + 0.9, 3.1, 0.08),
    );
    // 유리 진열장: 유리 상자와 위아래 금속 테
    const cases = slots.filter((slot) => slot.display === 'vitrine');
    const glassH = (slot: Slot) => slot.size + 0.28;
    instanced(unitBox, glassMaterial, cases, (slot) => boxAt(slot, 0, slot.stand[2] + PLATE, 0, slot.stand[0] - 0.04, glassH(slot), slot.stand[1] - 0.04), false);
    instanced(unitBox, metalMaterial, cases, (slot) => boxAt(slot, 0, slot.stand[2] + PLATE + glassH(slot), 0, slot.stand[0], 0.035, slot.stand[1]));
    // 명판: 기둥과 기울인 판
    instanced(unitBox, metalMaterial, slots, (slot) => boxAt(slot, 0, 0, slot.stand[1] / 2 + LABEL.gap, 0.04, LABEL.y - 0.02, 0.04));
    instanced(unitBox, metalMaterial, slots, (slot) => {
      labelPose(slot, -0.012);
      return matrix.compose(point, quaternion, scale.set(LABEL.width + 0.03, LABEL.height + 0.03, 0.02));
    });
    // 바닥에 떨어지는 빛 웅덩이
    instanced(
      unitPlane,
      poolMaterial,
      slots,
      (slot) => {
        const reach = Math.max(slot.stand[0], slot.stand[1]) * 1.9 + 2.4;
        point.set(slot.position[0], slot.position[1] + 0.02, slot.position[2]);
        return matrix.compose(point, quaternion.identity(), scale.set(reach, 1, reach));
      },
      false,
    );
  }

  function makeLabel(slot: Slot) {
    const info = infoById.get(slot.artifactId)!;
    const text = labelLines(info);
    const lines: TextLine[] = [
      { text: text.title, size: 0.05, weight: 700, gap: 0.02 },
      ...text.details.map((detail): TextLine => ({ text: detail, size: 0.03, color: look.soft })),
      { text: text.source, size: 0.026, color: look.soft, gap: 0 },
    ];
    if (lines.length > 1) lines[lines.length - 2].gap = 0.02;
    const mesh = textPlane(lines, {
      width: LABEL.width,
      height: LABEL.height,
      background: look.card,
      color: look.ink,
      align: 'left',
      padding: 0.04,
      density: 620,
    });
    labelPose(slot, 0.002);
    mesh.position.copy(point);
    mesh.quaternion.copy(quaternion);
    group.add(mesh);
    labels.set(slot.artifactId, mesh);
  }
  function dropLabel(id: string) {
    const mesh = labels.get(id);
    if (!mesh) return;
    group.remove(mesh);
    mesh.geometry.dispose();
    const material = mesh.material as THREE.MeshBasicMaterial;
    material.map?.dispose();
    material.dispose();
    labels.delete(id);
  }

  const unload = (id: string) => {
    const entry = entries.get(id);
    if (!entry || entry.state === 'failed') return;
    if (entry.state === 'loading') {
      entry.wanted = false; // 도착하면 버린다
      return;
    }
    if (entry.object) {
      group.remove(entry.object);
      disposeObject(entry.object);
    }
    entries.delete(id);
  };

  const pump = () => {
    while (active < MAX_CONCURRENT && queue.length) {
      const slot = queue.shift()!;
      if (entries.has(slot.artifactId)) continue;
      const info = infoById.get(slot.artifactId)!;
      const entry: Entry = { state: 'loading', wanted: true, object: null };
      const owner = entries;
      owner.set(info.id, entry);
      active++;
      const url = modelUrl(info.model, import.meta.env.VITE_MODEL_BASE_URL);
      loader
        .loadAsync(url)
        .then(async (gltf) => {
          // 그 사이 멀어졌거나 박물관을 나갔으면 버린다.
          const dropped = () => {
            if (entry.wanted && owner === entries) return false;
            disposeObject(gltf.scene);
            if (owner.get(info.id) === entry) owner.delete(info.id);
            return true;
          };
          if (dropped()) return;
          if (canWork) await worker.addNormals(gltf.scene);
          prepareModel(gltf.scene, info.id);
          shrinkTextures(gltf.scene, api.maxTextureSize);
          if (api.uploadTexture) await uploadTextures(gltf.scene, api.uploadTexture);
          if (dropped()) return;
          spotlight(gltf.scene, modelGlow);
          gltf.scene.updateMatrixWorld(true);
          const bounds = new THREE.Box3().setFromObject(gltf.scene);
          const fit = fitTransform({ min: bounds.min.toArray(), max: bounds.max.toArray() }, slot.size);
          const holder = new THREE.Group();
          holder.scale.setScalar(fit.scale);
          holder.position.set(fit.offset[0], fit.offset[1], fit.offset[2]);
          holder.add(gltf.scene);
          const wrapper = new THREE.Group();
          wrapper.name = info.id;
          wrapper.position.set(slot.position[0], top(slot) + 0.01, slot.position[2]);
          wrapper.rotation.y = yawOf(slot);
          wrapper.add(holder);
          group.add(wrapper);
          entry.state = 'loaded';
          entry.object = wrapper;
        })
        .catch((error) => {
          // 실패한 전시대는 비워 두고 다시 시도하지 않는다.
          console.warn(`유물 모델을 불러오지 못했습니다: ${info.id} (${url})`, error);
          entry.state = 'failed';
        })
        .finally(() => {
          active--;
          pump();
        });
    }
  };

  const reach = (slot: Slot, x: number, y: number, z: number) =>
    Math.hypot(slot.position[0] - x, slot.position[2] - z) + Math.abs(slot.position[1] - y) * FLOOR_PENALTY;

  function aimSpots(near: { slot: Slot; distance: number }[]) {
    spots.forEach((light, index) => {
      const item = index < spotCount ? near[index] : undefined;
      // 조명 수가 바뀌면 셰이더를 다시 짜야 하므로, 쓰지 않을 때도 켜 두고 세기만 0 으로 둔다.
      light.visible = index < spotCount && slots.length > 0;
      if (!item || item.distance > 16) {
        light.intensity = 0;
        return;
      }
      const { slot } = item;
      const [fx, fz] = slot.facing;
      const height = Math.min(4.7, slot.stand[2] + slot.size + 2.3);
      light.position.set(slot.position[0] + fx * 1.1, slot.position[1] + height, slot.position[2] + fz * 1.1);
      light.target.position.set(slot.position[0], slot.position[1] + slot.stand[2] + slot.size * 0.45, slot.position[2]);
      light.intensity = (slot.display === 'large' ? 20 : 10) * spotLevel;
      light.angle = slot.display === 'large' ? 0.85 : 0.52;
    });
  }

  const box = new THREE.Box3();
  const hit = new THREE.Vector3();

  const api: Exhibits = {
    maxTextureSize: 1024,
    uploadTexture: null,
    get spots() {
      return spotCount;
    },
    set spots(count) {
      spotCount = Math.min(MAX_SPOTS, Math.max(0, count));
      timer = UPDATE_INTERVAL;
    },
    setPlan(plan, style) {
      // 이전 박물관의 것을 모두 치운다.
      for (const mesh of fixtures) {
        group.remove(mesh);
        mesh.dispose();
      }
      fixtures = [];
      for (const id of [...labels.keys()]) dropLabel(id);
      for (const entry of entries.values()) {
        entry.wanted = false;
        if (entry.object) {
          group.remove(entry.object);
          disposeObject(entry.object);
        }
      }
      entries = new Map();
      labels = new Map();
      queue = [];
      ring.visible = false;
      for (const light of spots) light.visible = false;

      // 벽에 건 그림(hung)은 유물이 아니다: 모델을 찾지 않고 전시대도 세우지 않는다.
      slots = plan ? plan.slots.filter((slot) => slot.display !== 'hung' && infoById.has(slot.artifactId)) : [];
      slotById = new Map(slots.map((slot) => [slot.artifactId, slot]));
      if (!plan) return;
      look = LOOKS[plan.museum.id];
      baseMaterial.color.set(look.base);
      plateMaterial.color.set(look.plate);
      panelMaterial.color.set(look.panel);
      ringMaterial.color.set(style?.accent ?? 0xffffff);
      buildFixtures();
      timer = UPDATE_INTERVAL;
    },
    setTheme(theme, spotColor = 0xfff1dc, level = 1, poolLevel = 1) {
      modelGlow = PALETTES[theme].glow;
      spotLevel = level;
      timer = UPDATE_INTERVAL;
      poolMaterial.opacity = (theme === 'dark' ? 0.5 : 0.22) * poolLevel;
      for (const light of spots) light.color.set(spotColor);
      for (const entry of entries.values()) if (entry.object) spotlight(entry.object, modelGlow);
    },
    get loadedCount() {
      let loaded = 0;
      for (const entry of entries.values()) if (entry.state === 'loaded') loaded++;
      return loaded;
    },
    update(playerPos, dt = UPDATE_INTERVAL) {
      if (!slots.length) return;
      timer += dt;
      if (timer < UPDATE_INTERVAL) return;
      timer = 0;
      const near = slots
        .map((slot) => ({ slot, distance: reach(slot, playerPos.x, playerPos.y, playerPos.z) }))
        .filter((item) => item.distance <= UNLOAD_RADIUS)
        .sort((a, b) => a.distance - b.distance);
      const keep = new Set(near.slice(0, MAX_LOADED).map((item) => item.slot.artifactId));
      for (const id of [...entries.keys()]) if (!keep.has(id)) unload(id);
      const wanted = near.filter((item) => item.distance <= LOAD_RADIUS).slice(0, MAX_LOADED);
      for (const { slot } of wanted) {
        const entry = entries.get(slot.artifactId);
        if (entry?.state === 'loading') entry.wanted = true;
      }
      queue = wanted.map((item) => item.slot).filter((slot) => !entries.has(slot.artifactId));
      pump();

      // 명판 글씨는 읽을 수 있는 거리에서만 그린다.
      const readable = new Set(near.filter((item) => item.distance <= LABEL_RADIUS).map((item) => item.slot.artifactId));
      for (const id of [...labels.keys()]) if (!readable.has(id)) dropLabel(id);
      for (const item of near) if (readable.has(item.slot.artifactId) && !labels.has(item.slot.artifactId)) makeLabel(item.slot);
      aimSpots(near);
    },
    pick(raycaster) {
      return api.pickHit(raycaster, PICK_DISTANCE)?.info ?? null;
    },
    pickHit(raycaster, maxDistance) {
      const origin = raycaster.ray.origin;
      let best: { id: string; distance: number } | null = null;
      for (const slot of slots) {
        const [x, y, z] = slot.position;
        if (Math.abs(y - origin.y) > 6 || Math.abs(x - origin.x) > maxDistance + 3 || Math.abs(z - origin.z) > maxDistance + 3) continue;
        const half = Math.max(slot.size, slot.stand[0], slot.stand[1]) / 2;
        box.min.set(x - half, y, z - half);
        box.max.set(x + half, y + slot.stand[2] + slot.size + 0.15, z + half);
        if (!raycaster.ray.intersectBox(box, hit)) continue;
        const distance = hit.distanceTo(origin);
        if (distance <= maxDistance && (!best || distance < best.distance)) best = { id: slot.artifactId, distance };
      }
      return best ? { info: infoById.get(best.id)!, distance: best.distance } : null;
    },
    nearest(playerPos, maxDistance) {
      let best: { slot: Slot; distance: number } | null = null;
      for (const slot of slots) {
        if (Math.abs(slot.position[1] - playerPos.y) > 1.5) continue;
        // 받침 가장자리까지의 거리로 잰다 (큰 유물도 가까이 가면 잡히게).
        const edge = Math.max(slot.stand[0], slot.stand[1]) / 2;
        const distance = Math.hypot(slot.position[0] - playerPos.x, slot.position[2] - playerPos.z) - edge;
        if (distance <= maxDistance && (!best || distance < best.distance)) best = { slot, distance };
      }
      return best ? infoById.get(best.slot.artifactId)! : null;
    },
    getObject(id) {
      const entry = entries.get(id);
      return entry?.state === 'loaded' ? entry.object : null;
    },
    slotOf(id) {
      return slotById.get(id) ?? null;
    },
    highlight(id) {
      const slot = id ? slotById.get(id) : undefined;
      ring.visible = Boolean(slot);
      if (!slot) return;
      ring.position.set(slot.position[0], top(slot) + 0.012, slot.position[2]);
      ring.rotation.y = yawOf(slot);
      const w = slot.stand[0] + 0.12;
      const d = slot.stand[1] + 0.12;
      const t = 0.035;
      ringBars[0].position.set(0, 0, d / 2);
      ringBars[1].position.set(0, 0, -d / 2);
      ringBars[2].position.set(w / 2, 0, 0);
      ringBars[3].position.set(-w / 2, 0, 0);
      ringBars[0].scale.set(w + t, 0.02, t);
      ringBars[1].scale.set(w + t, 0.02, t);
      ringBars[2].scale.set(t, 0.02, d + t);
      ringBars[3].scale.set(t, 0.02, d + t);
    },
  };
  return api;
}
