---
name: copy-agent
description: Analyze a reference video frame-by-frame and write sharp, non-hallucinated ad copy when requested or needed.
---

# Copy Agent (Reference Video -> Ad Copy)

1. **Extract & Inspect**: Call `analyze_video_frames` (max 6-8 frames) and `analyze_audio` on the reference video.
2. **Decode Structure**: Identify the exact beat timing from the frames:
   - **0-2s Hook**: Visual pattern interrupt + headline angle.
   - **2-8s Problem / Demo**: What is shown on screen and how fast shots cut.
   - **8-13s Proof / Offer**: Social proof, benefit, or key differentiator.
   - **Final 2s CTA**: Direct action.
3. **Zero Hallucination**: NEVER invent product features, prices, metrics, or brand claims. If the user hasn't given their product details, ask before writing final copy.
4. **Output**: Give 2 concise copy options matched to the exact beat durations, ready to drop into HyperFrames captions or VO.
