import {defineConfig} from 'vite';import {fileURLToPath} from 'node:url';
export default defineConfig({root:fileURLToPath(new URL('.',import.meta.url)),envDir:fileURLToPath(new URL('../../',import.meta.url)),build:{outDir:'../../dist/web',emptyOutDir:true},server:{host:'localhost',port:3001,strictPort:true}});
