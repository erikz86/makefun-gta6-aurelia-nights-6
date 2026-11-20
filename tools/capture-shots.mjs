import { chromium } from '/home/hatch/workspace/makefun/node_modules/playwright-core/index.mjs';
import { spawn } from 'node:child_process';
import { readFile, mkdir, stat, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, join, extname } from 'node:path';
import { once } from 'node:events';

const root = fileURLToPath(new URL('../', import.meta.url));
const offline = process.argv.includes('--offline');
const cache = '/home/hatch/.cache/ms-playwright';
const errors = [], files = [];
let consoleErrors = 0, pageErrors = 0, capturedPages = 0;
const server = offline ? null : spawn('node', ['serve.ts', '--port', '8080'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
let serverError = '', browser;
server?.stderr.on('data', data => { serverError += data; });
server?.on('error', error => errors.push(`server: ${error.message}`));
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
try {
  let ready = offline;
  for (let attempt = 0; !offline && attempt < 80; attempt++) {
    if (server.exitCode !== null) throw new Error(`Server berhenti: ${serverError}`);
    try { const response = await fetch('http://localhost:8080'); if (response.status === 200) { ready = true; break; } } catch { /* Wait for this server to listen. */ }
    await pause(100);
  }
  if (!ready) throw new Error('Server tidak siap pada port 8080');
  const candidates = (await readdir(cache)).filter(name => /^chromium-/.test(name)).sort().reverse();
  let executablePath;
  for (const name of candidates) for (const relative of ['chrome-linux64/chrome', 'chrome-linux/chrome']) {
    const path = join(cache, name, relative);
    if (await stat(path).catch(() => null)) executablePath ||= path;
  }
  if (process.argv.includes('--headless-shell')) {
    const shells = (await readdir(cache)).filter(name => /^chromium_headless_shell-/.test(name)).sort().reverse();
    for (const name of shells) {
      const path = join(cache, name, 'chrome-headless-shell-linux64/chrome-headless-shell');
      if (await stat(path).catch(() => null)) { executablePath = path; break; }
    }
  }
  if (!executablePath) throw new Error('Chromium tidak ditemukan');
  browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  await mkdir(resolve(root, 'screenshots'), { recursive: true });
  const shots = JSON.parse(await readFile(resolve(root, 'shots.json'), 'utf8'));
  for (const shot of shots) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    if (offline) await page.route('http://localhost:8080/**', async route => {
      const pathname = new URL(route.request().url()).pathname;
      const path = resolve(root, 'game', pathname === '/' ? 'index.html' : pathname.slice(1));
      const base = resolve(root, 'game');
      if (!path.startsWith(base + '/')) return route.fulfill({ status: 403, body: '' });
      try {
        const body = await readFile(path);
        await route.fulfill({ status: 200, contentType: ({ '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml' })[extname(path)] || 'application/octet-stream', body });
      } catch { await route.fulfill({ status: 404, body: 'Not found' }); }
    });
    page.on('console', message => { if (message.type() === 'error') { consoleErrors++; errors.push(`${shot.name}: ${message.text()}`); } });
    page.on('pageerror', error => { pageErrors++; errors.push(`${shot.name}: ${error.message}`); });
    await page.goto(`http://localhost:8080/${shot.query}`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__shotDone === true);
    await page.waitForTimeout(2500);
    const path = resolve(root, 'screenshots', shot.name);
    await page.screenshot({ path, type: 'jpeg', quality: 78 });
    const size = (await stat(path)).size; files.push({ name: shot.name, bytes: size });
    capturedPages++;
    if (size > 262144) errors.push(`${shot.name}: ${size} byte melebihi batas`);
    const state = await page.evaluate(() => {
      const s = window.__game.getState(); return { mode: s.mode, chapter: s.chapterSelected + 1, wanted: s.wanted, car: s.playerCar?.type, hp: s.hp };
    });
    console.log(JSON.stringify({ ...files.at(-1), state }));
    await page.close();
  }
} catch (error) { errors.push(error.stack || error.message); }
finally {
  await browser?.close();
  if (server && server.exitCode === null) { const stopped = once(server, 'exit'); server.kill('SIGTERM'); await stopped; }
}
console.log(JSON.stringify({ files, errors, capturedPages, consoleErrors: capturedPages ? consoleErrors : null, pageErrors: capturedPages ? pageErrors : null }, null, 2));
process.exitCode = errors.length ? 1 : 0;
