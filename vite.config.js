import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

function fromRoot(path) {
  return fileURLToPath(new URL(path, import.meta.url));
}

export default defineConfig({
  root: 'src',
  publicDir: fromRoot('public'),
  build: {
    outDir: fromRoot('dist'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        popup: fromRoot('src/popup/popup.html'),
        options: fromRoot('src/options/options.html'),
        'service-worker': fromRoot('src/background/service-worker.js'),
        content: fromRoot('src/content/content.js')
      },
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]'
      }
    }
  }
});
