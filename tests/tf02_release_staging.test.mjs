import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { inventory, verifyStaging } from '../scripts/release_candidate.mjs';

const pin = { source: '1'.repeat(40), tree: '2'.repeat(40), lockfileSha256: '3'.repeat(64), version: '1.6.1' };
const production = 'p2game-production';

function fixture(t, options = {}) {
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'hw-release-test-'));
  t.after(() => fs.rmSync(stage, { recursive: true }));
  const dist = path.join(stage, 'dist');
  fs.mkdirSync(dist);
  fs.writeFileSync(path.join(dist, 'index.html'), '<script type="module" src="./entry.js"></script>');
  fs.writeFileSync(path.join(dist, 'p2game.json'), '{}');
  fs.writeFileSync(path.join(dist, 'entry.js'), 'console.log("HW_RELEASE_MODE_PRODUCTION")');
  const file = path.join(stage, 'staging-provenance.json');
  const write = (change = {}) => {
    const data = JSON.stringify({
      schema: 1, status: 'completed', packageClass: production, mode: 'production', qaFlag: '0',
      staging: fs.realpathSync(stage), ...pin,
      invocation: ['git archive', 'tsc --noEmit', 'vite build --mode production'].map(name => ({ name, exit: 0 })),
      files: inventory(dist), ...change,
    });
    fs.writeFileSync(file, data);
    fs.writeFileSync(path.join(stage, 'staging-provenance.sha256'), createHash('sha256').update(data).digest('hex'));
  };
  if (!options.missing) write();
  return { stage, dist, write };
}

test('completed production stage verifies exact source and mode', t => {
  const { stage } = fixture(t);
  assert.equal(verifyStaging(stage, production, pin).record.source, pin.source);
});

test('refuses staging without provenance', t => {
  const { stage } = fixture(t, { missing: true });
  assert.throws(() => verifyStaging(stage, production, pin), /Missing staging provenance/);
});

test('refuses a mismatched source SHA', t => {
  const { stage, write } = fixture(t);
  write({ source: '4'.repeat(40) });
  assert.throws(() => verifyStaging(stage, production, pin), /provenance mismatch/);
});

test('refuses QA staging as production', t => {
  const { stage, write } = fixture(t);
  write({ packageClass: 'private-qa', mode: 'qa', qaFlag: '1' });
  assert.throws(() => verifyStaging(stage, production, pin), /provenance mismatch/);
});

test('refuses changed data at a manifest path', t => {
  const { stage, dist } = fixture(t);
  fs.appendFileSync(path.join(dist, 'entry.js'), '/* changed */');
  assert.throws(() => verifyStaging(stage, production, pin), /manifest or file inventory/);
});

test('refuses inventory additions and removals', t => {
  const { stage, dist } = fixture(t);
  const extra = path.join(dist, 'extra.txt');
  fs.writeFileSync(extra, 'new file');
  assert.throws(() => verifyStaging(stage, production, pin), /manifest or file inventory/);
  fs.unlinkSync(extra);
  fs.unlinkSync(path.join(dist, 'entry.js'));
  assert.throws(() => verifyStaging(stage, production, pin), /manifest or file inventory/);
});

test('refuses stale output after a failed build', t => {
  const { stage, write } = fixture(t);
  write({ invocation: [
    { name: 'git archive', exit: 0 }, { name: 'tsc --noEmit', exit: 0 },
    { name: 'vite build --mode production', exit: 1 },
  ] });
  assert.throws(() => verifyStaging(stage, production, pin), /invocation did not complete/);
  write({ status: 'failed' });
  assert.throws(() => verifyStaging(stage, production, pin), /provenance mismatch/);
});

test('refuses resealed manifest containing a second QA bundle', t => {
  const { stage, dist, write } = fixture(t);
  fs.writeFileSync(path.join(dist, 'qa.js'), 'console.log("HW_RELEASE_MODE_QA")');
  write();
  assert.throws(() => verifyStaging(stage, production, pin), /mismatched or mixed/);
});

test('refuses QA configuration file even if the new inventory matches', t => {
  const { stage, dist, write } = fixture(t);
  fs.writeFileSync(path.join(dist, 'qa-config.json'), '{}');
  write();
  assert.throws(() => verifyStaging(stage, production, pin), /Private QA configuration/);
});

test('refuses a manifest edited after completion', t => {
  const { stage } = fixture(t);
  fs.appendFileSync(path.join(stage, 'staging-provenance.json'), '\n');
  assert.throws(() => verifyStaging(stage, production, pin), /recorded completion checksum/);
});
