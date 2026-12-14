---
name: hyperframes-motion
description: Rules and patterns for writing deterministic, crisp HyperFrames HTML/CSS/JS video compositions.
---

# HyperFrames Motion Graphics Rules

- Always keep the composition root in `workspace/index.html`:
  `<div id="root" data-composition-id="main" data-start="0" data-duration="5" data-width="1920" data-height="1080" data-fps="30">`
- Match `body` width/height exactly to `data-width` and `data-height` with `overflow: hidden`.
- Use CSS `@keyframes` with explicit `animation-delay` and `animation-fill-mode: both` so frames render deterministically at any timestamp.
- Reference local assets with relative paths: `./assets/<filename>`.
- Avoid external CDN fonts or uncached network images that could stall headless rendering; use system UI fonts or local assets.
