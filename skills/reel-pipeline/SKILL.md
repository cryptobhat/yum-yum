---
name: reel-pipeline
description: Build high-retention 9:16 vertical reels/shorts using HyperFrames, dynamic captions, Sarvam AI voiceover, and punchy scene transitions.
---

# Reel Pipeline (9:16 Vertical)

## Canvas Setup
- Set `#root` to `data-width="1080" data-height="1920" data-fps="30"`.
- Keep important text inside the center safe zone (`padding: 180px 80px 320px 80px`) so Instagram/YouTube UI buttons don't cover captions.

## Pacing & Structure
1. **0–2.5s Hook**: Big bold headline (72–96px), high contrast, immediate motion (scale/slide in). Use `copy-agent` for zero-cliché copy.
2. **2.5–12s+ Value Beats**: Switch visual state or B-roll scene every 2–3 seconds. Use highlighted kinetic captions at the lower-center — **STRICTLY ONE caption visible at a time** (every caption keyframe must start at `opacity: 0`, peak at `opacity: 1`, and return to `opacity: 0` before the next caption starts so captions NEVER overlap).
3. **Final 2–3s CTA**: Clean end card with brand logo + clear call-to-action.

## Media, Voiceover & QC Integration
- Call `list_assets` first to see uploaded clips/images/PDFs.
- For voiceovers, call `generate_vo_expressive` with a beat-per-line emotion-tagged script (only use `generate_vo_versions` when the user asks for voice options), plus `generate_music_versions` + `generate_sfx` + `auto_mix_audio`.
- Use real stock/YouTube B-roll (`download_youtube`), AI clips (`generate_flow_video`, characters from the story bible), or brand images — never generic CSS-only AI-slop slides.
- Update `workspace/index.html` for preview first, then run **mandatory `use_skill("video-qc")`** (frame-by-frame inspection via `analyze_video_frames` on `workspace/index.html` + `ffmpeg_probe`) BEFORE presenting the preview to the user. Only call `render_hyperframes` when the user approves.
