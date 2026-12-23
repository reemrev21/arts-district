// 박물관 지구와 예술의 거리 사이: 다가오면 거리를 받고, 통로를 걸어 넘거나 안내 바에서 눌러 바로 간다.
import { createGate, jumpStands, type Gate } from '../artStreetGate';
import type { Docent } from '../docent/controller';
import { t } from '../i18n/lang';
import type { Inspect } from '../inspect/inspect';
import type { Controls } from '../player/controls';
import { ART_STREET_NAME } from '../ui/hud';
import type { ArtStreetPlan } from '../world/artStreetPlan';
import type { DistrictView } from '../world/district';
import { PASSAGE, crossing, nearPassage, toDistrict, toStreet } from '../world/passagePlan';
import { yawToward } from '../world/types';
import type { CurrentPlace } from './currentPlace';
import type { Gallery } from './gallery';
import type { Places } from './places';
import type { Screens } from './screens';
import type { AppState, ArtStreet } from './state';
import type { Transit } from './transit';
import { nextFrame } from './tweens';

export interface Passage {
  /** 예술의 거리를 받는 상태 */
  readonly gate: Gate;
  /** 받는 동안의 띠: 통로 안에서 기다리거나 안내 바에서 눌렀을 때만 보인다 */
  showBand(): void;
  /** 프레임마다: 입구에 다가오면 받기 시작하고, 통로의 면을 넘으면 장소를 바꾼다. lastX 는 이번 프레임에 걷기 전의 x */
  watch(lastX: number): void;
  /** 안내 바의 "예술의 거리": 받은 뒤 거리의 도착 자리(또는 to 가 고른 자리)에 선다. 가지 않았으면 false */
  goArtStreet(to?: (plan: ArtStreetPlan) => { position: [number, number, number]; yaw: number }): Promise<boolean>;
  /** 예술의 거리에서 박물관 지구로: 입구 건물 앞에 선다 */
  goDistrict(): Promise<void>;
}

export function createPassage(deps: {
  state: AppState;
  controls: Controls;
  district: DistrictView;
  inspect: Inspect;
  docent: Docent;
  screens: Screens;
  place: CurrentPlace;
  places: Places;
  gallery: Gallery;
  transit: Transit;
  /** 예술의 거리를 받아 장면에 올린다 */
  load: (onProgress: (done: number, total: number) => void) => Promise<ArtStreet>;
}): Passage {
  const { state, controls, district, inspect, docent, screens, place, places, gallery, transit, load } = deps;
  const { hud, menu, showPlace } = screens;
  const { showArtStreet, hideArtStreet, standAtPassage } = places;
  const FAILED_TEXT = t('지금은 예술의 거리에 들어갈 수 없습니다', 'Art Street cannot be entered right now');
  /** 안내 바에서 눌러 받기를 기다리는 중 */
  let jumpWanted = false;
  let bandText = '';
  /** 받는 동안의 띠: 통로 안에서 기다리거나 안내 바에서 눌렀을 때만 보인다 */
  const showBand = () => {
    const at = controls.position;
    const inPassage = !state.inside && !state.street && at.x >= PASSAGE.x0 && at.z > PASSAGE.z0 && at.z < PASSAGE.z1;
    const text = gate.state === 'loading' && (jumpWanted || inPassage) ? t(`예술의 거리를 준비하는 중 · ${Math.round(gate.progress * 100)}%`, `Preparing Art Street · ${Math.round(gate.progress * 100)}%`) : '';
    if (text === bandText) return;
    bandText = text;
    hud.setLoading(text || null, gate.progress);
  };
  const gate = createGate(
    async (onProgress) => {
      state.art = await load(onProgress);
    },
    (one) => {
      // 받았으면 철문이 열린다. 받지 못했으면 닫힌 채로 알린다.
      if (one.state === 'ready') district.setGate(true);
      if (one.state === 'failed') hud.showRoom(FAILED_TEXT);
      showBand();
    },
  );

  /** 통로의 면을 넘었다: 두 장소의 같은 자리로 옮겨 걷던 대로 이어 걷는다 */
  const crossPassage = (way: 'east' | 'west') => {
    // 눌러서 걸어가던 길은 어두워지는 동안 지워지므로 미리 적어 둔다.
    const { walkTarget } = controls;
    const change = () => {
      const { x, z } = controls.position;
      const { yaw, pitch } = controls;
      const move = way === 'east' ? toStreet : toDistrict;
      if (way === 'east') showArtStreet();
      else hideArtStreet();
      const [nx, nz] = move(x, z);
      controls.place(nx, place.world().groundHeightAt(nx, nz, 4), nz, yaw, pitch);
      // 눌러서 걸어가던 길이면 건너편에서도 그 자리까지 간다.
      if (walkTarget) controls.walkTo(...move(walkTarget[0], walkTarget[1]));
      showPlace();
    };
    // 낮은 품질에서는 건너편을 미리 비추지 않으므로 짧게 어두워졌다 밝아지며 바뀐다.
    if (state.settings.quality === 'low') void transit(change, 200);
    else change();
    if (way === 'east') hud.showRoom(ART_STREET_NAME);
  };
  let wasNear = false;
  /** 프레임마다: 입구에 다가오면 받기 시작하고, 통로의 면을 넘으면 장소를 바꾼다 */
  const watchPassage = (lastX: number) => {
    if (!state.entered || state.inside) return;
    const { x, z } = controls.position;
    if (!state.street) {
      // 받지 못했으면 한 번 멀어졌다가 다시 다가올 때 다시 받는다.
      const near = nearPassage(x, z);
      if (near && !wasNear) gate.want();
      wasNear = near;
    }
    showBand();
    if (state.busy) return;
    if (state.street) {
      if (crossing(lastX, x, state.street.plan.layout.passage.swapX) === 'west') crossPassage('west');
    } else if (state.art && z > PASSAGE.z0 && z < PASSAGE.z1 && crossing(lastX, x, PASSAGE.swapX) === 'east') crossPassage('east');
  };
  /** 안내 바의 "예술의 거리": 받은 뒤 거리의 도착 자리에 선다 (박물관 안이면 먼저 나온다) */
  async function goArtStreet(to?: (plan: ArtStreetPlan) => { position: [number, number, number]; yaw: number }): Promise<boolean> {
    // 갤러리 안에서 누르면 그 갤러리의 문 앞(거리)으로 나온다.
    if (state.gallery && !state.busy) {
      await gallery.leave();
      return true;
    }
    if (state.busy || state.street || jumpWanted) return false;
    jumpWanted = true;
    const sceneNow = () => ({ place: state.inside?.museum.id ?? null, inspecting: inspect.isOpen, menuOpen: menu.isOpen, touring: docent.active || docent.inviteOpen });
    const pressed = sceneNow();
    /** 기다리는 사이에 다른 일(박물관 드나들기, 살펴보기, 메뉴, 해설)을 시작했으면 끌어가지 않는다 */
    const stands = () => jumpStands(pressed, sceneNow());
    gate.want();
    showBand();
    const ready = await gate.whenReady();
    // 문을 지나는 중처럼 잠깐 바쁜 때에 끝났으면 그것이 끝나기를 기다린다 (누른 것이 말없이 사라지지 않게).
    while (ready && state.busy && !state.street && stands()) await nextFrame();
    jumpWanted = false;
    showBand();
    if (!ready || !state.art || state.busy || state.street || !stands()) return false;
    docent.left();
    await transit(() => {
      showArtStreet();
      const at = to ? to(state.art!.plan) : state.art!.plan.arrival;
      controls.place(...at.position, at.yaw);
    });
    hud.showRoom(ART_STREET_NAME);
    return true;
  }
  /** 예술의 거리에서 박물관 지구로: 입구 건물 앞에 선다 */
  async function goDistrict() {
    if (state.busy || !state.street) return;
    await transit(() => {
      hideArtStreet();
      standAtPassage(yawToward(-1, 0));
    });
  }
  return { gate, showBand, watch: watchPassage, goArtStreet, goDistrict };
}
