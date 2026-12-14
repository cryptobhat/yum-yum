import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { runGoogleFlow, runChatGptImage, runSarvamVo, runGnaniVo } from '../src/flowAutomation.js';

const execFileAsync = promisify(execFile);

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

const TOOLS = [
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
      description: 'Write complete workspace/index.html when creating a new video layout.',
      parameters: {
        type: 'object',
        properties: { html: { type: 'string' } },
        required: ['html']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'list_assets',
      description: 'List uploaded/generated files and cached media analysis in workspace/assets/.',
      parameters: { type: 'object', properties: {} }
    }
  },
  {
    type: 'function',
    function: {
      name: 'open_google_flow',
      description: 'Open Google Flow in Studio Chrome for talking-head or AI video generation.',
      parameters: {
        type: 'object',
        properties: { prompt: { type: 'string' } },
        required: ['prompt']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'open_chatgpt_image',
      description: 'Open ChatGPT in Studio Chrome to generate an image.',
      parameters: {
        type: 'object',
        properties: { prompt: { type: 'string' } },
        required: ['prompt']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'open_sarvam_vo',
      description: 'Open Sarvam AI in Studio Chrome for Indian voiceover.',
      parameters: {
        type: 'object',
        properties: { text: { type: 'string' } },
        required: ['text']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'open_gnani_vo',
      description: 'Open Gnani.ai in Studio Chrome for voiceover.',
      parameters: {
        type: 'object',
        properties: { text: { type: 'string' } },
        required: ['text']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'render_mp4',
      description: 'Render workspace/index.html to output/video.mp4.',
      parameters: { type: 'object', properties: {} }
    }
  }
];

export async function runDirectApi({
  provider,
  tier = 'eco',
  apiKey,
  message,
  history = [],
  projectDir,
  studioRoot,
  cdpUrl,
  onEvent
}) {
  const preset = DIRECT_PROVIDERS[provider];
  if (!preset) throw new Error(`Unknown direct provider: ${provider}`);
  if (!apiKey) throw new Error(`Missing API key for ${preset.label}. Add it in Connections.`);

  const htmlPath = path.join(projectDir, 'workspace', 'index.html');
  const assetsDir = path.join(projectDir, 'workspace', 'assets');
  const outputDir = path.join(projectDir, 'output');
  const sysPrompt = await fs.readFile(path.join(studioRoot, 'engine', 'system-prompt.txt'), 'utf8').catch(() => 'Video Director.');

  const messages = [
    { role: 'system', content: sysPrompt },
    ...history.slice(-8).map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.text })),
    { role: 'user', content: message }
  ];

  let compositionUpdated = false;
  let rendered = false;
  const toolsUsed = [];

  for (let step = 0; step < 6; step++) {
    const res = await fetch(`${preset.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: preset.models[tier] || preset.models.eco,
        messages,
        tools: TOOLS,
        temperature: 0.4
      })
    });

    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`${preset.label} API error (${res.status}): ${errBody.slice(0, 200)}`);
    }

    const data = await res.json();
    const msg = data.choices?.[0]?.message;
    if (!msg) break;

    if (!msg.tool_calls || msg.tool_calls.length === 0) {
      const reply = (msg.content || 'Done.').trim();
      onEvent?.({ type: 'delta', text: reply });
      return { reply, toolsUsed, compositionUpdated, rendered };
    }

    messages.push(msg);

    for (const tc of msg.tool_calls) {
      const name = tc.function.name;
      const args = JSON.parse(tc.function.arguments || '{}');
      toolsUsed.push(name);
      onEvent?.({ type: 'tool', name });

      let out;
      try {
        if (name === 'read_composition') {
          out = { html: await fs.readFile(htmlPath, 'utf8') };
        } else if (name === 'patch_composition') {
          const cur = await fs.readFile(htmlPath, 'utf8');
          if (!cur.includes(args.find)) {
            out = { ok: false, error: 'Target text not found' };
          } else {
            await fs.writeFile(htmlPath, cur.replace(args.find, args.replace), 'utf8');
            compositionUpdated = true;
            out = { ok: true };
          }
        } else if (name === 'write_composition') {
          await fs.writeFile(htmlPath, args.html, 'utf8');
          compositionUpdated = true;
          out = { ok: true };
        } else if (name === 'list_assets') {
          const files = (await fs.readdir(assetsDir).catch(() => [])).filter((f) => !f.startsWith('.'));
          const cacheDir = path.join(assetsDir, '.cache');
          const cached = {};
          for (const f of files) {
            const c = await fs.readFile(path.join(cacheDir, `${f}.json`), 'utf8').catch(() => null);
            if (c) cached[f] = JSON.parse(c);
          }
          out = { files, preAnalysis: cached };
        } else if (name === 'open_google_flow') {
          out = await runGoogleFlow({ prompt: args.prompt, assetsDir, cdpUrl });
        } else if (name === 'open_chatgpt_image') {
          out = await runChatGptImage({ prompt: args.prompt, cdpUrl });
        } else if (name === 'open_sarvam_vo') {
          out = await runSarvamVo({ text: args.text, cdpUrl });
        } else if (name === 'open_gnani_vo') {
          out = await runGnaniVo({ text: args.text, cdpUrl });
        } else if (name === 'render_mp4') {
          await fs.mkdir(outputDir, { recursive: true });
          const outPath = path.join(outputDir, 'video.mp4');
          const hfBin = path.join(studioRoot, 'node_modules', 'hyperframes', 'bin', 'hyperframes.mjs');
          await execFileAsync(process.execPath, [hfBin, 'render', path.join(projectDir, 'workspace'), '--output', outPath], {
            cwd: studioRoot,
            timeout: 180000
          });
          rendered = true;
          out = { ok: true, file: 'video.mp4' };
        } else {
          out = { error: `Unknown tool ${name}` };
        }
      } catch (e) {
        out = { error: e.message };
      }

      messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(out) });
    }
  }

  return { reply: 'Completed.', toolsUsed, compositionUpdated, rendered };
}
