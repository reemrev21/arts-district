// 출처와 라이선스 페이지(/credits/). 3D 화면 없이 열리므로 WebGL 이 없어도 볼 수 있다.
import street from '../data/street-sources.json';
import { catalog } from './data/catalog';
import { paintingCatalog } from './data/paintingCatalog';
import './style.css';
import { renderCreditsPage } from './ui/credits';
import { applyPageTheme, loadTheme } from './ui/theme';

applyPageTheme(loadTheme());
document.body.append(renderCreditsPage(catalog, street.sources, paintingCatalog));
