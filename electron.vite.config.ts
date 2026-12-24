import { resolve } from 'path';
import { defineConfig, externalizeDepsPlugin } from 'electron-vite';

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    build: {
      outDir: 'out/main',
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'main/electron/main.js'),
          vocalWorker: resolve(__dirname, 'main/electron/vocalWorker.ts')
        },
        external: [
          'electron',
          'onnxruntime-node',
          'koffi',
          '@xhayper/discord-rpc',
          'discord-rpc',
          'electron-updater'
        ],
        output: {
          format: 'cjs',
          entryFileNames: '[name].cjs'
        }
      }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      outDir: 'out/preload',
      rollupOptions: {
        input: {
          preload: resolve(__dirname, 'main/electron/preload.cjs')
        },
        output: {
          format: 'cjs',
          entryFileNames: 'preload.cjs'
        }
      }
    }
  },
  renderer: {
    root: resolve(__dirname, 'main'),
    build: {
      outDir: resolve(__dirname, 'out/renderer'),
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'main/index.html'),
          sing: resolve(__dirname, 'main/sing.html')
        }
      }
    }
  }
});
