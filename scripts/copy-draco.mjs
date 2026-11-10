// three.js 에 포함된 Draco 디코더를 public/draco 로 복사한다.
import { cpSync, existsSync, mkdirSync } from 'node:fs';
const src = new URL('../node_modules/three/examples/jsm/libs/draco/gltf/', import.meta.url);
const dst = new URL('../public/draco/', import.meta.url);
if (existsSync(src)) {
  mkdirSync(dst, { recursive: true });
  cpSync(src, dst, { recursive: true });
}
