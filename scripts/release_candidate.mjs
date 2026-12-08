import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const repo = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const gitEnv = { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1' };
const modes = {
  'p2game-production': 'production',
  'standalone-production': 'production',
  'private-qa': 'qa',
  'source-code': 'source',
};
const sourcePaths = [
  'src', 'public', 'index.html', 'package.json', 'package-lock.json', 'p2game.json', 'tsconfig.json', 'vite.config.ts',
  'scripts/build_p2game_release.mjs', 'scripts/build_standalone_release.mjs', 'scripts/build_qa_private.ps1',
  'scripts/validate_p2game_build.mjs', 'scripts/release_candidate.mjs', 'scripts/verify_data_integrity.mjs',
];
const restrictedPath = /(?:^|\/)(?:\.git|\.env(?:\..*)?|\.npmrc|\.aws|\.codex|\.agents|node_modules|profiles?|saves?|savegame|credentials?|secrets?)(?:\/|$)|\.(?:pem|key|pfx|p12|sav|save)$/i;
const buildModeMarker = /\bHW_RELEASE_MODE_(?:QA|PRODUCTION)\b/g;
const provenanceName = 'RELEASE_PROVENANCE.json';
const pythonArchive = String.raw`
import hashlib, json, pathlib, sys, tarfile, zipfile
operation, first, second = sys.argv[1:4]
if operation == "extract-source":
    with tarfile.open(first, "r") as t:
        for member in t.getmembers():
            assert member.isfile() or member.isdir(), member.name
            dest = pathlib.Path(second, member.name).resolve()
            assert dest.is_relative_to(pathlib.Path(second).resolve()), member.name
        t.extractall(second, filter="data")
elif operation in ("zip-with-provenance", "zip-payload-only"):
    root = pathlib.Path(first)
    spec = json.loads(sys.stdin.buffer.read())
    files = spec["files"]
    metadata = json.dumps(spec, ensure_ascii=False, indent=2).encode("utf-8") + b"\n"
    embedded = operation == "zip-with-provenance"
    expected = [e["path"] for e in files]
    with zipfile.ZipFile(second, "x", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for entry in files:
            data = root.joinpath(entry["path"]).read_bytes()
            assert len(data) == entry["bytes"] and hashlib.sha256(data).hexdigest() == entry["sha256"], entry["path"]
            z.writestr(entry["path"], data)
        if embedded:
            z.writestr("RELEASE_PROVENANCE.json", metadata)
            expected.append("RELEASE_PROVENANCE.json")
    with zipfile.ZipFile(second) as z:
        assert z.testzip() is None
        assert sorted(z.namelist()) == sorted(expected)
        if embedded:
            assert z.read("RELEASE_PROVENANCE.json") == metadata
        for entry in files:
            data = z.read(entry["path"])
            assert len(data) == entry["bytes"] and hashlib.sha256(data).hexdigest() == entry["sha256"], entry["path"]
else:
    raise ValueError("Unknown archive operation")
`;

function run(executable, args, options = {}) {
  const output = spawnSync(executable, args, { encoding: 'utf8', windowsHide: true, ...options });
  if (output.error) throw output.error;
  if (output.status !== 0) throw new Error(`${executable} ${args[0]} exited ${output.status}: ${output.stderr ?? ''}`);
  return output.stdout?.trim();
}

function git(args, options) {
  return run('git', ['--no-optional-locks', '-C', repo, ...args], { env: gitEnv, ...options });
}

function python(args, options) {
  const tools = process.env.HW_RELEASE_PYTHON ? [process.env.HW_RELEASE_PYTHON] : ['python3', 'python', 'py'];
  for (const tool of tools) {
    const probe = spawnSync(tool, ['-I', '-c', 'import tarfile; assert hasattr(tarfile, "data_filter")'], { windowsHide: true });
    if (probe.status === 0) return run(tool, ['-I', '-c', pythonArchive, ...args], options);
  }
  throw new Error('Python with tarfile.data_filter is required. Set HW_RELEASE_PYTHON to an existing executable.');
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function readJSON(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function within(root, other) {
  const relative = path.relative(root, other);
  return relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative));
}

function externalDirectory(directory) {
  if (!directory || !path.isAbsolute(directory)) throw new Error('Provide an absolute --output-root or --staging path outside the worktrees.');
  const full = path.resolve(directory);
  let ancestor = full;
  while (!fs.existsSync(ancestor)) ancestor = path.dirname(ancestor);
  const physical = path.resolve(fs.realpathSync(ancestor), path.relative(ancestor, full));
  const worktrees = git(['worktree', 'list', '--porcelain', '-z']).split('\0')
    .filter(line => line.startsWith('worktree ')).map(line => path.resolve(line.slice(9)));
  if (worktrees.some(root => within(root, full) || within(root, physical))) throw new Error('Release staging and output must be outside every repository worktree.');
  return physical;
}

function pin(source) {
  if (!/^[a-f0-9]{40}$/.test(source ?? '')) throw new Error('Pass the exact 40-character committed --source SHA.');
  if (git(['rev-parse', '--verify', source + '^{commit}']) !== source) throw new Error('Source must be an exact commit.');
  const tree = git(['rev-parse', source + '^{tree}']);
  const lock = spawnSync('git', ['--no-optional-locks', '-C', repo, 'show', source + ':package-lock.json'], { env: gitEnv });
  if (lock.status !== 0) throw new Error('Committed dependency lockfile unavailable.');
  const pkg = JSON.parse(git(['show', source + ':package.json']));
  const packages = JSON.parse(lock.stdout).packages;
  const installedDirectDependencies = Object.fromEntries(
    Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).map(name => [name, packages?.['node_modules/' + name]?.version]),
  );
  return { source, tree, lockfileSha256: sha256(lock.stdout), version: pkg.version, installedDirectDependencies };
}

export function inventory(root) {
  if (!fs.lstatSync(root).isDirectory()) throw new Error('Inventory root must be a physical directory.');
  const files = [];
  function visit(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
      const full = path.join(directory, entry.name);
      const relative = path.relative(root, full).split(path.sep).join('/');
      if (/[\\:\u0000-\u001f]/.test(relative) || restrictedPath.test(relative) ||
          entry.name.toLowerCase() === provenanceName.toLowerCase()) {
        throw new Error(`Forbidden package path: ${relative}`);
      }
      if (entry.isDirectory()) visit(full);
      else {
        if (!entry.isFile()) throw new Error(`Non-regular package entry: ${relative}`);
        const bytes = fs.readFileSync(full);
        files.push({ path: relative, bytes: bytes.length, sha256: sha256(bytes) });
      }
    }
  }
  visit(root);
  if (new Set(files.map(entry => entry.path.toLowerCase())).size !== files.length) throw new Error('Duplicate case-insensitive package path.');
  return files;
}

function verifyMode(payload, mode, files) {
  const index = fs.readFileSync(path.join(payload, 'index.html'), 'utf8');
  const entry = /<script\b[^>]*\btype="module"[^>]*\bsrc="\.\/([^"]+)"[^>]*>/i.exec(index)?.[1];
  const modules = files.filter(row => row.path.endsWith('.js')).flatMap(row => {
    const markers = fs.readFileSync(path.join(payload, row.path), 'utf8').match(buildModeMarker) ?? [];
    return markers.length ? [{ path: row.path, markers: [...new Set(markers)] }] : [];
  });
  const expected = mode === 'qa' ? 'HW_RELEASE_MODE_QA' : 'HW_RELEASE_MODE_PRODUCTION';
  if (modules.length !== 1 || modules[0].path !== entry || modules[0].markers.join() !== expected) {
    throw new Error('Compiled entry mode missing, mismatched or mixed with another build.');
  }
}

export function verifyStaging(stage, packageClass, expected) {
  const mode = modes[packageClass];
  const file = path.join(stage, 'staging-provenance.json');
  if (!fs.existsSync(file) || !fs.lstatSync(file).isFile()) throw new Error('Missing staging provenance.');
  const provenanceBytes = fs.readFileSync(file);
  const record = JSON.parse(provenanceBytes);
  if (record.schema !== 1 || record.status !== 'completed' || record.packageClass !== packageClass ||
      record.mode !== mode || record.staging !== fs.realpathSync(stage) ||
      record.version !== expected.version || record.source !== expected.source || record.tree !== expected.tree || record.lockfileSha256 !== expected.lockfileSha256) {
    throw new Error('Staging provenance mismatch (status, identity, mode or source).');
  }
  const expectedSteps = mode === 'source' ? ['git archive'] : ['git archive', 'tsc --noEmit', 'vite build --mode production'];
  if (!Array.isArray(record.invocation) || JSON.stringify(record.invocation.map(step => step.name)) !== JSON.stringify(expectedSteps) ||
      record.invocation.some(step => step.exit !== 0) || record.qaFlag !== (mode === 'source' ? null : mode === 'qa' ? '1' : '0')) {
    throw new Error('Staging build invocation did not complete in the required mode.');
  }
  const payload = path.join(stage, mode === 'source' ? 'source' : 'dist');
  const files = inventory(payload);
  if (JSON.stringify(files) !== JSON.stringify(record.files)) throw new Error('Staging manifest or file inventory differs from completed build.');
  if (mode === 'source') {
    if (files.find(x => x.path === 'package-lock.json')?.sha256 !== expected.lockfileSha256) throw new Error('Archived lockfile hash mismatch.');
  } else {
    verifyMode(payload, mode, files);
    if (mode === 'production' && files.some(row => /(?:^|\/)(?:private[-_]qa|qa[-_]config|qa[-_]profile)(?:[./_-]|$)/i.test(row.path))) {
      throw new Error('Private QA configuration in production staging.');
    }
    const required = packageClass === 'standalone-production'
      ? ['index.html', 'CHƠI_GAME.bat', 'CHƠI_GAME.sh', 'server.ps1', 'HUONG_DAN_CHOI_GAME.txt']
      : ['index.html', 'p2game.json'];
    if (required.some(file => !files.some(row => row.path === file))) throw new Error('Missing required package class files.');
  }
  const seal = path.join(stage, 'staging-provenance.sha256');
  if (!fs.existsSync(seal) || !fs.lstatSync(seal).isFile() ||
      fs.readFileSync(seal, 'utf8').trim() !== sha256(provenanceBytes)) {
    throw new Error('Staging manifest does not match its recorded completion checksum.');
  }
  return { payload, record };
}

function extractSource(stage, expected) {
  const source = path.join(stage, 'source');
  fs.mkdirSync(source);
  const entries = git(['ls-tree', '-rz', '--full-tree', expected.source, '--', ...sourcePaths]).split('\0').filter(Boolean);
  for (const entry of entries) {
    const [meta, file] = entry.split('\t');
    if (!/^100(?:644|755) blob /.test(meta) || restrictedPath.test(file)) throw new Error(`Unsupported source entry: ${file}`);
  }
  const tar = path.join(stage, 'source.tar');
  const args = ['archive', '--format=tar', '--output=' + tar, expected.source, '--', ...sourcePaths];
  git(args);
  python(['extract-source', tar, source]);
  fs.unlinkSync(tar);
  if (sha256(fs.readFileSync(path.join(source, 'package-lock.json'))) !== expected.lockfileSha256) throw new Error('Source lockfile mismatch.');
  return { source, step: { name: 'git archive', exit: 0 } };
}

function build(stage, source, mode, pkg) {
  const lock = readJSON(path.join(source, 'package-lock.json'));
  const modules = fs.realpathSync(path.join(repo, 'node_modules'));
  const dependencies = {};
  for (const name of Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })) {
    const installed = readJSON(path.join(modules, name, 'package.json')).version;
    if (lock.packages?.['node_modules/' + name]?.version !== installed) throw new Error(`Installed dependency version does not match lockfile: ${name}`);
    dependencies[name] = installed;
  }
  fs.symlinkSync(modules, path.join(source, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');
  const qaFlag = mode === 'qa' ? '1' : '0';
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(?:VITE_|NODE_OPTIONS$)/i.test(name)));
  Object.assign(env, { NODE_ENV: 'production', VITE_HOLLOW_WOODS_QA: qaFlag });
  const output = path.join(stage, 'dist');
  const steps = [
    { name: 'tsc --noEmit', args: [path.join(modules, 'typescript/bin/tsc'), '--noEmit'] },
    { name: 'vite build --mode production', args: [path.join(modules, 'vite/bin/vite.js'), 'build', '--mode', 'production', '--outDir', output] },
  ];
  try {
    for (const step of steps) {
      const result = spawnSync(process.execPath, step.args, { cwd: source, env, encoding: 'utf8', windowsHide: true });
      fs.writeFileSync(path.join(stage, step.name.startsWith('tsc') ? 'typecheck.log' : 'build.log'), (result.stdout ?? '') + (result.stderr ?? ''));
      if (result.error || result.status !== 0) throw new Error(`${step.name} failed. See build logs in ${stage}.`);
      step.exit = result.status;
    }
  } finally {
    fs.unlinkSync(path.join(source, 'node_modules'));
  }
  return { output, steps: steps.map(({ name, exit }) => ({ name, exit })), dependencies, qaFlag };
}

function portableProvenance(record, expected) {
  const { packageClass, mode, completedUtc, platform, node, qaFlag, files } = record;
  const { source, tree, lockfileSha256, version } = expected;
  if (!/^[a-f0-9]{40}$/.test(source) || !/^[a-f0-9]{40}$/.test(tree) || !/^[a-f0-9]{64}$/.test(lockfileSha256) ||
      !/^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(version)) {
    throw new Error('Invalid release identity.');
  }
  if (![completedUtc, platform, node].every(value => typeof value === 'string') ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(completedUtc) || !Number.isFinite(Date.parse(completedUtc)) ||
      !/^(aix|android|darwin|freebsd|haiku|linux|netbsd|openbsd|sunos|win32)$/.test(platform) ||
      !/^v\d+\.\d+\.\d+(?:-(?:rc|pre)\.\d+|-nightly\d+[a-f\d]*)?$/.test(node)) {
    throw new Error('Invalid staging toolchain metadata.');
  }
  const installedDirectDependencies = mode === 'source' ? {} : expected.installedDirectDependencies;
  if (!installedDirectDependencies || Object.entries(installedDirectDependencies).some(([name, expectedVersion]) =>
    !/^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/i.test(name) ||
    !/^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(expectedVersion) ||
    record.installedDirectDependencies?.[name] !== expectedVersion
  )) {
    throw new Error('Staging dependency versions do not match the committed lockfile.');
  }
  // Reconstruct commands from the release recipe to keep staging args and environment out of published JSON.
  const invocation = [{
    name: 'git archive',
    args: ['archive', '--format=tar', '--output=<staging>/source.tar', source, '--', ...sourcePaths],
    exit: 0,
  }];
  if (mode !== 'source') {
    invocation.push(
      { name: 'tsc --noEmit', args: ['<dependencies>/typescript/bin/tsc', '--noEmit'], exit: 0 },
      { name: 'vite build --mode production', args: ['<dependencies>/vite/bin/vite.js', 'build', '--mode', 'production', '--outDir', '<staging>/dist'], exit: 0 },
    );
  }
  return {
    schema: 2, status: 'completed', packageClass, mode, source, tree, lockfileSha256, version,
    completedUtc, platform, node, qaFlag, installedDirectDependencies, invocation, files,
  };
}

export function packageStaging(stage, packageClass, expected, outputRoot, validate = () => {}) {
  const { payload, record } = verifyStaging(stage, packageClass, expected);
  const provenance = portableProvenance(record, expected);
  validate(path.join(stage, 'source'), payload, record);
  const embedded = record.mode !== 'production';
  const releaseDir = fs.mkdtempSync(path.join(outputRoot, packageClass + '-artifact-'));
  const filename = `hollow-woods-v${provenance.version}-${packageClass}-${provenance.source.slice(0, 12)}.zip`;
  const artifact = path.join(releaseDir, filename);
  const receiptPath = path.join(releaseDir, 'artifact-receipt.json');
  const pending = path.join(releaseDir, 'candidate.pending');
  const pendingReceipt = path.join(releaseDir, 'receipt.pending');
  try {
    const operation = embedded ? 'zip-with-provenance' : 'zip-payload-only';
    python([operation, payload, pending], { input: JSON.stringify(provenance), maxBuffer: 8 * 1024 * 1024 });
    const bytes = fs.statSync(pending).size;
    const sha = sha256(fs.readFileSync(pending));
    const archiveEntries = provenance.files.length + Number(embedded);
    const receipt = {
      ...provenance, artifact: filename, bytes, sha256: sha, archiveEntries,
      provenanceLocation: embedded ? 'embedded' : 'external',
    };
    fs.writeFileSync(pendingReceipt, JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx' });
    fs.linkSync(pendingReceipt, receiptPath);
    try {
      // Publish the exact bytes verified above after the receipt is in place.
      fs.linkSync(pending, artifact);
    } catch (error) {
      fs.unlinkSync(receiptPath);
      throw error;
    }
    // Local command results retain the paths used by build_qa_private.ps1 -Serve.
    const { mode, source, tree, lockfileSha256, version } = provenance;
    return { artifact, packageClass, mode, source, tree, lockfileSha256, version, bytes, sha256: sha,
      staging: stage, files: archiveEntries, receipt: receiptPath };
  } finally {
    if (fs.existsSync(pending)) fs.unlinkSync(pending);
    if (fs.existsSync(pendingReceipt)) fs.unlinkSync(pendingReceipt);
  }
}

export function runRelease(packageClass, prepare = () => {}, validate = () => {}) {
  const args = process.argv.slice(2 + (process.argv[2] === packageClass ? 1 : 0));
  const flags = new Map();
  for (let i = 0; i < args.length; i += 2) {
    if (!['--source', '--output-root', '--staging'].includes(args[i]) || !args[i + 1] || flags.has(args[i])) {
      throw new Error('Usage: --source <full commit SHA> --output-root <absolute external directory> [--staging <existing staging directory>]');
    }
    flags.set(args[i], args[i + 1]);
  }
  const expected = pin(flags.get('--source'));
  if (git(['rev-parse', 'HEAD']) !== expected.source ||
      git(['diff', '--name-only', expected.source, '--', ...sourcePaths])) {
    throw new Error('Commit the release inputs first and provide their exact current HEAD.');
  }
  const root = externalDirectory(flags.get('--output-root'));
  const mode = modes[packageClass];
  fs.mkdirSync(root, { recursive: true });
  let stage;
  if (flags.has('--staging')) {
    stage = externalDirectory(flags.get('--staging'));
  } else {
    stage = fs.mkdtempSync(path.join(root, packageClass + '-'));
    const { source, step } = extractSource(stage, expected);
    const pkg = readJSON(path.join(source, 'package.json'));
    const result = mode === 'source' ? { output: source, steps: [], qaFlag: null, dependencies: {} } : build(stage, source, mode, pkg);
    prepare(source, result.output);
    const record = {
      schema: 1, status: 'completed', packageClass, mode, version: pkg.version, source: expected.source,
      tree: expected.tree, lockfileSha256: expected.lockfileSha256, staging: fs.realpathSync(stage),
      completedUtc: new Date().toISOString(), platform: process.platform, node: process.version, qaFlag: result.qaFlag,
      installedDirectDependencies: result.dependencies, invocation: [step, ...result.steps], files: inventory(result.output),
    };
    if (mode !== 'source') verifyMode(result.output, mode, record.files);
    const provenance = JSON.stringify(record, null, 2) + '\n';
    fs.writeFileSync(path.join(stage, 'staging-provenance.json'), provenance, { flag: 'wx' });
    fs.writeFileSync(path.join(stage, 'staging-provenance.sha256'), sha256(provenance) + '\n', { flag: 'wx' });
  }
  const receipt = packageStaging(stage, packageClass, expected, root, validate);
  console.log(JSON.stringify(receipt, null, 2));
  return receipt;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const mode = process.argv[2];
  if (!['private-qa', 'source-code'].includes(mode)) throw new Error('Expected private-qa or source-code.');
  runRelease(mode);
}
