// 지도 이동 알림: 지도를 누르면 바로 옮겨 갈 수 있다는 것을 모르고 계속 걷는 사람에게 한 번 알려 준다.
// 지도나 바로가기를 한 번이라도 썼거나 알림을 이미 본 사람에게는 다시 알리지 않는다.

const KEY = 'museum.mapTravel';
/** 거리를 이만큼(m) 걷도록 지도를 쓰지 않으면 알린다 */
export const NUDGE_WALK = 60;

export interface MapNudge {
  /** 거리에서 걸은 만큼(m) 보탠다 */
  walk(distance: number): void;
  /** 지도나 바로가기로 옮겨 갔다: 이제 알릴 필요가 없다 */
  used(): void;
}

export function createMapNudge(onShow: () => void): MapNudge {
  let done = false;
  try {
    done = localStorage.getItem(KEY) !== null;
  } catch {
    // 저장소를 못 쓰면 이번 방문에 한 번 알린다.
  }
  let walked = 0;
  const finish = (how: 'used' | 'shown') => {
    if (done) return;
    done = true;
    try {
      localStorage.setItem(KEY, how);
    } catch {
      // 저장하지 못해도 이번 방문에는 다시 알리지 않는다.
    }
  };
  return {
    walk(distance) {
      if (done) return;
      walked += distance;
      if (walked < NUDGE_WALK) return;
      finish('shown');
      onShow();
    },
    used() {
      finish('used');
    },
  };
}
