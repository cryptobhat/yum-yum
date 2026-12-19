/**
 * Expressive voiceover engine.
 *
 * Why the old VO sounded robotic: one flat bulbul:v3 call for the whole script, a generic speaker,
 * only `pace` set, no pauses. This engine instead:
 *   1. picks a Sarvam bulbul:v4-flash STYLE persona (devotional, dramatic stories, ads, reels, warm...) for the mood + language,
 *   2. splits the script into beats and gives each beat its own emotion (pace / pitch / loudness / temperature),
 *   3. puts real breaths/pauses between beats and loudness-normalises the result,
 *   4. optionally uses ElevenLabs eleven_v3 with inline emotion tags when its key is set and engine=elevenlabs.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readEnvKey, mapLimit } from './util.mjs';

const execFileAsync = promisify(execFile);
const SAMPLE_RATE = 24000;

// ---- bulbul:v4-flash persona catalog (docs.sarvam.ai voices guide) ----
const V4 = {
  hi: 'aayan_hi_conversational amit_hi_conversational ashutosh_hi_conversational kabir_hi_conversational kavya_hi_conversational manan_hi_conversational rahul_hi_conversational sumit_hi_conversational aditya_hi_conversational aditya_hi_sales anand_hi_documentary anand_hi_news aparna_hi_customer ashok_hi_character ashok_hi_news chhavi_hi_kids ishita_hi_ads ishita_hi_edtech ishita_hi_ads_informal ishita_hi_devotional ishita_hi_social kunal_hi_kids mahesh_hi_documentary mani_hi_devotional mani_hi_conversational mohit_hi_conversational nachiket_hi_devotional ratan_hi_latenight ratan_hi_customer_expressive ratan_hi_documentary ratan_hi_devotional ratan_hi_social ratan_hi_sports ratan_hi_latenight_warm rehan_hi_social ritu_hi_kids ritu_hi_conversation ritu_hi_customer ritu_hi_edtech ritu_hi_ads_formal ritu_hi_ads_informal ritu_hi_sales ritu_hi_reels ritu_hi_social ritu_hi_customer_warm ritu_hi_social_lively roopa_hi_companion roopa_hi_narration roopa_hi_conversational sanchita_hi_edtech sanchita_hi_ads_formal sanchita_hi_ads_informal sanchita_hi_romantic sanchita_hi_social shalini_hi_companion shreya_hi_conversational shreya_hi_news shruti_hi_edtech shubh_hi_customer shubh_hi_ecomm shubh_hi_stories_mixed shubh_hi_devotional shubh_hi_ads shubh_hi_stories_dramatic simran_hi_narration simran_hi_conversation simran_hi_news_breaking simran_hi_social_energetic simran_hi_social_excited simran_hi_latenight simran_hi_news simran_hi_sales suhani_hi_social sunny_hi_ads sunny_hi_reels tarun_hi_conversational tarun_hi_sales shilpa_hi_narration tanya_hi_narration advait_hi_character aryaman_hi_ads chirag_hi_social girish_hi_devotional mukul_hi_ads mukul_hi_suspense suman_hi_companion vaibhav_hi_social vipul_hi_social',
  en: 'aditi_en_stories aparna_en_companion ashwin_en_sports ashwin_en_sports_energetic chandrika_en_stories dev_en_conversational deven_en_conversation ishita_en_customer ishita_en_social ishita_en_stories kalpit_en_edtech nachiket_en_ads neha_en_customer neha_en_latenight nupur_en_kids ojas_en_social ritu_en_edtech ritu_en_latenight ritu_en_reels roopa_en_conversational rustom_en_suspense sanchita_en_companion sanchita_en_social shalini_en_companion shubh_en_narration shubh_en_ads shubh_en_audiobook shubh_en_narration_gentle shubh_en_sports simran_en_narration simran_en_conversation simran_en_edtech simran_en_sales simran_en_ads simran_en_therapist sunny_en_social varun_en_ads varun_en_suspense zarina_en_conversation girish_en_documentary girish_en_devotional payal_en_edtech sarang_en_narration',
  enhi: 'ishita_enhi_companion ishita_enhi_customer ishita_enhi_customer_expressive sanchita_enhi_companion shalini_enhi_companion shubh_enhi_companion shubh_enhi_ads simran_enhi_companion simran_enhi_customer sunny_enhi_customer',
  mr: 'ishita_mr_conversational mrunal_mr_narration neha_mr_narration nilesh_mr_conversation ritu_mr_narration rupali_mr_stories soham_mr_narration mukul_mr_stories',
  kn: 'chaitra_kn_conversation chaitra_kn_narration chetan_kn_conversation suchitra_kn_narration',
  pa: 'anand_pa_conversation harpreet_pa_narration jaspal_pa_banking',
  ta: 'aravind_ta_ads aravind_ta_suspense gokul_ta_narration vijay_ta_narration',
  te: 'kavitha_te_conversation kavitha_te_narration pooja_te_conversation tarun_te_narration',
  gu: 'bhavik_gu_conversation pooja_gu_conversational',
  bn: 'arnab_bn_conversation roopa_bn_conversational bimal_bn_suspense'
};
const V4_ALL = new Set(Object.values(V4).join(' ').split(/\s+/));

export const V3_SPEAKERS = ['shubh', 'aditya', 'ritu', 'priya', 'neha', 'rahul', 'pooja', 'rohan', 'simran', 'kavya', 'amit', 'dev', 'ishita', 'shreya', 'ratan', 'varun', 'manan', 'sumit', 'roopa', 'kabir', 'aayan', 'ashutosh', 'advait', 'anand', 'tanya', 'tarun', 'sunny', 'mani', 'gokul', 'vijay', 'shruti', 'suhani', 'mohit', 'kavitha', 'rehan', 'soham', 'rupali'];

const MALE = new Set('aayan amit ashutosh kabir manan rahul sumit aditya anand ashok kunal mahesh mani mohit nachiket ratan rehan shubh sunny tarun advait aryaman chirag girish mukul vaibhav vipul ashwin dev deven kalpit ojas rohan rustom varun sarang nilesh soham chetan jaspal aravind gokul vijay bhavik arnab bimal'.split(' '));

// Which persona styles suit each mood, best first
const MOOD_STYLES = {
  devotional: ['devotional', 'documentary', 'narration', 'narration_gentle'],
  ads: ['ads', 'ads_informal', 'reels', 'sales', 'ads_formal', 'customer_expressive'],
  emotional: ['stories_dramatic', 'stories', 'narration_gentle', 'companion', 'latenight_warm', 'narration'],
  dramatic: ['stories_dramatic', 'suspense', 'character', 'documentary', 'stories'],
  suspense: ['suspense', 'stories_dramatic', 'character'],
  news: ['news', 'news_breaking', 'documentary'],
  documentary: ['documentary', 'narration', 'audiobook'],
  energetic: ['social_energetic', 'social_excited', 'reels', 'sports_energetic', 'social_lively', 'social', 'ads_informal'],
  warm: ['customer_warm', 'companion', 'latenight_warm', 'narration_gentle', 'conversational', 'conversation'],
  calm: ['narration_gentle', 'edtech', 'narration', 'therapist', 'conversational'],
  explainer: ['edtech', 'narration', 'conversational', 'conversation'],
  kids: ['kids', 'stories'],
  romantic: ['romantic', 'latenight', 'latenight_warm', 'companion'],
  story: ['stories', 'stories_mixed', 'stories_dramatic', 'narration', 'audiobook'],
  neutral: ['conversational', 'conversation', 'narration']
};
const MOOD_ALIASES = { promo: 'ads', ad: 'ads', sales: 'ads', reel: 'energetic', reels: 'energetic', excited: 'energetic', hype: 'energetic', happy: 'energetic', sad: 'emotional', inspirational: 'emotional', motivational: 'emotional', spiritual: 'devotional', bhakti: 'devotional', serious: 'documentary', deep: 'devotional', friendly: 'warm', soft: 'calm', tutorial: 'explainer', education: 'explainer', storytelling: 'story', thriller: 'suspense', horror: 'suspense' };

// Per-beat emotion -> delivery params (Sarvam ranges: pace 0.5-2, pitch -0.5..0.5, loudness 0.1-2.5, temperature 0.01-1)
export const EMOTIONS = {
  neutral: { pace: 1.0, pitch: 0, loudness: 1.0, temperature: 0.6, pause: 0.3 },
  warm: { pace: 0.95, pitch: 0.04, loudness: 1.0, temperature: 0.7, pause: 0.35 },
  happy: { pace: 1.06, pitch: 0.12, loudness: 1.15, temperature: 0.8, pause: 0.25 },
  excited: { pace: 1.12, pitch: 0.16, loudness: 1.3, temperature: 0.85, pause: 0.2 },
  energetic: { pace: 1.1, pitch: 0.1, loudness: 1.3, temperature: 0.8, pause: 0.2 },
  urgent: { pace: 1.18, pitch: 0.08, loudness: 1.35, temperature: 0.7, pause: 0.15 },
  serious: { pace: 0.92, pitch: -0.12, loudness: 1.1, temperature: 0.5, pause: 0.45 },
  deep: { pace: 0.86, pitch: -0.22, loudness: 1.1, temperature: 0.5, pause: 0.5 },
  devotional: { pace: 0.84, pitch: -0.15, loudness: 1.0, temperature: 0.55, pause: 0.6 },
  emotional: { pace: 0.86, pitch: -0.06, loudness: 0.95, temperature: 0.8, pause: 0.55 },
  sad: { pace: 0.82, pitch: -0.1, loudness: 0.85, temperature: 0.75, pause: 0.6 },
  soft: { pace: 0.9, pitch: 0, loudness: 0.7, temperature: 0.7, pause: 0.45 },
  whisper: { pace: 0.88, pitch: -0.02, loudness: 0.55, temperature: 0.7, pause: 0.5 },
  calm: { pace: 0.92, pitch: -0.03, loudness: 0.95, temperature: 0.55, pause: 0.4 },
  dramatic: { pace: 0.88, pitch: -0.05, loudness: 1.25, temperature: 0.9, pause: 0.6 },
  confident: { pace: 1.0, pitch: -0.04, loudness: 1.2, temperature: 0.6, pause: 0.3 },
  curious: { pace: 1.0, pitch: 0.1, loudness: 1.0, temperature: 0.8, pause: 0.35 }
};

function langKey(languageCode = 'en-IN', codeMixed = false) {
  const l = String(languageCode || 'en-IN').slice(0, 2).toLowerCase();
  if ((l === 'hi' || l === 'en') && codeMixed) return 'enhi';
  if (V4[l]) return l;
  return l === 'ml' || l === 'od' || l === 'or' ? 'hi' : 'en';
}

export function normalizeMood(mood) {
  const m = String(mood || '').toLowerCase().trim();
  if (MOOD_STYLES[m]) return m;
  if (MOOD_ALIASES[m]) return MOOD_ALIASES[m];
  for (const k of Object.keys(MOOD_STYLES)) if (m.includes(k)) return k;
  for (const [a, k] of Object.entries(MOOD_ALIASES)) if (m.includes(a)) return k;
  return 'neutral';
}

function styleOf(persona) {
  const parts = persona.split('_');
  return parts.slice(2).join('_');
}

/** Rank personas for a mood/language/gender. Returns best-first list of persona ids. */
export function rankPersonas({ mood, languageCode, gender, codeMixed = false }) {
  const key = langKey(languageCode, codeMixed);
  const pool = V4[key].split(/\s+/);
  const prefs = MOOD_STYLES[normalizeMood(mood)];
  const g = String(gender || '').toLowerCase();
  const scored = pool.map((p) => {
    const st = styleOf(p);
    const idx = prefs.indexOf(st);
    let score = idx === -1 ? (prefs.some((s) => st.startsWith(s.split('_')[0])) ? 20 : 0) : 100 - idx * 10;
    const isMale = MALE.has(p.split('_')[0]);
    if (g.startsWith('m') && isMale) score += 30;
    if (g.startsWith('f') && !isMale) score += 30;
    if ((g.startsWith('m') && !isMale) || (g.startsWith('f') && isMale)) score -= 60;
    return { p, score };
  });
  return scored.sort((a, b) => b.score - a.score).map((x) => x.p);
}

/** Resolve a requested speaker (persona id, v3 short name, or nothing) into { model, speaker }. */
export function resolveVoice({ speaker, mood, languageCode, gender, codeMixed }) {
  const s = String(speaker || '').toLowerCase().trim();
  if (s && V4_ALL.has(s)) return { model: 'bulbul:v4-flash', speaker: s };
  const ranked = rankPersonas({ mood, languageCode, gender, codeMixed });
  if (s) {
    // Short name like "shubh": prefer that person's best-fitting v4 style, else plain v3
    const same = ranked.find((p) => p.startsWith(`${s}_`));
    if (same) return { model: 'bulbul:v4-flash', speaker: same };
    if (V3_SPEAKERS.includes(s)) return { model: 'bulbul:v3', speaker: s };
  }
  return { model: 'bulbul:v4-flash', speaker: ranked[0] };
}

/**
 * Parse a script into beats. Each line is a beat; tags: [emotion] at the start, [pause 0.8] anywhere.
 * Also accepts an explicit beats array [{ text, emotion, pauseAfter }].
 */
export function parseBeats(script, beats, defaultEmotion = 'neutral') {
  if (Array.isArray(beats) && beats.length) {
    return beats
      .map((b) => ({
        text: String(b.text || '').trim(),
        emotion: EMOTIONS[String(b.emotion || '').toLowerCase()] ? String(b.emotion).toLowerCase() : defaultEmotion,
        pauseAfter: Number.isFinite(Number(b.pauseAfter)) ? Number(b.pauseAfter) : null
      }))
      .filter((b) => b.text);
  }
  const out = [];
  let carryEmotion = defaultEmotion;
  for (const rawLine of String(script || '').split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line) continue;
    const em = line.match(/^\[([a-z ]+)\]\s*/i);
    if (em && EMOTIONS[em[1].toLowerCase().trim()]) {
      carryEmotion = em[1].toLowerCase().trim();
      line = line.slice(em[0].length);
    }
    // split on inline pauses
    const pieces = line.split(/\[pause\s*([\d.]+)?\s*s?\]/i);
    for (let i = 0; i < pieces.length; i += 2) {
      const text = pieces[i].trim();
      const pause = pieces[i + 1] !== undefined ? Number(pieces[i + 1] || 0.6) : null;
      if (text) out.push({ text, emotion: carryEmotion, pauseAfter: pause });
      else if (pause !== null && out.length) out[out.length - 1].pauseAfter = pause;
    }
  }
  return out;
}

function splitLong(text, maxLen = 1800) {
  if (text.length <= maxLen) return [text];
  const sentences = text.match(/[^.!?।]+[.!?।]*\s*/g) || [text];
  const chunks = [];
  let cur = '';
  for (const s of sentences) {
    if ((cur + s).length > maxLen && cur) { chunks.push(cur.trim()); cur = ''; }
    cur += s;
  }
  if (cur.trim()) chunks.push(cur.trim());
  return chunks;
}

async function sarvamCall({ apiKey, text, languageCode, model, speaker, params }) {
  const lang = /^[a-z]{2}-IN$/.test(languageCode) ? languageCode : 'en-IN';
  const common = {
    model,
    speaker,
    pace: params.pace,
    pitch: params.pitch,
    loudness: params.loudness,
    temperature: params.temperature,
    speech_sample_rate: SAMPLE_RATE,
    enable_preprocessing: true
  };
  const attempts = [
    { text, language_code: lang, ...common },
    { inputs: [text], target_language_code: lang, ...common } // older field names
  ];
  let lastErr = '';
  for (const body of attempts) {
    const res = await fetch('https://api.sarvam.ai/text-to-speech', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'api-subscription-key': apiKey },
      body: JSON.stringify(body)
    });
    if (res.ok) {
      const data = await res.json();
      const b64 = Array.isArray(data?.audios) ? data.audios.join('') : '';
      if (!b64) throw new Error('Sarvam returned no audio');
      return Buffer.from(b64, 'base64');
    }
    lastErr = `${res.status}: ${(await res.text().catch(() => '')).slice(0, 240)}`;
    if (res.status !== 400 && res.status !== 422) break;
  }
  throw new Error(`Sarvam TTS ${lastErr}`);
}

async function synthBeatSarvam({ apiKey, beat, languageCode, voice, emotionBias }) {
  const base = EMOTIONS[beat.emotion] || EMOTIONS.neutral;
  const params = {
    pace: Math.max(0.5, Math.min(2, base.pace * (emotionBias?.pace || 1))),
    pitch: Math.max(-0.5, Math.min(0.5, base.pitch + (emotionBias?.pitch || 0))),
    loudness: Math.max(0.1, Math.min(2.5, base.loudness)),
    temperature: Math.max(0.01, Math.min(1, base.temperature))
  };
  const bufs = [];
  for (const piece of splitLong(beat.text)) {
    try {
      bufs.push(await sarvamCall({ apiKey, text: piece, languageCode, model: voice.model, speaker: voice.speaker, params }));
    } catch (err) {
      if (voice.model !== 'bulbul:v4-flash') throw err;
      // v4 persona rejected (account / region): fall back to the same person on v3
      const short = voice.speaker.split('_')[0];
      const v3 = V3_SPEAKERS.includes(short) ? short : 'shubh';
      bufs.push(await sarvamCall({ apiKey, text: piece, languageCode, model: 'bulbul:v3', speaker: v3, params }));
      voice.fellBackTo = `bulbul:v3/${v3}`;
    }
  }
  return bufs;
}

async function stitch({ partFiles, pauses, outPath }) {
  const args = ['-y'];
  const labels = [];
  let idx = 0;
  for (let i = 0; i < partFiles.length; i++) {
    args.push('-i', partFiles[i]);
    labels.push(`[${idx}:a]aresample=${SAMPLE_RATE},aformat=channel_layouts=mono[a${idx}]`);
    idx++;
    const pause = pauses[i];
    if (pause > 0 && i < partFiles.length - 1) {
      args.push('-f', 'lavfi', '-t', String(pause.toFixed(2)), '-i', `anullsrc=r=${SAMPLE_RATE}:cl=mono`);
      labels.push(`[${idx}:a]anull[a${idx}]`);
      idx++;
    }
  }
  const chain = Array.from({ length: idx }, (_, i) => `[a${i}]`).join('');
  const filter = `${labels.join(';')};${chain}concat=n=${idx}:v=0:a=1,loudnorm=I=-16:TP=-1.5:LRA=11[out]`;
  args.push('-filter_complex', filter, '-map', '[out]', '-ar', '48000', '-ac', '1', '-c:a', 'pcm_s16le', outPath);
  await execFileAsync('ffmpeg', args, { timeout: 180000, maxBuffer: 10 * 1024 * 1024 });
}

async function elevenLabsVo({ apiKey, beats, outPath, voiceId }) {
  // eleven_v3 understands inline audio tags like [excited], [whispers], [sad]; "..." gives breaths
  const tagMap = { whisper: 'whispers', soft: 'softly', deep: 'serious', devotional: 'calm', emotional: 'emotional', urgent: 'urgent' };
  const text = beats
    .map((b) => `[${tagMap[b.emotion] || b.emotion}] ${b.text}${(b.pauseAfter ?? 0) >= 0.5 ? ' ...' : ''}`)
    .join(' ');
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'xi-api-key': apiKey },
    body: JSON.stringify({ text, model_id: 'eleven_v3' })
  });
  if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${(await res.text().catch(() => '')).slice(0, 240)}`);
  const mp3 = `${outPath}.el.mp3`;
  await fs.writeFile(mp3, Buffer.from(await res.arrayBuffer()));
  try {
    await execFileAsync('ffmpeg', ['-y', '-i', mp3, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '48000', '-ac', '1', '-c:a', 'pcm_s16le', outPath], { timeout: 120000 });
  } finally {
    await fs.rm(mp3, { force: true }).catch(() => {});
  }
}

/**
 * Generate an expressive VO WAV.
 * @returns {{ ok, engine, model, speaker, beats, durationSec }}
 */
export async function generateExpressiveVo({
  studioRoot,
  script,
  beats: beatsIn,
  outPath,
  mood = 'neutral',
  languageCode = 'en-IN',
  gender,
  speaker,
  codeMixed = false,
  engine = 'auto'
}) {
  const moodKey = normalizeMood(mood);
  const defaultEmotion = EMOTIONS[moodKey] ? moodKey : { ads: 'confident', story: 'warm', explainer: 'calm', documentary: 'serious', news: 'confident', suspense: 'dramatic', kids: 'happy', romantic: 'soft' }[moodKey] || 'neutral';
  const beats = parseBeats(script, beatsIn, defaultEmotion);
  if (!beats.length) throw new Error('Empty voiceover script');

  const elKey = await readEnvKey(studioRoot, 'ELEVENLABS_API_KEY');
  const sarvamKey = await readEnvKey(studioRoot, 'SARVAM_API_KEY');
  const useEleven = engine === 'elevenlabs' || (engine === 'auto' && !sarvamKey && elKey);

  if (useEleven) {
    if (!elKey) throw new Error('ELEVENLABS_API_KEY is not set. Add it in Connections.');
    const voiceId = (speaker && !V4_ALL.has(speaker) && !V3_SPEAKERS.includes(speaker) ? speaker : '') || (await readEnvKey(studioRoot, 'ELEVENLABS_VOICE_ID')) || 'JBFqnCBsd6RMkjVDRZzb';
    await elevenLabsVo({ apiKey: elKey, beats, outPath, voiceId });
    return { ok: true, engine: 'elevenlabs', model: 'eleven_v3', speaker: voiceId, beats: beats.length };
  }

  if (!sarvamKey) throw new Error('SARVAM_API_KEY is not set. Add it in Connections (or set an ElevenLabs key).');
  const voice = resolveVoice({ speaker, mood: moodKey, languageCode, gender, codeMixed });

  const tmpDir = `${outPath}.parts`;
  await fs.mkdir(tmpDir, { recursive: true });
  try {
    const bufLists = await mapLimit(beats, 3, (beat) => synthBeatSarvam({ apiKey: sarvamKey, beat, languageCode, voice }));
    const partFiles = [];
    const pauses = [];
    for (let i = 0; i < bufLists.length; i++) {
      const bufs = bufLists[i];
      for (let j = 0; j < bufs.length; j++) {
        const f = path.join(tmpDir, `b${String(i).padStart(3, '0')}_${j}.wav`);
        await fs.writeFile(f, bufs[j]);
        partFiles.push(f);
        const last = j === bufs.length - 1;
        pauses.push(last ? (beats[i].pauseAfter ?? (EMOTIONS[beats[i].emotion] || EMOTIONS.neutral).pause) : 0.12);
      }
    }
    await stitch({ partFiles, pauses, outPath });
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }

  let durationSec = null;
  try {
    const { stdout } = await execFileAsync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', outPath], { timeout: 15000 });
    durationSec = Number(Number(stdout.trim()).toFixed(2));
  } catch {}

  return {
    ok: true,
    engine: 'sarvam',
    model: voice.fellBackTo ? voice.fellBackTo.split('/')[0] : voice.model,
    speaker: voice.fellBackTo ? voice.fellBackTo.split('/')[1] : voice.speaker,
    mood: moodKey,
    beats: beats.length,
    durationSec
  };
}
