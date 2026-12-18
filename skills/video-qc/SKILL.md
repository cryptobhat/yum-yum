---
name: video-qc
description: Mandatory frame-by-frame visual & technical Quality Check BEFORE submitting any preview to the user, plus final MP4 export verification.
---

# Video Quality Check (QC) — Mandatory Gate

## Phase 1: Pre-Preview Frame-by-Frame QC (REQUIRED before telling the user preview is ready)
1. **Duration & Audio Sanity**:
   - Run `ffmpeg_probe` on `workspace/assets/edited.mp4` (or `broll_reel.mp4`) and `mix.mp3` (if present).
   - Confirm video duration matches `#root` `data-duration` (catch any accidental 2x/3x stitching immediately).
2. **Frame-by-Frame Visual Inspection**:
   - Call `analyze_video_frames` (6–8 frames across the full timeline: start, early, middle, transitions, outro) on the active video/render.
   - Open and inspect **every extracted frame** with `read_file` and check:
     - **Zero black bars**, broken image icons, or missing brand logos.
     - **Zero overlapping, clipped, or unreadable captions/text** (strictly 1 caption at a time, inside safe zones).
     - **Zero blank/frozen frames** or generic CSS-only AI-slop slides.
     - **Visual polish**: contrast, alignment, brand colors, and framing look cinema-grade.
3. **Fix Before Submitting**:
   - If ANY frame fails any check above, fix `workspace/index.html` or the asset **first**, re-verify, and only then present the preview to the user.

## Phase 2: Post-Render Export QC (After `render_hyperframes`)
1. Call `ffmpeg_probe` on `output/<filename>.mp4`.
2. Verify:
   - File exists and `sizeKB > 0`
   - `durationSec` matches `#root` `data-duration`
   - Resolution matches `1080x1920` (9:16) or `1920x1080` (16:9) at ~30fps
   - Audio stream is present and audible
3. Report the verified specs (resolution, duration, file size) to the user.
