import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const WEB_ROOT = path.resolve(import.meta.dirname, "..");
const require = createRequire(path.join(WEB_ROOT, "package.json"));
const { chromium } = require("playwright");

const OUT_DIR = path.join(WEB_ROOT, "assets", "brand", "youtube");
const FONT_PATH = path.join(WEB_ROOT, "public", "fonts", "digital-7.ttf");
const MONO_FONT_PATH = path.join(WEB_ROOT, "public", "fonts", "digital-7-mono.ttf");
const BG_PATH = path.join(WEB_ROOT, "public", "backgrounds", "hero-courtside.webp");

fs.mkdirSync(OUT_DIR, { recursive: true });

const fontB64 = fs.readFileSync(FONT_PATH).toString("base64");
const monoFontB64 = fs.readFileSync(MONO_FONT_PATH).toString("base64");
const bgB64 = fs.readFileSync(BG_PATH).toString("base64");

const localChrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const browser = await chromium.launch({
  ...(fs.existsSync(localChrome) ? { executablePath: localChrome } : {}),
  headless: true,
});

try {
  // 1. YouTube Banner (2048 x 1152, core content inside center 1235 x 338 safe area)
  const bannerPage = await browser.newPage({ viewport: { width: 2048, height: 1152 }, deviceScaleFactor: 1 });
  await bannerPage.setContent(`<!doctype html>
  <html>
  <head>
  <style>
    @font-face { font-family: 'Digital7'; src: url(data:font/ttf;base64,${fontB64}) format('truetype'); }
    @font-face { font-family: 'Digital7Mono'; src: url(data:font/ttf;base64,${monoFontB64}) format('truetype'); }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 2048px; height: 1152px; overflow: hidden; background: #07080d; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
    .canvas {
      position: relative;
      width: 2048px;
      height: 1152px;
      display: flex;
      align-items: center;
      justify-content: center;
      background-image: url(data:image/webp;base64,${bgB64});
      background-size: cover;
      background-position: center;
    }
    .scrim {
      position: absolute;
      inset: 0;
      background: radial-gradient(ellipse at center, rgba(7,8,13,0.72) 0%, rgba(7,8,13,0.88) 70%, rgba(7,8,13,0.96) 100%);
    }
    .safe {
      position: relative;
      z-index: 1;
      width: 1180px;
      height: 300px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      gap: 16px;
    }
    .brand {
      font-family: 'Digital7', monospace;
      font-size: 98px;
      line-height: 1;
      letter-spacing: 0.08em;
      color: #eef0f5;
    }
    .tagline {
      font-size: 26px;
      font-weight: 500;
      color: #c7ccd8;
      letter-spacing: -0.01em;
    }
    .meta {
      display: flex;
      align-items: center;
      gap: 14px;
      margin-top: 6px;
      padding: 8px 18px;
      border-radius: 999px;
      background: rgba(17, 20, 28, 0.78);
      border: 1px solid rgba(238, 240, 245, 0.16);
      font-size: 16px;
      color: #a3a9b8;
    }
    .domain {
      font-family: 'Digital7Mono', monospace;
      font-size: 19px;
      color: #eef0f5;
      letter-spacing: 0.04em;
    }
    .dot { color: rgba(238, 240, 245, 0.35); }
  </style>
  </head>
  <body>
    <div class="canvas">
      <div class="scrim"></div>
      <div class="safe">
        <div class="brand">SCORE:BOARD</div>
        <div class="tagline">Live scorekeeping, tournament brackets &amp; broadcast overlays</div>
        <div class="meta">
          <span class="domain">skorbrd.com</span>
          <span class="dot">•</span>
          <span>Tennis · Padel · Volleyball · Basketball · Football</span>
        </div>
      </div>
    </div>
  </body>
  </html>`);
  await bannerPage.evaluate(() => document.fonts.ready);
  await bannerPage.screenshot({ path: path.join(OUT_DIR, "youtube-banner-2048x1152.png") });
  await bannerPage.close();

  // 2. YouTube Watermark (150 x 150 transparent corners with dark S:B badge)
  const wmPage = await browser.newPage({ viewport: { width: 150, height: 150 }, deviceScaleFactor: 1 });
  await wmPage.setContent(`<!doctype html>
  <html>
  <head>
  <style>
    @font-face { font-family: 'Digital7'; src: url(data:font/ttf;base64,${fontB64}) format('truetype'); }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 150px; height: 150px; background: transparent; overflow: hidden; display: flex; align-items: center; justify-content: center; }
    .badge {
      width: 142px;
      height: 142px;
      border-radius: 30px;
      background: rgba(11, 13, 20, 0.88);
      border: 2px solid rgba(238, 240, 245, 0.28);
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .mark {
      font-family: 'Digital7', monospace;
      font-size: 74px;
      line-height: 1;
      letter-spacing: 0.03em;
      color: #eef0f5;
      transform: translateY(2px);
    }
  </style>
  </head>
  <body>
    <div class="badge"><div class="mark">S:B</div></div>
  </body>
  </html>`);
  await wmPage.evaluate(() => document.fonts.ready);
  await wmPage.screenshot({ path: path.join(OUT_DIR, "youtube-watermark-150x150.png"), omitBackground: true });
  await wmPage.close();

  console.log(`Generated YouTube assets in ${OUT_DIR}`);
} finally {
  await browser.close();
}
