import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const hubRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workRoot = path.resolve(hubRoot, '..');
const gameSrcRoot = path.resolve(process.env.GAME_SRC_ROOT || path.join(workRoot, 'game-src'));
const siteDir = path.join(hubRoot, 'site');

async function exists(p) {
  try { await fs.access(p); return true; } catch { return false; }
}

const repoName = (process.env.CALLER_REPO || 'game').split('/').pop();
const rawId = (process.env.GAME_ID || repoName).trim().toLowerCase().replace(/[^a-z0-9-_]+/g, '-').replace(/^-|-$/g, '');
if (!rawId) throw new Error('Could not determine game_id.');

const distRel = process.env.GAME_DIST_DIR || 'dist';
const srcDir = path.resolve(gameSrcRoot, distRel);
if (!(await exists(srcDir))) {
  throw new Error(`dist_dir not found: ${srcDir}`);
}

const isWip = String(process.env.GAME_IS_WIP || '').toLowerCase() === 'true';
const targetDir = isWip ? path.join(siteDir, rawId, 'wip') : path.join(siteDir, rawId);

// When publishing stable, preserve an existing wip/ subfolder if present.
if (isWip) {
  await fs.rm(targetDir, {recursive: true, force: true});
  await fs.mkdir(targetDir, {recursive: true});
} else {
  await fs.mkdir(targetDir, {recursive: true});
  for (const entry of await fs.readdir(targetDir)) {
    if (entry === 'wip') continue;
    await fs.rm(path.join(targetDir, entry), {recursive: true, force: true});
  }
}

await fs.cp(srcDir, targetDir, {recursive: true});

// Optional thumbnail: use explicit path if provided, otherwise auto-detect common filenames.
let thumbRel = (process.env.GAME_THUMBNAIL || '').trim().replace(/^\.?\//, '');
if (thumbRel && !(await exists(path.join(targetDir, thumbRel)))) {
  console.warn(`Specified thumbnail not found in dist_dir: ${thumbRel}`);
  thumbRel = '';
}
if (!thumbRel) {
  const candidates = ['thumb.png', 'thumb.jpg', 'thumb.webp', 'thumbnail.png', 'cover.png', 'preview.png', 'assets/thumb.png', 'assets/favicon.svg', 'favicon.svg'];
  for (const c of candidates) {
    if (await exists(path.join(targetDir, c))) { thumbRel = c; break; }
  }
}

const manifestPath = path.join(siteDir, 'games.json');
let manifest = {games: []};
if (await exists(manifestPath)) {
  try { manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8')); } catch {}
}
if (!Array.isArray(manifest.games)) manifest.games = [];

const prettyTitle = rawId.replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
const existing = manifest.games.find(g => g.id === rawId) || {id: rawId};
const urlPrefix = isWip ? `./${rawId}/wip/` : `./${rawId}/`;

const updated = {
  ...existing,
  id: rawId,
  title: (process.env.GAME_TITLE || '').trim() || existing.title || prettyTitle,
  repo: process.env.CALLER_REPO || existing.repo || '',
  updatedAt: new Date().toISOString()
};

if (isWip) {
  updated.wipUrl = `./${rawId}/wip/`;
  updated.wipSha = (process.env.CALLER_SHA || '').slice(0, 7);
  updated.wipUpdatedAt = updated.updatedAt;
  if (!updated.url) updated.url = updated.wipUrl;
  if (!updated.thumbnail && thumbRel) updated.thumbnail = `${urlPrefix}${thumbRel}`;
} else {
  updated.url = `./${rawId}/`;
  updated.branch = process.env.CALLER_BRANCH || 'main';
  updated.sha = (process.env.CALLER_SHA || '').slice(0, 7);
  if (thumbRel) updated.thumbnail = `${urlPrefix}${thumbRel}`;
}

manifest.games = [updated, ...manifest.games.filter(g => g.id !== rawId)];
manifest.updatedAt = updated.updatedAt;

await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
console.log(`Registered "${updated.title}" (${rawId}) [${isWip ? 'WIP' : 'STAGING'}] -> ${isWip ? updated.wipUrl : updated.url}`);
