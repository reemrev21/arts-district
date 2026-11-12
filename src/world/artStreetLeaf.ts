// 잎은 앞면과 뒷면의 빛깔이 다르다. 뒷면은 더 옅고 잿빛이 돌며, 해를 등지면 빛이 비쳐 조금 밝아 보인다.
// 잎은 한 장짜리 면이라 앞뒤가 같은 재질이므로, 셰이더에서 뒷면일 때만 빛깔을 바꾼다.

const ANCHOR = '#include <color_fragment>';
const MARK = '// leaf-back';
const BACK = `${MARK}
if (!gl_FrontFacing) {
  float grey = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(grey * 1.05, grey * 1.08, grey * 0.92), 0.4) * 1.22;
}`;

/** 조각 셰이더에서 색을 정한 바로 뒤에 잎 뒷면의 빛깔을 넣는다. */
export function withLeafBack(fragment: string): string {
  if (fragment.includes(MARK)) return fragment;
  if (!fragment.includes(ANCHOR)) throw new Error(`잎 뒷면의 빛깔을 끼울 자리(${ANCHOR})가 셰이더에 없습니다.`);
  return fragment.replace(ANCHOR, `${ANCHOR}\n${BACK}`);
}
