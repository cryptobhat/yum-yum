---
name: expressive-voiceover
description: Write and record emotional, modulated voiceovers (not robotic) with Sarvam bulbul v4 style personas or ElevenLabs v3 - emotion-tagged beats, pauses, emotional arc. Use for every VO.
---

# Expressive Voiceover

Robotic VO comes from three things: one flat read of the whole script, a generic voice, and no pauses. `generate_vo_expressive` fixes all three if you write the script correctly.

## 1. Choose mood, language, gender (first VO only)
- mood: devotional, ads, emotional, dramatic, energetic, warm, calm, explainer, story, documentary, news, suspense, kids, romantic.
- The engine picks the matching Sarvam v4 persona (e.g. devotional Hindi male gives a `*_hi_devotional` voice; Hinglish ad gives `shubh_enhi_ads`) and locks it in the story bible for the rest of the project.
- Deep, serious, grounded male voice: mood `devotional` or `documentary`, gender `male`, and use `[deep]` / `[serious]` beats.

## 2. Write beats, not paragraphs
One spoken phrase per line (4-12 words), each starting with an emotion tag:
`[curious] [warm] [happy] [excited] [energetic] [urgent] [serious] [deep] [devotional] [emotional] [sad] [soft] [whisper] [calm] [dramatic] [confident]`
Add `[pause 0.4]` to `[pause 1.0]` where a breath or a beat of silence lands.

## 3. Shape an arc. Never use one emotion throughout.
| Part | Typical emotions |
|---|---|
| Hook (0-3 s) | curious, urgent, dramatic, whisper |
| Build | warm, serious, emotional |
| Payoff | confident, happy, excited |
| CTA | confident, warm (slightly faster) |

Example (Hindi devotional ad):
```
[soft] हर सुबह... [pause 0.6]
[deep] एक नई शुरुआत होती है।
[emotional] जब मन शांत हो, [pause 0.4]
[devotional] तो भगवान पास लगते हैं।
[warm] आज ही जुड़िए — भगवान ऐप पर।
```

## 4. Spoken-word writing
- Write how people talk: contractions, short sentences, numbers as words when needed.
- Use punctuation for melody: "..." for trailing off, "—" for a turn, "?" for a lift.
- Write Hinglish in natural mixed script and set `codeMixed: true`.

## 5. Engines
- Default: Sarvam (`engine: auto`).
- `engine: elevenlabs` (needs ELEVENLABS_API_KEY) for very theatrical English reads; it converts emotion tags into ElevenLabs v3 audio tags.
- Only produce 4 voice options (`generate_vo_versions`) when the user asks to audition voices.

## 6. Mix
The output is loudness-normalised (-16 LUFS). Mix with `auto_mix_audio` so BGM sits under the voice.
