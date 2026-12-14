# Video Studio

Local, token-optimized, prompt-first AI video studio powered by **HyperFrames + FFmpeg**, **MCP**, and your existing AI coding agents (**Antigravity `agy`**, **Claude Code**, **DeepSeek**, **Kimi K2**, **Zhipu GLM**, **Codex**, or **Gemini Web**).

## Quick Start
Double-click `start-studio.bat` or run:
```powershell
npm start
```
Open **http://localhost:3456**.

## Architecture
- `src/server.js` — Local Express server, multi-project workspace manager, SSE streaming, crash guards.
- `engine/agentRunner.mjs` — Spawns `agy`, `claude` (or DeepSeek/Kimi/GLM via `ANTHROPIC_BASE_URL`), or `codex` with strict MCP config and token-saving flags.
- `engine/mcp/creative.mjs` — Stdio MCP server exposing `generate_talking_head` (Google Flow), `generate_image` (ChatGPT), `generate_vo_sarvam` (Sarvam AI), `generate_vo_gnani` (Gnani.ai), `generate_tts` (local Windows TTS), `render_hyperframes`, `ffmpeg_probe`, `ffmpeg_run`, `list_assets`, `list_skills`, `use_skill`.
- `skills/` — Local video production playbooks (`reel-pipeline`, `talking-head-edit`, `hyperframes-motion`, `video-qc`).
- `public/index.html` — Multi-screen NLE UI (`Home · Jobs · Styles · Renders · Setup · Settings` + `Job Workspace`).
