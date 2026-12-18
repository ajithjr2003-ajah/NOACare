import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';

const dependencyRoot = process.env.NOACARE_SMOKE_DEPENDENCIES;
if (!dependencyRoot) throw new Error('Set NOACARE_SMOKE_DEPENDENCIES to an isolated npm prefix containing embedded-postgres and pg.');
const requireFromPrefix = createRequire(resolve(dependencyRoot, 'package.json'));
const { default: EmbeddedPostgres } = await import(requireFromPrefix.resolve('embedded-postgres'));
const pgClient = requireFromPrefix('pg');
const sourceRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

const root = await mkdtemp(resolve(tmpdir(), 'noacare-locked-catalog-'));
const target = { host: '127.0.0.1', port: 55433, user: 'noacare_isolated_admin',
  database: 'noacare_fresh_install_test', password: randomBytes(32).toString('hex') };
const cluster = new EmbeddedPostgres({
  databaseDir: resolve(root, 'db'),
  user: target.user,
  password: target.password,
  port: target.port,
  authMethod: 'scram-sha-256',
  postgresFlags: ['-c', 'listen_addresses=127.0.0.1', '-c', 'unix_socket_directories='],
  autoRehydrateSymlinks: true,
  persistent: false,
  onLog: console.log,
});
await cluster.initialise();
await cluster.start();
try {
  await cluster.createDatabase(target.database);
  const client = new pgClient.Client(target);
  await client.connect();
  try {
    const { rows: [identity] } = await client.query(`SELECT version(), current_database() AS database,
      current_user AS role, host(inet_server_addr()) AS address, inet_server_port() AS port`);
    assert.equal(identity.database, target.database);
    assert.equal(identity.role, target.user);
    assert.equal(identity.address, target.host);
    assert.equal(identity.port, target.port);
    console.log('PASS real PostgreSQL loopback connection as isolated role:', identity.version);
    const invalidClient = new pgClient.Client({ ...target, password: 'synthetic-incorrect-password' });
    await assert.rejects(invalidClient.connect(), { code: '28P01' });
    await invalidClient.end();
    console.log('PASS PostgreSQL rejects invalid synthetic credentials');
    const empty = async () => (await client.query(
      "SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname = 'public'")).rows;
    assert.deepEqual(await empty(), []);
    const apply = spawnSync(process.execPath, ['scripts/fresh-install-v2.cjs', '--apply'], {
      cwd: resolve(sourceRoot, 'backend'), encoding: 'utf8', env: { PATH: process.env.PATH }
    });
    assert.equal(apply.status, 1);
    assert.match(apply.stderr, /V2 APPLY LOCKED/);
    assert.deepEqual(await empty(), []);
    console.log('PASS guarded apply fails while PostgreSQL is online; public schema remains empty');
  } finally {
    await client.end();
  }
} finally {
  await cluster.stop();
  await rm(root, { recursive:true, force:true });
}
console.log('PASS isolated PostgreSQL stopped');
