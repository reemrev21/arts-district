// 문을 걸어서 지난다: 문틀 안에 건너편 장소를 비추고, 문턱에서 장소를 바꾼 뒤 같은 걸음으로 이어 걷는다.
import * as THREE from 'three';
import type { Audio } from '../audio/audio';
import type { Exhibits } from '../exhibits/exhibits';
import type { Controls } from '../player/controls';
import type { DistrictView } from '../world/district';
import type { InteriorView } from '../world/interior';
import { DOOR_TIME, SWAP_AT, planDoorWalk, type Portal } from '../world/portal';
import { yawToward, type Environment } from '../world/types';
import type { Atmosphere } from './atmosphere';
import type { Beyond } from './beyond';
import type { AppState } from './state';
import { ease, nextFrame, type Tweens } from './tweens';

/** origin·forward: 지금 장소에서 문 판의 가운데(바닥)와 문 안쪽 방향. toOther: 지금 좌표 → 건너편 좌표. */
export interface DoorWalkOptions {
  origin: THREE.Vector3;
  forward: [number, number];
  end: number;
  toOther: THREE.Matrix4;
  env: Environment;
  interior: InteriorView;
  glass: THREE.Mesh;
  tint: THREE.Color;
  door: (open: number) => void;
  /** 걸어가는 쪽 바닥 높이 */
  ground: (x: number, z: number) => number;
  /** 건너편에서 설 높이와 볼 방향 */
  otherY: number;
  otherYaw: number;
  swap: () => void;
}

export interface DoorWalker {
  /** 문을 드나드는 동안 문틀 안에 비출 건너편 장소. 드나드는 중이 아니면 null */
  readonly beyond: Beyond | null;
  /** 문턱(SWAP_AT)에서 swap 으로 장소를 바꾼다 */
  walkThrough(opts: DoorWalkOptions): Promise<void>;
  /** 창 크기가 바뀌었다 */
  resize(): void;
}

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

export function createDoorWalker(deps: {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  state: AppState;
  controls: Controls;
  audio: Audio;
  exhibits: Exhibits;
  district: DistrictView;
  atmosphere: Atmosphere;
  tweens: Tweens;
  portal: Portal;
}): DoorWalker {
  const { renderer, scene, state, controls, audio, exhibits, district, atmosphere, tweens, portal } = deps;
  const exhibitGroup = scene.getObjectByName('exhibits')!;
  let beyond: Beyond | null = null;
  const point = new THREE.Vector3();
  const walkThrough = async (opts: DoorWalkOptions) => {
    const { origin, forward, toOther } = opts;
    const [fx, fz] = forward;
    const from = controls.position;
    const s0 = Math.min(-0.05, (from.x - origin.x) * fx + (from.z - origin.z) * fz);
    const l0 = (from.x - origin.x) * -fz + (from.z - origin.z) * fx;
    const yawHere = yawToward(fx, fz);
    const turn0 = wrap(controls.yaw - yawHere);
    const pitch0 = controls.pitch;
    const walk = planDoorWalk(s0, l0, opts.end, Math.max(Math.abs(turn0), Math.abs(pitch0) * 2));

    // 문 너머를 비추기 시작한다. 유리는 닫힌 모습에서 차츰 걷힌다.
    const shown = opts.glass.material;
    const wasVisible = opts.glass.visible;
    const here = atmosphere.environment();
    portal.fit(renderer);
    portal.setGain(opts.env.exposure / here.exposure);
    portal.setTint(opts.tint);
    portal.setReveal(0);
    opts.glass.material = portal.material;
    opts.glass.visible = true;
    beyond = {
      portal,
      toOther,
      env: opts.env,
      show: (other, dt) => {
        // 걸어 들어갈 때는 실내가, 걸어 나올 때는 거리가 건너편이다.
        const indoors = Boolean(state.inside);
        const outdoors = other ? indoors : !indoors;
        district.group.visible = outdoors;
        opts.interior.group.visible = !outdoors;
        exhibitGroup.visible = !outdoors;
        if (other && !indoors) exhibits.update(portal.camera.position, dt);
      },
    };
    // 건너편이 처음 그려지며 재질이 준비되는 동안의 멈칫거림이 걸음에 섞이지 않게 두 프레임 기다린다.
    await nextFrame();
    await nextFrame();
    audio.door();

    let swapped = false;
    await tweens.tween(walk.duration, (k) => {
      const t = k * walk.duration;
      const { s, l, turn } = walk.at(t);
      opts.door(ease(Math.min(1, t / DOOR_TIME)));
      portal.setReveal(ease(Math.min(1, t / 0.5)));
      if (!swapped && s >= SWAP_AT) {
        swapped = true;
        beyond = null;
        opts.glass.material = shown;
        opts.glass.visible = wasVisible;
        opts.swap();
      }
      point.set(origin.x + fx * s - fz * l, 0, origin.z + fz * s + fx * l);
      if (swapped) {
        point.y = origin.y;
        point.applyMatrix4(toOther);
        controls.place(point.x, opts.otherY, point.z, opts.otherYaw + turn0 * turn, pitch0 * turn);
      } else {
        controls.place(point.x, opts.ground(point.x, point.z), point.z, yawHere + turn0 * turn, pitch0 * turn);
      }
    });
    portal.release();
  };
  return {
    get beyond() {
      return beyond;
    },
    walkThrough,
    resize() {
      if (beyond) portal.fit(renderer);
    },
  };
}
