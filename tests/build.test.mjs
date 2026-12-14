import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, copyFile, writeFile, rm, access } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

test('the build blocks conflict markers before publishing files', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'esfin-build-'));
  try {
    await mkdir(join(directory, 'scripts'));
    await copyFile(new URL('../scripts/build.mjs', import.meta.url), join(directory, 'scripts/build.mjs'));
    await writeFile(join(directory, 'index.html'), '<html>\n' + '<'.repeat(7) + ' HEAD\n</html>');
    const result = spawnSync(process.execPath, ['scripts/build.mjs'], { cwd: directory, encoding: 'utf8' });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Conflicto de Git sin resolver/);
    await assert.rejects(access(join(directory, 'dist')));
  } finally { await rm(directory, { recursive: true, force: true }); }
});
