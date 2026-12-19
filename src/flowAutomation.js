import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CDP_URL = process.env.CHROME_CDP_URL || 'http://127.0.0.1:9222';
const DEFAULT_FLOW_URL = process.env.GOOGLE_FLOW_URL || 'https://labs.google/fx/tools/flow';
const DEFAULT_CHATGPT_URL = process.env.CHATGPT_URL || 'https://chatgpt.com/';
const DEFAULT_GEMINI_WEB_URL = process.env.GEMINI_WEB_URL || 'https://gemini.google.com/app';
const DEFAULT_SARVAM_URL = process.env.SARVAM_URL || 'https://dashboard.sarvam.ai/';
const DEFAULT_GNANI_URL = process.env.GNANI_URL || 'https://www.gnani.ai/';
const STUDIO_CHROME_PROFILE = path.resolve(__dirname, '..', '.chrome-profile');

export async function checkChromeCdp(cdpUrl = DEFAULT_CDP_URL) {
  try {
    const res = await fetch(`${cdpUrl}/json/version`, { signal: AbortSignal.timeout(1500) });
    if (!res.ok) return { connected: false, cdpUrl };
    const info = await res.json();
    return { connected: true, cdpUrl, browser: info.Browser };
  } catch {
    return { connected: false, cdpUrl };
  }
}

const BROWSER_CANDIDATES = [
  'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
];

export function launchChromeDebug(startUrl = DEFAULT_FLOW_URL) {
  const exe = BROWSER_CANDIDATES.find((p) => {
    try { return fsSync.existsSync(p); } catch { return false; }
  });
  if (exe) {
    try { fsSync.mkdirSync(STUDIO_CHROME_PROFILE, { recursive: true }); } catch {}
    const child = spawn(exe, ['--remote-debugging-port=9222', `--user-data-dir=${STUDIO_CHROME_PROFILE}`, startUrl], {
      detached: true,
      stdio: 'ignore'
    });
    child.unref();
    return { launched: true, browser: exe, url: startUrl };
  }
  const child = spawn('cmd.exe', ['/c', 'start', '', startUrl], { detached: true, stdio: 'ignore' });
  child.unref();
  return { launched: true, url: startUrl };
}

/**
 * Ensures Studio Chrome is running on port 9222 (auto-launches with its own persistent profile
 * so the user NEVER has to close their normal Chrome browser).
 */
export async function ensureChromeCdp(cdpUrl = DEFAULT_CDP_URL, startUrl = DEFAULT_FLOW_URL) {
  let status = await checkChromeCdp(cdpUrl);
  if (status.connected) return status;

  launchChromeDebug(startUrl);
  for (let i = 0; i < 16; i++) {
    await new Promise((r) => setTimeout(r, 500));
    status = await checkChromeCdp(cdpUrl);
    if (status.connected) return status;
  }
  return status;
}

/**
 * Autonomous Google Flow Agent:
 * 1. Connects to Studio Chrome via CDP (auto-launches if needed)
 * 2. Opens Google Flow, clicks "New project" if on dashboard
 * 3. Fills the talking-head / green-screen / Veo prompt
 * 4. Automatically clicks Generate / Submit
 * 5. Watches for the generated <video> and auto-downloads it into workspace/assets/
 */
export async function runGoogleFlow({ prompt, assetsDir, cdpUrl = DEFAULT_CDP_URL, flowUrl = DEFAULT_FLOW_URL, referenceImages = [] }) {
  const status = await ensureChromeCdp(cdpUrl, flowUrl);
  if (!status.connected) {
    return {
      ok: false,
      needsChromeDebug: true,
      message: `Could not connect to Studio Chrome at ${cdpUrl}. Click "Connect Chrome" once.`
    };
  }

  let browser;
  try {
    browser = await chromium.connectOverCDP(cdpUrl);
    const context = browser.contexts()[0] || (await browser.newContext());

    let page = context.pages().find((p) => p.url().includes('labs.google') && p.url().includes('flow'));
    if (!page) {
      page = await context.newPage();
      await page.goto(flowUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    } else {
      await page.bringToFront();
    }

    await page.waitForTimeout(2000);

    const currentUrl = page.url();
    if (currentUrl.includes('accounts.google.com')) {
      return {
        ok: false,
        needsLogin: true,
        url: currentUrl,
        message: 'Google Flow opened in Studio Chrome — sign in once in that tab and retry.'
      };
    }

    // Click "New project" / "Create with Flow" if on landing/dashboard page
    for (const btnText of ['New project', 'Create with Flow', 'Get started']) {
      const btn = page.getByRole('button', { name: new RegExp(btnText, 'i') }).first();
      if (await btn.isVisible().catch(() => false)) {
        await btn.click().catch(() => {});
        await page.waitForTimeout(1500);
        break;
      }
    }

    // Count existing videos before generating
    const beforeVideos = await page.locator('video[src]').count().catch(() => 0);

    let promptFilled = false;
    let submitted = false;
    // Character reference images (ingredients) keep faces consistent across shots — best effort,
    // Flow's UI changes often, so failure here never blocks generation.
    let referencesAttached = 0;
    if (referenceImages.length) {
      try {
        for (const label of ['Ingredients', 'Add ingredient', 'Add image', 'Upload']) {
          const b = page.getByRole('button', { name: new RegExp(label, 'i') }).first();
          if (await b.isVisible().catch(() => false)) { await b.click().catch(() => {}); await page.waitForTimeout(600); break; }
        }
        const input = page.locator('input[type="file"]').first();
        if (await input.count()) {
          await input.setInputFiles(referenceImages.slice(0, 3));
          referencesAttached = Math.min(3, referenceImages.length);
          await page.waitForTimeout(2500);
        }
      } catch {}
    }
    if (prompt && prompt.trim()) {
      const selectors = [
        'textarea[placeholder*="prompt" i]',
        'textarea[placeholder*="describe" i]',
        'textarea[placeholder*="type" i]',
        'textarea',
        '[contenteditable="true"][role="textbox"]',
        '[contenteditable="true"]'
      ];

      for (const sel of selectors) {
        const el = page.locator(sel).first();
        if (await el.isVisible().catch(() => false)) {
          await el.click();
          await el.fill(prompt.trim()).catch(async () => {
            await page.keyboard.insertText(prompt.trim());
          });
          promptFilled = true;
          break;
        }
      }

      if (promptFilled) {
        await page.waitForTimeout(400);
        // Try clicking Generate / Create / Send arrow button
        const genSelectors = [
          'button[aria-label*="generate" i]',
          'button[aria-label*="create" i]',
          'button[aria-label*="send" i]',
          'button:has-text("Generate")',
          'button:has-text("Create")'
        ];
        for (const gsel of genSelectors) {
          const gbtn = page.locator(gsel).first();
          if (await gbtn.isVisible().catch(() => false) && await gbtn.isEnabled().catch(() => false)) {
            await gbtn.click().catch(() => {});
            submitted = true;
            break;
          }
        }
        if (!submitted) {
          await page.keyboard.press('Enter').catch(() => {});
          submitted = true;
        }
      }
    }

    await fs.mkdir(assetsDir, { recursive: true });

    // Watch for a newly generated video element (Veo usually needs 1-4 min) and auto-save it to workspace/assets/
    let savedFile = null;
    if (submitted) {
      const deadline = Date.now() + Number(process.env.FLOW_WAIT_MS || 300000);
      while (Date.now() < deadline) {
        await page.waitForTimeout(3000);
        const count = await page.locator('video[src]').count().catch(() => 0);
        if (count > beforeVideos) {
          const src = await page.locator('video[src]').last().getAttribute('src').catch(() => null);
          if (src && (src.startsWith('http') || src.startsWith('blob:'))) {
            const fname = `flow_${Date.now().toString(36).slice(-4)}.mp4`;
            const outPath = path.join(assetsDir, fname);
            try {
              const base64 = await page.evaluate(async (videoUrl) => {
                const r = await fetch(videoUrl);
                const b = await r.blob();
                return await new Promise((res) => {
                  const fr = new FileReader();
                  fr.onloadend = () => res(String(fr.result).split(',')[1]);
                  fr.readAsDataURL(b);
                });
              }, src);
              if (base64) {
                await fs.writeFile(outPath, Buffer.from(base64, 'base64'));
                savedFile = `./assets/${fname}`;
                break;
              }
            } catch {}
          }
        }
      }
    }

    if (savedFile) {
      return {
        ok: true,
        url: page.url(),
        savedFile,
        referencesAttached,
        message: `Generated and automatically saved Google Flow video to ${savedFile}!`
      };
    }

    return {
      ok: true,
      url: page.url(),
      promptFilled,
      submitted,
      referencesAttached,
      message: submitted
        ? 'Submitted to Google Flow; it is still rendering. Check again shortly or drop the clip into Files.'
        : `Opened Google Flow in Studio Chrome (${page.url()}). Paste your prompt if needed: "${prompt || ''}"`
    };
  } catch (err) {
    return {
      ok: false,
      message: `Failed to automate Chrome via CDP: ${err.message}`
    };
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
}

/**
 * Connects to the user's existing logged-in Chrome via CDP, opens ChatGPT web,
 * and submits an image generation prompt using their existing ChatGPT subscription.
 */
export async function runChatGptImage({ prompt, cdpUrl = DEFAULT_CDP_URL, chatgptUrl = DEFAULT_CHATGPT_URL }) {
  const status = await ensureChromeCdp(cdpUrl, chatgptUrl);
  if (!status.connected) {
    return {
      ok: false,
      needsChromeDebug: true,
      message: `Could not connect to Studio Chrome at ${cdpUrl}. Try clicking "Connect Chrome" once.`
    };
  }

  let browser;
  try {
    browser = await chromium.connectOverCDP(cdpUrl);
    const context = browser.contexts()[0] || (await browser.newContext());

    let page = context.pages().find((p) => p.url().includes('chatgpt.com'));
    if (!page) {
      page = await context.newPage();
      await page.goto(chatgptUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    } else {
      await page.bringToFront();
    }

    await page.waitForTimeout(1500);

    const currentUrl = page.url();
    if (currentUrl.includes('auth.openai.com') || currentUrl.includes('login')) {
      return {
        ok: false,
        needsLogin: true,
        url: currentUrl,
        message: 'ChatGPT opened in Chrome, but you need to sign in to your ChatGPT account in that tab first.'
      };
    }

    const fullPrompt = prompt && prompt.trim()
      ? (prompt.toLowerCase().includes('image') ? prompt.trim() : `Generate an image: ${prompt.trim()}`)
      : '';

    let submitted = false;
    if (fullPrompt) {
      const selectors = [
        '#prompt-textarea',
        'div[contenteditable="true"][id="prompt-textarea"]',
        'textarea[placeholder*="Ask" i]',
        'div[contenteditable="true"]'
      ];

      for (const sel of selectors) {
        const el = page.locator(sel).first();
        if (await el.isVisible().catch(() => false)) {
          await el.click();
          await el.fill(fullPrompt).catch(async () => {
            await page.keyboard.insertText(fullPrompt);
          });
          await page.waitForTimeout(300);
          await page.keyboard.press('Enter');
          submitted = true;
          break;
        }
      }
    }

    return {
      ok: true,
      url: page.url(),
      submitted,
      message: submitted
        ? `Sent image prompt to ChatGPT in Chrome: "${fullPrompt}". Once generated, save the image and click "+ Add Media" in Studio to add it to your video.`
        : `Opened ChatGPT in Chrome (${page.url()}). If prompted, complete login/verification, then paste: "${fullPrompt}"`
    };
  } catch (err) {
    return {
      ok: false,
      message: `Failed to automate ChatGPT in Chrome via CDP: ${err.message}`
    };
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
}

/**
 * Uses the user's existing Gemini web subscription (gemini.google.com/app) in Chrome via CDP
 * to edit workspace/index.html without needing any Gemini API key.
 */
export async function runGeminiWebEdit({
  message,
  currentHtml,
  assets = [],
  cdpUrl = DEFAULT_CDP_URL,
  geminiUrl = DEFAULT_GEMINI_WEB_URL
}) {
  const status = await ensureChromeCdp(cdpUrl, geminiUrl);
  if (!status.connected) {
    return {
      ok: false,
      needsChromeDebug: true,
      message: `Could not connect to Studio Chrome at ${cdpUrl}. Try clicking "Connect Chrome" once.`
    };
  }

  let browser;
  try {
    browser = await chromium.connectOverCDP(cdpUrl);
    const context = browser.contexts()[0] || (await browser.newContext());

    let page = context.pages().find((p) => p.url().includes('gemini.google.com'));
    if (!page) {
      page = await context.newPage();
      await page.goto(geminiUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    } else {
      await page.bringToFront();
    }

    await page.waitForTimeout(1500);

    if (page.url().includes('accounts.google.com')) {
      return {
        ok: false,
        needsLogin: true,
        message: 'Gemini opened in Chrome, but you need to sign in to your Google account in that tab first.'
      };
    }

    const promptText = [
      'You are editing a HyperFrames HTML video composition (workspace/index.html).',
      'Keep data-composition-id="main", data-start="0", data-duration, data-width, data-height, data-fps on #root.',
      assets.length ? `Available local media files in ./assets/: ${assets.join(', ')}` : 'No local media assets uploaded yet.',
      `User edit request: ${message}`,
      'Return ONLY the complete updated HTML inside a single ```html ... ``` code block.',
      '',
      'Current HTML:',
      '```html',
      currentHtml,
      '```'
    ].join('\n');

    const inputSelectors = [
      'div.ql-editor[contenteditable="true"]',
      'rich-textarea div[contenteditable="true"]',
      'div[contenteditable="true"][role="textbox"]',
      'textarea'
    ];

    let inputEl = null;
    for (const sel of inputSelectors) {
      const candidate = page.locator(sel).first();
      if (await candidate.isVisible().catch(() => false)) {
        inputEl = candidate;
        break;
      }
    }

    if (!inputEl) {
      return {
        ok: false,
        message: 'Could not find the Gemini prompt box in Chrome. Make sure gemini.google.com/app is loaded and signed in.'
      };
    }

    // Count existing code blocks before sending
    const beforeCount = await page.locator('pre code').count().catch(() => 0);

    await inputEl.click();
    await page.keyboard.insertText(promptText);
    await page.waitForTimeout(400);
    await page.keyboard.press('Enter');

    // Wait for Gemini to produce a new code block and finish streaming (up to 60s)
    let latestHtml = '';
    let stableTicks = 0;
    const deadline = Date.now() + 60000;

    while (Date.now() < deadline) {
      await page.waitForTimeout(1500);
      const count = await page.locator('pre code').count().catch(() => 0);
      if (count > beforeCount) {
        const text = (await page.locator('pre code').last().innerText().catch(() => '')).trim();
        if (text && text === latestHtml && text.includes('</html>')) {
          stableTicks++;
          if (stableTicks >= 2) break;
        } else {
          latestHtml = text;
          stableTicks = 0;
        }
      }
    }

    if (latestHtml && (latestHtml.includes('<html') || latestHtml.includes('<!DOCTYPE'))) {
      return {
        ok: true,
        html: latestHtml,
        reply: 'Updated your video composition using your Gemini Web subscription in Chrome!'
      };
    }

    return {
      ok: false,
      message: 'Sent your edit to Gemini in Chrome, but could not auto-extract the HTML block yet. Check the Gemini tab in Chrome.'
    };
  } catch (err) {
    return {
      ok: false,
      message: `Failed to automate Gemini Web in Chrome via CDP: ${err.message}`
    };
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
}

async function openWebVoTool({ name, url, urlMatch, text, cdpUrl = DEFAULT_CDP_URL }) {
  const status = await ensureChromeCdp(cdpUrl, url);
  if (!status.connected) {
    return { ok: false, message: `Could not connect to Studio Chrome at ${cdpUrl}.` };
  }

  let browser;
  try {
    browser = await chromium.connectOverCDP(cdpUrl);
    const context = browser.contexts()[0] || (await browser.newContext());
    let page = context.pages().find((p) => p.url().includes(urlMatch));
    if (!page) {
      page = await context.newPage();
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    } else {
      await page.bringToFront();
    }

    await page.waitForTimeout(1500);

    let filled = false;
    if (text && text.trim()) {
      const selectors = [
        'textarea[placeholder*="text" i]',
        'textarea[placeholder*="speak" i]',
        'textarea[placeholder*="enter" i]',
        'textarea',
        '[contenteditable="true"]'
      ];
      for (const sel of selectors) {
        const el = page.locator(sel).first();
        if (await el.isVisible().catch(() => false)) {
          await el.click();
          await el.fill(text.trim()).catch(async () => {
            await page.keyboard.insertText(text.trim());
          });
          filled = true;
          break;
        }
      }
    }

    return {
      ok: true,
      url: page.url(),
      filled,
      message: filled
        ? `Opened ${name} in Studio Chrome and filled your voiceover script. Generate & download the audio, then drop it into Files.`
        : `Opened ${name} in Studio Chrome (${page.url()}). Sign in if needed, paste your script, and drop the downloaded audio into Files.`
    };
  } catch (err) {
    return { ok: false, message: `Failed to open ${name} in Studio Chrome: ${err.message}` };
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}

export function runSarvamVo({ text = '', cdpUrl = DEFAULT_CDP_URL } = {}) {
  return openWebVoTool({
    name: 'Sarvam AI (Bulbul VO)',
    url: DEFAULT_SARVAM_URL,
    urlMatch: 'sarvam.ai',
    text,
    cdpUrl
  });
}

export function runGnaniVo({ text = '', cdpUrl = DEFAULT_CDP_URL } = {}) {
  return openWebVoTool({
    name: 'Gnani.ai (Vachana VO)',
    url: DEFAULT_GNANI_URL,
    urlMatch: 'gnani.ai',
    text,
    cdpUrl
  });
}
