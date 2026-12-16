// 테스트는 한국어 화면을 기준으로 돈다(jsdom 의 브라우저 언어는 영어라, 그대로 두면 영어 화면이 된다).
// 영어 화면을 보는 테스트는 파일 맨 위에서 vi.hoisted 로 'museum.lang' 을 'en' 으로 바꾼 뒤 모듈을 불러온다.
try {
  if (typeof localStorage !== 'undefined') localStorage.setItem('museum.lang', 'ko');
} catch {
  // 저장소가 없는 환경(node)에서는 언어가 늘 한국어다.
}
