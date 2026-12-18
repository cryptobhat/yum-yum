---
name: hyperframes-motion
description: Rules and patterns for writing deterministic, crisp HyperFrames HTML/CSS/JS video compositions.
---

# HyperFrames Motion Graphics Rules

- Always keep the composition root in `workspace/index.html`:
  `<div id="root" data-composition-id="main" data-start="0" data-duration="15" data-width="1080" data-height="1920" data-fps="30">`
- Match `body` width/height exactly to `data-width` and `data-height` with `overflow: hidden` and full-bleed `video { width:100%; height:100%; object-fit:cover; }` (zero black bars).
- Use **pure CSS `@keyframes`** with explicit `animation-delay` and `animation-fill-mode: both` for ALL captions, flashes, zoom-punches, mask reveals, transitions, and outros so frames render deterministically in `hyperframes render`.
- **CRITICAL**: NEVER drive captions, transitions, or outros using `video.addEventListener('timeupdate', ...)`, `setInterval`, or `setTimeout` — headless `hyperframes render` seeks CSS animations frame-by-frame and ignores `timeupdate`, causing captions/effects to vanish in the exported MP4!
- Reference local assets with relative paths: `./assets/<filename>`.
- Google Fonts `<link>` imports (from `multilingual-fonts`) are supported and automatically localized before rendering; avoid uncached random hotlinked remote images that can fail offline or stall rendering.
- Never ship generic CSS-only gradient slides — pair typography with real stock/YouTube B-roll, curated photos, and brand assets.
