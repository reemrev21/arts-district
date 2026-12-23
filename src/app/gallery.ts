// 예술의 거리의 작은 갤러리: 방을 드나들고, 들어서 있는 방의 그림만 받아 건다.
import type { Texture } from 'three';
import { streetText } from '../i18n/words';
import type { Controls } from '../player/controls';
import type { StreetPictures } from '../world/artStreetPictures';
import type { Pointing } from './pointing';
import type { Screens } from './screens';
import type { AppState } from './state';
import type { Transit } from './transit';

export interface Gallery {
  /** 서 있는 자리에 맞게 방과 거리를 바꿔 보인다. 자리를 옮긴 뒤와 매 프레임에 부른다 */
  sync(): void;
  /** 거리의 문에서 갤러리의 방으로 */
  enter(id: string): Promise<void>;
  /** 방의 문에서 거리의 그 갤러리 앞으로 */
  leave(): Promise<void>;
  /** 방의 벽에 걸린 그림의 텍스처. 없거나 아직 받지 못했으면 null */
  textureOf(id: string): Texture | null;
  /** 확인용: 방의 그림 자리마다 그림이 걸렸는지 */
  hungSlots(): boolean[];
}

export function createGallery(deps: {
  state: AppState;
  controls: Controls;
  screens: Screens;
  pointing: Pointing;
  transit: Transit;
}): Gallery {
  const { state, controls, screens, pointing, transit } = deps;
  const { hud, showPlace } = screens;
  /** 지금 들어와 있는 방의 벽에 건 그림. 방을 나가면 그림을 치운다. */
  let roomPictures: StreetPictures | null = null;
  /**
   * 서 있는 자리가 갤러리의 방 안인지 보고 장면을 맞춘다: 방 안에서는 그 방만, 거리에서는 거리만 보인다.
   * 방의 그림은 들어설 때 받아 걸고 나가면 치운다. 자리를 옮긴 뒤와 매 프레임에 부른다.
   */
  const syncGallery = () => {
    const next = state.street ? state.street.roomAt(controls.position.x, controls.position.z) : null;
    if (next === state.gallery) return;
    roomPictures?.dispose();
    roomPictures = null;
    state.gallery = next;
    if (state.art) {
      state.art.rooms.show(next?.id ?? null);
      state.art.view.group.visible = Boolean(state.street) && !next;
      if (next && state.art.pictures) {
        roomPictures = state.art.pictures.hangRoom(next);
        state.art.rooms.group.add(roomPictures.group);
      }
    }
    pointing.clear();
    showPlace();
  };
  /** 거리의 문에서 갤러리의 방으로 */
  const enterGallery = async (id: string) => {
    const room = state.street?.plan.galleries.find((one) => one.id === id);
    if (!room || state.busy) return;
    await transit(() => {
      controls.place(...room.entry.position, room.entry.yaw);
      syncGallery();
    });
    hud.showRoom(streetText(room.name), streetText(room.about));
  };
  /** 방의 문에서 거리의 그 갤러리 앞으로 */
  const leaveGallery = async () => {
    const room = state.gallery;
    if (!room || state.busy) return;
    await transit(() => {
      controls.place(...room.door.stand.position, room.door.stand.yaw);
      syncGallery();
    });
  };
  return {
    sync: syncGallery,
    enter: enterGallery,
    leave: leaveGallery,
    textureOf: (id) => roomPictures?.textureOf(id) ?? null,
    hungSlots: () => (state.gallery ? state.gallery.slots.map((slot) => roomPictures?.group.getObjectByName(`picture-${slot.id}`) !== undefined) : []),
  };
}
