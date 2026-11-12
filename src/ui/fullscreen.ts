// 전체 화면: 브라우저의 주소창과 탭을 걷어 내고 화면 전체에 박물관만 보이게 한다 (동영상의 전체 화면과 같다).
// 예전 Safari 는 webkit 이 붙은 이름만 알아서 둘 다 본다. iPhone 처럼 페이지 전체 화면을 못 쓰는 곳에서는 supported 가 false 다.

type FsDocument = Document & {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type FsElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

export interface Fullscreen {
  /** 이 브라우저에서 전체 화면을 쓸 수 있는지 */
  readonly supported: boolean;
  readonly active: boolean;
  toggle(): void;
}

/** onChange 는 전체 화면이 켜지거나 꺼질 때마다 불린다 (버튼, F 키, Esc, 브라우저 메뉴 어느 쪽으로 바뀌어도). */
export function createFullscreen(onChange: (active: boolean) => void, doc: Document = document): Fullscreen {
  const page = doc as FsDocument;
  const root = doc.documentElement as FsElement;
  // 타입에는 늘 있다고 적혀 있지만, 전체 화면을 모르는 브라우저에는 없다.
  const request: (() => Promise<void> | void) | undefined = (root as Partial<FsElement>).requestFullscreen ?? root.webkitRequestFullscreen;
  const exit: (() => Promise<void> | void) | undefined = (page as Partial<FsDocument>).exitFullscreen ?? page.webkitExitFullscreen;
  const supported = Boolean(request && exit && (page.fullscreenEnabled ?? page.webkitFullscreenEnabled ?? true));
  const active = () => Boolean(page.fullscreenElement ?? page.webkitFullscreenElement);
  if (supported) {
    const changed = () => onChange(active());
    doc.addEventListener('fullscreenchange', changed);
    doc.addEventListener('webkitfullscreenchange', changed);
  }
  return {
    supported,
    get active() {
      return active();
    },
    toggle() {
      if (!supported) return;
      // 브라우저가 거절할 수 있다(사용자 동작 없이 부른 경우 등). 그때는 그대로 둔다.
      try {
        const done = active() ? exit!.call(page) : request!.call(root);
        if (done) done.catch(() => {});
      } catch {
        /* 그대로 둔다 */
      }
    },
  };
}

/** 전체 화면 단축키(F)인지. 글자를 입력하는 칸에서 누른 것과 다른 키를 함께 누른 것은 아니다. */
export function isFullscreenKey(event: Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'repeat' | 'target'>): boolean {
  if (event.code !== 'KeyF' || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return false;
  const target = event.target as Element | null;
  return !target?.closest?.('input, select, textarea, [contenteditable]');
}
