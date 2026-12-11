import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';

const candidates = [
  process.env.EDGE_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
].filter(Boolean);

const executablePath = candidates.find((candidate) => existsSync(candidate));
if (!executablePath) {
  console.error('未找到 Edge/Chrome。可通过 EDGE_PATH 环境变量指定浏览器路径。');
  process.exit(1);
}

const target = process.argv[2] || pathToFileURL(resolve('christmas-tree.html')).href;

if (target.startsWith('file:')) {
  const targetPath = fileURLToPath(target);
  if (!existsSync(targetPath)) {
    console.error(`找不到 ${targetPath}，请先运行 npm run build。`);
    process.exit(1);
  }
}

await mkdir('screenshots', { recursive: true });

const browser = await puppeteer.launch({
  executablePath,
  headless: true,
  args: [
    '--allow-file-access-from-files',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--hide-scrollbars',
  ],
});

const errors = [];
const failedRequests = [];

function watch(page, label) {
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`[${label}] ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`[${label}] ${error.message}`));
  page.on('requestfailed', (request) => {
    failedRequests.push(`[${label}] ${request.url()} — ${request.failure()?.errorText ?? 'failed'}`);
  });
}

async function probe(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('#scene');
    const gl = canvas?.getContext('webgl2') || canvas?.getContext('webgl');
    return {
      title: document.title,
      ready: document.body.classList.contains('is-ready'),
      loaderGone: !document.querySelector('#loader'),
      canvas: canvas ? { width: canvas.width, height: canvas.height } : null,
      webglLost: gl ? gl.isContextLost() : true,
    };
  });
}

const desktop = await browser.newPage();
watch(desktop, 'desktop');
await desktop.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await desktop.goto(target, { waitUntil: 'load', timeout: 30000 });
await new Promise((resolvePromise) => setTimeout(resolvePromise, 7000));
const desktopState = await probe(desktop);
await desktop.screenshot({ path: 'screenshots/desktop.png' });

await desktop.mouse.click(1040, 330);
await new Promise((resolvePromise) => setTimeout(resolvePromise, 250));

await desktop.click('#musicBtn');
await new Promise((resolvePromise) => setTimeout(resolvePromise, 1400));
const musicOn = await desktop.evaluate(() => ({
  pressed: document.querySelector('#musicBtn').getAttribute('aria-pressed'),
  label: document.querySelector('#musicBtn .ctrl-label').textContent,
  disabled: document.querySelector('#musicBtn').disabled,
}));

await desktop.click('#musicBtn');
await new Promise((resolvePromise) => setTimeout(resolvePromise, 1400));
const musicOff = await desktop.evaluate(() => ({
  pressed: document.querySelector('#musicBtn').getAttribute('aria-pressed'),
  label: document.querySelector('#musicBtn .ctrl-label').textContent,
  disabled: document.querySelector('#musicBtn').disabled,
}));

const mobile = await browser.newPage();
watch(mobile, 'mobile');
await mobile.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await mobile.goto(`${target}${target.includes('?') ? '&' : '?'}name=测试`, {
  waitUntil: 'load',
  timeout: 30000,
});
await new Promise((resolvePromise) => setTimeout(resolvePromise, 7000));
const mobileState = await probe(mobile);
await mobile.screenshot({ path: 'screenshots/mobile.png' });

await browser.close();

console.log('桌面:', desktopState);
console.log('移动:', mobileState);
console.log('音乐开关:', musicOn, '→', musicOff);
console.log('控制台错误:', errors.length ? errors : '无');
console.log('失败请求:', failedRequests.length ? failedRequests : '无');
console.log('截图已保存到 screenshots/');

if (errors.length || failedRequests.length) process.exitCode = 1;
