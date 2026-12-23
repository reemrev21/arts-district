// 화면에 그리기: 후처리(AO·블룸)를 거쳐 그리고, 후처리 결과가 비어 나오는 장치에서는 후처리 없이 그린다.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { Stage } from './stage';

export interface Effects {
  /** 반정밀 실수 버퍼에 그릴 수 있는 장치인지 */
  readonly floatTarget: boolean;
  /** 후처리 결과가 비어 나와 후처리를 끈 상태인지 */
  readonly broken: boolean;
  resize(width: number, height: number): void;
  /** 장면을 화면에 그린다. now 는 이번 프레임의 시각(밀리초) */
  render(now: number): void;
}

export function createEffects(
  renderer: THREE.WebGLRenderer,
  { scene, camera, lighting }: Stage,
  /** 후처리 없이 그려도 화면이 비어 있다 (한 번만 알린다) */
  onBlank: () => void,
): Effects {
  // 반정밀 실수 버퍼에 그릴 수 없는 그래픽 장치에서는 8비트 버퍼로 그린다 (그러지 않으면 거리가 검게 나온다).
  const floatTarget = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const target = new THREE.WebGLRenderTarget(1, 1, { type: floatTarget ? THREE.HalfFloatType : THREE.UnsignedByteType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const gtao = new GTAOPass(scene, camera, 1, 1);
  gtao.updateGtaoMaterial({ radius: 0.7, distanceExponent: 1.4, thickness: 1.2, scale: 1.1, samples: 12 });
  gtao.blendIntensity = 0.85;
  composer.addPass(gtao);
  // 음영 패스는 깊이와 법선을 재질 하나로 통째로 그려서, 잎 판처럼 그림의 투명한 곳을 오려 내는 재질도 네모난 판 그대로 찍힌다.
  // 그러면 나무 둘레에 네모난 그늘이 생기므로, 그 패스를 그리는 동안에는 오려 내는 재질의 물체를 감춘다.
  const cutouts: THREE.Object3D[] = [];
  scene.onBeforeRender = () => {
    if (scene.overrideMaterial !== gtao.normalMaterial) return;
    scene.traverseVisible((object) => {
      const material = (object as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (!material) return;
      if ((Array.isArray(material) ? material : [material]).some((one) => one.alphaTest > 0)) cutouts.push(object);
    });
    for (const object of cutouts) object.visible = false;
  };
  scene.onAfterRender = () => {
    for (const object of cutouts) object.visible = true;
    cutouts.length = 0;
  };
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.35, 0.6, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // 후처리(블룸·AO)를 거친 그림이 실제로 화면에 찍혔는지 가끔 확인한다.
  // 일부 그래픽 장치에서는 후처리 결과가 통째로 비어(투명하게) 나와 거리가 보이지 않는다. 그러면 후처리 없이 그린다.
  const gl = renderer.getContext();
  const probe = new Uint8Array(4);
  const PROBE_AT: [number, number][] = [[0.5, 0.5], [0.2, 0.25], [0.8, 0.25], [0.2, 0.75], [0.8, 0.75]];
  /** 방금 그린 화면이 비어 있는지: 배경이 늘 불투명하므로, 제대로 그렸다면 완전히 빈 점이 없다 */
  const drewNothing = () => {
    if (gl.isContextLost()) return false;
    const width = gl.drawingBufferWidth;
    const height = gl.drawingBufferHeight;
    for (const [u, v] of PROBE_AT) {
      gl.readPixels(Math.floor(width * u), Math.floor(height * v), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, probe);
      if (probe[0] || probe[1] || probe[2] || probe[3]) return false;
    }
    return true;
  };
  let effectsBroken = false;
  let blankChecks = 0;
  let checks = 0;
  let nextCheck = 0;
  let warned = false;

  return {
    floatTarget,
    get broken() {
      return effectsBroken;
    },
    resize(width, height) {
      renderer.setSize(width, height, false);
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(width, height);
    },
    render(now) {
      const glow = lighting.bloom;
      gtao.enabled = lighting.ao;
      bloom.enabled = glow > 0;
      bloom.strength = glow;
      const effects = !effectsBroken && (gtao.enabled || bloom.enabled);
      if (effects) composer.render();
      else renderer.render(scene, camera);
      if (now >= nextCheck) {
        // 처음 몇 번은 자주 보고, 그 뒤로는 드물게 본다.
        nextCheck = now + (checks++ < 8 ? 200 : 1500);
        blankChecks = drewNothing() ? blankChecks + 1 : 0;
        if (blankChecks >= 2) {
          blankChecks = 0;
          if (effects) {
            effectsBroken = true;
            console.warn('후처리 결과가 비어 있어 후처리 없이 그립니다.');
          } else if (!warned) {
            warned = true;
            console.warn('화면에 아무것도 그려지지 않습니다.');
            onBlank();
          }
        }
      }
    },
  };
}
