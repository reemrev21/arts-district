// 문 너머 보이기: 거리와 박물관 실내는 따로 지은 두 장소라, 문을 드나드는 동안에는
// 건너편 장소를 같은 눈높이·같은 방향에서 따로 그려 문틀 안에 비춘다.
// 문턱을 넘는 순간 장소를 바꿔도 보이던 그림과 똑같이 이어진다.
import { Color, HalfFloatType, PerspectiveCamera, Plane, ShaderMaterial, UnsignedByteType, Vector2, Vector4, WebGLRenderTarget, type Matrix4, type WebGLRenderer } from 'three';

/** 건물 문의 유리판이 실내에서 놓이는 자리 (z). 출구 문짝과 손잡이보다 로비 안쪽이다. */
export const LOBBY_PLANE = -0.75;
/** 실내 출구 뒤의 판이 거리에서 놓이는 자리: 건물 문 유리판에서 이만큼 앞 (문틀과 닫힌 문짝 바깥) */
export const STREET_PLANE = 0.5;
/** 문 앞 이 거리에서 장소를 바꾼다. 더 다가가면 판이 카메라 앞면에 잘려 건물 속이 보인다. */
export const SWAP_AT = -0.3;
/** 문이 다 열리는 데 걸리는 시간 (초) */
export const DOOR_TIME = 0.9;

export interface Portal {
  /** 문틀을 채운 판에 입힐 재질 */
  material: ShaderMaterial;
  /** 건너편 장소를 그릴 카메라 */
  camera: PerspectiveCamera;
  /** 건너편 좌표에서 문 판이 놓인 면. 법선이 보이는 쪽을 향한다. 이 면보다 카메라 쪽에 있는 것(벽, 문)은 그리지 않는다. */
  clip: Plane;
  target: WebGLRenderTarget;
  /** 보는 카메라에 맞춰 건너편 카메라를 놓는다. toOther: 이쪽 좌표 → 건너편 좌표 */
  aim(camera: PerspectiveCamera, toOther: Matrix4): void;
  /** 그리는 버퍼 크기에 맞춘다 */
  fit(renderer: WebGLRenderer): void;
  /** 닫힌 유리(tint)에서 문 너머 그림으로: 0 – 1 */
  setReveal(reveal: number): void;
  /** 건너편과 이쪽의 노출 차이를 맞춘다 */
  setGain(gain: number): void;
  setTint(color: Color): void;
  /** 그림 버퍼를 비운다 (다시 쓰면 새로 잡힌다) */
  release(): void;
}

export function createPortal(float: boolean): Portal {
  const target = new WebGLRenderTarget(1, 1, { type: float ? HalfFloatType : UnsignedByteType, samples: 4 });
  const size = new Vector2(1, 1);
  const material = new ShaderMaterial({
    uniforms: { map: { value: target.texture }, size: { value: size }, gain: { value: 1 }, reveal: { value: 0 }, tint: { value: new Color(0x0c0e11) } },
    vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // 화면의 같은 자리를 그대로 가져온다 (건너편을 같은 화각으로 그렸으므로 원근이 맞는다).
    fragmentShader: `
      uniform sampler2D map;
      uniform vec2 size;
      uniform float gain;
      uniform float reveal;
      uniform vec3 tint;
      void main() {
        vec3 beyond = texture2D(map, gl_FragCoord.xy / size).rgb * gain;
        gl_FragColor = vec4(mix(tint, beyond, reveal), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    fog: false,
  });
  const camera = new PerspectiveCamera();
  camera.matrixAutoUpdate = false;
  const clip = new Plane();
  const near = new Plane();
  const c = new Vector4();
  const q = new Vector4();
  return {
    material,
    camera,
    clip,
    target,
    aim(view, toOther) {
      view.updateMatrixWorld();
      camera.matrix.multiplyMatrices(toOther, view.matrixWorld);
      camera.matrixWorld.copy(camera.matrix);
      camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
      camera.matrix.decompose(camera.position, camera.quaternion, camera.scale);
      camera.projectionMatrix.copy(view.projectionMatrix);
      // 카메라 앞면을 문 판에 비스듬히 맞춘다 (거울 그리기와 같은 방법). 재질마다 자르는 면을 넣는 것과 달리 셰이더를 다시 만들지 않는다.
      near.copy(clip).applyMatrix4(camera.matrixWorldInverse);
      c.set(near.normal.x, near.normal.y, near.normal.z, near.constant);
      const e = camera.projectionMatrix.elements;
      q.set((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
      c.multiplyScalar(2 / c.dot(q));
      e[2] = c.x;
      e[6] = c.y;
      e[10] = c.z + 1;
      e[14] = c.w;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    },
    fit(renderer) {
      renderer.getDrawingBufferSize(size);
      if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y);
    },
    setReveal(reveal) {
      material.uniforms.reveal.value = reveal;
    },
    setGain(gain) {
      material.uniforms.gain.value = gain;
    },
    setTint(color) {
      material.uniforms.tint.value.copy(color);
    },
    release() {
      target.dispose();
    },
  };
}

const ease = (k: number) => k * k * (3 - 2 * k);
const clamp01 = (k: number) => Math.min(1, Math.max(0, k));

/** 문을 지나는 걸음. 문 기준 좌표: s 는 문 안쪽으로 +(문 판이 0), l 은 옆으로 벗어난 거리 */
export interface DoorWalk {
  duration: number;
  /** t 초 뒤의 자리와, 처음 고개 방향이 남은 정도(1 – 0) */
  at(t: number): { s: number; l: number; turn: number };
}

/**
 * 지금 자리(s0, l0)에서 문 가운데를 지나 sEnd 까지 걷는다.
 * 고개를 문 쪽으로 다 돌린 뒤에, 그리고 문이 거의 열린 뒤에 문턱에 닿도록 필요한 만큼 기다렸다 걷는다.
 * turnAngle: 문 쪽을 보려면 돌려야 하는 각 (라디안)
 */
export function planDoorWalk(s0: number, l0: number, sEnd: number, turnAngle: number): DoorWalk {
  const walk = Math.min(3.6, Math.max(1.5, Math.hypot(sEnd - s0, l0) / 2.2));
  const turnTime = 0.45 + Math.min(1, Math.abs(turnAngle) / Math.PI) * 0.55;
  const sAt = (u: number) => s0 + (sEnd - s0) * ease(clamp01(u));
  /** 걷기 시작한 뒤 s 에 닿는 데 걸리는 시간 */
  const reach = (s: number) => {
    if (s0 >= s) return 0;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (sAt(mid) < s) lo = mid;
      else hi = mid;
    }
    return hi * walk;
  };
  // 문짝이 휘두르는 자리(2.3 m)에 들어서기 전에 문이 거의 열리고, 문턱 앞(0.9 m)에서는 정면을 본다.
  const delay = Math.max(0, turnTime - reach(-0.9), DOOR_TIME * 0.8 - reach(-2.3));
  // 옆으로 벗어난 만큼은 문 앞 0.8 m 까지 오는 동안 줄인다. 문 가까이에서 기다렸다 걷는 때에는 기다리는 동안 옆걸음으로 줄인다.
  const centre = Math.max(0.5, -0.8 - s0);
  return {
    duration: delay + walk,
    at(t) {
      const s = sAt((t - delay) / walk);
      const side = Math.max(ease(clamp01((s - s0) / centre)), delay > 0 ? ease(clamp01(t / delay)) : 0);
      return { s, l: l0 * (1 - side), turn: 1 - ease(clamp01(t / turnTime)) };
    },
  };
}
