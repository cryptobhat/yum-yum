# YumYum

**Prompt-driven local AI video studio** — a **10 MB native Rust (Tauri v2)** desktop app powered by **HyperFrames**, **FFmpeg (GPU hardware encoding)**, **MCP**, **DeskDive**, and **any AI you already use** (**Claude**, **OpenAI/Codex**, **Gemini**, **DeepSeek**, **Kimi**, **GLM**, **OpenCode**, **Kilo Code** — including free models).

YumYum turns raw screen recordings, talking-head clips, and product assets into polished Reels, Shorts, 3D/cartoon animations, Manim explainers, and product launch videos—locally, deterministically, and fast.

---

## How It Works

```text
User Prompt (10 MB Native Rust Tauri Desktop App / Web UI)
        │
        ▼
  Agent Runner (Claude / Gemini / Codex / OpenCode / Kilo / DeepSeek / Kimi / GLM)
        │
        ├──► Creative Studio MCP (engine/mcp/creative.mjs)
        │      • 292 On-Demand Video, 3D, Cartoon & Motion Skills (skills/*/SKILL.md)
        │      • HyperFrames Parallel Renderer (--workers + --experimental-fast-capture)
        │      • FFmpeg GPU Encoding (Intel QSV h264_qsv + CPU fallback)
        │      • Whisper Word-Level Transcription (engine/transcribe.py)
        │      • Sarvam / Gnani / ElevenLabs VO & SFX
        │
        └──► DeskDive MCP (Rust, <6ms native screen capture)
               • Fast Google Flow, Browser & Desktop App Automation
               • Works with your existing AI subscription (zero extra API)
```

1. **Describe the edit** in YumYum's chat (e.g., *"Use `screen-tutorial`, `caption-styling`, and `audio-ducking` to turn this recording into a 20s product reel"*).
2. **On-demand skills** load via `list_skills` / `use_skill` so the agent follows pro editing, pacing, 3D/cartoon, typography, and QC rules without bloating context.
3. **Deterministic HTML/CSS Composition:** YumYum builds `workspace/index.html` using pure CSS `@keyframes` and real media assets, previewed live in the app.
4. **Fast Parallel + GPU Render:** HyperFrames renders frames across multiple CPU workers (`--workers` + `--experimental-fast-capture`) and FFmpeg muxes/encodes with **Intel QSV (`h264_qsv`)** + `+faststart` into `output/video.mp4`.
5. **Desktop & Flow Automation:** When you ask YumYum to use **Google Flow** or another desktop/browser tool, **DeskDive MCP** drives it natively in Rust (<6ms capture; double-tap `Esc` to emergency stop).

---

## Key Features

- **10 MB Native Rust (Tauri v2) Desktop App:** Zero Electron bloat, instant startup using Windows WebView2.
- **Bring Any AI (Including Free Models):** Works with **Claude Code**, **Antigravity (`agy`)**, **Codex**, **OpenCode CLI (Free AI)**, **Kilo Code CLI (Free AI)**, **DeepSeek**, **Kimi**, **GLM**, and **OpenRouter**.
- **292 Built-in Skills (`skills/`):**
  - **Product & Ads:** `brand-kit`, `device-mockups`, `hook-ab-variants`, `before-after-compare`, `testimonial-proof`, `broll-storyboard`, `thumbnail-cover`, `indian-regional-ads`, `ad-promo`, `ad-director`, `ugc-creator`, `explainer-producer`, `screen-tutorial`, `changelog-video`, `video-shotcraft`, `brand-guardian`, `copy-agent`, `competitor-research`
  - **3D, Cartoon & Explainers:** `ai-3d-animator` (Three.js + Blender, 14 style bibles: Pixar, clay, cartoon, low-poly, voxel, cel-shading), `motion-design` (LottieFiles Disney 12 principles), `manim-composer`, `manimce-best-practices`, `manimgl-best-practices`
  - **HyperFrames & Motion Blocks:** `hyperframes`, `hyperframes-motion`, `motion-doctrine`, `cut-the-curve`, `seam-craft`, `oversized-cursor`, `captions-overlay`, `reverse-any-video`, `style-sampling`, `media-use`, plus 200+ ready-to-use `hf-*` motion registry blocks
  - **Cinematic Editing, Retention & Audio:** `film-editor`, `trailer-editor`, `narrative-film`, `doc-storyteller`, `colourist`, `camera-motion`, `music-montage`, `music-video-editor`, `j-l-cuts`, `reel-pipeline`, `talking-head-edit`, `caption-styling`, `retention-editor`, `pacing`, `speed-ramps`, `long-to-shorts`, `reframing`, `audio-ducking`, `audio-cleanup`, `sound-designer`, `beat-sync`, `dead-air-cleanup`, `color-grading`, `multilingual-fonts`, `video-qc`
- **Multilingual & Indian Regional Support:** Built-in support for Hinglish, Hindi, Kannada, Tamil, Telugu, etc. via `multilingual-fonts` + Sarvam/Gnani voiceovers.
- **Fast Local Rendering:** Parallel HyperFrames workers, Chrome fast-capture, `draft` / `standard` / `delivery` quality presets, and FFmpeg GPU encoding (`h264_qsv`).

---

## Quick Start

### Prerequisites
- **Node.js 20+**
- **FFmpeg & FFprobe** on `PATH`
- **Python 3** (for `engine/transcribe.py` word-level Whisper timestamps)
- *(Optional)* **Rust** (`cargo`) to rebuild the Tauri desktop binary
- *(Optional)* **DeskDive** (`deskdive.exe`) for fast desktop/Google Flow MCP automation

### Install & Run

```bash
git clone https://github.com/cryptobhat/yum-yum.git
cd yum-yum
npm install
```

**Run Native Rust Desktop App:**
```bash
npm run desktop
```

**Run as Local Web App (`http://localhost:3456`):**
```bash
npm start
```

**Build Native Rust `.exe` (Tauri v2):**
```bash
npm run build:exe
```

---

## Project Structure

```text
yum-yum/
├── src-tauri/         # 10 MB Native Rust (Tauri v2) desktop shell
├── src/               # Express server, project manager, Google Flow automation
├── engine/
│   ├── agentRunner.mjs        # Multi-provider CLI runner (Claude, agy, Codex, OpenCode, Kilo, etc.)
│   ├── system-prompt.txt      # Director & QC standards
│   ├── transcribe.py          # Word-level audio transcription
│   └── mcp/
│       ├── creative.mjs       # HyperFrames, FFmpeg/GPU, VO, SFX & Skills MCP server
│       └── mcp-config.json    # MCP server registry (creative-studio + deskdive)
├── skills/            # 292 modular SKILL.md playbooks & HyperFrames blocks
├── web/               # React + Vite frontend source
└── public/            # Built frontend assets
```

---

## Contributing

PRs are welcome! Drop a new `skills/<your-skill>/SKILL.md`, a HyperFrames motion template, or help port more of `src/server.js` into `src-tauri/` (Rust).

## License

MIT
