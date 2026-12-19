import fs from 'node:fs/promises';
import path from 'node:path';
import { CREATIVE_TOOLS, executeCreativeTool } from './mcp/creative.mjs';
import { buildProjectContext, wrapRequest } from './context.mjs';

const READ_ONLY = new Set(['read_composition', 'list_assets', 'ffmpeg_probe', 'list_skills', 'use_skill', 'get_story_bible', 'analyze_audio', 'transcribe_audio', 'search_google', 'search_pinterest']);

export const DIRECT_PROVIDERS = {
  deepseek: {
    label: 'DeepSeek V3',
    baseUrl: 'https://api.deepseek.com/v1',
    models: { eco: 'deepseek-chat', balanced: 'deepseek-chat', pro: 'deepseek-reasoner' }
  },
  kimi: {
    label: 'Kimi K2 (Moonshot)',
    baseUrl: 'https://api.moonshot.ai/v1',
    models: { eco: 'kimi-k2-0711-preview', balanced: 'kimi-k2-0711-preview', pro: 'kimi-k2-0711-preview' }
  },
  glm: {
    label: 'Zhipu GLM',
    baseUrl: 'https://api.z.ai/api/paas/v4',
    models: { eco: 'glm-4.5-air', balanced: 'glm-4.5', pro: 'glm-4.6' }
  },
  openrouter: {
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    models: { eco: 'google/gemini-2.5-flash', balanced: 'anthropic/claude-sonnet-4', pro: 'anthropic/claude-opus-4' }
  }
};

const COMPOSITION_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'read_composition',
      description: 'Read current workspace/index.html.',
      parameters: { type: 'object', properties: {} }
    }
  },
  {
    type: 'function',
    function: {
      name: 'patch_composition',
      description: 'Fast targeted search-and-replace edit in workspace/index.html (saves tokens & time).',
      parameters: {
        type: 'object',
        properties: {
          find: { type: 'string', description: 'Exact existing text in workspace/index.html' },
          replace: { type: 'string', description: 'Replacement text' }
        },
        required: ['find', 'replace']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'write_composition',
      description: 'Write complete workspace/index.html when creating or redesigning a video layout.',
      parameters: {
        type: 'object',
        properties: { html: { type: 'string' } },
        required: ['html']
      }
    }
  }
];

const TOOLS = [
  ...COMPOSITION_TOOLS,
  ...CREATIVE_TOOLS.map((t) => ({
    type: 'function',
    function: {
      name: t.name,
      description: t.description,
      parameters: t.inputSchema
    }
  }))
];

export async function runDirectApi({
  provider,
  tier = 'eco',
  mode = 'auto',
  apiKey,
  message,
  history = [],
  projectDir,
  studioRoot,
  cdpUrl,
  signal,
  onEvent
}) {
  const preset = DIRECT_PROVIDERS[provider];
  if (!preset) throw new Error(`Unknown direct provider: ${provider}`);
  if (!apiKey) throw new Error(`Missing API key for ${preset.label}. Add it in Connections.`);

  const htmlPath = path.join(projectDir, 'workspace', 'index.html');
  const assetsDir = path.join(projectDir, 'workspace', 'assets');
  const [baseSysPrompt, lessonsText] = await Promise.all([
    fs.readFile(path.join(studioRoot, 'engine', 'system-prompt.txt'), 'utf8').catch(() => 'Video Director.'),
    fs.readFile(path.join(studioRoot, 'engine', 'lessons.md'), 'utf8').catch(() => '')
  ]);
  const sysPrompt = `${baseSysPrompt.trim()}\n\nDirect composition tools available: read_composition, patch_composition, write_composition (plus all MCP tools listed above).\n\n${lessonsText.trim()}`.trim();

  const context = await buildProjectContext(projectDir, { mode });
  const tools = mode === 'ask' ? TOOLS.filter((t) => READ_ONLY.has(t.function.name)) : TOOLS;
  const messages = [
    { role: 'system', content: sysPrompt },
    ...history.slice(-10).map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.text || '') })),
    { role: 'user', content: wrapRequest(context, message) }
  ];

  let compositionUpdated = false;
  let rendered = false;
  const toolsUsed = [];

  for (let step = 0; step < 16; step++) {
    if (signal?.aborted) {
      const stopMsg = 'Stopped.';
      onEvent?.({ type: 'final', text: stopMsg });
      return { reply: stopMsg, toolsUsed, compositionUpdated, rendered };
    }

    const res = await fetch(`${preset.baseUrl}/chat/completions`, {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: preset.models[tier] || preset.models.eco,
        messages,
        tools,
        temperature: 0.4
      })
    });

    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`${preset.label} API error (${res.status}): ${errBody.slice(0, 240)}`);
    }

    const data = await res.json();
    const msg = data.choices?.[0]?.message;
    if (!msg) break;

    if (!msg.tool_calls || msg.tool_calls.length === 0) {
      const reply = (msg.content || (compositionUpdated ? 'Updated the preview.' : 'Done.')).trim();
      onEvent?.({ type: 'final', text: reply });
      return { reply, toolsUsed, compositionUpdated, rendered };
    }

    messages.push(msg);

    for (const tc of msg.tool_calls) {
      if (signal?.aborted) break;
      const name = tc.function?.name || 'unknown';
      if (mode === 'ask' && !READ_ONLY.has(name)) {
        messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify({ ok: false, error: 'ASK-PERMISSION mode: read-only. Reply with the plan instead.' }) });
        continue;
      }
      toolsUsed.push(name);
      onEvent?.({ type: 'tool', name });

      let out;
      try {
        let args = {};
        if (tc.function?.arguments) {
          try {
            args = JSON.parse(tc.function.arguments);
          } catch (parseErr) {
            throw new Error(`Invalid JSON arguments for ${name}: ${parseErr.message}`);
          }
        }

        if (name === 'read_composition') {
          out = { html: await fs.readFile(htmlPath, 'utf8') };
        } else if (name === 'patch_composition') {
          const cur = await fs.readFile(htmlPath, 'utf8');
          const hits = args.find ? cur.split(args.find).length - 1 : 0;
          if (hits === 0) {
            out = { ok: false, error: 'Target text not found in workspace/index.html' };
          } else if (hits > 1) {
            out = { ok: false, error: `Target text occurs ${hits} times; include more surrounding text so it is unique.` };
          } else {
            await fs.writeFile(htmlPath, cur.replace(args.find, args.replace), 'utf8');
            compositionUpdated = true;
            out = { ok: true };
          }
        } else if (name === 'write_composition') {
          await fs.writeFile(htmlPath, String(args.html || ''), 'utf8');
          compositionUpdated = true;
          out = { ok: true };
        } else if (name === 'list_assets') {
          const base = await executeCreativeTool({ name, args, projectDir, studioRoot, cdpUrl });
          const cacheDir = path.join(assetsDir, '.cache');
          const cached = {};
          for (const f of base.assets || []) {
            const c = await fs.readFile(path.join(cacheDir, `${f}.json`), 'utf8').catch(() => null);
            if (c) cached[f] = JSON.parse(c);
          }
          out = { ...base, preAnalysis: cached };
        } else {
          out = await executeCreativeTool({ name, args, projectDir, studioRoot, cdpUrl });
          if (name === 'render_hyperframes' && out?.ok) rendered = true;
        }
      } catch (e) {
        out = { ok: false, error: e.message };
      }

      messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(out) });
    }
  }

  const fallbackReply = compositionUpdated
    ? 'Updated the preview.'
    : 'Done.';
  onEvent?.({ type: 'final', text: fallbackReply });
  return { reply: fallbackReply, toolsUsed, compositionUpdated, rendered };
}
