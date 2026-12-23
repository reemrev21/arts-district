// 장소와 화면 모드에 맞는 빛·공기·반사. 하늘 그림을 받으면 거리의 하늘과 반사도 그것으로 바꾼다.
import type { Scene, Texture, WebGLRenderer } from 'three';
import type { Exhibits } from '../exhibits/exhibits';
import type { Controls } from '../player/controls';
import type { Hud } from '../ui/hud';
import { districtEnvironment, type DistrictView } from '../world/district';
import { interiorEnvironment } from '../world/interior';
import type { Lighting } from '../world/lighting';
import { loadSky, pickEnvironment, type Sky } from '../world/sky';
import type { Environment } from '../world/types';
import type { AppState } from './state';

export interface Atmosphere {
  /** 지금 있는 장소의 빛과 공기 */
  environment(): Environment;
  /** 빛과 공기만 바꾼다 (문 너머를 따로 그릴 때도 쓴다) */
  setLight(env: Environment): void;
  /** 지금 있는 장소에 맞게 빛, 유물 조명, 글자 색을 모두 맞춘다 */
  apply(): void;
  /** 하늘 그림을 받기 시작한다 */
  receiveSky(): void;
}

export function createAtmosphere(deps: {
  renderer: WebGLRenderer;
  scene: Scene;
  lighting: Lighting;
  roomEnv: Texture;
  state: AppState;
  controls: Controls;
  exhibits: Exhibits;
  district: DistrictView;
  hud: Hud;
}): Atmosphere {
  const { renderer, scene, lighting, roomEnv, state, controls, exhibits, district, hud } = deps;
  // 거리에서는 Blender 스크립트로 만든 하늘을 비춘다 (받아지면 바꾼다).
  let sky: Sky | null = null;
  // 예술의 거리의 빛은 구워 둔 저녁 하나뿐이라 화면 모드와 관계없다.
  const environment = () => (state.street ? state.street.env : state.inside ? interiorEnvironment(state.inside.museum.id, state.theme) : districtEnvironment(state.theme));
  /** 빛과 공기만 바꾼다 (문 너머를 따로 그릴 때도 쓴다) */
  const setLight = (env: Environment) => {
    lighting.setEnvironment(env);
    if (state.art && env === state.art.env) {
      // 예술의 거리의 재질은 제 반사 그림을 따로 들고 있다. 장면의 환경도 같은 것으로 맞춘다.
      scene.environment = state.art.view.environment;
      scene.environmentIntensity = 1;
      return;
    }
    scene.environment = pickEnvironment(sky, roomEnv, state.theme, env.indoor);
    // 하늘 환경은 방 환경보다 밝아 세기를 따로 둔다.
    scene.environmentIntensity = env.indoor ? 0.22 : sky ? (state.theme === 'dark' ? 0.55 : 0.5) : state.theme === 'dark' ? 0.14 : 0.4;
  };
  const applyEnvironment = () => {
    const env = environment();
    setLight(env);
    exhibits.setTheme(state.theme, env.spot, env.spotLevel, env.poolLevel);
    hud.setTone(state.theme === 'dark' || Boolean(state.street) || state.inside?.museum.id === 'cosmos');
    lighting.follow(controls.position);
  };
  const receiveSky = () => {
    loadSky(renderer, state.settings.quality).then(
      (loaded) => {
        sky = loaded;
        district.setSky(loaded.dome);
        applyEnvironment();
      },
      (error) => console.warn('하늘을 받지 못해 단순한 하늘로 보입니다.', error),
    );
  };
  return { environment, setLight, apply: applyEnvironment, receiveSky };
}
