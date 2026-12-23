// 자동 확인용(?debug): 주요 동선을 스크립트로 따라갈 수 있게 window.__museum 을 둔다.
import type { WebGLRenderer } from 'three';
import type { MuseumId } from '../data/museums';
import type { Docent } from '../docent/controller';
import type { ModelBounds } from '../docent/view';
import type { Exhibits } from '../exhibits/exhibits';
import type { Inspect } from '../inspect/inspect';
import type { Controls } from '../player/controls';
import type { Effects } from './effects';
import type { Gallery } from './gallery';
import type { Interaction } from './interaction';
import type { MuseumDoor } from './museumDoor';
import type { Paintings } from './paintingKit';
import type { Passage } from './passage';
import type { Pointing } from './pointing';
import type { Salon } from './salon';
import type { Screens } from './screens';
import type { AppState } from './state';
import type { Travel } from './travel';

export function installDebugHook(deps: {
  renderer: WebGLRenderer;
  state: AppState;
  controls: Controls;
  exhibits: Exhibits;
  inspect: Inspect;
  docent: Docent;
  modelBounds: (id: string) => ModelBounds | null;
  screens: Screens;
  effects: Effects;
  paintings: Paintings;
  salon: Salon;
  gallery: Gallery;
  passage: Passage;
  museumDoor: MuseumDoor;
  travel: Travel;
  pointing: Pointing;
  interaction: Interaction;
  /** 최근 프레임 시간의 평균(밀리초) */
  frameMs: () => number;
}): void {
  const { renderer, state, controls, exhibits, inspect, docent, modelBounds, screens, effects, paintings, salon, gallery, passage, museumDoor, travel, pointing, interaction, frameMs } = deps;
  Object.assign(window, {
    __museum: {
      enter: (id: MuseumId, walk = false) => museumDoor.enterMuseum(id, walk),
      exit: (walk = false) => museumDoor.exitMuseum(walk),
      travel: travel.travel,
      artstreet: () => passage.goArtStreet(),
      district: () => passage.goDistrict(),
      gallery: (id: string | null) => (id ? gallery.enter(id) : gallery.leave()),
      roomPictures: () => gallery.hungSlots(),
      walkTo: (x: number, z: number) => controls.walkTo(x, z),
      floor: travel.goToFloor,
      room: travel.goToRoom,
      open: interaction.openInspect,
      openPicture: interaction.openPicture,
      pictures: () => (state.art?.pictures ? (paintings.current?.infos ?? []).filter((one) => one.place === 'street').map((one) => ({ id: one.id, loaded: Boolean(state.art?.pictures?.hung.textureOf(one.id)) })) : []),
      salonPictures: () => salon.hungRooms(),
      close: () => inspect.close(),
      menu: screens.openMenu,
      interact: interaction.interact,
      place: (x: number, y: number, z: number, yaw = 0, pitch = 0) => controls.place(x, y, z, yaw, pitch),
      docent: {
        start: () => docent.start(),
        press: () => docent.press(),
        next: () => docent.next(),
        prev: () => docent.prev(),
        end: () => docent.end(),
        state: () => docent.state,
        bounds: modelBounds,
      },
      state: () => {
        const { action } = pointing;
        return {
          place: state.street ? 'artstreet' : state.inside ? 'interior' : 'district',
          gallery: state.gallery?.id ?? null,
          gate: passage.gate.state,
          frameMs: frameMs(),
          museum: state.inside?.museum.id ?? null,
          floor: state.floor,
          room: state.room?.id ?? null,
          busy: state.busy,
          position: controls.position.toArray(),
          yaw: controls.yaw,
          loaded: exhibits.loadedCount,
          inspecting: inspect.isOpen,
          near: exhibits.nearest(controls.position, 40)?.id ?? null,
          action: action ? (action.kind === 'exhibit' ? action.id : action.thing.id) : null,
          rooms: state.inside?.rooms ?? [],
          slots: state.inside?.plan.slots.length ?? 0,
          warnings: state.inside?.plan.warnings ?? [],
          calls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
          effects: !effects.broken,
        };
      },
    },
  });
}
