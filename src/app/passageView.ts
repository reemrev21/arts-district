// 통로의 면에 건너편 장소를 비추는 판 둘(보통·높음 품질). 면을 넘기 전에 건너편이 보이고, 넘는 순간에도 그림이 그대로 이어진다.
import * as THREE from 'three';
import type { Controls } from '../player/controls';
import { districtEnvironment, type DistrictView } from '../world/district';
import { PASSAGE, STREET_OFFSET } from '../world/passagePlan';
import { createPortal, type Portal } from '../world/portal';
import type { Atmosphere } from './atmosphere';
import type { Beyond } from './beyond';
import { PASSAGE_MID } from './places';
import type { AppState } from './state';

/** 통로에 이만큼(m) 다가와야 건너편을 비춘다 */
const PREVIEW_REACH = 20;

/** 프레임마다 부를 함수를 준다: 통로 너머를 그려야 하면 그 내용, 아니면 null (판도 숨긴다) */
export function createPassageView(deps: {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  state: AppState;
  controls: Controls;
  district: DistrictView;
  atmosphere: Atmosphere;
  /** 반정밀 실수 버퍼에 그릴 수 있는 장치인지 */
  floatTarget: boolean;
  /** 통로의 그림 버퍼를 만들기 전까지 자리를 채우는 것 */
  portal: Portal;
}): () => Beyond | null {
  const { renderer, scene, camera, state, controls, district, atmosphere, floatTarget, portal } = deps;
  // 판은 장소가 바뀌는 면보다 조금 뒤에 둔다. 면에 딱 붙이면 넘는 순간 판이 카메라 앞면에 잘린다.
  const paneEast = new THREE.Mesh(new THREE.PlaneGeometry(PASSAGE.z1 - PASSAGE.z0, PASSAGE.height).rotateY(-Math.PI / 2));
  paneEast.position.set(PASSAGE.swapX + 0.3, PASSAGE.height / 2, PASSAGE_MID);
  // 거리 쪽 판은 철문의 살(지구 x 97.8)보다 동쪽에 있어야 살이 잘리지 않는다.
  const paneWest = new THREE.Mesh(new THREE.PlaneGeometry(PASSAGE.z1 - PASSAGE.z0, PASSAGE.height).rotateY(Math.PI / 2));
  paneWest.position.set(PASSAGE.swapX - 0.14 - STREET_OFFSET[0], PASSAGE.height / 2, PASSAGE_MID - STREET_OFFSET[2]);
  for (const pane of [paneEast, paneWest]) {
    pane.visible = false;
    pane.geometry.computeBoundingSphere();
    scene.add(pane);
  }
  let passagePortal: Portal | null = null;
  const districtToStreet = new THREE.Matrix4().makeTranslation(-STREET_OFFSET[0], -STREET_OFFSET[1], -STREET_OFFSET[2]);
  const streetToDistrict = districtToStreet.clone().invert();
  const frustum = new THREE.Frustum();
  const viewMatrix = new THREE.Matrix4();
  const passageSide: Beyond = {
    portal,
    toOther: districtToStreet,
    env: districtEnvironment(state.theme),
    show: (other) => {
      // 건너편을 그릴 때는 그 장소만, 다 그리면 지금 있는 장소와 그 판만 보인다.
      const here = Boolean(state.street);
      const artVisible = other ? !here : here;
      if (state.art) state.art.view.group.visible = artVisible;
      district.group.visible = !artVisible;
      paneEast.visible = !other && !here;
      paneWest.visible = !other && here;
    },
  };
  return (): Beyond | null => {
    const at = controls.position;
    const pane = state.street ? paneWest : paneEast;
    const other = state.street ? paneEast : paneWest;
    other.visible = false;
    const distance = state.street ? Math.hypot(Math.max(0, at.x), at.z) : Math.hypot(Math.min(0, at.x - PASSAGE.x0), at.z - PASSAGE_MID);
    let shown = Boolean(state.art) && !state.inside && state.settings.quality !== 'low' && distance <= PREVIEW_REACH;
    if (shown) {
      // 판이 화면에 들지 않으면(등지고 있으면) 건너편을 그리지 않는다.
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      shown = frustum.intersectsObject(pane);
    }
    pane.visible = shown;
    if (!shown || !state.art) {
      passagePortal?.release();
      return null;
    }
    passagePortal ??= createPortal(floatTarget);
    paneEast.material = paneWest.material = passagePortal.material;
    const here = atmosphere.environment();
    passageSide.portal = passagePortal;
    passageSide.toOther = state.street ? streetToDistrict : districtToStreet;
    passageSide.env = state.street ? districtEnvironment(state.theme) : state.art.env;
    // 건너편 좌표에서 판이 놓인 면: 그보다 이쪽에 있는 것(통로의 이쪽 절반)은 그리지 않는다.
    if (state.street) passagePortal.clip.set(new THREE.Vector3(-1, 0, 0), paneWest.position.x + STREET_OFFSET[0]);
    else passagePortal.clip.set(new THREE.Vector3(1, 0, 0), -(paneEast.position.x - STREET_OFFSET[0]));
    passagePortal.fit(renderer);
    passagePortal.setGain(passageSide.env.exposure / here.exposure);
    passagePortal.setReveal(1);
    return passageSide;
  };
}
