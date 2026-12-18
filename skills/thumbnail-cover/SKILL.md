---
name: thumbnail-cover
description: Generate high-contrast Reels covers (9:16) and YouTube thumbnails (16:9) alongside every exported product video.
---

# Thumbnail & Cover Frame Builder

Use this skill to output a scroll-stopping cover image (`cover.png` or `thumbnail.png`) for every product video.

## 1. Dimensions & Safe Zones
- **Reels / Shorts Cover:** `1080×1920` — Keep the core title + subject inside the center `1080×1080` square so it crops cleanly on the profile grid.
- **YouTube / Landing Thumbnail:** `1280×720` — Avoid bottom-right corner (timestamp badge area).

## 2. Visual Formula
1. **Subject:** Sharpest product UI frame, device mockup, or expressive founder frame (extract via `ffmpeg_run` or render in HyperFrames).
2. **Headline:** 2–4 punchy words max, ultra-bold uppercase/title case, high contrast against a dark gradient scrim (`linear-gradient(to top, rgba(0,0,0,0.85), transparent)`).
3. **Focal Accent:** One highlight pill, arrow, or glowing badge pointing to the key feature/result.

## 3. Workflow
1. Render a single-frame HyperFrames composition (or extract best frame via `ffmpeg_run` + overlay).
2. Check legibility at tiny mobile grid size (squint test / small preview).
3. Save next to the final video as `output/cover.png` (and `output/thumbnail.png` if 16:9).
