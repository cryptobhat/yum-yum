import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  checkChromeCdp,
  launchChromeDebug,
  ensureChromeCdp,
  runGoogleFlow,
  runChatGptImage,
  runGeminiWebEdit,
  runSarvamVo,
  runGnaniVo
} from './flowAutomation.js';
import {
  ensureProject,
  listProjects,
  saveProjectMeta,
  deleteProject,
  getProjectPaths
} from './projects.js';
import { streamAgentCli } from '../engine/agentRunner.mjs';
import { runDirectApi, DIRECT_PROVIDERS } from '../engine/directApiRunner.mjs';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STUDIO_ROOT = path.resolve(__dirname, '..');
const ENV_PATH = path.join(STUDIO_ROOT, '.env');
const activeChildren = new Map();

process.on('uncaughtException', (err) => console.error('[uncaughtException]', err.message));
process.on('unhandledRejection', (err) => console.error('[unhandledRejection]', err?.message || err));

const runtimeConfig = {
  chromeCdpUrl: process.env.CHROME_CDP_URL || 'http://127.0.0.1:9222',
  flowUrl: process.env.GOOGLE_FLOW_URL || 'https://labs.google/fx/tools/flow',
  deepseekApiKey: process.env.DEEPSEEK_API_KEY || '',
  kimiApiKey: process.env.KIMI_API_KEY || '',
  glmApiKey: process.env.GLM_API_KEY || '',
  openrouterApiKey: process.env.OPENROUTER_API_KEY || '',
  falApiKey: process.env.FAL_API_KEY || '',
  sarvamApiKey: process.env.SARVAM_API_KEY || '',
  elevenlabsApiKey: process.env.ELEVENLABS_API_KEY || ''
};

async function preAnalyzeMedia(assetsDir, filename) {
  if (!/\.(mp4|mov|webm|mp3|wav|m4a)$/i.test(filename)) return;
  try {
    const filePath = path.join(assetsDir, filename);
    const cacheDir = path.join(assetsDir, '.cache');
    await fs.mkdir(cacheDir, { recursive: true });
    const { stdout } = await execFileAsync(
      'ffprobe',
      ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', filePath],
      { timeout: 15000 }
    );
    const raw = JSON.parse(stdout);
    const v = (raw.streams || []).find((s) => s.codec_type === 'video');
    const a = (raw.streams || []).find((s) => s.codec_type === 'audio');
    const summary = {
      durationSec: Number(Number(raw.format?.duration || 0).toFixed(2)),
      sizeKB: Math.round(Number(raw.format?.size || 0) / 1024),
      video: v ? `${v.width}x${v.height}` : null,
      hasAudio: Boolean(a)
    };
    await fs.writeFile(path.join(cacheDir, `${filename}.json`), JSON.stringify(summary), 'utf8');
  } catch {
    // non-fatal background optimization
  }
}

function detectAspect(html = '') {
  const w = Number((html.match(/data-width="(\d+)"/) || [])[1] || 1920);
  const h = Number((html.match(/data-height="(\d+)"/) || [])[1] || 1080);
  return h > w ? '9:16' : '16:9';
}

await ensureProject(STUDIO_ROOT, 'default', 'Main Project');

const app = express();
app.use(express.json({ limit: '15mb' }));
app.use(express.static(path.join(STUDIO_ROOT, 'public'), {
  setHeaders: (res, filePath) => {
    if (filePath.includes(`${path.sep}assets${path.sep}`)) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    } else {
      res.setHeader('Cache-Control', 'no-store');
    }
  }
}));
app.use('/projects', express.static(path.join(STUDIO_ROOT, 'projects')));

const upload = multer({
  limits: { fileSize: 2 * 1024 * 1024 * 1024 },
  storage: multer.diskStorage({
    destination: async (req, _file, cb) => {
      const { paths } = await ensureProject(STUDIO_ROOT, req.params.id);
      cb(null, paths.assetsDir);
    },
    filename: (_req, file, cb) => {
      cb(null, file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_'));
    }
  })
});

async function renderProjectMp4(projectPaths, filename = 'video.mp4') {
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  await fs.mkdir(projectPaths.outputDir, { recursive: true });
  const rawPath = path.join(projectPaths.outputDir, `_raw_${safeName}`);
  const outPath = path.join(projectPaths.outputDir, safeName);
  const hfFontsBin = path.join(STUDIO_ROOT, 'node_modules', 'hyperframes', 'bin', 'hyperframes-localize-fonts.mjs');
  const hfBin = path.join(STUDIO_ROOT, 'node_modules', 'hyperframes', 'bin', 'hyperframes.mjs');
  // Localize Google Fonts before rendering so Kannada/Hindi/Tamil/English fonts never fall back
  await execFileAsync(process.execPath, [hfFontsBin, projectPaths.workspaceDir], { cwd: STUDIO_ROOT, timeout: 30000 }).catch(() => {});
  await execFileAsync(
    process.execPath,
    [hfBin, 'render', projectPaths.workspaceDir, '--output', rawPath],
    { cwd: STUDIO_ROOT, timeout: 180000 }
  );
  // Fast remux with faststart (zero re-encode overhead when already H.264); fallback to ultrafast re-encode only if needed
  try {
    await execFileAsync(
      'ffmpeg',
      ['-y', '-i', rawPath, '-c', 'copy', '-movflags', '+faststart', outPath],
      { cwd: STUDIO_ROOT, timeout: 60000 }
    );
  } catch {
    await execFileAsync(
      'ffmpeg',
      ['-y', '-i', rawPath, '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-c:a', 'aac', outPath],
      { cwd: STUDIO_ROOT, timeout: 120000 }
    );
  }
  await fs.rm(rawPath, { force: true }).catch(() => {});
  return { ok: true, outputUrl: `/projects/${projectPaths.id}/output/${safeName}`, outPath };
}

app.get('/api/status', async (_req, res) => {
  const [chrome, projects] = await Promise.all([
    checkChromeCdp(runtimeConfig.chromeCdpUrl),
    listProjects(STUDIO_ROOT)
  ]);
  res.json({ chrome, projects });
});

async function hasCmd(name) {
  try {
    await execFileAsync(process.platform === 'win32' ? 'where.exe' : 'which', [name], { timeout: 3000 });
    return true;
  } catch {
    return false;
  }
}

app.get('/api/setup', async (_req, res) => {
  const [chrome, ffmpeg, claude, agy, codex] = await Promise.all([
    checkChromeCdp(runtimeConfig.chromeCdpUrl),
    hasCmd('ffmpeg'),
    hasCmd('claude'),
    hasCmd('agy'),
    hasCmd('codex')
  ]);
  res.json({
    node: process.version,
    ffmpeg,
    hyperframes: true,
    claude,
    agy,
    codex,
    chromeCdp: chrome.connected
  });
});

app.get('/api/renders', async (_req, res) => {
  const projects = await listProjects(STUDIO_ROOT);
  const renders = [];
  for (const p of projects) {
    const paths = getProjectPaths(STUDIO_ROOT, p.id);
    const files = await fs.readdir(paths.outputDir).catch(() => []);
    for (const f of files.filter((x) => x.endsWith('.mp4'))) {
      const st = await fs.stat(path.join(paths.outputDir, f)).catch(() => ({ size: 0, mtimeMs: 0 }));
      renders.push({
        projectId: p.id,
        projectName: p.name,
        filename: f,
        url: `/projects/${p.id}/output/${f}`,
        sizeKB: Math.round(st.size / 1024),
        updatedAt: st.mtimeMs
      });
    }
  }
  res.json({ renders: renders.sort((a, b) => b.updatedAt - a.updatedAt) });
});

app.get('/api/projects', async (_req, res) => {
  res.json({ projects: await listProjects(STUDIO_ROOT) });
});

app.post('/api/projects', async (req, res) => {
  const name = (req.body?.name || '').trim() || `Project ${Date.now().toString().slice(-4)}`;
  const id = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}-${Date.now().toString(36).slice(-3)}`;
  const { meta } = await ensureProject(STUDIO_ROOT, id, name);
  res.json({ project: meta });
});

app.get('/api/settings', (_req, res) => {
  res.json({
    deepseekSet: Boolean(runtimeConfig.deepseekApiKey),
    kimiSet: Boolean(runtimeConfig.kimiApiKey),
    glmSet: Boolean(runtimeConfig.glmApiKey),
    openrouterSet: Boolean(runtimeConfig.openrouterApiKey),
    falSet: Boolean(runtimeConfig.falApiKey),
    sarvamSet: Boolean(runtimeConfig.sarvamApiKey),
    elevenlabsSet: Boolean(runtimeConfig.elevenlabsApiKey),
    chromeCdpUrl: runtimeConfig.chromeCdpUrl
  });
});

app.post('/api/settings', async (req, res) => {
  const b = req.body || {};
  const map = {
    deepseekApiKey: 'DEEPSEEK_API_KEY',
    kimiApiKey: 'KIMI_API_KEY',
    glmApiKey: 'GLM_API_KEY',
    openrouterApiKey: 'OPENROUTER_API_KEY',
    falApiKey: 'FAL_API_KEY',
    sarvamApiKey: 'SARVAM_API_KEY',
    elevenlabsApiKey: 'ELEVENLABS_API_KEY'
  };
  for (const k of Object.keys(map)) {
    if (typeof b[k] === 'string' && b[k].trim()) runtimeConfig[k] = b[k].trim();
  }
  if (typeof b.chromeCdpUrl === 'string' && b.chromeCdpUrl.trim()) runtimeConfig.chromeCdpUrl = b.chromeCdpUrl.trim();

  const lines = [
    `CHROME_CDP_URL=${runtimeConfig.chromeCdpUrl}`,
    `GOOGLE_FLOW_URL=${runtimeConfig.flowUrl}`,
    ...Object.entries(map).map(([k, envName]) => `${envName}=${runtimeConfig[k]}`),
    `PORT=${process.env.PORT || 3456}`
  ];
  await fs.writeFile(ENV_PATH, lines.join('\n') + '\n', 'utf8');
  res.json({ ok: true });
});

app.post('/api/projects/:id/cancel', (req, res) => {
  const child = activeChildren.get(req.params.id);
  if (child) {
    child.kill();
    activeChildren.delete(req.params.id);
    return res.json({ ok: true, cancelled: true });
  }
  res.json({ ok: true, cancelled: false });
});

app.get('/api/projects/:id', async (req, res) => {
  const { paths, meta } = await ensureProject(STUDIO_ROOT, req.params.id);
  const [assets, outputs, html] = await Promise.all([
    fs.readdir(paths.assetsDir).catch(() => []),
    fs.readdir(paths.outputDir).catch(() => []),
    fs.readFile(paths.htmlPath, 'utf8').catch(() => '')
  ]);
  res.json({ project: meta, assets, outputs, html, aspectRatio: detectAspect(html) });
});

app.delete('/api/projects/:id', async (req, res) => {
  if (req.params.id === 'default') {
    return res.status(400).json({ error: 'Cannot delete default project' });
  }
  await deleteProject(STUDIO_ROOT, req.params.id);
  res.json({ ok: true });
});

app.post('/api/projects/:id/composition', async (req, res) => {
  const { paths } = await ensureProject(STUDIO_ROOT, req.params.id);
  if (typeof req.body?.html !== 'string') return res.status(400).json({ error: 'html required' });
  await fs.writeFile(paths.htmlPath, req.body.html, 'utf8');
  res.json({ ok: true });
});

app.post('/api/projects/:id/upload', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const { paths } = await ensureProject(STUDIO_ROOT, req.params.id);
  // Kick off background pre-analysis immediately so prompting has 0ms media analysis latency
  preAnalyzeMedia(paths.assetsDir, req.file.filename);
  res.json({
    ok: true,
    filename: req.file.filename,
    url: `/projects/${req.params.id}/workspace/assets/${req.file.filename}`
  });
});

app.post('/api/projects/:id/render', async (req, res) => {
  try {
    const { paths } = await ensureProject(STUDIO_ROOT, req.params.id);
    const result = await renderProjectMp4(paths, req.body?.filename || 'video.mp4');
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/undo', async (req, res) => {
  const { paths } = await ensureProject(STUDIO_ROOT, req.params.id);
  const prevPath = path.join(paths.workspaceDir, 'index.prev.html');
  try {
    const prev = await fs.readFile(prevPath, 'utf8');
    await fs.writeFile(paths.htmlPath, prev, 'utf8');
    res.json({ ok: true, aspectRatio: detectAspect(prev) });
  } catch {
    res.status(400).json({ error: 'No previous version to restore yet.' });
  }
});

app.post('/api/projects/:id/pins', async (req, res) => {
  const { paths, meta } = await ensureProject(STUDIO_ROOT, req.params.id);
  meta.pins = Array.isArray(req.body?.pins) ? req.body.pins : [];
  await saveProjectMeta(STUDIO_ROOT, paths.id, meta);
  res.json({ ok: true });
});

app.post('/api/projects/:id/chat/stream', async (req, res) => {
  const { message, engine = 'claude', tier = 'eco' } = req.body || {};
  if (!message || !message.trim()) return res.status(400).json({ error: 'Message is required' });

  const { paths, meta } = await ensureProject(STUDIO_ROOT, req.params.id);
  const text = message.trim();

  // Save a restore point before every agent edit so Undo always works
  await fs.copyFile(paths.htmlPath, path.join(paths.workspaceDir, 'index.prev.html')).catch(() => {});

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive'
  });

  const send = (payload) => res.write(`data: ${JSON.stringify(payload)}\n\n`);

  try {
    meta.messages.push({ role: 'user', text, ts: Date.now() });
    await saveProjectMeta(STUDIO_ROOT, paths.id, meta);

    if (engine === 'gemini-web') {
      const [currentHtml, assets] = await Promise.all([
        fs.readFile(paths.htmlPath, 'utf8'),
        fs.readdir(paths.assetsDir).catch(() => [])
      ]);
      const webRes = await runGeminiWebEdit({
        message: text,
        currentHtml,
        assets,
        cdpUrl: runtimeConfig.chromeCdpUrl
      });
      if (webRes.ok && webRes.html) {
        await fs.writeFile(paths.htmlPath, webRes.html, 'utf8');
        send({ type: 'delta', text: webRes.reply });
        meta.messages.push({ role: 'assistant', text: webRes.reply, tools: ['gemini-web'], ts: Date.now() });
        await saveProjectMeta(STUDIO_ROOT, paths.id, meta);
        send({ type: 'done', compositionUpdated: true, renderedUrl: null });
      } else {
        send({ type: 'delta', text: webRes.message });
        send({ type: 'done', compositionUpdated: false, renderedUrl: null });
      }
      return res.end();
    }

    if (DIRECT_PROVIDERS[engine]) {
      const apiKey = runtimeConfig[`${engine}ApiKey`] || '';
      const directRes = await runDirectApi({
        provider: engine,
        tier,
        apiKey,
        message: text,
        history: meta.messages.slice(0, -1),
        projectDir: paths.dir,
        studioRoot: STUDIO_ROOT,
        cdpUrl: runtimeConfig.chromeCdpUrl,
        onEvent: (evt) => send(evt)
      });
      meta.messages.push({ role: 'assistant', text: directRes.reply, tools: directRes.toolsUsed, ts: Date.now() });
      await saveProjectMeta(STUDIO_ROOT, paths.id, meta);
      const updatedHtml = await fs.readFile(paths.htmlPath, 'utf8').catch(() => '');
      send({
        type: 'done',
        compositionUpdated: directRes.compositionUpdated,
        aspectRatio: detectAspect(updatedHtml),
        renderedUrl: directRes.rendered ? `/projects/${paths.id}/output/video.mp4` : null
      });
      return res.end();
    }

    const result = await streamAgentCli({
      engine,
      tier,
      message: text,
      projectDir: paths.dir,
      studioRoot: STUDIO_ROOT,
      sessionId: meta.sessionId,
      providerConfig: runtimeConfig,
      onSpawn: (child) => activeChildren.set(paths.id, child),
      onEvent: (evt) => send(evt)
    });
    activeChildren.delete(paths.id);

    if (result.sessionId) meta.sessionId = result.sessionId;
    meta.messages.push({ role: 'assistant', text: result.reply, tools: result.toolsUsed, ts: Date.now() });
    await saveProjectMeta(STUDIO_ROOT, paths.id, meta);

    const updatedHtml = await fs.readFile(paths.htmlPath, 'utf8').catch(() => '');
    send({
      type: 'done',
      compositionUpdated: result.compositionUpdated,
      aspectRatio: detectAspect(updatedHtml),
      renderedUrl: result.rendered ? `/projects/${paths.id}/output/video.mp4` : null
    });
  } catch (err) {
    send({ type: 'error', message: err.message });
  } finally {
    res.end();
  }
});

app.post('/api/flow/launch-chrome', async (_req, res) => {
  try {
    const status = await ensureChromeCdp(runtimeConfig.chromeCdpUrl, runtimeConfig.flowUrl);
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/vo/sarvam', async (req, res) => {
  res.json(await runSarvamVo({ text: req.body?.text || '', cdpUrl: runtimeConfig.chromeCdpUrl }));
});

app.post('/api/vo/gnani', async (req, res) => {
  res.json(await runGnaniVo({ text: req.body?.text || '', cdpUrl: runtimeConfig.chromeCdpUrl }));
});

app.post('/api/flow/open', async (req, res) => {
  const pid = req.body?.projectId || 'default';
  const p = getProjectPaths(STUDIO_ROOT, pid);
  res.json(
    await runGoogleFlow({
      prompt: req.body?.prompt || '',
      assetsDir: p.assetsDir,
      cdpUrl: runtimeConfig.chromeCdpUrl,
      flowUrl: runtimeConfig.flowUrl
    })
  );
});

app.post('/api/chatgpt/image', async (req, res) => {
  res.json(
    await runChatGptImage({
      prompt: req.body?.prompt || '',
      cdpUrl: runtimeConfig.chromeCdpUrl
    })
  );
});

const PORT = Number(process.env.PORT || 3456);
app.listen(PORT, () => {
  console.log(`\n  Video Studio running at http://localhost:${PORT}\n`);
});
