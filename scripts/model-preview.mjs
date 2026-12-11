import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import puppeteer from 'puppeteer-core';

const candidates = [
  process.env.EDGE_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Users\\lenovo\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe',
].filter(Boolean);

const executablePath = candidates.find((candidate) => existsSync(candidate));
if (!executablePath) {
  console.error('未找到 Edge/Chrome。可通过 EDGE_PATH 环境变量指定浏览器路径。');
  process.exit(1);
}

const target = process.argv[2] || 'http://127.0.0.1:5173/';
const output = resolve(process.argv[3] || 'screenshots/model-preview.png');
const waitMs = Number(process.argv[4] || 7000);

await mkdir(dirname(output), { recursive: true });

const browser = await puppeteer.launch({
  executablePath,
  headless: true,
  args: [
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--hide-scrollbars',
  ],
});

const page = await browser.newPage();
page.on('console', (message) => {
  if (message.type() === 'error') console.error('console:', message.text());
});
page.on('pageerror', (error) => console.error('pageerror:', error.message));
page.on('requestfailed', (request) => {
  console.error('requestfailed:', request.url(), request.failure()?.errorText ?? 'failed');
});

await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(target, { waitUntil: 'load', timeout: 30000 });
await new Promise((resolvePromise) => setTimeout(resolvePromise, waitMs));
await page.screenshot({ path: output });
await browser.close();

console.log('截图已保存:', output);
