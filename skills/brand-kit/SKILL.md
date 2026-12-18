---
name: brand-kit
description: Enforce consistent product branding (palette, typography, logo stingers, lower-thirds, and CTA end-cards) across all YumYum video exports.
---

# Brand Kit & Style Lock

Use this skill whenever editing or generating product videos so every export matches a single cohesive brand identity without re-prompting.

## 1. Brand Tokens (Customize per Product)
Before rendering, check if the project has a `brand.json` or brand notes in assets. If not, establish and reuse:
- **Primary / Accent / Background / Surface / Text colors** (high-contrast WCAG AA minimum for mobile readability).
- **Display Font & Body Font** (loaded via Google Fonts or local assets in HyperFrames).
- **Logo Asset** (transparent PNG/SVG for watermark & end-card).
- **Voice & Tone** (e.g., sharp founder, friendly demo, bold ad).

## 2. Standard Reusable Elements
- **Corner Watermark:** Top-right or top-left inside safe zone (`>= 48px` from edges, `opacity: 0.75`, max width `120px`). Never place in the bottom-right Reels/Shorts UI zone.
- **Lower-Thirds:** Slide-in pill (`border-radius: 12px`, `backdrop-filter: blur(10px)`) with 1-line title + optional 1-line subtitle. Hold `2.5s–3.5s`.
- **CTA End-Card (Last 2.5s–3.5s):** Centered logo + 3–5 word value prop + clear action pill ("Try Free", "Download Now", "Link in Bio").

## 3. Consistency Rules
- Never mix more than 2 font families or 2 accent colors in one video.
- Reuse identical easing curves (`cubic-bezier(0.22, 1, 0.36, 1)`) and border-radius tokens across all cards and overlays.
- Verify brand compliance with `video-qc` before final export.
