import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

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

async function getMtime(filePath) {
  try {
    return (await fs.stat(filePath)).mtimeMs;
  } catch {
    return 0;
  }
}

export function streamAgentCli({
  engine = 'agy',
  tier = 'eco',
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
    const mcpConfigPath = path.join(studioRoot, 'engine', 'mcp', 'mcp-config.json');
    const sysPromptFile = path.join(studioRoot, 'engine', 'system-prompt.txt');
    const sysPromptText = await fs.readFile(sysPromptFile, 'utf8').catch(() => 'Video Director.');

    const beforeHtml = await getMtime(htmlPath);
    const beforeMp4 = await getMtime(outMp4Path);

    let cmd;
    let args;
    let useStdin = false;
    const extraEnv = {};

    const isClaudeBacked = engine === 'claude' || Boolean(PROVIDER_PRESETS[engine]);

    if (isClaudeBacked) {
      const preset = PROVIDER_PRESETS[engine];
      const modelMap = preset ? preset.models : { eco: 'haiku', balanced: 'sonnet', pro: 'opus' };
      const effortMap = { eco: 'low', balanced: 'medium', pro: 'high' };

      if (preset) {
        const apiKey = providerConfig[`${engine}ApiKey`] || process.env[`${engine.toUpperCase()}_API_KEY`] || '';
        if (!apiKey) {
          return reject(new Error(`Missing API key for ${preset.label}. Open Settings to add it.`));
        }
        extraEnv.ANTHROPIC_BASE_URL = providerConfig[`${engine}BaseUrl`] || preset.baseUrl;
        extraEnv.ANTHROPIC_AUTH_TOKEN = apiKey;
        extraEnv.ANTHROPIC_API_KEY = apiKey;
      }

      cmd = 'claude';
      args = [
        '-p',
        '--output-format',
        'stream-json',
        '--verbose',
        '--include-partial-messages',
        '--permission-mode',
        'bypassPermissions',
        '--mcp-config',
        mcpConfigPath,
        '--strict-mcp-config',
        '--disable-slash-commands',
        '--model',
        modelMap[tier] || modelMap.eco,
        '--effort',
        effortMap[tier] || 'low',
        '--max-turns',
        '8',
        '--append-system-prompt-file',
        sysPromptFile
      ];
      if (sessionId && engine === 'claude') args.push('--resume', sessionId);
      useStdin = true;
    } else if (engine === 'agy') {
      const effortMap = { eco: 'low', balanced: 'medium', pro: 'high' };
      cmd = 'agy';
      args = [
        '-p',
        `${sysPromptText.trim()}\n\nRequest: ${message}`,
        '--dangerously-skip-permissions',
        '--disable-slash-commands',
        '--effort',
        effortMap[tier] || 'low',
        '--output-format',
        'stream-json'
      ];
      if (sessionId) args.push('--resume', sessionId);
    } else if (engine === 'codex') {
      cmd = 'codex';
      args = ['exec', `${sysPromptText.trim()}\n\nRequest: ${message}`];
    } else {
      return reject(new Error(`Unsupported engine: ${engine}`));
    }

    const child = spawn(cmd, args, {
      cwd: projectDir,
      env: {
        ...process.env,
        STUDIO_PROJECT_DIR: projectDir,
        CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1',
        CLAUDE_CODE_DISABLE_CLAUDE_MDS: '1',
        ...extraEnv
      },
      shell: false
    });

    onSpawn?.(child);

    if (useStdin) child.stdin.write(message);
    child.stdin.end();

    let fullText = '';
    let newSessionId = sessionId;
    let lineBuf = '';
    const toolsUsed = [];
    let settled = false;

    const finish = async (err) => {
      if (settled) return;
      settled = true;
      if (err) return reject(err);
      const afterHtml = await getMtime(htmlPath);
      const afterMp4 = await getMtime(outMp4Path);
      resolve({
        reply: fullText.trim() || 'Done.',
        sessionId: newSessionId,
        toolsUsed,
        compositionUpdated: afterHtml > beforeHtml,
        rendered: afterMp4 > beforeMp4
      });
    };

    child.stdout.on('data', (chunk) => {
      const str = chunk.toString('utf8');
      if (isClaudeBacked || engine === 'agy') {
        lineBuf += str;
        const lines = lineBuf.split('\n');
        lineBuf = lines.pop() || '';
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const evt = JSON.parse(line);
            if (evt.session_id) newSessionId = evt.session_id;
            if (evt.step_update?.conversation_id) newSessionId = evt.step_update.conversation_id;

            // Claude / DeepSeek / Kimi / GLM stream-json
            if (evt.type === 'stream_event' && evt.event?.delta?.type === 'text_delta') {
              const delta = evt.event.delta.text || '';
              fullText += delta;
              onEvent?.({ type: 'delta', text: delta });
            } else if (evt.type === 'assistant' && Array.isArray(evt.message?.content)) {
              for (const block of evt.message.content) {
                if (block.type === 'tool_use') {
                  toolsUsed.push(block.name);
                  onEvent?.({ type: 'tool', name: block.name });
                }
              }
            } else if (evt.type === 'result' && evt.result && !fullText) {
              fullText = evt.result;
              onEvent?.({ type: 'delta', text: evt.result });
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
                if (!toolsUsed.includes(label)) {
                  toolsUsed.push(label);
                  onEvent?.({ type: 'tool', name: label });
                }
              }
            } else if (evt.event === 'result' && evt.result) {
              if (!fullText && evt.result.response) {
                fullText = evt.result.response;
                onEvent?.({ type: 'delta', text: evt.result.response });
              }
              child.kill();
            }
          } catch {
            // ignore non-JSON lines
          }
        }
      } else {
        fullText += str;
        onEvent?.({ type: 'delta', text: str });
      }
    });

    let errText = '';
    child.stderr.on('data', (chunk) => {
      errText += chunk.toString('utf8');
    });

    child.on('error', (err) => finish(err));

    child.on('close', (code, signal) => {
      if (signal === 'SIGTERM' || signal === 'SIGKILL' || code === null) {
        return finish(null);
      }
      if (code !== 0 && !fullText.trim()) {
        return finish(new Error(errText.trim() || `${engine} exited with code ${code}`));
      }
      finish(null);
    });
  });
}
