---
name: testimonial-proof
description: Drop animated social-proof review cards (App Store, Play Store, X/Twitter, WhatsApp) and metric counters into product videos.
---

# Testimonial & Social Proof Overlays

Use this skill to insert high-trust social proof cards and animated stat counters into product ads and launch videos.

## 1. Card Styles (HyperFrames HTML/CSS)
- **App/Play Store Review Card:** Rounded white/dark glass card, 5 gold stars (`★★★★★`), 1–2 line bold quote, reviewer name + "Verified User".
- **Social Post Card (X / LinkedIn):** Avatar circle, handle, short punchy quote, subtle like/repost count.
- **WhatsApp / DM Bubble:** Familiar green/dark chat bubble pop-in with timestamp and double-tick for organic UGC feel.
- **Metric Counter:** Large tabular-nums stat (`10,000+ Users`, `4.9★ Rating`, `2.5x Faster`) that counts up smoothly over `0.8s–1.2s`.

## 2. Animation & Placement
- Pop in with slight spring overshoot (`scale(0.88) -> scale(1.02) -> scale(1)`) + soft pop SFX (`generate_sfx`).
- Stagger 2–3 cards by `0.3s–0.5s` with slight alternating rotations (`-2deg`, `+1.5deg`) for an organic floating stack.
- Hold long enough to read comfortably (`2.0s–3.0s`), never covering the speaker's face or main UI action.
