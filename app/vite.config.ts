import { defineConfig } from 'vite';
import { projectViewer } from './server/viewer-plugin.mjs';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  plugins: [svelte(), projectViewer(process.env.PERECIX_PLAN_PROJECT)],
  clearScreen: false,
  server: { host: '127.0.0.1', port: 14642, strictPort: true, cors: false },
  build: { target: 'es2022', outDir: 'dist', emptyOutDir: true },
});
