import fs from 'node:fs/promises';
import path from 'node:path';

const STARTER_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Composition</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      width: 1920px;
      height: 1080px;
      overflow: hidden;
      background: #0a0a0a;
      color: #fafafa;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    #root {
      width: 1920px;
      height: 1080px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 24px;
      background: #0a0a0a;
    }
    .kicker {
      font-size: 22px;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: #a1a1aa;
      animation: rise 0.6s ease-out both;
    }
    h1 {
      font-size: 92px;
      font-weight: 700;
      letter-spacing: -0.04em;
      color: #fafafa;
      animation: rise 0.8s ease-out 0.1s both;
    }
    .rule {
      width: 84px;
      height: 3px;
      background: #f97316;
      animation: rise 0.8s ease-out 0.2s both;
    }
    @keyframes rise {
      from { opacity: 0; transform: translateY(20px); }
      to { opacity: 1; transform: translateY(0); }
    }
  </style>
</head>
<body>
  <div id="root" data-composition-id="main" data-start="0" data-duration="5" data-width="1920" data-height="1080" data-fps="30">
    <div class="kicker">Untitled Sequence</div>
    <h1>Ready to Cut.</h1>
    <div class="rule"></div>
  </div>
</body>
</html>
`;

export function safeId(raw) {
  return String(raw || 'default')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 48) || 'default';
}

export function getProjectPaths(projectRoot, id) {
  const pid = safeId(id);
  const dir = path.join(projectRoot, 'projects', pid);
  return {
    id: pid,
    dir,
    workspaceDir: path.join(dir, 'workspace'),
    htmlPath: path.join(dir, 'workspace', 'index.html'),
    assetsDir: path.join(dir, 'workspace', 'assets'),
    outputDir: path.join(dir, 'output'),
    metaPath: path.join(dir, 'project.json')
  };
}

export async function ensureProject(projectRoot, id, name) {
  const p = getProjectPaths(projectRoot, id);
  await fs.mkdir(p.assetsDir, { recursive: true });
  await fs.mkdir(p.outputDir, { recursive: true });

  try {
    await fs.access(p.htmlPath);
  } catch {
    await fs.writeFile(p.htmlPath, STARTER_HTML, 'utf8');
  }

  let meta;
  try {
    meta = JSON.parse(await fs.readFile(p.metaPath, 'utf8'));
  } catch {
    meta = {
      id: p.id,
      name: name || p.id,
      createdAt: new Date().toISOString(),
      sessionId: null,
      messages: []
    };
    await fs.writeFile(p.metaPath, JSON.stringify(meta, null, 2), 'utf8');
  }
  return { paths: p, meta };
}

export async function listProjects(projectRoot) {
  const base = path.join(projectRoot, 'projects');
  await fs.mkdir(base, { recursive: true });
  const entries = await fs.readdir(base, { withFileTypes: true });
  const dirs = entries.filter((e) => e.isDirectory()).map((e) => e.name);

  if (dirs.length === 0) {
    await ensureProject(projectRoot, 'default', 'Main Project');
    dirs.push('default');
  }

  const results = [];
  for (const d of dirs) {
    const { meta } = await ensureProject(projectRoot, d);
    results.push({ id: meta.id, name: meta.name, createdAt: meta.createdAt });
  }
  return results.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function saveProjectMeta(projectRoot, id, meta) {
  const p = getProjectPaths(projectRoot, id);
  await fs.writeFile(p.metaPath, JSON.stringify(meta, null, 2), 'utf8');
}

export async function deleteProject(projectRoot, id) {
  const p = getProjectPaths(projectRoot, id);
  await fs.rm(p.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
}
