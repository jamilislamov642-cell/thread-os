const { contextBridge, ipcRenderer } = require('electron');

const canPower = process.env.THREADOS_ALLOW_POWER === '1';

contextBridge.exposeInMainWorld('threadOS', {
  isElectron: true,
  canPower,
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node
  },
  openExternal: (url) => {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return Promise.resolve({ ok: false });
    return ipcRenderer.invoke('threados:open-external', url);
  },
  power: (action) => ipcRenderer.invoke('threados:power', action),
  onOpenUrl: (callback) => {
    const listener = (_event, url) => callback(url);
    ipcRenderer.on('threados:open-url', listener);
    return () => ipcRenderer.removeListener('threados:open-url', listener);
  }
});
