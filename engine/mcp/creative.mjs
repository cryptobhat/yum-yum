#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { runGoogleFlow, runChatGptImage, runSarvamVo, runGnaniVo } from '../../src/flowAutomation.js';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STUDIO_ROOT = path.resolve(__dirname, '..', '..');
const PROJECT_ROOT = process.env.STUDIO_PROJECT_DIR || process.cwd() || STUDIO_ROOT;
const WORKSPACE_DIR = path.join(PROJECT_ROOT, 'workspace');
const ASSETS_DIR = path.join(WORKSPACE_DIR, 'assets');
const OUTPUT_DIR = path.join(PROJECT_ROOT, 'output');
const SKILLS_DIR = path.join(STUDIO_ROOT, 'skills');
const YTDLP_BIN = path.join(STUDIO_ROOT, 'tools', 'yt-dlp.exe');

const server = new Server(
  { name: 'creative-studio-mcp', version: '1.0.0' },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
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
      description: 'Render workspace/index.html to an MP4 video file using HyperFrames and FFmpeg.',
      inputSchema: {
        type: 'object',
        properties: {
          filename: { type: 'string', description: 'Output filename inside output/ (default: video.mp4)' }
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
      name: 'auto_mix_audio',
      description: 'Pro broadcast audio mixer: automatically ducks BGM under voiceover (sidechaincompress), swells BGM during pauses, mixes optional SFX, normalizes loudness (-14 LUFS), and muxes onto the video with smooth H.264/AAC encoding.',
      inputSchema: {
        type: 'object',
        properties: {
          videoPath: { type: 'string', description: 'Input video path (e.g. output/video.mp4)' },
          voicePath: { type: 'string', description: 'Voiceover audio path (e.g. workspace/assets/vo_standard.wav)' },
          bgmPath: { type: 'string', description: 'Background music path (e.g. workspace/assets/music_upbeat.mp3)' },
          outputPath: { type: 'string', description: 'Output MP4 path (default: output/video_final.mp4)' }
        },
        required: ['videoPath']
      }
    },
    {
      name: 'ffmpeg_run',
      description: 'Run FFmpeg with custom arguments for trimming, audio mixing, concatenation, or format conversion.',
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
      description: 'Open Sarvam AI (Bulbul TTS) in Studio Chrome and fill the voiceover script.',
      inputSchema: {
        type: 'object',
        properties: { text: { type: 'string', description: 'Voiceover script text (Hindi, English, or Indian languages)' } },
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
      description: 'Generate 3 voiceover versions (standard, energetic, calm) locally in workspace/assets/ so the user can preview and pick the best one.',
      inputSchema: {
        type: 'object',
        properties: {
          text: { type: 'string', description: 'Voiceover script text' },
          prefix: { type: 'string', description: 'Filename prefix (default: vo)' }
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
      name: 'analyze_video_frames',
      description: 'Extract key frames (max 8) from a reference video into workspace/assets/frames/ for frame-by-frame ad/pacing analysis.',
      inputSchema: {
        type: 'object',
        properties: {
          filePath: { type: 'string', description: 'Relative path (e.g. workspace/assets/ref.mp4)' },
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
      description: 'Generate free local voiceover audio (WAV) from text using Windows Speech Synthesis and save to workspace/assets/.',
      inputSchema: {
        type: 'object',
        properties: {
          text: { type: 'string', description: 'Spoken script text' },
          filename: { type: 'string', description: 'Output filename (default: voiceover.wav)' },
          rate: { type: 'number', description: 'Speech rate from -5 (slower) to +5 (faster), default 0' }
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
          name: { type: 'string', description: 'Skill folder name (e.g. reel-pipeline, talking-head-edit, hyperframes-motion, video-qc)' }
        },
        required: ['name']
      }
    }
  ]
}));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const { name, arguments: args = {} } = req.params;
  const cdpUrl = process.env.CHROME_CDP_URL || 'http://127.0.0.1:9222';

  try {
    let result;
    if (name === 'generate_talking_head') {
      result = await runGoogleFlow({ prompt: args.prompt, assetsDir: ASSETS_DIR, cdpUrl });
    } else if (name === 'generate_image') {
      result = await runChatGptImage({ prompt: args.prompt, cdpUrl });
    } else if (name === 'render_hyperframes') {
      const safeName = (args.filename || 'video.mp4').replace(/[^a-zA-Z0-9._-]/g, '_');
      await fs.mkdir(OUTPUT_DIR, { recursive: true });
      const outPath = path.join(OUTPUT_DIR, safeName);
      const inputPath = path.join(WORKSPACE_DIR, 'index.html');
      const hfFontsBin = path.join(STUDIO_ROOT, 'node_modules', 'hyperframes', 'bin', 'hyperframes-localize-fonts.mjs');
      const hfBin = path.join(STUDIO_ROOT, 'node_modules', 'hyperframes', 'bin', 'hyperframes.mjs');
      await execFileAsync(process.execPath, [hfFontsBin, WORKSPACE_DIR], { cwd: STUDIO_ROOT, timeout: 30000 }).catch(() => {});
      await execFileAsync(
        process.execPath,
        [hfBin, 'render', WORKSPACE_DIR, '--output', outPath],
        { cwd: STUDIO_ROOT, timeout: 180000 }
      );
      const st = await fs.stat(outPath).catch(() => ({ size: 0 }));
      result = { ok: true, file: safeName, sizeKB: Math.round(st.size / 1024) };
    } else if (name === 'generate_vo_sarvam') {
      result = await runSarvamVo({ text: args.text, cdpUrl });
    } else if (name === 'generate_vo_gnani') {
      result = await runGnaniVo({ text: args.text, cdpUrl });
    } else if (name === 'generate_vo_versions') {
      await fs.mkdir(ASSETS_DIR, { recursive: true });
      const prefix = (args.prefix || 'vo').replace(/[^a-zA-Z0-9_-]/g, '_');
      const variants = [
        { tag: 'standard', rate: 0 },
        { tag: 'energetic', rate: 2 },
        { tag: 'calm', rate: -2 }
      ];
      const files = [];
      for (const v of variants) {
        const fname = `${prefix}_${v.tag}.wav`;
        const outPath = path.join(ASSETS_DIR, fname);
        const psScript = `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.Rate = ${v.rate}; $s.SetOutputToWaveFile($env:TTS_OUT); $s.Speak($env:TTS_TEXT); $s.Dispose()`;
        await execFileAsync('powershell.exe', ['-NoProfile', '-Command', psScript], {
          env: { ...process.env, TTS_OUT: outPath, TTS_TEXT: String(args.text || '') },
          timeout: 60000
        });
        files.push(`./assets/${fname}`);
      }
      result = { ok: true, versions: files, note: 'User can listen to all 3 versions in the Files tab.' };
    } else if (name === 'generate_sfx') {
      await fs.mkdir(ASSETS_DIR, { recursive: true });
      const query = String(args.prompt || args.type || 'whoosh').trim();
      const slug = query.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 28);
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
        result = { ok: true, sfx: `./assets/${path.basename(outPath)}`, source: 'synth' };
      } else {
        // Fetch any custom real-world SFX via bundled yt-dlp + trim to target duration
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
        result = { ok: true, sfx: `./assets/${path.basename(outPath)}`, source: 'fetched', query };
      }
    } else if (name === 'generate_music_versions') {
      await fs.mkdir(ASSETS_DIR, { recursive: true });
      const query = String(args.query || 'emotional cinematic instrumental bgm no copyright').trim();
      const dur = Math.max(5, Math.min(180, Number(args.durationSec || 60)));
      const slug = query.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 24);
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
      result = { ok: true, bgm: `./assets/${path.basename(outPath)}`, query };
    } else if (name === 'download_youtube') {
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
      result = {
        ok: true,
        video: mp4 ? `./assets/${mp4}` : null,
        audio: audioFile ? `./assets/${audioFile}` : null
      };
    } else if (name === 'search_pinterest') {
      const q = encodeURIComponent(args.query || '');
      const url = `https://www.pinterest.com/search/pins/?q=${q}`;
      const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(`site:pinterest.com ${args.query}`)}`, {
        headers: { 'User-Agent': 'Mozilla/5.0' }
      });
      const html = await res.text();
      const matches = [...html.matchAll(/class="result__a"[^>]*href="([^"]+)"[^>]*>([^<]+)</g)]
        .slice(0, 6)
        .map((m) => ({ title: m[2].trim(), url: m[1] }));
      result = { ok: true, pinterestSearchUrl: url, results: matches };
    } else if (name === 'search_google') {
      const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(args.query || '')}`, {
        headers: { 'User-Agent': 'Mozilla/5.0' }
      });
      const html = await res.text();
      const matches = [...html.matchAll(/class="result__a"[^>]*href="([^"]+)"[^>]*>([^<]+)</g)]
        .slice(0, 6)
        .map((m) => ({ title: m[2].trim(), url: m[1] }));
      result = { ok: true, results: matches };
    } else if (name === 'analyze_video_frames') {
      const target = path.resolve(PROJECT_ROOT, args.filePath);
      const framesDir = path.join(ASSETS_DIR, 'frames');
      await fs.mkdir(framesDir, { recursive: true });
      const maxF = Math.max(2, Math.min(8, Number(args.maxFrames || 6)));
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
      result = { ok: true, durationSec: Number(dur.toFixed(2)), frames: extracted };
    } else if (name === 'transcribe_audio') {
      const target = path.resolve(PROJECT_ROOT, args.filePath);
      const script = path.join(STUDIO_ROOT, 'engine', 'transcribe.py');
      const { stdout } = await execFileAsync(
        'python',
        [script, target, args.language || 'auto'],
        { cwd: PROJECT_ROOT, timeout: 180000, maxBuffer: 10 * 1024 * 1024 }
      );
      result = JSON.parse(stdout);
    } else if (name === 'analyze_audio') {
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
      result = {
        file: args.filePath,
        durationSec,
        hasAudio: (raw.streams || []).some((s) => s.codec_type === 'audio'),
        meanVolumeDb: meanDb ? Number(meanDb) : null,
        maxVolumeDb: maxDb ? Number(maxDb) : null,
        silenceCuts: silences.length,
        silences
      };
    } else if (name === 'generate_tts') {
      await fs.mkdir(ASSETS_DIR, { recursive: true });
      const safeName = (args.filename || 'voiceover.wav').replace(/[^a-zA-Z0-9._-]/g, '_');
      const outPath = path.join(ASSETS_DIR, safeName.endsWith('.wav') ? safeName : `${safeName}.wav`);
      const rate = Number.isFinite(args.rate) ? Math.max(-5, Math.min(5, Math.round(args.rate))) : 0;
      const psScript = `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.Rate = ${rate}; $s.SetOutputToWaveFile($env:TTS_OUT); $s.Speak($env:TTS_TEXT); $s.Dispose()`;
      await execFileAsync('powershell.exe', ['-NoProfile', '-Command', psScript], {
        env: { ...process.env, TTS_OUT: outPath, TTS_TEXT: String(args.text || '') },
        timeout: 60000
      });
      result = { ok: true, filename: path.basename(outPath), assetPath: `./assets/${path.basename(outPath)}` };
    } else if (name === 'ffmpeg_probe') {
      const target = path.resolve(PROJECT_ROOT, args.filePath);
      const { stdout } = await execFileAsync(
        'ffprobe',
        ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', target],
        { cwd: PROJECT_ROOT, timeout: 30000 }
      );
      const raw = JSON.parse(stdout);
      const v = (raw.streams || []).find((s) => s.codec_type === 'video');
      const a = (raw.streams || []).find((s) => s.codec_type === 'audio');
      result = {
        durationSec: Number(Number(raw.format?.duration || 0).toFixed(2)),
        sizeKB: Math.round(Number(raw.format?.size || 0) / 1024),
        video: v ? `${v.width}x${v.height}@${v.r_frame_rate}` : null,
        audio: a ? `${a.codec_name} ${a.sample_rate}Hz` : null
      };
    } else if (name === 'auto_mix_audio') {
      const vid = path.resolve(PROJECT_ROOT, args.videoPath);
      const out = path.resolve(PROJECT_ROOT, args.outputPath || 'output/video_final.mp4');
      await fs.mkdir(path.dirname(out), { recursive: true });

      const inputs = ['-y', '-i', vid];
      let filter = '';
      let mapAudio = '';

      if (args.voicePath && args.bgmPath) {
        inputs.push('-i', path.resolve(PROJECT_ROOT, args.voicePath));
        inputs.push('-stream_loop', '-1', '-i', path.resolve(PROJECT_ROOT, args.bgmPath));
        // Voice front-and-center (-12 LUFS), BGM soft (0.18) and ducked aggressively under speech
        filter = [
          '[1:a]loudnorm=I=-12:TP=-1.0:LRA=7,asplit=2[vo_main][vo_sc]',
          '[2:a]volume=0.18[bgm_pre]',
          '[bgm_pre][vo_sc]sidechaincompress=threshold=0.01:ratio=12:attack=60:release=500[bgm_ducked]',
          '[vo_main][bgm_ducked]amix=inputs=2:duration=first:weights=1.4 0.6:dropout_transition=2,loudnorm=I=-14:TP=-1.5:LRA=10[aout]'
        ].join(';');
        mapAudio = '[aout]';
      } else if (args.voicePath) {
        inputs.push('-i', path.resolve(PROJECT_ROOT, args.voicePath));
        filter = '[1:a]loudnorm=I=-13:TP=-1.5:LRA=9[aout]';
        mapAudio = '[aout]';
      } else if (args.bgmPath) {
        inputs.push('-stream_loop', '-1', '-i', path.resolve(PROJECT_ROOT, args.bgmPath));
        filter = '[1:a]volume=0.28,loudnorm=I=-16:TP=-1.5:LRA=11[aout]';
        mapAudio = '[aout]';
      }

      const ffArgs = [...inputs];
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
      await execFileAsync('ffmpeg', ffArgs, { cwd: PROJECT_ROOT, timeout: 180000 });
      const st = await fs.stat(out).catch(() => ({ size: 0 }));
      result = { ok: true, output: args.outputPath || 'output/video_final.mp4', sizeKB: Math.round(st.size / 1024) };
    } else if (name === 'ffmpeg_run') {
      await execFileAsync('ffmpeg', args.args, {
        cwd: PROJECT_ROOT,
        timeout: 180000
      });
      result = { ok: true };
    } else if (name === 'list_assets') {
      await fs.mkdir(ASSETS_DIR, { recursive: true });
      await fs.mkdir(OUTPUT_DIR, { recursive: true });
      const [assets, outputs] = await Promise.all([fs.readdir(ASSETS_DIR), fs.readdir(OUTPUT_DIR)]);
      result = { assets, outputs };
    } else if (name === 'list_skills') {
      await fs.mkdir(SKILLS_DIR, { recursive: true });
      const entries = await fs.readdir(SKILLS_DIR, { withFileTypes: true });
      result = { skills: entries.filter((e) => e.isDirectory()).map((e) => e.name) };
    } else if (name === 'use_skill') {
      const safeSkill = String(args.name || '').replace(/[^a-zA-Z0-9_-]/g, '');
      const skillPath = path.join(SKILLS_DIR, safeSkill, 'SKILL.md');
      const content = await fs.readFile(skillPath, 'utf8');
      result = { skill: safeSkill, content };
    } else {
      throw new Error(`Unknown tool: ${name}`);
    }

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
