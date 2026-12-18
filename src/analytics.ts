// 방문 통계: Vercel Web Analytics. 쿠키 없이 페이지 조회만 세고, 거리에 들어설 때 바뀌는 주소(/district)도 따로 센다.
// 스크립트와 전송 주소가 같은 사이트(/_vercel/insights/...)라서 vercel.json 의 보안 헤더를 고치지 않아도 된다.
// 개발 서버에서는 켜지 않는다(켜면 바깥 주소의 디버그 스크립트를 받는다).
import { inject } from '@vercel/analytics';

export function startAnalytics(): void {
  if (import.meta.env.PROD) inject({ mode: 'production' });
}
