#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { chromium } from 'playwright-core';
import { runGoogleFlow, runChatGptImage, runSarvamVo, runGnaniVo } from '../../src/flowAutomation.js';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_STUDIO_ROOT = path.resolve(__dirname, '..', '..');

const VALID_SARVAM_V3_SPEAKERS = [
  'aditya', 'ritu', 'ashutosh', 'priya', 'neha', 'rahul', 'pooja', 'rohan',
  'simran', 'kavya', 'amit', 'dev', 'ishita', 'shreya', 'ratan', 'varun',
  'manan', 'sumit', 'roopa', 'kabir', 'aayan', 'shubh', 'advait', 'anand',
  'tanya', 'tarun'
];

const COLOR_GRADE_PRESETS = {
  cinematic_warm: 'eq=contrast=1.08:brightness=0.01:saturation=1.12,colorbalance=rs=0.05:gs=0.02:bs=-0.04:rm=0.03:bm=-0.02',
  moody_dark: 'eq=contrast=1.16:brightness=-0.05:saturation=0.88,colorbalance=bs=0.06:bm=0.03:rs=-0.03,vignette=PI/5',
  clean_vibrant: 'eq=contrast=1.06:brightness=0.02:saturation=1.18,unsharp=5:5:0.4:5:5:0.0',
  vintage_film: 'eq=contrast=0.96:brightness=0.02:saturation=0.84,colorbalance=rs=0.06:gs=0.03:bs=-0.05,noise=alls=8:allf=t',
  natural_fix: 'eq=contrast=1.04:brightness=0.01:saturation=1.05'
};

function makeSafeSlug(raw, maxLen = 24) {
  const cleaned = String(raw || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, maxLen);
  return cleaned || `clip_${Date.now().toString(36).slice(-5)}`;
}

async function readEnvKey(studioRoot, envName) {
  if (process.env[envName]?.trim()) return process.env[envName].trim();
  try {
    const raw = await fs.readFile(path.join(studioRoot, '.env'), 'utf8');
    const m = raw.match(new RegExp(`^${envName}=(.+)$`, 'm'));
    return m ? m[1].trim() : '';
  } catch {
    return '';
  }
}

function splitSarvamChunks(text, maxLen = 450) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const sentences = clean.match(/[^.!?]+[.!?]*\s*/g) || [clean];
  const chunks = [];
  let cur = '';
  for (const s of sentences) {
    if ((cur + s).length <= maxLen) {
      cur += s;
    } else {
      if (cur.trim()) chunks.push(cur.trim());
      if (s.length > maxLen) {
        for (let i = 0; i < s.length; i += maxLen) {
          const piece = s.slice(i, i + maxLen).trim();
          if (piece) chunks.push(piece);
        }
        cur = '';
      } else {
        cur = s;
      }
    }
  }
  if (cur.trim()) chunks.push(cur.trim());
  return chunks;
}

export async function sarvamTtsToWav({ studioRoot = DEFAULT_STUDIO_ROOT, text, outPath, speaker = 'priya', languageCode = 'en-IN', pace = 1.0 }) {
  const apiKey = await readEnvKey(studioRoot, 'SARVAM_API_KEY');
  if (!apiKey) return null;
  const chunks = splitSarvamChunks(text, 450);
  if (!chunks.length) throw new Error('Empty text for Sarvam TTS');

  const safeSpeaker = VALID_SARVAM_V3_SPEAKERS.includes(String(speaker || '').toLowerCase())
    ? String(speaker).toLowerCase()
    : 'priya';

  const partFiles = [];
  for (let i = 0; i < chunks.length; i++) {
    const res = await fetch('https://api.sarvam.ai/text-to-speech', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': apiKey
      },
      body: JSON.stringify({
        inputs: [chunks[i]],
        target_language_code: languageCode || 'en-IN',
        speaker: safeSpeaker,
        model: 'bulbul:v3',
        pace: Math.max(0.5, Math.min(2.0, Number(pace) || 1.0))
      })
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Sarvam TTS API ${res.status}: ${errText.slice(0, 220)}`);
    }
    const data = await res.json();
    const b64 = data?.audios?.[0];
    if (!b64) throw new Error('Sarvam TTS API returned no audio');
    const wavBuf = Buffer.from(b64, 'base64');
    if (chunks.length === 1) {
      await fs.writeFile(outPath, wavBuf);
      return { provider: 'sarvam', model: 'bulbul:v3', speaker: safeSpeaker, languageCode: languageCode || 'en-IN' };
    }
    const partPath = `${outPath}.part${i}.wav`;
    await fs.writeFile(partPath, wavBuf);
    partFiles.push(partPath);
  }

  const listPath = `${outPath}.concat.txt`;
  await fs.writeFile(listPath, partFiles.map((p) => `file '${p.replace(/\\/g, '/')}'`).join('\n'), 'utf8');
  try {
    await execFileAsync('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', listPath, '-c', 'copy', outPath], { timeout: 60000 });
  } finally {
    await fs.unlink(listPath).catch(() => {});
    for (const p of partFiles) await fs.unlink(p).catch(() => {});
  }
  return { provider: 'sarvam', model: 'bulbul:v3', speaker: safeSpeaker, languageCode: languageCode || 'en-IN' };
}

export const CREATIVE_TOOLS = [
  {
    name: 'generate_talking_head',
    description: 'Open Google Flow in the user logged-in Chrome browser (via CDP) and fill a prompt to generate a talking head or AI video clip.',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'Detailed prompt for Google Flow video/talking-head generation' }
      },
      required: ['prompt']
    }
  },
  {
    name: 'generate_image',
    description: 'Open ChatGPT web in the user logged-in Chrome browser (via CDP) and submit an image generation prompt using their existing subscription.',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'Detailed image generation prompt for ChatGPT' }
      },
      required: ['prompt']
    }
  },
  {
    name: 'render_hyperframes',
    description: 'Render workspace/index.html to an MP4 video file using HyperFrames and FFmpeg (parallel workers + fast capture + faststart). Use quality="draft" for quick previews, "standard" (default) for fast crisp exports, or "delivery" for final master.',
    inputSchema: {
      type: 'object',
      properties: {
        filename: { type: 'string', description: 'Output filename inside output/ (default: video.mp4)' },
        quality: { type: 'string', enum: ['draft', 'standard', 'looks', 'delivery'], description: 'Render quality preset (default: standard; use draft for 2-3x faster previews)' },
        workers: { type: 'number', description: 'Parallel render workers (default: auto based on CPU cores, up to 6)' }
      }
    }
  },
  {
    name: 'ffmpeg_probe',
    description: 'Inspect duration, resolution, fps, and streams of a media file using ffprobe.',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: { type: 'string', description: 'Relative path inside project (e.g. workspace/assets/clip.mp4 or output/video.mp4)' }
      },
      required: ['filePath']
    }
  },
  {
    name: 'color_grade_video',
    description: 'Apply professional FFmpeg color grading to a video ONLY when requested by the user. Pass either a preset name (cinematic_warm, moody_dark, clean_vibrant, vintage_film, natural_fix) or a custom FFmpeg -vf filter string.',
    inputSchema: {
      type: 'object',
      properties: {
        inputPath: { type: 'string', description: 'Original/source video path (e.g. workspace/assets/a.mp4)' },
        vf: { type: 'string', description: 'Preset name (cinematic_warm, moody_dark, clean_vibrant, vintage_film, natural_fix) OR custom FFmpeg -vf filter string' },
        outputPath: { type: 'string', description: 'Output path (default: workspace/assets/graded.mp4)' }
      },
      required: ['inputPath', 'vf']
    }
  },
  {
    name: 'auto_mix_audio',
    description: 'Pro broadcast audio mixer: automatically ducks BGM under voiceover (sidechaincompress), normalizes loudness (-14 LUFS), and either muxes onto videoPath (if provided) or outputs an audio-only mix (e.g. workspace/assets/mix.mp3).',
    inputSchema: {
      type: 'object',
      properties: {
        videoPath: { type: 'string', description: 'Optional input video path (e.g. output/video.mp4). Omit to generate an audio-only mix file.' },
        voicePath: { type: 'string', description: 'Voiceover audio path (e.g. workspace/assets/vo_priya.wav)' },
        bgmPath: { type: 'string', description: 'Background music path (e.g. workspace/assets/bgm.mp3)' },
        outputPath: { type: 'string', description: 'Output MP4 or MP3 path (default: output/video_final.mp4 or workspace/assets/mix.mp3)' }
      }
    }
  },
  {
    name: 'ffmpeg_run',
    description: 'Run FFmpeg with custom arguments for trimming, audio mixing, concatenation, or format conversion. Automatically guards against self-stitching and returns durationSec.',
    inputSchema: {
      type: 'object',
      properties: {
        args: {
          type: 'array',
          items: { type: 'string' },
          description: 'Arguments passed directly to ffmpeg (e.g. ["-y", "-i", "workspace/assets/in.mp4", "-t", "5", "workspace/assets/out.mp4"])'
        }
      },
      required: ['args']
    }
  },
  {
    name: 'generate_vo_sarvam',
    description: 'Generate natural Indian/English voiceover audio (WAV) directly via Sarvam AI bulbul:v3 REST API when SARVAM_API_KEY is configured (falls back to Studio Chrome if no API key).',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Voiceover script text (English, Hindi, Kannada, Tamil, Telugu, etc.)' },
        speaker: { type: 'string', description: 'Sarvam bulbul:v3 speaker (default: priya; e.g. aditya, kavya, kabir, shreya, dev, ritu, rohan, simran, ashutosh)' },
        languageCode: { type: 'string', description: 'Language code (default: en-IN; e.g. kn-IN, hi-IN, ta-IN, te-IN)' },
        pace: { type: 'number', description: 'Speech pace 0.5 to 2.0 (default: 1.0)' },
        filename: { type: 'string', description: 'Output filename inside workspace/assets/ (default: sarvam_vo.wav)' }
      },
      required: ['text']
    }
  },
  {
    name: 'generate_vo_gnani',
    description: 'Open Gnani.ai (Vachana TTS) in Studio Chrome and fill the voiceover script.',
    inputSchema: {
      type: 'object',
      properties: { text: { type: 'string', description: 'Voiceover script text' } },
      required: ['text']
    }
  },
  {
    name: 'generate_vo_versions',
    description: 'Generate 4 distinct Sarvam AI (bulbul:v3) voiceover versions tailored to the video purpose/brand tone so the user can audition and pick the best voice. Pass 4 suitable speakers from: priya, aditya, kavya, kabir, shreya, dev, ritu, rohan, simran, ashutosh, neha, rahul, pooja, amit, ishita, ratan, varun, manan, sumit, roopa, aayan, shubh, advait, anand, tanya, tarun.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Voiceover script text' },
        prefix: { type: 'string', description: 'Filename prefix (default: vo)' },
        languageCode: { type: 'string', description: 'Language code (default: en-IN; e.g. kn-IN, hi-IN, ta-IN)' },
        speakers: {
          type: 'array',
          items: { type: 'string' },
          description: '4 Sarvam bulbul:v3 speakers chosen smartly for the brand/prompt (e.g. ["priya","aditya","kavya","kabir"])'
        }
      },
      required: ['text']
    }
  },
  {
    name: 'generate_sfx',
    description: 'Generate or fetch ANY sound effect needed for the video (whoosh, pop, riser, boom, chime, click, or any custom sound like camera shutter, typing, crowd cheer, thunder, glitch) into workspace/assets/.',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'Any sound effect description (e.g. "whoosh", "camera shutter", "keyboard typing", "epic bass drop")' },
        durationSec: { type: 'number', description: 'Target duration in seconds (default: 2)' },
        filename: { type: 'string', description: 'Optional output filename' }
      },
      required: ['prompt']
    }
  },
  {
    name: 'generate_music_versions',
    description: 'Fetch real royalty-free instrumental BGM tracks matching a mood/language (e.g. "emotional kannada flute instrumental") into workspace/assets/ via yt-dlp.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Music mood & language (e.g. "emotional kannada flute bgm instrumental no copyright")' },
        durationSec: { type: 'number', description: 'Target duration in seconds (default: 60)' },
        filename: { type: 'string', description: 'Optional output filename (default: bgm.mp3)' }
      },
      required: ['query']
    }
  },
  {
    name: 'download_youtube',
    description: 'Download a YouTube video and extract its audio (.mp3) into workspace/assets/ using bundled yt-dlp.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'YouTube video URL' },
        audioOnly: { type: 'boolean', description: 'If true, extract audio only (default: false — downloads video + extracts audio)' }
      },
      required: ['url']
    }
  },
  {
    name: 'search_pinterest',
    description: 'Search Pinterest for visual/design/ad references and return matching image URLs & links.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Visual search query (e.g. "minimalist skincare ad poster")' }
      },
      required: ['query']
    }
  },
  {
    name: 'search_google',
    description: 'Search Google/web for brand info, trends, lyrics, or reference links.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query' }
      },
      required: ['query']
    }
  },
  {
    name: 'research_competitor_ads',
    description: 'On-demand competitor ad research using Meta Official Ad Library API (when META_AD_LIBRARY_TOKEN is set) plus public Ad Library URL & web search. Invoke ONLY when competitor/ad research is requested or planning a new campaign.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Competitor brand name or niche keyword' },
        country: { type: 'string', description: '2-letter country code (default: IN)' },
        limit: { type: 'number', description: 'Max ads to return (default: 10, max: 25)' }
      },
      required: ['query']
    }
  },
  {
    name: 'analyze_video_frames',
    description: 'Extract key frames (max 8) from a video file (e.g. workspace/assets/edited.mp4) OR from workspace/index.html composition timeline into workspace/assets/frames/ for mandatory frame-by-frame QC and ad pacing analysis.',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: { type: 'string', description: 'Relative path (e.g. workspace/assets/edited.mp4 or workspace/index.html)' },
        maxFrames: { type: 'number', description: 'Max frames to extract (default: 6, max: 8 for token efficiency)' }
      },
      required: ['filePath']
    }
  },
  {
    name: 'transcribe_audio',
    description: 'Transcribe speech from any uploaded/YouTube video or audio file with exact word-level timestamps (supports Kannada kn, Hindi hi, Tamil ta, Telugu te, English en, or auto). Use this to find exact filler ("aa/um") timestamps and sync captions.',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: { type: 'string', description: 'Relative path (e.g. workspace/assets/a.mp4)' },
        language: { type: 'string', description: 'Optional ISO code (kn, hi, ta, te, en, or auto)' }
      },
      required: ['filePath']
    }
  },
  {
    name: 'analyze_audio',
    description: 'Analyze an uploaded or downloaded video/audio file: extracts duration, volume levels (mean/max dB), silence/speech segments, and speech/music summary.',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: { type: 'string', description: 'Relative path (e.g. workspace/assets/clip.mp4)' }
      },
      required: ['filePath']
    }
  },
  {
    name: 'generate_tts',
    description: 'Generate voiceover audio (WAV) into workspace/assets/. Automatically uses Sarvam AI bulbul:v3 when SARVAM_API_KEY is set (falls back to Windows Speech only if no API key).',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Spoken script text' },
        filename: { type: 'string', description: 'Output filename (default: voiceover.wav)' },
        speaker: { type: 'string', description: 'Sarvam bulbul:v3 speaker (default: priya)' },
        languageCode: { type: 'string', description: 'Language code (default: en-IN; e.g. kn-IN, hi-IN)' },
        rate: { type: 'number', description: 'Speech rate adjustment from -5 (slower) to +5 (faster), default 0' }
      },
      required: ['text']
    }
  },
  {
    name: 'list_assets',
    description: 'List all uploaded/generated media files in workspace/assets/ and rendered videos in output/.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'save_lesson',
    description: 'Save a concise 1-line learned preference or mistake fix to engine/lessons.md whenever the user corrects you or states a permanent style preference, so YumYum improves across all future jobs.',
    inputSchema: {
      type: 'object',
      properties: {
        rule: { type: 'string', description: 'Short 1-line rule to remember permanently (max 160 chars)' }
      },
      required: ['rule']
    }
  },
  {
    name: 'list_skills',
    description: 'List available local video-making skills (playbooks) in skills/.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'use_skill',
    description: 'Read a local video-making skill guide (skills/<name>/SKILL.md) to follow its exact production workflow.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Skill folder name (e.g. reel-pipeline, talking-head-edit, hyperframes-motion, copy-agent, competitor-research, video-qc)' }
      },
      required: ['name']
    }
  }
];

async function findSystemBrowserExe() {
  const candidates = [
    'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
  ];
  for (const exe of candidates) {
    try { await fs.access(exe); return exe; } catch {}
  }
  return undefined;
}

async function captureHtmlFrames({ htmlPath, framesDir, maxF }) {
  const html = await fs.readFile(htmlPath, 'utf8');
  const w = Number((html.match(/data-width="(\d+)"/) || [])[1] || 1920);
  const h = Number((html.match(/data-height="(\d+)"/) || [])[1] || 1080);
  const dur = Math.max(1, Number((html.match(/data-duration="([\d.]+)"/) || [])[1] || 10));
  const stamp = Date.now().toString(36).slice(-3);

  const executablePath = await findSystemBrowserExe();
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  try {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 0.5 });
    await page.goto(`file:///${htmlPath.replace(/\\/g, '/')}`, { waitUntil: 'load', timeout: 30000 });
    await page.waitForTimeout(300);

    const extracted = [];
    for (let i = 0; i < maxF; i++) {
      const t = maxF === 1 ? 0 : Number(((dur * i) / (maxF - 1)).toFixed(2));
      const seekTime = Math.min(Math.max(0.05, t), Math.max(0.05, dur - 0.1));
      await page.evaluate((sec) => {
        document.getAnimations().forEach((a) => {
          a.pause();
          a.currentTime = sec * 1000;
        });
        document.querySelectorAll('video').forEach((v) => {
          try { v.pause(); v.currentTime = sec; } catch {}
        });
      }, seekTime);
      await page.waitForTimeout(80);
      const fname = `qc_${stamp}_${String(i + 1).padStart(2, '0')}_${seekTime}s.jpg`;
      await page.screenshot({ path: path.join(framesDir, fname), type: 'jpeg', quality: 75 });
      extracted.push(`./assets/frames/${fname}`);
    }
    return { ok: true, source: 'html-preview', durationSec: dur, resolution: `${w}x${h}`, frames: extracted };
  } finally {
    await browser.close();
  }
}

export async function executeCreativeTool({
  name,
  args = {},
  projectDir = process.env.STUDIO_PROJECT_DIR || process.cwd() || DEFAULT_STUDIO_ROOT,
  studioRoot = DEFAULT_STUDIO_ROOT,
  cdpUrl = process.env.CHROME_CDP_URL || 'http://127.0.0.1:9222'
}) {
  const PROJECT_ROOT = projectDir;
  const WORKSPACE_DIR = path.join(PROJECT_ROOT, 'workspace');
  const ASSETS_DIR = path.join(WORKSPACE_DIR, 'assets');
  const OUTPUT_DIR = path.join(PROJECT_ROOT, 'output');
  const SKILLS_DIR = path.join(studioRoot, 'skills');
  const YTDLP_BIN = path.join(studioRoot, 'tools', 'yt-dlp.exe');

  if (name === 'generate_talking_head') {
    return await runGoogleFlow({ prompt: args.prompt, assetsDir: ASSETS_DIR, cdpUrl });
  }
  if (name === 'generate_image') {
    return await runChatGptImage({ prompt: args.prompt, cdpUrl });
  }
  if (name === 'render_hyperframes') {
    const safeName = (args.filename || 'video.mp4').replace(/[^a-zA-Z0-9._-]/g, '_');
    const quality = ['draft', 'standard', 'looks', 'delivery'].includes(args.quality) ? args.quality : 'standard';
    const autoWorkers = Math.min(6, Math.max(2, (os.cpus()?.length || 4) - 2));
    const workers = Number.isInteger(args.workers) && args.workers >= 1 ? Math.min(8, args.workers) : autoWorkers;
    await fs.mkdir(OUTPUT_DIR, { recursive: true });
    const rawPath = path.join(OUTPUT_DIR, `_raw_${safeName}`);
    const outPath = path.join(OUTPUT_DIR, safeName);
    const hfFontsBin = path.join(studioRoot, 'node_modules', 'hyperframes', 'bin', 'hyperframes-localize-fonts.mjs');
    const hfBin = path.join(studioRoot, 'node_modules', 'hyperframes', 'bin', 'hyperframes.mjs');
    const htmlText = await fs.readFile(path.join(WORKSPACE_DIR, 'index.html'), 'utf8').catch(() => '');
    if (htmlText.includes('fonts.googleapis.com')) {
      await execFileAsync('node', [hfFontsBin, WORKSPACE_DIR], { cwd: studioRoot, timeout: 30000 }).catch(() => {});
    }
    await execFileAsync(
      'node',
      [hfBin, 'render', WORKSPACE_DIR, '--output', rawPath, '--quality', quality, '--workers', String(workers), '--experimental-fast-capture'],
      { cwd: studioRoot, timeout: 180000 }
    );
    try {
      await execFileAsync('ffmpeg', ['-y', '-i', rawPath, '-c', 'copy', '-movflags', '+faststart', outPath], { cwd: studioRoot, timeout: 60000 });
    } catch {
      try {
        await execFileAsync(
          'ffmpeg',
          ['-y', '-i', rawPath, '-c:v', 'h264_qsv', '-preset', 'veryfast', '-global_quality', '20', '-pix_fmt', 'nv12', '-movflags', '+faststart', '-c:a', 'aac', outPath],
          { cwd: studioRoot, timeout: 120000 }
        );
      } catch {
        await execFileAsync(
          'ffmpeg',
          ['-y', '-i', rawPath, '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-c:a', 'aac', outPath],
          { cwd: studioRoot, timeout: 120000 }
        );
      }
    }
    await fs.rm(rawPath, { force: true }).catch(() => {});
    const st = await fs.stat(outPath).catch(() => ({ size: 0 }));
    let durationSec = null;
    try {
      const { stdout } = await execFileAsync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', outPath], { timeout: 15000 });
      const d = Number(stdout.trim());
      if (Number.isFinite(d)) durationSec = Number(d.toFixed(2));
    } catch {}
    return { ok: true, file: safeName, sizeKB: Math.round(st.size / 1024), durationSec };
  }
  if (name === 'generate_vo_sarvam') {
    const apiKey = await readEnvKey(studioRoot, 'SARVAM_API_KEY');
    if (apiKey) {
      await fs.mkdir(ASSETS_DIR, { recursive: true });
      const safeName = (args.filename || 'sarvam_vo.wav').replace(/[^a-zA-Z0-9._-]/g, '_');
      const outPath = path.join(ASSETS_DIR, safeName.endsWith('.wav') ? safeName : `${safeName}.wav`);
      const info = await sarvamTtsToWav({
        studioRoot,
        text: args.text,
        outPath,
        speaker: args.speaker || 'priya',
        languageCode: args.languageCode || 'en-IN',
        pace: args.pace || 1.0
      });
      return { ok: true, ...info, filename: path.basename(outPath), assetPath: `./assets/${path.basename(outPath)}` };
    }
    return await runSarvamVo({ text: args.text, cdpUrl });
  }
  if (name === 'generate_vo_gnani') {
    return await runGnaniVo({ text: args.text, cdpUrl });
  }
  if (name === 'generate_vo_versions') {
    await fs.mkdir(ASSETS_DIR, { recursive: true });
    const prefix = (args.prefix || 'vo').replace(/[^a-zA-Z0-9_-]/g, '_');
    const apiKey = await readEnvKey(studioRoot, 'SARVAM_API_KEY');
    const requested = Array.isArray(args.speakers)
      ? args.speakers.map((s) => String(s).toLowerCase().trim()).filter((s) => VALID_SARVAM_V3_SPEAKERS.includes(s))
      : [];
    const chosenSpeakers = [...new Set([...requested, 'priya', 'aditya', 'kavya', 'kabir'])].slice(0, 4);
    const paceMap = { priya: 1.0, aditya: 1.0, kavya: 1.04, kabir: 1.02, shreya: 1.02, dev: 0.98, ritu: 1.0, rohan: 1.05 };
    const variants = chosenSpeakers.map((spk, idx) => ({
      tag: spk,
      rate: idx % 3 === 0 ? 0 : idx % 3 === 1 ? 2 : -2,
      pace: paceMap[spk] || 1.0,
      speaker: spk
    }));
    const files = await Promise.all(variants.map(async (v) => {
      const fname = `${prefix}_${v.tag}.wav`;
      const outPath = path.join(ASSETS_DIR, fname);
      if (apiKey) {
        await sarvamTtsToWav({ studioRoot, text: args.text, outPath, speaker: v.speaker, languageCode: args.languageCode || 'en-IN', pace: v.pace });
      } else {
        const psScript = `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.Rate = ${v.rate}; $s.SetOutputToWaveFile($env:TTS_OUT); $s.Speak($env:TTS_TEXT); $s.Dispose()`;
        await execFileAsync('powershell.exe', ['-NoProfile', '-Command', psScript], {
          env: { ...process.env, TTS_OUT: outPath, TTS_TEXT: String(args.text || '') },
          timeout: 60000
        });
      }
      return `./assets/${fname}`;
    }));
    return {
      ok: true,
      provider: apiKey ? 'sarvam' : 'windows-sapi',
      model: apiKey ? 'bulbul:v3' : 'sapi',
      speakers: chosenSpeakers,
      versions: files,
      note: `Generated 4 voice options (${chosenSpeakers.join(', ')}) tailored to the brief. User can audition all 4 in the Files tab and pick the best fit.`
    };
  }
  if (name === 'generate_sfx') {
    await fs.mkdir(ASSETS_DIR, { recursive: true });
    const query = String(args.prompt || args.type || 'whoosh').trim();
    const slug = makeSafeSlug(query, 28);
    const fname = (args.filename || `sfx_${slug}.mp3`).replace(/[^a-zA-Z0-9._-]/g, '_');
    const outPath = path.join(ASSETS_DIR, fname.endsWith('.mp3') ? fname : `${fname}.mp3`);
    const dur = Math.max(0.2, Math.min(15, Number(args.durationSec || 2)));

    const synthMap = {
      whoosh: { expr: '0.35*(2*random(0)-1)*sin(PI*t/0.6)', dur: 0.6, af: 'bandpass=f=900:width_type=h:w=1200' },
      pop: { expr: '0.5*sin(2*PI*(320+500*exp(-30*t))*t)*exp(-25*t)', dur: 0.2, af: 'volume=1.2' },
      riser: { expr: '0.28*sin(2*PI*(140+600*t/1.5)*t)*(t/1.5)', dur: 1.5, af: 'afade=t=out:st=1.35:d=0.15' },
      boom: { expr: '0.6*sin(2*PI*(95*exp(-3*t))*t)*exp(-2.8*t)', dur: 1.2, af: 'lowpass=f=220' },
      chime: { expr: '0.3*sin(2*PI*880*t)*exp(-4*t)+0.2*sin(2*PI*1318.5*t)*exp(-5*t)', dur: 0.9, af: 'volume=1.1' },
      click: { expr: '0.45*sin(2*PI*1800*t)*exp(-60*t)', dur: 0.08, af: 'volume=1.0' }
    };

    const preset = synthMap[query.toLowerCase()];
    if (preset) {
      await execFileAsync('ffmpeg', [
        '-y', '-f', 'lavfi', '-i', `aevalsrc=${preset.expr}:d=${preset.dur}`,
        '-af', preset.af, '-c:a', 'libmp3lame', '-b:a', '128k', outPath
      ], { cwd: PROJECT_ROOT, timeout: 30000 });
      return { ok: true, sfx: `./assets/${path.basename(outPath)}`, source: 'synth' };
    }
    const rawTpl = path.join(ASSETS_DIR, `_raw_${slug}.%(ext)s`);
    await execFileAsync(YTDLP_BIN, [
      '-x', '--audio-format', 'mp3', '--max-filesize', '15M',
      '-o', rawTpl, `ytsearch1:${query} sound effect`
    ], { cwd: PROJECT_ROOT, timeout: 60000 });
    const rawMp3 = path.join(ASSETS_DIR, `_raw_${slug}.mp3`);
    await execFileAsync('ffmpeg', [
      '-y', '-i', rawMp3, '-t', String(dur),
      '-af', `afade=t=out:st=${Math.max(0, dur - 0.2)}:d=0.2`,
      '-c:a', 'libmp3lame', '-b:a', '128k', outPath
    ], { cwd: PROJECT_ROOT, timeout: 30000 });
    await fs.rm(rawMp3, { force: true }).catch(() => {});
    return { ok: true, sfx: `./assets/${path.basename(outPath)}`, source: 'fetched', query };
  }
  if (name === 'generate_music_versions') {
    await fs.mkdir(ASSETS_DIR, { recursive: true });
    const query = String(args.query || 'emotional cinematic instrumental bgm no copyright').trim();
    const dur = Math.max(5, Math.min(180, Number(args.durationSec || 60)));
    const slug = makeSafeSlug(query, 24);
    const fname = (args.filename || `bgm_${slug}.mp3`).replace(/[^a-zA-Z0-9._-]/g, '_');
    const outPath = path.join(ASSETS_DIR, fname.endsWith('.mp3') ? fname : `${fname}.mp3`);
    const rawTpl = path.join(ASSETS_DIR, `_raw_bgm_${slug}.%(ext)s`);
    await execFileAsync(YTDLP_BIN, [
      '-x', '--audio-format', 'mp3', '--max-filesize', '25M',
      '-o', rawTpl, `ytsearch1:${query} instrumental no copyright`
    ], { cwd: PROJECT_ROOT, timeout: 90000 });
    const rawMp3 = path.join(ASSETS_DIR, `_raw_bgm_${slug}.mp3`);
    await execFileAsync('ffmpeg', [
      '-y', '-i', rawMp3, '-t', String(dur),
      '-af', `afade=t=in:d=1.2,afade=t=out:st=${Math.max(0, dur - 2)}:d=2`,
      '-c:a', 'libmp3lame', '-b:a', '160k', outPath
    ], { cwd: PROJECT_ROOT, timeout: 60000 });
    await fs.rm(rawMp3, { force: true }).catch(() => {});
    return { ok: true, bgm: `./assets/${path.basename(outPath)}`, query };
  }
  if (name === 'download_youtube') {
    await fs.mkdir(ASSETS_DIR, { recursive: true });
    const stamp = Date.now().toString(36).slice(-4);
    const outTpl = path.join(ASSETS_DIR, `yt_${stamp}.%(ext)s`);
    const ytArgs = args.audioOnly
      ? ['-x', '--audio-format', 'mp3', '-o', outTpl, args.url]
      : ['-f', 'mp4/bestvideo[ext=mp4]+bestaudio[ext=m4a]/best', '--merge-output-format', 'mp4', '-o', outTpl, args.url];
    await execFileAsync(YTDLP_BIN, ytArgs, { cwd: PROJECT_ROOT, timeout: 180000 });
    const all = await fs.readdir(ASSETS_DIR);
    const downloaded = all.filter((f) => f.startsWith(`yt_${stamp}.`));
    const mp4 = downloaded.find((f) => f.endsWith('.mp4'));
    let audioFile = downloaded.find((f) => f.endsWith('.mp3'));
    if (mp4 && !audioFile) {
      audioFile = `yt_${stamp}_audio.mp3`;
      await execFileAsync('ffmpeg', [
        '-y', '-i', path.join(ASSETS_DIR, mp4), '-vn', '-c:a', 'libmp3lame', '-b:a', '128k', path.join(ASSETS_DIR, audioFile)
      ], { cwd: PROJECT_ROOT, timeout: 60000 });
    }
    return { ok: true, video: mp4 ? `./assets/${mp4}` : null, audio: audioFile ? `./assets/${audioFile}` : null };
  }
  if (name === 'search_pinterest') {
    const q = encodeURIComponent(args.query || '');
    const url = `https://www.pinterest.com/search/pins/?q=${q}`;
    const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(`site:pinterest.com ${args.query}`)}`, {
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    const html = await res.text();
    const matches = [...html.matchAll(/class="result__a"[^>]*href="([^"]+)"[^>]*>([^<]+)</g)]
      .slice(0, 6)
      .map((m) => ({ title: m[2].trim(), url: m[1] }));
    return { ok: true, pinterestSearchUrl: url, results: matches };
  }
  if (name === 'search_google') {
    const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(args.query || '')}`, {
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    const html = await res.text();
    const matches = [...html.matchAll(/class="result__a"[^>]*href="([^"]+)"[^>]*>([^<]+)</g)]
      .slice(0, 6)
      .map((m) => ({ title: m[2].trim(), url: m[1] }));
    return { ok: true, results: matches };
  }
  if (name === 'research_competitor_ads') {
    const q = String(args.query || '').trim();
    const country = String(args.country || 'IN').toUpperCase().slice(0, 2);
    const limit = Math.max(1, Math.min(25, Number(args.limit || 10)));
    const publicLibraryUrl = `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=${country}&q=${encodeURIComponent(q)}`;
    const metaToken = await readEnvKey(studioRoot, 'META_AD_LIBRARY_TOKEN');

    if (metaToken) {
      const params = new URLSearchParams({
        access_token: metaToken,
        ad_type: 'ALL',
        ad_active_status: 'ACTIVE',
        ad_reached_countries: JSON.stringify([country]),
        search_terms: q,
        fields: 'page_name,ad_creation_time,ad_delivery_start_time,ad_creative_bodies,ad_creative_link_titles,ad_creative_link_descriptions,publisher_platforms,ad_snapshot_url',
        limit: String(limit)
      });
      const apiRes = await fetch(`https://graph.facebook.com/v21.0/ads_archive?${params.toString()}`);
      const apiJson = await apiRes.json().catch(() => ({}));
      if (!apiRes.ok) {
        return {
          ok: false,
          source: 'meta-ad-library-api',
          error: apiJson?.error?.message || `HTTP ${apiRes.status}`,
          publicLibraryUrl
        };
      }
      const ads = (apiJson.data || []).map((a) => ({
        page: a.page_name,
        started: a.ad_delivery_start_time || a.ad_creation_time,
        platforms: a.publisher_platforms || [],
        headline: a.ad_creative_link_titles?.[0] || '',
        body: (a.ad_creative_bodies?.[0] || '').slice(0, 320),
        snapshotUrl: a.ad_snapshot_url || ''
      }));
      return { ok: true, source: 'meta-ad-library-api', query: q, country, count: ads.length, ads, publicLibraryUrl };
    }
    const webRes = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(`${q} ads OR campaign OR instagram reel`)}`, {
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    const html = await webRes.text();
    const webResults = [...html.matchAll(/class="result__a"[^>]*href="([^"]+)"[^>]*>([^<]+)</g)]
      .slice(0, 6)
      .map((m) => ({ title: m[2].trim(), url: m[1] }));
    return {
      ok: true,
      source: 'public-fallback',
      note: 'META_AD_LIBRARY_TOKEN not set in Connections. Use publicLibraryUrl or add Meta Ad Library Token for live ad JSON.',
      publicLibraryUrl,
      webResults
    };
  }
  if (name === 'analyze_video_frames') {
    const target = path.resolve(PROJECT_ROOT, args.filePath || 'workspace/index.html');
    const framesDir = path.join(ASSETS_DIR, 'frames');
    await fs.mkdir(framesDir, { recursive: true });
    const maxF = Math.max(2, Math.min(8, Number(args.maxFrames || 6)));
    if (/\.html?$/i.test(target)) {
      return await captureHtmlFrames({ htmlPath: target, framesDir, maxF });
    }
    const { stdout: probeOut } = await execFileAsync(
      'ffprobe',
      ['-v', 'quiet', '-print_format', 'json', '-show_format', target],
      { cwd: PROJECT_ROOT, timeout: 30000 }
    );
    const dur = Math.max(1, Number(JSON.parse(probeOut).format?.duration || 10));
    const fps = Math.max(0.1, Number((maxF / dur).toFixed(3)));
    const stamp = Date.now().toString(36).slice(-3);
    const outPattern = path.join(framesDir, `f_${stamp}_%02d.jpg`);
    await execFileAsync(
      'ffmpeg',
      ['-y', '-i', target, '-vf', `fps=${fps},scale=640:-1`, '-vframes', String(maxF), '-q:v', '5', outPattern],
      { cwd: PROJECT_ROOT, timeout: 60000 }
    );
    const all = await fs.readdir(framesDir);
    const extracted = all.filter((f) => f.startsWith(`f_${stamp}_`)).map((f) => `./assets/frames/${f}`);
    return { ok: true, durationSec: Number(dur.toFixed(2)), frames: extracted };
  }
  if (name === 'transcribe_audio') {
    const target = path.resolve(PROJECT_ROOT, args.filePath);
    const script = path.join(studioRoot, 'engine', 'transcribe.py');
    const { stdout } = await execFileAsync(
      'python',
      [script, target, args.language || 'auto'],
      { cwd: PROJECT_ROOT, timeout: 180000, maxBuffer: 10 * 1024 * 1024, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } }
    );
    return JSON.parse(stdout);
  }
  if (name === 'analyze_audio') {
    const target = path.resolve(PROJECT_ROOT, args.filePath);
    const { stdout: probeOut } = await execFileAsync(
      'ffprobe',
      ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', target],
      { cwd: PROJECT_ROOT, timeout: 30000 }
    );
    const raw = JSON.parse(probeOut);
    const durationSec = Number(Number(raw.format?.duration || 0).toFixed(2));
    const { stderr: volErr } = await execFileAsync(
      'ffmpeg',
      ['-i', target, '-af', 'volumedetect,silencedetect=n=-35dB:d=0.6', '-f', 'null', '-'],
      { cwd: PROJECT_ROOT, timeout: 60000 }
    );
    const meanDb = (volErr.match(/mean_volume:\s*([-\d.]+)\s*dB/) || [])[1] || null;
    const maxDb = (volErr.match(/max_volume:\s*([-\d.]+)\s*dB/) || [])[1] || null;
    const silences = [...volErr.matchAll(/silence_end:\s*([\d.]+)\s*\|\s*silence_duration:\s*([\d.]+)/g)]
      .slice(0, 12)
      .map((m) => ({ end: Number(m[1]), dur: Number(m[2]) }));
    return {
      file: args.filePath,
      durationSec,
      hasAudio: (raw.streams || []).some((s) => s.codec_type === 'audio'),
      meanVolumeDb: meanDb ? Number(meanDb) : null,
      maxVolumeDb: maxDb ? Number(maxDb) : null,
      silenceCuts: silences.length,
      silences
    };
  }
  if (name === 'generate_tts') {
    await fs.mkdir(ASSETS_DIR, { recursive: true });
    const safeName = (args.filename || 'voiceover.wav').replace(/[^a-zA-Z0-9._-]/g, '_');
    const outPath = path.join(ASSETS_DIR, safeName.endsWith('.wav') ? safeName : `${safeName}.wav`);
    const apiKey = await readEnvKey(studioRoot, 'SARVAM_API_KEY');
    if (apiKey) {
      const pace = Number.isFinite(args.rate) ? Math.max(0.7, Math.min(1.5, 1 + args.rate * 0.08)) : 1.0;
      const info = await sarvamTtsToWav({
        studioRoot,
        text: args.text,
        outPath,
        speaker: args.speaker || 'priya',
        languageCode: args.languageCode || 'en-IN',
        pace
      });
      return { ok: true, ...info, filename: path.basename(outPath), assetPath: `./assets/${path.basename(outPath)}` };
    }
    const rate = Number.isFinite(args.rate) ? Math.max(-5, Math.min(5, Math.round(args.rate))) : 0;
    const psScript = `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.Rate = ${rate}; $s.SetOutputToWaveFile($env:TTS_OUT); $s.Speak($env:TTS_TEXT); $s.Dispose()`;
    await execFileAsync('powershell.exe', ['-NoProfile', '-Command', psScript], {
      env: { ...process.env, TTS_OUT: outPath, TTS_TEXT: String(args.text || '') },
      timeout: 60000
    });
    return { ok: true, provider: 'windows-sapi', filename: path.basename(outPath), assetPath: `./assets/${path.basename(outPath)}` };
  }
  if (name === 'ffmpeg_probe') {
    const target = path.resolve(PROJECT_ROOT, args.filePath);
    const { stdout } = await execFileAsync(
      'ffprobe',
      ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', target],
      { cwd: PROJECT_ROOT, timeout: 30000 }
    );
    const raw = JSON.parse(stdout);
    const v = (raw.streams || []).find((s) => s.codec_type === 'video');
    const a = (raw.streams || []).find((s) => s.codec_type === 'audio');
    return {
      durationSec: Number(Number(raw.format?.duration || 0).toFixed(2)),
      sizeKB: Math.round(Number(raw.format?.size || 0) / 1024),
      video: v ? `${v.width}x${v.height}@${v.r_frame_rate}` : null,
      audio: a ? `${a.codec_name} ${a.sample_rate}Hz` : null
    };
  }
  if (name === 'color_grade_video') {
    const inp = path.resolve(PROJECT_ROOT, args.inputPath);
    const out = path.resolve(PROJECT_ROOT, args.outputPath || 'workspace/assets/graded.mp4');
    await fs.mkdir(path.dirname(out), { recursive: true });
    const rawVf = String(args.vf || 'natural_fix').trim();
    const vf = COLOR_GRADE_PRESETS[rawVf.toLowerCase()] || rawVf;
    await execFileAsync('ffmpeg', [
      '-y', '-i', inp, '-vf', vf,
      '-c:v', 'libx264', '-preset', 'fast', '-crf', '18', '-pix_fmt', 'yuv420p',
      '-c:a', 'copy', '-movflags', '+faststart', out
    ], { cwd: PROJECT_ROOT, timeout: 180000 });
    return { ok: true, output: args.outputPath || 'workspace/assets/graded.mp4', vf };
  }
  if (name === 'auto_mix_audio') {
    const hasVideo = Boolean(args.videoPath);
    const defaultOut = hasVideo ? 'output/video_final.mp4' : 'workspace/assets/mix.mp3';
    const out = path.resolve(PROJECT_ROOT, args.outputPath || defaultOut);
    await fs.mkdir(path.dirname(out), { recursive: true });

    const inputs = ['-y'];
    let filter = '';
    let mapAudio = '';

    if (hasVideo) {
      inputs.push('-i', path.resolve(PROJECT_ROOT, args.videoPath));
    }
    const voIdx = hasVideo ? 1 : 0;
    const bgmIdx = hasVideo ? (args.voicePath ? 2 : 1) : (args.voicePath ? 1 : 0);

    if (args.voicePath && args.bgmPath) {
      inputs.push('-i', path.resolve(PROJECT_ROOT, args.voicePath));
      inputs.push('-stream_loop', '-1', '-i', path.resolve(PROJECT_ROOT, args.bgmPath));
      if (hasVideo) {
        // Pad VO with silence so BGM swells cleanly through the video outro without cutting video short
        filter = [
          `[${voIdx}:a]loudnorm=I=-12:TP=-1.0:LRA=7,apad,asplit=2[vo_main][vo_sc]`,
          `[${bgmIdx}:a]volume=0.18[bgm_pre]`,
          '[bgm_pre][vo_sc]sidechaincompress=threshold=0.01:ratio=12:attack=60:release=500[bgm_ducked]',
          '[vo_main][bgm_ducked]amix=inputs=2:duration=shortest:weights=1.4 0.6:dropout_transition=2,loudnorm=I=-14:TP=-1.5:LRA=10[aout]'
        ].join(';');
      } else {
        filter = [
          `[${voIdx}:a]loudnorm=I=-12:TP=-1.0:LRA=7,asplit=2[vo_main][vo_sc]`,
          `[${bgmIdx}:a]volume=0.18[bgm_pre]`,
          '[bgm_pre][vo_sc]sidechaincompress=threshold=0.01:ratio=12:attack=60:release=500[bgm_ducked]',
          '[vo_main][bgm_ducked]amix=inputs=2:duration=first:weights=1.4 0.6:dropout_transition=2,loudnorm=I=-14:TP=-1.5:LRA=10[aout]'
        ].join(';');
      }
      mapAudio = '[aout]';
    } else if (args.voicePath) {
      inputs.push('-i', path.resolve(PROJECT_ROOT, args.voicePath));
      filter = `[${voIdx}:a]loudnorm=I=-13:TP=-1.5:LRA=9[aout]`;
      mapAudio = '[aout]';
    } else if (args.bgmPath) {
      inputs.push('-stream_loop', '-1', '-i', path.resolve(PROJECT_ROOT, args.bgmPath));
      filter = `[${bgmIdx}:a]volume=0.28,loudnorm=I=-16:TP=-1.5:LRA=11[aout]`;
      mapAudio = '[aout]';
    } else if (!hasVideo) {
      throw new Error('auto_mix_audio requires at least voicePath, bgmPath, or videoPath');
    }

    const ffArgs = [...inputs];
    if (hasVideo) {
      if (filter) {
        ffArgs.push('-filter_complex', filter, '-map', '0:v:0', '-map', mapAudio);
      } else {
        ffArgs.push('-map', '0:v:0', '-map', '0:a?');
      }
      ffArgs.push(
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p',
        '-r', '30', '-movflags', '+faststart',
        '-c:a', 'aac', '-b:a', '192k', '-shortest', out
      );
    } else {
      ffArgs.push('-filter_complex', filter, '-map', mapAudio, '-c:a', 'libmp3lame', '-b:a', '192k', out);
    }
    await execFileAsync('ffmpeg', ffArgs, { cwd: PROJECT_ROOT, timeout: 180000 });
    const st = await fs.stat(out).catch(() => ({ size: 0 }));
    return { ok: true, output: args.outputPath || defaultOut, sizeKB: Math.round(st.size / 1024) };
  }
  if (name === 'ffmpeg_run') {
    const ffArgs = Array.isArray(args.args) ? args.args.map(String) : [];
    const outArg = ffArgs[ffArgs.length - 1] || '';
    const outBase = path.basename(outArg).toLowerCase();
    const isConcat = ffArgs.some((a) => a === 'concat' || a.includes('concat='));

    // Guardrail: block re-stitching/concatenating ANY output file onto itself
    if (isConcat && outBase && /\.(mp4|mov|webm|mp3|wav|m4a)$/i.test(outBase)) {
      const inputArgs = [];
      for (let i = 0; i < ffArgs.length - 1; i++) {
        if (ffArgs[i] === '-i' && ffArgs[i + 1]) inputArgs.push(ffArgs[i + 1]);
      }
      let selfRef = inputArgs.some((inp) => path.basename(inp).toLowerCase() === outBase);
      if (!selfRef) {
        for (const inp of inputArgs) {
          if (/\.txt$/i.test(inp)) {
            const listTxt = await fs.readFile(path.resolve(PROJECT_ROOT, inp), 'utf8').catch(() => '');
            if (listTxt.toLowerCase().includes(outBase)) { selfRef = true; break; }
          }
        }
      }
      if (selfRef) {
        throw new Error(`Blocked self-stitch: cannot concat ${outBase} onto itself (causes 2x/3x duplicate duration). Rebuild ${outBase} fresh from the original source file.`);
      }
    }

    await execFileAsync('ffmpeg', ffArgs, { cwd: PROJECT_ROOT, timeout: 180000 });

    let durationSec = null;
    if (outArg && /\.(mp4|mov|webm|mp3|wav|m4a)$/i.test(outArg)) {
      try {
        const { stdout: durOut } = await execFileAsync(
          'ffprobe',
          ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', path.resolve(PROJECT_ROOT, outArg)],
          { cwd: PROJECT_ROOT, timeout: 15000 }
        );
        const d = Number(durOut.trim());
        if (Number.isFinite(d)) durationSec = Number(d.toFixed(2));
      } catch {}
    }
    return { ok: true, output: outArg, durationSec };
  }
  if (name === 'list_assets') {
    await fs.mkdir(ASSETS_DIR, { recursive: true });
    await fs.mkdir(OUTPUT_DIR, { recursive: true });
    const [rawAssets, rawOutputs] = await Promise.all([
      fs.readdir(ASSETS_DIR, { withFileTypes: true }),
      fs.readdir(OUTPUT_DIR, { withFileTypes: true })
    ]);
    const assets = rawAssets.filter((e) => e.isFile() && !e.name.startsWith('.')).map((e) => e.name);
    const outputs = rawOutputs.filter((e) => e.isFile() && !e.name.startsWith('.')).map((e) => e.name);
    return { assets, outputs };
  }
  if (name === 'save_lesson') {
    const lessonsPath = path.join(studioRoot, 'engine', 'lessons.md');
    const rule = String(args.rule || '').replace(/\r?\n/g, ' ').trim().slice(0, 160);
    if (rule) {
      const existing = await fs.readFile(lessonsPath, 'utf8').catch(() => '# YumYum Learned Taste & Rules (Auto-Updated)\n');
      if (!existing.includes(rule)) {
        await fs.writeFile(lessonsPath, `${existing.trimEnd()}\n- ${rule}\n`, 'utf8');
      }
    }
    return { ok: true, saved: rule };
  }
  if (name === 'list_skills') {
    await fs.mkdir(SKILLS_DIR, { recursive: true });
    const entries = await fs.readdir(SKILLS_DIR, { withFileTypes: true });
    return { skills: entries.filter((e) => e.isDirectory()).map((e) => e.name) };
  }
  if (name === 'use_skill') {
    const safeSkill = String(args.name || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const skillPath = path.join(SKILLS_DIR, safeSkill, 'SKILL.md');
    const content = await fs.readFile(skillPath, 'utf8');
    return { skill: safeSkill, content };
  }
  throw new Error(`Unknown tool: ${name}`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const server = new Server(
    { name: 'creative-studio-mcp', version: '1.0.0' },
    { capabilities: { tools: {} } }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: CREATIVE_TOOLS }));

  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const { name, arguments: args = {} } = req.params;
    try {
      const result = await executeCreativeTool({ name, args });
      return { content: [{ type: 'text', text: JSON.stringify(result) }] };
    } catch (err) {
      return {
        isError: true,
        content: [{ type: 'text', text: `Error in ${name}: ${err.message}` }]
      };
    }
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
}
