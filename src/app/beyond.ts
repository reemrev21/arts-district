// 건너편 장소: 문틀이나 통로의 판에 비추려고, 지금 있는 장소를 그리기 전에 같은 눈으로 따로 그려 두는 장소.
import type { Matrix4, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import type { Controls } from '../player/controls';
import type { Lighting } from '../world/lighting';
import type { Portal } from '../world/portal';
import type { Environment } from '../world/types';
import type { Atmosphere } from './atmosphere';

/** 따로 그려 둘 건너편 장소. show(true) 는 건너편만 보이게 하고 show(false) 는 되돌린다 */
export interface Beyond {
  portal: Portal;
  toOther: Matrix4;
  env: Environment;
  show(other: boolean, dt: number): void;
}

export function renderBeyond(
  through: Beyond,
  dt: number,
  deps: { renderer: WebGLRenderer; scene: Scene; camera: PerspectiveCamera; lighting: Lighting; controls: Controls; atmosphere: Atmosphere },
): void {
  const { renderer, scene, camera, lighting, controls, atmosphere } = deps;
  const here = atmosphere.environment();
  through.portal.aim(camera, through.toOther);
  through.show(true, dt);
  atmosphere.setLight(through.env);
  lighting.follow(through.portal.camera.position);
  renderer.setRenderTarget(through.portal.target);
  renderer.clear();
  renderer.render(scene, through.portal.camera);
  renderer.setRenderTarget(null);
  through.show(false, dt);
  atmosphere.setLight(here);
  lighting.follow(controls.position);
}
