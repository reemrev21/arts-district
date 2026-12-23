// 박물관 드나들기: 문으로 걸어서, 또는 화면을 덮었다 걷으며 들어가고 나온다.
import * as THREE from 'three';
import type { Audio } from '../audio/audio';
import { museumById, type MuseumId } from '../data/museums';
import type { Docent } from '../docent/controller';
import type { Controls } from '../player/controls';
import { ART_STREET_NAME } from '../ui/hud';
import { districtEnvironment, type DistrictView } from '../world/district';
import { arrival, doorOf, type DistrictPlan } from '../world/districtPlan';
import { interiorEnvironment } from '../world/interior';
import { roomAt } from '../world/plan';
import { LOBBY_PLANE, STREET_PLANE, type Portal } from '../world/portal';
import { exitTarget } from '../world/salonFlow';
import { isDistrict } from './districtMap';
import type { DoorWalker } from './doorWalk';
import type { Paintings } from './paintingKit';
import type { Places } from './places';
import type { Pointing } from './pointing';
import type { Salon } from './salon';
import type { Screens } from './screens';
import type { AppState } from './state';
import type { Transit } from './transit';
import { ease, type Tweens } from './tweens';

export interface MuseumDoor {
  /** 박물관에 들어간다. walk 면 문이 열리고, 문 너머로 보이는 로비로 그대로 걸어 들어간다. */
  enterMuseum(id: MuseumId, walk: boolean): Promise<void>;
  /** 거리로 나간다. walk 면 출구가 열리고, 문 너머로 보이는 거리로 그대로 걸어 나간다. */
  exitMuseum(walk?: boolean): Promise<void>;
}

export function createMuseumDoor(deps: {
  state: AppState;
  scene: THREE.Scene;
  controls: Controls;
  audio: Audio;
  docent: Docent;
  screens: Screens;
  pointing: Pointing;
  districtPlan: DistrictPlan;
  district: DistrictView;
  paintings: Paintings;
  salon: Salon;
  places: Places;
  doorWalker: DoorWalker;
  portal: Portal;
  tweens: Tweens;
  transit: Transit;
  /** 조작을 받아도 되는지 */
  free: () => boolean;
  /** 처음 들어온 사람에게 도슨트를 안내할지 */
  invite: boolean;
}): MuseumDoor {
  const { state, scene, controls, audio, docent, screens, pointing, districtPlan, district, paintings, salon, places, doorWalker, portal, tweens, transit, free, invite } = deps;
  const { hud, showPlace } = screens;
  const { buildInside, goInside, loadInterior, showStreet, showArtStreet, hideArtStreet, leaveToPassage } = places;
  const exhibitGroup = scene.getObjectByName('exhibits')!;

  async function enterMuseum(id: MuseumId, walk: boolean) {
    const museum = museumById(id);
    if (!museum || state.busy || state.inside?.museum.id === id) return;
    docent.left();
    if (!isDistrict(museum)) {
      // 회화관: 그림 목록을 먼저 받고(받지 못하면 빈 벽), 어두워졌다 밝아지며 들어간다.
      state.busy = true;
      controls.enabled = false;
      pointing.clear();
      await paintings.load();
      audio.door();
      await transit(() => {
        hideArtStreet();
        loadInterior(museum);
      }, 520);
    } else if (walk && !state.inside && !state.street) {
      const id = museum.id;
      state.busy = true;
      controls.enabled = false;
      pointing.clear();
      const next = buildInside(museum);
      exhibitGroup.visible = false;
      const { door, matrix, window: glassMat } = district.doorway(id);
      const [fx, fz] = doorOf(id).inward;
      const origin = new THREE.Vector3(0, door.y, door.z).applyMatrix4(matrix);
      // 건물 문의 유리판이 로비의 LOBBY_PLANE 에 오도록 겹친다. 그 앞(출구 문과 벽)은 잘라 낸다.
      const toOther = new THREE.Matrix4().makeTranslation(0, -door.y, LOBBY_PLANE - door.z).multiply(matrix.clone().invert());
      portal.clip.set(new THREE.Vector3(0, 0, -1), LOBBY_PLANE);
      const spawn = next.plan.spawn;
      await doorWalker.walkThrough({
        origin,
        forward: [fx, fz],
        end: LOBBY_PLANE - spawn.position[2],
        toOther,
        env: interiorEnvironment(id, state.theme),
        interior: next.view,
        glass: door.glass,
        tint: (glassMat as THREE.MeshStandardMaterial).color.clone().multiplyScalar(0.35),
        door: (open) => district.setDoor(id, open),
        // 문턱 가까이는 건물 바닥(기단 윗면)으로 친다.
        ground: (x, z) => Math.max(districtPlan.walkable.groundHeightAt(x, z, controls.position.y + 0.5), (x - origin.x) * fx + (z - origin.z) * fz > -1.2 ? door.y : -Infinity),
        otherY: spawn.position[1],
        otherYaw: spawn.yaw,
        swap: () => {
          goInside(next);
          district.setDoor(id, 0);
          showPlace();
        },
      });
      state.busy = false;
      controls.enabled = free();
    } else {
      // 예술의 거리에서 눌렀으면 그곳을 접고 들어간다.
      await transit(() => {
        hideArtStreet();
        loadInterior(museum);
      }, 520);
    }
    const first = roomAt(state.inside!.plan, controls.position.x, controls.position.z, controls.position.y);
    hud.showRoom(`${museum.no} ${museum.name}`, `${museum.title} · ${museum.theme}`);
    state.room = first;
    salon.enterRoom(first);
    docent.entered({ invite });
    controls.enabled = free();
  }

  async function exitMuseum(walk = false) {
    if (!state.inside || state.busy) return;
    docent.left();
    if (!isDistrict(state.inside.museum)) {
      // 회화관: 거리를 받아 두었으면 앞마당의 문 앞으로, 아니면 박물관 지구의 통로 입구 앞으로 나간다.
      audio.door();
      const target = exitTarget(Boolean(state.art));
      await transit(() => {
        if (target === 'forecourt' && state.art) {
          showArtStreet();
          const { front } = state.art.plan.museum;
          controls.place(...front.position, front.yaw);
        } else leaveToPassage();
      }, 520);
      if (target === 'forecourt') hud.showRoom(ART_STREET_NAME);
      return;
    }
    const id = state.inside.museum.id;
    if (!walk || state.floor !== 0) {
      audio.door();
      await transit(() => {
        showStreet(id, false);
        district.setDoor(id, 1);
      }, 520);
      void tweens.tween(1.4, (k) => district.setDoor(id, 1 - ease(k)));
      return;
    }
    state.busy = true;
    controls.enabled = false;
    pointing.clear();
    const { view } = state.inside;
    const { door, matrix } = district.doorway(id);
    const out = door.z + STREET_PLANE;
    // 출구 뒤의 판이 건물 문 앞 STREET_PLANE 에 오도록 겹친다. 그 뒤(건물 벽과 문)는 잘라 낸다.
    const toOther = matrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, door.y, out - view.exit.z));
    portal.clip.set(new THREE.Vector3(0, 0, 1), -out).applyMatrix4(matrix);
    const at = arrival(id);
    const [ax, az] = [at.position[0], at.position[2]];
    const here = new THREE.Vector3(0, door.y, out).applyMatrix4(matrix);
    await doorWalker.walkThrough({
      origin: new THREE.Vector3(0, 0, view.exit.z),
      forward: [0, 1],
      end: Math.max(1.6, Math.hypot(ax - here.x, az - here.z)),
      toOther,
      env: districtEnvironment(state.theme),
      interior: view,
      glass: view.exit.glass,
      tint: new THREE.Color(0xdfe9f2).multiplyScalar(0.82),
      door: (open) => view.exit.setOpen(open),
      ground: () => 0,
      otherY: at.position[1],
      otherYaw: at.yaw,
      swap: () => {
        showStreet(id, false);
        showPlace();
      },
    });
    state.busy = false;
    controls.enabled = free();
  }
  return { enterMuseum, exitMuseum };
}
