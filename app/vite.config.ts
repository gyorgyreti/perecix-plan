import { defineConfig } from 'vite';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { projectViewer } from './server/viewer-plugin.mjs';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig(({command})=>({
  // The live app must not share Vite optimization artifacts with tests or builds.
  cacheDir: command==='serve'?'node_modules/.vite-plan-live':'node_modules/.vite-plan-build',
  plugins: [svelte(), projectViewer(process.env.PERECIX_PLAN_PROJECT ?? (process.platform==='darwin'?join(homedir(),'Library/Application Support/hu.perecix.plan/sample.sqlite'):undefined),process.env.PERECIX_PLAN_PROJECT?undefined:process.env.PERECIX_PLAN_REGISTRY)],
  clearScreen: false,
  server:{fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/local-projects/**','**/*.{sqlite,db}*']},host: '127.0.0.1', port: 14642, strictPort: true, cors: false },
  build: { target: 'es2022', outDir: 'dist', emptyOutDir: true },
}));
