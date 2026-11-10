// 1인칭 조작: 포인터 잠금으로 시점을 돌리고 WASD 로 걷는다. 이동 계산은 stepPlayer 가 한다.
import * as THREE from 'three';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';
import type { FloorNo } from '../data/types';
import { FLOOR_COUNT, FLOOR_HEIGHT, HALF, groundHeightAt, type Layout } from '../world/layout';
import { EYE_HEIGHT, stepPlayer, type PlayerState } from './stepPlayer';

export interface Controls {
  update(dt: number): void;
  /** false 면 입력을 무시한다 (살펴보기 화면 등) */
  enabled: boolean;
  /** 발 위치 */
  readonly position: THREE.Vector3;
  readonly floor: FloorNo;
  readonly locked: boolean;
  lock(): void;
  unlock(): void;
  onLockChange(listener: (locked: boolean) => void): void;
  /** 시작 위치와 방향으로 옮긴다 */
  place(x: number, y: number, z: number, yaw: number, pitch?: number): void;
}

const KEYS: Record<string, 'forward' | 'back' | 'left' | 'right' | 'run'> = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  ShiftLeft: 'run',
  ShiftRight: 'run',
};

export function createControls(camera: THREE.PerspectiveCamera, dom: HTMLElement, layout: Layout): Controls {
  const pointer = new PointerLockControls(camera, dom);
  const state: PlayerState = { pos: [0, 0, HALF - 7], vel: [0, 0, 0] };
  const held = { forward: false, back: false, left: false, right: false, run: false };
  const position = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const listeners: ((locked: boolean) => void)[] = [];
  let bob = 0;

  const release = () => {
    for (const key of Object.keys(held) as (keyof typeof held)[]) held[key] = false;
  };
  window.addEventListener('keydown', (event) => {
    const action = KEYS[event.code];
    if (!action || !pointer.isLocked) return;
    held[action] = true;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    const action = KEYS[event.code];
    if (action) held[action] = false;
  });
  window.addEventListener('blur', release);
  pointer.addEventListener('lock', () => listeners.forEach((listener) => listener(true)));
  pointer.addEventListener('unlock', () => {
    release();
    listeners.forEach((listener) => listener(false));
  });

  const sync = () => {
    position.set(state.pos[0], state.pos[1], state.pos[2]);
    camera.position.set(state.pos[0], state.pos[1] + EYE_HEIGHT + Math.sin(bob) * 0.035, state.pos[2]);
  };

  const controls: Controls = {
    enabled: true,
    position,
    get floor() {
      return Math.min(FLOOR_COUNT, Math.max(1, Math.round(state.pos[1] / FLOOR_HEIGHT) + 1)) as FloorNo;
    },
    get locked() {
      return pointer.isLocked;
    },
    lock() {
      try {
        const result = pointer.lock() as unknown;
        if (result && typeof (result as Promise<void>).catch === 'function') (result as Promise<void>).catch(() => {});
      } catch {
        // 브라우저가 잠금을 거부하면(연속 요청 등) 다음 클릭에서 다시 시도한다.
      }
    },
    unlock() {
      pointer.unlock();
    },
    onLockChange(listener) {
      listeners.push(listener);
    },
    place(x, y, z, yaw, pitch = 0) {
      state.pos = [x, y, z];
      euler.set(pitch, yaw, 0);
      camera.quaternion.setFromEuler(euler);
      sync();
    },
    update(dt) {
      const step = Math.min(dt, 0.05);
      if (controls.enabled && pointer.isLocked) {
        euler.setFromQuaternion(camera.quaternion);
        const input = {
          forward: Number(held.forward) - Number(held.back),
          right: Number(held.right) - Number(held.left),
          run: held.run,
          yaw: euler.y,
        };
        stepPlayer(state, input, step, layout.colliders);
        const speed = Math.hypot(state.vel[0], state.vel[2]);
        bob = speed > 0.1 ? bob + step * speed * 1.9 : bob * 0.9;
      }
      // 바닥(계단 포함)을 따라 높이를 맞춘다. 오를 때는 빠르게, 떨어질 때는 조금 천천히.
      const ground = groundHeightAt(state.pos[0], state.pos[2], state.pos[1]);
      const rate = ground > state.pos[1] ? 18 : 9;
      state.pos[1] += (ground - state.pos[1]) * Math.min(1, step * rate);
      if (Math.abs(ground - state.pos[1]) < 0.002) state.pos[1] = ground;
      sync();
    },
  };
  controls.place(0, 0, HALF - 7, 0);
  return controls;
}
