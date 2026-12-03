import sharp from 'sharp';
import { build } from 'esbuild';
import { cp, mkdir } from 'node:fs/promises';
await mkdir('dist', { recursive: true });
await cp('public', 'dist', { recursive: true });
for (const model of ['maz','sprinter','volvo']) {
  await sharp('public/photos/' + model + '.jpg')
    .resize({width:1000,withoutEnlargement:true}).webp({quality:84})
    .toFile('dist/photos/' + model + '.webp');
}
await build({entryPoints:['client/main.jsx'], bundle:true, outfile:'dist/app.js', minify:true,
  define:{'process.env.NODE_ENV':'"production"'}, jsx:'automatic', target:'es2022'});
