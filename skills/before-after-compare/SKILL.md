---
name: before-after-compare
description: Build split-screen, slider wipe, and Old-Way vs. New-Way product comparison scenes in HyperFrames and FFmpeg.
---

# Before / After & Split-Screen Comparisons

Use this skill for high-converting "Old Way vs. Your Product" or "Before vs. After" transformation segments.

## 1. Layout Patterns
- **Vertical Split (9:16 Reels):** Top half = "BEFORE" (desaturated/slightly dimmed, red pill label); Bottom half = "AFTER" (vibrant, crisp, green/accent pill label).
- **Horizontal Split (16:9 YouTube/Web):** Left = "OLD WAY", Right = "WITH [PRODUCT]".
- **Animated Slider Wipe:** Full-frame "Before" clip revealed into "After" via an animated `clip-path: inset(0 X% 0 0)` with a glowing vertical divider line + handle moving smoothly across the screen.

## 2. Visual Contrast Rules
- Make the "Before" side visually duller (`filter: saturate(0.4) brightness(0.8)`) and the "After" side crisp and bright so the viewer feels the upgrade instantly without reading.
- Pair the wipe/reveal moment with a crisp whoosh or chime SFX (`generate_sfx`).
- Keep labels short: `BEFORE` / `AFTER`, `WITHOUT` / `WITH`, or `3 HOURS` / `30 SECONDS`.
