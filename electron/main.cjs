const { app, BrowserWindow, ipcMain, shell, session, dialog } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { spawn } = require('node:child_process');

const APP_ROOT = path.resolve(__dirname, '..');
const KIOSK = process.env.THREADOS_KIOSK === '1' || process.argv.includes('--kiosk');
const ALLOW_POWER = process.env.THREADOS_ALLOW_POWER === '1';

app.setName('Thread OS');
// On the live system this points at the persistent data volume so browser cookies
// and window storage survive a restart along with notes, files, and preferences.
if (process.env.THREADOS_USER_DATA_DIR) {
  const userDataDir = path.resolve(process.env.THREADOS_USER_DATA_DIR);
  fs.mkdirSync(userDataDir, { recursive: true });
  app.setPath('userData', userDataDir);
}
if (process.env.THREADOS_DISABLE_GPU === '1') {
  app.disableHardwareAcceleration();
  app.commandLine.appendSwitch('disable-gpu');
}

let mainWindow = null;
let service = null;
let serverUrl = null;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

async function startService() {
  const moduleUrl = pathToFileURL(path.join(APP_ROOT, 'server', 'index.js')).href;
  const { createThreadServer } = await import(moduleUrl);
  const instance = createThreadServer();
  const port = await instance.listen({ port: Number(process.env.THREADOS_PORT || 0), host: '127.0.0.1' });
  return { instance, url: `http://127.0.0.1:${port}/` };
}

function browserUserAgent(browserSession) {
  const base = browserSession.getUserAgent();
  // Remove Electron and app tokens so public sites see a standard Chromium browser.
  return base.replace(/\s(?:Electron|ThreadOS|Thread OS|thread-os)\/[^\s]+/gi, '');
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: Number(process.env.THREADOS_WIDTH) || 1440,
    height: Number(process.env.THREADOS_HEIGHT) || 900,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    frame: false,
    kiosk: KIOSK,
    fullscreen: KIOSK,
    backgroundColor: '#050710',
    title: 'Thread OS',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webviewTag: true,
      spellcheck: false
    }
  });

  mainWindow.setMenu(null);
  mainWindow.setMenuBarVisibility(false);

  // The shell itself may only display the local Thread OS service.
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!serverUrl || !url.startsWith(serverUrl)) event.preventDefault();
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  // The embedded webview is a locked-down guest: no preload, no Node, sandboxed.
  mainWindow.webContents.on('will-attach-webview', (event, webPreferences, params) => {
    delete webPreferences.preload;
    webPreferences.nodeIntegration = false;
    webPreferences.contextIsolation = true;
    webPreferences.sandbox = true;
    webPreferences.webSecurity = true;
    if (params.src && params.src !== 'about:blank' && !/^https?:\/\//i.test(params.src)) {
      event.preventDefault();
    }
  });

  mainWindow.webContents.on('did-attach-webview', (_event, webContents) => {
    webContents.setWindowOpenHandler(({ url }) => {
      // Links that ask for a new tab are redirected into the one in-app Browser window.
      if (/^https?:\/\//i.test(url) && mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('threados:open-url', url);
      }
      return { action: 'deny' };
    });
    webContents.on('will-navigate', (event, url) => {
      if (!/^https?:\/\//i.test(url) && url !== 'about:blank') event.preventDefault();
    });
  });

  const browserSession = session.fromPartition('persist:threados-browser');
  browserSession.setUserAgent(browserUserAgent(browserSession));
  browserSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.show();
    if (KIOSK) mainWindow.setKiosk(true);
    mainWindow.focus();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  await mainWindow.loadURL(`${serverUrl}?desktop=electron`);
}

function registerIpc() {
  ipcMain.handle('threados:open-external', async (_event, url) => {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) {
      return { ok: false, error: 'Only web links can open in the system browser.' };
    }
    try {
      await shell.openExternal(url);
      return { ok: true };
    } catch {
      return { ok: false, error: 'No system browser is available. Pages open inside this Browser window instead.' };
    }
  });

  ipcMain.handle('threados:power', async (_event, action) => {
    if (!ALLOW_POWER) throw new Error('Power controls are only enabled in the Thread OS system session.');
    if (action !== 'restart' && action !== 'shutdown') throw new Error('Unknown power action.');
    const command = action === 'restart' ? 'reboot' : 'poweroff';
    await new Promise((resolve, reject) => {
      const child = spawn(command, [], { detached: true, stdio: 'ignore' });
      child.once('error', (error) => reject(new Error(`${command} failed: ${error.message}`)));
      child.once('spawn', () => {
        child.unref();
        resolve();
      });
    });
    return { ok: true };
  });
}

app.whenReady().then(async () => {
  try {
    const started = await startService();
    service = started.instance;
    serverUrl = started.url;
    registerIpc();
    await createWindow();
  } catch (error) {
    console.error('[threados] Electron failed to start:', error);
    if (app.isReady()) {
      dialog.showErrorBox('Thread OS could not start', `${error.message}\n\nMake sure port access is allowed, then start Thread OS again.`);
    }
    app.quit();
  }
});

app.on('window-all-closed', async () => {
  try { if (service) await service.close(); } catch { /* service already stopped */ }
  app.quit();
});

app.on('activate', async () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    try {
      if (!service) {
        const started = await startService();
        service = started.instance;
        serverUrl = started.url;
      }
      await createWindow();
    } catch (error) {
      console.error('[threados] Could not reopen the window:', error);
    }
  }
});

app.on('before-quit', () => {
  try { if (service) service.close(); } catch { /* best effort */ }
});

process.on('uncaughtException', (error) => {
  console.error('[threados] Uncaught error:', error);
});
