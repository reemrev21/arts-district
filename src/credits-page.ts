// 출처와 라이선스 페이지(/credits/). 3D 화면 없이 열리므로 WebGL 이 없어도 볼 수 있다.
import street from '../data/street-sources.json';
import { catalog } from './data/catalog';
import { paintingCatalog } from './data/paintingCatalog';
import './style.css';
import { renderCreditsPage } from './ui/credits';
import { applyPageTheme, loadTheme } from './ui/theme';
import { applyDocumentLang, lang } from './i18n/lang';
import { SITE_NAME } from './site';
import { CREDITS_TITLE } from './ui/credits';

applyPageTheme(loadTheme());
applyDocumentLang(
  lang === 'en'
    ? {
        title: `${CREDITS_TITLE} · ${SITE_NAME}`,
        description:
          `Sources and licenses of the 3D artifacts shown in ${SITE_NAME}. This site is an unofficial virtual museum and is not an official service of the Smithsonian Institution or the Korea Heritage Service.`,
      }
    : undefined,
);
document.body.append(renderCreditsPage(catalog, street.sources, paintingCatalog));
