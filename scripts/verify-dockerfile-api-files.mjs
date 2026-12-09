import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

// A imagem do Render copia só alguns arquivos do frontend que a API importa (Dockerfile).
// Um import novo de fora de api/ que não esteja no Dockerfile derruba a API ao iniciar.
const root = fileURLToPath(new URL('..', import.meta.url));
const relativeImport = /(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.{1,2}\/[^'"]+)['"]/g;

function apiModuleGraph(entry) {
  const seen = new Set();
  const pending = [entry];
  while (pending.length) {
    const file = pending.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    if (!/\.(m?js|cjs)$/.test(file)) continue;
    const source = readFileSync(path.join(root, file), 'utf8');
    for (const [, specifier] of source.matchAll(relativeImport)) {
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), specifier));
      assert.ok(existsSync(path.join(root, target)), `${file} importa ${specifier}, que não existe`);
      pending.push(target);
    }
  }
  return [...seen];
}

function dockerCopiedPaths() {
  const dockerfile = readFileSync(path.join(root, 'Dockerfile'), 'utf8');
  return dockerfile.split('\n')
    .map(line => line.trim().match(/^COPY\s+(?:--\S+\s+)*(.+?)\s+\S+$/))
    .filter(Boolean)
    .flatMap(([, sources]) => sources.split(/\s+/))
    .map(source => source.replace(/^\.\//, '').replace(/\/$/, ''));
}

test('a imagem Docker da API inclui todo arquivo que a API importa', () => {
  const copied = dockerCopiedPaths();
  const covered = file => copied.some(source => file === source || file.startsWith(`${source}/`));
  const files = apiModuleGraph('api/server.js');
  assert.ok(files.includes('api/clientSignedStage.js'), 'o grafo de imports deveria passar pelos módulos de clientes');
  const missing = files.filter(file => !covered(file));
  assert.deepEqual(missing, [], `Inclua no Dockerfile: ${missing.join(', ')}`);
});
