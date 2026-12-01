import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { inventory, packageStaging, verifyStaging } from '../scripts/release_candidate.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
const lock = '{"name":"fixture","lockfileVersion":3}\n';
const pin = {
  source: '1'.repeat(40), tree: '2'.repeat(40), lockfileSha256: hash(lock), version: '1.6.1',
  installedDirectDependencies: { vite: '5.4.21' },
};
const production = 'p2game-production';
const confidential = ['C:/Users/FixtureUser/AppData/Local/Temp/x', '/home/fixture-private/stage',
  '\\\\fixture-server\\hidden\\build', 'SYNTHETIC_AUTH_VALUE'];

function fixture(t, options = {}) {
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'hw-release-test-'));
  t.after(() => fs.rmSync(stage, { recursive: true }));
  const packageClass = options.packageClass ?? production;
  const mode = packageClass === 'private-qa' ? 'qa' : packageClass === 'source-code' ? 'source' : 'production';
  const dist = path.join(stage, mode === 'source' ? 'source' : 'dist');
  fs.mkdirSync(dist);
  fs.writeFileSync(path.join(dist, 'index.html'), '<script type="module" src="./entry.js"></script>');
  fs.writeFileSync(path.join(dist, 'p2game.json'), '{}');
  if (mode === 'source') {
    fs.writeFileSync(path.join(dist, 'package-lock.json'), lock);
  } else {
    fs.writeFileSync(path.join(dist, 'entry.js'), mode === 'qa' ? '"HW_RELEASE_MODE_QA"' : '"HW_RELEASE_MODE_PRODUCTION"');
  }
  fs.writeFileSync(path.join(dist, 'giấy-phép.txt'), 'Synthetic attribution fixture\n');
  fs.mkdirSync(path.join(dist, 'media'));
  fs.writeFileSync(path.join(dist, 'media/legacy.png'), 'Synthetic media fixture, deliberately unreferenced\n');
  if (packageClass === 'standalone-production') {
    for (const file of ['CHƠI_GAME.bat', 'CHƠI_GAME.sh', 'server.ps1', 'HUONG_DAN_CHOI_GAME.txt']) {
      fs.writeFileSync(path.join(dist, file), 'Synthetic standalone fixture\n');
    }
  }
  const steps = mode === 'source' ? ['git archive'] : ['git archive', 'tsc --noEmit', 'vite build --mode production'];
  const file = path.join(stage, 'staging-provenance.json');
  const write = (change = {}) => {
    const { installedDirectDependencies, ...identity } = pin;
    const data = JSON.stringify({
      schema: 1, status: 'completed', packageClass, mode, qaFlag: mode === 'source' ? null : mode === 'qa' ? '1' : '0',
      staging: fs.realpathSync(stage), ...identity,
      completedUtc: '2026-12-01T00:00:00.000Z', platform: process.platform, node: process.version,
      installedDirectDependencies: mode === 'source' ? {} : installedDirectDependencies,
      invocation: steps.map(name => ({ name, exit: 0, args: confidential, env: { TOKEN: confidential[3] } })),
      files: inventory(dist), ...change,
    });
    fs.writeFileSync(file, data);
    fs.writeFileSync(path.join(stage, 'staging-provenance.sha256'), hash(data));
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

function readFixtureZip(artifact) {
  const code = `
import hashlib,json,sys,zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
    assert z.testzip() is None
    names = z.namelist()
    assert len(names) == len(set(names))
    provenance = json.loads(z.read('RELEASE_PROVENANCE.json')) if 'RELEASE_PROVENANCE.json' in names else None
    files = {}
    for n in names:
        if n != 'RELEASE_PROVENANCE.json':
            content = z.read(n)
            files[n] = [len(content), hashlib.sha256(content).hexdigest()]
    print(json.dumps({'provenance':provenance,'files':files,'entries':len(names)}))
`;
  const candidates = process.env.HW_RELEASE_PYTHON ? [process.env.HW_RELEASE_PYTHON] : ['python3', 'python', 'py'];
  for (const tool of candidates) {
    const output = spawnSync(tool, ['-I', '-c', code, artifact], { encoding: 'utf8', windowsHide: true });
    if (output.status === 0) return JSON.parse(output.stdout);
  }
  assert.fail('Unable to independently verify the synthetic ZIP');
}

function assertPortable(record, stage) {
  const serialized = JSON.stringify(record);
  for (const value of [...confidential, stage, fs.realpathSync(stage)]) {
    assert.ok(!serialized.includes(JSON.stringify(value).slice(1, -1)), 'portable metadata included a fixture secret or path');
  }
  assert.equal(Object.hasOwn(record, 'staging'), false);
  assert.equal(Object.hasOwn(record, 'environment'), false);
  assert.equal(record.schema, 2);
  assert.equal(record.invocation[0].args[2], '--output=<staging>/source.tar');
}

for (const packageClass of [production, 'standalone-production', 'private-qa', 'source-code']) {
  test(`${packageClass} synthetic package has the required receipt, privacy and payload`, t => {
    const { stage, dist, write } = fixture(t, { packageClass });
    write({ environment: { TOKEN: confidential[3] }, other: { privatePath: confidential[0] },
      installedDirectDependencies: { vite: '5.4.21', injected: confidential[3] } });
    const outputRoot = path.join(stage, 'fixture-output');
    fs.mkdirSync(outputRoot);
    const result = packageStaging(stage, packageClass, pin, outputRoot);
    assert.equal(result.staging, stage);
    const receipt = JSON.parse(fs.readFileSync(result.receipt, 'utf8'));
    const zip = readFixtureZip(result.artifact);
    const embedded = packageClass === 'private-qa' || packageClass === 'source-code';
    assert.equal(path.dirname(result.artifact), path.dirname(result.receipt));
    assert.equal(receipt.artifact, path.basename(result.artifact));
    assert.equal(receipt.provenanceLocation, embedded ? 'embedded' : 'external');
    assert.equal(receipt.sha256, hash(fs.readFileSync(result.artifact)));
    assert.equal(receipt.sha256, result.sha256);
    assert.equal(receipt.bytes, fs.statSync(result.artifact).size);
    assert.equal(receipt.archiveEntries, zip.entries);
    assert.equal(result.files, zip.entries);
    assert.deepEqual(receipt.files, inventory(dist));
    assert.deepEqual(zip.files, Object.fromEntries(receipt.files.map(x => [x.path, [x.bytes, x.sha256]])));
    assert.ok(Object.hasOwn(zip.files, 'giấy-phép.txt'));
    assert.ok(Object.hasOwn(zip.files, 'media/legacy.png'));
    assert.equal(receipt.source, pin.source);
    assert.equal(receipt.tree, pin.tree);
    assert.equal(receipt.lockfileSha256, pin.lockfileSha256);
    assert.equal(receipt.qaFlag, packageClass === 'source-code' ? null : packageClass === 'private-qa' ? '1' : '0');
    assert.deepEqual(receipt.installedDirectDependencies, packageClass === 'source-code' ? {} : pin.installedDirectDependencies);
    assertPortable(receipt, stage);
    if (embedded) {
      const { artifact, bytes, sha256, archiveEntries, provenanceLocation, ...metadata } = receipt;
      assert.deepEqual(zip.provenance, metadata);
      assertPortable(zip.provenance, stage);
    } else {
      assert.equal(zip.provenance, null);
    }
    if (process.env.HW_PKG01_SAMPLE_DIR) {
      // Export portable receipt evidence only. Synthetic packages stay in temporary fixtures.
      fs.writeFileSync(path.join(process.env.HW_PKG01_SAMPLE_DIR, packageClass + '-receipt.json'),
        JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx' });
    }
  });
}

test('refuses a dependency version that differs from the expected lockfile', t => {
  const { stage, write } = fixture(t);
  write({ installedDirectDependencies: { vite: '5.4.20' } });
  assert.throws(() => packageStaging(stage, production, pin, stage), /committed lockfile/);
});

test('refuses a reserved provenance entry inside the payload tree', t => {
  const { dist } = fixture(t);
  fs.writeFileSync(path.join(dist, 'media/release_provenance.JSON'), '{}');
  assert.throws(() => inventory(dist), /Forbidden package path/);
});

test('refuses source staging marked with a runtime QA flag', t => {
  const { stage, write } = fixture(t, { packageClass: 'source-code' });
  write({ qaFlag: '1' });
  assert.throws(() => verifyStaging(stage, 'source-code', pin), /did not complete/);
});

test('packaging detects changes after stage validation and publishes no ZIP or receipt', t => {
  const { stage, dist } = fixture(t);
  const outputRoot = path.join(stage, 'fixture-output');
  fs.mkdirSync(outputRoot);
  assert.throws(() => packageStaging(stage, production, pin, outputRoot, () => {
    fs.appendFileSync(path.join(dist, 'entry.js'), '/* synthetic change */');
  }), /AssertionError/);
  assert.deepEqual(fs.readdirSync(outputRoot, { recursive: true }).filter(name =>
    /\.(?:zip|json|pending)$/.test(name)), []);
});
