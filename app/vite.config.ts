import { defineConfig } from 'vite';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { projectViewer } from './server/viewer-plugin.mjs';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  plugins: [svelte(), projectViewer(process.env.PERECIX_PLAN_PROJECT ?? (process.platform==='darwin'?join(homedir(),'Library/Application Support/hu.perecix.plan/sample.sqlite'):undefined))],
  clearScreen: false,
  server: { host: '127.0.0.1', port: 14642, strictPort: true, cors: false },
  build: { target: 'es2022', outDir: 'dist', emptyOutDir: true },
});
