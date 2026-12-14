import { GoogleGenAI, Type } from '@google/genai';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { runGoogleFlow, runChatGptImage } from './flowAutomation.js';

const execFileAsync = promisify(execFile);

const SYSTEM_INSTRUCTION = `You are Gemini Video Studio, an expert AI video editor powered by HyperFrames (HTML/CSS/JS rendered to MP4) and Chrome automation for Google Flow.

How this workspace works:
- The video composition lives in workspace/index.html.
- HyperFrames renders workspace/index.html frame-by-frame to MP4.
- Keep the root element with data-composition-id="main", data-start="0", data-duration="<seconds>", data-width="1920", data-height="1080" (or 1080x1920 for vertical/shorts), data-fps="30".
- Local assets (videos, images, audio, talking-head clips) live in workspace/assets/ and are referenced in HTML as ./assets/<filename>.
- Use clean, modern HTML, CSS animations, SVG, or inline JS so the video looks crisp and renders deterministically.

Tools you have:
1. read_composition: Read current workspace/index.html. Always read before editing if you don't know the current HTML.
2. update_composition: Write the full updated HTML to workspace/index.html.
3. list_assets: See what media files are in workspace/assets/.
4. open_google_flow: When the user asks for a talking head, AI avatar, or Veo/AI-generated video clip, use this tool to open Google Flow in their Chrome browser and fill in the prompt.
5. generate_image_in_chatgpt: When the user asks to generate an image, thumbnail, background, or illustration, use this tool to open ChatGPT web in their logged-in Chrome browser (reusing their existing ChatGPT subscription) and submit the image prompt.
6. render_video: Render workspace/index.html to an MP4 file using HyperFrames.

Be concise, creative, and execute edits directly without asking unnecessary questions.`;

const TOOLS = [
  {
    functionDeclarations: [
      {
        name: 'read_composition',
        description: 'Read the current HyperFrames HTML composition (workspace/index.html).',
        parameters: { type: Type.OBJECT, properties: {} }
      },
      {
        name: 'update_composition',
        description: 'Replace workspace/index.html with updated HyperFrames HTML/CSS/JS.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            html: { type: Type.STRING, description: 'Complete valid HTML document for workspace/index.html' }
          },
          required: ['html']
        }
      },
      {
        name: 'list_assets',
        description: 'List all uploaded or generated media files in workspace/assets/.',
        parameters: { type: Type.OBJECT, properties: {} }
      },
      {
        name: 'open_google_flow',
        description: 'Open Google Flow in the user Chrome browser via CDP and fill a prompt to generate a talking head or AI video clip.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            prompt: { type: Type.STRING, description: 'Detailed prompt for Google Flow talking head or AI video generation' }
          },
          required: ['prompt']
        }
      },
      {
        name: 'generate_image_in_chatgpt',
        description: 'Open ChatGPT web in the user logged-in Chrome browser via CDP and submit an image generation prompt using their existing ChatGPT subscription.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            prompt: { type: Type.STRING, description: 'Detailed image generation prompt for ChatGPT' }
          },
          required: ['prompt']
        }
      },
      {
        name: 'render_video',
        description: 'Render the current HyperFrames composition to an MP4 video file.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            filename: { type: Type.STRING, description: 'Optional output filename, e.g. video.mp4' }
          }
        }
      }
    ]
  }
];

export async function renderHyperframes({ projectRoot, filename = 'video.mp4' }) {
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  const outDir = path.join(projectRoot, 'output');
  await fs.mkdir(outDir, { recursive: true });
  const outPath = path.join(outDir, safeName);
  const inputPath = path.join(projectRoot, 'workspace', 'index.html');

  const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const { stdout, stderr } = await execFileAsync(
    npxCmd,
    ['hyperframes', 'render', inputPath, '--output', outPath],
    { cwd: projectRoot, timeout: 180000 }
  );
  return { ok: true, outputUrl: `/output/${safeName}`, outPath, stdout, stderr };
}

export async function runGeminiCommand({ message, history = [], config, projectRoot }) {
  const apiKey = config.apiKey || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not set. Click Settings (top right) to add your Gemini API key.');
  }

  const ai = new GoogleGenAI({ apiKey });
  const model = config.model || process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const workspaceHtmlPath = path.join(projectRoot, 'workspace', 'index.html');
  const assetsDir = path.join(projectRoot, 'workspace', 'assets');

  const contents = [
    ...history.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.text }]
    })),
    { role: 'user', parts: [{ text: message }] }
  ];

  const actions = [];
  let compositionUpdated = false;
  let renderedUrl = null;

  for (let turn = 0; turn < 6; turn++) {
    const response = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        tools: TOOLS
      }
    });

    const candidate = response.candidates?.[0];
    const parts = candidate?.content?.parts || [];
    const functionCalls = parts.filter((p) => p.functionCall);

    if (functionCalls.length === 0) {
      const replyText = parts.map((p) => p.text || '').join('').trim() || 'Done.';
      return { reply: replyText, actions, compositionUpdated, renderedUrl };
    }

    contents.push({ role: 'model', parts });
    const responseParts = [];

    for (const part of functionCalls) {
      const { name, args } = part.functionCall;
      let result;

      try {
        if (name === 'read_composition') {
          const html = await fs.readFile(workspaceHtmlPath, 'utf8');
          result = { html };
        } else if (name === 'update_composition') {
          await fs.writeFile(workspaceHtmlPath, args.html, 'utf8');
          compositionUpdated = true;
          result = { ok: true, bytes: args.html.length };
        } else if (name === 'list_assets') {
          await fs.mkdir(assetsDir, { recursive: true });
          const files = await fs.readdir(assetsDir);
          result = { files };
        } else if (name === 'open_google_flow') {
          result = await runGoogleFlow({
            prompt: args.prompt,
            assetsDir,
            cdpUrl: config.chromeCdpUrl
          });
        } else if (name === 'generate_image_in_chatgpt') {
          result = await runChatGptImage({
            prompt: args.prompt,
            cdpUrl: config.chromeCdpUrl
          });
        } else if (name === 'render_video') {
          result = await renderHyperframes({ projectRoot, filename: args?.filename || 'video.mp4' });
          renderedUrl = result.outputUrl;
        } else {
          result = { error: `Unknown tool: ${name}` };
        }
      } catch (err) {
        result = { error: err.message };
      }

      actions.push({ tool: name, args, ok: !result.error && result.ok !== false });
      responseParts.push({
        functionResponse: {
          name,
          response: { result }
        }
      });
    }

    contents.push({ role: 'user', parts: responseParts });
  }

  return {
    reply: 'Completed the requested tool steps.',
    actions,
    compositionUpdated,
    renderedUrl
  };
}
