---
name: reel-pipeline
description: Build high-retention 9:16 vertical reels/shorts using HyperFrames, dynamic captions, and punchy scene transitions.
---

# Reel Pipeline (9:16 Vertical)

## Canvas Setup
- Set `#root` to `data-width="1080" data-height="1920" data-fps="30"`.
- Keep important text inside the center safe zone (`padding: 180px 80px 320px 80px`) so Instagram/YouTube UI buttons don't cover captions.

## Pacing & Structure
1. **0–2s Hook**: Big bold headline (72–96px), high contrast, immediate motion (scale/slide in).
2. **2–12s Value Beats**: Switch visual state or scene every 2–3 seconds. Use highlighted kinetic captions at the lower-center — **STRICTLY ONE caption visible at a time** (every caption keyframe must start at `opacity: 0`, peak at `opacity: 1`, and return to `opacity: 0` before the next caption starts so captions NEVER overlap).
3. **Final 2s CTA**: Clean end card with clear call-to-action.

## Media Integration
- Call `list_assets` first to see uploaded clips/images.
- If a talking-head clip is needed, call `generate_talking_head` (Google Flow).
- If a custom background/thumbnail image is needed, call `generate_image` (ChatGPT).
- Always finish by calling `render_hyperframes` and verifying with `video-qc`.
