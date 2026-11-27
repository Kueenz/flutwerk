import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  server: { host: '0.0.0.0', port: 5173 },
  build: { target: 'es2020', assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 5000 },
});
