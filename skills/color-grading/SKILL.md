---
name: color-grading
description: On-demand professional color grading for videos using FFmpeg film looks. Only use when the user asks for color grading or approves a suggestion.
---

# Color Grading Agent (On-Demand Only)

- **NEVER apply color grading automatically to every video.** Only use `color_grade_video` when the user asks for color grading, a specific film look, or approves your suggestion.
- Available presets in `color_grade_video`:
  - `cinematic_warm` — warm golden highlights, rich shadows (storytelling, emotional reels, book reviews)
  - `moody_dark` — deep shadows, cool tones, subtle vignette (tech, dramatic promos)
  - `clean_vibrant` — bright, skin-safe punchy color + clarity (lifestyle, Instagram reels, products)
  - `vintage_film` — soft warm fade + subtle film grain (nostalgic/aesthetic edits)
  - `natural_fix` — gentle exposure & contrast polish without changing the natural look
