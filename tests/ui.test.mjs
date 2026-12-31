/**
 * Thread OS UI test.
 *
 * Starts a private server with temporary data, then drives the real desktop in
 * Chromium: launcher, windows, calculator, notes, files, settings, monitor,
 * raccoon, browser wiring, and workspace projects. Screenshots go to
 * docs/screenshots/threados/.
 *
 * Run: npm run test:ui
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, 'docs', 'screenshots', 'threados');
fs.mkdirSync(SHOTS, { recursive: true });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const step = async (label, fn) => {
  process.stdout.write(`• ${label} ... `);
  await fn();
  console.log('ok');
};

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function waitForHealth(base, timeoutMs = 15000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(`${base}/api/health`);
      if (response.ok) return;
    } catch { /* server still starting */ }
    await sleep(100);
  }
  throw new Error('The Thread OS service did not start in time.');
}

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'threados-ui-'));
const dataDir = path.join(tempRoot, 'data');
const filesDir = path.join(tempRoot, 'files');
let server = null;
let browser = null;
let exitCode = 0;

async function apiJson(base, urlPath, options) {
  const response = await fetch(base + urlPath, options);
  return { status: response.status, body: await response.json() };
}
async function getPrefs(base) {
  return (await apiJson(base, '/api/preferences')).body;
}

try {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', THREADOS_DATA_DIR: dataDir, THREADOS_FILES_DIR: filesDir },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let serverLog = '';
  server.stdout.on('data', (chunk) => { serverLog += chunk; });
  server.stderr.on('data', (chunk) => { serverLog += chunk; });
  await waitForHealth(base);

  // In this test environment Chromium uses the local libraries under tools/ when present.
  const browserEnv = { ...process.env };
  const localLibs = path.join(ROOT, 'tools', 'lib');
  if (fs.existsSync(path.join(localLibs, 'libnss3.so'))) {
    browserEnv.LD_LIBRARY_PATH = [localLibs, browserEnv.LD_LIBRARY_PATH].filter(Boolean).join(':');
    const localShare = path.join(ROOT, 'tools', 'root', 'usr', 'share');
    if (fs.existsSync(localShare)) browserEnv.XDG_DATA_DIRS = localShare;
  }
  browser = await chromium.launch({ headless: true, chromiumSandbox: false, env: browserEnv });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  // Capture browser-preview pop-ups instead of opening real tabs. The real Google
  // launch is checked in the Electron test and by hand; this keeps the UI test offline-safe.
  await context.addInitScript(() => {
    window.__opened = [];
    window.open = (url) => {
      window.__opened.push(String(url));
      return { opener: null };
    };
  });
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    if (/favicon/.test(message.text())) return;
    consoleErrors.push(message.text());
  });

  const boot = async () => {
    await page.waitForFunction(() => !document.body.classList.contains('booting'), null, { timeout: 20000 });
    await page.waitForFunction(() => document.querySelector('#tbTime')?.textContent?.trim().match(/^\d{2}:\d{2}$/), null, { timeout: 5000 });
  };
  const openFromRail = async (appId) => {
    await page.locator(`.rail-btn[data-app="${appId}"]`).click();
    await page.waitForSelector(`.window[data-app="${appId}"]`);
    await sleep(360);
  };
  const closeWindow = async (appId) => {
    await page.locator(`.window[data-app="${appId}"] [data-win="close"]`).click();
    await page.waitForSelector(`.window[data-app="${appId}"]`, { state: 'detached' });
  };
  const windowClass = (appId, className) => page.evaluate(([id, cls]) => Boolean(document.querySelector(`.window[data-app="${id}"]`)?.classList.contains(cls)), [appId, className]);

  await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
  await boot();

  await step('desktop boots with workspace, live clock, CPU graph, network, and pinned apps', async () => {
    assert.match(await page.locator('#tbTime').textContent(), /^\d{2}:\d{2}$/);
    assert.ok((await page.locator('#tbDate').textContent()).trim().length > 3);
    await page.waitForFunction(() => /\d/.test(document.querySelector('#sideCpu')?.textContent || ''), null, { timeout: 8000 });
    assert.match(await page.locator('#sideCpu').textContent(), /\d+\s*%/);
    await page.waitForFunction(() => document.querySelector('#sideCpuGraph svg'), null, { timeout: 8000 });
    assert.match(await page.locator('#sideCpuGraph').innerHTML(), /<svg/);
    assert.match(await page.locator('#sideRam').textContent(), /^\d+%$/);
    assert.match(await page.locator('#netLabel').textContent(), /Online|Connected|Offline|No internet/);
    assert.equal(await page.locator('#tbPinned .tb-app').count(), 8);
    assert.ok((await page.locator('.project-card h3').allTextContents()).includes('Welcome'));
    assert.equal(await page.locator('.rail-btn').count() >= 6, true);
    await page.screenshot({ path: path.join(SHOTS, 'desktop.png'), animations: 'disabled' });
  });

  await step('app launcher searches and opens Calculator, which computes 12 + 34 = 46', async () => {
    await page.locator('#launcherBtn').click();
    await page.waitForSelector('#launcher:not([hidden])');
    await page.locator('#launcherSearch').fill('calc');
    await page.waitForSelector('.launcher-item[data-launch="calculator"]');
    assert.equal(await page.locator('.launcher-item').count(), 1);
    await page.locator('#launcherSearch').press('Enter');
    await page.waitForSelector('.window[data-app="calculator"] .calc-app');
    await page.waitForSelector('#launcher', { state: 'hidden' });
    await sleep(360);
    const calc = page.locator('.window[data-app="calculator"]');
    for (const digit of ['1', '2']) await calc.locator(`[data-digit="${digit}"]`).click();
    await calc.locator('[data-op="+"]').click();
    for (const digit of ['3', '4']) await calc.locator(`[data-digit="${digit}"]`).click();
    await calc.locator('[data-action="equals"]').click();
    assert.equal(await calc.locator('#calcValue').textContent(), '46');
    assert.equal(await calc.locator('#calcHistory').textContent(), '12 + 34 =');
    await calc.locator('[data-action="clear"]').click();
    assert.equal(await calc.locator('#calcValue').textContent(), '0');
    await calc.locator('[data-digit="9"]').click();
    await calc.locator('[data-op="÷"]').click();
    await calc.locator('[data-digit="0"]').click();
    await calc.locator('[data-action="equals"]').click();
    assert.equal(await calc.locator('#calcValue').textContent(), 'Error');
    await calc.locator('[data-action="clear"]').click();
    assert.equal(await calc.locator('#calcHistory').textContent(), '');
  });

  await step('taskbar opens Notes, window focus, drag, resize, maximize, restore, and minimize work', async () => {
    await page.locator('#tbPinned .tb-app[data-app="notes"]').click();
    await page.waitForSelector('.window[data-app="notes"] .notes-sidebar');
    await page.waitForSelector('.window[data-app="notes"] .note-row');
    await sleep(360);
    assert.equal(await windowClass('notes', 'is-active'), true);
    assert.equal(await windowClass('calculator', 'is-inactive'), true);

    const win = page.locator('.window[data-app="notes"]');
    // Focus the calculator from the taskbar, then bring Notes back from the taskbar.
    await page.locator('#tbPinned .tb-app[data-app="calculator"]').click();
    await sleep(120);
    assert.equal(await windowClass('calculator', 'is-active'), true);
    assert.equal(await windowClass('notes', 'is-inactive'), true);
    await page.locator('#tbPinned .tb-app[data-app="notes"]').click();
    await sleep(120);
    assert.equal(await windowClass('notes', 'is-active'), true);

    const start = await win.boundingBox();
    const bar = await win.locator('.window-title').boundingBox();
    await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2);
    await page.mouse.down();
    await page.mouse.move(bar.x + bar.width / 2 + 46, bar.y + bar.height / 2 + 30, { steps: 10 });
    await page.mouse.up();
    await sleep(120);
    const moved = await win.boundingBox();
    assert.ok(moved.x > start.x + 25, `expected window to move right: ${start.x} -> ${moved.x}`);
    assert.ok(moved.y > start.y + 15, `expected window to move down: ${start.y} -> ${moved.y}`);

    const handle = await win.locator('[data-resize="se"]').boundingBox();
    await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
    await page.mouse.down();
    await page.mouse.move(handle.x + handle.width / 2 + 64, handle.y + handle.height / 2 + 36, { steps: 10 });
    await page.mouse.up();
    await sleep(120);
    const resized = await win.boundingBox();
    assert.ok(resized.width > moved.width + 35, `expected wider window: ${moved.width} -> ${resized.width}`);
    assert.ok(resized.height > moved.height + 18, `expected taller window: ${moved.height} -> ${resized.height}`);

    await win.locator('[data-win="maximize"]').click();
    await sleep(330);
    assert.equal(await windowClass('notes', 'is-maximized'), true);
    const maximized = await win.boundingBox();
    assert.ok(maximized.width > 1380, `maximized width ${maximized.width}`);
    assert.ok(maximized.height > 700, `maximized height ${maximized.height}`);
    await win.locator('[data-win="maximize"]').click();
    await sleep(330);
    assert.equal(await windowClass('notes', 'is-maximized'), false);
    const restored = await win.boundingBox();
    assert.ok(restored.width < 1000, `restored width ${restored.width}`);

    await win.locator('[data-win="minimize"]').click();
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.window[data-app="notes"]')).display === 'none', null, { timeout: 3000 });
    assert.equal(await windowClass('notes', 'is-active'), false);
    assert.equal(await windowClass('calculator', 'is-active'), true);
    await page.locator('#tbPinned .tb-app[data-app="notes"]').click();
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.window[data-app="notes"]')).display !== 'none', null, { timeout: 3000 });
    await sleep(280);
    assert.equal(await windowClass('notes', 'is-active'), true);
    assert.equal(await page.locator('#tbPinned .tb-app[data-app="notes"]').evaluate((el) => el.classList.contains('is-active')), true);
  });

  await step('Notes saves a new note and keeps it after a full page reload', async () => {
    const notes = page.locator('.window[data-app="notes"]');
    await notes.locator('#notesNew').click();
    await page.waitForFunction(() => document.querySelector('#notesEditor #noteTitle')?.value === 'Untitled note');
    await page.locator('#noteTitle').fill('UI Test Note');
    await page.locator('#noteBody').fill('Persisted across reload\n\nRiff says hello.');
    await sleep(950);
    await page.waitForFunction(() => document.querySelector('#noteSaveState')?.dataset.state === 'saved', null, { timeout: 5000 });
    const savedNotes = (await apiJson(base, '/api/notes')).body;
    const saved = savedNotes.find((note) => note.title === 'UI Test Note');
    assert.ok(saved, 'note should exist on the server');
    assert.equal(saved.body, 'Persisted across reload\n\nRiff says hello.');
    assert.ok((await page.locator('.note-row').first().textContent()).includes('UI Test Note'));

    await page.reload({ waitUntil: 'domcontentloaded' });
    await boot();
    await openFromRail('notes');
    await page.waitForSelector('.window[data-app="notes"] .note-row');
    const row = page.locator('.window[data-app="notes"] .note-row', { hasText: 'UI Test Note' }).first();
    await row.click();
    await page.waitForFunction(() => document.querySelector('#noteTitle')?.value === 'UI Test Note');
    assert.equal(await page.locator('#noteBody').inputValue(), 'Persisted across reload\n\nRiff says hello.');
    await page.screenshot({ path: path.join(SHOTS, 'notes.png'), animations: 'disabled' });
  });

  await step('Files creates and saves a text file in Documents, with activity and disk checks', async () => {
    await openFromRail('files');
    await page.waitForSelector('.window[data-app="files"] .file-row');
    await page.locator('.window[data-app="files"] .files-place[data-place="Documents"]').click();
    await page.waitForFunction(() => document.querySelector('#filesPath')?.textContent?.includes('Documents'), null, { timeout: 5000 });
    await page.locator('#filesNewFile').click();
    await page.waitForSelector('.modal #modalInput');
    await page.locator('#modalInput').fill('journey.md');
    await page.locator('.modal button[type="submit"]').click();
    await page.waitForSelector('.modal', { state: 'detached' });
    await page.waitForSelector('#previewEditor');
    await page.locator('#previewEditor').fill('# My Thread OS notes\n\nSaved from the Files app.');
    await page.waitForSelector('#previewSave:not([disabled])');
    await page.locator('#previewSave').click();
    await page.waitForFunction(() => document.querySelector('#previewSaveState')?.dataset.state === 'saved', null, { timeout: 5000 });
    await sleep(250);
    const file = await apiJson(base, `/api/files/content?path=${encodeURIComponent('Documents/journey.md')}`);
    assert.equal(file.status, 200);
    assert.equal(file.body.content, '# My Thread OS notes\n\nSaved from the Files app.');
    assert.ok((await page.locator('#filesList').textContent()).includes('journey.md'));
    const workspace = (await apiJson(base, '/api/workspace')).body;
    assert.ok(workspace.activity.some((item) => item.text === 'Saved “journey.md”'), 'saving a file should appear in Activity');
    await sleep(300);
    await page.screenshot({ path: path.join(SHOTS, 'files.png'), animations: 'disabled' });
    await closeWindow('files');
  });

  await step('Settings changes wallpaper, accent, animations, Riff, pinned apps, and shows system facts', async () => {
    await openFromRail('settings');
    await page.waitForSelector('.window[data-app="settings"] .wallpaper-option');
    await page.locator('[data-wallpaper-choice="nebula"]').click();
    await page.waitForFunction(() => document.body.dataset.wallpaper === 'nebula');
    await page.locator('[data-accent-choice="violet"]').click();
    await page.waitForFunction(() => document.body.dataset.accent === 'violet');
    await sleep(180);
    const visual = await page.evaluate(() => {
      const swatch = document.querySelector('[data-wallpaper-choice="nebula"] .swatch');
      const label = document.querySelector('[data-wallpaper-choice="nebula"] .swatch-label');
      const accent = document.querySelector('[data-accent-choice="violet"]');
      return {
        swatchBg: getComputedStyle(swatch).backgroundImage,
        swatchHeight: swatch.getBoundingClientRect().height,
        label: label.textContent,
        accentBg: getComputedStyle(accent).backgroundColor,
        accentOutline: document.querySelector('[data-wallpaper-choice="nebula"]').classList.contains('is-active')
      };
    });
    assert.match(visual.swatchBg, /gradient/);
    assert.ok(visual.swatchHeight > 35, `swatch height ${visual.swatchHeight}`);
    assert.equal(visual.label, 'Nebula');
    assert.equal(visual.accentBg, 'rgb(180, 161, 255)');
    assert.equal(visual.accentOutline, true);

    await page.locator('#setAnimations').click();
    await page.waitForFunction(() => document.body.classList.contains('no-motion'));
    await sleep(120);
    assert.equal((await getPrefs(base)).animations, false);
    await page.locator('#setAnimations').click();
    await page.waitForFunction(() => !document.body.classList.contains('no-motion'));
    await sleep(120);

    await page.locator('.window[data-app="settings"] [data-stab="pet"]').click();
    await page.waitForSelector('.window[data-app="settings"] [data-spane="pet"]:not([hidden])');
    await page.locator('#setPetEnabled').click();
    await page.waitForFunction(() => document.body.classList.contains('pet-hidden'));
    assert.equal((await getPrefs(base)).raccoon.enabled, false);
    await page.locator('#setPetEnabled').click();
    await page.waitForFunction(() => !document.body.classList.contains('pet-hidden'));
    assert.equal((await getPrefs(base)).raccoon.enabled, true);

    await page.locator('#setPetX').evaluate((el) => {
      el.value = '92';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.waitForFunction(async () => (await (await fetch('/api/preferences')).json()).raccoon.x === 92, null, { timeout: 4000 });

    await page.locator('.window[data-app="settings"] [data-stab="taskbar"]').click();
    await page.waitForSelector('.window[data-app="settings"] [data-spane="taskbar"]:not([hidden])');
    assert.equal(await page.locator('.pin-row').count(), 8);
    await page.locator('[data-pin-toggle="calculator"]').click();
    await page.waitForFunction(() => document.querySelectorAll('#tbPinned .tb-app').length === 7);
    assert.ok(!(await getPrefs(base)).pinnedApps.includes('calculator'));
    await page.locator('[data-pin-toggle="calculator"]').click();
    await page.waitForFunction(() => document.querySelectorAll('#tbPinned .tb-app').length === 8);
    assert.ok((await getPrefs(base)).pinnedApps.includes('calculator'));

    await page.locator('.window[data-app="settings"] [data-stab="system"]').click();
    await page.waitForSelector('.window[data-app="settings"] [data-spane="system"]:not([hidden])');
    assert.equal(await page.locator('#settingsFacts .settings-fact').count(), 8);
    assert.ok((await page.locator('#settingsPaths').textContent()).includes(filesDir));

    await page.locator('.window[data-app="settings"] [data-stab="appearance"]').click();
    await sleep(150);
    await page.screenshot({ path: path.join(SHOTS, 'settings.png'), animations: 'disabled' });
    await closeWindow('settings');
  });

  await step('System Monitor shows real, changing CPU and memory readings with a live graph', async () => {
    await openFromRail('monitor');
    await page.waitForSelector('.window[data-app="monitor"] #monCpu small', { timeout: 7000 });
    assert.match(await page.locator('#monCpu').textContent(), /^\d+%$/);
    assert.match(await page.locator('#monMem').textContent(), /^\d+%$/);
    assert.match(await page.locator('#monFact, #monFacts').first().textContent(), /Processor/);
    assert.equal(await page.locator('#monFacts .fact').count(), 8);
    assert.match(await page.locator('#monCpuGraph').innerHTML(), /<svg/);
    const firstCaption = await page.locator('#monGraphCaption').textContent();
    await sleep(2300);
    const secondCaption = await page.locator('#monGraphCaption').textContent();
    const samples = (text) => Number((text.match(/\d+/) || [0])[0]);
    assert.ok(samples(secondCaption) > samples(firstCaption), `sample count should grow: ${firstCaption} -> ${secondCaption}`);
    assert.match(await page.locator('#monUptime').textContent(), /\d/);
    assert.match(await page.locator('#monCores').textContent(), /Core 1/);
    assert.match(await page.locator('#monFacts').textContent(), /Network/);
    await page.screenshot({ path: path.join(SHOTS, 'monitor.png'), animations: 'disabled' });
    await closeWindow('monitor');
  });

  await step('Raccoon opens its quick menu, drags to a new saved spot, and hides or returns from the rail', async () => {
    await page.locator('.rail-btn[data-app="workspace"]').click();
    await sleep(300);
    const prefsBefore = await getPrefs(base);
    await page.locator('#raccoon').click();
    await page.waitForSelector('#raccoonMenu:not([hidden])');
    const labels = (await page.locator('#raccoonMenu .pet-item').allTextContents()).map((text) => text.replace(/\s+/g, ' ').trim());
    assert.equal(labels.length, 9);
    for (const needed of ['Google', 'Browser', 'Files', 'Notes', 'Calculator', 'Terminal', 'Focus', 'Settings', 'Monitor']) {
      assert.ok(labels.some((label) => label.includes(needed)), `quick menu should include ${needed}`);
    }
    assert.ok(await page.locator('#raccoonMenu .pet-menu-head img').getAttribute('src').then((src) => src.includes('raccoon.svg')));
    await page.screenshot({ path: path.join(SHOTS, 'raccoon.png'), animations: 'disabled' });
    await page.keyboard.press('Escape');
    await page.waitForSelector('#raccoonMenu', { state: 'hidden' });

    const start = await page.locator('#raccoon').boundingBox();
    await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
    await page.mouse.down();
    await page.mouse.move(start.x + start.width / 2 - 170, start.y + start.height / 2 - 95, { steps: 12 });
    await page.mouse.up();
    await sleep(500);
    const prefsAfter = await getPrefs(base);
    assert.ok(prefsAfter.raccoon.x < prefsBefore.raccoon.x - 3, `raccoon x should move left: ${prefsBefore.raccoon.x} -> ${prefsAfter.raccoon.x}`);
    assert.ok(prefsAfter.raccoon.y < prefsBefore.raccoon.y - 3, `raccoon y should move up: ${prefsBefore.raccoon.y} -> ${prefsAfter.raccoon.y}`);
    const moved = await page.locator('#raccoon').boundingBox();
    assert.ok(moved.x < start.x - 80, 'raccoon should stay where it was dropped');

    await page.locator('#railPet').click();
    await page.waitForFunction(() => document.body.classList.contains('pet-hidden'));
    assert.equal((await getPrefs(base)).raccoon.enabled, false);
    await page.locator('#railPet').click();
    await page.waitForFunction(() => !document.body.classList.contains('pet-hidden'));
    assert.equal((await getPrefs(base)).raccoon.enabled, true);
  });

  await step('Browser sends Google searches and site links to the browser, and Raccoon Google shortcut works', async () => {
    await openFromRail('browser');
    await page.waitForSelector('.window[data-app="browser"] .browser-search');
    await page.locator('#browserSearchInput').fill('Thread OS desktop');
    await page.locator('#browserSearchInput').press('Enter');
    await page.waitForFunction(() => window.__opened.length >= 1);
    assert.equal((await page.evaluate(() => window.__opened))[0], 'https://www.google.com/search?q=Thread%20OS%20desktop');
    assert.equal(await page.locator('#browserInput').inputValue(), 'https://www.google.com/search?q=Thread%20OS%20desktop');
    assert.match(await page.locator('#toastStack').textContent(), /Opened google\.com/);

    await page.locator('.window[data-app="browser"] .browser-link[data-site="github"]').click();
    await page.waitForFunction(() => window.__opened.length >= 2);
    assert.equal((await page.evaluate(() => window.__opened))[1], 'https://github.com/');
    await page.locator('#browserInput').fill('example.com');
    await page.locator('#browserInput').press('Enter');
    await page.waitForFunction(() => window.__opened.length >= 3);
    assert.equal((await page.evaluate(() => window.__opened))[2], 'https://example.com/');
    // Let the preview's information toasts fade so the screenshot shows the clean start page.
    await sleep(3600);
    await page.screenshot({ path: path.join(SHOTS, 'browser.png'), animations: 'disabled' });

    // Riff's Google shortcut opens the Browser at Google.
    await page.locator('#raccoon').click();
    await page.waitForSelector('#raccoonMenu:not([hidden])');
    await page.locator('#raccoonMenu [data-pet-action="google"]').click();
    await page.waitForFunction(() => window.__opened.length >= 4);
    assert.equal((await page.evaluate(() => window.__opened))[3], 'https://www.google.com/');
    await page.waitForSelector('#raccoonMenu', { state: 'hidden' });
    await sleep(250);
    assert.equal(await windowClass('browser', 'is-active'), true);
    assert.match(await page.locator('.window[data-app="browser"] .window-title').textContent(), /Google|Browser/);
    await closeWindow('browser');
  });

  await step('Workspace creates a real project, then Recent and Activity reflect real work', async () => {
    await page.locator('.rail-btn[data-app="workspace"]').click();
    await page.waitForSelector('.hub-panel[data-panel="projects"]:not([hidden])');
    await page.locator('#projectName').fill('UI Study');
    await page.locator('#projectType').selectOption('Writing');
    await page.locator('.project-create').click();
    await page.waitForFunction(() => [...document.querySelectorAll('.project-card h3')].some((el) => el.textContent === 'UI Study'), null, { timeout: 6000 });
    const project = (await apiJson(base, '/api/workspace')).body.projects.find((item) => item.name === 'UI Study');
    assert.ok(project, 'project should be saved on the server');
    assert.equal(project.folder, 'Projects/UI Study');
    const projectFiles = (await apiJson(base, `/api/files?path=${encodeURIComponent('Projects/UI Study')}`)).body.entries.map((entry) => entry.name).sort();
    assert.deepEqual(projectFiles, ['README.md', 'notes.md']);

    await page.locator('.tabs [data-hub-tab="activity"]').click();
    await page.waitForSelector('.hub-panel[data-panel="activity"]:not([hidden])');
    assert.match(await page.locator('#activityList').textContent(), /Created project “UI Study”/);
    await page.locator('.tabs [data-hub-tab="recent"]').click();
    await page.waitForSelector('.hub-panel[data-panel="recent"]:not([hidden])');
    assert.ok(await page.locator('.recent-item').count() >= 3);
    assert.match(await page.locator('#recentList').textContent(), /Google|Browser/);

    await page.locator('.tabs [data-hub-tab="projects"]').click();
    await page.waitForSelector('.hub-panel[data-panel="projects"]:not([hidden])');
    await sleep(250);
    await page.screenshot({ path: path.join(SHOTS, 'workspace.png'), animations: 'disabled' });
  });

  await step('Launcher answers math inline and searches notes, files, and projects', async () => {
    await page.keyboard.press('Alt+Space');
    await page.waitForSelector('#launcher:not([hidden])');
    await page.locator('#launcherSearch').fill('12*(3+4)');
    await page.waitForSelector('#launcherHits .launcher-hit[data-kind="calc"]');
    assert.equal((await page.locator('.launcher-hit[data-kind="calc"] strong').textContent()).trim(), '84');
    assert.match(await page.locator('#launcherHits').textContent(), /Instant answer/);

    await page.locator('#launcherSearch').fill('Welcome');
    await page.waitForSelector('#launcherHits .launcher-hit[data-kind="note"]', { timeout: 6000 });
    await page.waitForSelector('#launcherHits .launcher-hit[data-kind="file"]');
    await page.waitForSelector('#launcherHits .launcher-hit[data-kind="project"]');
    assert.match(await page.locator('#launcherHits .launcher-hit[data-kind="note"] strong').first().textContent(), /Welcome/);
    await page.screenshot({ path: path.join(SHOTS, 'launcher-search.png'), animations: 'disabled' });
    await page.locator('#launcherSearch').press('Escape');
    await page.waitForSelector('#launcher', { state: 'hidden' });
  });

  await step('Terminal runs real file, math, and theme commands', async () => {
    await openFromRail('terminal');
    await page.waitForSelector('.window[data-app="terminal"] .term-app');
    const runCommand = async (line, expected) => {
      await page.locator('#termInput').fill(line);
      await page.locator('#termInput').press('Enter');
      if (expected) {
        await page.waitForFunction((text) => document.querySelector('#termLines')?.textContent.includes(text), expected, { timeout: 6000 });
      }
      await sleep(160);
    };
    await runCommand('calc (12+8)*4', '(12+8)*4 = 80');
    await runCommand('pwd', '~/ThreadOS');
    await runCommand('mkdir demo-notes', 'Created folder ~/ThreadOS/demo-notes');
    await runCommand('write hello.txt hello from the shell', 'Saved ~/ThreadOS/hello.txt');
    await runCommand('cat hello.txt', 'hello from the shell');
    await runCommand('ls', 'demo-notes/');
    await runCommand('theme ember amber', 'Theme set to ember · amber');
    const themed = await getPrefs(base);
    assert.equal(themed.wallpaper, 'ember');
    assert.equal(themed.accent, 'amber');
    await runCommand('nonsense-command', 'thread: command not found: nonsense-command');
    await runCommand('theme aurora sky', 'Theme set to aurora · sky');
    const listing = (await apiJson(base, '/api/files')).body.entries.map((entry) => entry.name);
    assert.ok(listing.includes('demo-notes'), 'mkdir should create a real folder');
    assert.ok(listing.includes('hello.txt'), 'write should create a real file');
    await page.screenshot({ path: path.join(SHOTS, 'terminal.png'), animations: 'disabled' });
    await runCommand('exit');
    await page.waitForSelector('.window[data-app="terminal"]', { state: 'detached' });
  });

  await step('Focus timer starts, pauses, resets, and shows saved sessions', async () => {
    const seeded = await apiJson(base, '/api/focus', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ minutes: 45, label: 'Deep work block' })
    });
    assert.equal(seeded.status, 201);

    await openFromRail('focus');
    await page.waitForSelector('.window[data-app="focus"] .focus-app');
    await page.waitForFunction(() => document.querySelector('#focusHistory')?.textContent.includes('Deep work block'), null, { timeout: 6000 });
    assert.match(await page.locator('#focusToday').textContent(), /1 session · 45 min/);
    assert.match(await page.locator('#focusTotal').textContent(), /1 session · 45 min/);

    await page.locator('[data-focus-minutes="15"]').click();
    assert.equal(await page.locator('#focusClock').textContent(), '15:00');
    await page.locator('#focusTask').fill('Writing the README');
    await page.locator('#focusToggle').click();
    await page.waitForFunction(() => document.querySelector('#focusStatus')?.dataset.state === 'running');
    assert.match(await page.locator('#focusToggle').textContent(), /Pause/);
    await sleep(1150);
    assert.notEqual(await page.locator('#focusClock').textContent(), '15:00');
    await page.screenshot({ path: path.join(SHOTS, 'focus.png'), animations: 'disabled' });

    await page.locator('#focusToggle').click();
    await page.waitForFunction(() => document.querySelector('#focusStatus')?.dataset.state === 'paused');
    assert.match(await page.locator('#focusToggle').textContent(), /Resume/);
    await page.locator('#focusReset').click();
    await page.waitForFunction(() => document.querySelector('#focusStatus')?.dataset.state === 'idle');
    assert.equal(await page.locator('#focusClock').textContent(), '15:00');
    await closeWindow('focus');
  });

  await step('Settings applies the Ember and Glacier themes with the new accents', async () => {
    await openFromRail('settings');
    await page.waitForSelector('.window[data-app="settings"] .wallpaper-option');
    assert.equal(await page.locator('[data-wallpaper-choice="ember"]').count(), 1);
    assert.equal(await page.locator('[data-wallpaper-choice="glacier"]').count(), 1);
    assert.equal(await page.locator('[data-accent-choice="amber"]').count(), 1);
    assert.equal(await page.locator('[data-accent-choice="orchid"]').count(), 1);
    await page.locator('[data-wallpaper-choice="ember"]').click();
    await page.waitForFunction(() => document.body.dataset.wallpaper === 'ember');
    await page.locator('[data-accent-choice="amber"]').click();
    await page.waitForFunction(() => document.body.dataset.accent === 'amber');
    await page.locator('[data-wallpaper-choice="glacier"]').click();
    await page.waitForFunction(() => document.body.dataset.wallpaper === 'glacier');
    await page.locator('[data-accent-choice="orchid"]').click();
    await page.waitForFunction(() => document.body.dataset.accent === 'orchid');
    const orchid = await page.locator('[data-accent-choice="orchid"]').evaluate((el) => getComputedStyle(el).backgroundColor);
    assert.equal(orchid, 'rgb(240, 140, 255)');
    const prefs = await getPrefs(base);
    assert.equal(prefs.wallpaper, 'glacier');
    assert.equal(prefs.accent, 'orchid');
    await page.locator('[data-wallpaper-choice="aurora"]').click();
    await page.waitForFunction(() => document.body.dataset.wallpaper === 'aurora');
    await page.locator('[data-accent-choice="sky"]').click();
    await page.waitForFunction(() => document.body.dataset.accent === 'sky');
    await closeWindow('settings');
  });

  await step('keyboard shortcuts open and close the launcher, and no page errors occurred', async () => {
    await page.keyboard.press('Alt+Space');
    await page.waitForSelector('#launcher:not([hidden])');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#launcher', { state: 'hidden' });
    assert.equal(pageErrors.length, 0, `page errors: ${pageErrors.join(' | ')}`);
    const realConsoleErrors = consoleErrors.filter((text) => !/Failed to load resource.*favicon/i.test(text));
    assert.equal(realConsoleErrors.length, 0, `console errors: ${realConsoleErrors.join(' | ')}`);
    assert.equal(server.exitCode, null, `server exited early: ${serverLog}`);
  });

  await browser.close();
  browser = null;
  server.kill('SIGTERM');
  await new Promise((resolve) => server.once('exit', resolve));
  server = null;
  console.log(`\nUI test passed. Screenshots: ${path.relative(ROOT, SHOTS)}`);
} catch (error) {
  exitCode = 1;
  console.error('\nUI test failed:', error);
} finally {
  try { if (browser) await browser.close(); } catch { /* ignore */ }
  try { if (server && server.exitCode === null) server.kill('SIGTERM'); } catch { /* ignore */ }
  fs.rmSync(tempRoot, { recursive: true, force: true });
}
process.exit(exitCode);
