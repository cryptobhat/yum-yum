---
name: multilingual-fonts
description: Curated, high-craft font pairings for English and Indian/global languages in HyperFrames compositions.
---

# Curated Multilingual Font Collection

Never pick random or default serif/system fonts. Match the script language to its curated Google Font import + fallback:

- **English (Modern Tech / Promo)**: `'Plus Jakarta Sans', 'Inter', sans-serif` (Display: `'Space Grotesk', sans-serif`)
- **Hindi / Marathi / Sanskrit (Devanagari)**: `'Noto Sans Devanagari', sans-serif` (Editorial/Display: `'Tiro Devanagari Hindi', serif` or `'Khand', sans-serif` for bold reels)
- **Tamil**: `'Noto Sans Tamil', 'Hind Madurai', sans-serif`
- **Telugu**: `'Noto Sans Telugu', 'Ramabhadra', sans-serif`
- **Kannada (Reels / Expressive)**: `'Baloo Tamma 2', 'Anek Kannada', sans-serif` (use weight `800`, crisp dark outline `-webkit-text-stroke: 2px rgba(0,0,0,0.85)` + warm soft shadow — NEVER thin `Noto Sans Kannada` for reels!)
- **Malayalam**: `'Noto Sans Malayalam', 'Manjari', sans-serif`
- **Bengali / Assamese**: `'Noto Sans Bengali', 'Hind Siliguri', sans-serif`
- **Gujarati**: `'Noto Sans Gujarati', 'Hind Vadodara', sans-serif`
- **Punjabi (Gurmukhi)**: `'Noto Sans Gurmukhi', sans-serif`
- **Urdu / Arabic**: `'Noto Nastaliq Urdu', 'Noto Sans Arabic', sans-serif` (set `dir="rtl"`)

Include the exact `<link href="https://fonts.googleapis.com/css2?family=...&display=swap" rel="stylesheet">` in `workspace/index.html` and set `font-weight: 700-800` with clean line-height (`1.25-1.35`) for Indian scripts so matras/diacritics never clip.
