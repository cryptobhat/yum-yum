/**
 * Story bible: one per project (projects/<id>/story-bible.json).
 * The single source of truth for characters, visual style and voice, so every Flow clip, image
 * and voiceover in a project is built from the SAME locked descriptions — no drift, no random extras.
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const FILE = 'story-bible.json';

export const DEFAULT_NEGATIVES = [
  'extra people or background characters who are not listed',
  'on-screen text, subtitles, captions, titles, logos or watermarks',
  'faces, hair, skin tone, age or outfits changing between frames',
  'morphing, warping, melting or flickering',
  'distorted hands, extra fingers, deformed faces or eyes',
  'random objects, animals or props that are not described',
  'sudden cuts, scene changes or camera jumps',
  'cartoonish or plastic CGI look unless the style asks for it'
];

export function emptyBible() {
  return { characters: [], style: {}, setting: '', voice: {}, negatives: [], updatedAt: null };
}

export async function loadBible(projectDir) {
  try {
    const b = JSON.parse(await fs.readFile(path.join(projectDir, FILE), 'utf8'));
    return { ...emptyBible(), ...b, characters: Array.isArray(b.characters) ? b.characters : [] };
  } catch {
    return emptyBible();
  }
}

export async function saveBible(projectDir, bible) {
  const out = { ...bible, updatedAt: new Date().toISOString() };
  await fs.writeFile(path.join(projectDir, FILE), JSON.stringify(out, null, 2), 'utf8');
  return out;
}

const CHAR_FIELDS = ['name', 'role', 'look', 'wardrobe', 'voice', 'refImage', 'notes'];

/** Merge a patch into the bible. Characters merge by name (case-insensitive); fields only overwrite when given. */
export async function updateBible(projectDir, patch = {}) {
  const bible = await loadBible(projectDir);
  if (Array.isArray(patch.characters)) {
    for (const c of patch.characters) {
      if (!c || !String(c.name || '').trim()) continue;
      const name = String(c.name).trim();
      const clean = Object.fromEntries(CHAR_FIELDS.filter((k) => c[k] !== undefined && c[k] !== '').map((k) => [k, String(c[k]).trim()]));
      const i = bible.characters.findIndex((x) => x.name.toLowerCase() === name.toLowerCase());
      if (c.remove) {
        if (i >= 0) bible.characters.splice(i, 1);
      } else if (i >= 0) {
        bible.characters[i] = { ...bible.characters[i], ...clean, name: bible.characters[i].name };
      } else {
        bible.characters.push({ ...clean, name });
      }
    }
  }
  if (patch.style && typeof patch.style === 'object') bible.style = { ...bible.style, ...patch.style };
  if (patch.voice && typeof patch.voice === 'object') bible.voice = { ...bible.voice, ...patch.voice };
  if (typeof patch.setting === 'string' && patch.setting.trim()) bible.setting = patch.setting.trim();
  if (Array.isArray(patch.negatives)) bible.negatives = [...new Set([...(bible.negatives || []), ...patch.negatives.map(String)])];
  return saveBible(projectDir, bible);
}

function pickCharacters(bible, names) {
  if (!Array.isArray(names)) return bible.characters.length <= 2 ? bible.characters : [];
  const missing = [];
  const found = names.map((n) => {
    const c = bible.characters.find((x) => x.name.toLowerCase() === String(n).toLowerCase());
    if (!c) missing.push(n);
    return c;
  }).filter(Boolean);
  return { found, missing };
}

function describeCharacter(c) {
  const bits = [c.look, c.wardrobe ? `Wearing ${c.wardrobe}` : ''].filter(Boolean).join('. ');
  return `- ${c.name}${c.role ? ` (${c.role})` : ''}: ${bits || 'as previously established'}.`;
}

/**
 * Build a detailed, deterministic Veo / Google Flow prompt from the bible + one shot.
 * shot = { characters:[names], scene, action, camera, dialogue:[{character,line,emotion,language}], audio, durationSec, mood, extra }
 */
export function buildFlowPrompt(bible, shot = {}) {
  const picked = pickCharacters(bible, shot.characters);
  const chars = Array.isArray(picked) ? picked : picked.found;
  const missing = Array.isArray(picked) ? [] : picked.missing;
  const st = bible.style || {};
  const lines = [];

  const styleBits = [
    st.look,
    st.lighting && `Lighting: ${st.lighting}`,
    st.palette && `Colour palette: ${st.palette}`,
    st.camera && `Camera and lens: ${st.camera}`,
    st.texture && `Texture: ${st.texture}`
  ].filter(Boolean);
  if (styleBits.length) lines.push(`STYLE: ${styleBits.join('. ')}.`);

  if (chars.length) {
    lines.push('CHARACTERS (identical in every shot: same face, age, skin tone, hair, body and outfit):');
    for (const c of chars) lines.push(describeCharacter(c));
    lines.push(`Only ${chars.map((c) => c.name).join(' and ')} appear${chars.length === 1 ? 's' : ''} in this shot.`);
  } else {
    lines.push('No people appear in this shot unless described in the action.');
  }

  const scene = shot.scene || bible.setting;
  if (scene) lines.push(`SCENE: ${scene}.`);
  if (shot.action) lines.push(`ACTION: ${shot.action}.`);
  lines.push(`CAMERA: ${shot.camera || 'steady medium shot, eye level'}. One continuous shot, no cuts.`);
  if (shot.mood) lines.push(`MOOD: ${shot.mood}.`);

  const dialogue = Array.isArray(shot.dialogue) ? shot.dialogue.filter((d) => d && d.line) : [];
  if (dialogue.length) {
    lines.push('DIALOGUE (natural lip-sync, exact words):');
    for (const d of dialogue) {
      const tone = d.emotion ? ` (${d.emotion})` : '';
      const lang = d.language ? ` in ${d.language}` : '';
      lines.push(`- ${d.character || chars[0]?.name || 'The speaker'}${tone} says${lang}: "${String(d.line).trim()}"`);
    }
  }

  lines.push(`AUDIO: ${shot.audio || 'natural ambient sound of the scene only; no background music'}.`);
  if (st.aspect) lines.push(`FORMAT: ${st.aspect}${shot.durationSec ? `, about ${shot.durationSec} seconds` : ''}.`);
  else if (shot.durationSec) lines.push(`LENGTH: about ${shot.durationSec} seconds.`);
  if (shot.extra) lines.push(String(shot.extra).trim());

  const negatives = [...DEFAULT_NEGATIVES, ...(bible.negatives || [])];
  lines.push(`AVOID: ${negatives.join('; ')}.`);

  const refImages = chars.map((c) => c.refImage).filter(Boolean);
  return { prompt: lines.join('\n'), characters: chars.map((c) => c.name), missingCharacters: missing, refImages };
}

/** Same idea for still images (ChatGPT / any image model). */
export function buildImagePrompt(bible, { subject = '', characters, composition = '', extra = '' } = {}) {
  const picked = pickCharacters(bible, characters);
  const chars = Array.isArray(picked) ? picked : picked.found;
  const st = bible.style || {};
  const parts = [];
  if (subject) parts.push(subject);
  for (const c of chars) parts.push(`${c.name}: ${[c.look, c.wardrobe && `wearing ${c.wardrobe}`].filter(Boolean).join(', ')}`);
  if (composition) parts.push(`Composition: ${composition}`);
  const styleBits = [st.look, st.lighting, st.palette, st.camera].filter(Boolean);
  if (styleBits.length) parts.push(`Style: ${styleBits.join(', ')}`);
  if (extra) parts.push(extra);
  parts.push('No text, no logos, no watermark, no extra people.');
  return parts.join('. ');
}

export function summarizeBible(bible) {
  if (!bible) return '';
  const out = [];
  if (bible.characters?.length) {
    out.push(`Characters: ${bible.characters.map((c) => `${c.name}${c.role ? ` (${c.role})` : ''}: ${[c.look, c.wardrobe].filter(Boolean).join('; ')}`.slice(0, 220)).join(' | ')}`);
  }
  const st = bible.style || {};
  const styleBits = [st.look, st.lighting, st.palette, st.camera, st.aspect].filter(Boolean);
  if (styleBits.length) out.push(`Style: ${styleBits.join('; ').slice(0, 300)}`);
  if (bible.setting) out.push(`Setting: ${bible.setting.slice(0, 200)}`);
  const v = bible.voice || {};
  if (v.speaker || v.mood || v.languageCode) out.push(`Voice: ${[v.engine, v.speaker, v.mood, v.languageCode, v.gender].filter(Boolean).join(', ')}`);
  return out.join('\n');
}
