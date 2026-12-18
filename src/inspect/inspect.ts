// 유물 살펴보기: 별도 장면에서 모델을 돌려 보고 확대·축소한다. 옆에 정보 패널을 띄운다.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { ExhibitInfo } from '../data/catalog';
import type { PaintingInfo } from '../data/paintings';
import { renderInfoPanel, renderPaintingPanel } from '../ui/infoPanel';
import { clampPan, fitZoom, maxZoom, zoomAt, type PictureState, type Size } from './pictureView';
import { PAN_STEP, TURN_STEP, ZOOM_STEP, inspectKey, orbitStep } from './inspectKeys';
import { rememberFocus, trapTab } from '../ui/focusTrap';
import { PALETTES, THEME_ICONS, THEME_LABELS, themeSwitchLabel, type Theme } from '../ui/theme';
import { t } from '../i18n/lang';

const ARTIFACT_INFO = t('유물 정보', 'Artifact information');
const ARTIFACT_VIEW = t('유물 살펴보기', 'Inspect artifact');
/** 화면의 움직임을 줄이도록 해 둔 사용자에게는 모델을 저절로 돌리지 않는다 */
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface Inspect {
  /** source 가 null 이면(모델을 아직 못 불러옴) 정보만 보여 준다 */
  open(info: ExhibitInfo, source: THREE.Object3D | null): void;
  /**
   * 그림 살펴보기. 그림은 돌리지 않고 끌어서 옮기고 확대만 한다.
   * texture 는 거리에 걸린 그림의 것(함께 쓰므로 해제하지 않는다), large 는 살펴보기용 큰 그림(닫을 때 해제한다).
   * 둘 다 없으면 정보만 보여 준다.
   */
  openPicture(info: PaintingInfo, texture: THREE.Texture | null, large?: Promise<THREE.Texture | null>): void;
  close(): void;
  readonly isOpen: boolean;
  render(): void;
  resize(): void;
  setTheme(theme: Theme): void;
}

const NARROW = 760;

export function createInspect(
  renderer: THREE.WebGLRenderer,
  onClose: () => void,
  /** 살펴보는 중에 화면 모드를 바꾼다. 바뀐 모드는 setTheme 으로 돌아온다 */
  onTheme: (theme: Theme) => void,
): Inspect {
  const scene = new THREE.Scene();
  const background = new THREE.Color();
  scene.background = background;
  const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
  const hemi = new THREE.HemisphereLight(0xffffff);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff6ea, 2.6);
  key.position.set(3, 4, 4);
  const fill = new THREE.DirectionalLight(0xe2e8f2, 0.7);
  fill.position.set(-4, 2, 1);
  const rim = new THREE.DirectionalLight(0xfff0e0, 1.2);
  rim.position.set(0, 3, -5);
  scene.add(key, fill, rim);
  const stand = new THREE.Mesh(
    new THREE.CylinderGeometry(1.25, 1.3, 0.06, 64),
    new THREE.MeshStandardMaterial({ roughness: 1 }),
  );
  stand.position.y = -0.03;
  scene.add(stand);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enabled = false;
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.autoRotateSpeed = 1.2;
  controls.addEventListener('start', () => {
    controls.autoRotate = false;
  });

  const overlay = document.createElement('div');
  overlay.className = 'inspect';
  overlay.hidden = true;
  // 도슨트 줄이 이 화면 밖에서 함께 쓰이므로 aria-modal 은 주지 않고, Tab 만 이 화면과 도슨트 줄 안에서 돌린다.
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-label', ARTIFACT_VIEW);
  const side = document.createElement('aside');
  side.className = 'inspect-side';
  side.setAttribute('aria-label', ARTIFACT_INFO);
  const bar = document.createElement('div');
  bar.className = 'inspect-bar';
  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.textContent = t('닫기', 'Close');
  const resetButton = document.createElement('button');
  resetButton.type = 'button';
  resetButton.className = 'inspect-tool';
  resetButton.textContent = t('처음 위치로', 'Reset view');
  // 걷는 화면의 안내 바가 가려지므로 화면 모드 버튼을 여기에도 둔다. 버튼에는 바꿀 모드의 그림과 이름이 보인다.
  const themeButton = document.createElement('button');
  themeButton.type = 'button';
  themeButton.className = 'inspect-tool';
  let theme: Theme = 'dark';
  const otherTheme = (): Theme => (theme === 'light' ? 'dark' : 'light');
  themeButton.addEventListener('click', () => onTheme(otherTheme()));
  bar.append(closeButton);
  const body = document.createElement('div');
  body.className = 'inspect-body';
  const hint = document.createElement('p');
  hint.className = 'inspect-hint';
  // 모델 아래쪽 가운데: 처음 위치로·화면 모드 버튼과 조작 안내
  const stage = document.createElement('div');
  stage.className = 'inspect-stage';
  const actions = document.createElement('div');
  actions.className = 'inspect-actions';
  actions.append(resetButton, themeButton);
  stage.append(actions, hint);
  side.append(bar, body);
  overlay.append(stage, side);
  document.body.append(overlay);

  let model: THREE.Object3D | null = null;
  let open = false;
  /** 닫을 때 초점을 열기 전 자리로 돌려놓는다 */
  let restoreFocus = () => {};

  // 그림 살펴보기: 화면 픽셀 단위의 평면 장면에 그림 한 장을 놓는다.
  const pictureScene = new THREE.Scene();
  pictureScene.background = background;
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  // 그림의 색을 그대로 보이도록 빛과 톤 매핑을 거치지 않는다.
  const pictureMaterial = new THREE.MeshBasicMaterial({ toneMapped: false });
  const picturePlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), pictureMaterial);
  pictureScene.add(picturePlane);
  const PICTURE_MARGIN = 72;
  let picture: { size: Size; state: PictureState; view: Size; centre: { x: number; y: number }; fit: number; max: number; large: THREE.Texture | null; token: object } | null = null;

  const pictureHint = () => {
    hint.textContent = pictureMaterial.map ? t('끌어서 옮기고, 휠이나 두 손가락으로 확대·축소합니다 · 키보드: 방향키, + −, 0', 'Drag to move; zoom with the wheel or two fingers · Keyboard: arrow keys, + −, 0') : t('그림을 아직 불러오지 못했습니다. 잠시 뒤 다시 열어 보세요.', 'The painting has not loaded yet. Please try opening it again in a moment.');
    resetButton.hidden = !pictureMaterial.map;
    picturePlane.visible = Boolean(pictureMaterial.map);
  };
  /** 보이는 자리(정보 패널이 가리지 않는 곳)와 배율 한계를 다시 잡는다. */
  const layoutPicture = (refit: boolean) => {
    if (!picture) return;
    const width = renderer.domElement.clientWidth || window.innerWidth;
    const height = renderer.domElement.clientHeight || window.innerHeight;
    const wide = width > NARROW;
    const left = wide ? side.offsetWidth : 0;
    const bottom = wide ? 0 : side.offsetHeight;
    picture.view = { w: Math.max(1, width - left), h: Math.max(1, height - bottom) };
    picture.centre = { x: left + picture.view.w / 2, y: picture.view.h / 2 };
    picture.fit = fitZoom(picture.size, picture.view, PICTURE_MARGIN * 2);
    const map = pictureMaterial.map;
    picture.max = maxZoom(picture.size, (map?.image as { width?: number } | undefined)?.width ?? picture.size.w, picture.fit);
    const zoom = refit ? picture.fit : Math.min(picture.max, Math.max(picture.fit, picture.state.zoom));
    picture.state = clampPan(refit ? { zoom, x: 0, y: 0 } : { ...picture.state, zoom }, picture.size, picture.view);
    flat.left = 0;
    flat.right = width;
    flat.top = 0;
    flat.bottom = -height;
    flat.updateProjectionMatrix();
  };
  const placePicture = () => {
    if (!picture) return;
    const { size, state, centre } = picture;
    picturePlane.scale.set(size.w * state.zoom, size.h * state.zoom, 1);
    picturePlane.position.set(centre.x + state.x, -(centre.y + state.y), 0);
  };
  /** 화면 위의 점을 보이는 자리의 가운데에서 잰 값으로 바꾼다 */
  const fromCentre = (event: { clientX: number; clientY: number }) => {
    const rect = renderer.domElement.getBoundingClientRect();
    return { x: event.clientX - rect.left - (picture?.centre.x ?? 0), y: event.clientY - rect.top - (picture?.centre.y ?? 0) };
  };
  const zoomPicture = (factor: number, at: { x: number; y: number }) => {
    if (!picture || !pictureMaterial.map) return;
    picture.state = zoomAt(picture.state, factor, at, picture.size, picture.view, { min: picture.fit, max: picture.max });
  };
  const pointers = new Map<number, { x: number; y: number }>();
  const canvas = renderer.domElement;
  canvas.addEventListener('pointerdown', (event) => {
    if (!picture || !pictureMaterial.map) return;
    pointers.set(event.pointerId, fromCentre(event));
    canvas.setPointerCapture?.(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    const last = pointers.get(event.pointerId);
    if (!picture || !last) return;
    const now = fromCentre(event);
    if (pointers.size === 1) {
      picture.state = clampPan({ ...picture.state, x: picture.state.x + now.x - last.x, y: picture.state.y + now.y - last.y }, picture.size, picture.view);
    } else if (pointers.size === 2) {
      const other = [...pointers].find(([id]) => id !== event.pointerId)![1];
      const before = Math.hypot(last.x - other.x, last.y - other.y);
      const after = Math.hypot(now.x - other.x, now.y - other.y);
      if (before > 1) zoomPicture(after / before, { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 });
    }
    pointers.set(event.pointerId, now);
  });
  const release = (event: PointerEvent) => pointers.delete(event.pointerId);
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener(
    'wheel',
    (event) => {
      if (!picture) return;
      event.preventDefault();
      zoomPicture(Math.exp(-event.deltaY * (event.deltaMode === 1 ? 0.05 : 0.0015)), fromCentre(event));
    },
    { passive: false },
  );
  const closePicture = () => {
    if (!picture) return;
    picture.large?.dispose();
    picture = null;
    pictureMaterial.map = null;
    pointers.clear();
    side.setAttribute('aria-label', ARTIFACT_INFO);
    overlay.setAttribute('aria-label', ARTIFACT_VIEW);
    resetButton.textContent = t('처음 위치로', 'Reset view');
  };
  let home = { position: new THREE.Vector3(), target: new THREE.Vector3() };

  const resize = () => {
    const width = renderer.domElement.clientWidth || window.innerWidth;
    const height = renderer.domElement.clientHeight || window.innerHeight;
    camera.aspect = width / height;
    // 정보 패널(왼쪽)이 가리는 만큼 모델을 오른쪽으로 민다.
    if (open && width > NARROW) camera.setViewOffset(width, height, -side.offsetWidth / 2, 0, width, height);
    else if (open) camera.setViewOffset(width, height, 0, side.offsetHeight / 2, width, height);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    layoutPicture(false);
  };

  const reset = () => {
    if (picture) {
      layoutPicture(true);
      return;
    }
    camera.position.copy(home.position);
    controls.target.copy(home.target);
    controls.autoRotate = !reducedMotion();
    controls.update();
  };

  const close = () => {
    if (!open) return;
    open = false;
    overlay.hidden = true;
    controls.enabled = false;
    if (model) scene.remove(model); // 원본과 자원을 함께 쓰므로 여기서 해제하지 않는다
    model = null;
    closePicture();
    body.replaceChildren();
    resize();
    onClose();
    restoreFocus();
    restoreFocus = () => {};
  };

  closeButton.addEventListener('click', close);
  resetButton.addEventListener('click', reset);
  window.addEventListener('keydown', (event) => {
    if (!open) return;
    if (event.code === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    // 가려진 걷는 화면의 버튼으로 초점이 나가지 않게 한다. 살펴보는 동안 함께 쓰는 도슨트 줄은 포함한다.
    if (trapTab(event, [overlay, ...document.querySelectorAll('.docent')])) return;
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    // 정보 패널 안에서는 방향키와 Home 이 글을 넘기는 데 쓰인다.
    if ((event.target as HTMLElement | null)?.closest?.('input, select, textarea, .inspect-body')) return;
    const key = inspectKey(event.code);
    if (!key) return;
    if (key.kind === 'reset') {
      if (picture ? !pictureMaterial.map : !controls.enabled) return;
      event.preventDefault();
      reset();
      return;
    }
    if (picture) {
      if (!pictureMaterial.map) return;
      event.preventDefault();
      // 방향키는 보는 자리를 그쪽으로 옮긴다(그림은 반대로 밀린다).
      if (key.kind === 'turn') picture.state = clampPan({ ...picture.state, x: picture.state.x - key.x * PAN_STEP, y: picture.state.y - key.y * PAN_STEP }, picture.size, picture.view);
      else zoomPicture(key.dir > 0 ? ZOOM_STEP : 1 / ZOOM_STEP, { x: 0, y: 0 });
      return;
    }
    if (!controls.enabled) return;
    event.preventDefault();
    const next = key.kind === 'turn'
      ? orbitStep(camera.position, controls.target, key.x * TURN_STEP, key.y * TURN_STEP, 1, controls.minDistance, controls.maxDistance)
      : orbitStep(camera.position, controls.target, 0, 0, key.dir > 0 ? 1 / ZOOM_STEP : ZOOM_STEP, controls.minDistance, controls.maxDistance);
    controls.autoRotate = false;
    camera.position.set(next.x, next.y, next.z);
    controls.update();
  });

  return {
    get isOpen() {
      return open;
    },
    setTheme(next) {
      theme = next;
      themeButton.innerHTML = THEME_ICONS[otherTheme()]; // theme.ts 에 적어 둔 그림뿐이다.
      themeButton.append(THEME_LABELS[otherTheme()]);
      themeButton.setAttribute('aria-label', themeSwitchLabel(otherTheme()));
      const palette = PALETTES[theme];
      background.set(palette.inspectBackground);
      (stand.material as THREE.MeshStandardMaterial).color.set(palette.inspectStand);
      hemi.groundColor.set(palette.inspectGround);
      hemi.intensity = palette.inspectHemi;
    },
    open(info, source) {
      if (open) close();
      open = true;
      restoreFocus = rememberFocus();
      body.replaceChildren(renderInfoPanel(info));
      body.scrollTop = 0;
      overlay.hidden = false;
      hint.textContent = source ? t('끌어서 돌리고, 휠이나 두 손가락으로 확대·축소합니다 · 키보드: 방향키, + −, 0', 'Drag to rotate; zoom with the wheel or two fingers · Keyboard: arrow keys, + −, 0') : t('3D 모델을 아직 불러오지 못했습니다. 잠시 뒤 다시 열어 보세요.', 'The 3D model has not loaded yet. Please try opening it again in a moment.');
      stand.visible = Boolean(source);
      resetButton.hidden = !source;

      let radius = 1;
      const center = new THREE.Vector3(0, 0.8, 0);
      if (source) {
        model = source.clone(true);
        model.position.set(0, 0, 0);
        model.updateMatrixWorld(true);
        scene.add(model);
        const bounds = new THREE.Box3().setFromObject(model);
        if (!bounds.isEmpty()) {
          bounds.getCenter(center);
          radius = Math.max(0.2, bounds.getSize(new THREE.Vector3()).length() / 2);
        }
      }
      stand.scale.set(radius * 0.62, 1, radius * 0.62);
      const distance = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.15;
      home = {
        position: new THREE.Vector3(distance * 0.55, center.y + distance * 0.22, distance * 0.8).setLength(distance).add(new THREE.Vector3(0, center.y, 0)),
        target: center.clone(),
      };
      controls.minDistance = distance * 0.2;
      controls.maxDistance = distance * 6;
      controls.enabled = Boolean(source);
      reset();
      resize();
      closeButton.focus();
    },
    openPicture(info, texture, large) {
      if (open) close();
      open = true;
      restoreFocus = rememberFocus();
      body.replaceChildren(renderPaintingPanel(info));
      body.scrollTop = 0;
      overlay.hidden = false;
      side.setAttribute('aria-label', t('그림 정보', 'Painting information'));
      overlay.setAttribute('aria-label', t('그림 살펴보기', 'Inspect painting'));
      resetButton.textContent = t('처음 크기로', 'Reset size');
      controls.enabled = false;
      const token = {};
      picture = { size: { w: info.pixels[0], h: info.pixels[1] }, state: { zoom: 1, x: 0, y: 0 }, view: { w: 1, h: 1 }, centre: { x: 0, y: 0 }, fit: 1, max: 1, large: null, token };
      pictureMaterial.map = texture;
      pictureMaterial.needsUpdate = true;
      pictureHint();
      layoutPicture(true);
      closeButton.focus();
      // 큰 그림이 오면 바꿔 끼운다. 그 사이에 닫았거나 다른 그림을 열었으면 버린다.
      void large?.then(
        (big) => {
          if (!big) return;
          if (picture?.token !== token) {
            big.dispose();
            return;
          }
          picture.large = big;
          pictureMaterial.map = big;
          pictureMaterial.needsUpdate = true;
          pictureHint();
          layoutPicture(!texture);
        },
        () => undefined,
      );
    },
    close,
    render() {
      if (picture) {
        placePicture();
        renderer.render(pictureScene, flat);
        return;
      }
      controls.update();
      renderer.render(scene, camera);
    },
    resize,
  };
}
