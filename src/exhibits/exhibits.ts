// 전시대와 유물 모델. 플레이어 근처의 모델만 불러오고, 멀어지면 메모리에서 내린다.
import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ExhibitInfo } from '../data/catalog';
import { PALETTES, type Theme } from '../ui/theme';
import { FLOOR_HEIGHT, PEDESTAL_HEIGHT, PEDESTAL_SIZE, roomsNear, type Layout, type Slot } from '../world/layout';
import { fitTransform } from './fitTransform';
import { prepareModel } from './modelFixes';

export const TARGET_SIZE = 2.4;
const ROOM_RADIUS = 30;
const LOAD_RADIUS = 24;
const UNLOAD_RADIUS = 30;
const MAX_LOADED = 32;
const MAX_CONCURRENT = 3;
const PICK_DISTANCE = 6;
/** 화면에서 직접 눌러 고를 수 있는 거리 */
export const TAP_DISTANCE = 16;
const UPDATE_INTERVAL = 0.25;

type Entry = { state: 'loading' | 'loaded' | 'failed'; wanted: boolean; object: THREE.Object3D | null };

export interface Exhibits {
  /** 플레이어 위치(발)에 맞춰 불러올 모델과 내릴 모델을 정한다 */
  update(playerPos: THREE.Vector3, dt?: number): void;
  /** 조준선이 닿은 6m 이내의 유물 */
  pick(raycaster: THREE.Raycaster): ExhibitInfo | null;
  /** 광선이 닿은 maxDistance 이내의 유물과 거리 */
  pickHit(raycaster: THREE.Raycaster, maxDistance: number): { info: ExhibitInfo; distance: number } | null;
  /** 불러온 모델. 아직 없거나 실패했으면 null */
  getObject(id: string): THREE.Object3D | null;
  /** 조준 중인 전시대를 밝힌다 */
  highlight(id: string | null): void;
  /** 텍스처 최대 크기 (품질 단계에 따라) */
  maxTextureSize: number;
  /** 화면 모드에 맞춰 전시대 색과 유물 밝기를 바꾼다 */
  setTheme(theme: Theme): void;
  readonly loadedCount: number;
}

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

/** 큰 텍스처를 줄여 GPU 메모리를 아낀다 */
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

/** 전시대 조명을 받은 것처럼 모델 자체를 조금 밝힌다 (유물마다 실시간 광원을 두지 않기 위해) */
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

export function createExhibits(scene: THREE.Scene, layout: Layout, catalog: ExhibitInfo[]): Exhibits {
  const infoById = new Map(catalog.map((info) => [info.id, info]));
  const slots: Slot[] = layout.rooms.flatMap((room) => room.slots).filter((slot) => infoById.has(slot.artifactId));
  const slotById = new Map(slots.map((slot) => [slot.artifactId, slot]));
  const slotsByRoom = new Map(layout.rooms.map((room) => [room.id, room.slots.filter((slot) => infoById.has(slot.artifactId))]));
  const entries = new Map<string, Entry>();
  let modelGlow = PALETTES.dark.glow;
  const group = new THREE.Group();
  group.name = 'exhibits';
  scene.add(group);

  // 전시대, 윗판, 바닥 빛은 한 번에 그린다.
  const matrix = new THREE.Matrix4();
  const count = Math.max(1, slots.length);
  const pedestalMaterial = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  const plateMaterial = new THREE.MeshStandardMaterial({ roughness: 0.8 });
  const pedestals = new THREE.InstancedMesh(
    new THREE.BoxGeometry(PEDESTAL_SIZE, PEDESTAL_HEIGHT, PEDESTAL_SIZE),
    pedestalMaterial,
    count,
  );
  const plates = new THREE.InstancedMesh(
    new THREE.BoxGeometry(PEDESTAL_SIZE + 0.08, 0.05, PEDESTAL_SIZE + 0.08),
    plateMaterial,
    count,
  );
  // 전시대 둘레 바닥에 떨어지는 빛 웅덩이 (실제 광원 대신 그린다)
  const poolCanvas = document.createElement('canvas');
  poolCanvas.width = poolCanvas.height = 128;
  const poolCtx = poolCanvas.getContext('2d')!;
  const glow = poolCtx.createRadialGradient(64, 64, 0, 64, 64, 64);
  glow.addColorStop(0, 'rgba(255,240,222,0.5)');
  glow.addColorStop(0.35, 'rgba(255,240,222,0.24)');
  glow.addColorStop(1, 'rgba(255,240,222,0)');
  poolCtx.fillStyle = glow;
  poolCtx.fillRect(0, 0, 128, 128);
  const pools = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(4.6, 4.6).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(poolCanvas),
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    count,
  );
  slots.forEach((slot, index) => {
    const [x, y, z] = slot.position;
    pools.setMatrixAt(index, matrix.makeTranslation(x, y + 0.015, z));
    pedestals.setMatrixAt(index, matrix.makeTranslation(x, y + PEDESTAL_HEIGHT / 2, z));
    plates.setMatrixAt(index, matrix.makeTranslation(x, y + PEDESTAL_HEIGHT + 0.025, z));
  });
  pedestals.count = plates.count = pools.count = slots.length;
  pedestals.receiveShadow = true;
  for (const mesh of [pools, pedestals, plates]) {
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  // 조준 표시: 전시대 윗면을 두르는 밝은 테두리
  const ring = new THREE.Mesh(
    new THREE.BoxGeometry(PEDESTAL_SIZE + 0.1, 0.03, PEDESTAL_SIZE + 0.1),
    new THREE.MeshBasicMaterial(),
  );
  ring.visible = false;
  group.add(ring);

  const draco = new DRACOLoader().setDecoderPath('/draco/');
  const loader = new GLTFLoader().setDRACOLoader(draco);
  let active = 0;
  let queue: Slot[] = [];
  let timer = UPDATE_INTERVAL;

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
      entries.set(info.id, entry);
      active++;
      loader
        .loadAsync(info.model)
        .then((gltf) => {
          if (!entry.wanted) {
            disposeObject(gltf.scene);
            entries.delete(info.id);
            return;
          }
          prepareModel(gltf.scene, info.id);
          shrinkTextures(gltf.scene, api.maxTextureSize);
          spotlight(gltf.scene, modelGlow);
          gltf.scene.updateMatrixWorld(true);
          const bounds = new THREE.Box3().setFromObject(gltf.scene);
          const { scale, offset } = fitTransform({ min: bounds.min.toArray(), max: bounds.max.toArray() }, TARGET_SIZE);
          const holder = new THREE.Group();
          holder.scale.setScalar(scale);
          holder.position.set(offset[0], offset[1], offset[2]);
          holder.add(gltf.scene);
          const wrapper = new THREE.Group();
          wrapper.name = info.id;
          wrapper.position.set(slot.position[0], slot.position[1] + PEDESTAL_HEIGHT + 0.05, slot.position[2]);
          wrapper.add(holder);
          group.add(wrapper);
          entry.state = 'loaded';
          entry.object = wrapper;
        })
        .catch((error) => {
          // 실패한 전시대는 비워 두고 다시 시도하지 않는다.
          console.warn(`유물 모델을 불러오지 못했습니다: ${info.id} (${info.model})`, error);
          entry.state = 'failed';
        })
        .finally(() => {
          active--;
          pump();
        });
    }
  };

  const box = new THREE.Box3();
  const hit = new THREE.Vector3();

  const api: Exhibits = {
    maxTextureSize: 1024,
    setTheme(theme) {
      const palette = PALETTES[theme];
      modelGlow = palette.glow;
      pedestalMaterial.color.set(palette.pedestal);
      plateMaterial.color.set(palette.plate);
      (pools.material as THREE.MeshBasicMaterial).opacity = palette.poolOpacity;
      (ring.material as THREE.MeshBasicMaterial).color.set(palette.accent);
      for (const entry of entries.values()) if (entry.object) spotlight(entry.object, modelGlow);
    },
    get loadedCount() {
      let loaded = 0;
      for (const entry of entries.values()) if (entry.state === 'loaded') loaded++;
      return loaded;
    },
    update(playerPos, dt = UPDATE_INTERVAL) {
      timer += dt;
      if (timer < UPDATE_INTERVAL) return;
      timer = 0;
      const pos: [number, number, number] = [playerPos.x, playerPos.y, playerPos.z];
      const near = roomsNear(layout, pos, ROOM_RADIUS)
        .flatMap((roomId) => slotsByRoom.get(roomId) ?? [])
        .map((slot) => ({ slot, distance: Math.hypot(slot.position[0] - pos[0], slot.position[2] - pos[2]) }))
        .sort((a, b) => a.distance - b.distance);
      const keep = new Set(near.filter((item) => item.distance <= UNLOAD_RADIUS).slice(0, MAX_LOADED).map((item) => item.slot.artifactId));
      for (const id of [...entries.keys()]) if (!keep.has(id)) unload(id);
      const wanted = near.filter((item) => item.distance <= LOAD_RADIUS).slice(0, MAX_LOADED);
      for (const { slot } of wanted) {
        const entry = entries.get(slot.artifactId);
        if (entry?.state === 'loading') entry.wanted = true;
      }
      queue = wanted.map((item) => item.slot).filter((slot) => !entries.has(slot.artifactId));
      pump();
    },
    pick(raycaster) {
      return api.pickHit(raycaster, PICK_DISTANCE)?.info ?? null;
    },
    pickHit(raycaster, maxDistance) {
      const origin = raycaster.ray.origin;
      let best: { id: string; distance: number } | null = null;
      for (const slot of slots) {
        const [x, y, z] = slot.position;
        if (Math.abs(y - origin.y) > FLOOR_HEIGHT || Math.abs(x - origin.x) > maxDistance + 2 || Math.abs(z - origin.z) > maxDistance + 2) continue;
        const half = TARGET_SIZE / 2;
        box.min.set(x - half, y, z - half);
        box.max.set(x + half, y + PEDESTAL_HEIGHT + TARGET_SIZE + 0.1, z + half);
        if (!raycaster.ray.intersectBox(box, hit)) continue;
        const distance = hit.distanceTo(origin);
        if (distance <= maxDistance && (!best || distance < best.distance)) best = { id: slot.artifactId, distance };
      }
      return best ? { info: infoById.get(best.id)!, distance: best.distance } : null;
    },
    getObject(id) {
      const entry = entries.get(id);
      return entry?.state === 'loaded' ? entry.object : null;
    },
    highlight(id) {
      const slot = id ? slotById.get(id) : undefined;
      ring.visible = Boolean(slot);
      if (slot) ring.position.set(slot.position[0], slot.position[1] + PEDESTAL_HEIGHT + 0.02, slot.position[2]);
    },
  };
  return api;
}
