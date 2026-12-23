// 예술의 거리 받기: 코드와 파일을 받아 장면에 올리고, 그림을 걸고, 거리 지도를 만든다.
// 박물관 지구만 다니는 사람은 이 모듈들과 파일을 받지 않는다. 그래서 아래 모듈은 부를 때 import 한다.
import type { Scene, WebGLRenderer } from 'three';
import { loadFollowing } from '../artStreetGate';
import { modelUrl } from '../data/modelUrl';
import { inspectLabel } from '../i18n/words';
import { standAt } from '../player/stepPlayer';
import type { Menu } from '../ui/menu';
import { MAP_HINT, type Minimap } from '../ui/minimap';
import type { ArtStreetView } from '../world/artStreet';
import type { ArtStreetPlan } from '../world/artStreetPlan';
import type { GalleryRoom } from '../world/galleryPlan';
import type { PaintingKit, Paintings } from './paintingKit';
import type { AppState, ArtStreet } from './state';

type PlanModule = typeof import('../world/artStreetPlan');
type MapModule = typeof import('../ui/streetMap');

/** 거리의 자리와 갤러리의 벽에 그림을 잇는다. 거리의 그림은 바로 걸고, 갤러리의 그림은 방에 들어갈 때 건다 */
function hangStreetPictures(kit: PaintingKit, state: AppState, planModule: PlanModule, plan: ArtStreetPlan, view: ArtStreetView): NonNullable<ArtStreet['pictures']> {
  const { infos, anisotropy } = kit;
  const pairs = planModule.assignPictures(planModule.pictureSlots(plan.layout), infos.filter((one) => one.place === 'street'));
  // 거리의 그림은 폭이 1m 안팎이라 작은 파일(1024px)로 건다. 살펴볼 때 큰 파일을 따로 받는다.
  const hung = kit.hang(
    pairs.map(({ slot, picture }) => ({ slot, picture, url: modelUrl(picture.imageSmall, import.meta.env.VITE_MODEL_BASE_URL) })),
    { anisotropy, from: { x: plan.arrival.position[0], z: plan.arrival.position[2] } },
  );
  view.group.add(hung.group);
  for (const { slot, picture } of pairs)
    plan.interactables.push({ id: `artstreet-picture-${slot.id}`, kind: 'picture', position: slot.reach, radius: slot.radius, label: inspectLabel(picture.titleLocal), picture: picture.id });
  // 갤러리의 그림: 그림 목록의 차례대로 벽 자리에 건다. 파일은 그 방에 들어갈 때 받는다.
  const onWalls = new Map(
    plan.galleries.map((room) => {
      const list = infos.filter((one) => one.place === room.id).slice(0, room.slots.length);
      return [room.id, list.map((picture, i) => ({ slot: room.slots[i], picture }))] as const;
    }),
  );
  for (const pairs of onWalls.values())
    for (const { slot, picture } of pairs)
      plan.interactables.push({ id: `artstreet-picture-${slot.id}`, kind: 'picture', position: slot.reach, radius: slot.radius, label: inspectLabel(picture.titleLocal), picture: picture.id });
  const hangRoom = (room: GalleryRoom) =>
    kit.hang(
      // 벽의 그림은 폭이 1.5m 까지라 2048px 파일로 건다. 낮음 품질에서는 1024px.
      (onWalls.get(room.id) ?? []).map(({ slot, picture }) => ({ slot, picture, url: modelUrl(state.settings.quality === 'low' ? picture.imageSmall : picture.image, import.meta.env.VITE_MODEL_BASE_URL) })),
      { anisotropy, from: { x: room.entry.position[0], z: room.entry.position[2] } },
    );
  return { hung, hangRoom };
}

/** 거리 지도: 미니맵 자리에 작은 것, 메뉴의 지도에 큰 것. 누른 자리로 옮겨 준다. */
function createStreetMaps(mapModule: MapModule, plan: ArtStreetPlan, minimap: Minimap, menu: Menu, travelTo: (x: number, z: number) => Promise<void>): ArtStreet['maps'] {
  const mapData = mapModule.streetMapData(plan);
  const small = mapModule.createStreetMap(mapData, { size: 248, onSpot: (x, z) => void travelTo(x, z) });
  const large = mapModule.createStreetMap(mapData, {
    size: 420,
    onSpot: (x, z) => {
      if (!standAt(plan.walkable, x, z)) return;
      menu.close();
      void travelTo(x, z);
    },
  });
  const box = document.createElement('div');
  box.className = 'hud-minimap hud-streetmap';
  box.hidden = true;
  const caption = document.createElement('p');
  caption.className = 'minimap-caption';
  caption.textContent = MAP_HINT;
  box.append(small.element, caption);
  minimap.element.after(box);
  return { box, small, large };
}

export async function loadArtStreet(
  deps: {
    renderer: WebGLRenderer;
    scene: Scene;
    state: AppState;
    paintings: Paintings;
    minimap: Minimap;
    menu: Menu;
    /** 지도에서 누른 자리로 간다 */
    travelTo: (x: number, z: number) => Promise<void>;
  },
  onProgress: (done: number, total: number) => void,
): Promise<ArtStreet> {
  const { renderer, scene, state, paintings, minimap, menu, travelTo } = deps;
  const [planModule, viewModule, filesModule, mapModule, roomModule, galleryModule] = await Promise.all([
    import('../world/artStreetPlan'),
    import('../world/artStreet'),
    import('../world/artStreetFiles'),
    import('../ui/streetMap'),
    import('../world/galleryRoom'),
    import('../world/galleryPlan'),
  ]);
  const plan = planModule.buildArtStreetPlan();
  // 받는 사이에 메뉴에서 품질을 바꿨으면(아직 거리가 없어 그 요청은 닿지 않는다) 받은 뒤에 맞춘다.
  const view = await loadFollowing(
    () => state.settings.quality,
    (quality) => viewModule.loadArtStreet(renderer, quality, onProgress),
    (loaded, quality) => loaded.setQuality(quality),
  );
  view.addSigns(plan.signBoards);
  view.group.visible = false;
  scene.add(view.group);
  // 작은 갤러리의 방: 거리와 떨어진 자리에 따로 있고, 들어가 있을 때만 보인다.
  const rooms = roomModule.buildGalleryRoomsView(plan.galleries);
  scene.add(rooms.group);
  // 그림: 목록과 파일은 거리에 온 사람만 받는다. 목록을 받지 못해도 거리는 연다(구운 습작이 보인다).
  const pictures = await paintings.load()
    .then((kit) => kit && hangStreetPictures(kit, state, planModule, plan, view))
    .catch((error: unknown) => {
      // 거는 중에 잘못돼도 거리는 연다.
      console.warn('그림을 걸지 못했습니다', error);
      return null;
    });
  const maps = createStreetMaps(mapModule, plan, minimap, menu, travelTo);
  return { plan, view, env: filesModule.ART_STREET_ENV, maps, pictures, rooms, roomAt: (x, z) => galleryModule.roomAt(plan.galleries, x, z) };
}
