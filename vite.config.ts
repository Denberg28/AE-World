import { defineConfig } from 'vite';

// Build — Standard Web & Electron Renderer bundle
// Uses relative base './' so Electron loadFile() resolves assets cleanly offline.
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
