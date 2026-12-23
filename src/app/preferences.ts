// 화면 모드·소리·설정을 바꾸고, 저장하고, 화면과 소리에 적용한다.
import type { Audio } from '../audio/audio';
import type { Docent } from '../docent/controller';
import type { Exhibits } from '../exhibits/exhibits';
import type { Inspect } from '../inspect/inspect';
import type { Controls } from '../player/controls';
import { DEFAULT_VOLUME, saveSettings, saveSound, type Settings } from '../ui/settings';
import { PALETTES, applyPageTheme, saveTheme, type Theme } from '../ui/theme';
import type { DistrictView } from '../world/district';
import { setAssetQuality } from '../world/kit';
import type { Lighting, Quality } from '../world/lighting';
import type { Atmosphere } from './atmosphere';
import type { Screens } from './screens';
import { audible, type AppState } from './state';
import type { WalkMarker } from './walkMarker';

const TEXTURE_SIZE: Record<Quality, number> = { low: 512, medium: 1024, high: 2048 };
const SPOTS: Record<Quality, number> = { low: 0, medium: 2, high: 4 };

export interface Preferences {
  /** 화면 모드를 바꾸고 저장한다 */
  changeTheme(next: Theme): void;
  /** 저장하지 않고 화면에만 적용한다 */
  applyTheme(next: Theme): void;
  /** 상단 소리 버튼 */
  changeSound(on: boolean): void;
  applySettings(next: Settings): void;
}

export function createPreferences(deps: {
  state: AppState;
  lighting: Lighting;
  controls: Controls;
  exhibits: Exhibits;
  audio: Audio;
  district: DistrictView;
  inspect: Inspect;
  docent: Docent;
  screens: Screens;
  marker: WalkMarker;
  atmosphere: Atmosphere;
  /** 화면 크기에 그림 버퍼를 다시 맞춘다 */
  resize: () => void;
}): Preferences {
  const { state, lighting, controls, exhibits, audio, district, inspect, docent, screens, marker, atmosphere, resize } = deps;
  const { hud, menu } = screens;
  const changeTheme = (next: Theme) => {
    saveTheme(next);
    applyTheme(next);
  };
  const applyVolume = () => {
    audio.setVolume(state.soundOn ? state.settings.volume : 0);
    hud.setSound(audible(state));
    // 소리를 끄거나 음량을 0 으로 내리면 도슨트가 읽던 목소리도 멈춘다(그 문장 자막은 남은 시간만큼 둔다)
    docent.soundChanged();
  };
  const changeSound = (on: boolean) => {
    state.soundOn = on;
    saveSound(on);
    if (on && state.settings.volume === 0) {
      // 음량을 0 으로 내려 둔 채 켰으면 기본 크기로 되돌린다.
      menu.setVolume(DEFAULT_VOLUME);
      applySettings({ ...state.settings, volume: DEFAULT_VOLUME });
    } else applyVolume();
    if (on) audio.start();
  };

  const applySettings = (next: Settings) => {
    const qualityChanged = next.quality !== lighting.quality;
    // 꺼 둔 채 설정에서 음량을 올리면 소리를 듣겠다는 뜻이므로 다시 켠다.
    if (!state.soundOn && next.volume > 0 && next.volume !== state.settings.volume) {
      state.soundOn = true;
      saveSound(true);
    }
    state.settings = next;
    saveSettings(next);
    controls.sensitivity = next.sensitivity;
    controls.invertLook = next.invertLook;
    controls.autoRun = next.autoRun;
    controls.bob = next.bob;
    applyVolume();
    exhibits.maxTextureSize = TEXTURE_SIZE[next.quality];
    exhibits.spots = SPOTS[next.quality];
    if (qualityChanged) {
      lighting.setQuality(next.quality);
      setAssetQuality(next.quality);
      district.setQuality(next.quality);
      state.art?.view.setQuality(next.quality).catch((error) => console.warn('예술의 거리의 품질을 바꾸지 못했습니다:', error));
      resize();
    }
  };
  function applyTheme(next: Theme) {
    state.theme = next;
    applyPageTheme(next);
    district.setTheme(next);
    atmosphere.apply();
    inspect.setTheme(next);
    hud.setTheme(next);
    marker.setColor(PALETTES[next].accent);
  }
  return { changeTheme, applyTheme, changeSound, applySettings };
}
