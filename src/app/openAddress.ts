// 연 주소에 따라 처음 설 곳을 정한다: 보통은 시작 화면이나 거리, 확인용 주소면 그 자리.
// 확인용 주소: ?museum=<id>[&floor=n] (바로 그 박물관 안), ?shot=x,y,z,yaw,pitch (그 자리에서 보기),
// ?open=<유물 id> (그 유물 살펴보기), ?artstreet=1 (예술의 거리). ?fps=1 과 ?debug 는 main.ts 가 본다.
import { catalog } from '../data/catalog';
import { museumById, museumOf } from '../data/museums';
import type { Docent } from '../docent/controller';
import type { Exhibits } from '../exhibits/exhibits';
import type { Controls } from '../player/controls';
import { takeResume } from '../route';
import { floorAt } from '../world/plan';
import { yawToward } from '../world/types';
import type { Entry } from './entry';
import type { Paintings } from './paintingKit';
import type { Passage } from './passage';
import type { Places } from './places';
import type { Screens } from './screens';
import type { AppState } from './state';

/** 프레임마다 부를 함수를 준다: ?open 의 유물 모델이 다 왔으면 살펴보기를 열고 true */
export function openAddress(deps: {
  params: URLSearchParams;
  state: AppState;
  controls: Controls;
  exhibits: Exhibits;
  docent: Docent;
  screens: Screens;
  paintings: Paintings;
  places: Places;
  passage: Passage;
  entry: Entry;
  openInspect: (id: string) => void;
}): () => boolean {
  const { params, state, controls, exhibits, docent, screens, paintings, places, passage, entry, openInspect } = deps;
  const { hud, showPlace } = screens;
  let pendingOpen = params.get('open');
  const openInfo = pendingOpen ? catalog.find((one) => one.id === pendingOpen) : undefined;
  const debugMuseum = museumById(params.get('museum') ?? '') ?? (openInfo ? museumOf(openInfo.floor) : undefined);
  const shot = params.get('shot');
  const placeShot = () => {
    if (!shot) return;
    const [x = 0, y = 0, z = 0, yaw = 0, pitch = 0] = shot.split(',').map(Number);
    controls.place(x, y, z, yaw, pitch);
  };
  /** 확인용 주소 ?artstreet=1: 바로 예술의 거리에 선다. 열지 못하면 false (그러면 평소처럼 박물관 지구로 시작한다). */
  const openArtStreet = async (): Promise<boolean> => {
    passage.gate.want();
    if (!(await passage.gate.whenReady()) || !state.art) return false;
    places.showArtStreet();
    showPlace();
    state.entered = true;
    hud.setVisible(true);
    controls.enabled = true;
    controls.place(...state.art.plan.arrival.position, state.art.plan.arrival.yaw);
    placeShot();
    return true;
  };
  if (params.has('artstreet')) {
    void openArtStreet().then((opened) => {
      if (!opened) entry.showStart();
    });
  } else if (debugMuseum || shot) {
    state.entered = true;
    hud.setVisible(true);
    controls.enabled = true;
    const open = () => {
      if (debugMuseum) {
        places.loadInterior(debugMuseum);
        const stop = state.inside!.plan.stops.find((one) => one.floor === Number(params.get('floor') ?? 1) - 1);
        if (stop && stop.floor > 0) {
          controls.place(...stop.position, stop.yaw);
          state.floor = stop.floor;
        }
        const slot = pendingOpen ? exhibits.slotOf(pendingOpen) : null;
        if (slot) {
          const [fx, fz] = slot.facing;
          controls.place(slot.position[0] + fx * 2.6, slot.position[1], slot.position[2] + fz * 2.6, yawToward(-fx, -fz));
          state.floor = floorAt(state.inside!.plan, slot.position[1]);
        }
        showPlace();
        docent.entered({ invite: false });
      }
      placeShot();
    };
    // 회화관은 그림 목록을 받은 뒤에 연다(받지 못하면 빈 벽).
    if (debugMuseum?.paintings) void paintings.load().then(open);
    else open();
  } else if (entry.atDistrictPath) {
    void entry.openDistrict(takeResume());
  } else {
    entry.showStart();
  }
  return () => {
    if (!pendingOpen || !exhibits.getObject(pendingOpen)) return false;
    openInspect(pendingOpen);
    pendingOpen = null;
    return true;
  };
}
