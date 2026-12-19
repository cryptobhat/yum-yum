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
  ['opencode', 'OpenCode CLI (Free AI)'],
  ['kilo', 'Kilo Code CLI (Free AI)'],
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
  write_file: 'Building video scene',
  replace_file_content: 'Refining video edit',
  multi_replace_file_content: 'Refining video edit',
  edit_file: 'Refining video edit',
  view_file: 'Reading project files',
  read_file: 'Inspecting file / QC frame',
  read_composition: 'Reading timeline',
  patch_composition: 'Applying edit',
  write_composition: 'Building timeline',
  list_assets: 'Checking project assets',
  list_skills: 'Listing agent skills',
  use_skill: 'Loading specialist agent',
  save_lesson: 'Saving learned rule',
  analyze_video_frames: 'Running frame-by-frame QC',
  analyze_audio: 'Analyzing audio levels',
  transcribe_audio: 'Transcribing speech',
  color_grade_video: 'Color grading video',
  auto_mix_audio: 'Mastering VO + BGM audio',
  ffmpeg_probe: 'Probing media specs',
  ffmpeg_run: 'Editing video with FFmpeg',
  generate_sfx: 'Generating sound effect',
  generate_vo_sarvam: 'Generating Sarvam AI voiceover',
  generate_vo_gnani: 'Opening Gnani voiceover',
  generate_vo_versions: 'Generating 4 Sarvam voice options',
  generate_tts: 'Generating Sarvam voiceover',
  generate_music_versions: 'Fetching royalty-free BGM',
  generate_talking_head: 'Generating talking head in Flow',
  generate_image: 'Generating image in ChatGPT',
  download_youtube: 'Downloading YouTube B-roll',
  render_hyperframes: 'Rendering MP4',
  render_mp4: 'Rendering MP4',
  search_pinterest: 'Searching Pinterest',
  search_google: 'Searching web',
  research_competitor_ads: 'Researching competitor Meta ads',
  set_story_bible: 'Locking characters & style',
  get_story_bible: 'Reading story bible',
  generate_flow_video: 'Generating clip in Flow',
  generate_vo_expressive: 'Recording expressive voiceover'
};

const MODES = [
  ['auto', 'Auto edit', 'Makes the changes right away'],
  ['ask', 'Ask permission', 'Shows a plan first; runs only after you approve']
];

function ModeToggle({ mode, setMode }) {
  return (
    <div className="ax-seg" role="radiogroup" aria-label="Edit mode">
      {MODES.map(([v, label, tip]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={mode === v}
          title={tip}
          className={`ax-seg-btn ${mode === v ? 'active' : ''}`}
          onClick={() => setMode(v)}
        >{label}</button>
      ))}
    </div>
  );
}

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
  const [homeFiles, setHomeFiles] = useState([]); // { file, url }
  const [engine, setEngine] = useState(() => localStorage.getItem('yumyum_engine') || 'agy');
  const [tier, setTier] = useState(() => localStorage.getItem('yumyum_tier') || 'eco');
  const [mode, setMode] = useState(() => localStorage.getItem('yumyum_mode') || 'auto');
  const [exportDir, setExportDir] = useState('');
  const [newJobName, setNewJobName] = useState('');
  const [showNewJobInput, setShowNewJobInput] = useState(false);
  const [connectStatus, setConnectStatus] = useState('');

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
  const [saveStatus, setSaveStatus] = useState('');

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
    localStorage.setItem('yumyum_engine', engine);
  }, [engine]);

  useEffect(() => {
    localStorage.setItem('yumyum_tier', tier);
  }, [tier]);

  useEffect(() => {
    localStorage.setItem('yumyum_mode', mode);
  }, [mode]);

  useEffect(() => {
    fetch('/api/exports').then((r) => r.json()).then((d) => setExportDir(d.exportDir || '')).catch(() => {});
  }, []);

  function openExports(projectName) {
    fetch('/api/exports/open', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectName })
    }).catch(() => {});
  }

  useEffect(() => {
    if (!previewReady || !isPlaying || jobTab !== 'preview' || screen !== 'job') return;
    const id = setInterval(() => {
      try {
        const doc = iframeRef.current?.contentDocument;
        if (!doc) return;
        const vid = doc.querySelector('video, audio');
        if (vid && Number.isFinite(vid.currentTime)) {
          setCurrentTime(Math.min(duration, Number(vid.currentTime.toFixed(2))));
          return;
        }
        const anim = doc.getAnimations().find((a) => typeof a.currentTime === 'number');
        if (anim) {
          const sec = (anim.currentTime / 1000) % Math.max(0.1, duration);
          setCurrentTime(Number(sec.toFixed(2)));
        }
      } catch {}
    }, 100);
    return () => clearInterval(id);
  }, [previewReady, isPlaying, duration, jobTab, screen]);

  function addHomeFiles(fileList) {
    const entries = Array.from(fileList || []).map((file) => ({ file, url: URL.createObjectURL(file) }));
    if (entries.length) setHomeFiles((prev) => [...prev, ...entries]);
  }

  function removeHomeFile(idx) {
    setHomeFiles((prev) => {
      const target = prev[idx];
      if (target?.url) URL.revokeObjectURL(target.url);
      return prev.filter((_, i) => i !== idx);
    });
  }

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
    setPreviewLoaded(false);
    setCurrentTime(0);
    setIsPlaying(true);
    setPreviewKey((k) => k + 1);
    setJobTab('preview');
    setScreen('job');
  }

  async function refreshActiveJobFiles(jobId) {
    const id = jobId || activeJob?.id;
    if (!id) return;
    const data = await fetch(`/api/projects/${id}`).then((r) => r.json()).catch(() => null);
    if (!data) return;
    setJobAssets(data.assets || []);
    setJobOutputs(data.outputs || []);
    if (data.aspectRatio) setAspectRatio(data.aspectRatio);
  }

  async function startFromHome() {
    const text = homePrompt.trim();
    if (!text && !homeFiles.length) return;
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: (text || homeFiles[0].file.name).slice(0, 36) })
    }).then((r) => r.json());

    const uploaded = [];
    for (const item of homeFiles) {
      const fd = new FormData();
      fd.append('file', item.file);
      const up = await fetch(`/api/projects/${res.project.id}/upload`, { method: 'POST', body: fd }).then((r) => r.json());
      if (up.ok) uploaded.push(`./assets/${up.filename}`);
      if (item.url) URL.revokeObjectURL(item.url);
    }
    setHomeFiles([]);
    setHomePrompt('');
    await openJob(res.project.id);
    const prompt = [text, uploaded.length ? `Uploaded files: ${uploaded.join(', ')}` : ''].filter(Boolean).join('\n');
    if (prompt) sendPrompt(prompt, res.project.id);
  }

  async function sendPrompt(overrideText, targetJobId, modeOverride) {
    const jobId = targetJobId || activeJob?.id;
    const runMode = modeOverride || mode;
    const text = (overrideText ?? chatInput).trim();
    if (!text || !jobId) return;
    if (overrideText === undefined) setChatInput('');

    // Immediate interrupt if job is already running
    if (busyJobs[jobId]) {
      await fetch(`/api/projects/${jobId}/cancel`, { method: 'POST' });
      await new Promise((r) => setTimeout(r, 250));
    }

    setBusyJobs((b) => ({ ...b, [jobId]: true }));
    setMessages((m) => [
      ...m.map((x) => (x.plan ? { ...x, planDone: true } : x)),
      { role: 'user', text, mode: runMode },
      { role: 'assistant', text: '', tools: [] }
    ]);

    try {
      const res = await fetch(`/api/projects/${jobId}/chat/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, engine, tier, mode: runMode })
      });
      if (!res.ok || !res.body) {
        const errTxt = await res.text().catch(() => `HTTP ${res.status}`);
        throw new Error(errTxt);
      }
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
          let evt;
          try { evt = JSON.parse(part.slice(6)); } catch { continue; }
          if (evt.type === 'delta') {
            setMessages((prev) => {
              const copy = [...prev];
              const last = copy[copy.length - 1];
              copy[copy.length - 1] = { ...last, text: (last.text || '') + evt.text };
              return copy;
            });
          } else if (evt.type === 'reset') {
            // narration before a tool call: hide it, only the final answer stays
            setMessages((prev) => {
              const copy = [...prev];
              copy[copy.length - 1] = { ...copy[copy.length - 1], text: '' };
              return copy;
            });
          } else if (evt.type === 'final') {
            setMessages((prev) => {
              const copy = [...prev];
              copy[copy.length - 1] = { ...copy[copy.length - 1], text: evt.text || '', plan: runMode === 'ask' };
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
              copy[copy.length - 1] = { ...copy[copy.length - 1], text: `Error: ${evt.message}` };
              return copy;
            });
          } else if (evt.type === 'done') {
            if (evt.aspectRatio) setAspectRatio(evt.aspectRatio);
            // Always refresh Files & Renders tabs so newly generated Sarvam VOs/BGM/clips appear immediately
            refreshActiveJobFiles(jobId);
            if (evt.compositionUpdated) {
              setPreviewReady(true);
              setPreviewLoaded(false);
              setCurrentTime(0);
              setIsPlaying(true);
              setPreviewKey((k) => k + 1);
              setJobTab('preview');
            }
            if (evt.renderedUrl) {
              setJobTab('renders');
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

  function approvePlan(planText) {
    sendPrompt(`Approved. Execute this plan now, end to end, without asking anything:\n${planText}`, undefined, 'auto');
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
      await refreshActiveJobFiles(activeJob.id);
      setJobTab('renders');
      if (r.exportPath) setMessages((m) => [...m, { role: 'assistant', text: `Rendered. Saved to ${r.exportPath}` }]);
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
    const payload = Object.fromEntries(Object.entries(keyInputs).filter(([, v]) => typeof v === 'string' && v.trim()));
    if (!Object.keys(payload).length) return;
    setSaveStatus('Saving...');
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setKeyInputs({});
      const fresh = await fetch('/api/settings').then((r) => r.json());
      setSettings(fresh);
      setSaveStatus('Saved!');
      setTimeout(() => setSaveStatus(''), 2500);
    } catch (e) {
      setSaveStatus(`Error: ${e.message}`);
    }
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
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              <div style={{ position: 'relative', display: 'grid', placeItems: 'center' }}>
                <div style={{ position: 'absolute', width: 110, height: 110, borderRadius: '50%', background: 'radial-gradient(circle, rgba(249,115,22,0.28) 0%, transparent 70%)', pointerEvents: 'none' }} />
                <svg width="96" height="96" viewBox="0 0 36 36" fill="none" aria-hidden="true" style={{ position: 'relative', filter: 'drop-shadow(0 12px 24px rgba(249,115,22,0.22))' }}>
                  <ellipse cx="18" cy="21" rx="14" ry="11.5" fill="#fff7ed" stroke="#f97316" strokeWidth="1.8" />
                  <path d="M13 11.5C14.5 9.2 16.5 8.5 18 8.5C19.5 8.5 21.5 9.2 23 11.5" stroke="#f97316" strokeWidth="1.8" strokeLinecap="round" />
                  <circle cx="13" cy="20" r="1.8" fill="#1c1917" />
                  <circle cx="23" cy="20" r="1.8" fill="#1c1917" />
                  <circle cx="13.6" cy="19.3" r="0.55" fill="#fff" />
                  <circle cx="23.6" cy="19.3" r="0.55" fill="#fff" />
                  <ellipse cx="9.8" cy="22.5" rx="2.4" ry="1.3" fill="#fb923c" opacity="0.7" />
                  <ellipse cx="26.2" cy="22.5" rx="2.4" ry="1.3" fill="#fb923c" opacity="0.7" />
                  <path d="M15.2 23.2C16.2 24.8 19.8 24.8 20.8 23.2" stroke="#1c1917" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--accent)' }}>YumYum</div>
            </div>
            <div className="ax-hero-title">Describe what to make or change.</div>
            <div
              className="ax-composer-card"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                addHomeFiles(e.dataTransfer.files);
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
                  {homeFiles.map((item, idx) => (
                    <div key={`${item.file.name}-${idx}`} className="ax-thumb-chip">
                      {item.file.type.startsWith('image/') && <img src={item.url} alt="" />}
                      {item.file.type.startsWith('video/') && <video src={item.url} muted playsInline style={{ width: 30, height: 30, objectFit: 'cover', borderRadius: 5, background: '#000' }} />}
                      <span>{item.file.name}</span>
                      <span style={{ cursor: 'pointer' }} onClick={() => removeHomeFile(idx)}>×</span>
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
                    if (picked.length) addHomeFiles(picked);
                  }} />
                  <select className="ax-select" value={engine} onChange={(e) => setEngine(e.target.value)}>
                    {ENGINES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                  <select className="ax-select" value={tier} onChange={(e) => setTier(e.target.value)}>
                    <option value="eco">Eco (Low)</option>
                    <option value="balanced">Balanced</option>
                    <option value="pro">Pro</option>
                  </select>
                  <ModeToggle mode={mode} setMode={setMode} />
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
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input className="ax-input" placeholder="Search jobs..." value={jobSearch} onChange={(e) => setJobSearch(e.target.value)} />
                {showNewJobInput ? (
                  <>
                    <input
                      className="ax-input"
                      autoFocus
                      placeholder="New job name..."
                      value={newJobName}
                      onChange={(e) => setNewJobName(e.target.value)}
                      onKeyDown={async (e) => {
                        if (e.key === 'Escape') { setShowNewJobInput(false); setNewJobName(''); }
                        if (e.key === 'Enter' && newJobName.trim()) {
                          const r = await fetch('/api/projects', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: newJobName.trim() }) }).then((x) => x.json());
                          setNewJobName('');
                          setShowNewJobInput(false);
                          openJob(r.project.id);
                        }
                      }}
                    />
                    <button className="ax-btn ax-btn-primary" onClick={async () => {
                      if (!newJobName.trim()) return;
                      const r = await fetch('/api/projects', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: newJobName.trim() }) }).then((x) => x.json());
                      setNewJobName('');
                      setShowNewJobInput(false);
                      openJob(r.project.id);
                    }}>Create</button>
                    <button className="ax-btn" onClick={() => { setShowNewJobInput(false); setNewJobName(''); }}>Cancel</button>
                  </>
                ) : (
                  <button className="ax-btn ax-btn-primary" onClick={() => setShowNewJobInput(true)}>+ New Job</button>
                )}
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
                      <button
                        className="ax-btn"
                        onClick={async () => {
                          if (!window.confirm(`Delete job "${p.name}" and all its files?`)) return;
                          await fetch(`/api/projects/${p.id}`, { method: 'DELETE' });
                          if (activeJob?.id === p.id) setActiveJob(null);
                          refreshStatus();
                        }}
                      >Delete</button>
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
            <div className="ax-row">
              <div className="ax-page-title">Renders</div>
              <button className="ax-btn" onClick={() => openExports()}>Open YumYum folder</button>
            </div>
            <div className="ax-card-meta">Every render is also saved to {exportDir || 'Downloads/YumYum'}</div>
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
              ['Python (Whisper transcription)', setupInfo.python, setupInfo.python ? 'Installed' : 'Missing'],
              ['HyperFrames Engine', true, 'Bundled'],
              ['Sarvam AI Voiceover (bulbul:v3)', setupInfo.sarvamSet, setupInfo.sarvamSet ? 'Connected' : 'Add in Connections'],
              ['Direct LLM API (OpenRouter / DeepSeek)', setupInfo.openrouterSet || setupInfo.deepseekSet, (setupInfo.openrouterSet || setupInfo.deepseekSet) ? 'Connected' : 'Add in Connections'],
              ['Meta Ad Library API (Competitor Research)', setupInfo.metaAdLibrarySet, setupInfo.metaAdLibrarySet ? 'Connected' : 'Optional (Public fallback)'],
              ['Claude Code CLI', setupInfo.claude, setupInfo.claude ? 'Ready' : 'Not installed'],
              ['Antigravity CLI (agy)', setupInfo.agy, setupInfo.agy ? 'Ready' : 'Not installed'],
              ['Codex CLI', setupInfo.codex, setupInfo.codex ? 'Ready' : 'Not installed'],
              ['OpenCode CLI (Free AI)', setupInfo.opencode, setupInfo.opencode ? 'Ready' : 'Not installed'],
              ['Kilo Code CLI (Free AI)', setupInfo.kilo, setupInfo.kilo ? 'Ready' : 'Not installed'],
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
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {saveStatus && <span className="ax-tag" style={{ color: saveStatus.startsWith('Error') ? '#f87171' : '#4ade80' }}>{saveStatus}</span>}
                <button className="ax-btn ax-btn-accent" onClick={saveAllKeys}>Save All Keys</button>
              </div>
            </div>

            <div className="ax-row">
              <div className="ax-card-meta" style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>1-Click Browser Subscriptions ($0 extra)</div>
              {connectStatus && <span className="ax-tag">{connectStatus}</span>}
            </div>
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
                  <button
                    className="ax-btn"
                    onClick={async () => {
                      setConnectStatus(`Opening ${title}...`);
                      try {
                        const r = await fetch(ep, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then((x) => x.json());
                        setConnectStatus(r.ok ? `${title} opened in Chrome` : (r.message || `Could not open ${title}`));
                      } catch (e) {
                        setConnectStatus(`Failed: ${e.message}`);
                      }
                      setTimeout(() => setConnectStatus(''), 4000);
                    }}
                  >Connect in 1 Click</button>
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
                ['sarvamApiKey', 'sarvamSet', 'Sarvam AI (bulbul v4 expressive voices)', 'sarvam key...'],
                ['elevenlabsApiKey', 'elevenlabsSet', 'ElevenLabs v3 (emotional VO, optional)', 'xi-...'],
                ['metaAdLibraryToken', 'metaAdLibrarySet', 'Meta Ad Library API (Competitor Research)', 'EAAG...']
              ].map(([field, flag, label, ph]) => (
                <div key={field} className="ax-card">
                  <div className="ax-card-title">{label}</div>
                  <div className="ax-card-meta" style={{ display: 'flex', alignItems: 'center', gap: 6, color: settings[flag] ? '#4ade80' : 'var(--dim)' }}>
                    <span className={`ax-dot ${settings[flag] ? 'ok' : ''}`} />
                    <span>{settings[flag] ? 'Connected' : 'Not set'}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      className="ax-input"
                      type="password"
                      autoComplete="off"
                      style={{ flex: 1 }}
                      placeholder={ph}
                      value={keyInputs[field] || ''}
                      onChange={(e) => setKeyInputs((k) => ({ ...k, [field]: e.target.value }))}
                      onKeyDown={(e) => { if (e.key === 'Enter') saveAllKeys(); }}
                    />
                    <button
                      className="ax-btn ax-btn-accent"
                      type="button"
                      disabled={!keyInputs[field]?.trim()}
                      onClick={saveAllKeys}
                    >
                      Save
                    </button>
                  </div>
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
                <ModeToggle mode={mode} setMode={setMode} />
                <button className="ax-btn ax-btn-accent" disabled={rendering} onClick={exportMp4}>
                  {rendering ? 'Rendering...' : 'Export MP4'}
                </button>
                <button className="ax-btn" title={exportDir} onClick={() => openExports(activeJob.name)}>Open folder</button>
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
                        ) : <span style={{ color: 'var(--dim)' }}>Stopped.</span>)}
                      </div>
                      {m.role === 'assistant' && m.plan && !m.planDone && m.text && !(isCurrentBusy && idx === messages.length - 1) && (
                        <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                          <button className="ax-btn ax-btn-accent" onClick={() => approvePlan(m.text)}>Approve &amp; run</button>
                          <button className="ax-btn" onClick={() => document.querySelector('.ax-chat-composer textarea, .ax-chat-composer input')?.focus()}>Change plan</button>
                        </div>
                      )}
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
                        const isVid = /\.(mp4|webm|mov|mkv)$/i.test(f);
                        return (
                          <div key={f} className="ax-thumb-chip" onClick={() => setChatInput((v) => `${v ? v + ' ' : ''}./assets/${f}`)}>
                            {isImg && <img src={url} alt="" />}
                            {isVid && <video src={url} muted playsInline style={{ width: 30, height: 30, objectFit: 'cover', borderRadius: 5, background: '#000' }} />}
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
                      <button
                        className="ax-btn"
                        onClick={() => {
                          if (document.fullscreenElement) {
                            document.exitFullscreen().catch(() => {});
                          } else {
                            viewportRef.current?.requestFullscreen?.().catch(() => {});
                          }
                        }}
                      >Fullscreen</button>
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
                                  if (doc?.head && !doc.getElementById('yumyum-fit')) {
                                    const st = doc.createElement('style');
                                    st.id = 'yumyum-fit';
                                    st.textContent = 'html,body,#root{width:100%!important;height:100%!important;margin:0!important;overflow:hidden!important}video{width:100%!important;height:100%!important;object-fit:cover!important}';
                                    doc.head.appendChild(st);
                                  }
                                  const root = doc?.querySelector('[data-composition-id], [data-width], #root') || doc?.body;
                                  const d = Number(root?.getAttribute?.('data-duration')) || 5;
                                  const w = Number(root?.getAttribute?.('data-width')) || (aspectRatio === '9:16' ? 1080 : 1920);
                                  const h = Number(root?.getAttribute?.('data-height')) || (aspectRatio === '9:16' ? 1920 : 1080);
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
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      <div className="ax-row">
                        <div className="ax-card-meta">{jobAssets.length} file(s) in workspace/assets</div>
                        <button className="ax-btn" onClick={() => refreshActiveJobFiles(activeJob.id)}>Refresh Files</button>
                      </div>
                      <div className="ax-grid">
                        {jobAssets.length === 0 && <div className="ax-card-meta">No files uploaded or generated yet.</div>}
                        {jobAssets.map((f) => {
                          const url = `/projects/${activeJob.id}/workspace/assets/${encodeURIComponent(f)}`;
                          const isImg = /\.(png|jpe?g|webp|gif)$/i.test(f);
                          const isVid = /\.(mp4|webm|mov)$/i.test(f);
                          const isAud = /\.(wav|mp3|m4a|ogg)$/i.test(f);
                          return (
                            <div key={f} className="ax-card">
                              {isImg && <img src={url} alt="" style={{ width: '100%', height: 120, objectFit: 'cover', borderRadius: 6 }} />}
                              {isVid && <video src={url} controls style={{ width: '100%', maxHeight: 130, borderRadius: 6, background: '#000' }} />}
                              {isAud && <audio src={`${url}?t=${previewKey}`} controls style={{ width: '100%', height: 34 }} />}
                              <div className="ax-card-title" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }} title={f}>{f}</div>
                              <div style={{ display: 'flex', gap: 6 }}>
                                <button className="ax-btn" style={{ flex: 1 }} onClick={() => setChatInput((v) => `${v ? v + ' ' : ''}./assets/${f}`)}>Use in chat</button>
                                <button
                                  className="ax-btn ax-btn-danger"
                                  onClick={async () => {
                                    await fetch(`/api/projects/${activeJob.id}/assets/${encodeURIComponent(f)}`, { method: 'DELETE' });
                                    refreshActiveJobFiles(activeJob.id);
                                  }}
                                >Delete</button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {jobTab === 'renders' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                      {jobOutputs.length === 0 && <div className="ax-card-meta">No renders yet. Click Export MP4.</div>}
                      {jobOutputs.length > 0 && (
                        <div className="ax-row">
                          <div className="ax-card-meta">Also saved to {exportDir}</div>
                          <button className="ax-btn" onClick={() => openExports(activeJob.name)}>Open folder</button>
                        </div>
                      )}
                      {jobOutputs.filter((f) => f.endsWith('.mp4') && !f.startsWith('_raw_')).map((f) => {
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
