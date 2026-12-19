/**
 * Builds the per-request context the agent gets for free (canvas, assets, story bible, lessons, mode),
 * so it doesn't spend 2-3 slow tool round-trips listing assets and reading files before every edit.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { loadBible, summarizeBible } from './storyBible.mjs';

export const MODE_RULES = {
  auto: 'MODE: AUTO-EDIT. Do the whole job now, end to end. Never ask questions or for confirmation. Final reply: one short line.',
  ask: 'MODE: ASK-PERMISSION. Do NOT change, create, generate, download or render anything yet; you may only read/inspect. Reply ONLY with a numbered plan (max 6 short lines) of exactly what you will change, then a final line "Approve to run." No questions, no options.'
};

async function readJson(p) {
  try { return JSON.parse(await fs.readFile(p, 'utf8')); } catch { return null; }
}

export async function buildProjectContext(projectDir, { mode = 'auto' } = {}) {
  const ws = path.join(projectDir, 'workspace');
  const assetsDir = path.join(ws, 'assets');
  const [html, entries, outputs, bible, lessons] = await Promise.all([
    fs.readFile(path.join(ws, 'index.html'), 'utf8').catch(() => ''),
    fs.readdir(assetsDir, { withFileTypes: true }).catch(() => []),
    fs.readdir(path.join(projectDir, 'output')).catch(() => []),
    loadBible(projectDir),
    fs.readFile(path.join(projectDir, 'lessons.md'), 'utf8').catch(() => '')
  ]);

  const attr = (n, d) => (html.match(new RegExp(`data-${n}="([\\d.]+)"`)) || [])[1] || d;
  const isStarter = html.includes('class="rule"') && html.length < 4000;
  const canvas = `${attr('width', 1920)}x${attr('height', 1080)}, ${attr('duration', 5)}s, ${attr('fps', 30)}fps, index.html ${(html.length / 1024).toFixed(1)} KB${isStarter ? ' (blank starter — build fresh)' : ''}`;

  const files = entries.filter((e) => e.isFile() && !e.name.startsWith('.') && !e.name.startsWith('_raw_')).map((e) => e.name);
  const assetLines = [];
  for (const f of files.slice(0, 40)) {
    const info = await readJson(path.join(assetsDir, '.cache', `${f}.json`));
    assetLines.push(info ? `${f} (${[info.durationSec && `${info.durationSec}s`, info.video, info.hasAudio ? 'audio' : ''].filter(Boolean).join(', ')})` : f);
  }
  if (files.length > 40) assetLines.push(`…and ${files.length - 40} more`);

  const parts = [
    '[Project context — already loaded; do not re-list assets or re-read unless you need file contents]',
    MODE_RULES[mode] || MODE_RULES.auto,
    `Canvas: ${canvas}`,
    `Assets (workspace/assets/): ${assetLines.length ? assetLines.join('; ') : 'none'}`,
    `Renders (output/): ${outputs.filter((f) => f.endsWith('.mp4') && !f.startsWith('_raw_')).join(', ') || 'none'}`
  ];
  const bibleText = summarizeBible(bible);
  parts.push(bibleText ? `Story bible (locked — reuse exactly):\n${bibleText}` : 'Story bible: empty (create one with set_story_bible before generating any character/AI visuals or VO).');
  if (lessons.trim()) parts.push(`Project lessons:\n${lessons.trim().slice(-1500)}`);
  return parts.join('\n');
}

export function wrapRequest(context, message) {
  return `${context}\n\n[User request]\n${message}`;
}
