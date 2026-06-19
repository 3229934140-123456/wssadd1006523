const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
  exportReport: (data) => ipcRenderer.invoke('export-report', data)
})
