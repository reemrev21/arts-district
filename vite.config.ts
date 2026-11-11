import { defineConfig } from 'vitest/config';

export default defineConfig({
  // 페이지가 둘이다: 박물관(/)과 출처와 라이선스(/credits/).
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
    rolldownOptions: { input: { main: 'index.html', credits: 'credits/index.html' } },
  },
  test: { include: ['src/**/*.test.ts', 'scripts/**/*.test.mjs'] },
});
