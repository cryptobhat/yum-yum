# YumYum

**Prompt-driven local AI video studio** powered by **HyperFrames**, **FFmpeg**, **MCP**, **DeskDive**, and your existing AI subscriptions (**Claude**, **OpenAI/Codex**, **Gemini**, **DeepSeek**, **Kimi**, **GLM**).

YumYum turns raw screen recordings, talking-head clips, and product assets into polished Reels, Shorts, YouTube promos, and product launch videos—locally, deterministically, and fast.

---

## How It Works

```text
User Prompt (Desktop UI / Web UI)
        │
        ▼
  Agent Runner (Claude / Gemini / Codex / DeepSeek / Kimi / GLM)
        │
        ├──► Creative Studio MCP (engine/mcp/creative.mjs)
        │      • 43 On-Demand Video Skills (skills/*/SKILL.md)
        │      • HyperFrames Parallel Renderer (--workers + fast-capture)
        │      • FFmpeg Cuts, Color Grading, Audio Ducking & Mixing
        │      • Whisper Transcription (engine/transcribe.py)
        │      • Sarvam / Gnani / ElevenLabs VO & SFX
        │
        └──► DeskDive MCP (Rust, <6ms native screen capture)
               • Fast Google Flow, Browser & Desktop App Automation
               • Works with your existing AI subscription (zero extra API)
```

1. **Describe the edit** in YumYum's chat (e.g., *"Use `screen-tutorial`, `caption-styling`, and `audio-ducking` to turn this recording into a 20s product reel"*).
2. **On-demand skills** load via `list_skills` / `use_skill` so the agent follows pro editing, pacing, typography, and QC rules without bloating context.
3. **Deterministic HTML/CSS Composition:** YumYum builds `workspace/index.html` using pure CSS `@keyframes` and real media assets, previewed live in the app.
4. **Fast Parallel Render:** HyperFrames renders frames across multiple CPU workers (`--workers` + `--experimental-fast-capture`) and FFmpeg muxes with `+faststart` into `output/video.mp4`.
5. **Desktop & Flow Automation:** When you ask YumYum to use **Google Flow** or another desktop/browser tool, **DeskDive MCP** drives it natively in Rust (<6ms capture; double-tap `Esc` to emergency stop).

---

## Key Features

- **Bring Your Own Subscription:** Works with your existing Claude, OpenAI/Codex, Gemini (`agy`), DeepSeek, Kimi, or GLM accounts.
- **43 Built-in Video Skills (`skills/`):**
  - **Product & Ads:** `brand-kit`, `device-mockups`, `hook-ab-variants`, `before-after-compare`, `testimonial-proof`, `broll-storyboard`, `thumbnail-cover`, `indian-regional-ads`, `ad-promo`, `ugc-creator`, `explainer-producer`, `screen-tutorial`, `changelog-video`, `video-shotcraft`, `brand-guardian`, `copy-agent`, `competitor-research`
  - **HyperFrames & Motion:** `hyperframes`, `hyperframes-motion`, `motion-doctrine`, `cut-the-curve`, `seam-craft`, `oversized-cursor`, `captions-overlay`, `reverse-any-video`, `style-sampling`, `media-use`
  - **Editing, Retention & Audio:** `reel-pipeline`, `talking-head-edit`, `caption-styling`, `retention-editor`, `pacing`, `speed-ramps`, `long-to-shorts`, `reframing`, `audio-ducking`, `audio-cleanup`, `sound-designer`, `beat-sync`, `dead-air-cleanup`, `color-grading`, `multilingual-fonts`, `video-qc`
- **Multilingual & Indian Regional Support:** Built-in support for Hinglish, Hindi, Kannada, Tamil, Telugu, etc. via `multilingual-fonts` + Sarvam/Gnani voiceovers.
- **Fast Local Rendering:** Parallel HyperFrames workers, Chrome fast-capture, `draft` / `standard` / `delivery` quality presets, and FFmpeg stream-copy `+faststart`.

---

## Quick Start

### Prerequisites
- **Node.js 20+**
- **FFmpeg & FFprobe** on `PATH`
- **Python 3** (for `engine/transcribe.py` word-level Whisper timestamps)
- *(Optional)* **DeskDive** (`deskdive.exe`) for fast desktop/Google Flow MCP automation

### Install & Run

```bash
git clone https://github.com/cryptobhat/yum-yum.git
cd yum-yum
npm install
```

**Run as Desktop App (Electron):**
```bash
npm run desktop
```

**Run as Local Web App (`http://localhost:3456`):**
```bash
npm start
```

**Build Portable Windows `.exe`:**
```bash
npm run build:exe
```

---

## Project Structure

```text
yum-yum/
├── electron/          # Electron desktop shell
├── src/               # Express server, project manager, Google Flow automation
├── engine/
│   ├── agentRunner.mjs        # Multi-provider CLI agent runner
│   ├── system-prompt.txt      # Director & QC standards
│   ├── transcribe.py          # Word-level audio transcription
│   └── mcp/
│       ├── creative.mjs       # HyperFrames, FFmpeg, VO, SFX & Skills MCP server
│       └── mcp-config.json    # MCP server registry (creative-studio + deskdive)
├── skills/            # 43 modular SKILL.md playbooks
├── web/               # Frontend source
└── public/            # Built frontend assets
```

---

## License

MIT
