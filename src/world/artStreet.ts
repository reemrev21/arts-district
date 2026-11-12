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
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  SphereGeometry,
  TextureLoader,
  Vector2,
  Vector4,
  type Material,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { artStreetUrl, filesFor, paintOf, readLoadList, type ArtMap, type ArtStreetFileSet } from './artStreetFiles';
import { buildArtStreetPlan, frontZ, type ArtStreetLayout } from './artStreetPlan';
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
  // 금속이라도 구운 빛(확산광)을 조금 받게 금속 값을 1 보다 낮춘다. 1 이면 반사만 남아 밤에는 검은 덩어리가 된다.
  iron: { color: 0x15151a, roughness: 0.5, metalness: 0.6, reflect: 0.6 },
  frame_gilt: { color: 0xd49a38, roughness: 0.35, metalness: 0.85, reflect: 1.0 },
  canvas_blank: { color: 0xd1cfc4, roughness: 0.9, metalness: 0, reflect: 0 },
  // 차양의 천, 잎과 꽃, 카페 테이블의 대리석 (scripts/blender/artstreet_slice.py 의 색과 맞춘다)
  awning_red: { color: 0xb3352f, roughness: 0.85, metalness: 0, reflect: 0 },
  awning_cream: { color: 0xe3d9bd, roughness: 0.85, metalness: 0, reflect: 0 },
  awning_blue: { color: 0x3a66a0, roughness: 0.85, metalness: 0, reflect: 0 },
  leaf: { color: 0x47803a, roughness: 0.8, metalness: 0, reflect: 0 },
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
};
/** 그림을 쓰는 재질의 거칠기 배율과 반사 세기. cobble 은 젖은 돌바닥이라 매끈하고 잘 비친다. */
const SURFACE: Record<string, { roughness: number; reflect: number }> = {
  cobble: { roughness: 0.42, reflect: 1.0 },
  paving: { roughness: 0.6, reflect: 0.6 },
  plaster: { roughness: 1, reflect: 0 },
  stone: { roughness: 1, reflect: 0 },
  wood: { roughness: 0.8, reflect: 0.25 },
  roof: { roughness: 0.9, reflect: 0.2 },
};
/** 물이 고이는 높이(m). 차도의 가장 낮은 곳(웅덩이와 보도 턱 밑)이 이 아래다. */
const PUDDLE_LEVEL = 0.01;
/** 빛을 내는 면의 밝기: 1 을 넘겨 빛무리가 걸리게 한다 (2700K 쯤의 색). */
const GLOW = new Color(1.0, 0.72, 0.42).multiplyScalar(1.3);
/** 젖은 바닥에 번지는 등불의 세기(거리 제곱으로 나눈다). 가로등, 쇼윈도, 줄조명 순. */
const LAMP_SHINE = 26;
const SHOP_SHINE = 10;
const STRING_SHINE = 7;
const SHINE_COLOR = new Color(1.0, 0.72, 0.42);

/** 젖은 바닥에 비칠 등의 자리(x, y, z)와 세기(w). 구운 빛에는 번들거림이 없어 등의 자리로 따로 계산한다. */
function shineLights(layout: ArtStreetLayout): Vector4[] {
  const lights = layout.lamps.map((lamp) => new Vector4(lamp.x, lamp.height - 0.35, lamp.z, LAMP_SHINE));
  const shop = layout.buildings.find((one) => one.id === layout.window.building);
  if (shop) {
    const inward = shop.side === 'n' ? -1 : 1;
    lights.push(new Vector4((layout.window.x0 + layout.window.x1) / 2, layout.window.top - 0.2, frontZ(layout, shop) + inward * 0.3, SHOP_SHINE));
  }
  // 줄조명은 줄마다 가운데 한 점으로 친다(늘어진 만큼 낮다).
  for (const one of layout.strings ?? []) lights.push(new Vector4((one.xn + one.xs) / 2, one.height - 0.6, 0, STRING_SHINE));
  return lights;
}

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

/** 젖은 바닥의 번들거림을 품질에 따라 켜고 끄는 손잡이 */
interface Shine {
  lights: { value: Vector4[] };
  color: { value: Color };
}

/**
 * 젖은 돌바닥: 낮은 곳(물 고인 자리)은 거울처럼 매끈하고 어둡게, 돌의 요철도 물에 덮여 평평하게.
 * 그리고 등불이 젖은 면에 길게 번지는 빛(정반사)을 등의 자리로 계산해 더한다.
 */
function wetGround(material: MeshStandardMaterial, shine: Shine): void {
  const count = shine.lights.value.length;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.artLights = shine.lights;
    shader.uniforms.artShine = shine.color;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vArtHeight;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvArtHeight = position.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vArtHeight;\nuniform vec4 artLights[${count}];\nuniform vec3 artShine;`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>\nfloat artWet = 1.0 - smoothstep(${(PUDDLE_LEVEL - 0.012).toFixed(4)}, ${PUDDLE_LEVEL.toFixed(4)}, vArtHeight);\ndiffuseColor.rgb *= mix(1.0, 0.5, artWet);`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.04, artWet);')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nvec3 artFlatNormal = normal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, artFlatNormal, artWet * 0.92));')
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        for (int i = 0; i < ${count}; i++) {
          vec3 artTo = (viewMatrix * vec4(artLights[i].xyz, 1.0)).xyz - geometryPosition;
          float artFar = max(dot(artTo, artTo), 0.25);
          vec3 artDir = artTo * inversesqrt(artFar);
          reflectedLight.directSpecular += artShine * (artLights[i].w * saturate(dot(geometryNormal, artDir)) / artFar) * BRDF_GGX(artDir, geometryViewDir, geometryNormal, material);
        }`,
      );
  };
  material.customProgramCacheKey = () => `art-street-wet-${count}`;
}

/** 견주어 보기용(?wet=planar): 차도 위에 얇게 덮는 평면 반사. 눈높이가 낮을수록(비스듬히 볼수록) 진하게 비친다. */
const MIRROR_SHADER = {
  name: 'ArtStreetMirror',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, tNormal: { value: null }, strength: { value: 0.75 } },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec3 vArtWorld;
    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vArtWorld = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    #include <common>
    uniform sampler2D tDiffuse;
    uniform sampler2D tNormal;
    uniform float strength;
    varying vec4 vUv;
    varying vec3 vArtWorld;
    void main() {
      // 돌의 요철만큼 비친 상을 흩는다.
      vec2 bump = texture2D(tNormal, vArtWorld.xz * 0.5).xy * 2.0 - 1.0;
      vec4 at = vUv;
      at.xy += bump * 0.025 * at.w;
      vec3 seen = normalize(cameraPosition - vArtWorld);
      float fresnel = 0.04 + 0.96 * pow(1.0 - saturate(seen.y), 5.0);
      gl_FragColor = vec4(texture2DProj(tDiffuse, at).rgb, min(1.0, fresnel * strength));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

export async function loadArtStreet(renderer: WebGLRenderer, quality: Quality): Promise<ArtStreetView> {
  const list = await readLoadList();
  const maxTextureSize = renderer.capabilities.maxTextureSize;
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const files = filesFor(list, quality, maxTextureSize);
  const layout = buildArtStreetPlan().layout;
  // 젖은 바닥을 두 방식으로 견주는 동안만 쓰는 주소: ?wet=planar
  const planar = new URLSearchParams(location.search).get('wet') === 'planar';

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
  const shine: Shine = { lights: { value: shineLights(layout) }, color: { value: SHINE_COLOR.clone() } };
  const others: Material[] = [];
  const standard = (name: string): MeshStandardMaterial => {
    const found = lit.get(name);
    if (found) return found;
    const plain = PLAIN[name];
    const material = new MeshStandardMaterial({ name, color: plain?.color ?? paintOf(name).tint ?? 0xffffff, roughness: plain?.roughness ?? 1, metalness: plain?.metalness ?? 0 });
    material.envMap = environment;
    material.lightMapIntensity = list.lightRange;
    if (name === 'cobble' || name === 'paving') wetGround(material, shine);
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

  // 평면 반사(견주어 보기용): 차도만 덮는다.
  let mirror: Reflector | null = null;
  if (planar) {
    const { x0, x1, half, kerb } = layout.ground;
    mirror = new Reflector(new PlaneGeometry(x1 - x0, (half - kerb) * 2), { textureWidth: 1024, textureHeight: 1024, clipBias: 0.003, shader: MIRROR_SHADER });
    mirror.name = 'art-street-mirror';
    mirror.rotation.x = -Math.PI / 2;
    mirror.position.set((x0 + x1) / 2, 0.03, 0);
    const mirrorMaterial = mirror.material as Material;
    mirrorMaterial.transparent = true;
    mirrorMaterial.depthWrite = false;
    mirror.renderOrder = 1;
    group.add(mirror);
    owned.push(mirror.geometry, mirror);
  }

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
        material.envMapIntensity = tier === 'low' ? 0 : mirror && name === 'cobble' ? 0.35 : surface.reflect;
      } else {
        material.envMapIntensity = tier === 'low' ? 0 : (PLAIN[name]?.reflect ?? 0);
      }
      material.needsUpdate = true;
    }
    // 낮음에서는 번들거림과 평면 반사를 끈다.
    shine.color.value.copy(SHINE_COLOR).multiplyScalar(tier === 'low' ? 0 : 1);
    if (mirror) {
      const bump = set.maps.cobble?.n ?? null;
      mirror.visible = tier !== 'low' && bump !== null;
      (mirror.material as unknown as { uniforms: Record<string, { value: unknown }> }).uniforms.tNormal.value = bump;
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
