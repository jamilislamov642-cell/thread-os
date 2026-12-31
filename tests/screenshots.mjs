/**
 * Thread OS screenshot gallery.
 *
 * Starts a private server with temporary data, fills it with sample notes,
 * projects, files, and activity, then drives the real desktop in Chromium and
 * captures the images used in the README. Every image is a real screenshot of
 * the running interface; nothing is drawn or edited by hand.
 *
 * Run: npm run screenshots
 */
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

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'threados-gallery-'));
const dataDir = path.join(tempRoot, 'data');
const filesDir = path.join(tempRoot, 'files');
let server = null;
let browser = null;
let exitCode = 0;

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

  const api = async (method, urlPath, body) => {
    const response = await fetch(base + urlPath, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    let data = null;
    try { data = await response.json(); } catch { /* no JSON body */ }
    if (!response.ok) throw new Error(`${method} ${urlPath} failed: ${response.status} ${JSON.stringify(data)}`);
    return data;
  };

  console.log('Seeding sample content into temporary folders...');
  await api('PATCH', '/api/preferences', {
    wallpaper: 'aurora',
    accent: 'sky',
    quickNote: 'Ideas for the weekend:\n• Call Mom\n• Buy oat milk\n• Finish the photo album',
    pinnedApps: ['browser', 'files', 'notes', 'calculator', 'monitor', 'focus', 'terminal', 'settings'],
    raccoon: { enabled: true, x: 88.5, y: 80 }
  });

  // Replace the starter project with a small, realistic set of projects.
  const workspaceStart = await api('GET', '/api/workspace');
  for (const project of workspaceStart.projects) {
    await api('DELETE', `/api/projects/${encodeURIComponent(project.id)}`);
  }
  await api('POST', '/api/projects', {
    name: 'Portfolio Refresh',
    type: 'Design',
    description: 'New landing page, case studies, and a fresh photo set.'
  });
  await api('POST', '/api/projects', {
    name: 'Weekend Recipes',
    type: 'Personal',
    description: 'Slow-cook ideas, shopping lists, and things to try.'
  });
  await api('POST', '/api/projects', {
    name: 'Aurora Notes',
    type: 'Writing',
    description: 'A calm place for short stories and weekly reviews.'
  });

  await api('POST', '/api/notes', {
    title: 'Grocery list',
    body: 'Oat milk\nSourdough bread\nLemons\nCoffee beans\nSomething green'
  });
  await api('POST', '/api/notes', {
    title: 'Story opening',
    body: 'The train was late again.\n\nMara did not mind. She liked the station at dusk, when the lamps came on one by one and the city beyond the glass turned soft and blue.\n\nShe opened her notebook to the first clean page.'
  });
  await api('POST', '/api/notes', {
    title: 'Weekend plan',
    body: 'Saturday\n• Farmers market in the morning\n• Finish the photo album\n• Long walk by the river\n\nSunday\n• Call Mom\n• Slow-cook dinner\n• Plan the week ahead'
  });

  await api('POST', '/api/files/file', {
    path: 'Documents',
    name: 'reading-list.md',
    content: '# Reading list\n\n- The Left Hand of Darkness\n- Piranesi\n- A Psalm for the Wild-Built\n- The Creative Act\n\nNext: find a quiet afternoon.'
  });
  await api('POST', '/api/files/file', {
    path: 'Documents',
    name: 'meeting-notes.txt',
    content: 'Monday sync\n\n1. Agree on the launch date.\n2. Split the case studies between Mara and Ben.\n3. Pick photos for the home page.\n\nNext meeting: Friday at 10:00.'
  });
  await api('POST', '/api/files/file', {
    path: '',
    name: 'Ideas.md',
    content: '# Small ideas\n\n- A weekly review note every Sunday\n- Photo album with one line per picture\n- Recipe cards that fit in one screen\n- A weekend photo walk along the river\n'
  });
  const files = (await api('GET', '/api/files?path=Projects/Aurora%20Notes')).entries.map((entry) => entry.name);
  if (files.includes('README.md')) {
    await api('PUT', '/api/files/content', {
      path: 'Projects/Aurora Notes/README.md',
      content: '# Aurora Notes\n\nA calm place for short stories and weekly reviews.\n\n## This week\n\n- Finish the station scene\n- Read it aloud once\n- Pick a title\n'
    });
  }
  if (files.includes('notes.md')) {
    await api('PUT', '/api/files/content', {
      path: 'Projects/Aurora Notes/notes.md',
      content: '# Notes\n\n- Mara likes quiet places\n- The station clock runs four minutes fast\n- Chapter two starts on Sunday\n'
    });
  }

  await api('POST', '/api/recent', { app: 'browser', type: 'web', title: 'Google', subtitle: 'google.com', path: 'https://www.google.com/' });
  await api('POST', '/api/recent', { app: 'files', type: 'file', title: 'reading-list.md', subtitle: 'Edited in Documents', path: 'Documents/reading-list.md' });
  await api('POST', '/api/recent', { app: 'notes', type: 'note', title: 'Weekend plan', subtitle: 'Edited in Notes', path: 'note:weekend-plan' });
  await api('POST', '/api/recent', { app: 'browser', type: 'web', title: 'GitHub', subtitle: 'github.com', path: 'https://github.com/' });

  const browserEnv = { ...process.env };
  const localLibs = path.join(ROOT, 'tools', 'lib');
  if (fs.existsSync(path.join(localLibs, 'libnss3.so'))) {
    browserEnv.LD_LIBRARY_PATH = [localLibs, browserEnv.LD_LIBRARY_PATH].filter(Boolean).join(':');
    const localShare = path.join(ROOT, 'tools', 'root', 'usr', 'share');
    if (fs.existsSync(localShare)) browserEnv.XDG_DATA_DIRS = localShare;
  }
  browser = await chromium.launch({ headless: true, chromiumSandbox: false, env: browserEnv });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    if (/favicon/.test(message.text())) return;
    consoleErrors.push(message.text());
  });

  const shot = async (name) => {
    await sleep(500);
    await page.screenshot({ path: path.join(SHOTS, name), animations: 'disabled' });
    console.log(`  saved ${name}`);
  };
  const boot = async () => {
    await page.waitForFunction(() => !document.body.classList.contains('booting'), null, { timeout: 20000 });
    await page.waitForFunction(() => document.querySelector('#tbTime')?.textContent?.trim().match(/^\d{2}:\d{2}$/), null, { timeout: 5000 });
  };
  const openFromRail = async (appId) => {
    await page.locator(`.rail-btn[data-app="${appId}"]`).click();
    await page.waitForSelector(`.window[data-app="${appId}"]`);
    await sleep(450);
  };
  const closeWindow = async (appId) => {
    await page.locator(`.window[data-app="${appId}"] [data-win="close"]`).click();
    await page.waitForSelector(`.window[data-app="${appId}"]`, { state: 'detached' });
    await sleep(250);
  };
  const placeWindow = async (appId, x, y) => {
    const win = page.locator(`.window[data-app="${appId}"]`);
    const box = await win.boundingBox();
    const bar = await win.locator('.window-title').boundingBox();
    const dx = x - box.x;
    const dy = y - box.y;
    await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2);
    await page.mouse.down();
    await page.mouse.move(bar.x + bar.width / 2 + dx, bar.y + bar.height / 2 + dy, { steps: 14 });
    await page.mouse.up();
    await sleep(300);
    return win.boundingBox();
  };
  const resizeWindow = async (appId, dw, dh) => {
    const handle = await page.locator(`.window[data-app="${appId}"] [data-resize="se"]`).boundingBox();
    await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
    await page.mouse.down();
    await page.mouse.move(handle.x + handle.width / 2 + dw, handle.y + handle.height / 2 + dh, { steps: 12 });
    await page.mouse.up();
    await sleep(350);
  };
  const setTheme = async (wallpaper, accent) => {
    await page.locator(`[data-wallpaper-choice="${wallpaper}"]`).click();
    await page.waitForFunction((value) => document.body.dataset.wallpaper === value, wallpaper);
    await page.locator(`[data-accent-choice="${accent}"]`).click();
    await page.waitForFunction((value) => document.body.dataset.accent === value, accent);
    await sleep(450);
  };

  await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
  await boot();
  await page.waitForFunction(() => /^\d+%$/.test(document.querySelector('#sideCpu')?.textContent?.trim() || ''), null, { timeout: 9000 });
  await page.waitForFunction(() => document.querySelector('#sideCpuGraph svg'), null, { timeout: 9000 });
  await sleep(5200);

  console.log('Capturing gallery...');
  await shot('desktop.png');

  // App launcher: full list, then a filtered search.
  await page.locator('#launcherBtn').click();
  await page.waitForSelector('#launcher:not([hidden])');
  await page.waitForSelector('.launcher-item');
  await sleep(250);
  await shot('launcher.png');
  await page.locator('#launcherSearch').fill('mon');
  await page.waitForSelector('.launcher-item[data-launch="monitor"]');
  await sleep(250);
  await shot('launcher-search.png');
  await page.locator('#launcherSearch').fill('128*(4+2)');
  await page.waitForSelector('#launcherHits .launcher-hit[data-kind="calc"]');
  await sleep(250);
  await shot('launcher-math.png');
  await page.locator('#launcherSearch').fill('weekend');
  await page.waitForSelector('#launcherHits .launcher-hit[data-kind="note"]', { timeout: 6000 });
  await page.waitForSelector('#launcherHits .launcher-hit[data-kind="file"]');
  await page.waitForSelector('#launcherHits .launcher-hit[data-kind="project"]');
  await sleep(250);
  await shot('global-search.png');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#launcher', { state: 'hidden' });

  // Calculator with a real sum.
  await openFromRail('calculator');
  const calc = page.locator('.window[data-app="calculator"]');
  await calc.locator('[data-digit="1"]').click();
  await calc.locator('[data-digit="2"]').click();
  await calc.locator('[data-digit="8"]').click();
  await calc.locator('[data-op="×"]').click();
  await calc.locator('[data-digit="4"]').click();
  await calc.locator('[data-action="equals"]').click();
  await page.waitForFunction(() => document.querySelector('.window[data-app="calculator"] #calcValue')?.textContent === '512');
  await shot('calculator.png');
  await closeWindow('calculator');

  // Notes: a saved, readable note.
  await openFromRail('notes');
  await page.waitForSelector('.window[data-app="notes"] .note-row');
  await page.locator('.window[data-app="notes"] .note-row', { hasText: 'Weekend plan' }).first().click();
  await page.waitForFunction(() => document.querySelector('#noteTitle')?.value === 'Weekend plan');
  await page.waitForFunction(() => document.querySelector('#noteSaveState')?.dataset.state === 'saved');
  await shot('notes.png');
  await closeWindow('notes');

  // Files: a project folder with a Markdown file open in the editor.
  await openFromRail('files');
  await page.waitForSelector('.window[data-app="files"] .file-row');
  await page.locator('.window[data-app="files"] .files-place[data-place="Projects"]').click();
  await page.waitForFunction(() => document.querySelector('#filesPath')?.textContent?.includes('Projects'));
  await page.waitForSelector('.window[data-app="files"] .file-row[data-type="folder"]');
  await page.locator('.window[data-app="files"] .file-row', { hasText: 'Aurora Notes' }).first().dblclick();
  await page.waitForFunction(() => document.querySelector('#filesPath')?.textContent?.includes('Aurora Notes'));
  await page.waitForSelector('.window[data-app="files"] .file-row');
  await page.locator('.window[data-app="files"] .file-row', { hasText: 'README.md' }).first().dblclick();
  await page.waitForSelector('#previewEditor');
  await page.waitForFunction(() => document.querySelector('#previewEditor')?.value?.includes('Aurora Notes'));
  await sleep(400);
  await shot('files.png');
  await closeWindow('files');

  // Workspace tabs.
  await page.locator('.tabs [data-hub-tab="projects"]').click();
  await page.waitForSelector('.hub-panel[data-panel="projects"]:not([hidden])');
  await shot('workspace.png');
  await page.locator('.tabs [data-hub-tab="activity"]').click();
  await page.waitForSelector('.hub-panel[data-panel="activity"]:not([hidden])');
  await shot('workspace-activity.png');
  await page.locator('.tabs [data-hub-tab="recent"]').click();
  await page.waitForSelector('.hub-panel[data-panel="recent"]:not([hidden])');
  await shot('workspace-recent.png');
  await page.locator('.tabs [data-hub-tab="projects"]').click();
  await page.waitForSelector('.hub-panel[data-panel="projects"]:not([hidden])');

  // System Monitor: let the live graph collect a few samples.
  await openFromRail('monitor');
  await page.waitForSelector('.window[data-app="monitor"] #monCpu small', { timeout: 8000 });
  await page.waitForFunction(() => document.querySelector('#monCpuGraph svg'), null, { timeout: 8000 });
  await resizeWindow('monitor', 0, 88);
  await sleep(8500);
  await shot('monitor.png');
  await closeWindow('monitor');

  // Browser start page in the plain-browser preview.
  await openFromRail('browser');
  await page.waitForSelector('.window[data-app="browser"] .browser-search');
  await sleep(600);
  await shot('browser.png');
  await closeWindow('browser');

  // Terminal: Thread Shell with neofetch, real files, and a calculation.
  await openFromRail('terminal');
  await page.waitForSelector('.window[data-app="terminal"] .term-app');
  await resizeWindow('terminal', 0, 150);
  for (const [index, line] of ['clear', 'neofetch', 'ls', 'calc (128*4)+16', 'notes'].entries()) {
    await page.locator('#termInput').fill(line);
    await page.locator('#termInput').press('Enter');
    await sleep(index === 0 ? 300 : 460);
  }
  await sleep(350);
  await shot('terminal.png');
  await closeWindow('terminal');

  // Focus timer with a running block and a short session history.
  for (const session of [
    { minutes: 45, label: 'Portfolio case studies' },
    { minutes: 25, label: 'Write the station scene' },
    { minutes: 15, label: 'Clear the inbox' }
  ]) {
    await api('POST', '/api/focus', session);
  }
  await openFromRail('focus');
  await page.waitForSelector('.window[data-app="focus"] .focus-app');
  await page.waitForFunction(() => document.querySelectorAll('#focusHistory .focus-history-row').length === 3, null, { timeout: 6000 });
  await page.locator('[data-focus-minutes="25"]').click();
  await page.locator('#focusTask').fill('Write the station scene');
  await page.locator('#focusToggle').click();
  await page.waitForFunction(() => document.querySelector('#focusStatus')?.dataset.state === 'running');
  await sleep(1400);
  await shot('focus.png');
  await page.locator('#focusReset').click();
  await closeWindow('focus');

  // Riff's quick menu.
  await page.locator('#raccoon').click();
  await page.waitForSelector('#raccoonMenu:not([hidden])');
  await sleep(350);
  await shot('raccoon.png');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#raccoonMenu', { state: 'hidden' });

  // Multitasking: Notes, System Monitor, and Calculator open together.
  await openFromRail('monitor');
  await page.waitForSelector('.window[data-app="monitor"] #monCpu small', { timeout: 8000 });
  await placeWindow('monitor', 108, 64);
  await openFromRail('notes');
  await page.waitForSelector('.window[data-app="notes"] .note-row');
  await page.locator('.window[data-app="notes"] .note-row', { hasText: 'Weekend plan' }).first().click();
  await page.waitForFunction(() => document.querySelector('#noteTitle')?.value === 'Weekend plan');
  await placeWindow('notes', 515, 245);
  await openFromRail('calculator');
  const calc2 = page.locator('.window[data-app="calculator"]');
  await calc2.locator('[data-digit="4"]').click();
  await calc2.locator('[data-digit="8"]').click();
  await calc2.locator('[data-op="÷"]').click();
  await calc2.locator('[data-digit="6"]').click();
  await calc2.locator('[data-action="equals"]').click();
  await page.waitForFunction(() => document.querySelector('.window[data-app="calculator"] #calcValue')?.textContent === '8');
  await placeWindow('calculator', 1012, 96);
  await sleep(600);
  await shot('multitasking.png');
  await closeWindow('calculator');
  await closeWindow('notes');
  await closeWindow('monitor');
  await sleep(450);

  // Settings panels and themes. The appearance pane opens with Midnight + Mint.
  await openFromRail('settings');
  await page.waitForSelector('.window[data-app="settings"] .wallpaper-option');
  await setTheme('midnight', 'mint');
  await shot('settings.png');
  await page.locator('.window[data-app="settings"] [data-stab="pet"]').click();
  await page.waitForSelector('.window[data-app="settings"] [data-spane="pet"]:not([hidden])');
  await shot('settings-riff.png');
  await page.locator('.window[data-app="settings"] [data-stab="taskbar"]').click();
  await page.waitForSelector('.window[data-app="settings"] [data-spane="taskbar"]:not([hidden])');
  await page.waitForSelector('#pinList .pin-row');
  await shot('settings-taskbar.png');
  await page.locator('.window[data-app="settings"] [data-stab="system"]').click();
  await page.waitForSelector('.window[data-app="settings"] [data-spane="system"]:not([hidden])');
  await page.waitForSelector('#settingsFacts .settings-fact');
  await shot('settings-system.png');
  await page.locator('.window[data-app="settings"] [data-stab="appearance"]').click();
  await page.waitForSelector('.window[data-app="settings"] [data-spane="appearance"]:not([hidden])');
  await closeWindow('settings');
  await sleep(450);
  await shot('theme-midnight.png');

  await openFromRail('settings');
  await page.waitForSelector('.window[data-app="settings"] .wallpaper-option');
  await setTheme('nebula', 'violet');
  await closeWindow('settings');
  await sleep(450);
  await shot('theme-nebula.png');

  await openFromRail('settings');
  await page.waitForSelector('.window[data-app="settings"] .wallpaper-option');
  await setTheme('graphite', 'rose');
  await closeWindow('settings');
  await sleep(450);
  await shot('theme-graphite.png');

  await openFromRail('settings');
  await page.waitForSelector('.window[data-app="settings"] .wallpaper-option');
  await setTheme('ember', 'amber');
  await closeWindow('settings');
  await sleep(450);
  await shot('theme-ember.png');

  await openFromRail('settings');
  await page.waitForSelector('.window[data-app="settings"] .wallpaper-option');
  await setTheme('glacier', 'orchid');
  await closeWindow('settings');
  await sleep(450);
  await shot('theme-glacier.png');

  await openFromRail('settings');
  await page.waitForSelector('.window[data-app="settings"] .wallpaper-option');
  await setTheme('aurora', 'sky');
  await closeWindow('settings');
  await sleep(300);

  // Compact laptop-sized layout.
  await page.setViewportSize({ width: 1024, height: 768 });
  await sleep(700);
  await shot('compact-1024.png');
  await page.setViewportSize({ width: 1440, height: 900 });

  if (pageErrors.length) throw new Error(`page errors: ${pageErrors.join(' | ')}`);
  if (consoleErrors.length) throw new Error(`console errors: ${consoleErrors.join(' | ')}`);
  if (server.exitCode !== null) throw new Error(`server exited early: ${serverLog}`);
  console.log(`\nGallery saved to ${path.relative(ROOT, SHOTS)}`);

  await browser.close();
  browser = null;
  server.kill('SIGTERM');
  await new Promise((resolve) => server.once('exit', resolve));
  server = null;
} catch (error) {
  exitCode = 1;
  console.error('\nGallery failed:', error);
} finally {
  try { if (browser) await browser.close(); } catch { /* ignore */ }
  try { if (server && server.exitCode === null) server.kill('SIGTERM'); } catch { /* ignore */ }
  fs.rmSync(tempRoot, { recursive: true, force: true });
}
process.exit(exitCode);
