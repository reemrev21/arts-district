// 도슨트 컨트롤러: 투어 진행 순서·말하기·관람 자리·도슨트 화면을 묶는다. 앱(이동·전환·살펴보기·소리)과는 DocentHost 로만 이야기한다.
import type { DocentInfo } from './ui';
import type { MuseumId } from '../data/museums';
import type { Slot } from '../world/plan';
import type { Box, Rect } from '../world/types';
import { t } from '../i18n/lang';
import { courseMinutes, type DocentScript } from './script';
import { createNarrator, type Narrator } from './speech';
import { loadDocentPrefs, nextRate, saveDocentPrefs } from './store';
import { createTour, type Tour, type TourDriver, type TourPhase, type TourState } from './tour';
import { createDocentUi } from './ui';
import { viewSpot, type ModelBounds, type ViewSpot } from './view';

export interface DocentHost {
  /** 지금 있는 박물관. 거리면 null */
  museum(): MuseumId | null;
  roomId(): string | null;
  busy(): boolean;
  slotOf(id: string): Slot | null;
  /** 지금 박물관의 모든 자리. 관람 자리가 다른 유물의 받침 안에 잡히지 않게 피할 때 쓴다 */
  slots(): readonly Slot[];
  /** 그 방의 사각형. 관람 자리를 유물이 놓인 방 안에 둘 때 쓴다 */
  roomRect(roomId: string): Rect | null;
  /** 지금 박물관의 부딪는 것(벽·기둥·의자·받침). 관람 자리가 그 안에 잡히지 않게 피할 때 쓴다 */
  colliders(): readonly Box[];
  /** 불러온 모델의 실제 경계. 아직 불러오지 않았거나 실패했으면 null(그때는 자리 정보만으로 관람 자리를 잡는다) */
  bounds(id: string): ModelBounds | null;
  info(id: string): DocentInfo | null;
  camera(): { fov: number; aspect: number };
  position(): { x: number; y: number; z: number };
  yaw(): number;
  /** 지금 카메라의 위아래 각도(라디안, 위가 +). 다가가기를 이 각도에서 시작한다 */
  pitch(): number;
  walkTo(x: number, z: number): void;
  /** 걷기가 끝났는지(목표가 사라짐) */
  walking(): boolean;
  place(x: number, y: number, z: number, yaw: number, pitch: number): void;
  /** 화면을 덮고 그 자리로 옮긴다(층도 맞춘다) */
  jump(spot: ViewSpot): Promise<void>;
  /** seconds 동안 매 프레임 step(0..1)을 부른다. 반환값을 부르면 그 자리에서 멈춘다 */
  tween(seconds: number, step: (k: number) => void): { done: Promise<void>; stop(): void };
  openInspect(id: string): void;
  /** 살펴보기를 닫는다(닫혀 있으면 아무 일도 없다) */
  closeInspect(): void;
  inspecting(): boolean;
  /** 지금 살펴보는 유물. 살펴보기가 닫혀 있으면 null */
  inspected(): string | null;
  /** 해설 중 배경 음악을 줄인다 */
  duck(on: boolean): void;
  audible(): boolean;
  volume(): number;
  reducedMotion(): boolean;
  setButton(state: 'hidden' | 'off' | 'on' | 'paused'): void;
  /** 투어 중에는 "○○ 살펴보기" 안내와 조작 도움말을 숨긴다 */
  setQuiet(on: boolean): void;
  /** 처음 안내가 닫혔다(답했거나 박물관을 나감). 안내 중에 막아 둔 조작을 다시 계산할 자리 */
  inviteClosed(): void;
}

export interface Docent {
  root: HTMLElement;
  /** 박물관에 들어섰다(전환이 끝난 뒤). invite 가 true 이고 아직 안내한 적이 없으면 처음 안내를 띄운다 */
  entered(options: { invite: boolean }): void;
  /** 박물관에서 나갔거나 다른 박물관으로 갔다: 투어를 끝내고 버튼을 숨긴다 */
  left(): void;
  /** 상단 버튼: 꺼져 있으면 시작, 진행 중이면 멈춤, 멈춰 있으면 이어서 */
  press(): void;
  /** 관람객이 다른 일을 시작했다(메뉴·지도·전시 안내, 층·방 옮기기, 탭 가려짐): 투어를 멈춘다 */
  touched(): void;
  /**
   * 관람객이 스스로 움직였다(걷기·둘러보기·앉기·살펴보기 열기). 해설을 읽는 중이면 끊지 않고 이어 읽고,
   * 도슨트가 자리를 옮기는 중이면 투어를 멈춘다
   */
  moved(): void;
  /**
   * 스페이스바. 투어 중이면 true(기본 동작을 막아야 함). target 은 키를 받은 요소로,
   * 도슨트 버튼(상단 버튼, 도슨트 줄)이면 그 버튼이 스페이스바를 받도록 false 를 돌려준다
   */
  key(code: string, target?: EventTarget | null): boolean;
  /** 살펴보기가 열리거나 닫혔다(도슨트 줄을 숨기거나 다시 보인다) */
  refresh(): void;
  /** 소리 버튼이나 음량이 바뀌었다. 들리지 않게 됐으면 읽던 목소리만 멈추고 그 자막은 이어 간다 */
  soundChanged(): void;
  readonly inviteOpen: boolean;
  /** moving | speaking | paused */
  readonly active: boolean;
  readonly state: TourState | null;
  /** 디버그용 */
  start(): void;
  /** 디버그용 */
  next(): void;
  /** 디버그용 */
  prev(): void;
  /** 디버그용 */
  end(): void;
}

/** 이보다 멀면 걷지 않고 전환한다(m) */
export const WALK_LIMIT = 14;
/** 걷기 시작 뒤 이 시간 안에 못 가면 전환한다(초) */
export const WALK_TIMEOUT = 6;
/** 관람 자리에 이만큼 가까우면 도착(m) */
export const ARRIVE = 0.5;

/** 다가가기 길이(초) */
const APPROACH_SECONDS = 1.6;
/** 전환(busy)이 풀리기를 기다리는 한도(초) */
const BUSY_LIMIT = 3;
/** 이보다 높이가 다르면 다른 층으로 보고 걷지 않는다(m) */
const SAME_FLOOR = 0.5;
const FRAME_MS = 1000 / 60;
/** 경계 없이 잡은 정류장에서 모델이 불러와졌는지 보는 간격(ms) */
const REFIT_MS = 250;
/** 도슨트 줄 밖의 도슨트 버튼(상단 바, 좁은 화면의 전시 안내 칸) */
const DOCENT_BUTTONS = '.hud-docent, .hud-place-docent';
const NO_VOICE = t('이 기기에는 한국어 목소리가 없어 자막으로만 진행합니다.', 'This device has no English voice, so the tour runs with captions only.');

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const easeOut = (k: number) => 1 - (1 - k) ** 3;
/** 각도 차이를 -π..π 로(짧은 쪽으로 돈다) */
const shortest = (angle: number) => {
  const turn = angle % (Math.PI * 2);
  return turn > Math.PI ? turn - Math.PI * 2 : turn < -Math.PI ? turn + Math.PI * 2 : turn;
};
const isActive = (phase: TourPhase | undefined) => phase === 'moving' || phase === 'speaking' || phase === 'paused';
const isRunning = (phase: TourPhase | undefined) => phase === 'moving' || phase === 'speaking';

/** 끊을 수 있는 이동 한 번. cancel 이 오면 live 가 false 가 되고 over 가 풀린다 */
interface Job {
  live: boolean;
  over: Promise<void>;
  stop(): void;
}
const newJob = (): Job => {
  let release = () => {};
  const job: Job = {
    live: true,
    over: new Promise<void>((resolve) => (release = resolve)),
    stop: () => {
      job.live = false;
      release();
    },
  };
  return job;
};

export function createDocent(host: DocentHost, script: DocentScript, narrator?: Narrator): Docent {
  const prefs = loadDocentPrefs();
  const voice =
    narrator ?? createNarrator({ audible: () => host.audible(), volume: () => host.volume(), rate: () => prefs.rate });

  let tour: Tour | null = null;
  let job = newJob();
  /** 도슨트가 시킨 걷기(그 이동의 job). 멈출 때 이것만 지운다 */
  let walker: Job | null = null;
  let approach: { stop(): void } | null = null;
  /** 도슨트 자신의 jump 가 아직 끝나지 않았다(끊겨도 끝까지 간다) */
  let jumping = false;
  let voiceNoticed = false;
  /** 살펴보는 유물 하나의 해설만 읽는 투어. 코스 투어와 따로 두어, 끝나면 멈춰 둔 코스 투어로 돌아간다 */
  let solo: Tour | null = null;
  /** 이 정류장에서 관람객이 스스로 움직였다(모델이 불러와져도 다시 다가가지 않는다) */
  let roamed = false;
  const timers = new Set<ReturnType<typeof setTimeout>>();

  const sleep = (job: Job, ms: number) =>
    Promise.race([
      new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          timers.delete(timer);
          resolve();
        }, ms);
        timers.add(timer);
      }),
      job.over,
    ]);

  /**
   * 전환과 도슨트 자신의 jump 가 끝나기를 프레임마다 확인하며 기다린다. 끊기면 false.
   * 한도를 넘겨도 풀리지 않으면 정류장을 건너뛰지 않고 투어를 멈춘다(멈춤 띠에서 그 정류장부터 이어 볼 수 있다).
   */
  const settled = async (job: Job): Promise<boolean> => {
    const since = Date.now();
    while (host.busy() || jumping) {
      if (!job.live) return false;
      if (Date.now() - since > BUSY_LIMIT * 1000) {
        tour?.pause();
        return false;
      }
      await sleep(job, FRAME_MS);
    }
    return job.live;
  };

  /** 화면을 덮고 옮긴다. 끊겨도 jump 자체는 끝까지 가게 두고, 그 뒤로는 아무것도 잇지 않는다 */
  const jumpTo = async (job: Job, spot: ViewSpot): Promise<boolean> => {
    if (!(await settled(job))) return false;
    jumping = true;
    const done = (async () => host.jump(spot))().finally(() => {
      jumping = false;
    });
    done.catch(() => {}); // 끊긴 뒤에 실패하면 기다리는 쪽이 없다
    await Promise.race([done, job.over]);
    return job.live;
  };

  /** (x, z) 까지 걷는다. ARRIVE 안에 들면 true, 걷기가 끝났는데 멀거나 WALK_TIMEOUT 이 넘으면 false */
  const walk = async (job: Job, x: number, z: number): Promise<boolean> => {
    const since = Date.now();
    walker = job;
    host.walkTo(x, z);
    try {
      while (job.live) {
        const at = host.position();
        if (Math.hypot(x - at.x, z - at.z) < ARRIVE) return true;
        if (!host.walking() || Date.now() - since > WALK_TIMEOUT * 1000) return false;
        await sleep(job, FRAME_MS);
      }
      return false;
    } finally {
      if (walker === job) walker = null;
    }
  };

  /** 지금 자리·방향에서 관람 자리로 부드럽게 다가간다 */
  const closeIn = async (job: Job, spot: ViewSpot): Promise<boolean> => {
    // host 가 place 로 바뀌는 객체를 돌려줘도 출발점은 처음 자리로 둔다
    const at = { ...host.position() };
    const yaw = host.yaw();
    const turn = shortest(spot.yaw - yaw);
    const pitch = host.pitch();
    const tween = host.tween(APPROACH_SECONDS, (k) => {
      const e = easeOut(k);
      host.place(
        lerp(at.x, spot.x, e),
        lerp(at.y, spot.y, e),
        lerp(at.z, spot.z, e),
        yaw + turn * e,
        lerp(pitch, spot.pitch, e),
      );
    });
    approach = tween;
    try {
      await Promise.race([tween.done, job.over]);
    } finally {
      if (approach === tween) approach = null;
    }
    return job.live;
  };

  const move = async (id: string): Promise<boolean> => {
    const current = job;
    // 앞 정류장에서 다시 잡던 다가가기가 남아 있으면 멈춘다(이번 이동과 함께 자리를 옮기지 않게)
    approach?.stop();
    approach = null;
    roamed = false;
    // 그 유물을 살펴보는 중이면 옮기지 않고 그 자리에서 해설한다
    if (host.inspected() === id) return true;
    // 다른 것을 살펴보는 중이면 닫힐 때까지 기다린다(살펴보기 뒤에서 자리를 옮기지 않는다)
    if (host.inspecting()) {
      render();
      while (host.inspecting()) {
        if (!current.live) return false;
        await sleep(current, REFIT_MS);
      }
      if (!current.live) return false;
      render();
    }
    const slot = host.slotOf(id);
    if (!slot || !(await settled(current))) return false;
    const { fov, aspect } = host.camera();
    // 모델이 그사이 불러와졌을 수 있어 마지막으로 다가가기 직전에 한 번 더 잡는다(다가가기는 지금 자리에서 시작하므로 바뀌어도 된다)
    const area = { room: host.roomRect(slot.roomId), colliders: host.colliders() };
    const spotNow = () =>
      viewSpot(slot, fov, aspect, host.slots(), { bounds: host.bounds(id), cover: ui.cover(), ...area });
    const spot = spotNow();
    if (host.reducedMotion()) return jumpTo(current, spot);

    const [fx, fz] = spot.from;
    const at = host.position();
    const distance = Math.hypot(fx - at.x, fz - at.z);
    const walkable = slot.roomId === host.roomId() && distance <= WALK_LIMIT && Math.abs(spot.y - at.y) < SAME_FLOOR;
    const arrived = walkable && (distance < ARRIVE || (await walk(current, fx, fz)));
    if (!current.live) return false;
    if (!arrived && !(await jumpTo(current, { ...spot, x: fx, z: fz }))) return false;
    if (!(await closeIn(current, spotNow()))) return false;
    if (!host.bounds(id)) void refit(current, id, spotNow);
    return true;
  };

  /**
   * 모델이 아직 없어 자리 정보만으로 잡은 정류장: 그 정류장을 보는 동안 모델이 불러와지면 한 번만 다시 다가간다.
   * 관람객이 손을 대면(멈춤·건너뛰기) job 이 끊겨 그만두므로, 관람객이 움직이기 시작한 뒤에는 옮기지 않는다.
   * 새 자리도 같은 앞쪽 선 위에서 막힌 것 앞이라 그 사이를 곧게 옮겨도 무엇을 뚫지 않는다.
   */
  const refit = async (current: Job, id: string, spotNow: () => ViewSpot) => {
    const here = () => current.live && tour?.state.artifactId === id && isRunning(tour.state.phase);
    while (here() && !host.bounds(id)) await sleep(current, REFIT_MS);
    if (!here() || roamed || host.busy() || host.inspecting()) return;
    await closeIn(current, spotNow());
  };

  const driver: TourDriver = {
    move,
    speak(text) {
      const said = voice.speak(text);
      // 목소리 목록은 늦게 채워지는 브라우저가 있어, 실제로 읽을 때(speak 가 목록을 다시 읽은 뒤) 판단한다.
      if (!voiceNoticed && voice.missingVoice) {
        voiceNoticed = true;
        ui.notice(NO_VOICE);
      }
      return said;
    },
    wait: (seconds) => sleep(job, seconds * 1000),
    cancel() {
      job.stop();
      job = newJob();
      // 도슨트가 시킨 걷기만 지운다. host 는 관람객의 sit·walkTo 보다 먼저 touched() 를 불러야 그 목표를 지우지 않는다.
      if (walker && host.walking()) {
        const at = host.position();
        host.walkTo(at.x, at.z);
      }
      walker = null;
      approach?.stop();
      approach = null;
      voice.cancel();
      timers.forEach(clearTimeout);
      timers.clear();
    },
  };

  /** 지금 박물관 코스에서 그 유물의 정류장 */
  const stopOf = (id: string) => {
    const museum = host.museum();
    return (museum ? script[museum] : undefined)?.stops.find((stop) => stop.id === id) ?? null;
  };

  /** 지금 조작을 받는 투어: 유물 하나의 해설을 듣는 중이면 그것, 아니면 코스 투어 */
  const live = () => solo ?? tour;

  const render = () => {
    const inspected = host.inspected();
    const inspect = host.inspecting();
    const state = live()?.state ?? null;
    if (solo && state) {
      ui.render(state, host.info(state.artifactId ?? ''), prefs.rate, false, voice.voiced, { inspect, solo: true });
      return;
    }
    const paused = state?.phase === 'paused';
    if (inspect && !paused && !isRunning(state?.phase)) {
      // 코스 투어가 꺼져 있다: 살펴보는 유물에 해설이 있으면 들을 수 있게 한다
      ui.render(null, null, prefs.rate, false, voice.voiced, { inspect, offer: !!inspected && !!stopOf(inspected) });
      return;
    }
    // 정류장의 해설이 끝나고 살펴보기가 닫히기를 기다리는 중: 살펴보는 유물에 해설이 있으면 그것을 들을 수 있게 한다
    const waiting = inspect && state?.phase === 'moving';
    // 살펴보는 중에 멈췄으면 멈춤 띠를 그대로 보여 이어 볼 수 있게 한다(띠가 없으면 투어가 끝난 것처럼 보인다).
    // 멈춘 정류장이 아닌 다른 유물을 살펴보고 있으면 그 유물의 해설도 들을 수 있게 한다
    const offer =
      !!inspected && !!stopOf(inspected) && (waiting || (inspect && paused && inspected !== state?.artifactId));
    const other = inspect && state?.phase === 'speaking' && !!state.artifactId && inspected !== state.artifactId;
    const info = state?.artifactId ? host.info(state.artifactId) : null;
    ui.render(state, info, prefs.rate, false, voice.voiced, { inspect, waiting, offer, other });
  };

  /** 목소리로 읽을 때만 음악을 줄인다(자막으로만 진행하면 줄일 까닭이 없다) */
  const duck = (state: TourState | null = live()?.state ?? null) =>
    host.duck(state?.phase === 'speaking' && voice.voiced);

  const changed = (state: TourState) => {
    const active = isActive(state.phase);
    host.setButton(state.phase === 'paused' ? 'paused' : active ? 'on' : 'off');
    // 멈춘 동안에는 관람객이 스스로 둘러보므로 평소의 안내를 다시 보인다.
    host.setQuiet(isRunning(state.phase));
    duck();
    render();
  };

  /** 유물 하나의 해설을 화면에 알리지 않고 끝낸다 */
  const dropSolo = () => {
    const old = solo;
    solo = null;
    old?.end();
  };

  /** 지금 투어를 화면에 알리지 않고 끝낸다(그 뒤의 정리는 부른 쪽이 한다) */
  const drop = () => {
    dropSolo();
    const old = tour;
    tour = null;
    old?.end();
  };

  /**
   * 살펴보는 유물의 해설만 읽는다. 코스 투어가 해설을 읽는 중이면 그 해설이 이어지므로 시작하지 않고,
   * 살펴보기가 닫히기를 기다리는 중이면 코스 투어를 멈춰 두고 읽는다(닫은 뒤 멈춤 띠에서 이어 볼 수 있다)
   */
  const listen = () => {
    const id = host.inspected();
    const stop = id ? stopOf(id) : null;
    if (!stop || tour?.state.phase === 'speaking') return;
    if (tour?.state.phase === 'moving') tour.pause();
    dropSolo();
    const next: Tour = createTour({ intro: [], stops: [stop], outro: [] }, driver, (state) => {
      if (solo !== next) return;
      if (state.phase === 'done') solo = null;
      duck();
      render();
    });
    solo = next;
    next.start();
  };

  /**
   * 멈춘 코스 투어를 이어 간다. 멈춘 정류장이 아닌 다른 유물을 살펴보는 중이면 살펴보기를 닫고 대본 순서대로 이어 간다
   * (열어 둔 채로는 도슨트가 자리를 옮길 수 없어, 이어 보기를 눌러도 기다리기만 하게 된다)
   */
  const resumeTour = () => {
    if (tour?.state.phase !== 'paused') return;
    dropSolo();
    if (host.inspecting() && host.inspected() !== tour.state.artifactId) host.closeInspect();
    tour.resume();
  };

  const begin = () => {
    // 살펴보기 중에는 자리를 옮길 수 없어 코스 투어를 시작하지 않는다
    if (host.inspecting()) return;
    const museum = host.museum();
    const course = museum ? script[museum] : undefined;
    if (!course) return;
    drop();
    const next: Tour = createTour(course, driver, (state) => {
      if (tour === next) changed(state);
    });
    tour = next;
    next.start();
  };

  const saveInvited = () => {
    prefs.invited = true;
    saveDocentPrefs(prefs);
  };
  const closeInvite = () => {
    ui.hideInvite();
    host.inviteClosed();
  };

  const ui = createDocentUi({
    onJoin() {
      saveInvited();
      closeInvite();
      begin();
    },
    onSolo() {
      saveInvited();
      closeInvite();
    },
    onToggle() {
      if (!solo && tour?.state.phase === 'paused') resumeTour();
      else live()?.toggle();
    },
    onPrev: () => tour?.prev(),
    onNext: () => tour?.next(),
    onRate() {
      prefs.rate = nextRate(prefs.rate);
      saveDocentPrefs(prefs);
      // 읽던 문장도 새 속도로 이어 읽는다
      voice.retune();
      render();
    },
    onInspect() {
      // 해설은 끊지 않고 살펴보기만 연다
      const id = tour?.state.artifactId;
      if (id) host.openInspect(id);
    },
    onListen: () => listen(),
    onEnd: () => live()?.end(),
    onSource: () => live()?.pause(),
  });

  return {
    root: ui.root,
    entered({ invite }) {
      drop();
      host.setButton('off');
      host.setQuiet(false);
      host.duck(false);
      render();
      const museum = host.museum();
      const course = museum ? script[museum] : undefined;
      if (invite && !prefs.invited && course && course.stops.length > 0) {
        ui.showInvite(course.stops.length, courseMinutes(course));
      }
    },
    left() {
      drop();
      if (ui.inviteOpen) closeInvite();
      host.setButton('hidden');
      host.setQuiet(false);
      host.duck(false);
      render();
    },
    press() {
      if (ui.inviteOpen) return;
      // 코스 투어를 다시 움직이면 유물 하나의 해설은 끝낸다(두 해설이 겹쳐 읽히지 않게)
      dropSolo();
      const phase = tour?.state.phase;
      if (isRunning(phase)) tour?.pause();
      else if (phase === 'paused') resumeTour();
      else begin();
    },
    touched() {
      const now = live();
      if (isRunning(now?.state.phase)) now?.pause();
    },
    moved() {
      const phase = tour?.state.phase;
      if (phase === 'moving') tour?.pause();
      else if (phase === 'speaking') {
        // 해설은 이어 읽고, 자리를 다시 잡던 다가가기만 그만둔다
        roamed = true;
        approach?.stop();
        approach = null;
      }
    },
    key(code, target) {
      if (code !== 'Space' || !tour || !isActive(tour.state.phase)) return false;
      // 초점이 도슨트 버튼(상단 버튼과 도슨트 줄)에 있으면 그 버튼이 스페이스바를 받는다.
      // keydown 에서 바꾸면 keyup 의 click 이 한 번 더 바꾸는 브라우저가 있어서다. 다른 버튼은 keydown 을 막으면 click 이 없다.
      const docentButton = target instanceof Element && (ui.root.contains(target) || !!target.closest(DOCENT_BUTTONS));
      if (docentButton) return false;
      if (tour.state.phase === 'paused') resumeTour();
      else tour.toggle();
      return true;
    },
    refresh() {
      // 살펴보기가 닫혔거나 다른 유물로 바뀌면 그 유물의 해설을 끝낸다
      if (solo && host.inspected() !== solo.state.artifactId) dropSolo();
      duck();
      render();
    },
    soundChanged() {
      if (!host.audible()) voice.silence();
      if (!live()) return;
      duck();
      render();
    },
    get inviteOpen() {
      return ui.inviteOpen;
    },
    get active() {
      return isActive(tour?.state.phase);
    },
    get state() {
      return tour?.state ?? null;
    },
    start: () => begin(),
    next: () => tour?.next(),
    prev: () => tour?.prev(),
    end: () => tour?.end(),
  };
}
