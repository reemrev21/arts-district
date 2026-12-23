// 장소 바꾸기: 박물관 실내를 짓고 치우며, 박물관 지구·예술의 거리·실내 가운데 하나만 보이고 걷게 한다.
import type { Scene } from 'three';
import type { Audio } from '../audio/audio';
import { catalog } from '../data/catalog';
import { assignArtifacts, assignPaintings, type DistrictId, type MuseumDef } from '../data/museums';
import type { Exhibits } from '../exhibits/exhibits';
import type { Controls } from '../player/controls';
import type { Menu } from '../ui/menu';
import type { DistrictView } from '../world/district';
import { SITES, arrival, type DistrictPlan } from '../world/districtPlan';
import { buildInterior, interiorEnvironment } from '../world/interior';
import { loadInteriorKit } from '../world/interiorKit';
import { setAssetQuality } from '../world/kit';
import type { Lighting } from '../world/lighting';
import { PASSAGE } from '../world/passagePlan';
import { buildInteriorPlan } from '../world/plan';
import { loadStreetKit } from '../world/streetKit';
import { placePoint, yawToward } from '../world/types';
import type { Atmosphere } from './atmosphere';
import type { Gallery } from './gallery';
import type { Paintings } from './paintingKit';
import type { Salon } from './salon';
import type { AppState, Inside } from './state';

export const PASSAGE_MID = (PASSAGE.z0 + PASSAGE.z1) / 2;

export interface Places {
  /** 실내를 지어 장면에 올리되 아직 보이지 않게 둔다 */
  buildInside(museum: MuseumDef): Inside;
  /** 지어 둔 실내로 장소를 바꾼다 (서 있는 자리는 부르는 쪽이 정한다) */
  goInside(next: Inside): void;
  /** 실내를 지어 바로 로비에 선다 */
  loadInterior(museum: MuseumDef): void;
  /** 실내를 치우고 박물관 지구의 그 박물관 앞에 선다. facingDoor 면 건물을 올려다보고, 아니면 문을 등진다 */
  showStreet(id: DistrictId, facingDoor: boolean): void;
  /** 박물관 지구 대신 예술의 거리를 보이고 걷게 한다 (서는 자리는 부르는 쪽이 정한다) */
  showArtStreet(): void;
  /** 예술의 거리를 접고 박물관 지구를 보인다. 거리에 있지 않으면 아무 일도 하지 않는다 */
  hideArtStreet(): void;
  /** 박물관 지구의 통로 입구(입구 건물) 앞에 선다 */
  standAtPassage(yaw: number): void;
  /** 실내나 예술의 거리를 접고 박물관 지구의 통로 입구 앞에 선다 (거리 쪽을 본다) */
  leaveToPassage(): void;
}

export function createPlaces(deps: {
  state: AppState;
  scene: Scene;
  lighting: Lighting;
  controls: Controls;
  exhibits: Exhibits;
  audio: Audio;
  districtPlan: DistrictPlan;
  district: DistrictView;
  menu: Menu;
  atmosphere: Atmosphere;
  paintings: Paintings;
  salon: Salon;
  gallery: Gallery;
}): Places {
  const { state, scene, lighting, controls, exhibits, audio, districtPlan, district, menu, atmosphere, paintings, salon, gallery } = deps;
  const assignItems = catalog.map((info) => ({ id: info.id, floor: info.floor, room: info.room, title: info.title }));
  const exhibitGroup = scene.getObjectByName('exhibits')!;

  const unloadInterior = () => {
    if (!state.inside) return;
    salon.clear();
    scene.remove(state.inside.view.group);
    state.inside.view.dispose();
    exhibits.setPlan(null);
    state.inside = null;
    state.room = null;
    state.floor = 0;
  };
  const buildInside = (museum: MuseumDef): Inside => {
    // 회화관의 벽에는 그림 목록의 그림을 건다. 목록을 받지 못했으면 빈 벽으로 연다.
    const plan = buildInteriorPlan(museum, museum.paintings ? assignPaintings(museum, paintings.current?.infos ?? []) : assignArtifacts(museum, assignItems));
    salon.addPictures(museum, plan);
    const view = buildInterior(plan, loadInteriorKit(), loadStreetKit);
    view.group.visible = false;
    scene.add(view.group);
    const rooms = plan.rooms
      .filter((one) => one.kind !== 'core' && one.title)
      .map((one) => ({ id: one.id, floor: one.floor, title: one.title, subtitle: one.subtitle, count: one.artifactIds.length }));
    exhibits.setPlan(plan, view.style);
    const env = interiorEnvironment(museum.id, state.theme);
    exhibits.setTheme(state.theme, env.spot, env.spotLevel, env.poolLevel);
    // 새로 올린 재질이 지금 품질(그림자)에 맞게 만들어지도록 한다.
    lighting.setQuality(state.settings.quality);
    setAssetQuality(state.settings.quality);
    return { museum, plan, view, rooms };
  };
  const goInside = (next: Inside) => {
    district.group.visible = false;
    next.view.group.visible = true;
    exhibitGroup.visible = true;
    state.inside = next;
    controls.setWorld(next.plan.walkable);
    state.floor = next.plan.spawn.floor;
    state.room = null;
    audio.setPlace('indoor', next.museum.id);
    atmosphere.apply();
  };
  const loadInterior = (museum: MuseumDef) => {
    unloadInterior();
    const next = buildInside(museum);
    goInside(next);
    controls.place(...next.plan.spawn.position, next.plan.spawn.yaw);
  };
  const showStreet = (id: DistrictId, facingDoor: boolean) => {
    unloadInterior();
    district.group.visible = true;
    controls.setWorld(districtPlan.walkable);
    if (facingDoor) {
      // 계단 아래에서 건물을 올려다보는 자리
      const site = SITES[id];
      const [x, z] = placePoint(site.placement, 0, site.podium.depth + site.podium.stairDepth + 5);
      controls.place(x, districtPlan.walkable.groundHeightAt(x, z, 4), z, yawToward(0, site.placement.flip ? 1 : -1), 0.08);
    } else {
      const at = arrival(id);
      controls.place(...at.position, at.yaw);
    }
    audio.setPlace('street');
    atmosphere.apply();
  };

  const showArtStreet = () => {
    if (!state.art) return;
    unloadInterior();
    state.street = state.art;
    state.street.view.group.visible = true;
    district.group.visible = false;
    controls.setWorld(state.street.plan.walkable);
    document.body.classList.add('is-artstreet');
    menu.setStreetMap(state.street.maps.large.element);
    audio.setPlace('artstreet');
    audio.setSource(state.street.plan.layout.music);
    atmosphere.apply();
  };
  const hideArtStreet = () => {
    if (!state.street) return;
    state.street.view.group.visible = false;
    state.street = null;
    district.group.visible = true;
    controls.setWorld(districtPlan.walkable);
    document.body.classList.remove('is-artstreet');
    menu.setStreetMap(null);
    audio.setSource(null);
    audio.setPlace('street');
    gallery.sync();
    atmosphere.apply();
  };
  const standAtPassage = (yaw: number) => {
    const x = PASSAGE.x0 - 6;
    controls.place(x, districtPlan.walkable.groundHeightAt(x, PASSAGE_MID, 4), PASSAGE_MID, yaw);
  };
  const leaveToPassage = () => {
    unloadInterior();
    hideArtStreet();
    district.group.visible = true;
    controls.setWorld(districtPlan.walkable);
    standAtPassage(yawToward(1, 0));
    audio.setPlace('street');
    atmosphere.apply();
  };
  return { buildInside, goInside, loadInterior, showStreet, showArtStreet, hideArtStreet, standAtPassage, leaveToPassage };
}
