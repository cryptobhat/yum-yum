---
name: talking-head-edit
description: Produce a polished talking-head video with word-level filler cuts, clean framing, lower thirds, B-roll, and deterministic captions.
---

# Talking-Head Edit Workflow

1. **Check Assets & Original Source**: Call `list_assets` to find the original uploaded talking-head MP4. **CRITICAL**: Always rebuild `workspace/assets/edited.mp4` fresh from the ORIGINAL source file — NEVER re-concat/stitch `edited.mp4` onto itself.
2. **Generate if Missing**: If no talking-head clip exists, make sure the presenter is in the story bible (`set_story_bible`), then call `generate_flow_video` with scene, action, camera and the dialogue line (see the `flow-director` skill).
3. **Transcribe & Probe**: Call `ffmpeg_probe` and `transcribe_audio` (exact word timestamps) before cutting silences/fillers ("ಆ...", "um", "uh") or syncing captions.
4. **Cut Cleanly with FFmpeg**: Use `ffmpeg_run` for real trim/concat/xfade cuts from the original source file and verify `durationSec` matches the expected cut length.
5. **Compose in HyperFrames (`workspace/index.html`)**:
   - Place `<video src="./assets/edited.mp4" autoplay muted playsinline style="width:100%;height:100%;object-fit:cover;"></video>` as the full-bleed base layer and match `#root` `data-duration` to `edited.mp4`.
   - Add animated lower-third name/title badge + bold, non-overlapping captions driven by pure CSS `@keyframes`.
6. **Mandatory Pre-Preview QC**: Run `use_skill("video-qc")` (`analyze_video_frames` on `workspace/index.html` + `ffmpeg_probe`) and fix any issues BEFORE submitting the preview. Only call `render_hyperframes` when approved.
