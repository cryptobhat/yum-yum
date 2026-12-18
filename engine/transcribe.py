import sys, json
from faster_whisper import WhisperModel

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

audio_path = sys.argv[1]
lang = sys.argv[2] if len(sys.argv) > 2 and sys.argv[2] != "auto" else None

model = WhisperModel("small", device="cpu", compute_type="int8")
segments, info = model.transcribe(audio_path, language=lang, word_timestamps=True, vad_filter=True)

out = []
for seg in segments:
    out.append({
        "start": round(seg.start, 2),
        "end": round(seg.end, 2),
        "text": seg.text.strip(),
        "words": [{"w": w.word.strip(), "s": round(w.start, 2), "e": round(w.end, 2)} for w in (seg.words or [])]
    })

print(json.dumps({"language": info.language, "duration": round(info.duration, 2), "segments": out}, ensure_ascii=False))
