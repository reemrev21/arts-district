// @vitest-environment jsdom
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Box } from '../world/types';
import { createControls } from './controls';
import { PLAYER_RADIUS, stepPlayer, type PlayerState } from './stepPlayer';

describe('onUserInput', () => {
  const make = () => {
    const canvas = document.createElement('canvas');
    document.body.append(canvas);
    const controls = createControls(new THREE.PerspectiveCamera(), canvas);
    const listener = vi.fn();
    controls.onUserInput(listener);
    return { canvas, controls, listener };
  };
  const pointer = (type: string, x: number, y: number, pointerType = 'mouse') =>
    new PointerEvent(type, { pointerId: 1, pointerType, button: 0, clientX: x, clientY: y, bubbles: true });

  it('걷기 키를 누르면 알린다', () => {
    const { listener } = make();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    expect(listener).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
  });

  it('돌기 키도 알리고, 걷기와 무관한 키는 알리지 않는다', () => {
    const { listener } = make();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowLeft' }));
    expect(listener).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ' }));
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('코드가 부르는 walkTo·place·sit 은 알리지 않는다', () => {
    const { controls, listener } = make();
    controls.walkTo(1, 1);
    controls.place(0, 0, 0, 0, 0);
    controls.sit({ position: [2, 0, 2], yaw: 0 });
    controls.update(0.1);
    expect(listener).not.toHaveBeenCalled();
  });

  it('앉아도 보던 방향이 벤치 방향으로 돌아가지 않는다', () => {
    const { controls } = make();
    controls.place(0, 0, 0, 1.2, -0.3);
    controls.sit({ position: [2, 0, 2], yaw: 0 });
    controls.update(0.1);
    expect(controls.sitting).toBe(true);
    expect(controls.yaw).toBe(1.2);
    expect(controls.pitch).toBe(-0.3);
  });

  it('enabled 가 false 면 알리지 않는다', () => {
    const { canvas, controls, listener } = make();
    controls.enabled = false;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    canvas.dispatchEvent(pointer('pointerdown', 10, 10));
    canvas.dispatchEvent(pointer('pointermove', 60, 10));
    canvas.dispatchEvent(pointer('pointerup', 60, 10));
    canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -1, cancelable: true }));
    expect(listener).not.toHaveBeenCalled();
  });

  it('끌기로 판정되는 순간 한 번 알린다', () => {
    const { canvas, listener } = make();
    canvas.dispatchEvent(pointer('pointerdown', 10, 10));
    canvas.dispatchEvent(pointer('pointermove', 13, 10));
    expect(listener).not.toHaveBeenCalled();
    canvas.dispatchEvent(pointer('pointermove', 40, 10));
    canvas.dispatchEvent(pointer('pointermove', 80, 10));
    expect(listener).toHaveBeenCalledTimes(1);
    canvas.dispatchEvent(pointer('pointerup', 80, 10));
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('짧게 눌렀다 떼면(누르기) 탭 처리보다 먼저 알린다', () => {
    const { canvas, controls, listener } = make();
    const order: string[] = [];
    listener.mockImplementation(() => order.push('input'));
    controls.onTap(() => order.push('tap'));
    canvas.dispatchEvent(pointer('pointerdown', 10, 10));
    canvas.dispatchEvent(pointer('pointerup', 11, 10));
    expect(order).toEqual(['input', 'tap']);
  });

  it('휠을 굴리면 알린다', () => {
    const { canvas, listener } = make();
    canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -1, cancelable: true }));
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('버튼을 누르지 않은 채 마우스를 지나가게 하는 것(호버)은 알리지 않는다', () => {
    const { canvas, listener } = make();
    canvas.dispatchEvent(pointer('pointermove', 10, 10));
    canvas.dispatchEvent(pointer('pointermove', 200, 120));
    canvas.dispatchEvent(pointer('pointermove', 400, 300));
    expect(listener).not.toHaveBeenCalled();
  });

  it('터치로 끌거나 누르는 것도 알린다', () => {
    const { canvas, listener } = make();
    canvas.dispatchEvent(pointer('pointerdown', 10, 10, 'touch'));
    canvas.dispatchEvent(pointer('pointermove', 80, 10, 'touch'));
    expect(listener).toHaveBeenCalledTimes(1);
    canvas.dispatchEvent(pointer('pointerup', 80, 10, 'touch'));
    canvas.dispatchEvent(pointer('pointerdown', 50, 50, 'touch'));
    canvas.dispatchEvent(pointer('pointerup', 51, 50, 'touch'));
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('Shift 만 누르는 것은 알리지 않는다', () => {
    // Shift 는 걷기 속도를 바꾸는(달리기) 보조 키일 뿐 혼자서는 움직이지 않으므로 관람객이 "손댄" 것으로 치지 않는다.
    // 다른 보조 키와 같은 규칙이다. Shift 를 누른 채 걷기 키를 누르면 그 걷기 키에서 알린다.
    const { listener } = make();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft', shiftKey: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ShiftLeft' }));
    expect(listener).not.toHaveBeenCalled();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft', shiftKey: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', shiftKey: true }));
    expect(listener).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ShiftLeft' }));
  });
});

const wall: Box = { min: [-20, 0, -5], max: [20, 4, -4] };
const fresh = (): PlayerState => ({ pos: [0, 0, 0], vel: [0, 0, 0] });
const walk = (state: PlayerState, input: Partial<Parameters<typeof stepPlayer>[1]>, seconds: number, colliders: Box[], dt = 1 / 60) => {
  for (let t = 0; t < seconds - 1e-9; t += dt) stepPlayer(state, { forward: 0, right: 0, run: false, yaw: 0, ...input }, dt, colliders);
};

describe('stepPlayer', () => {
  it('앞으로 걸으면 초속 4m 로 -z 방향으로 간다', () => {
    const state = fresh();
    walk(state, { forward: 1 }, 0.5, []);
    expect(state.pos[2]).toBeCloseTo(-2, 1);
    expect(state.pos[0]).toBeCloseTo(0, 5);
  });

  it('달리면 초속 8m 다', () => {
    const state = fresh();
    walk(state, { forward: 1, run: true }, 0.5, []);
    expect(state.pos[2]).toBeCloseTo(-4, 1);
  });

  it('벽을 향해 걸어도 벽을 넘지 않는다', () => {
    const state = fresh();
    walk(state, { forward: 1 }, 2, [wall]);
    expect(state.pos[2]).toBeGreaterThanOrEqual(-4 + PLAYER_RADIUS - 1e-6);
    expect(state.pos[2]).toBeLessThan(-3);
  });

  it('벽에 비스듬히 부딪히면 벽을 따라 미끄러진다', () => {
    const state = fresh();
    walk(state, { forward: 1, yaw: Math.PI / 4 }, 3, [wall]);
    expect(state.pos[2]).toBeGreaterThanOrEqual(-4 + PLAYER_RADIUS - 1e-6);
    expect(Math.abs(state.pos[0])).toBeGreaterThan(5);
  });

  it('벽에 막혀 못 움직이면 속도는 0 이다 (제자리에서 걸음 흔들림이 생기지 않게)', () => {
    const state = fresh();
    walk(state, { forward: 1 }, 2, [wall]);
    expect(Math.hypot(state.vel[0], state.vel[2])).toBeLessThan(1e-6);
  });

  it('벽을 따라 미끄러질 때의 속도는 실제로 움직인 만큼이다', () => {
    const state = fresh();
    walk(state, { forward: 1, yaw: Math.PI / 4 }, 3, [wall]);
    expect(state.vel[2]).toBeCloseTo(0, 6);
    expect(Math.abs(state.vel[0])).toBeCloseTo(4 * Math.SQRT1_2, 3);
  });

  it('입력이 없으면 멈춘다', () => {
    const state: PlayerState = { pos: [1, 0, 2], vel: [3, 0, 3] };
    walk(state, {}, 0.5, [wall]);
    expect(state.pos).toEqual([1, 0, 2]);
    expect(state.vel).toEqual([0, 0, 0]);
  });

  it('한 프레임이 1초여도 벽을 통과하지 않는다', () => {
    const state = fresh();
    stepPlayer(state, { forward: 1, right: 0, run: true, yaw: 0 }, 1, [wall]);
    expect(state.pos[2]).toBeGreaterThanOrEqual(-4 + PLAYER_RADIUS - 1e-6);
  });

  it('다른 층 높이에 있는 상자에는 부딪히지 않는다', () => {
    const state = fresh();
    walk(state, { forward: 1 }, 2, [{ min: [-20, 9, -5], max: [20, 13, -4] }]);
    expect(state.pos[2]).toBeLessThan(-7);
  });

  it('대각선으로 움직여도 속도가 빨라지지 않는다', () => {
    const state = fresh();
    walk(state, { forward: 1, right: 1 }, 1, []);
    expect(Math.hypot(state.pos[0], state.pos[2])).toBeCloseTo(4, 1);
  });
});
