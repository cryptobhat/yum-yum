---
name: continuity-qc
description: Check AI-generated clips for continuity errors (face/outfit drift, extra people, on-screen text, morphing) and regenerate bad shots before assembly.
---

# Continuity QC

Run after generating Flow clips and before final assembly. Don't run it on simple text or colour edits.

1. `analyze_video_frames` on each new `flow_*.mp4` (3-4 frames each) and read the frames.
2. Compare against the story bible and flag:
   - face, hair, skin tone or age differs from the bible
   - wardrobe colour or garment changed
   - extra people, animals or props not in the shot description
   - on-screen text, subtitles, logos, watermarks
   - morphing, melting hands, warped faces, flicker
   - wrong aspect ratio or framing
3. For each flagged clip, regenerate the same shot (same fields) with `generate_flow_video`. If the same defect repeats, add it to bible `negatives` and retry once.
4. Prefer trimming around a short glitch (keep the clean 4-6 s) over regenerating, when the clean part is long enough.
5. Report only the outcome in one line (e.g. "Regenerated shot 3 (extra person); all clips consistent.").
