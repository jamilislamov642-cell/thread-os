/**
 * Thread OS Electron session test.
 *
 * Verifies the real Electron wrapper: preload bridge, isolated renderer, embedded
 * Browser webview, clean webview user agent, in-app popup routing, and no extra
 * OS windows. It loads a local Thread OS endpoint inside the webview so the test
 * does not depend on the public internet.
 *
 * Needs a graphical display. On a headless Linux machine, start Xvfb first and
 * pass its display, for example:
 *   Xvfb :98 -screen 0 1440x900x24 &
 *   DISPLAY=:98 npm run test:electron
 * Without DISPLAY / WAYLAND_DISPLAY the test prints a skip notice and exits 0.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import electronPath from 'electron';
import { _electron as electron } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, 'docs', 'screenshots', 'threados');
fs.mkdirSync(SHOTS, { recursive: true });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const step = async (label, fn) => {
  process.stdout.write(`• ${label} ... `);
  await fn();
  console.log('ok');
};

if (process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) {
  console.log('[threados] Electron test skipped: no DISPLAY or WAYLAND_DISPLAY is set. Start Xvfb or run on a desktop, then run "npm run test:electron" again.');
  process.exit(0);
}
if (!fs.existsSync(electronPath)) {
  console.error('[threados] Electron binary is missing. Run "npm ci" and "node node_modules/electron/install.js", then try again.');
  process.exit(1);
}

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'threados-electron-test-'));
let app = null;
let exitCode = 0;

try {
  const env = {
    ...process.env,
    THREADOS_DATA_DIR: path.join(tempRoot, 'data'),
    THREADOS_FILES_DIR: path.join(tempRoot, 'Files'),
    THREADOS_USER_DATA_DIR: path.join(tempRoot, 'electron-data'),
    THREADOS_DISABLE_GPU: '1',
    THREADOS_WIDTH: '1440',
    THREADOS_HEIGHT: '900'
  };
  // Use the local shared libraries under tools/ when the host lacks them.
  const localLibs = path.join(ROOT, 'tools', 'lib');
  if (fs.existsSync(path.join(localLibs, 'libnss3.so'))) {
    env.LD_LIBRARY_PATH = [localLibs, env.LD_LIBRARY_PATH].filter(Boolean).join(':');
    const localShare = path.join(ROOT, 'tools', 'root', 'usr', 'share');
    if (fs.existsSync(localShare)) env.XDG_DATA_DIRS = localShare;
  }

  app = await electron.launch({
    executablePath: electronPath,
    args: ['electron/main.cjs', '--no-sandbox', '--disable-gpu'],
    cwd: ROOT,
    env,
    timeout: 60000
  });
  const page = await app.firstWindow({ timeout: 60000 });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.waitForFunction(() => !document.body.classList.contains('booting'), null, { timeout: 25000 });
  await sleep(450);
  const origin = new URL(page.url()).origin;

  await step('preload bridge is present, renderer is isolated, and power is hidden in dev', async () => {
    const info = await page.evaluate(() => ({
      isElectron: window.threadOS?.isElectron === true,
      canPower: window.threadOS?.canPower,
      hasRequire: typeof window.require !== 'undefined',
      hasProcess: typeof window.process !== 'undefined',
      hasOnOpenUrl: typeof window.threadOS?.onOpenUrl === 'function',
      electronVersion: window.threadOS?.versions?.electron,
      title: document.title,
      powerHidden: document.querySelector('#powerWrap')?.hidden === true
    }));
    assert.equal(info.isElectron, true);
    assert.equal(info.canPower, false);
    assert.equal(info.hasRequire, false);
    assert.equal(info.hasProcess, false);
    assert.equal(info.hasOnOpenUrl, true);
    assert.ok(info.electronVersion);
    assert.match(info.title, /Thread OS/);
    assert.equal(info.powerHidden, true);
    await page.screenshot({ path: path.join(SHOTS, 'electron.png'), animations: 'disabled' });
  });

  await step('embedded Browser webview loads a local page with a clean user agent', async () => {
    const target = `${origin}/api/health`;
    await page.locator('.rail-btn[data-app="browser"]').click();
    await page.waitForSelector('.window[data-app="browser"] .browser-search');
    await sleep(400);
    assert.equal(await page.locator('.window[data-app="browser"] .browser-mode').textContent(), 'IN APP');
    await page.locator('#browserSearchInput').fill(target);
    await page.locator('#browserSearchInput').press('Enter');
    await page.waitForSelector('#browserView', { timeout: 10000 });
    await page.waitForFunction(() => {
      const input = document.querySelector('#browserInput');
      const loading = document.querySelector('#browserLoading');
      const error = document.querySelector('#browserError');
      return input?.value === new URL(location.origin).origin + '/api/health' && loading?.hidden && error?.hidden;
    }, null, { timeout: 15000 });
    await sleep(300);

    const guests = await app.evaluate(async ({ webContents }) => {
      const guest = webContents.getAllWebContents().find((item) => item.getType() === 'webview');
      if (!guest) return null;
      return {
        url: guest.getURL(),
        title: guest.getTitle(),
        userAgent: await guest.executeJavaScript('navigator.userAgent'),
        types: webContents.getAllWebContents().map((item) => item.getType())
      };
    });
    assert.ok(guests, 'a webview guest should exist');
    assert.equal(guests.url, target);
    assert.deepEqual(guests.types, ['webview', 'window']);
    assert.doesNotMatch(guests.userAgent, /Electron|ThreadOS|thread-os/i, `webview UA should look like plain Chromium: ${guests.userAgent}`);
    assert.match(guests.userAgent, /Chrome\/\d+/);
    assert.match(await page.locator('.window[data-app="browser"] .window-title').textContent(), /Browser|127\.0\.0\.1|health/);
    await page.screenshot({ path: path.join(SHOTS, 'electron-browser.png'), animations: 'disabled' });
  });

  await step('a target=_blank / window.open request opens inside the same Browser webview, not a new window', async () => {
    const beforeUrl = await app.evaluate(({ webContents }) => webContents.getAllWebContents().find((item) => item.getType() === 'webview')?.getURL());
    const popupTarget = `${new URL(beforeUrl).origin}/api/health?from=popup`;
    const result = await app.evaluate(async ({ webContents }, target) => {
      const guest = webContents.getAllWebContents().find((item) => item.getType() === 'webview');
      await guest.executeJavaScript(`window.open(${JSON.stringify(target)}, '_blank'); 'requested';`, true);
      await new Promise((resolve) => setTimeout(resolve, 1800));
      return {
        types: webContents.getAllWebContents().map((item) => item.getType()),
        urls: webContents.getAllWebContents().filter((item) => item.getType() === 'webview').map((item) => item.getURL())
      };
    }, popupTarget);
    assert.deepEqual(result.types, ['webview', 'window'], 'no extra Electron window should be created');
    assert.deepEqual(result.urls, [popupTarget]);
    await page.waitForFunction(() => document.querySelector('#browserInput')?.value.includes('from=popup'), null, { timeout: 8000 });
    await sleep(300);
    const address = await page.locator('#browserInput').inputValue();
    assert.equal(address, popupTarget);
  });

  await step('no uncaught errors occurred in the renderer', async () => {
    assert.equal(pageErrors.length, 0, `page errors: ${pageErrors.join(' | ')}`);
  });

  await app.close();
  app = null;
  console.log('\nElectron session test passed.');
} catch (error) {
  exitCode = 1;
  console.error('\nElectron session test failed:', error);
} finally {
  try { if (app) await app.close(); } catch { /* ignore */ }
  fs.rmSync(tempRoot, { recursive: true, force: true });
}
process.exit(exitCode);
