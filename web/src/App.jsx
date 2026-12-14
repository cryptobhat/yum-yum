import React, { useState, useEffect, useRef } from 'react';

const STYLES = [
  { name: 'Minimal Kinetic', desc: 'High-contrast monochrome typography with crisp slide-in beats.', prompt: 'Use a minimal monochrome kinetic typography style for: ' },
  { name: 'Bold Reel Captions', desc: '9:16 vertical short with punchy lower-center highlighted captions.', prompt: 'Use the reel-pipeline skill with bold 9:16 kinetic captions for: ' },
  { name: 'Dark Studio Promo', desc: '16:9 product showcase with clean callouts and end CTA.', prompt: 'Build a 16:9 dark studio product promo with clean metric callouts for: ' },
  { name: 'Talking Head + Lower Thirds', desc: 'Google Flow presenter clip layered with sleek lower-third badges.', prompt: 'Use the talking-head-edit skill with clean lower-third badges for: ' }
];

const STARTERS = [
  ['Create a Reel', 'Use the reel-pipeline skill to create a 9:16 vertical reel with bold animated captions'],
  ['Talking Head Video', 'Use the talking-head-edit skill to plan a talking-head intro and open Google Flow'],
  ['Product Promo', 'Create a 16:9 product launch promo with clean kinetic typography'],
  ['WhatsApp Status', 'Create a 15-second 9:16 WhatsApp status video with crisp minimal text animations'],
  ['Voiceover Explainer', 'Suggest voiceover tones and music moods for an explainer video']
];

const ENGINES = [
  ['deepseek', 'DeepSeek V3 (Fast API)'],
  ['kimi', 'Kimi K2 (Fast API)'],
  ['glm', 'Zhipu GLM (Fast API)'],
  ['openrouter', 'OpenRouter (Fast API)'],
  ['agy', 'Antigravity (agy CLI)'],
  ['claude', 'Claude Code CLI'],
  ['codex', 'Codex CLI'],
  ['gemini-web', 'Gemini Web (Chrome)']
];

const YUM_LOADERS = [
  'Adding recipes...',
  'Steaming the bun...',
  'Simmering the cuts...',
  'Sprinkling captions...',
  'Seasoning the audio mix...',
  'Plating your frames...',
  'Taste-testing the beat...'
];

const TOOL_LABELS = {
  run_command: 'Processing media',
  write_to_file: 'Building video scene',
  replace_file_content: 'Refining video edit',
  multi_replace_file_content: 'Refining video edit',
  view_file: 'Reading project files',
  read_composition: 'Reading timeline',
  patch_composition: 'Applying edit',
  write_composition: 'Building timeline',
  analyze_video_frames: 'Analyzing video frames',
  analyze_audio: 'Analyzing audio',
  generate_sfx: 'Generating sound effect',
  generate_vo_versions: 'Generating voiceover takes',
  generate_music_versions: 'Generating music beds',
  generate_talking_head: 'Generating talking head in Flow',
  generate_image: 'Generating image in ChatGPT',
  download_youtube: 'Downloading YouTube media',
  render_hyperframes: 'Rendering MP4',
  search_pinterest: 'Searching Pinterest',
  search_google: 'Searching web'
};

function friendlyTool(name) {
  const clean = String(name || '').replace(/^mcp__[^_]+__/, '');
  return TOOL_LABELS[clean] || clean.replace(/_/g, ' ');
}

export default function App() {
  const [screen, setScreen] = useState('home');
  const [chromeConnected, setChromeConnected] = useState(false);
  const [projects, setProjects] = useState([]);
  const [jobSearch, setJobSearch] = useState('');

  // Home state
  const [homePrompt, setHomePrompt] = useState('');
  const [homeFiles, setHomeFiles] = useState([]);
  const [engine, setEngine] = useState('agy');
  const [tier, setTier] = useState('eco');

  // Active Job state
  const [activeJob, setActiveJob] = useState(null);
  const [jobAssets, setJobAssets] = useState([]);
  const [jobOutputs, setJobOutputs] = useState([]);
  const [messages, setMessages] = useState([]);
  const [aspectRatio, setAspectRatio] = useState('16:9');
  const [previewReady, setPreviewReady] = useState(false);
  const [previewLoaded, setPreviewLoaded] = useState(false);
  const [previewKey, setPreviewKey] = useState(0);
  const [jobTab, setJobTab] = useState('preview');
  const [chatInput, setChatInput] = useState('');
  const [busyJobs, setBusyJobs] = useState({});
  const [rendering, setRendering] = useState(false);
  const [loaderIdx, setLoaderIdx] = useState(0);

  // Frame scrubber + tap-on-frame comment state
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(5);
  const [commentMode, setCommentMode] = useState(false);
  const [pendingPin, setPendingPin] = useState(null); // { x, y, time }
  const [pinText, setPinText] = useState('');
  const [pins, setPins] = useState([]);

  // Other screens
  const [allRenders, setAllRenders] = useState([]);
  const [setupInfo, setSetupInfo] = useState(null);
  const [settings, setSettings] = useState({});
  const [keyInputs, setKeyInputs] = useState({});

  const viewportRef = useRef(null);
  const iframeRef = useRef(null);
  const chatEndRef = useRef(null);
  const homeFileRef = useRef(null);
  const chatFileRef = useRef(null);

  const isCurrentBusy = activeJob ? Boolean(busyJobs[activeJob.id]) : false;

  async function refreshStatus() {
    const r = await fetch('/api/status').then((x) => x.json()).catch(() => null);
    if (!r) return;
    setChromeConnected(Boolean(r.chrome?.connected));
    setProjects(r.projects || []);
  }

  useEffect(() => {
    refreshStatus();
    const id = setInterval(refreshStatus, 10000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!isCurrentBusy && !rendering) return;
    const id = setInterval(() => setLoaderIdx((i) => (i + 1) % YUM_LOADERS.length), 2400);
    return () => clearInterval(id);
  }, [isCurrentBusy, rendering]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    const vp = viewportRef.current;
    const ifr = iframeRef.current;
    if (!vp || !ifr || !previewReady) return;
    const rescale = () => {
      const rect = vp.getBoundingClientRect();
      if (!rect.width) return;
      const bw = aspectRatio === '9:16' ? 1080 : 1920;
      const bh = aspectRatio === '9:16' ? 1920 : 1080;
      ifr.style.width = `${bw}px`;
      ifr.style.height = `${bh}px`;
      ifr.style.transform = `scale(${Math.min(rect.width / bw, rect.height / bh)})`;
    };
    const obs = new ResizeObserver(rescale);
    obs.observe(vp);
    rescale();
    return () => obs.disconnect();
  }, [aspectRatio, previewReady, jobTab, screen]);

  function seekFrame(timeSec) {
    const t = Math.max(0, Math.min(duration, Number(timeSec.toFixed(2))));
    setCurrentTime(t);
    setIsPlaying(false);
    try {
      const doc = iframeRef.current?.contentDocument;
      if (!doc) return;
      doc.getAnimations().forEach((a) => { a.pause(); a.currentTime = t * 1000; });
      doc.querySelectorAll('video, audio').forEach((m) => { m.pause(); m.currentTime = t; });
    } catch {}
  }

  function togglePlay() {
    const next = !isPlaying;
    setIsPlaying(next);
    try {
      const doc = iframeRef.current?.contentDocument;
      if (!doc) return;
      doc.getAnimations().forEach((a) => (next ? a.play() : a.pause()));
      doc.querySelectorAll('video, audio').forEach((m) => (next ? m.play().catch(() => {}) : m.pause()));
    } catch {}
  }

  function handleFrameClick(e) {
    if (!commentMode || !viewportRef.current) return;
    const rect = viewportRef.current.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);
    seekFrame(currentTime);
    setPendingPin({ x, y, time: currentTime });
    setPinText('');
  }

  function submitPinComment() {
    if (!pendingPin || !pinText.trim() || !activeJob) return;
    const note = pinText.trim();
    const saved = { ...pendingPin, text: note, id: Date.now() };
    const nextPins = [...pins, saved];
    setPins(nextPins);
    fetch(`/api/projects/${activeJob.id}/pins`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pins: nextPins })
    }).catch(() => {});
    setPendingPin(null);
    setPinText('');
    setCommentMode(false);
    sendPrompt(`[Frame comment at ${saved.time}s, position (${saved.x}%, ${saved.y}%)]: ${note}`);
  }

  async function openJob(id) {
    const data = await fetch(`/api/projects/${id}`).then((r) => r.json());
    setActiveJob(data.project);
    setJobAssets(data.assets || []);
    setJobOutputs(data.outputs || []);
    setPins(data.project.pins || []);
    setMessages(data.project.messages?.length ? data.project.messages : [{ role: 'assistant', text: 'Job ready. Describe what you want to build or change.' }]);
    setAspectRatio(data.aspectRatio || '16:9');
    const ready = (data.project.messages && data.project.messages.length > 0) || (data.outputs && data.outputs.length > 0);
    setPreviewReady(ready);
    setPreviewKey((k) => k + 1);
    setJobTab('preview');
    setScreen('job');
  }

  async function startFromHome() {
    const text = homePrompt.trim();
    if (!text && !homeFiles.length) return;
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: (text || homeFiles[0].name).slice(0, 36) })
    }).then((r) => r.json());

    const uploaded = [];
    for (const f of homeFiles) {
      const fd = new FormData();
      fd.append('file', f);
      const up = await fetch(`/api/projects/${res.project.id}/upload`, { method: 'POST', body: fd }).then((r) => r.json());
      if (up.ok) uploaded.push(`./assets/${up.filename}`);
    }
    setHomeFiles([]);
    setHomePrompt('');
    await openJob(res.project.id);
    const prompt = [text, uploaded.length ? `Uploaded files: ${uploaded.join(', ')}` : ''].filter(Boolean).join('\n');
    if (prompt) sendPrompt(prompt, res.project.id);
  }

  async function sendPrompt(overrideText, targetJobId) {
    const jobId = targetJobId || activeJob?.id;
    const text = (overrideText ?? chatInput).trim();
    if (!text || !jobId) return;
    if (overrideText === undefined) setChatInput('');

    // Immediate interrupt if job is already running
    if (busyJobs[jobId]) {
      await fetch(`/api/projects/${jobId}/cancel`, { method: 'POST' });
      await new Promise((r) => setTimeout(r, 250));
    }

    setBusyJobs((b) => ({ ...b, [jobId]: true }));
    setMessages((m) => [...m, { role: 'user', text }, { role: 'assistant', text: '', tools: [] }]);

    try {
      const res = await fetch(`/api/projects/${jobId}/chat/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, engine, tier })
      });
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const parts = buf.split('\n\n');
        buf = parts.pop() || '';
        for (const part of parts) {
          if (!part.startsWith('data: ')) continue;
          const evt = JSON.parse(part.slice(6));
          if (evt.type === 'delta') {
            setMessages((prev) => {
              const copy = [...prev];
              const last = copy[copy.length - 1];
              copy[copy.length - 1] = { ...last, text: (last.text || '') + evt.text };
              return copy;
            });
          } else if (evt.type === 'tool') {
            setMessages((prev) => {
              const copy = [...prev];
              const last = copy[copy.length - 1];
              copy[copy.length - 1] = { ...last, tools: [...(last.tools || []), evt.name] };
              return copy;
            });
          } else if (evt.type === 'error') {
            setMessages((prev) => {
              const copy = [...prev];
              copy[copy.length - 1] = { ...copy[copy.length - 1], text: `That did not start. ${evt.message}` };
              return copy;
            });
          } else if (evt.type === 'done') {
            if (evt.aspectRatio) setAspectRatio(evt.aspectRatio);
            if (evt.compositionUpdated) {
              setPreviewReady(true);
              setPreviewKey((k) => k + 1);
              setJobTab('preview');
            }
            if (evt.renderedUrl) {
              openJob(jobId).then(() => setJobTab('renders'));
            }
          }
        }
      }
    } catch (err) {
      setMessages((prev) => {
        const copy = [...prev];
        copy[copy.length - 1] = { ...copy[copy.length - 1], text: `That did not start. ${err.message}` };
        return copy;
      });
    } finally {
      setBusyJobs((b) => ({ ...b, [jobId]: false }));
    }
  }

  async function uploadToJob(files) {
    if (!activeJob) return;
    const added = [];
    for (const f of files) {
      const fd = new FormData();
      fd.append('file', f);
      const d = await fetch(`/api/projects/${activeJob.id}/upload`, { method: 'POST', body: fd }).then((r) => r.json());
      if (d.ok) added.push(`./assets/${d.filename}`);
    }
    if (added.length) {
      setChatInput((v) => (v ? `${v} ${added.join(' ')}` : added.join(' ')));
      const fresh = await fetch(`/api/projects/${activeJob.id}`).then((r) => r.json());
      setJobAssets(fresh.assets || []);
    }
  }

  async function exportMp4() {
    if (!activeJob) return;
    setRendering(true);
    try {
      const r = await fetch(`/api/projects/${activeJob.id}/render`, { method: 'POST' }).then((x) => x.json());
      if (r.error) throw new Error(r.error);
      await openJob(activeJob.id);
      setJobTab('renders');
    } catch (e) {
      setMessages((m) => [...m, { role: 'assistant', text: `Render failed: ${e.message}` }]);
    } finally {
      setRendering(false);
    }
  }

  function goScreen(s) {
    setScreen(s);
    if (s === 'jobs') refreshStatus();
    if (s === 'renders') fetch('/api/renders').then((r) => r.json()).then((d) => setAllRenders(d.renders || []));
    if (s === 'setup') fetch('/api/setup').then((r) => r.json()).then(setSetupInfo);
    if (s === 'settings') fetch('/api/settings').then((r) => r.json()).then(setSettings);
  }

  async function saveAllKeys() {
    await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(keyInputs)
    });
    setKeyInputs({});
    fetch('/api/settings').then((r) => r.json()).then(setSettings);
  }

  return (
    <div className="app-shell">
      <aside className="ax-sidebar">
        <div className="ax-brand">
          <svg width="26" height="26" viewBox="0 0 36 36" fill="none" aria-hidden="true">
            <ellipse cx="18" cy="21" rx="14" ry="11.5" fill="#fff7ed" stroke="#f97316" strokeWidth="2" />
            <path d="M13 11.5C14.5 9.2 16.5 8.5 18 8.5C19.5 8.5 21.5 9.2 23 11.5" stroke="#f97316" strokeWidth="2" strokeLinecap="round" />
            <circle cx="13" cy="20" r="1.8" fill="#18181b" />
            <circle cx="23" cy="20" r="1.8" fill="#18181b" />
            <ellipse cx="9.8" cy="22.5" rx="2.2" ry="1.2" fill="#fb923c" opacity="0.65" />
            <ellipse cx="26.2" cy="22.5" rx="2.2" ry="1.2" fill="#fb923c" opacity="0.65" />
            <path d="M15.2 23.2C16.2 24.8 19.8 24.8 20.8 23.2" stroke="#18181b" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <span>YumYum</span>
        </div>
        {[
          ['home', 'Home'],
          ['jobs', 'Jobs'],
          ['styles', 'Styles'],
          ['renders', 'Renders'],
          ['setup', 'Setup'],
          ['settings', 'Connections']
        ].map(([id, label]) => (
          <button key={id} className={`ax-nav-item ${screen === id ? 'active' : ''}`} onClick={() => goScreen(id)}>
            {label}
          </button>
        ))}
        <div className="ax-spacer" />
        <div className="ax-sidebar-foot">
          <button
            className="ax-btn"
            style={{ width: '100%', justifyContent: 'flex-start' }}
            onClick={() => fetch('/api/flow/launch-chrome', { method: 'POST' }).then(() => setTimeout(refreshStatus, 2000))}
          >
            <span className={`ax-dot ${chromeConnected ? 'ok' : ''}`} />
            <span>{chromeConnected ? 'Chrome Connected' : 'Connect Chrome'}</span>
          </button>
        </div>
      </aside>

      <main className="ax-main">
        {screen === 'home' && (
          <div className="ax-home">
            <div className="ax-hero-title">Describe what to make or change.</div>
            <div className="ax-hero-sub">Astryx Studio · Local HyperFrames + FFmpeg · Token-Optimized</div>
            <div
              className="ax-composer-card"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                setHomeFiles((f) => [...f, ...Array.from(e.dataTransfer.files)]);
              }}
            >
              <textarea
                className="ax-textarea"
                placeholder="Describe your video, attach clips or images, or paste a YouTube link..."
                value={homePrompt}
                onChange={(e) => setHomePrompt(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); startFromHome(); } }}
              />
              {homeFiles.length > 0 && (
                <div className="ax-thumb-strip">
                  {homeFiles.map((f, idx) => (
                    <div key={idx} className="ax-thumb-chip">
                      {f.type.startsWith('image/') && <img src={URL.createObjectURL(f)} alt="" />}
                      <span>{f.name}</span>
                      <span style={{ cursor: 'pointer' }} onClick={() => setHomeFiles((p) => p.filter((_, i) => i !== idx))}>×</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="ax-row">
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button className="ax-btn" type="button" onClick={() => homeFileRef.current?.click()}>+ Attach Media</button>
                  <input ref={homeFileRef} type="file" hidden multiple onChange={(e) => {
                    const picked = Array.from(e.target.files || []);
                    e.target.value = '';
                    if (picked.length) setHomeFiles((f) => [...f, ...picked]);
                  }} />
                  <select className="ax-select" value={engine} onChange={(e) => setEngine(e.target.value)}>
                    {ENGINES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                  <select className="ax-select" value={tier} onChange={(e) => setTier(e.target.value)}>
                    <option value="eco">Eco (Low)</option>
                    <option value="balanced">Balanced</option>
                    <option value="pro">Pro</option>
                  </select>
                </div>
                <button className="ax-btn ax-btn-accent" onClick={startFromHome}>Start Job</button>
              </div>
            </div>
            <div className="ax-starters">
              {STARTERS.map(([label, p]) => (
                <button key={label} className="ax-btn" onClick={() => setHomePrompt(p)}>{label}</button>
              ))}
            </div>
          </div>
        )}

        {screen === 'jobs' && (
          <div className="ax-page">
            <div className="ax-row">
              <div className="ax-page-title">Jobs</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input className="ax-input" placeholder="Search jobs..." value={jobSearch} onChange={(e) => setJobSearch(e.target.value)} />
                <button className="ax-btn ax-btn-primary" onClick={async () => {
                  const name = prompt('Job name:');
                  if (!name) return;
                  const r = await fetch('/api/projects', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) }).then((x) => x.json());
                  openJob(r.project.id);
                }}>+ New Job</button>
              </div>
            </div>
            <div className="ax-grid">
              {projects.filter((p) => p.name.toLowerCase().includes(jobSearch.toLowerCase())).map((p) => (
                <div key={p.id} className="ax-card">
                  <div className="ax-card-title">{p.name}</div>
                  <div className="ax-card-meta">{new Date(p.createdAt).toLocaleString()}</div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                    <button className="ax-btn ax-btn-primary" onClick={() => openJob(p.id)}>Open</button>
                    {p.id !== 'default' && (
                      <button className="ax-btn" onClick={() => fetch(`/api/projects/${p.id}`, { method: 'DELETE' }).then(refreshStatus)}>Delete</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {screen === 'styles' && (
          <div className="ax-page">
            <div className="ax-page-title">Styles</div>
            <div className="ax-grid">
              {STYLES.map((s) => (
                <div key={s.name} className="ax-card">
                  <div className="ax-card-title">{s.name}</div>
                  <div className="ax-card-meta">{s.desc}</div>
                  <div style={{ marginTop: 6 }}>
                    <button className="ax-btn ax-btn-primary" onClick={() => { setHomePrompt(s.prompt); setScreen('home'); }}>Use Style</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {screen === 'renders' && (
          <div className="ax-page">
            <div className="ax-page-title">Renders</div>
            <div className="ax-grid">
              {allRenders.length === 0 && <div className="ax-card-meta">No rendered videos yet.</div>}
              {allRenders.map((r) => (
                <div key={`${r.projectId}-${r.filename}`} className="ax-card">
                  <video src={r.url} controls style={{ width: '100%', borderRadius: 6, background: '#000' }} />
                  <div className="ax-card-title">{r.projectName} / {r.filename}</div>
                  <div className="ax-card-meta">{r.sizeKB} KB</div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <a href={r.url} download style={{ textDecoration: 'none' }}><button className="ax-btn">Download</button></a>
                    <button className="ax-btn" onClick={() => openJob(r.projectId)}>Open Job</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {screen === 'setup' && (
          <div className="ax-page">
            <div className="ax-row">
              <div className="ax-page-title">Setup Checklist</div>
              <button className="ax-btn" onClick={() => goScreen('setup')}>Re-check</button>
            </div>
            {setupInfo && [
              ['Node.js Runtime', true, setupInfo.node],
              ['FFmpeg (local video/audio)', setupInfo.ffmpeg, setupInfo.ffmpeg ? 'Installed' : 'Missing'],
              ['HyperFrames Engine', true, 'Bundled'],
              ['Claude Code CLI', setupInfo.claude, setupInfo.claude ? 'Ready' : 'Not installed'],
              ['Antigravity CLI (agy)', setupInfo.agy, setupInfo.agy ? 'Ready' : 'Not installed'],
              ['Codex CLI', setupInfo.codex, setupInfo.codex ? 'Ready' : 'Not installed'],
              ['Chrome CDP (Flow / ChatGPT / Sarvam / Gnani)', setupInfo.chromeCdp, setupInfo.chromeCdp ? 'Connected' : 'Click Connect Chrome']
            ].map(([label, ok, detail]) => (
              <div key={label} className="ax-card" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className={`ax-dot ${ok ? 'ok' : ''}`} />
                  <strong>{label}</strong>
                </div>
                <span className="ax-tag">{detail}</span>
              </div>
            ))}
          </div>
        )}

        {screen === 'settings' && (
          <div className="ax-page">
            <div className="ax-row">
              <div className="ax-page-title">Connections &amp; Admin</div>
              <button className="ax-btn ax-btn-accent" onClick={saveAllKeys}>Save All Keys</button>
            </div>

            <div className="ax-card-meta" style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>1-Click Browser Subscriptions ($0 extra)</div>
            <div className="ax-grid">
              {[
                ['Google Flow', 'Talking heads & Veo video', '/api/flow/open'],
                ['ChatGPT', 'Image generation', '/api/chatgpt/image'],
                ['Sarvam AI', 'Indian voiceover (Bulbul)', '/api/vo/sarvam'],
                ['Gnani.ai', 'Voiceover (Vachana)', '/api/vo/gnani']
              ].map(([title, desc, ep]) => (
                <div key={title} className="ax-card">
                  <div className="ax-card-title">{title}</div>
                  <div className="ax-card-meta">{desc}</div>
                  <button className="ax-btn" onClick={() => fetch(ep, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })}>Connect in 1 Click</button>
                </div>
              ))}
            </div>

            <div className="ax-card-meta" style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>Fast Direct LLM &amp; Media APIs</div>
            <div className="ax-grid">
              {[
                ['deepseekApiKey', 'deepseekSet', 'DeepSeek V3 (~$0.01/vid)', 'sk-...'],
                ['kimiApiKey', 'kimiSet', 'Kimi K2 (Moonshot)', 'sk-...'],
                ['glmApiKey', 'glmSet', 'Zhipu GLM (Z.AI)', '...'],
                ['openrouterApiKey', 'openrouterSet', 'OpenRouter (Any Model)', 'sk-or-...'],
                ['falApiKey', 'falSet', 'fal.ai (Kling / Wan / Flux)', 'fal key...'],
                ['sarvamApiKey', 'sarvamSet', 'Sarvam AI API', 'sarvam key...'],
                ['elevenlabsApiKey', 'elevenlabsSet', 'ElevenLabs (Optional)', 'xi-...']
              ].map(([field, flag, label, ph]) => (
                <div key={field} className="ax-card">
                  <div className="ax-card-title">{label}</div>
                  <div className="ax-card-meta">{settings[flag] ? 'Connected' : 'Not set'}</div>
                  <input
                    className="ax-input"
                    placeholder={ph}
                    value={keyInputs[field] || ''}
                    onChange={(e) => setKeyInputs((k) => ({ ...k, [field]: e.target.value }))}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {screen === 'job' && activeJob && (
          <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
            <div className="ax-job-bar">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button className="ax-btn" onClick={() => goScreen('jobs')}>← Jobs</button>
                <strong>{activeJob.name}</strong>
                <span className="ax-tag">{isCurrentBusy ? 'running...' : 'idle'}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <select className="ax-select" value={engine} onChange={(e) => setEngine(e.target.value)}>
                  {ENGINES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                <select className="ax-select" value={tier} onChange={(e) => setTier(e.target.value)}>
                  <option value="eco">Eco (Low)</option>
                  <option value="balanced">Balanced</option>
                  <option value="pro">Pro</option>
                </select>
                <button className="ax-btn ax-btn-accent" disabled={rendering} onClick={exportMp4}>
                  {rendering ? 'Rendering...' : 'Export MP4'}
                </button>
              </div>
            </div>

            <div className="ax-job-split">
              <div className="ax-chat-pane">
                <div className="ax-chat-scroll">
                  {messages.map((m, idx) => (
                    <div key={idx} className={`ax-msg ${m.role}`}>
                      <div className="ax-msg-role">{m.role === 'user' ? 'You' : 'Director'}</div>
                      {m.tools?.length > 0 && (
                        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                          {[...new Set(m.tools.map(friendlyTool))].map((t, i) => (
                            <span key={i} className="ax-tag">{t}</span>
                          ))}
                        </div>
                      )}
                      <div className="ax-msg-body">
                        {m.text || (isCurrentBusy && idx === messages.length - 1 ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--accent)', fontWeight: 500 }}>
                            <span className="ax-brand-dot" />
                            {YUM_LOADERS[loaderIdx]}
                          </span>
                        ) : '')}
                      </div>
                    </div>
                  ))}
                  <div ref={chatEndRef} />
                </div>

                <div
                  className="ax-chat-composer"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { e.preventDefault(); uploadToJob(e.dataTransfer.files); }}
                >
                  {jobAssets.length > 0 && (
                    <div className="ax-thumb-strip">
                      {jobAssets.map((f) => {
                        const url = `/projects/${activeJob.id}/workspace/assets/${encodeURIComponent(f)}`;
                        const isImg = /\.(png|jpe?g|webp|gif)$/i.test(f);
                        return (
                          <div key={f} className="ax-thumb-chip" onClick={() => setChatInput((v) => `${v ? v + ' ' : ''}./assets/${f}`)}>
                            {isImg && <img src={url} alt="" />}
                            <span>{f}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <div style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 10, padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <textarea
                      className="ax-textarea"
                      style={{ minHeight: 48, fontSize: 13 }}
                      placeholder="Describe what to make or change... (drop videos/images here)"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendPrompt(); } }}
                    />
                    <div className="ax-row">
                      <div>
                        <button className="ax-btn" type="button" style={{ padding: '4px 9px', fontSize: 11.5 }} onClick={() => chatFileRef.current?.click()}>+ Attach Media</button>
                        <input ref={chatFileRef} type="file" hidden multiple onChange={(e) => {
                          const picked = Array.from(e.target.files || []);
                          e.target.value = '';
                          if (picked.length) uploadToJob(picked);
                        }} />
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {isCurrentBusy && (
                          <button className="ax-btn ax-btn-danger" onClick={() => fetch(`/api/projects/${activeJob.id}/cancel`, { method: 'POST' })}>Stop</button>
                        )}
                        <button className="ax-btn ax-btn-primary" onClick={() => sendPrompt()}>Run</button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="ax-visual-pane">
                <div className="ax-tab-bar">
                  <div className="ax-tabs">
                    {['preview', 'files', 'renders'].map((t) => (
                      <button key={t} className={`ax-tab ${jobTab === t ? 'active' : ''}`} onClick={() => setJobTab(t)}>
                        {t[0].toUpperCase() + t.slice(1)}
                      </button>
                    ))}
                  </div>
                  {previewReady && jobTab === 'preview' && (
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        className="ax-btn"
                        onClick={async () => {
                          const r = await fetch(`/api/projects/${activeJob.id}/undo`, { method: 'POST' }).then((x) => x.json());
                          if (r.ok) {
                            if (r.aspectRatio) setAspectRatio(r.aspectRatio);
                            setPreviewKey((k) => k + 1);
                          }
                        }}
                      >Undo</button>
                      <button
                        className={`ax-btn ${commentMode ? 'ax-btn-accent' : ''}`}
                        onClick={() => { setCommentMode((c) => !c); setPendingPin(null); }}
                      >
                        {commentMode ? 'Tap Frame to Pin...' : 'Comment on Frame'}
                      </button>
                      <button className="ax-btn" onClick={() => { setPreviewKey((k) => k + 1); setCurrentTime(0); setIsPlaying(true); }}>Replay</button>
                    </div>
                  )}
                </div>

                <div className="ax-tab-body">
                  {jobTab === 'preview' && (
                    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, gap: 12 }}>
                      <div className="ax-stage-center">
                        {!previewReady ? (
                          <div style={{ textAlign: 'center', color: 'var(--dim)', maxWidth: 320, lineHeight: 1.5 }}>
                            <div style={{ color: 'var(--muted)', fontWeight: 500, marginBottom: 4 }}>No video yet</div>
                            Describe what you want in chat — your preview will appear here as soon as it's ready.
                          </div>
                        ) : (
                          <div
                            ref={viewportRef}
                            className={`ax-viewport ${aspectRatio === '9:16' ? 'vertical' : ''}`}
                            style={{ cursor: commentMode ? 'crosshair' : 'default' }}
                            onClick={handleFrameClick}
                          >
                            <iframe
                              ref={iframeRef}
                              src={`/projects/${activeJob.id}/workspace/index.html?t=${previewKey}`}
                              style={{
                                pointerEvents: commentMode ? 'none' : 'auto',
                                opacity: previewLoaded ? 1 : 0,
                                transition: 'opacity 0.15s ease'
                              }}
                              onLoad={() => {
                                try {
                                  const vp = viewportRef.current;
                                  const ifr = iframeRef.current;
                                  const doc = ifr?.contentDocument;
                                  const root = doc?.querySelector('[data-composition-id], [data-width], #root') || doc?.body;
                                  const d = Number(root?.getAttribute?.('data-duration')) || 5;
                                  const attrW = Number(root?.getAttribute?.('data-width')) || 0;
                                  const attrH = Number(root?.getAttribute?.('data-height')) || 0;
                                  const w = root?.offsetWidth || attrW || (aspectRatio === '9:16' ? 1080 : 1920);
                                  const h = root?.offsetHeight || attrH || (aspectRatio === '9:16' ? 1920 : 1080);
                                  setDuration(d);
                                  if (vp && ifr) {
                                    const rect = vp.getBoundingClientRect();
                                    ifr.style.width = `${w}px`;
                                    ifr.style.height = `${h}px`;
                                    if (rect.width > 0 && rect.height > 0) {
                                      const s = Math.min(rect.width / w, rect.height / h);
                                      ifr.style.transform = `scale(${s})`;
                                    }
                                  }
                                } catch {}
                                setPreviewLoaded(true);
                              }}
                            />
                            {pins.map((p, idx) => (
                              <div
                                key={p.id}
                                title={`${p.time}s: ${p.text}`}
                                onClick={(e) => { e.stopPropagation(); seekFrame(p.time); }}
                                style={{
                                  position: 'absolute', left: `${p.x}%`, top: `${p.y}%`, transform: 'translate(-50%,-50%)',
                                  width: 22, height: 22, borderRadius: '50%', background: 'var(--accent)', color: '#fff',
                                  fontSize: 11, fontWeight: 700, display: 'grid', placeItems: 'center',
                                  boxShadow: '0 2px 10px rgba(0,0,0,0.6)', cursor: 'pointer', zIndex: 10
                                }}
                              >{idx + 1}</div>
                            ))}
                            {pendingPin && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                style={{
                                  position: 'absolute', left: `${Math.min(72, Math.max(8, pendingPin.x))}%`, top: `${Math.min(78, Math.max(8, pendingPin.y))}%`,
                                  background: 'var(--surface)', border: '1px solid var(--border-strong)', borderRadius: 10,
                                  padding: 10, width: 240, zIndex: 20, boxShadow: '0 12px 32px rgba(0,0,0,0.7)',
                                  display: 'flex', flexDirection: 'column', gap: 6
                                }}
                              >
                                <div style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--mono)' }}>
                                  Pin @ {pendingPin.time}s ({pendingPin.x}%, {pendingPin.y}%)
                                </div>
                                <input
                                  className="ax-input"
                                  autoFocus
                                  placeholder="What should change here?"
                                  value={pinText}
                                  onChange={(e) => setPinText(e.target.value)}
                                  onKeyDown={(e) => { if (e.key === 'Enter') submitPinComment(); }}
                                />
                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                                  <button className="ax-btn" onClick={() => setPendingPin(null)}>Cancel</button>
                                  <button className="ax-btn ax-btn-accent" onClick={submitPinComment}>Send Edit</button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {previewReady && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10 }}>
                          <button className="ax-btn" onClick={togglePlay}>{isPlaying ? 'Pause' : 'Play'}</button>
                          <button className="ax-btn" onClick={() => seekFrame(currentTime - 1 / 30)} title="Previous frame">-1f</button>
                          <button className="ax-btn" onClick={() => seekFrame(currentTime + 1 / 30)} title="Next frame">+1f</button>
                          <input
                            type="range"
                            min={0}
                            max={duration}
                            step={0.033}
                            value={currentTime}
                            onChange={(e) => seekFrame(Number(e.target.value))}
                            style={{ flex: 1, accentColor: 'var(--accent)' }}
                          />
                          <span className="ax-tag">{currentTime.toFixed(2)}s / {duration.toFixed(2)}s</span>
                        </div>
                      )}
                    </div>
                  )}

                  {jobTab === 'files' && (
                    <div className="ax-grid">
                      {jobAssets.length === 0 && <div className="ax-card-meta">No files uploaded yet.</div>}
                      {jobAssets.map((f) => {
                        const url = `/projects/${activeJob.id}/workspace/assets/${encodeURIComponent(f)}`;
                        const isImg = /\.(png|jpe?g|webp|gif)$/i.test(f);
                        const isVid = /\.(mp4|webm|mov)$/i.test(f);
                        const isAud = /\.(wav|mp3|m4a|ogg)$/i.test(f);
                        return (
                          <div key={f} className="ax-card">
                            {isImg && <img src={url} alt="" style={{ width: '100%', height: 120, objectFit: 'cover', borderRadius: 6 }} />}
                            {isVid && <video src={url} controls style={{ width: '100%', maxHeight: 130, borderRadius: 6, background: '#000' }} />}
                            {isAud && <audio src={url} controls style={{ width: '100%', height: 34 }} />}
                            <div className="ax-card-title" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{f}</div>
                            <button className="ax-btn" onClick={() => setChatInput((v) => `${v ? v + ' ' : ''}./assets/${f}`)}>Use in chat</button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {jobTab === 'renders' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                      {jobOutputs.length === 0 && <div className="ax-card-meta">No renders yet. Click Export MP4.</div>}
                      {jobOutputs.map((f) => {
                        const url = `/projects/${activeJob.id}/output/${f}`;
                        return (
                          <div key={f} className="ax-card">
                            <video src={`${url}?t=${previewKey}`} controls style={{ width: '100%', maxHeight: '65vh', borderRadius: 8, background: '#000' }} />
                            <div className="ax-row">
                              <div className="ax-card-title">{f}</div>
                              <a href={url} download style={{ textDecoration: 'none' }}><button className="ax-btn">Download MP4</button></a>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
