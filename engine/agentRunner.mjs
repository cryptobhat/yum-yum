import { spawn } from 'node:child_process';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildProjectContext, wrapRequest } from './context.mjs';

export const PROVIDER_PRESETS = {
  deepseek: {
    label: 'DeepSeek (Anthropic API)',
    baseUrl: 'https://api.deepseek.com/anthropic',
    models: { eco: 'deepseek-chat', balanced: 'deepseek-chat', pro: 'deepseek-reasoner' }
  },
  kimi: {
    label: 'Kimi K2 (Moonshot)',
    baseUrl: 'https://api.moonshot.ai/anthropic',
    models: { eco: 'kimi-k2-0711-preview', balanced: 'kimi-k2-0711-preview', pro: 'kimi-k2-0711-preview' }
  },
  glm: {
    label: 'Zhipu GLM (Z.AI)',
    baseUrl: 'https://api.z.ai/api/anthropic',
    models: { eco: 'glm-4.5-air', balanced: 'glm-4.5', pro: 'glm-4.6' }
  }
};

// Tools the agent may use in ASK-PERMISSION mode (look, don't touch)
const READ_ONLY_TOOLS = [
  'Read', 'Glob', 'Grep', 'LS',
  'mcp__creative-studio__list_assets',
  'mcp__creative-studio__ffmpeg_probe',
  'mcp__creative-studio__list_skills',
  'mcp__creative-studio__use_skill',
  'mcp__creative-studio__get_story_bible',
  'mcp__creative-studio__analyze_audio',
  'mcp__creative-studio__transcribe_audio',
  'mcp__creative-studio__search_google',
  'mcp__creative-studio__search_pinterest'
];
// Slow general-purpose tools that only add turns in a video job
const DISALLOWED_TOOLS = ['Task', 'TodoWrite', 'NotebookEdit'];

async function getMtime(filePath) {
  try {
    return (await fs.stat(filePath)).mtimeMs;
  } catch {
    return 0;
  }
}

/** Generate the MCP config from the real install location (no hardcoded user paths). */
export async function writeRuntimeMcpConfig(studioRoot) {
  const servers = {
    'creative-studio': {
      command: process.execPath,
      args: [path.join(studioRoot, 'engine', 'mcp', 'creative.mjs')],
      env: { CHROME_CDP_URL: process.env.CHROME_CDP_URL || 'http://127.0.0.1:9222' }
    }
  };
  const deskdive = process.env.DESKDIVE_PATH || path.join(os.homedir(), 'tools', 'deskdive', 'deskdive.exe');
  if (fsSync.existsSync(deskdive)) servers.deskdive = { command: deskdive, args: ['mcp'] };
  const out = path.join(studioRoot, 'engine', '.runtime-mcp-config.json');
  await fs.writeFile(out, JSON.stringify({ mcpServers: servers }, null, 2), 'utf8');
  return out;
}

export function streamAgentCli({
  engine = 'claude',
  tier = 'eco',
  mode = 'auto',
  message,
  projectDir,
  studioRoot,
  sessionId = null,
  providerConfig = {},
  onEvent,
  onSpawn
}) {
  return new Promise(async (resolve, reject) => {
    const htmlPath = path.join(projectDir, 'workspace', 'index.html');
    const outMp4Path = path.join(projectDir, 'output', 'video.mp4');
    const sysPromptFile = path.join(studioRoot, 'engine', 'system-prompt.txt');
    const lessonsFile = path.join(studioRoot, 'engine', 'lessons.md');
    const runtimePromptFile = path.join(studioRoot, 'engine', '.runtime-system-prompt.txt');

    const [basePrompt, lessonsText, context, mcpConfigPath] = await Promise.all([
      fs.readFile(sysPromptFile, 'utf8').catch(() => 'Video Director.'),
      fs.readFile(lessonsFile, 'utf8').catch(() => ''),
      buildProjectContext(projectDir, { mode }),
      writeRuntimeMcpConfig(studioRoot)
    ]);
    const sysPromptText = `${basePrompt.trim()}\n\n${lessonsText.trim()}`.trim();
    await fs.writeFile(runtimePromptFile, sysPromptText + '\n', 'utf8').catch(() => {});
    const request = wrapRequest(context, message);

    const beforeHtml = await getMtime(htmlPath);
    const beforeMp4 = await getMtime(outMp4Path);

    let cmd;
    let args;
    let stdinPayload = null;
    const extraEnv = {
      ...(providerConfig.chromeCdpUrl ? { CHROME_CDP_URL: providerConfig.chromeCdpUrl } : {}),
      ...(providerConfig.sarvamApiKey ? { SARVAM_API_KEY: providerConfig.sarvamApiKey } : {}),
      ...(providerConfig.metaAdLibraryToken ? { META_AD_LIBRARY_TOKEN: providerConfig.metaAdLibraryToken } : {}),
      ...(providerConfig.falApiKey ? { FAL_API_KEY: providerConfig.falApiKey } : {}),
      ...(providerConfig.elevenlabsApiKey ? { ELEVENLABS_API_KEY: providerConfig.elevenlabsApiKey } : {})
    };

    const isClaudeBacked = engine === 'claude' || Boolean(PROVIDER_PRESETS[engine]);
    const effortMap = { eco: 'low', balanced: 'medium', pro: 'high' };

    if (isClaudeBacked) {
      const preset = PROVIDER_PRESETS[engine];
      const modelMap = preset ? preset.models : { eco: 'haiku', balanced: 'sonnet', pro: 'opus' };

      if (preset) {
        const apiKey = providerConfig[`${engine}ApiKey`] || process.env[`${engine.toUpperCase()}_API_KEY`] || '';
        if (!apiKey) {
          return reject(new Error(`Missing API key for ${preset.label}. Open Connections to add it.`));
        }
        extraEnv.ANTHROPIC_BASE_URL = providerConfig[`${engine}BaseUrl`] || preset.baseUrl;
        extraEnv.ANTHROPIC_AUTH_TOKEN = apiKey;
        extraEnv.ANTHROPIC_API_KEY = apiKey;
      }

      cmd = 'claude';
      args = [
        '-p',
        '--output-format', 'stream-json',
        '--verbose',
        '--include-partial-messages',
        '--mcp-config', mcpConfigPath,
        '--strict-mcp-config',
        '--disable-slash-commands',
        '--model', modelMap[tier] || modelMap.eco,
        '--effort', effortMap[tier] || 'low',
        '--max-turns', mode === 'ask' ? '8' : '30',
        '--append-system-prompt-file', runtimePromptFile,
        '--disallowedTools', ...DISALLOWED_TOOLS
      ];
      if (mode === 'ask') {
        // Enforced, not just asked: in print mode anything outside this list is denied
        args.push('--permission-mode', 'default', '--allowedTools', ...READ_ONLY_TOOLS);
      } else {
        args.push('--permission-mode', 'bypassPermissions');
      }
      if (sessionId && engine === 'claude') args.push('--resume', sessionId);
      stdinPayload = request;
    } else if (engine === 'agy') {
      cmd = 'agy';
      const promptBody = sessionId
        ? `${lessonsText.trim() ? `[Active Learned Rules]\n${lessonsText.trim()}\n\n` : ''}${request}`
        : `${sysPromptText.trim()}\n\n${request}`;
      args = ['-p', promptBody, '--disable-slash-commands', '--effort', effortMap[tier] || 'low', '--output-format', 'stream-json'];
      if (mode !== 'ask') args.push('--dangerously-skip-permissions');
      if (sessionId) args.push('--resume', sessionId);
    } else if (engine === 'codex' || engine === 'opencode' || engine === 'kilo') {
      // These are .cmd shims on Windows and need a shell. Never put user text on a shell command line:
      // write the full request to a file and pass only a fixed instruction.
      const reqFile = path.join(projectDir, '.yumyum-request.md');
      await fs.writeFile(reqFile, `${sysPromptText.trim()}\n\n${request}\n`, 'utf8');
      const instruction = '"Read the file .yumyum-request.md in the current folder and carry out exactly what it says."';
      cmd = engine;
      args = engine === 'codex' ? ['exec', instruction] : ['run', instruction];
    } else {
      return reject(new Error(`Unsupported engine: ${engine}`));
    }

    const useShell = process.platform === 'win32' && (engine === 'opencode' || engine === 'kilo' || engine === 'codex');

    const child = spawn(cmd, args, {
      cwd: projectDir,
      env: {
        ...process.env,
        STUDIO_PROJECT_DIR: projectDir,
        CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1',
        CLAUDE_CODE_DISABLE_CLAUDE_MDS: '1',
        ...extraEnv
      },
      shell: useShell,
      windowsHide: true
    });

    onSpawn?.(child);

    if (stdinPayload !== null) child.stdin.write(stdinPayload);
    child.stdin.end();

    let fullText = '';
    let newSessionId = sessionId;
    let lineBuf = '';
    let errText = '';
    const toolsUsed = [];
    const seenToolIds = new Set();
    let settled = false;

    // Text the model writes between tool calls is narration ("Let me check..."). Drop it:
    // when a tool starts, clear the reply so only the final answer is shown and saved.
    const onToolStart = (id, toolName) => {
      if (id && seenToolIds.has(id)) return;
      if (id) seenToolIds.add(id);
      toolsUsed.push(toolName);
      if (fullText) {
        fullText = '';
        onEvent?.({ type: 'reset' });
      }
      onEvent?.({ type: 'tool', name: toolName });
    };

    const finish = async (err) => {
      if (settled) return;
      settled = true;
      if (err) return reject(err);
      const afterHtml = await getMtime(htmlPath);
      const afterMp4 = await getMtime(outMp4Path);
      const errTail = errText.trim().split('\n').slice(-3).join(' ').slice(0, 300);
      const finalReply = fullText.trim() || (afterHtml > beforeHtml ? 'Updated the preview.' : errTail || `${engine} returned no output.`);
      onEvent?.({ type: 'final', text: finalReply });
      resolve({
        reply: finalReply,
        sessionId: newSessionId,
        toolsUsed,
        compositionUpdated: afterHtml > beforeHtml,
        rendered: afterMp4 > beforeMp4
      });
    };

    const handleLine = (line) => {
      if (!line.trim()) return;
      let evt;
      try { evt = JSON.parse(line); } catch { return; }
      if (evt.session_id) newSessionId = evt.session_id;
      if (evt.step_update?.conversation_id) newSessionId = evt.step_update.conversation_id;

      // Claude / DeepSeek / Kimi / GLM stream-json
      if (evt.type === 'stream_event') {
        const e = evt.event || {};
        if (e.type === 'content_block_start' && e.content_block?.type === 'tool_use') {
          onToolStart(e.content_block.id, e.content_block.name);
        } else if (e.delta?.type === 'text_delta') {
          const delta = e.delta.text || '';
          fullText += delta;
          onEvent?.({ type: 'delta', text: delta });
        }
      } else if (evt.type === 'assistant' && Array.isArray(evt.message?.content)) {
        for (const block of evt.message.content) {
          if (block.type === 'tool_use') onToolStart(block.id, block.name);
        }
      } else if (evt.type === 'result' && typeof evt.result === 'string' && evt.result.trim()) {
        fullText = evt.result; // last assistant message = the real answer
      }

      // Antigravity (agy) stream-json
      if (evt.event === 'step_update' && evt.step_update) {
        const su = evt.step_update;
        if (su.text_delta) {
          fullText += su.text_delta;
          onEvent?.({ type: 'delta', text: su.text_delta });
        }
        if (su.step_type && su.step_type !== 'user_input' && su.step_type !== 'agent_response' && su.state === 'ACTIVE') {
          const label = su.tool_name || su.step_type;
          onToolStart(su.step_id || `${label}-${toolsUsed.length}`, label);
        }
      } else if (evt.event === 'result' && evt.result) {
        const respText = evt.result.response || evt.result.text || '';
        if (respText) fullText = respText;
        setTimeout(() => { try { child.kill(); } catch {} }, 150);
      }
    };

    const streaming = isClaudeBacked || engine === 'agy';
    child.stdout.on('data', (chunk) => {
      const str = chunk.toString('utf8');
      if (streaming) {
        lineBuf += str;
        const lines = lineBuf.split('\n');
        lineBuf = lines.pop() || '';
        for (const line of lines) handleLine(line);
      } else {
        fullText += str;
        onEvent?.({ type: 'delta', text: str });
      }
    });

    child.stderr.on('data', (chunk) => {
      errText += chunk.toString('utf8');
      if (errText.length > 20000) errText = errText.slice(-10000);
    });

    child.on('error', (err) => finish(err));

    child.on('close', (code, signal) => {
      if (lineBuf.trim() && streaming) {
        handleLine(lineBuf);
        lineBuf = '';
      }
      if (signal === 'SIGTERM' || signal === 'SIGKILL' || code === null) return finish(null);
      if (code !== 0 && !fullText.trim()) {
        return finish(new Error(errText.trim().slice(-600) || `${engine} exited with code ${code}`));
      }
      finish(null);
    });
  });
}
