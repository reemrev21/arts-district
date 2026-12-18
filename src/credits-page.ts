// 출처와 라이선스 페이지(/credits/). 3D 화면 없이 열리므로 WebGL 이 없어도 볼 수 있다.
import street from '../data/street-sources.json';
import { startAnalytics } from './analytics';
import { catalog } from './data/catalog';
import { paintingCatalog } from './data/paintingCatalog';
import './style.css';
import { renderCreditsPage } from './ui/credits';
import { applyPageTheme, loadTheme } from './ui/theme';
import { applyDocumentLang, lang } from './i18n/lang';
import { SITE_NAME } from './site';
import { CREDITS_TITLE } from './ui/credits';

startAnalytics();
applyPageTheme(loadTheme());
// credits/index.html 에는 기본 언어(영어)로 적혀 있다.
applyDocumentLang(
  lang === 'ko'
    ? {
        title: `${CREDITS_TITLE} · ${SITE_NAME}`,
        description:
          `${SITE_NAME} 에 전시된 3D 유물의 출처와 라이선스 목록입니다. 이 사이트는 비공식 가상 박물관이며, 스미스소니언 협회나 국가유산청의 공식 서비스가 아닙니다.`,
      }
    : undefined,
);
document.body.append(renderCreditsPage(catalog, street.sources, paintingCatalog));
