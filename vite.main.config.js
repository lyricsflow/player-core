import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    lib: {
      entry: 'main/electron/main.js',
      formats: ['es'],
      fileName: () => 'main.js'
    },
    rollupOptions: {
      external: ['electron', 'electron/main', 'koffi', 'fs', 'path', 'url', 'os', 'module', 'net', 'child_process', 'crypto'],
      output: {
        entryFileNames: 'main.js'
      }
    },
    outDir: '.vite/build/main',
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