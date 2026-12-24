import { defineConfig } from 'vite';
export default defineConfig({
  root: 'client', base: './',
  server: { fs: { allow: ['..'] } },
  build: { outDir: '../dist', emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 1500 },
});
