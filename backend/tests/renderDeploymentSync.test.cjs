'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const REPO_ROOT = path.resolve(__dirname, '../..');
const RENDER_YAML = path.join(REPO_ROOT, 'render.yaml');

function collectRuntimeFrontendImports(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', 'tests', 'docs', 'mongo-main', 'mongo-rehearsal'].includes(entry.name)) continue;
    if (entry.name.includes('BACKUP')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectRuntimeFrontendImports(full, out);
    } else if (/\.(c?js|mjs)$/.test(entry.name) && !entry.name.includes('.test.')) {
      const text = fs.readFileSync(full, 'utf8');
      for (const m of text.matchAll(/['"]((?:\.\.\/)+frontend\/[^'"]+)['"]/g)) {
        const resolved = path.resolve(path.dirname(full), m[1]);
        const rel = path.relative(REPO_ROOT, resolved).replace(/\\/g, '/');
        out.push({ from: path.relative(REPO_ROOT, full).replace(/\\/g, '/'), target: rel });
      }
    }
  }
  return out;
}

test('render.yaml configures gated monorepo deploys covering every shared frontend clinical dependency', () => {
  assert.ok(fs.existsSync(RENDER_YAML), 'render.yaml must exist at repository root');
  const yaml = fs.readFileSync(RENDER_YAML, 'utf8');

  assert.match(yaml, /^\s*rootDir:\s*backend\s*$/m);
  assert.match(yaml, /^\s*buildCommand:\s*npm ci\s*$/m);
  assert.match(yaml, /^\s*startCommand:\s*npm start\s*$/m);
  assert.match(yaml, /^\s*healthCheckPath:\s*\/api\/health\/ready\s*$/m);
  assert.match(yaml, /^\s*autoDeployTrigger:\s*off\s*$/m, 'Must use official autoDeployTrigger: off release gate');
  assert.doesNotMatch(yaml, /^\s*autoDeploy:\s*/m, 'Avoid deprecated autoDeploy property');

  const watchedPrefixes = [
    'backend/',
    'frontend/src/components/',
    'frontend/src/clinicalRules/',
    'frontend/src/config/',
  ];
  for (const prefix of watchedPrefixes) {
    assert.ok(yaml.includes(`- ${prefix}**`), `buildFilter.paths must include ${prefix}**`);
  }

  const imports = collectRuntimeFrontendImports(path.join(REPO_ROOT, 'backend'));
  assert.ok(imports.length >= 10, `Expected >=10 backend->frontend shared imports, found ${imports.length}`);
  for (const imp of imports) {
    assert.ok(
      watchedPrefixes.some((p) => imp.target.startsWith(p)),
      `Shared import ${imp.target} (from ${imp.from}) is NOT covered by render.yaml buildFilter.paths`
    );
  }
});
