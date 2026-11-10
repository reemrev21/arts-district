// 1인칭 조작: 끌어서 둘러보고, 누른 자리로 걸어간다 (마우스·터치·펜 공통). 키보드로도 걷는다.
// 이동 계산은 stepPlayer 가 한다.
import * as THREE from 'three';
import type { FloorNo } from '../data/types';
import { FLOOR_COUNT, FLOOR_HEIGHT, HALF, groundHeightAt, type Layout } from '../world/layout';
import { isTap, steerToward } from './pointer';
import { EYE_HEIGHT, stepPlayer, type PlayerState } from './stepPlayer';

export interface Controls {
  update(dt: number): void;
  /** false 면 입력을 무시한다 (시작·메뉴·살펴보기 화면) */
  enabled: boolean;
  /** 발 위치 */
  readonly position: THREE.Vector3;
  readonly floor: FloorNo;
  /** 마우스가 가리키는 곳 (화면 좌표 -1..1). 끄는 중이거나 터치면 null */
  readonly hover: THREE.Vector2 | null;
  /** 걸어가고 있는 목표 (x, z). 없으면 null */
  readonly walkTarget: [number, number] | null;
  /** 끌지 않고 짧게 눌렀을 때 */
  onTap(listener: (point: THREE.Vector2) => void): void;
  walkTo(x: number, z: number): void;
  /** 시작 위치와 방향으로 옮긴다 */
  place(x: number, y: number, z: number, yaw: number, pitch?: number): void;
}

type Action = 'forward' | 'back' | 'left' | 'right' | 'turnLeft' | 'turnRight' | 'run';
const KEYS: Record<string, Action> = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  KeyD: 'right',
  ArrowLeft: 'turnLeft',
  ArrowRight: 'turnRight',
  ShiftLeft: 'run',
  ShiftRight: 'run',
};
const LOOK_SPEED: Record<string, number> = { mouse: 0.0035, touch: 0.005, pen: 0.005 };
const MAX_PITCH = 1.2;
const TURN_SPEED = 1.8;
const WHEEL_STEP = 2.5;

export function createControls(camera: THREE.PerspectiveCamera, dom: HTMLElement, layout: Layout): Controls {
  const state: PlayerState = { pos: [0, 0, HALF - 7], vel: [0, 0, 0] };
  const held: Record<Action, boolean> = { forward: false, back: false, left: false, right: false, turnLeft: false, turnRight: false, run: false };
  const position = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const taps: ((point: THREE.Vector2) => void)[] = [];
  const hoverPoint = new THREE.Vector2();
  let hovering = false;
  let yaw = 0;
  let pitch = 0;
  let bob = 0;
  let target: [number, number] | null = null;
  let stuck = { time: 0, distance: Infinity };
  let press: { id: number; x: number; y: number; lastX: number; lastY: number; time: number; dragging: boolean } | null = null;

  const release = () => {
    for (const key of Object.keys(held) as Action[]) held[key] = false;
  };
  const toPoint = (event: PointerEvent, out: THREE.Vector2) => {
    const rect = dom.getBoundingClientRect();
    return out.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
  };

  window.addEventListener('keydown', (event) => {
    const action = KEYS[event.code];
    if (!action || !controls.enabled || event.ctrlKey || event.metaKey || event.altKey) return;
    held[action] = true;
    if (action !== 'run') target = null;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    const action = KEYS[event.code];
    if (action) held[action] = false;
  });
  window.addEventListener('blur', release);

  dom.addEventListener('pointerdown', (event) => {
    if (!controls.enabled || press || (event.pointerType === 'mouse' && event.button !== 0)) return;
    press = { id: event.pointerId, x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY, time: performance.now(), dragging: false };
    dom.setPointerCapture?.(event.pointerId);
  });
  dom.addEventListener('pointermove', (event) => {
    if (!press) {
      hovering = controls.enabled && event.pointerType === 'mouse';
      if (hovering) toPoint(event, hoverPoint);
      return;
    }
    if (event.pointerId !== press.id) return;
    if (!press.dragging && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 8) {
      press.dragging = true;
      hovering = false;
      dom.classList.add('is-dragging');
    }
    if (press.dragging) {
      // 장면을 손으로 잡아 끄는 방향: 오른쪽으로 끌면 왼쪽을 본다.
      const speed = LOOK_SPEED[event.pointerType] ?? LOOK_SPEED.mouse;
      yaw += (event.clientX - press.lastX) * speed;
      pitch = Math.min(MAX_PITCH, Math.max(-MAX_PITCH, pitch + (event.clientY - press.lastY) * speed));
    }
    press.lastX = event.clientX;
    press.lastY = event.clientY;
  });
  const end = (event: PointerEvent, cancelled: boolean) => {
    if (!press || event.pointerId !== press.id) return;
    const tapped = !cancelled && !press.dragging && isTap(event.clientX - press.x, event.clientY - press.y, performance.now() - press.time);
    press = null;
    dom.classList.remove('is-dragging');
    if (tapped && controls.enabled) {
      const point = toPoint(event, new THREE.Vector2());
      taps.forEach((listener) => listener(point));
    }
  };
  dom.addEventListener('pointerup', (event) => end(event, false));
  dom.addEventListener('pointercancel', (event) => end(event, true));
  dom.addEventListener('pointerleave', () => (hovering = false));
  dom.addEventListener(
    'wheel',
    (event) => {
      if (!controls.enabled) return;
      event.preventDefault();
      const direction = event.deltaY < 0 ? 1 : -1;
      controls.walkTo(state.pos[0] - Math.sin(yaw) * WHEEL_STEP * direction, state.pos[2] - Math.cos(yaw) * WHEEL_STEP * direction);
    },
    { passive: false },
  );

  const sync = () => {
    euler.set(pitch, yaw, 0);
    camera.quaternion.setFromEuler(euler);
    position.set(state.pos[0], state.pos[1], state.pos[2]);
    camera.position.set(state.pos[0], state.pos[1] + EYE_HEIGHT + Math.sin(bob) * 0.035, state.pos[2]);
  };

  const controls: Controls = {
    enabled: true,
    position,
    get floor() {
      return Math.min(FLOOR_COUNT, Math.max(1, Math.round(state.pos[1] / FLOOR_HEIGHT) + 1)) as FloorNo;
    },
    get hover() {
      return hovering && controls.enabled ? hoverPoint : null;
    },
    get walkTarget() {
      return target;
    },
    onTap(listener) {
      taps.push(listener);
    },
    walkTo(x, z) {
      target = [x, z];
      stuck = { time: 0, distance: Infinity };
    },
    place(x, y, z, nextYaw, nextPitch = 0) {
      state.pos = [x, y, z];
      yaw = nextYaw;
      pitch = nextPitch;
      target = null;
      sync();
    },
    update(dt) {
      const step = Math.min(dt, 0.05);
      if (controls.enabled) {
        yaw += (Number(held.turnLeft) - Number(held.turnRight)) * TURN_SPEED * step;
        let input = { forward: Number(held.forward) - Number(held.back), right: Number(held.right) - Number(held.left) };
        if (target) {
          const steer = steerToward([state.pos[0], state.pos[2]], target, yaw);
          if (steer) input = steer;
          else target = null;
        }
        stepPlayer(state, { ...input, run: held.run, yaw }, step, layout.colliders);
        if (target) {
          // 벽이나 전시대에 막혀 더 가까워지지 못하면 그 자리에서 멈춘다.
          const distance = Math.hypot(target[0] - state.pos[0], target[1] - state.pos[2]);
          if (distance < stuck.distance - 0.05) stuck = { time: 0, distance };
          else if ((stuck.time += step) > 0.4) target = null;
        }
        const speed = Math.hypot(state.vel[0], state.vel[2]);
        bob = speed > 0.1 ? bob + step * speed * 1.9 : bob * 0.9;
      } else {
        release();
        press = null;
        target = null;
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
