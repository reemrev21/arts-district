// 언어 고르기 버튼 묶음: 시작 화면과 출처 페이지에 둔다(거리 안에서는 상단 바의 언어 버튼과 메뉴 설정의 고르기 상자를 쓴다).
import { LANGS, LANG_CODES, LANG_NAMES, LANG_SWITCH_LABEL, lang, switchLang } from '../i18n/lang';

/**
 * 지금 언어는 누를 수 없게 두고, 다른 언어를 누르면 선택을 저장하고 다시 연다.
 * short 이면 짧은 표기(EN / KR)로 적고, 언어 이름은 낭독기와 가리켰을 때의 글로 남긴다.
 */
export function languageSwitch(className: string, options: { short?: boolean } = {}): HTMLElement {
  const nav = document.createElement('nav');
  nav.className = `lang-switch ${className}${options.short ? ' is-short' : ''}`;
  nav.setAttribute('aria-label', LANG_SWITCH_LABEL);
  for (const one of LANGS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = options.short ? LANG_CODES[one] : LANG_NAMES[one];
    if (options.short) {
      button.setAttribute('aria-label', LANG_NAMES[one]);
      button.title = LANG_NAMES[one];
    }
    button.lang = one;
    if (one === lang) {
      button.setAttribute('aria-current', 'true');
      button.disabled = true;
    } else {
      button.addEventListener('click', () => switchLang(one));
    }
    nav.append(button);
  }
  return nav;
}
