---
name: broll-storyboard
description: Turn a raw product script or feature list into a timestamped visual shotlist (hook, UI demo, B-roll, proof, CTA) before rendering.
---

# Pre-Render B-Roll & Storyboard Planner

Use this skill **before** writing HyperFrames HTML or running heavy FFmpeg renders so every second of the video has a clear visual plan.

## 1. Storyboard Table Format
Break the video into `1.5s–3.5s` beats:
| Time | Beat | Visual / Layer | On-Screen Text | Audio / SFX |
|------|------|----------------|----------------|-------------|
| 0.0–2.5s | Hook | Bold kinetic title + fast UI flash | "Edit 10x faster" | Whoosh + VO line 1 |
| 2.5–6.0s | Problem | Dimmed "Before" clip | "No more timelines" | VO line 2 |
| 6.0–14.0s | Demo | `device-mockups` + `oversized-cursor` zoom | Feature callouts | Click SFX + VO |
| 14.0–18.0s | Proof | `testimonial-proof` card pop-in | "4.9★ Rated" | Pop SFX + VO |
| 18.0–21.0s | CTA | `brand-kit` end-card | "Try Free Today" | Riser + Beat drop |

## 2. Pacing & Coverage Rules
- **No static frame > 2.5s:** Every beat must introduce a cut, zoom, caption pop, B-roll insert, or UI highlight.
- **Asset Check First:** Call `list_assets` before finalizing the storyboard so every planned shot maps to a real clip, screenshot, or HyperFrames scene.
- **Audio-First Timing:** If a voiceover exists, run `transcribe_audio` first and lock beat timestamps to exact spoken words.
