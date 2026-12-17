import { spawnSync } from 'node:child_process';

const scripts = [
  'verify-noacare-rules-package.mjs',
  'test-noacare-rule-engines.mjs',
  'test-adapter-gates.mjs',
  'test-noacare-full-matrix.mjs'
];

for (const script of scripts) {
  console.log(`\n========== RUNNING ${script} ==========`);
  const result = spawnSync(process.execPath, [script], { stdio: 'inherit', shell: false });
  if (result.error) {
    console.error(`Could not start ${script}:`, result.error.message);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`\nSTOP: ${script} failed (exit ${result.status}).`);
    process.exit(result.status || 1);
  }
}

console.log('\nALL NOACare AUTOMATED TEST SCRIPTS PASSED.');
console.log('This is software verification, not clinical validation.');
