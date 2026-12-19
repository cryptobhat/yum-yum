import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile, spawn } from 'node:child_process';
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
import { renderComposition } from '../engine/render.mjs';
import { exportRoot, windowsSafeName } from '../engine/util.mjs';
import { loadBible, updateBible } from '../engine/storyBible.mjs';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STUDIO_ROOT = path.resolve(__dirname, '..');
const ENV_PATH = path.join(STUDIO_ROOT, '.env');
const activeChildren = new Map();
const activeAborts = new Map();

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
  elevenlabsApiKey: process.env.ELEVENLABS_API_KEY || '',
  metaAdLibraryToken: process.env.META_AD_LIBRARY_TOKEN || '',
  exportDir: process.env.YUMYUM_EXPORT_DIR || ''
};

/** Kill a process and everything it started (agent CLIs spawn MCP servers, ffmpeg, browsers...). */
function killTree(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === 'win32' && child.pid) {
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
  } else {
    try { child.kill('SIGKILL'); } catch {}
  }
}

function stopProjectRun(id) {
  let stopped = false;
  const child = activeChildren.get(id);
  if (child) { killTree(child); activeChildren.delete(id); stopped = true; }
  const ac = activeAborts.get(id);
  if (ac) { try { ac.abort(); } catch {} activeAborts.delete(id); stopped = true; }
  return stopped;
}

// ---- Undo history: snapshot index.html before every agent edit (keeps the last 30) ----
const HISTORY_MAX = 30;
async function snapshotComposition(paths) {
  const histDir = path.join(paths.dir, '.history');
  await fs.mkdir(histDir, { recursive: true });
  const cur = await fs.readFile(paths.htmlPath, 'utf8').catch(() => null);
  if (cur === null) return;
  const files = (await fs.readdir(histDir).catch(() => [])).filter((f) => f.endsWith('.html')).sort();
  const latest = files.length ? await fs.readFile(path.join(histDir, files[files.length - 1]), 'utf8').catch(() => '') : null;
  if (latest === cur) return;
  await fs.writeFile(path.join(histDir, `${Date.now()}.html`), cur, 'utf8');
  for (const old of files.slice(0, Math.max(0, files.length + 1 - HISTORY_MAX))) {
    await fs.rm(path.join(histDir, old), { force: true }).catch(() => {});
  }
}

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
app.use('/projects', express.static(path.join(STUDIO_ROOT, 'projects'), {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('index.html')) {
      res.setHeader('Cache-Control', 'no-store');
    }
  }
}));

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
  const [chrome, ffmpeg, python, claude, agy, codex, opencode, kilo] = await Promise.all([
    checkChromeCdp(runtimeConfig.chromeCdpUrl),
    hasCmd('ffmpeg'),
    hasCmd('python'),
    hasCmd('claude'),
    hasCmd('agy'),
    hasCmd('codex'),
    hasCmd('opencode'),
    hasCmd('kilo')
  ]);
  res.json({
    node: process.version,
    ffmpeg,
    python,
    hyperframes: true,
    claude,
    agy,
    codex,
    opencode,
    kilo,
    chromeCdp: chrome.connected,
    sarvamSet: Boolean(runtimeConfig.sarvamApiKey),
    openrouterSet: Boolean(runtimeConfig.openrouterApiKey),
    deepseekSet: Boolean(runtimeConfig.deepseekApiKey),
    metaAdLibrarySet: Boolean(runtimeConfig.metaAdLibraryToken)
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
    metaAdLibrarySet: Boolean(runtimeConfig.metaAdLibraryToken),
    chromeCdpUrl: runtimeConfig.chromeCdpUrl,
    exportDir: exportRoot()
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
    elevenlabsApiKey: 'ELEVENLABS_API_KEY',
    metaAdLibraryToken: 'META_AD_LIBRARY_TOKEN'
  };
  for (const k of Object.keys(map)) {
    if (typeof b[k] === 'string' && b[k].trim()) {
      runtimeConfig[k] = b[k].replace(/[\r\n]/g, '').trim();
      process.env[map[k]] = runtimeConfig[k];
    }
  }
  if (typeof b.chromeCdpUrl === 'string' && b.chromeCdpUrl.trim()) {
    runtimeConfig.chromeCdpUrl = b.chromeCdpUrl.replace(/[\r\n]/g, '').trim();
    process.env.CHROME_CDP_URL = runtimeConfig.chromeCdpUrl;
  }

  if (typeof b.exportDir === 'string') {
    runtimeConfig.exportDir = b.exportDir.replace(/[\r\n]/g, '').trim();
    process.env.YUMYUM_EXPORT_DIR = runtimeConfig.exportDir;
  }
  const updates = {
    CHROME_CDP_URL: runtimeConfig.chromeCdpUrl,
    GOOGLE_FLOW_URL: runtimeConfig.flowUrl,
    YUMYUM_EXPORT_DIR: runtimeConfig.exportDir,
    ...Object.fromEntries(Object.entries(map).map(([k, envName]) => [envName, runtimeConfig[k]]))
  };
  const existing = await fs.readFile(ENV_PATH, 'utf8').catch(() => '');
  const seen = new Set();
  const out = existing.split(/\r?\n/).filter((l, i, arr) => !(i === arr.length - 1 && l === '')).map((line) => {
    const m = line.match(/^([A-Z0-9_]+)=/);
    if (!m || !(m[1] in updates)) return line;
    seen.add(m[1]);
    return `${m[1]}=${String(updates[m[1]] ?? '').replace(/[\r\n]/g, '')}`;
  });
  for (const [k, v] of Object.entries(updates)) {
    if (!seen.has(k) && v) out.push(`${k}=${String(v).replace(/[\r\n]/g, '')}`);
  }
  await fs.writeFile(ENV_PATH, out.join('\n') + '\n', 'utf8');
  res.json({ ok: true });
});

app.post('/api/projects/:id/cancel', (req, res) => {
  res.json({ ok: true, cancelled: stopProjectRun(req.params.id) });
});

app.get('/api/projects/:id', async (req, res) => {
  const { paths, meta } = await ensureProject(STUDIO_ROOT, req.params.id);
  const [rawAssets, rawOutputs, html] = await Promise.all([
    fs.readdir(paths.assetsDir, { withFileTypes: true }).catch(() => []),
    fs.readdir(paths.outputDir, { withFileTypes: true }).catch(() => []),
    fs.readFile(paths.htmlPath, 'utf8').catch(() => '')
  ]);
  const assets = rawAssets.filter((e) => e.isFile() && !e.name.startsWith('.')).map((e) => e.name);
  const outputs = rawOutputs.filter((e) => e.isFile() && !e.name.startsWith('.')).map((e) => e.name);
  res.json({ project: meta, assets, outputs, html, aspectRatio: detectAspect(html) });
});

app.delete('/api/projects/:id/assets/:filename', async (req, res) => {
  const { paths } = await ensureProject(STUDIO_ROOT, req.params.id);
  const safeName = path.basename(req.params.filename || '');
  if (!safeName || safeName.startsWith('.')) return res.status(400).json({ error: 'Invalid filename' });
  const target = path.join(paths.assetsDir, safeName);
  await fs.rm(target, { force: true }).catch(() => {});
  res.json({ ok: true });
});

app.delete('/api/projects/:id', async (req, res) => {
  if (req.params.id === 'default') {
    return res.status(400).json({ error: 'Cannot delete default project' });
  }
  stopProjectRun(req.params.id);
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
    const r = await renderComposition({ projectDir: paths.dir, studioRoot: STUDIO_ROOT, filename: req.body?.filename || 'video.mp4', quality: req.body?.quality });
    res.json({ ok: true, outputUrl: `/projects/${paths.id}/output/${r.file}`, exportPath: r.exportPath, sizeKB: r.sizeKB, durationSec: r.durationSec });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/undo', async (req, res) => {
  const { paths } = await ensureProject(STUDIO_ROOT, req.params.id);
  const histDir = path.join(paths.dir, '.history');
  const cur = await fs.readFile(paths.htmlPath, 'utf8').catch(() => '');
  const files = (await fs.readdir(histDir).catch(() => [])).filter((f) => f.endsWith('.html')).sort();
  // legacy single restore point
  if (!files.length) {
    const prev = await fs.readFile(path.join(paths.workspaceDir, 'index.prev.html'), 'utf8').catch(() => null);
    if (prev === null) return res.status(400).json({ error: 'Nothing to undo yet.' });
    await fs.writeFile(paths.htmlPath, prev, 'utf8');
    return res.json({ ok: true, aspectRatio: detectAspect(prev), remaining: 0 });
  }
  while (files.length) {
    const f = files.pop();
    const fp = path.join(histDir, f);
    const snap = await fs.readFile(fp, 'utf8').catch(() => null);
    await fs.rm(fp, { force: true }).catch(() => {});
    if (snap !== null && snap !== cur) {
      await fs.writeFile(paths.htmlPath, snap, 'utf8');
      return res.json({ ok: true, aspectRatio: detectAspect(snap), remaining: files.length });
    }
  }
  res.status(400).json({ error: 'Nothing to undo yet.' });
});

// ---- Story bible (characters / style / voice locked per project) ----
app.get('/api/projects/:id/bible', async (req, res) => {
  const { paths } = await ensureProject(STUDIO_ROOT, req.params.id);
  res.json({ bible: await loadBible(paths.dir) });
});

app.post('/api/projects/:id/bible', async (req, res) => {
  const { paths } = await ensureProject(STUDIO_ROOT, req.params.id);
  res.json({ bible: await updateBible(paths.dir, req.body || {}) });
});

// ---- Export folder (~/Downloads/YumYum by default) ----
app.get('/api/exports', (_req, res) => res.json({ exportDir: exportRoot() }));

app.post('/api/exports/open', async (req, res) => {
  let dir = exportRoot();
  if (req.body?.projectName) {
    const sub = path.join(dir, windowsSafeName(req.body.projectName));
    if (await fs.stat(sub).then((st) => st.isDirectory()).catch(() => false)) dir = sub;
  }
  await fs.mkdir(dir, { recursive: true });
  const opener = process.platform === 'win32' ? 'explorer.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open';
  spawn(opener, [dir], { detached: true, stdio: 'ignore', windowsHide: false }).unref();
  res.json({ ok: true, exportDir: dir });
});

app.post('/api/projects/:id/pins', async (req, res) => {
  const { paths, meta } = await ensureProject(STUDIO_ROOT, req.params.id);
  meta.pins = Array.isArray(req.body?.pins) ? req.body.pins : [];
  await saveProjectMeta(STUDIO_ROOT, paths.id, meta);
  res.json({ ok: true });
});

app.post('/api/projects/:id/chat/stream', async (req, res) => {
  const { message, engine = 'claude', tier = 'eco' } = req.body || {};
  const mode = req.body?.mode === 'ask' ? 'ask' : 'auto';
  if (!message || !message.trim()) return res.status(400).json({ error: 'Message is required' });

  const { paths, meta } = await ensureProject(STUDIO_ROOT, req.params.id);
  const text = message.trim();

  // One run per project: a new prompt replaces the old run
  stopProjectRun(paths.id);
  // Restore point before every agent edit so Undo can step back through history
  if (mode === 'auto') await snapshotComposition(paths).catch(() => {});

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive'
  });

  let closed = false;
  let finished = false;
  res.on('close', () => {
    closed = true;
    // Tab closed / request aborted mid-run: stop the agent instead of letting it burn tokens unseen
    if (!finished) stopProjectRun(paths.id);
  });
  const heartbeat = setInterval(() => { if (!closed) { try { res.write(': ping\n\n'); } catch {} } }, 15000);
  const send = (payload) => {
    if (closed || res.writableEnded) return;
    try { res.write(`data: ${JSON.stringify(payload)}\n\n`); } catch {}
  };

  try {
    meta.messages.push({ role: 'user', text, mode, ts: Date.now() });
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
        send({ type: 'done', compositionUpdated: true, aspectRatio: detectAspect(webRes.html), renderedUrl: null });
      } else {
        send({ type: 'delta', text: webRes.message });
        meta.messages.push({ role: 'assistant', text: webRes.message, tools: ['gemini-web'], ts: Date.now() });
        await saveProjectMeta(STUDIO_ROOT, paths.id, meta);
        send({ type: 'done', compositionUpdated: false, renderedUrl: null });
      }
      finished = true;
      clearInterval(heartbeat);
      return res.end();
    }

    if (DIRECT_PROVIDERS[engine]) {
      const apiKey = runtimeConfig[`${engine}ApiKey`] || '';
      const ac = new AbortController();
      activeAborts.set(paths.id, ac);
      let directRes;
      try {
        directRes = await runDirectApi({
          provider: engine,
          tier,
          mode,
          apiKey,
          message: text,
          history: meta.messages.slice(0, -1),
          projectDir: paths.dir,
          studioRoot: STUDIO_ROOT,
          cdpUrl: runtimeConfig.chromeCdpUrl,
          signal: ac.signal,
          onEvent: (evt) => send(evt)
        });
      } finally {
        if (activeAborts.get(paths.id) === ac) activeAborts.delete(paths.id);
      }
      meta.messages.push({ role: 'assistant', text: directRes.reply, tools: directRes.toolsUsed, plan: mode === 'ask', ts: Date.now() });
      await saveProjectMeta(STUDIO_ROOT, paths.id, meta);
      const updatedHtml = await fs.readFile(paths.htmlPath, 'utf8').catch(() => '');
      send({
        type: 'done',
        compositionUpdated: directRes.compositionUpdated,
        aspectRatio: detectAspect(updatedHtml),
        renderedUrl: directRes.rendered ? `/projects/${paths.id}/output/video.mp4` : null
      });
      finished = true;
      clearInterval(heartbeat);
      return res.end();
    }

    let myChild = null;
    const result = await streamAgentCli({
      engine,
      tier,
      mode,
      message: text,
      projectDir: paths.dir,
      studioRoot: STUDIO_ROOT,
      sessionId: meta.sessionIds?.[engine] || null,
      providerConfig: runtimeConfig,
      onSpawn: (child) => { myChild = child; activeChildren.set(paths.id, child); },
      onEvent: (evt) => send(evt)
    });
    if (activeChildren.get(paths.id) === myChild) activeChildren.delete(paths.id);

    if (result.sessionId) {
      meta.sessionIds = { ...(meta.sessionIds || {}), [engine]: result.sessionId };
    }
    meta.messages.push({ role: 'assistant', text: result.reply, tools: result.toolsUsed, plan: mode === 'ask', ts: Date.now() });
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
    finished = true;
    clearInterval(heartbeat);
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
// Localhost only: this server can run agents with full file access, so never expose it to the LAN
const HOST = process.env.HOST || '127.0.0.1';
app.listen(PORT, HOST, () => {
  console.log(`\n  YumYum running at http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}  (renders also saved to ${exportRoot()})\n`);
});
