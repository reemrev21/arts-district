// 대화상자가 떠 있는 동안 Tab 이 그 밖(가려진 안내 바 등)으로 나가지 않게 하고, 닫을 때 초점을 열기 전 자리로 돌려놓는다.

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/** 그 안에서 Tab 으로 갈 수 있는 것들. 숨긴 것(hidden 속성 아래)은 뺀다 */
export function focusables(containers: Iterable<Element>): HTMLElement[] {
  const found: HTMLElement[] = [];
  for (const container of containers) {
    if (container.closest('[hidden]')) continue;
    for (const one of container.querySelectorAll<HTMLElement>(FOCUSABLE)) {
      // tabindex="-1" 인 버튼(고르지 않은 탭)은 Tab 으로 가지 않는다.
      if (one.tabIndex >= 0 && !one.closest('[hidden]')) found.push(one);
    }
  }
  return found;
}

/**
 * Tab 을 containers 안에서만 돌린다. 끝에서 Tab 은 처음으로, 처음에서 Shift+Tab 은 끝으로 간다.
 * 초점이 밖에 있으면(뒤 배경을 눌렀을 때) 안으로 데려온다. 처리했으면 true.
 * containers 가 문서에서 떨어져 있어도(사이에 가려진 버튼이 있어도) 건너뛰도록, 다음 자리를 늘 여기서 정한다.
 */
export function trapTab(event: KeyboardEvent, containers: Iterable<Element>): boolean {
  if (event.key !== 'Tab' || event.ctrlKey || event.metaKey || event.altKey) return false;
  const items = focusables(containers);
  if (!items.length) return false;
  const at = items.indexOf(document.activeElement as HTMLElement);
  const last = items.length - 1;
  const next = at < 0 ? items[event.shiftKey ? last : 0] : items[(at + (event.shiftKey ? last : 1)) % items.length];
  event.preventDefault();
  next.focus();
  return true;
}

/** 지금 초점이 있는 곳을 기억해 두었다가 돌려놓는 함수를 준다. 그 사이에 사라졌거나 숨겨졌으면 두지 않는다 */
export function rememberFocus(): () => void {
  const opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
  return () => {
    if (opener?.isConnected && !opener.closest('[hidden]')) opener.focus();
  };
}
