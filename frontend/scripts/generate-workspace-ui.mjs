/** Build only presentation CSS; no clinical code, network or database access. */
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const tailwindPath = process.env.NOACARE_TAILWIND_PACKAGE || require.resolve('tailwindcss/package.json');
const tsPath = process.env.NOACARE_TSC || require.resolve('typescript/bin/tsc');
const twRoot = new URL('./', pathToFileURL(tailwindPath));
const tw = await import(new URL('dist/lib.mjs', twRoot));
const temp = mkdtempSync(join(tmpdir(), 'noac-ui-'));
try {
  const result = spawnSync(process.execPath, [tsPath, '--strict', '--skipLibCheck', '--target', 'ES2022', '--module', 'ES2022', '--outDir', temp, join(root,'src/ui/theme.ts')], {stdio:'inherit'});
  if (result.status !== 0) throw new Error('TypeScript theme typecheck failed');
  const source = readFileSync(join(temp,'theme.js'),'utf8');
  writeFileSync(join(temp,'theme.mjs'),source);
  const {workspaceTheme} = await import(pathToFileURL(join(temp,'theme.mjs')));
  const tokens = Object.entries(workspaceTheme).map(([k,v]) => `--ncui-${k.replace(/[A-Z]/g,m=>'-'+m.toLowerCase())}: ${v};`).join('\n  ');
  const theme = readFileSync(new URL('theme.css',twRoot),'utf8');
  const input = `${theme}\n:root {\n  ${tokens}\n}\n${readFileSync(join(root,'src/ui/workspace.tailwind.css'),'utf8')}`;
  const compiler = await tw.compile(input);
  const css = compiler.build([]).replace(/:root, :host \{/g, "#root {").replace(/:root \{/g, "#root {");
  if (/@apply|@theme|@tailwind/.test(css)) throw new Error('Uncompiled Tailwind directive');
  writeFileSync(join(root,'src/ui/workspace.generated.css'),css);
  console.log('TypeScript theme verified; Tailwind presentation CSS generated without Preflight.');
} finally { rmSync(temp,{recursive:true,force:true}); }
