// Read-only historical source evidence, never imported by the production app.
// Each file is checked against the original, separately pinned manifest.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const pins = {
  'india-hybrid-stage3/review-source-lock.json': 'cbda8d080ac0ea79e4516b455faf49dc43562dce2caf3de70f7777cc8bfb98ee',
  'india-hybrid-stage4/review-source-lock.json': '6a2d1c15b887b171e51ede15c8d578dbaa459e8b9375fcbf1af7efc112e3c02e',
  'india-hybrid-stage5/review-source-lock.json': '56d649f247dee4d59d4051d814de4ab7679819990b15817b30a82408995dc1df',
  'india-hybrid-stage6/review-source-lock.json': '1a15d378dbbba419e0390f1c9d9110946e9137d1ef04379091151f0d8a028a0a',
  'india-hybrid-stage7/review-source-lock.json': 'c7131f9884415b6013c13e10545e23a5925a0c5089196b51191e044ac205a6c9',
  'release-ui-units-settings/release-manifest.json': 'c7e1aeeeb939e546b45a9337aa0c62ef092f71927a226d3990bba3519b01e4bb',
  'master30/engine-source-lock.json': '4438000f8a53f41fd06b5fc9bfd62417a993599d51f47865d1c39df2f8bb2aea'
};
export function archivedSource(name) {
  if (!Object.hasOwn(pins, name)) throw Error('Unknown historical source');
  const raw = readFileSync(new URL('../verification/' + name, import.meta.url));
  if (digest(raw) !== pins[name]) throw Error('Historical manifest changed: ' + name);
  const index = new Map(JSON.parse(raw).files.map(f => [f.path, f.sha256]));
  const blobs = JSON.parse(gunzipSync(readFileSync(new URL('../verification/history/frozen.json.gz', import.meta.url)), {maxOutputLength: 32000000}));
  return path => {
    const hash = index.get(path);
    if (!hash || !Object.hasOwn(blobs, hash)) throw Error('Missing historical file: ' + path);
    const bytes = Buffer.from(blobs[hash], 'base64');
    if (digest(bytes) !== hash) throw Error('Invalid historical file: ' + path);
    return bytes;
  };
}
