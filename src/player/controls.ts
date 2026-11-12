// 1인칭 조작: 끌어서 둘러보고, 누른 자리로 걸어간다 (마우스·터치·펜 공통). 키보드로도 걷는다.
// 이동 계산은 stepPlayer 가 한다. 걷는 공간(거리 또는 박물관 내부)은 setWorld 로 바꿔 끼운다.
import * as THREE from 'three';
import type { Walkable } from '../world/types';
import { isTap, steerToward } from './pointer';
import { EYE_HEIGHT, stepPlayer, type PlayerState } from './stepPlayer';

export interface Seat {
  /** 앉는 자리 (발 위치) */
  position: [number, number, number];
  /** 벤치 앞쪽. 일어설 때 나오는 방향이고, 앉아서 보는 방향은 정하지 않는다. */
  yaw: number;
}

export interface Controls {
  update(dt: number): void;
  /** false 면 입력을 무시한다 (시작·메뉴·살펴보기 화면, 장소 전환 중) */
  enabled: boolean;
  /** 둘러보기 감도 배율 (1 이 기본) */
  sensitivity: number;
  /** 위아래 둘러보기 뒤집기 */
  invertLook: boolean;
  /** Shift 없이도 달린다 */
  autoRun: boolean;
  /** 걸을 때 화면 흔들림 */
  bob: boolean;
  /** 발 위치 */
  readonly position: THREE.Vector3;
  readonly yaw: number;
  /** 고개를 든 각 (위가 +) */
  readonly pitch: number;
  readonly sitting: boolean;
  /** 마우스가 가리키는 곳 (화면 좌표 -1..1). 끄는 중이거나 터치면 null */
  readonly hover: THREE.Vector2 | null;
  /** 걸어가고 있는 목표 (x, z). 없으면 null */
  readonly walkTarget: [number, number] | null;
  /** 끌지 않고 짧게 눌렀을 때 */
  onTap(listener: (point: THREE.Vector2) => void): void;
  /**
   * 관람객이 직접 조작했을 때 알린다: 끌어서 둘러보기(끌기로 판정된 순간), 누르기, 휠, 걷기·돌기 키.
   * enabled 가 false 면 알리지 않는다. walkTo/place/sit 을 코드가 부르는 것은 알리지 않는다
   */
  onUserInput(listener: () => void): void;
  walkTo(x: number, z: number): void;
  /** 걷는 공간을 바꾼다 */
  setWorld(world: Walkable): void;
  /** 위치와 방향을 옮긴다 */
  place(x: number, y: number, z: number, yaw: number, pitch?: number): void;
  /** 보던 방향 그대로 벤치에 앉는다. 움직이면 일어선다. */
  sit(seat: Seat): void;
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
const SIT_EYE = 1.12;
const EMPTY: Walkable = { colliders: [], groundHeightAt: () => 0 };

export function createControls(camera: THREE.PerspectiveCamera, dom: HTMLElement): Controls {
  const state: PlayerState = { pos: [0, 0, 0], vel: [0, 0, 0] };
  const held: Record<Action, boolean> = { forward: false, back: false, left: false, right: false, turnLeft: false, turnRight: false, run: false };
  const position = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const taps: ((point: THREE.Vector2) => void)[] = [];
  const inputs: (() => void)[] = [];
  const touched = () => {
    if (controls.enabled) inputs.forEach((listener) => listener());
  };
  const hoverPoint = new THREE.Vector2();
  let world = EMPTY;
  let hovering = false;
  let yaw = 0;
  let pitch = 0;
  let bob = 0;
  let eye = EYE_HEIGHT;
  let seat: Seat | null = null;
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
  const stand = () => {
    if (!seat) return;
    // 벤치 앞으로 한 걸음 나와 일어선다.
    state.pos = [seat.position[0] - Math.sin(seat.yaw) * 0.9, seat.position[1], seat.position[2] - Math.cos(seat.yaw) * 0.9];
    seat = null;
  };

  window.addEventListener('keydown', (event) => {
    const action = KEYS[event.code];
    if (!action || !controls.enabled || event.ctrlKey || event.metaKey || event.altKey) return;
    held[action] = true;
    if (action !== 'run') {
      target = null;
      touched();
    }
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
      touched();
    }
    if (press.dragging) {
      // 장면을 손으로 잡아 끄는 방향: 오른쪽으로 끌면 왼쪽을 본다.
      const speed = (LOOK_SPEED[event.pointerType] ?? LOOK_SPEED.mouse) * controls.sensitivity;
      yaw += (event.clientX - press.lastX) * speed;
      const vertical = (event.clientY - press.lastY) * speed * (controls.invertLook ? -1 : 1);
      pitch = Math.min(MAX_PITCH, Math.max(-MAX_PITCH, pitch + vertical));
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
      // 탭 처리(걸어가기 등)보다 먼저 알려, 알림을 받은 쪽이 멈추며 지운 것을 탭이 다시 정하게 한다.
      touched();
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
      touched();
      const direction = event.deltaY < 0 ? 1 : -1;
      controls.walkTo(state.pos[0] - Math.sin(yaw) * WHEEL_STEP * direction, state.pos[2] - Math.cos(yaw) * WHEEL_STEP * direction);
    },
    { passive: false },
  );

  const sync = () => {
    euler.set(pitch, yaw, 0);
    camera.quaternion.setFromEuler(euler);
    position.set(state.pos[0], state.pos[1], state.pos[2]);
    camera.position.set(state.pos[0], state.pos[1] + eye + (controls.bob ? Math.sin(bob) * 0.035 : 0), state.pos[2]);
  };

  const controls: Controls = {
    enabled: true,
    sensitivity: 1,
    invertLook: false,
    autoRun: false,
    bob: true,
    position,
    get yaw() {
      return yaw;
    },
    get pitch() {
      return pitch;
    },
    get sitting() {
      return seat !== null;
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
    onUserInput(listener) {
      inputs.push(listener);
    },
    walkTo(x, z) {
      stand();
      target = [x, z];
      stuck = { time: 0, distance: Infinity };
    },
    setWorld(next) {
      world = next;
      seat = null;
      target = null;
    },
    place(x, y, z, nextYaw, nextPitch = 0) {
      state.pos = [x, y, z];
      state.vel = [0, 0, 0];
      yaw = nextYaw;
      pitch = nextPitch;
      target = null;
      seat = null;
      eye = EYE_HEIGHT;
      sync();
    },
    sit(next) {
      seat = next;
      target = null;
      state.pos = [...next.position];
      state.vel = [0, 0, 0];
      // 보던 방향을 그대로 둔다. 벤치에 등받이가 없어 어느 쪽으로든 앉을 수 있다.
    },
    update(dt) {
      const step = Math.min(dt, 0.05);
      if (controls.enabled) {
        yaw += (Number(held.turnLeft) - Number(held.turnRight)) * TURN_SPEED * step;
        let input = { forward: Number(held.forward) - Number(held.back), right: Number(held.right) - Number(held.left) };
        if (seat && (input.forward || input.right)) stand();
        if (target) {
          const steer = steerToward([state.pos[0], state.pos[2]], target, yaw);
          if (steer) input = steer;
          else target = null;
        }
        if (!seat) {
          stepPlayer(state, { ...input, run: held.run !== controls.autoRun, yaw }, step, world.colliders);
          if (target) {
            // 벽이나 전시대에 막혀 더 가까워지지 못하면 그 자리에서 멈춘다.
            const distance = Math.hypot(target[0] - state.pos[0], target[1] - state.pos[2]);
            if (distance < stuck.distance - 0.05) stuck = { time: 0, distance };
            else if ((stuck.time += step) > 0.4) target = null;
          }
        }
        const speed = Math.hypot(state.vel[0], state.vel[2]);
        bob = speed > 0.1 ? bob + step * speed * 1.9 : bob * 0.9;
      } else {
        release();
        press = null;
        target = null;
      }
      if (!seat) {
        // 바닥(계단 포함)을 따라 높이를 맞춘다. 오를 때는 빠르게, 떨어질 때는 조금 천천히.
        const ground = world.groundHeightAt(state.pos[0], state.pos[2], state.pos[1]);
        const rate = ground > state.pos[1] ? 18 : 9;
        state.pos[1] += (ground - state.pos[1]) * Math.min(1, step * rate);
        if (Math.abs(ground - state.pos[1]) < 0.002) state.pos[1] = ground;
      }
      const wantEye = seat ? SIT_EYE : EYE_HEIGHT;
      eye += (wantEye - eye) * Math.min(1, step * 7);
      sync();
    },
  };
  return controls;
}
