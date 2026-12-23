// 지도·메뉴·층 미니맵·숫자 키에서 고른 곳으로 옮겨 간다.
import type { MuseumId } from '../data/museums';
import type { Docent } from '../docent/controller';
import type { Controls } from '../player/controls';
import { standAt } from '../player/stepPlayer';
import type { ArtStreetPlan } from '../world/artStreetPlan';
import type { DistrictPlan } from '../world/districtPlan';
import { FLOOR_H } from '../world/plan';
import { yawToward } from '../world/types';
import type { Gallery } from './gallery';
import type { Passage } from './passage';
import type { Places } from './places';
import type { AppState } from './state';
import type { Transit } from './transit';

export interface Travel {
  /** 지도에서 고른 박물관 앞으로 간다 */
  travel(id: MuseumId): Promise<void>;
  /** 미니맵에서 고른 거리의 한 자리로 간다 (박물관 지구에서도 예술의 거리에서도). 설 수 없는 자리면 가지 않는다. */
  travelTo(x: number, z: number): Promise<void>;
  /** 그 층의 엘리베이터 앞에 선다 */
  goToFloor(index: number): Promise<void>;
  /** 전시실 문 안쪽에 선다 */
  goToRoom(roomId: string): Promise<void>;
  /** 층 미니맵에서 고른 자리로 간다. 설 수 없는 자리(진열대 위 등)면 그 전시실 문 안쪽에 선다. */
  goToSpot(x: number, z: number, roomId: string): Promise<void>;
}

export function createTravel(deps: {
  state: AppState;
  controls: Controls;
  docent: Docent;
  districtPlan: DistrictPlan;
  places: Places;
  gallery: Gallery;
  passage: Passage;
  transit: Transit;
}): Travel {
  const { state, controls, docent, districtPlan, places, gallery, passage, transit } = deps;
  const { showStreet, hideArtStreet, leaveToPassage } = places;
  async function travel(id: MuseumId) {
    if (state.busy) return;
    docent.left();
    if (id === 'salon') {
      // 회화관은 예술의 거리의 앞마당에 있다. 문을 바라보고 선다.
      const facing = (plan: ArtStreetPlan) => ({ position: plan.museum.front.position, yaw: plan.museum.front.yaw + Math.PI });
      if (state.street) {
        const at = facing(state.street.plan);
        await transit(() => {
          controls.place(...at.position, at.yaw);
          gallery.sync();
        });
      } else if (!(await passage.goArtStreet(facing)) && passage.gate.state === 'failed' && !state.busy) {
        // 거리를 받지 못했으면 통로 입구 앞까지만 간다.
        await transit(leaveToPassage);
      }
      return;
    }
    await transit(() => {
      hideArtStreet();
      showStreet(id, true);
    });
  }

  async function travelTo(x: number, z: number) {
    if (state.busy || state.inside || !state.entered || !controls.enabled) return;
    const spot = standAt((state.street?.plan ?? districtPlan).walkable, x, z);
    if (!spot) return;
    const yaw = controls.yaw;
    await transit(() => controls.place(...spot, yaw), 260);
  }

  async function goToFloor(index: number) {
    docent.touched();
    if (!state.inside || state.busy) return;
    const stop = state.inside.plan.stops.find((one) => one.floor === index);
    if (!stop) return;
    await transit(() => {
      controls.place(...stop.position, stop.yaw);
      state.floor = index;
    }, 260);
  }

  async function goToRoom(roomId: string) {
    docent.touched();
    if (!state.inside || state.busy) return;
    const { plan } = state.inside;
    const goal = plan.rooms.find((one) => one.id === roomId);
    if (!goal) return;
    const door = plan.doors.find((one) => one.rooms.includes(roomId));
    await transit(() => {
      state.floor = goal.floor;
      if (!door) {
        const cx = (goal.rect[0] + goal.rect[2]) / 2;
        const cz = (goal.rect[1] + goal.rect[3]) / 2;
        const stop = plan.stops.find((one) => one.floor === goal.floor);
        if (goal.kind === 'gallery' || !stop) controls.place(cx, goal.y, cz, 0);
        else controls.place(...stop.position, stop.yaw);
        return;
      }
      // 문에서 방 안쪽으로 한 걸음 들어가 방 안을 본다.
      const into = door.rooms[0] === roomId ? -1 : 1;
      const at = door.at + into * 1.4;
      if (door.line === 'z') controls.place(door.center, door.y, at, yawToward(0, into));
      else controls.place(at, door.y, door.center, yawToward(into, 0));
    }, 260);
  }

  async function goToSpot(x: number, z: number, roomId: string) {
    docent.touched();
    if (!state.inside || state.busy || !state.entered || !controls.enabled) return;
    const level = state.floor * FLOOR_H;
    const spot = standAt(state.inside.plan.walkable, x, z, level);
    if (spot && Math.abs(spot[1] - level) < 0.01) {
      const yaw = controls.yaw;
      await transit(() => controls.place(...spot, yaw), 260);
      return;
    }
    // 계단 중간에는 세우지 않는다.
    if (state.inside.plan.rooms.find((one) => one.id === roomId)?.kind !== 'core') await goToRoom(roomId);
  }
  return { travel, travelTo, goToFloor, goToRoom, goToSpot };
}
