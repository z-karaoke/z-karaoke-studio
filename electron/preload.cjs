const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('zk', {
  info: () => ipcRenderer.invoke('app:info'),
  openFile: (opts) => ipcRenderer.invoke('dialog:openFile', opts),
  pathForFile: (file) => webUtils.getPathForFile(file),
  showInFolder: (p) => ipcRenderer.invoke('shell:show', p),
  writeText: (file, text) => ipcRenderer.invoke('file:writeText', { file, text }),
  exists: (p) => ipcRenderer.invoke('file:exists', p),
  createProject: (meta) => ipcRenderer.invoke('project:create', meta),
  saveProject: (dir, data) => ipcRenderer.invoke('project:save', { dir, data }),
  openProject: () => ipcRenderer.invoke('project:open'),
  loadProject: (dir) => ipcRenderer.invoke('project:load', dir),
  recentProjects: () => ipcRenderer.invoke('project:recent'),
  runEngine: (jobId, command, args) => ipcRenderer.invoke('engine:run', { jobId, command, args }),
  cancelJob: (jobId) => ipcRenderer.invoke('job:cancel', jobId),
  detectQsv: () => ipcRenderer.invoke('render:detectQsv'),
  render: (spec) => ipcRenderer.invoke('render:start', spec),
  onJob: (cb) => {
    const fn = (_e, ev) => cb(ev);
    ipcRenderer.on('job:event', fn);
    return () => ipcRenderer.removeListener('job:event', fn);
  },
});
