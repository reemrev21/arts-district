import { describe, expect, it } from 'vitest';
import { withLeafBack } from './artStreetLeaf';

describe('잎 뒷면의 빛깔', () => {
  const SHADER = 'void main() {\n#include <color_fragment>\n#include <lights_fragment_end>\n}';

  it('색을 정한 바로 뒤에, 뒷면일 때만 빛깔을 바꾸는 줄을 넣는다', () => {
    const out = withLeafBack(SHADER);
    const at = out.indexOf('#include <color_fragment>');
    const added = out.indexOf('gl_FrontFacing');
    expect(added).toBeGreaterThan(at);
    expect(added).toBeLessThan(out.indexOf('#include <lights_fragment_end>'));
    expect(out).toContain('diffuseColor.rgb');
  });

  it('두 번 넣지 않는다', () => {
    expect(withLeafBack(withLeafBack(SHADER))).toBe(withLeafBack(SHADER));
  });

  it('끼울 자리가 없으면 알린다', () => {
    expect(() => withLeafBack('void main() {}')).toThrow(/color_fragment/);
  });
});
