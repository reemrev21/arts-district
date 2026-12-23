// 회화관(SALON)의 벽: 전시 계획에 그림을 살펴볼 자리를 더하고, 들어선 방의 그림만 받아 건다.
import type { Texture } from 'three';
import { modelUrl } from '../data/modelUrl';
import type { MuseumDef } from '../data/museums';
import { inspectLabel } from '../i18n/words';
import type { Controls } from '../player/controls';
import type { StreetPictures } from '../world/artStreetPictures';
import { hungSlots, type InteriorPlan, type PlanRoom } from '../world/plan';
import { roomsToKeep } from '../world/salonFlow';
import type { Paintings } from './paintingKit';
import type { AppState } from './state';

export interface Salon {
  /** 벽에 걸릴 그림마다 살펴볼 자리를 계획에 더한다. 회화관이 아니거나 그림 목록이 없으면 아무 일도 하지 않는다 */
  addPictures(museum: MuseumDef, plan: InteriorPlan): void;
  /** 방에 들어섰다: 그 방의 그림을 건다 */
  enterRoom(next: PlanRoom | null): void;
  /** 건 그림을 모두 치운다 */
  clear(): void;
  /** 걸린 그림의 텍스처. 걸려 있지 않거나 아직 받지 못했으면 null */
  textureOf(id: string): Texture | null;
  /** 확인용: 그림을 걸어 둔 방과 걸린 수 */
  hungRooms(): { room: string; hung: number }[];
}

export function createSalon({ state, controls, paintings }: { state: AppState; controls: Controls; paintings: Paintings }): Salon {
  /** 회화관의 그림 방마다 건 그림(방 id → 건 것)과 바로 앞에 있던 그림 방 */
  const salonHung = new Map<string, StreetPictures>();
  let salonRoom: string | null = null;
  const addPictures = (museum: MuseumDef, plan: InteriorPlan) => {
    if (museum.paintings && paintings.current) {
      const infoOf = new Map(paintings.current.infos.map((one) => [one.id, one]));
      for (const slot of hungSlots(plan)) {
        const info = infoOf.get(slot.id);
        if (info) plan.interactables.push({ id: `salon-picture-${slot.id}`, kind: 'picture', position: slot.reach, radius: slot.radius, label: inspectLabel(info.titleLocal), picture: info.id });
      }
    }
  };
  /**
   * 회화관의 그림 방에 들어섰다: 그 방의 그림을 받아 걸고, 지금 방과 바로 앞 그림 방만 남긴다.
   * 그림이 없는 방(로비, 홀, 계단)에서는 아무것도 바꾸지 않는다.
   */
  const syncSalon = (next: PlanRoom | null) => {
    const kit = paintings.current;
    if (!state.inside?.museum.paintings || !kit || !next) return;
    const { plan, view } = state.inside;
    const mine = new Set(plan.slots.filter((slot) => slot.display === 'hung' && slot.roomId === next.id).map((slot) => slot.artifactId));
    if (!mine.size || salonRoom === next.id) return;
    const keep = roomsToKeep(salonRoom, next.id);
    salonRoom = next.id;
    for (const [id, hung] of salonHung) {
      if (keep.includes(id)) continue;
      hung.dispose();
      salonHung.delete(id);
    }
    if (salonHung.has(next.id)) return;
    const infoOf = new Map(kit.infos.map((one) => [one.id, one]));
    const list = hungSlots(plan)
      .filter((slot) => mine.has(slot.id) && infoOf.has(slot.id))
      .map((slot) => {
        const picture = infoOf.get(slot.id)!;
        // 벽의 그림은 폭이 2m 까지라 2048px 파일로 건다. 낮음 품질에서는 1024px.
        return { slot, picture, url: modelUrl(state.settings.quality === 'low' ? picture.imageSmall : picture.image, import.meta.env.VITE_MODEL_BASE_URL) };
      });
    const hung = kit.hang(list, { anisotropy: kit.anisotropy, from: { x: controls.position.x, z: controls.position.z } });
    view.group.add(hung.group);
    salonHung.set(next.id, hung);
  };
  return {
    addPictures,
    enterRoom: syncSalon,
    clear() {
      for (const hung of salonHung.values()) hung.dispose();
      salonHung.clear();
      salonRoom = null;
    },
    textureOf(id) {
      let hung: Texture | null = null;
      for (const one of salonHung.values()) hung ??= one.textureOf(id);
      return hung;
    },
    hungRooms: () => [...salonHung].map(([id, hung]) => ({ room: id, hung: hung.group.children.length })),
  };
}
