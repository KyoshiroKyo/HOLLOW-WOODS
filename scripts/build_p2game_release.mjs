/** Package an isolated, committed P2Game production candidate. */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runRelease } from './release_candidate.mjs';

const ROOT_DIR = process.cwd();

export function readReleaseMetadata(rootDir = ROOT_DIR) {
  const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, 'p2game.json'), 'utf8'));
  const { version } = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  const { avatar, icon, cover, background, screenshots } = manifest.assets;
  if (!Array.isArray(screenshots)) {
    throw new Error('p2game.json: assets.screenshots must be an array');
  }
  const media = [...new Set([avatar, icon, cover, background, ...screenshots])];
  for (const asset of media) {
    if (typeof asset !== 'string' || !asset.startsWith('media/') || path.posix.normalize(asset) !== asset || asset.includes('\\')) {
      throw new Error(`p2game.json: invalid media path ${JSON.stringify(asset)}`);
    }
    const file = path.join(rootDir, 'public', asset);
    if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
      throw new Error(`p2game.json: missing public/${asset}`);
    }
  }
  return { manifest: { ...manifest, version: version || manifest.version }, media };
}

function prepareP2Game(source, dist) {
  const { manifest, media } = readReleaseMetadata(source);
  fs.writeFileSync(path.join(dist, 'p2game.json'), JSON.stringify(manifest, null, 2) + '\n');
  for (const relative of media) {
    if (!fs.statSync(path.join(dist, relative), { throwIfNoEntry: false })?.isFile()) {
      throw new Error(`Missing staged P2Game media: ${relative}`);
    }
  }

  // Keep the historical P2Game archive exclusions inside the isolated staging tree.
  function removeExcluded(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory() && ['maps', 'store'].includes(entry.name)) {
        fs.rmSync(full, { recursive: true });
      } else if (entry.isDirectory()) {
        removeExcluded(full);
      } else if (/\.(?:bak|tmp|rar|zip|7z|tar|gz|psd|aseprite|log)$/i.test(entry.name) || entry.name.includes('screen_03_crafting_journal')) {
        fs.unlinkSync(full);
      }
    }
  }
  removeExcluded(dist);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  runRelease('p2game-production', prepareP2Game, (_source, dist, record) => {
    const validator = fileURLToPath(new URL('./validate_p2game_build.mjs', import.meta.url));
    const result = spawnSync(process.execPath, [validator, record.version, dist], { cwd: _source, encoding: 'utf8' });
    const report = path.join(record.staging, 'p2game-validator.json');
    fs.writeFileSync(report, result.stdout ?? '');
    if (result.error || result.status !== 0) throw new Error(`P2Game validator failed. See ${report}.`);
  });
}
