// 예술의 거리 시험 토막을 화면에 올린다: Blender 로 지어 구운 장면(public/artstreet)을 받아 재질과 구운 빛을 건다.
// 무엇을 받을지는 artStreetFiles.ts 가 정한다. 걷는 계획(충돌·출발 자리)은 artStreetPlan.ts 에 있다.
import {
  Color,
  DoubleSide,
  EquirectangularReflectionMapping,
  Group,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PMREMGenerator,
  RepeatWrapping,
  SRGBColorSpace,
  SphereGeometry,
  TextureLoader,
  Vector2,
  type Material,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { artStreetUrl, filesFor, paintOf, readLoadList, type ArtMap, type ArtStreetFileSet } from './artStreetFiles';
import { withLeafBack } from './artStreetLeaf';
import type { Quality } from './lighting';

export interface ArtStreetView {
  group: Group;
  /** 길 가운데에서 본 장면(반사용) */
  environment: Texture;
  /** 새 품질의 파일을 다 받은 뒤 바꿔 끼운다. 받다가 실패하면 이전 상태를 그대로 두고 던진다. */
  setQuality(quality: Quality): Promise<void>;
  dispose(): void;
}

/** 그림 없이 값만으로 만드는 재질 */
const PLAIN: Record<string, { color: number; roughness: number; metalness: number; reflect: number }> = {
  // 금속이라도 구운 빛(확산광)을 조금 받게 금속 값을 1 보다 낮춘다. 1 이면 반사만 남아 그늘에서는 검은 덩어리가 된다.
  iron: { color: 0x15151a, roughness: 0.5, metalness: 0.6, reflect: 0.6 },
  frame_gilt: { color: 0xd49a38, roughness: 0.35, metalness: 0.85, reflect: 1.0 },
  canvas_blank: { color: 0xd1cfc4, roughness: 0.9, metalness: 0, reflect: 0 },
  // 차양의 천, 잎과 꽃, 카페 테이블의 대리석 (scripts/blender/artstreet_slice.py 의 색과 맞춘다)
  awning_red: { color: 0xb3352f, roughness: 0.85, metalness: 0, reflect: 0 },
  awning_cream: { color: 0xe3d9bd, roughness: 0.85, metalness: 0, reflect: 0 },
  awning_ochre: { color: 0xc98a2b, roughness: 0.85, metalness: 0, reflect: 0 },
  awning_burgundy: { color: 0x6e2233, roughness: 0.85, metalness: 0, reflect: 0 },
  leaf: { color: 0x47803a, roughness: 0.8, metalness: 0, reflect: 0 },
  leaf_dark: { color: 0x2c5a2a, roughness: 0.85, metalness: 0, reflect: 0 },
  leaf_light: { color: 0x7fa446, roughness: 0.75, metalness: 0, reflect: 0 },
  leaf_olive: { color: 0x5a6b3c, roughness: 0.85, metalness: 0, reflect: 0 },
  leaf_sage: { color: 0x9aa68a, roughness: 0.9, metalness: 0, reflect: 0 },
  bark: { color: 0x6e665a, roughness: 0.95, metalness: 0, reflect: 0 },
  terracotta_old: { color: 0x9a7560, roughness: 0.95, metalness: 0, reflect: 0 },
  flower_red: { color: 0xe23a4a, roughness: 0.7, metalness: 0, reflect: 0 },
  flower_yellow: { color: 0xf2cc4a, roughness: 0.7, metalness: 0, reflect: 0 },
  marble: { color: 0xe6e3dc, roughness: 0.3, metalness: 0, reflect: 0.5 },
  flower_pink: { color: 0xf08fb0, roughness: 0.7, metalness: 0, reflect: 0 },
  flower_purple: { color: 0xa98be0, roughness: 0.7, metalness: 0, reflect: 0 },
  flower_white: { color: 0xf3efe2, roughness: 0.7, metalness: 0, reflect: 0 },
  // 칠한 문틀·덧문·가게 앞
  paint_navy: { color: 0x2c4672, roughness: 0.55, metalness: 0, reflect: 0.25 },
  paint_cream: { color: 0xe9e2d0, roughness: 0.55, metalness: 0, reflect: 0.25 },
  paint_burgundy: { color: 0x451a23, roughness: 0.55, metalness: 0, reflect: 0.25 },
  paint_grey: { color: 0x7388a0, roughness: 0.55, metalness: 0, reflect: 0.25 },
  paint_sage: { color: 0x8a9a7b, roughness: 0.55, metalness: 0, reflect: 0.25 },
  // 흙으로 구운 화분, 광장 조형물의 청동
  terracotta: { color: 0xb5653f, roughness: 0.85, metalness: 0, reflect: 0 },
  bronze: { color: 0x6b5a3c, roughness: 0.4, metalness: 0.6, reflect: 0.6 },
  // 액자·이젤·안내판의 습작에 쓰는 색 면. 그림 파일이 아니라 색 값이다.
  art_sky: { color: 0x7fa8c9, roughness: 0.8, metalness: 0, reflect: 0 },
  art_ochre: { color: 0xd9a441, roughness: 0.8, metalness: 0, reflect: 0 },
  art_rose: { color: 0xc9736b, roughness: 0.8, metalness: 0, reflect: 0 },
  art_teal: { color: 0x2f6f6a, roughness: 0.8, metalness: 0, reflect: 0 },
  art_ink: { color: 0x2b2f4a, roughness: 0.8, metalness: 0, reflect: 0 },
  art_cream: { color: 0xf1e6cf, roughness: 0.8, metalness: 0, reflect: 0 },
};
/** 그림을 쓰는 재질의 거칠기 배율과 반사 세기. 돌바닥은 마른 돌이라 거칠고, 하늘빛이 아주 옅게만 비친다. */
const SURFACE: Record<string, { roughness: number; reflect: number; lift?: number }> = {
  cobble: { roughness: 0.95, reflect: 0.12 },
  paving: { roughness: 0.95, reflect: 0.1 },
  plaster: { roughness: 1, reflect: 0 },
  // 돌 그림이 어두워 거리 전체가 짙은 갈색으로 보이므로 밝고 따뜻하게 올린다.
  stone: { roughness: 1, reflect: 0, lift: 1.55 },
  wood: { roughness: 0.8, reflect: 0.25 },
  roof: { roughness: 0.9, reflect: 0.2 },
};
/** 빛을 내는 면의 밝기: 1 을 넘겨 빛무리가 걸리게 한다 (2700K 쯤의 색). */
const GLOW = new Color(1.0, 0.78, 0.5).multiplyScalar(1.15);
interface TextureSet {
  light: Texture;
  maps: Record<string, Partial<Record<ArtMap, Texture>>>;
}

function disposeSet(set: TextureSet): void {
  set.light.dispose();
  for (const maps of Object.values(set.maps)) for (const map of Object.values(maps)) map.dispose();
}

/** 한 품질의 구운 빛과 재질 그림을 모두 받는다. 하나라도 실패하면 받은 것을 치우고 던진다. */
async function loadSet(files: ArtStreetFileSet, anisotropy: number): Promise<TextureSet> {
  const loader = new TextureLoader();
  const jobs: Promise<Texture>[] = [];
  const get = (path: string, setup: (texture: Texture) => void): Promise<Texture> => {
    const job = loader.loadAsync(artStreetUrl(path)).then((texture) => {
      texture.flipY = false; // GLB 의 UV 는 위아래가 뒤집혀 있다.
      setup(texture);
      return texture;
    });
    jobs.push(job);
    return job;
  };
  const light = get(files.light, (texture) => {
    texture.colorSpace = SRGBColorSpace;
    texture.channel = 1;
    // 섬 사이가 좁아 밉맵을 쓰면 이웃 섬의 빛이 섞인다.
    texture.generateMipmaps = false;
    texture.minFilter = LinearFilter;
  });
  const maps: [string, ArtMap, Promise<Texture>][] = [];
  for (const [material, paths] of Object.entries(files.textures)) {
    for (const [kind, path] of Object.entries(paths) as [ArtMap, string][]) {
      maps.push([
        material,
        kind,
        get(path, (texture) => {
          if (kind === 'c') texture.colorSpace = SRGBColorSpace;
          texture.wrapS = texture.wrapT = RepeatWrapping;
          texture.anisotropy = anisotropy;
        }),
      ]);
    }
  }
  const settled = await Promise.allSettled(jobs);
  const failed = settled.find((one) => one.status === 'rejected');
  if (failed) {
    for (const one of settled) if (one.status === 'fulfilled') one.value.dispose();
    throw new Error(`예술의 거리의 그림을 받지 못했다: ${String((failed as PromiseRejectedResult).reason)}`);
  }
  const set: TextureSet = { light: await light, maps: {} };
  for (const [material, kind, job] of maps) (set.maps[material] ??= {})[kind] = await job;
  return set;
}

export async function loadArtStreet(renderer: WebGLRenderer, quality: Quality): Promise<ArtStreetView> {
  const list = await readLoadList();
  const maxTextureSize = renderer.capabilities.maxTextureSize;
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const files = filesFor(list, quality, maxTextureSize);

  const draco = new DRACOLoader().setDecoderPath('/draco/');
  const owned: { dispose(): void }[] = [draco];
  // 넷을 다 기다린 뒤에 본다: 하나가 실패해도 나머지가 받은 것을 치울 수 있게.
  const [scene, probeJob, skyJob, setJob] = await Promise.allSettled([
    new GLTFLoader().setDRACOLoader(draco).loadAsync(artStreetUrl(files.scene)),
    new HDRLoader().loadAsync(artStreetUrl(files.probe)),
    new TextureLoader().loadAsync(artStreetUrl(files.sky)),
    loadSet(files, anisotropy),
  ]);
  if (scene.status === 'rejected' || probeJob.status === 'rejected' || skyJob.status === 'rejected' || setJob.status === 'rejected') {
    draco.dispose();
    if (scene.status === 'fulfilled') scene.value.scene.traverse((node) => (node as Mesh).geometry?.dispose());
    if (probeJob.status === 'fulfilled') probeJob.value.dispose();
    if (skyJob.status === 'fulfilled') skyJob.value.dispose();
    if (setJob.status === 'fulfilled') disposeSet(setJob.value);
    const failed = [scene, probeJob, skyJob, setJob].find((one) => one.status === 'rejected') as PromiseRejectedResult;
    throw failed.reason instanceof Error ? failed.reason : new Error(`예술의 거리를 받지 못했다: ${String(failed.reason)}`);
  }
  const gltf = scene.value;
  const probe = probeJob.value;
  const sky = skyJob.value;
  let current: TextureSet = setJob.value;
  let currentFiles = files;
  owned.push(sky);

  // 반사용 환경
  probe.mapping = EquirectangularReflectionMapping;
  const pmrem = new PMREMGenerator(renderer);
  const environment = pmrem.fromEquirectangular(probe).texture;
  pmrem.dispose();
  probe.dispose();
  owned.push(environment);

  // 재질: GLB 에는 이름만 있다.
  const lit = new Map<string, MeshStandardMaterial>();
  const others: Material[] = [];
  const standard = (name: string): MeshStandardMaterial => {
    const found = lit.get(name);
    if (found) return found;
    const plain = PLAIN[name];
    const material = new MeshStandardMaterial({ name, color: plain?.color ?? paintOf(name).tint ?? 0xffffff, roughness: plain?.roughness ?? 1, metalness: plain?.metalness ?? 0 });
    const lift = SURFACE[paintOf(name).base]?.lift;
    if (lift) material.color.setRGB(lift, lift * 0.96, lift * 0.88);
    // 잎과 꽃잎은 한 장짜리 면이라 뒤에서도 보여야 한다.
    if (/^(leaf|flower_)/.test(name)) material.side = DoubleSide;
    if (name.startsWith('leaf')) {
      material.onBeforeCompile = (shader) => {
        shader.fragmentShader = withLeafBack(shader.fragmentShader);
      };
      material.customProgramCacheKey = () => 'leaf-back';
    }
    material.envMap = environment;
    material.lightMapIntensity = list.lightRange;
    lit.set(name, material);
    return material;
  };
  const glass = new MeshStandardMaterial({ name: 'glass', color: 0xffffff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.14, depthWrite: false });
  glass.envMap = environment;
  glass.envMapIntensity = 1;
  const glow = new MeshBasicMaterial({ name: 'glow_warm', color: GLOW });
  const silhouette = new MeshBasicMaterial({ name: 'silhouette', color: 0x0c0f1a, side: DoubleSide }); // 줄조명의 줄은 양쪽에서 보인다
  others.push(glass, glow, silhouette);
  const pick = (name: string): Material => (name === 'glass' ? glass : name === 'glow_warm' ? glow : name === 'silhouette' ? silhouette : standard(name));

  const group = new Group();
  group.name = 'art-street';
  group.add(gltf.scene);
  gltf.scene.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    owned.push(mesh.geometry);
    const before = mesh.material as Material;
    mesh.material = pick(before.name);
    before.dispose();
    // 그림자는 구운 빛에 들어 있다.
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    if (mesh.material === glass) mesh.renderOrder = 2;
  });

  // 하늘: 안개의 영향을 받지 않는 큰 구. z 를 뒤집어 그림의 가운데가 +x(길이 뻗는 쪽)를 보게 한다.
  sky.colorSpace = SRGBColorSpace;
  const dome = new Mesh(new SphereGeometry(600, 48, 24).scale(1, 1, -1), new MeshBasicMaterial({ map: sky, fog: false, depthWrite: false, side: DoubleSide }));
  dome.name = 'art-street-sky';
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  group.add(dome);
  owned.push(dome.geometry, dome.material);

  /** 받은 그림을 재질에 건다. */
  const apply = (set: TextureSet, tier: Quality): void => {
    for (const [name, material] of lit) {
      const { base } = paintOf(name);
      const maps = set.maps[base] ?? {};
      const surface = SURFACE[base];
      material.lightMap = set.light;
      material.map = maps.c ?? null;
      material.normalMap = maps.n ?? null;
      if (maps.n) material.normalScale = new Vector2(1, 1);
      material.roughnessMap = maps.orm ?? null;
      material.aoMap = maps.orm ?? null;
      if (surface) {
        // 거칠기 그림이 없으면(낮음) 값만으로 비슷하게 맞춘다.
        material.roughness = maps.orm ? surface.roughness : Math.min(1, surface.roughness * 0.9);
        // 낮음에서는 바닥의 반사를 끈다.
        material.envMapIntensity = tier === 'low' ? 0 : surface.reflect;
      } else {
        material.envMapIntensity = tier === 'low' ? 0 : (PLAIN[name]?.reflect ?? 0);
      }
      material.needsUpdate = true;
    }
  };
  apply(current, quality);

  let disposed = false;
  let asked = quality;
  return {
    group,
    environment,
    async setQuality(next) {
      asked = next;
      const wanted = filesFor(list, next, maxTextureSize);
      const same = wanted.light === currentFiles.light && JSON.stringify(wanted.textures) === JSON.stringify(currentFiles.textures);
      if (same) {
        apply(current, next);
        return;
      }
      const set = await loadSet(wanted, anisotropy);
      // 받는 사이에 치워졌거나 다른 품질을 다시 골랐으면 이번 것은 버린다.
      if (disposed || asked !== next) {
        disposeSet(set);
        return;
      }
      const old = current;
      current = set;
      currentFiles = wanted;
      apply(set, next);
      disposeSet(old);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      group.removeFromParent();
      disposeSet(current);
      for (const material of [...lit.values(), ...others]) material.dispose();
      for (const one of owned) one.dispose();
    },
  };
}
