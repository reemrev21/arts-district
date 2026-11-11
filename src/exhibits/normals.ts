// 법선이 없는 모델의 꼭짓점 법선 계산 (three.js 의 computeVertexNormals 와 같은 결과). 화면이 없어도 돌아서 워커에서 쓴다.

/** position 은 xyz 가 이어진 배열, index 는 삼각형의 꼭짓점 번호(없으면 차례대로 세 개씩). 꼭짓점마다 닿은 면의 법선을 넓이로 가중해 더한다. */
export function vertexNormals(position: Float32Array, index: ArrayLike<number> | null): Float32Array {
  const normals = new Float32Array(position.length);
  const corners = index ? index.length : position.length / 3;
  for (let i = 0; i + 2 < corners; i += 3) {
    const a = (index ? index[i] : i) * 3;
    const b = (index ? index[i + 1] : i + 1) * 3;
    const c = (index ? index[i + 2] : i + 2) * 3;
    const cbx = position[c] - position[b];
    const cby = position[c + 1] - position[b + 1];
    const cbz = position[c + 2] - position[b + 2];
    const abx = position[a] - position[b];
    const aby = position[a + 1] - position[b + 1];
    const abz = position[a + 2] - position[b + 2];
    const x = cby * abz - cbz * aby;
    const y = cbz * abx - cbx * abz;
    const z = cbx * aby - cby * abx;
    for (const at of [a, b, c]) {
      normals[at] += x;
      normals[at + 1] += y;
      normals[at + 2] += z;
    }
  }
  for (let at = 0; at < normals.length; at += 3) {
    const length = Math.hypot(normals[at], normals[at + 1], normals[at + 2]);
    if (length > 0) {
      normals[at] /= length;
      normals[at + 1] /= length;
      normals[at + 2] /= length;
    }
  }
  return normals;
}
