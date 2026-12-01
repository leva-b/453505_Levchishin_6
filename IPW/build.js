import { build } from 'esbuild';
import { cp, mkdir } from 'node:fs/promises';
await mkdir('dist', { recursive: true });
await cp('public', 'dist', { recursive: true });
await build({entryPoints:['client/main.jsx'], bundle:true, outfile:'dist/app.js', minify:true,
  define:{'process.env.NODE_ENV':'"production"'}, jsx:'automatic', target:'es2022'});
