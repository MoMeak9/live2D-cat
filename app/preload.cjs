const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  if (typeof callback !== 'function') throw new TypeError('A callback is required.');
  const listener = (_event, ...args) => callback(...args);
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.off(channel, listener);
  };
}

contextBridge.exposeInMainWorld('pet', Object.freeze({
  beginDrag: () => ipcRenderer.send('pet:begin-drag'),
  endDrag: () => ipcRenderer.send('pet:end-drag'),
  hide: () => ipcRenderer.send('pet:hide'),
  openMenu: () => ipcRenderer.send('pet:open-menu'),
  setInteractive: (enable) => ipcRenderer.send('pet:set-interactive', enable),
  getSkin: () => ipcRenderer.sendSync('pet:get-skin'),
  onCursorMoved: (callback) => {
    const unsubscribe = subscribe('pet:cursor-moved', callback);
    ipcRenderer.send('pet:sync-cursor');
    return unsubscribe;
  },
  onTypingRequested: (callback) => subscribe('pet:typing-requested', callback),
  onInputActivity: (callback) => subscribe('pet:input-activity', callback),
  onStretchRequested: (callback) => subscribe('pet:stretch-requested', callback),
  onSkinChanged: (callback) => subscribe('pet:skin-changed', callback),
}));
