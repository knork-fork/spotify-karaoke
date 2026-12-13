const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('karaoke', {
  onStatus: (cb) => ipcRenderer.on('status', (_e, s) => cb(s)),
  toggleMute: () => ipcRenderer.send('toggle-mute'),
});
