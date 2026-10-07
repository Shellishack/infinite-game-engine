import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
const require=createRequire(new URL('../../../package.json',import.meta.url));
const {build}=await import(pathToFileURL(require.resolve('vite')).href);
await build({root:import.meta.dirname,build:{outDir:'dist',emptyOutDir:true}});
