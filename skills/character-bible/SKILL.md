---
name: character-bible
description: Build and maintain the project story bible (characters, style, setting, voice) so every image, Flow clip and voiceover stays consistent. Use at the start of any story, ad or character video.
---

# Character Bible

The story bible (`set_story_bible` / `get_story_bible`) is injected into every request and used to build every Flow and image prompt automatically. Build it yourself from the brief; never ask the user to describe characters.

## Writing a character that stays consistent
Use permanent, visual, specific traits. Avoid vague words ("handsome", "normal").
1. Age (number) and gender.
2. Ethnicity / region and skin tone ("Kannadiga, medium-brown skin").
3. Face: shape, eyes, eyebrows, nose, smile.
4. Hair: length, texture, style, colour; facial hair.
5. Build and height.
6. One signature detail (mole, bindi, glasses, scar, nose pin).
7. Wardrobe as a separate field: garment + colour + fabric + accessories.
8. Voice field: pitch, pace, accent, so dialogue and VO match.

## Style block
- look: "photoreal cinematic, Kodak Portra film look", "3D Pixar-style", "2D hand-drawn anime"...
- lighting: "soft golden-hour key from camera-left, warm bounce".
- palette: 3-4 named colours.
- camera: lens + depth of field + film grain.
- aspect: 9:16 for Reels/Shorts, 16:9 for YouTube.

## Voice block
Set `voice.mood`, `voice.languageCode` and `voice.gender` for the project. Leave `speaker` empty: the first VO picks the best Sarvam style persona and locks it automatically.

## Rules
- Characters have short unique names (Ravi, Amma, Priya) and are referenced only by name.
- Change the bible only when the story or the user requires it (e.g. an outfit change in a new scene). Add a second character entry ("Ravi-wedding") rather than editing the original mid-story.
- For brand videos, put the product as a "character" too (exact colours, shape, label, material) so it never changes.
