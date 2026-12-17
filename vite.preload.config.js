import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    lib: {
      entry: 'main/electron/preload.cjs',
      formats: ['cjs'],
      fileName: () => 'preload.cjs'
    },
    rollupOptions: {
      external: ['electron'],
      output: {
        entryFileNames: 'preload.cjs'
      }
    },
    outDir: '.vite/build/preload',
    emptyOutDir: true,
    target: 'node20',
    minify: false,
    sourcemap: true
  },
  resolve: {
    alias: {
      '@': '/main/electron'
    }
  }
});