// 쓰기: 유물과 그림을 살펴보고, 문·벤치·안내판·엘리베이터를 쓰고, 누른 곳으로 걸어간다.
import type { WebGLRenderer } from 'three';
import { catalog } from '../data/catalog';
import { modelUrl } from '../data/modelUrl';
import type { MuseumId } from '../data/museums';
import type { Docent } from '../docent/controller';
import type { Exhibits } from '../exhibits/exhibits';
import type { Inspect } from '../inspect/inspect';
import type { Controls } from '../player/controls';
import type { Interactable } from '../world/types';
import type { CurrentPlace } from './currentPlace';
import type { Gallery } from './gallery';
import type { MuseumDoor } from './museumDoor';
import type { Paintings } from './paintingKit';
import { flatDistance, type Pointing } from './pointing';
import type { Salon } from './salon';
import type { Screens } from './screens';
import type { AppState } from './state';
import type { WalkMarker } from './walkMarker';

export interface Interaction {
  /** 살펴보기에 마지막으로 연 유물이나 회화관의 그림. 다른 그림을 열었으면 null */
  readonly inspectedId: string | null;
  openInspect(id: string): void;
  /** 거리나 갤러리에 걸린 그림을 크게 본다. 걸린 그림을 먼저 보이고, 큰 파일이 오면 바꿔 끼운다. 파일을 받지 못하면 정보만 보인다. */
  openPicture(id: string): void;
  /** E 키나 안내를 눌렀을 때: 지금 가리키는 것을 쓴다 */
  interact(): void;
}

export function createInteraction(deps: {
  renderer: WebGLRenderer;
  state: AppState;
  controls: Controls;
  exhibits: Exhibits;
  inspect: Inspect;
  docent: Docent;
  screens: Screens;
  pointing: Pointing;
  marker: WalkMarker;
  place: CurrentPlace;
  paintings: Paintings;
  salon: Salon;
  gallery: Gallery;
  museumDoor: MuseumDoor;
}): Interaction {
  const { renderer, state, controls, exhibits, inspect, docent, screens, pointing, marker, place, paintings, salon, gallery, museumDoor } = deps;
  const { hud, openMenu } = screens;
  let inspectedId: string | null = null;

  const openInspect = (id: string) => {
    // 해설을 읽는 중이면 끊지 않고, 살펴보면서 이어 듣게 한다
    docent.moved();
    const info = catalog.find((one) => one.id === id);
    if (!info) return;
    inspectedId = id;
    controls.enabled = false;
    hud.setVisible(false);
    hud.setHint(false);
    pointing.clear();
    inspect.open(info, exhibits.getObject(id));
    docent.refresh();
  };

  const openPicture = (id: string) => {
    const pictures = paintings.current;
    const info = pictures?.infos.find((one) => one.id === id);
    if (!pictures || !info) return;
    const hung = gallery.textureOf(id) ?? state.art?.pictures?.hung.textureOf(id) ?? salon.textureOf(id);
    docent.moved();
    // 회화관의 그림이면 도슨트가 그 그림의 해설을 이어 읽을 수 있게 적어 둔다
    inspectedId = state.inside?.museum.paintings ? id : null;
    controls.enabled = false;
    hud.setVisible(false);
    hud.setHint(false);
    pointing.clear();
    // 낮음 품질이나 큰 그림을 올릴 수 없는 장치에서는 2048px 파일을 쓴다.
    const big = state.settings.quality === 'low' || renderer.capabilities.maxTextureSize < 4096 ? info.image : info.imageLarge;
    const large = pictures.load(modelUrl(big, import.meta.env.VITE_MODEL_BASE_URL)).catch(() => null);
    inspect.openPicture(info, hung, large);
    docent.refresh();
  };

  const use = (thing: Interactable) => {
    hud.setHint(false);
    if (thing.kind === 'enter' && thing.museum) void museumDoor.enterMuseum(thing.museum as MuseumId, true);
    else if (thing.kind === 'exit') void museumDoor.exitMuseum(true);
    else if (thing.kind === 'bench' && thing.seat) {
      docent.moved();
      controls.sit(thing.seat);
      marker.hide();
    } else if (thing.kind === 'picture' && thing.picture) openPicture(thing.picture);
    else if (thing.kind === 'gallery' && thing.gallery) void gallery.enter(thing.gallery);
    else if (thing.kind === 'leave') void gallery.leave();
    else if (thing.kind === 'elevator') openMenu('guide');
    else if (thing.kind === 'sign') openMenu(state.inside ? 'guide' : 'map');
  };
  function interact() {
    const { action } = pointing;
    if (!state.entered || state.busy || !controls.enabled || !action) return;
    if (action.kind === 'exhibit') openInspect(action.id);
    else use(action.thing);
  }

  controls.onUserInput(() => docent.moved());
  controls.onTap((point) => {
    if (inspect.isOpen || state.busy) return;
    // 걷기·앉기 목표를 정하기 전에 도슨트가 시킨 걷기를 먼저 지우게 한다.
    docent.moved();
    const { info, wall } = pointing.lookAt(point);
    if (info) {
      openInspect(info.id);
      return;
    }
    if (!wall) return;
    const feet = controls.position.y;
    const { x, y, z } = wall.point;
    // 누른 곳에 쓸 수 있는 것(문, 벤치, 안내판, 엘리베이터)이 있으면 쓴다. 멀면 그쪽으로 걸어간다.
    const thing = place.interactables().find((one) => flatDistance(one.position, x, z) < 1.3 && Math.abs(one.position[1] - 1.5 - feet) < 2.6);
    if (thing) {
      if (flatDistance(thing.position, controls.position.x, controls.position.z) <= thing.radius) {
        use(thing);
        return;
      }
      hud.setHint(false);
      controls.walkTo(thing.position[0], thing.position[2]);
      return;
    }
    // 다른 층(뚫린 자리 너머로 보이는 바닥)은 걸어갈 수 없다.
    if (y < feet - 3.5 || y > feet + 5) return;
    const onFloor = Math.abs(place.world().groundHeightAt(x, z, y + 0.2) - y) < 0.35;
    if (onFloor) marker.show(x, y, z);
    else marker.hide();
    hud.setHint(false);
    controls.walkTo(x, z);
  });

  return {
    get inspectedId() {
      return inspectedId;
    },
    openInspect,
    openPicture,
    interact,
  };
}
