import {defineConfig} from 'vite';
import {svelte} from '@sveltejs/vite-plugin-svelte';
import {resolve} from 'node:path';
// Deliberately no projectViewer plugin; the lab is not a project API.
export default defineConfig({plugins:[svelte()],cacheDir:'node_modules/.vite-plan-lab',resolve:{alias:{orbit:'three/addons/controls/OrbitControls.js'}},server:{fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/local-projects/**','**/*.{sqlite,db}*']},host:'127.0.0.1',port:14784,strictPort:true,cors:false},build:{target:'es2022',outDir:'dist-lab',rollupOptions:{input:{assembly:resolve('assembly-lab.html'),stairs:resolve('stair-lab.html'),materials:resolve('material-lab.html'),household:resolve('lab.html'),openings:resolve('opening-lab.html')}}}});
