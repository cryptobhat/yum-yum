---
name: indian-regional-ads
description: Produce high-converting Hinglish and Indian regional-language product ads using Sarvam/Gnani voiceovers, multilingual fonts, and mobile-first pacing.
---

# Indian Regional & Hinglish Product Ads

Use this skill when creating product ads or demos for Indian audiences (Hindi, Hinglish, Kannada, Tamil, Telugu, Marathi, etc.) in YumYum.

## 1. Voiceover & Audio
- Use `generate_vo_expressive` (Sarvam bulbul v4 regional style personas, beat-by-beat emotion tags) for natural Indian accents and regional pronunciation; see the `expressive-voiceover` skill.
- Keep sentences short and conversational (7–11 words per line) so pacing stays energetic.
- Mix voiceover at `-14 LUFS` with subtle upbeat background music ducked `-16 dB` to `-20 dB` underneath (`auto_mix_audio` / `audio-ducking`).

## 2. Typography & Multilingual Rendering
- Always pair with `multilingual-fonts` so Devanagari, Kannada, Tamil, Telugu, etc. render cleanly without broken glyphs or tofu boxes.
- For **Hinglish**, use clean Latin bold sans-serif (e.g., Inter / Poppins / Outfit) with key Hindi/English punch words highlighted in accent color.
- Highlight **₹ pricing**, discounts, or time-saved numbers in oversized bold badges (`₹0`, `Free`, `2 Min Mein`).

## 3. Ad Structure (15s–30s Reels/Shorts)
1. **0–3s Hook:** Relatable everyday Indian pain point or bold claim.
2. **3–12s Demo:** Fast UI walkthrough with `device-mockups` + `oversized-cursor` (max 2–3 taps shown).
3. **12–20s Proof / Benefit:** Real result, review card (`testimonial-proof`), or ₹ value comparison.
4. **20–25s CTA:** Clear next step ("Abhi Try Karo", "Download Free", "Link in Bio").
