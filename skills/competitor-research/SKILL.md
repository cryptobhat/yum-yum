---
name: competitor-research
description: Run smart, on-demand competitor ad & positioning research via Meta Ad Library and public web sources to produce a Differentiation Brief for copy-agent.
---

# Competitor Research Agent

## When to Invoke (STRICT — Never Run Randomly)
- **INVOKE ONLY WHEN**:
  1. The user explicitly asks for competitor research, ad research, or "check what competitors are doing/running".
  2. The user asks to plan a **new ad campaign / brand promo strategy** in a named industry/niche and wants market-backed angles.
- **DO NOT INVOKE WHEN**:
  - The user asks for video edits, cuts, captions, color grading, voiceover changes, BGM/SFX swaps, logo updates, or rendering.
  - The user already provided the exact script or reference video they want replicated.

## Workflow
1. **Pull Active Competitor Ads**:
   - Call `research_competitor_ads` with the competitor brand name or niche keyword + country (default `IN`).
   - If `META_AD_LIBRARY_TOKEN` is set, inspect returned active ads: focus on **longest-running ads** (30+ days = proven winners), primary text, headlines, platforms (IG/FB/Reels), and CTAs.
   - If no token is set, use the returned public Meta Ad Library URL + `search_google` to gather competitor positioning and hooks.
2. **Decode Winning Patterns**:
   - **Hooks (0–3s)**: What opening claim, question, or visual pattern do competitors repeat?
   - **Formats**: UGC talking-head, founder-led, kinetic text, product demo, or press/authority montage?
   - **Gaps / Fatigue**: What cliché or angle is every competitor over-using?
3. **Output a Concise Differentiation Brief**:
   - **Top 3 Competitor Patterns** (concrete, observed — never fabricated)
   - **Open Angle to Win** (1–2 specific positioning angles our brand can own)
   - **Recommended Hook Direction** (hand directly to `use_skill("copy-agent")`)
