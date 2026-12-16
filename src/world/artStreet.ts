// 예술의 거리를 화면에 올린다: Blender 로 지어 구운 장면(public/artstreet)을 받아 재질과 구운 빛을 건다.
// 무엇을 받을지는 artStreetFiles.ts 가 정한다. 걷는 계획(충돌·출발 자리)은 artStreetPlan.ts 에 있다.
import {
  CanvasTexture,
  Color,
  DoubleSide,
  EquirectangularReflectionMapping,
  Group,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PMREMGenerator,
  PlaneGeometry,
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
import { artStreetUrl, colorMapsOf, filesFor, filesToFetch, readLoadList, texturesOf, type ArtStreetFileSet } from './artStreetFiles';
import { withLeafBack } from './artStreetLeaf';
import type { SignBoard } from './artStreetPlan';
import { FONTS } from './kit';
import { streetText } from '../i18n/words';
import type { Quality } from './lighting';

export interface ArtStreetView {
  group: Group;
  /** 길 가운데에서 본 장면(반사용) */
  environment: Texture;
  /** 표지의 바탕판 위에 글자를 쓴다(판은 구운 장면에 있고, 글자는 여기서만 쓴다). 한 번만 부른다. */
  addSigns(boards: SignBoard[]): void;
  /** 새 품질의 파일을 다 받은 뒤 바꿔 끼운다. 받다가 실패하면 이전 상태를 그대로 두고 던진다. */
  setQuality(quality: Quality): Promise<void>;
  dispose(): void;
}

/** 그림 없이 값만으로 만드는 재질. 매끈한 칠(flat)과 쇠(iron)의 색은 꼭짓점 색에서 온다(scripts/blender/artstreet.py 의 FLAT·METAL). */
const PLAIN: Record<string, { color: number; roughness: number; metalness: number; reflect: number }> = {
  // 칠한 문틀·덧문, 차양의 천, 화분, 잎과 꽃, 습작의 색 면
  flat: { color: 0xffffff, roughness: 0.75, metalness: 0, reflect: 0.1 },
  // 주철·금칠·청동. 금속이라도 구운 빛(확산광)을 조금 받게 금속 값을 1 보다 낮춘다. 1 이면 반사만 남아 그늘에서는 검은 덩어리가 된다.
  iron: { color: 0xffffff, roughness: 0.5, metalness: 0.6, reflect: 0.6 },
  // 분수의 물: 어둡고 매끈해 하늘이 비친다.
  water: { color: 0x1c2a2e, roughness: 0.05, metalness: 0, reflect: 1 },
};
/** 꼭짓점 색을 곱하는 재질 */
const PAINTED = new Set(['flat', 'plaster', 'iron']);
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
/** 메시 이름(lit_a1, ground_sq …)에서 구역을 읽는다. */
const ZONE_OF = /^(?:lit|ground)_([a-z0-9]+)/;

/** 그림을 받아 쓰임새에 맞게 맞춘다. 하나라도 실패하면 받은 것을 치우고 던진다. */
async function loadTextures(paths: string[], lights: Set<string>, colors: Set<string>, anisotropy: number, onOne: () => void): Promise<Map<string, Texture>> {
  const loader = new TextureLoader();
  const settled = await Promise.allSettled(
    paths.map(async (path) => {
      const texture = await loader.loadAsync(artStreetUrl(path));
      texture.flipY = false; // GLB 의 UV 는 위아래가 뒤집혀 있다.
      if (lights.has(path)) {
        texture.colorSpace = SRGBColorSpace;
        texture.channel = 1;
        // 섬 사이가 좁아 밉맵을 쓰면 이웃 섬의 빛이 섞인다.
        texture.generateMipmaps = false;
        texture.minFilter = LinearFilter;
      } else {
        if (colors.has(path)) texture.colorSpace = SRGBColorSpace;
        texture.wrapS = texture.wrapT = RepeatWrapping;
        texture.anisotropy = anisotropy;
      }
      onOne();
      return texture;
    }),
  );
  const failed = settled.find((one) => one.status === 'rejected');
  if (failed) {
    for (const one of settled) if (one.status === 'fulfilled') one.value.dispose();
    throw new Error(`예술의 거리의 그림을 받지 못했다: ${String((failed as PromiseRejectedResult).reason)}`);
  }
  return new Map(paths.map((path, i) => [path, (settled[i] as PromiseFulfilledResult<Texture>).value]));
}

/** onProgress 는 파일 하나를 받을 때마다 (받은 수, 모두) 로 부른다. */
export async function loadArtStreet(renderer: WebGLRenderer, quality: Quality, onProgress?: (done: number, total: number) => void): Promise<ArtStreetView> {
  const list = await readLoadList();
  const maxTextureSize = renderer.capabilities.maxTextureSize;
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const files = filesFor(list, quality, maxTextureSize);
  const total = filesToFetch(null, files).length;
  let done = 0;
  const one = (): void => onProgress?.(++done, total);
  const counted = <T>(job: Promise<T>): Promise<T> => job.then((value) => (one(), value));
  const lightsOf = (set: ArtStreetFileSet): Set<string> => new Set(Object.values(set.lights));

  const draco = new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}draco/`);
  const owned: { dispose(): void }[] = [draco];
  // 넷을 다 기다린 뒤에 본다: 하나가 실패해도 나머지가 받은 것을 치울 수 있게.
  const [scene, probeJob, skyJob, setJob] = await Promise.allSettled([
    counted(new GLTFLoader().setDRACOLoader(draco).loadAsync(artStreetUrl(files.scene))),
    counted(new HDRLoader().loadAsync(artStreetUrl(files.probe))),
    counted(new TextureLoader().loadAsync(artStreetUrl(files.sky))),
    loadTextures(texturesOf(files), lightsOf(files), colorMapsOf(files), anisotropy, one),
  ]);
  if (scene.status === 'rejected' || probeJob.status === 'rejected' || skyJob.status === 'rejected' || setJob.status === 'rejected') {
    draco.dispose();
    if (scene.status === 'fulfilled') scene.value.scene.traverse((node) => (node as Mesh).geometry?.dispose());
    if (probeJob.status === 'fulfilled') probeJob.value.dispose();
    if (skyJob.status === 'fulfilled') skyJob.value.dispose();
    if (setJob.status === 'fulfilled') for (const texture of setJob.value.values()) texture.dispose();
    const failed = [scene, probeJob, skyJob, setJob].find((job) => job.status === 'rejected') as PromiseRejectedResult;
    throw failed.reason instanceof Error ? failed.reason : new Error(`예술의 거리를 받지 못했다: ${String(failed.reason)}`);
  }
  const gltf = scene.value;
  const probe = probeJob.value;
  const sky = skyJob.value;
  /** 지금 가진 그림 (파일 이름 → 그림) */
  const textures = setJob.value;
  let currentFiles = files;
  owned.push(sky);

  // 반사용 환경
  probe.mapping = EquirectangularReflectionMapping;
  const pmrem = new PMREMGenerator(renderer);
  const environment = pmrem.fromEquirectangular(probe).texture;
  pmrem.dispose();
  probe.dispose();
  owned.push(environment);

  // 재질: GLB 에는 이름만 있다. 구운 빛이 구역마다 달라 재질도 구역마다 따로 둔다.
  const lit = new Map<string, { zone: string; name: string; material: MeshStandardMaterial }>();
  const others: Material[] = [];
  const standard = (zone: string, name: string): MeshStandardMaterial => {
    const found = lit.get(`${zone}|${name}`);
    if (found) return found.material;
    const plain = PLAIN[name];
    const material = new MeshStandardMaterial({ name, color: plain?.color ?? 0xffffff, roughness: plain?.roughness ?? 1, metalness: plain?.metalness ?? 0 });
    const lift = SURFACE[name]?.lift;
    if (lift) material.color.setRGB(lift, lift * 0.96, lift * 0.88);
    material.vertexColors = PAINTED.has(name);
    if (name === 'flat') {
      // 잎과 꽃잎은 한 장짜리 면이라 뒤에서도 보여야 하고, 뒷면은 빛깔이 다르다.
      material.side = DoubleSide;
      material.onBeforeCompile = (shader) => {
        shader.fragmentShader = withLeafBack(shader.fragmentShader);
      };
      material.customProgramCacheKey = () => 'leaf-back';
    }
    material.envMap = environment;
    material.lightMapIntensity = list.lightRange;
    lit.set(`${zone}|${name}`, { zone, name, material });
    return material;
  };
  const glass = new MeshStandardMaterial({ name: 'glass', color: 0xffffff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.14, depthWrite: false });
  glass.envMap = environment;
  glass.envMapIntensity = 1;
  const glow = new MeshBasicMaterial({ name: 'glow_warm', color: GLOW });
  const silhouette = new MeshBasicMaterial({ name: 'silhouette', color: 0x0c0f1a, side: DoubleSide }); // 줄조명의 줄은 양쪽에서 보인다
  others.push(glass, glow, silhouette);
  const pick = (zone: string, name: string): Material =>
    name === 'glass' ? glass : name === 'glow_warm' ? glow : name === 'silhouette' ? silhouette : standard(zone, name);

  const group = new Group();
  group.name = 'art-street';
  group.add(gltf.scene);
  gltf.scene.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    owned.push(mesh.geometry);
    const before = mesh.material as Material;
    // 재질이 여럿인 메시는 이름이 부모에 있다.
    const zone = (ZONE_OF.exec(mesh.name) ?? ZONE_OF.exec(mesh.parent?.name ?? ''))?.[1] ?? '';
    mesh.material = pick(zone, before.name);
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

  /** 가진 그림을 재질에 건다. */
  const apply = (set: ArtStreetFileSet, tier: Quality): void => {
    const at = (path: string | undefined): Texture | null => (path ? (textures.get(path) ?? null) : null);
    for (const { zone, name, material } of lit.values()) {
      const maps = set.textures[name] ?? {};
      const surface = SURFACE[name];
      const orm = at(maps.orm);
      material.lightMap = at(set.lights[zone]);
      material.map = at(maps.c);
      material.normalMap = at(maps.n);
      if (material.normalMap) material.normalScale = new Vector2(1, 1);
      material.roughnessMap = orm;
      material.aoMap = orm;
      if (surface) {
        // 거칠기 그림이 없으면(낮음) 값만으로 비슷하게 맞춘다.
        material.roughness = orm ? surface.roughness : Math.min(1, surface.roughness * 0.9);
        // 낮음에서는 바닥의 반사를 끈다.
        material.envMapIntensity = tier === 'low' ? 0 : surface.reflect;
      } else {
        material.envMapIntensity = tier === 'low' ? 0 : (PLAIN[name]?.reflect ?? 0);
      }
      material.needsUpdate = true;
    }
  };
  apply(currentFiles, quality);

  let disposed = false;
  let asked = quality;
  return {
    group,
    environment,
    addSigns(boards) {
      for (const board of boards) {
        // 1m 를 256픽셀로 그린다. 짙은 바탕판 위의 금빛 글자이고, 판 가득 차지 않게 가장자리를 남긴다.
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(board.width * 256);
        canvas.height = Math.round(board.height * 256);
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        let size = canvas.height * 0.5;
        ctx.font = `600 ${size}px ${FONTS.serif}`;
        const text = streetText(board.text);
        const fit = (canvas.width * 0.84) / Math.max(1, ctx.measureText(text).width);
        if (fit < 1) size *= fit;
        ctx.font = `600 ${size}px ${FONTS.serif}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#d9bd84';
        ctx.fillText(text, canvas.width / 2, canvas.height / 2 + size * 0.04);
        const map = new CanvasTexture(canvas);
        map.colorSpace = SRGBColorSpace;
        map.anisotropy = anisotropy;
        const material = new MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
        const geometry = new PlaneGeometry(board.width, board.height);
        const mesh = new Mesh(geometry, material);
        mesh.name = 'art-street-sign';
        mesh.position.set(...board.position);
        mesh.rotation.y = board.yaw;
        group.add(mesh);
        owned.push(map, material, geometry);
      }
    },
    async setQuality(next) {
      asked = next;
      const wanted = filesFor(list, next, maxTextureSize);
      const need = filesToFetch(currentFiles, wanted);
      const got = need.length ? await loadTextures(need, lightsOf(wanted), colorMapsOf(wanted), anisotropy, () => {}) : new Map<string, Texture>();
      // 받는 사이에 치워졌거나 다른 품질을 다시 골랐으면 이번 것은 버린다.
      if (disposed || asked !== next) {
        for (const texture of got.values()) texture.dispose();
        return;
      }
      for (const [path, texture] of got) textures.set(path, texture);
      currentFiles = wanted;
      apply(wanted, next);
      // 새 품질에서 쓰지 않는 그림은 치운다.
      const kept = new Set(texturesOf(wanted));
      for (const [path, texture] of textures) {
        if (kept.has(path)) continue;
        texture.dispose();
        textures.delete(path);
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      group.removeFromParent();
      for (const texture of textures.values()) texture.dispose();
      for (const { material } of lit.values()) material.dispose();
      for (const material of others) material.dispose();
      for (const one of owned) one.dispose();
    },
  };
}
