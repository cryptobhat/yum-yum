import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { exportRoot, readProjectName, windowsSafeName } from './util.mjs';

const execFileAsync = promisify(execFile);
const QUALITIES = ['draft', 'standard', 'looks', 'delivery'];

function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/** Copy a finished file into ~/Downloads/YumYum/<Project Name>/ with a timestamp so no version is lost. */
export async function copyToExports(projectDir, filePath) {
  const projectName = windowsSafeName(await readProjectName(projectDir));
  const dir = path.join(exportRoot(), projectName);
  await fs.mkdir(dir, { recursive: true });
  const ext = path.extname(filePath);
  const base = path.basename(filePath, ext);
  const dest = path.join(dir, `${base}_${stamp()}${ext}`);
  await fs.copyFile(filePath, dest);
  return dest;
}

/**
 * The one render pipeline (used by the Export button and by the agent's render tool):
 * HyperFrames parallel render -> faststart remux (or QSV / x264 encode) -> output/<file> -> copy to exports.
 */
export async function renderComposition({ projectDir, studioRoot, filename = 'video.mp4', quality = 'standard', workers }) {
  const safeName = String(filename || 'video.mp4').replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '') || 'video.mp4';
  const outName = safeName.toLowerCase().endsWith('.mp4') ? safeName : `${safeName}.mp4`;
  const q = QUALITIES.includes(quality) ? quality : 'standard';
  const autoWorkers = Math.min(6, Math.max(2, (os.cpus()?.length || 4) - 2));
  const w = Number.isInteger(workers) && workers >= 1 ? Math.min(8, workers) : autoWorkers;

  const workspaceDir = path.join(projectDir, 'workspace');
  const outputDir = path.join(projectDir, 'output');
  await fs.mkdir(outputDir, { recursive: true });
  // Unique temp name so two renders of one project never clobber each other
  const rawPath = path.join(outputDir, `_raw_${Date.now().toString(36)}_${outName}`);
  const outPath = path.join(outputDir, outName);

  const html = await fs.readFile(path.join(workspaceDir, 'index.html'), 'utf8').catch(() => '');
  const durSec = Number((html.match(/data-duration="([\d.]+)"/) || [])[1] || 10);
  // Scale the timeout with video length: 3 min floor, ~25 s of budget per video second, 30 min cap
  const renderTimeout = Math.min(30 * 60000, Math.max(180000, durSec * 25000 * (q === 'delivery' ? 2 : 1)));

  const hfDir = path.join(studioRoot, 'node_modules', 'hyperframes', 'bin');
  if (html.includes('fonts.googleapis.com')) {
    await execFileAsync('node', [path.join(hfDir, 'hyperframes-localize-fonts.mjs'), workspaceDir], { cwd: studioRoot, timeout: 30000 }).catch(() => {});
  }

  try {
    await execFileAsync(
      'node',
      [path.join(hfDir, 'hyperframes.mjs'), 'render', workspaceDir, '--output', rawPath, '--quality', q, '--workers', String(w), '--experimental-fast-capture'],
      { cwd: studioRoot, timeout: renderTimeout, maxBuffer: 20 * 1024 * 1024 }
    );

    let encoder = 'copy';
    try {
      await execFileAsync('ffmpeg', ['-y', '-i', rawPath, '-c', 'copy', '-movflags', '+faststart', outPath], { timeout: 120000 });
    } catch {
      try {
        encoder = 'h264_qsv';
        await execFileAsync('ffmpeg', ['-y', '-i', rawPath, '-c:v', 'h264_qsv', '-preset', 'veryfast', '-global_quality', '20', '-pix_fmt', 'nv12', '-movflags', '+faststart', '-c:a', 'aac', outPath], { timeout: renderTimeout });
      } catch {
        encoder = 'libx264';
        await execFileAsync('ffmpeg', ['-y', '-i', rawPath, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-c:a', 'aac', outPath], { timeout: renderTimeout });
      }
    }

    const st = await fs.stat(outPath).catch(() => ({ size: 0 }));
    let durationSec = null;
    try {
      const { stdout } = await execFileAsync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', outPath], { timeout: 15000 });
      const d = Number(stdout.trim());
      if (Number.isFinite(d)) durationSec = Number(d.toFixed(2));
    } catch {}

    const exportPath = await copyToExports(projectDir, outPath).catch(() => null);
    return {
      ok: true,
      file: outName,
      outPath,
      exportPath,
      sizeKB: Math.round(st.size / 1024),
      durationSec,
      encoder,
      quality: q
    };
  } finally {
    await fs.rm(rawPath, { force: true }).catch(() => {});
  }
}
