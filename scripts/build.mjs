import { mkdir, copyFile } from 'node:fs/promises';
await mkdir('dist', { recursive: true });
for (const file of ['index.html', 'extras.js', 'cloud.js', 'cloud.css', 'logo.svg', 'sw.js']) {
  await copyFile(file, `dist/${file}`);
}
console.log('Aplicación preparada; solo se publican los archivos del navegador.');
