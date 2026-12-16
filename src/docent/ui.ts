// 도슨트 화면: 처음 안내, 자막과 조작 줄, 멈춤 띠. 스타일은 docent.css.
import './docent.css';
import type { ExhibitInfo } from '../data/catalog';
import { EXTERNAL_REL, externalUrl } from '../data/links';
import { lang, t } from '../i18n/lang';
import { CREDITS_URL } from '../ui/credits';
import { PACING } from './script';
import type { Rate } from './store';
import type { TourState } from './tour';

/** 도슨트 줄에 보이는 것: 이름과 출처 표시·원본 링크. 유물과 그림이 함께 쓴다. */
export type DocentInfo = Pick<ExhibitInfo, 'titleLocal' | 'title' | 'attribution' | 'sourceUrl'>;

export const UNOFFICIAL_NOTE = t(
  '도슨트 해설은 각 유물의 출처 설명을 이 사이트가 간추려 고쳐 쓴 것이며, 소장 기관의 공식 해설이 아닙니다.',
  "The docent commentary is this site's own summary and rewording of each artifact's source description; it is not the official commentary of the holding institution.",
);
/** 도슨트 줄의 출처 옆에 늘 붙는 짧은 표시. 누르면 출처와 라이선스 페이지가 열리고, 전체 문장은 title 에 있다 */
export const UNOFFICIAL_LABEL = t('이 사이트가 간추린 해설 · 소장 기관의 공식 해설 아님', 'Summarized by this site · Not the official commentary of the holding institution');

export interface DocentUi {
  root: HTMLElement;
  /** 처음 한 번의 안내 */
  showInvite(count: number, minutes: number): void;
  hideInvite(): void;
  readonly inviteOpen: boolean;
  /**
   * 투어 상태를 그린다. null 이거나 idle/done 이면 숨긴다. hidden 이 true 면 통째로 숨긴다.
   * voiced 가 true 면(목소리로 읽는 중) 자막을 화면 낭독기에 다시 알리지 않는다.
   * mode 는 살펴보기 중의 자리와 모양, 유물 하나의 해설, 듣기 버튼을 정한다
   */
  render(state: TourState | null, info: DocentInfo | null, rate: Rate, hidden?: boolean, voiced?: boolean, mode?: DocentMode): void;
  /** 자막 위에 잠깐 보이는 알림(목소리 없음 등). 4초 뒤 사라진다 */
  notice(text: string): void;
  /** 화면 아래쪽에서 도슨트 줄이 덮는 몫(0..1). 줄이 숨어 있으면 마지막으로 잰 값, 잰 적이 없으면 0 */
  cover(): number;
}

/** 도슨트 줄이 놓이는 자리와 모양 */
export interface DocentMode {
  /** 살펴보기가 열려 있다: 줄을 모델 위쪽에 작게 두고, 자리를 옮기는 버튼(이전·다음·살펴보기)을 뺀다 */
  inspect?: boolean;
  /** 유물 하나의 해설만 듣는 중: 몇 번째인지와 진행 띠를 뺀다 */
  solo?: boolean;
  /** 살펴보는 유물의 해설을 들을 수 있다: 줄이 숨어 있을 때 "도슨트 해설 듣기" 버튼을 보인다 */
  offer?: boolean;
  /** 정류장의 해설이 끝났고 살펴보기가 닫히기를 기다리는 중: 줄 대신 작은 띠로 알린다(offer 면 띠에 듣기 버튼을 둔다) */
  waiting?: boolean;
  /** 해설하는 유물이 아닌 다른 유물을 살펴보는 중: 누구의 해설인지 이름을 보인다 */
  other?: boolean;
}

export const WAITING_NOTE = t('도슨트가 기다리고 있습니다 · 살펴보기를 닫으면 다음 유물로 안내합니다', 'The docent is waiting · Close Inspect to go on to the next item');
/** 다른 유물을 살펴보는 동안 해설하는 유물 이름 뒤에 붙이는 말 */
export const NARRATING = t('해설 중', '(now narrating)');
const NOTICE_MS = 4000;
/** 자막이 빈 동안(이동 중) 줄 높이를 잴 때 잠깐 넣는 가장 긴 문장 길이의 글. 좁은 화면에서는 자막 칸이 글만큼 자란다 */
const MAX_LINE = PACING[lang].maxLine;
const SAMPLE_LINE = t('가나다라마 ', 'abcde ').repeat(Math.ceil(MAX_LINE / 6)).slice(0, MAX_LINE);

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  if (tag === 'button') (node as HTMLButtonElement).type = 'button';
  return node;
};

const svg = (body: string) =>
  `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ICONS = {
  prev: svg('<path d="M12 4.5 6.5 10l5.5 5.5"/>'),
  next: svg('<path d="M8 4.5 13.5 10 8 15.5"/>'),
  pause: svg('<path d="M7 4.5v11M13 4.5v11"/>'),
};

export function createDocentUi(handlers: {
  onJoin(): void;
  onSolo(): void;
  onToggle(): void;
  onPrev(): void;
  onNext(): void;
  onRate(): void;
  onInspect(): void;
  /** 살펴보는 유물의 해설 듣기 */
  onListen(): void;
  onEnd(): void;
  /** 출처 링크를 눌렀다(투어를 멈춰야 한다) */
  onSource(): void;
}): DocentUi {
  const root = el('div', 'docent');

  /** 버튼을 만든다. 누른 뒤 초점을 내려놓아 스페이스바가 버튼을 다시 누르지 않게 한다 */
  const button = (className: string, label: string, onClick: () => void, html = false) => {
    const node = el('button', className);
    if (html) node.innerHTML = label; // 이 파일에 적어 둔 그림뿐이다.
    else node.textContent = label;
    node.addEventListener('click', () => {
      onClick();
      node.blur();
    });
    return node;
  };

  // 처음 안내
  const invite = el('div', 'docent-invite');
  invite.setAttribute('role', 'dialog');
  invite.setAttribute('aria-modal', 'true');
  invite.setAttribute('aria-labelledby', 'docent-invite-title');
  invite.hidden = true;
  const inviteCard = el('div', 'docent-invite-card');
  const inviteTitle = el('h2', 'docent-invite-title', t('도슨트와 함께 둘러볼까요?', 'Take a tour with the docent?'));
  inviteTitle.id = 'docent-invite-title';
  const inviteBody = el('p', 'docent-invite-body');
  const join = button('docent-join primary', t('함께 보기', 'Join the tour'), () => handlers.onJoin());
  const solo = button('docent-solo', t('혼자 보기', 'Explore on my own'), () => handlers.onSolo());
  const inviteActions = el('div', 'docent-invite-actions');
  inviteActions.append(join, solo);
  inviteCard.append(el('p', 'docent-invite-kicker', 'DOCENT'), inviteTitle, inviteBody, inviteActions, el('p', 'docent-note', UNOFFICIAL_NOTE));
  invite.append(inviteCard);
  let inviteOpen = false;
  /** 안내를 열기 전에 초점이 있던 곳. 닫을 때 돌려놓는다 */
  let opener: HTMLElement | null = null;
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Tab') {
      // 안내가 떠 있는 동안 Tab 이 안내 밖으로 나가지 않게 한다. 뒤 배경을 눌러 초점이 body 로 갔어도 안으로 돌아온다
      const items = [join, solo];
      const at = items.indexOf(document.activeElement as HTMLButtonElement);
      const last = items.length - 1;
      const next = at < 0 ? items[event.shiftKey ? last : 0] : items[(at + (event.shiftKey ? last : 1)) % items.length];
      event.preventDefault();
      next.focus();
      return;
    }
    if (event.key !== 'Escape') return;
    event.preventDefault();
    // 메뉴 같은 다른 Esc 처리가 같이 움직이지 않게 한다
    event.stopPropagation();
    handlers.onSolo();
  };

  // 도슨트 줄
  const bar = el('div', 'docent-bar');
  bar.hidden = true;
  const notice = el('p', 'docent-notice');
  notice.setAttribute('role', 'status');
  notice.hidden = true;
  const caption = el('p', 'docent-caption');
  caption.setAttribute('aria-live', 'polite');
  const meta = el('div', 'docent-meta');
  const nameLine = el('p', 'docent-title');
  const name = el('span', 'docent-name');
  const sourceSlot = el('span', 'docent-source-slot');
  // 출처 옆의 비공식 표시: 해설을 이 사이트가 간추렸고 소장 기관의 공식 해설이 아님을 늘 보인다
  const unofficial = el('a', 'docent-unofficial', UNOFFICIAL_LABEL);
  unofficial.href = CREDITS_URL;
  unofficial.target = '_blank';
  unofficial.rel = 'noopener';
  unofficial.title = UNOFFICIAL_NOTE;
  unofficial.addEventListener('click', () => handlers.onSource());
  sourceSlot.append(unofficial);
  const count = el('span', 'docent-count');
  const progress = el('div', 'docent-progress');
  progress.setAttribute('aria-hidden', 'true');
  const progressFill = el('span');
  progress.append(progressFill);
  nameLine.append(name);
  meta.append(nameLine, sourceSlot, count);
  const controls = el('div', 'docent-controls');
  const prev = button('docent-btn docent-prev', ICONS.prev + t('<span>이전</span>', '<span>Back</span>'), () => handlers.onPrev(), true);
  const toggle = button('docent-btn docent-toggle', ICONS.pause + t('<span>멈춤</span>', '<span>Pause</span>'), () => handlers.onToggle(), true);
  const next = button('docent-btn docent-next', t('<span>다음</span>', '<span>Next</span>') + ICONS.next, () => handlers.onNext(), true);
  const rateButton = button('docent-btn docent-rate', '1×', () => handlers.onRate());
  rateButton.setAttribute('aria-label', t('말하기 속도 바꾸기', 'Change speaking speed'));
  const inspect = button('docent-btn docent-inspect', t('살펴보기', 'Inspect'), () => handlers.onInspect());
  const end = button('docent-btn docent-end', t('끝내기', 'End'), () => handlers.onEnd());
  prev.setAttribute('aria-label', t('이전', 'Back'));
  toggle.setAttribute('aria-label', t('멈춤', 'Pause'));
  next.setAttribute('aria-label', t('다음', 'Next'));
  controls.append(prev, toggle, next, rateButton, inspect, end);
  bar.append(notice, caption, meta, progress, controls);

  // 멈춤 띠
  const chip = el('div', 'docent-chip');
  chip.hidden = true;
  const chipText = el('span', 'docent-chip-text');
  const resume = button('docent-resume', t('이어서 보기', 'Resume tour'), () => handlers.onToggle());
  const chipEnd = button('docent-chip-end', t('끝내기', 'End'), () => handlers.onEnd());
  // 기다리는 동안 살펴보는 유물의 해설로 넘어가는 버튼
  const chipListen = button('docent-resume docent-chip-listen', t('이 유물 해설 듣기', 'Hear about this item'), () => handlers.onListen());
  chipListen.hidden = true;
  chip.append(chipText, resume, chipListen, chipEnd);

  // 살펴보는 유물의 해설 듣기
  const offer = button('docent-offer', t('도슨트 해설 듣기', 'Hear the docent'), () => handlers.onListen());
  offer.hidden = true;

  root.append(invite, bar, chip, offer);

  let noticeTimer = 0;
  /** 마지막으로 잰, 도슨트 줄이 덮는 화면 몫 */
  let covered = 0;
  let source: HTMLElement | null = null;
  let original: HTMLElement | null = null;

  return {
    root,
    get inviteOpen() {
      return inviteOpen;
    },
    showInvite(total, minutes) {
      inviteBody.textContent = t(
        `유물 ${total}점을 차례로 찾아가 소리와 자막으로 설명해 드립니다. 약 ${minutes}분이 걸리고, 언제든 멈추고 직접 둘러볼 수 있습니다.`,
        `The docent visits ${total} items in turn and explains each with voice and captions. It takes about ${minutes} min, and you can pause and explore on your own at any time.`,
      );
      invite.hidden = false;
      if (!inviteOpen) {
        window.addEventListener('keydown', onKey, true);
        const active = document.activeElement;
        opener = active instanceof HTMLElement && active !== document.body ? active : null;
      }
      inviteOpen = true;
      join.focus();
    },
    hideInvite() {
      invite.hidden = true;
      window.removeEventListener('keydown', onKey, true);
      const wasOpen = inviteOpen;
      inviteOpen = false;
      // 안내 안의 버튼에 남은 초점을 열기 전 자리로 돌려놓는다(그 자리가 사라졌으면 내려놓기만 한다)
      if (wasOpen && invite.contains(document.activeElement)) {
        if (opener?.isConnected) opener.focus();
        else (document.activeElement as HTMLElement).blur();
      }
      opener = null;
    },
    render(state, info, rate, hidden = false, voiced = false, mode = {}) {
      const phase = state?.phase;
      const shown = !hidden && !!state && (phase === 'moving' || phase === 'speaking' || phase === 'paused');
      const waiting = shown && phase !== 'paused' && !!mode.waiting;
      bar.hidden = !(shown && phase !== 'paused' && !waiting);
      chip.hidden = !(shown && (phase === 'paused' || waiting));
      offer.hidden = hidden || shown || !mode.offer;
      notice.hidden = notice.hidden || !shown;
      root.classList.toggle('is-inspect', !!mode.inspect);
      root.classList.toggle('is-solo', !!mode.solo);
      root.classList.toggle('is-other', !!mode.other);
      chip.classList.toggle('is-waiting', waiting);
      if (!shown || !state) return;

      resume.hidden = waiting;
      chipListen.hidden = !((waiting || phase === 'paused') && mode.offer && !mode.solo);
      if (waiting) {
        // 좁은 화면에서는 가운뎃점 대신 줄을 바꿔 두 줄로 보인다
        const [head, tail] = WAITING_NOTE.split(' · ');
        chipText.replaceChildren(el('span', '', head), el('span', 'docent-chip-dot', ' · '), el('span', 'docent-chip-tail', tail));
        return;
      }

      const total = `${state.stopNumber} / ${state.stopCount}`;
      if (phase === 'paused') {
        chipText.textContent = mode.solo ? t('해설을 멈췄습니다', 'Commentary paused') : t(`도슨트가 기다리고 있습니다 · ${total}`, `The docent is waiting · ${total}`);
        resume.textContent = mode.solo ? t('이어서 듣기', 'Resume listening') : t('이어서 보기', 'Resume tour');
        return;
      }

      const exhibit = state.artifactId && info ? info : null;
      // 목소리로 읽는 중이면 낭독기가 같은 말을 겹쳐 읽지 않게 한다
      caption.setAttribute('aria-live', voiced ? 'off' : 'polite');
      caption.textContent = state.text;
      prev.hidden = next.hidden = !!mode.inspect;
      count.hidden = progress.hidden = !!mode.solo;
      name.textContent = exhibit ? (mode.other ? `${exhibit.titleLocal} ${NARRATING}` : exhibit.titleLocal) : t('도슨트', 'Docent');
      original?.remove();
      original = null;
      if (exhibit && exhibit.title !== exhibit.titleLocal) {
        original = el('span', 'docent-original', exhibit.title);
        nameLine.append(original);
      }
      source?.remove();
      source = null;
      if (exhibit) {
        // 주소가 http(s) 가 아니면 링크로 만들지 않고 출처 문구만 보인다
        const href = externalUrl(exhibit.sourceUrl);
        if (href) {
          const anchor = el('a', 'docent-source', exhibit.attribution);
          anchor.href = href;
          anchor.target = '_blank';
          anchor.rel = EXTERNAL_REL;
          anchor.addEventListener('click', () => handlers.onSource());
          source = anchor;
        } else source = el('span', 'docent-source', exhibit.attribution);
        sourceSlot.prepend(source);
      }
      if (exhibit && !mode.inspect) controls.insertBefore(inspect, end);
      else inspect.remove();
      count.textContent = total;
      progressFill.style.width = `${state.stopCount > 0 ? Math.round((state.stopNumber / state.stopCount) * 100) : 0}%`;
      rateButton.textContent = `${rate}×`;
    },
    notice(text) {
      notice.textContent = text;
      notice.hidden = false;
      window.clearTimeout(noticeTimer);
      noticeTimer = window.setTimeout(() => {
        notice.hidden = true;
      }, NOTICE_MS);
    },
    cover() {
      const height = window.innerHeight;
      // 살펴보기 중에는 줄이 위쪽에 있어 재지 않는다
      if (!bar.hidden && height > 0 && !root.classList.contains('is-inspect')) {
        // 이동 중에는 자막이 비어 있다. 좁은 화면에서는 자막 칸이 글만큼 자라므로, 곧 찰 자막만큼 채워 잰다
        const empty = caption.textContent === '';
        if (empty) caption.textContent = SAMPLE_LINE;
        const top = bar.getBoundingClientRect().top;
        if (empty) caption.textContent = '';
        if (top > 0 && top < height) covered = (height - top) / height;
      }
      return covered;
    },
  };
}
