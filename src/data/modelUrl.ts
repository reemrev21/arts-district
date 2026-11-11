/**
 * 유물 모델을 실제로 내려받을 주소.
 * base 가 비어 있으면 사이트와 함께 배포된 파일(/models/...)을 쓰고,
 * 있으면 그 저장소 주소 뒤에 매니페스트의 경로를 붙인다.
 */
export function modelUrl(model: string, base: string | undefined): string {
  const origin = (base ?? '').trim().replace(/\/+$/, '');
  return origin ? `${origin}${model}` : model;
}
