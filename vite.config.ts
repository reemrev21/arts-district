import { defineConfig } from 'vitest/config';

export default defineConfig({
  // 페이지가 둘이다: 박물관(/, 거리에 들어서면 /district)과 출처와 라이선스(/credits/).
  build: {
    target: ['es2020', 'chrome87', 'edge88', 'firefox78', 'safari14'],
    chunkSizeWarningLimit: 1500,
    rolldownOptions: { input: { main: 'index.html', credits: 'credits/index.html' } },
  },
  test: { include: ['src/**/*.test.ts', 'scripts/**/*.test.mjs'], setupFiles: ['src/test-setup.ts'] },
});
