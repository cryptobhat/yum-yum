import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

/** Resolve `p` against `root` and refuse anything that escapes `root`. */
export function resolveInside(root, p, label = 'path') {
  const base = path.resolve(root);
  const abs = path.resolve(base, String(p ?? ''));
  const rel = path.relative(base, abs);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`${label} must stay inside the project folder (got: ${p})`);
  }
  return abs;
}

export async function readEnvKey(studioRoot, envName) {
  if (process.env[envName]?.trim()) return process.env[envName].trim();
  try {
    const raw = await fs.readFile(path.join(studioRoot, '.env'), 'utf8');
    const m = raw.match(new RegExp(`^${envName}=(.*)$`, 'm'));
    return m ? m[1].trim() : '';
  } catch {
    return '';
  }
}

/** Folder every finished render is copied to: ~/Downloads/YumYum by default. */
export function exportRoot() {
  return process.env.YUMYUM_EXPORT_DIR?.trim() || path.join(os.homedir(), 'Downloads', 'YumYum');
}

export function windowsSafeName(raw, fallback = 'project') {
  const s = String(raw || '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '')
    .slice(0, 60);
  return s || fallback;
}

export async function readProjectName(projectDir) {
  try {
    const meta = JSON.parse(await fs.readFile(path.join(projectDir, 'project.json'), 'utf8'));
    return meta.name || path.basename(projectDir);
  } catch {
    return path.basename(projectDir);
  }
}

export async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return out;
}
