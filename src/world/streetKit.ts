// Blender 로 만든 거리 모델 묶음(public/street/kit.glb)을 받아 나무·관목·의자·가로등·안내판·이름 기둥의 도형과 재질을 내준다.
// 모델과 텍스처는 scripts/blender/street_kit.py 가 만든다 (외부 자료 없음).
import { BufferAttribute, BufferGeometry, DoubleSide, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, Texture, TextureLoader, Vector3 } from 'three';
import { assetUrl, loadParts } from './assets';

export interface StreetKit {
  /** 모델 이름과 재질 이름으로 도형을 찾는다 (예: 'bench', 'wood'). 여럿이 함께 쓰므로 바꾸려면 clone 한다. */
  part(model: string, material: string): BufferGeometry;
  /** 낮은 품질에서는 가지와 잎 판을 줄인 나무(`_lite`)를 내준다. 바꾼 뒤에는 나무를 다시 세워야 한다. */
  setLite(lite: boolean): void;
  leafMat: MeshStandardMaterial;
  barkMat: MeshStandardMaterial;
  /** 풀 포기 ('tuft', 'blade') */
  bladeMat: MeshStandardMaterial;
  dispose(): void;
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/**
 * 잎 뭉치 판을 다듬는다.
 * - 법선을 수관 가운데에서 바깥으로 뻗게 해 나무 한 덩어리로 빛을 받게 하되, 판이 놓인 방향을 섞어 잎 덩이마다 밝고 어두운 면이 생기게 한다.
 * - 수관 속과 아래쪽을 어둡고 푸르게, 겉을 밝고 누르게 칠한다 (잎에 가려 빛이 덜 드는 곳과 볕을 받는 곳).
 * - 판마다 밝기를 조금씩 달리해 한 가지 색으로 뭉개지지 않게 한다.
 * - 뒷면도 같은 법선으로 보이도록 면을 뒤집어 한 벌 더 넣는다.
 */
function shapeLeaves(source: BufferGeometry, conifer: boolean): BufferGeometry {
  const g = source.clone();
  g.computeBoundingBox();
  const box = g.boundingBox!;
  const centre = box.getCenter(new Vector3());
  const half = box.getSize(new Vector3()).multiplyScalar(0.5);
  const position = g.getAttribute('position');
  // 판은 평평해서, 받은 법선이 곧 판이 놓인 방향이다 (네 꼭짓점이 같다).
  const facing = g.getAttribute('normal');
  const normal = new Float32Array(position.count * 3);
  const color = new Float32Array(position.count * 3);
  const n = new Vector3();
  const card = new Vector3();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    if (facing) card.fromBufferAttribute(facing, i);
    else card.set(0, 1, 0);
    // 판마다 다른 값 (0~1): 판의 방향에서 얻는다.
    const dice = Math.abs(Math.sin(card.x * 127.1 + card.y * 311.7 + card.z * 74.7) * 43758.5453) % 1;
    let depth: number;
    if (conifer) {
      const reach = Math.hypot(x, z);
      n.set(x, reach * 0.55 + 0.05, z).normalize();
      // 줄기에서 멀수록, 위로 갈수록 밝다.
      const t = (y - box.min.y) / (half.y * 2);
      depth = smooth(0.1, 0.9, reach / (half.x * (1.05 - t * 0.8))) * 0.75 + t * 0.25;
    } else {
      n.set((x - centre.x) / half.x, (y - centre.y) / half.y + 0.25, (z - centre.z) / half.z).normalize();
      if (card.dot(n) < 0) card.negate();
      depth = smooth(0.2, 0.95, Math.hypot((x - centre.x) / half.x, (y - centre.y) / half.y, (z - centre.z) / half.z));
      depth = depth * 0.65 + smooth(-0.9, 0.7, (y - centre.y) / half.y) * 0.35;
      n.multiplyScalar(0.62).addScaledVector(card, 0.38).normalize();
    }
    normal.set([n.x, n.y, n.z], i * 3);
    const shade = (0.36 + depth * 0.64) * (0.86 + dice * 0.28);
    // 속은 푸른 그늘, 겉은 볕에 누른 빛.
    color.set([shade * (0.86 + depth * 0.2), shade, shade * (1.08 - depth * 0.2)], i * 3);
  }
  g.setAttribute('normal', new BufferAttribute(normal, 3));
  g.setAttribute('color', new BufferAttribute(color, 3));
  const index = g.index ? Array.from(g.index.array) : Array.from({ length: position.count }, (_, i) => i);
  const both = index.slice();
  for (let i = 0; i < index.length; i += 3) both.push(index[i], index[i + 2], index[i + 1]);
  g.setIndex(both);
  return g;
}

/**
 * 잎이 바람에 살랑이게 한다: 높은 곳일수록 크게(가장 커야 몇 cm), 나무마다 박자가 다르게 흔든다.
 * 관목처럼 낮은 것은 움직이지 않는다. 움직임 줄이기를 켠 기기에서는 흔들지 않는다.
 */
function sway(material: MeshStandardMaterial): void {
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const time = { value: 0 };
  const wind = { value: still ? 0 : 1 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.uniforms.uWind = wind;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uWind;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float swayPhase = instanceMatrix[3].x * 0.35 + instanceMatrix[3].z * 0.27;
        #else
          float swayPhase = 0.0;
        #endif
        float swayAmount = uWind * smoothstep(1.4, 6.0, transformed.y);
        vec3 swayAt = transformed;
        transformed.x += swayAmount * (sin(uTime * 1.1 + swayPhase + swayAt.y * 0.5) * 0.045 + sin(uTime * 2.7 + swayAt.x * 2.3 + swayAt.z * 1.9 + swayPhase) * 0.022);
        transformed.z += swayAmount * (cos(uTime * 0.9 + swayPhase * 1.3 + swayAt.y * 0.4) * 0.04 + sin(uTime * 3.1 + swayAt.z * 2.1 + swayAt.x * 1.3) * 0.02);
        transformed.y += swayAmount * sin(uTime * 2.3 + swayAt.x * 1.7 + swayAt.z * 2.9 + swayPhase) * 0.014;`,
      );
  };
  material.onBeforeRender = () => {
    time.value = performance.now() / 1000;
  };
}

/** 풀 포기: 밑동은 어둡고 끝은 밝게 칠하고, 잔디밭과 같은 빛을 받도록 법선을 위로 세운다. */
function shapeTuft(source: BufferGeometry): BufferGeometry {
  const g = source.clone();
  g.computeBoundingBox();
  const top = g.boundingBox!.max.y || 1;
  const position = g.getAttribute('position');
  const normal = new Float32Array(position.count * 3);
  const color = new Float32Array(position.count * 3);
  const n = new Vector3();
  for (let i = 0; i < position.count; i++) {
    n.set(position.getX(i) * 2, 1, position.getZ(i) * 2).normalize();
    normal.set([n.x, n.y, n.z], i * 3);
    const shade = 0.5 + smooth(0, 1, position.getY(i) / top) * 0.5;
    color.set([shade, shade, shade], i * 3);
  }
  g.setAttribute('normal', new BufferAttribute(normal, 3));
  g.setAttribute('color', new BufferAttribute(color, 3));
  return g;
}

export async function loadStreetKit(): Promise<StreetKit> {
  const textures = new TextureLoader();
  const tex = async (path: string, srgb: boolean, repeat: boolean) => {
    const map = await textures.loadAsync(assetUrl(path));
    if (srgb) map.colorSpace = SRGBColorSpace;
    if (repeat) map.wrapS = map.wrapT = RepeatWrapping;
    // glTF 의 UV 는 그림의 왼쪽 위가 원점이다. 뒤집으면 잎 칸이 서로 바뀐다 (활엽수에 침엽 칸이 입혀진다).
    map.flipY = false;
    map.anisotropy = 4;
    return map;
  };
  const [parts, leaves, barkColor, barkNormal, barkOrm] = await Promise.all([
    loadParts('kit.glb'),
    tex('leaves.webp', true, false),
    tex('tex/bark_c.webp', true, true),
    tex('tex/bark_n.webp', false, true),
    tex('tex/bark_orm.webp', false, true),
  ]);
  const owned: Texture[] = [leaves, barkColor, barkNormal, barkOrm];
  for (const [key, geometry] of parts.entries()) {
    const [model, material] = key.split('/');
    if (material === 'leaves') parts.replace(model, material, shapeLeaves(geometry, model.startsWith('tree_pine')));
    if (model === 'tuft') parts.replace(model, material, shapeTuft(geometry));
  }

  const leafMat = new MeshStandardMaterial({ map: leaves, alphaTest: 0.3, vertexColors: true, roughness: 0.8, envMapIntensity: 0.3 });
  sway(leafMat);
  const barkMat = new MeshStandardMaterial({ map: barkColor, normalMap: barkNormal, roughnessMap: barkOrm, aoMap: barkOrm, roughness: 1, envMapIntensity: 0.3 });
  barkMat.normalScale.setScalar(1.4);
  const bladeMat = new MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 1, side: DoubleSide, envMapIntensity: 0.2 });
  let lite = false;

  return {
    part: (model, material) => parts.part(lite && model.startsWith('tree_') ? `${model}_lite` : model, material),
    setLite(next) {
      lite = next;
    },
    leafMat,
    barkMat,
    bladeMat,
    dispose() {
      parts.dispose();
      for (const map of owned) map.dispose();
      leafMat.dispose();
      barkMat.dispose();
      bladeMat.dispose();
    },
  };
}
