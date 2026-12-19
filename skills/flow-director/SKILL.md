---
name: flow-director
description: Direct Google Flow / Veo clips that look like one film - consistent characters, detailed shots, no random extras, text or morphing. Use for any AI-generated video shot.
---

# Flow Director

Flow drifts when prompts are vague: faces change, extra people appear, random props and text show up. You fix that with a locked story bible and fully specified shots. Never ask the user to confirm any of this.

## 1. Lock the bible first (once per project)
If the context says the story bible is empty or a needed character is missing, call `set_story_bible` yourself:
- **Character look**: age, gender, skin tone, face shape, eyes, eyebrows, hair (length, style, colour), facial hair, build, height, one distinguishing mark. Example: "28-year-old Indian man, warm brown skin, oval face, short black side-parted hair, trimmed stubble, slim athletic build, small mole on left cheek".
- **Wardrobe**: exact garment, colour, fabric, accessories. Example: "mustard-yellow cotton kurta, white pyjama, brown leather sandals, silver kada on right wrist".
- **Style**: look (photoreal cinematic / 3D animated...), lighting, palette, lens/camera, aspect (9:16 or 16:9).
- **Setting**: the default world.
If the user uploaded a photo of a person or product, set it as `refImage` for that character.

## 2. One shot per call: `generate_flow_video`
Fill every field. Flow clips are about 8 s, so describe one continuous shot.
- `characters`: bible names only ([] for none). Never describe a person inline, because they will look different every time.
- `scene`: location, time of day, weather, 3-5 concrete background details.
- `action`: what happens, beat by beat, physically ("she lifts the steel tumbler, blows on the chai, smiles at camera").
- `camera`: shot size + angle + movement + lens ("slow dolly-in, medium to close-up, eye level, 50mm, shallow depth of field").
- `dialogue`: max 1-2 short lines (under 8 s spoken), with emotion and language.
- `audio`: ambience/SFX; say "no music" unless music is wanted.
- `mood`: one phrase.

## 3. Continuity across shots
- Same characters, wardrobe, lighting direction, time of day and lens family in every shot of a scene.
- Plan with `shot-list-planner` for anything over 2 shots: establishing, then medium, then close-up, then reaction, then payoff.
- Match action at cut points (end shot N where shot N+1 begins).
- If a clip comes back wrong (extra person, changed face, text), regenerate the same shot. Don't adjust the bible to match the mistake.

## 4. After generation
Clips land in `workspace/assets/flow_*.mp4`. Trim the best 5-7 s with `ffmpeg_run`, then sequence them in `index.html`. Every prompt actually sent is logged in `flow-prompts.jsonl`, so reuse that wording for retakes.
