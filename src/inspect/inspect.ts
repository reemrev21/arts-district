// 유물 살펴보기: 별도 장면에서 모델을 돌려 보고 확대·축소한다. 옆에 정보 패널을 띄운다.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { ExhibitInfo } from '../data/catalog';
import { renderInfoPanel } from '../ui/infoPanel';
import { PALETTES, THEME_ICONS, THEME_LABELS, type Theme } from '../ui/theme';

export interface Inspect {
  /** source 가 null 이면(모델을 아직 못 불러옴) 정보만 보여 준다 */
  open(info: ExhibitInfo, source: THREE.Object3D | null): void;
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
  const side = document.createElement('aside');
  side.className = 'inspect-side';
  side.setAttribute('aria-label', '유물 정보');
  const bar = document.createElement('div');
  bar.className = 'inspect-bar';
  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.textContent = '닫기';
  const resetButton = document.createElement('button');
  resetButton.type = 'button';
  resetButton.className = 'inspect-tool';
  resetButton.textContent = '처음 위치로';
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
  };

  const reset = () => {
    camera.position.copy(home.position);
    controls.target.copy(home.target);
    controls.autoRotate = true;
    controls.update();
  };

  const close = () => {
    if (!open) return;
    open = false;
    overlay.hidden = true;
    controls.enabled = false;
    if (model) scene.remove(model); // 원본과 자원을 함께 쓰므로 여기서 해제하지 않는다
    model = null;
    body.replaceChildren();
    resize();
    onClose();
  };

  closeButton.addEventListener('click', close);
  resetButton.addEventListener('click', reset);
  window.addEventListener('keydown', (event) => {
    if (open && event.code === 'Escape') {
      event.preventDefault();
      close();
    }
  });

  return {
    get isOpen() {
      return open;
    },
    setTheme(next) {
      theme = next;
      themeButton.innerHTML = THEME_ICONS[otherTheme()]; // theme.ts 에 적어 둔 그림뿐이다.
      themeButton.append(THEME_LABELS[otherTheme()]);
      themeButton.setAttribute('aria-label', `화면을 ${THEME_LABELS[otherTheme()]}`);
      const palette = PALETTES[theme];
      background.set(palette.inspectBackground);
      (stand.material as THREE.MeshStandardMaterial).color.set(palette.inspectStand);
      hemi.groundColor.set(palette.inspectGround);
      hemi.intensity = palette.inspectHemi;
    },
    open(info, source) {
      if (open) close();
      open = true;
      body.replaceChildren(renderInfoPanel(info));
      body.scrollTop = 0;
      overlay.hidden = false;
      hint.textContent = source ? '끌어서 돌리고, 휠이나 두 손가락으로 확대·축소합니다' : '3D 모델을 아직 불러오지 못했습니다. 잠시 뒤 다시 열어 보세요.';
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
    close,
    render() {
      controls.update();
      renderer.render(scene, camera);
    },
    resize,
  };
}
