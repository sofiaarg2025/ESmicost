import { mkdir, copyFile, readFile, readdir } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { Script } from 'node:vm';

async function checkSources(directory = '.') {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || ['node_modules', 'dist'].includes(entry.name)) continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) { await checkSources(path); continue; }
    if (!['.html', '.js', '.mjs', '.css', '.md', '.sql', '.toml', '.json'].includes(extname(path))) continue;
    const source = await readFile(path, 'utf8');
    if (/^(?:<{7}|={7}|>{7}|\|{7})(?:\s|$)/m.test(source)) {
      throw new Error(`Conflicto de Git sin resolver en ${path}. No se publicará la aplicación.`);
    }
    if (extname(path) === '.js') new Script(source, { filename: path });
    if (extname(path) === '.html') {
      for (const match of source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
        new Script(match[1], { filename: path });
      }
    }
  }
}

await checkSources();
await mkdir('dist', { recursive: true });
for (const file of ['index.html', 'extras.js', 'cloud.js', 'cloud.css', 'theme.js', 'theme.css', 'cards-model.js', 'cards.js', 'cards.css', 'logo.svg', 'sw.js']) {
  await copyFile(file, `dist/${file}`);
}
console.log('Aplicación preparada; solo se publican los archivos del navegador.');
