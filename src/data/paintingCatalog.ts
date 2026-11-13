// 실제 그림 목록. 첫 화면 묶음에 들어가지 않도록, 예술의 거리나 출처 페이지에서만 끌어온다.
import paintingsJson from '../../data/paintings.json';
import translationsJson from '../../data/translations.ko.json';
import { buildPaintingCatalog, type Painting, type PaintingInfo } from './paintings';

export const paintingCatalog: PaintingInfo[] = buildPaintingCatalog(paintingsJson as unknown as Painting[], translationsJson);
