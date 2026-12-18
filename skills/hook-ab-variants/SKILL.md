---
name: hook-ab-variants
description: Generate 3 to 5 interchangeable 3-second opening hook variants for the same product video body to A/B test ads and reels.
---

# 3-Second Hook A/B Variants

Use this skill to multiply one finished product video into 3–5 testable ad/reel variants by swapping only the opening `0.0s–3.0s` hook while keeping the main body intact.

## 1. Hook Archetypes (Pick 3–5)
1. **Pain Callout:** Bold 4–6 word problem statement ("Stop wasting 3 hours editing...") + red/amber highlight.
2. **Result First:** Show the finished outcome immediately with a punchy metric ("10x faster product demos").
3. **Curiosity / Pattern Interrupt:** Unexpected visual zoom, freeze-frame, or contrarian claim ("Nobody watches boring demos.").
4. **Direct Audience Callout:** Name the exact viewer ("Founders building apps in 2026...").
5. **Before / After Flash:** 1.5s chaotic "before" → hard cut + whoosh SFX → 1.5s clean "after".

## 2. Execution Workflow
1. Lock the master body cut (`3.0s` to end) and keep its audio/captions untouched.
2. Build 3–5 distinct `0.0s–3.0s` HyperFrames intro scenes (or FFmpeg concat intros) using the exact same brand palette and safe zones.
3. Pair each hook with a distinct opening SFX (`generate_sfx`: whoosh, pop, riser) and synced first-line voiceover if needed.
4. Export as `variant-a-pain.mp4`, `variant-b-result.mp4`, `variant-c-curiosity.mp4`, etc.

## 3. Rules
- Hook text must be readable in **under 1.2 seconds** (max 6–8 words, large bold display type).
- Keep all text inside vertical safe zones (`top >= 180px`, `bottom >= 280px` on 1080×1920).
