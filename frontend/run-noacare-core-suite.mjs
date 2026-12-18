import { spawnSync } from 'node:child_process';
import process from 'node:process';
const scripts = [
  'verify-noacare-rules-package.mjs',
  'test-noacare-rule-engines.mjs',
  'test-adapter-gates.mjs',
  'tests/test-universal-gates.mjs'
];
for (const script of scripts) {
  console.log(`\n========== RUNNING ${script} ==========`);
  const result = spawnSync(process.execPath, [script], { stdio: 'inherit' });
  if (result.status !== 0) {
    console.error(`STOP: ${script} failed (exit ${result.status ?? 'unknown'}).`);
    process.exit(result.status ?? 1);
  }
}
console.log('\nALL NOACare CORE SOFTWARE REGRESSION TESTS PASSED. This is not clinical validation.');
