const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  isElectron: true,
  getAppVersion: () => ipcRenderer.invoke("app:get-version"),
  setZoomLevel: (level) => ipcRenderer.invoke("window:set-zoom-level", level),
  controlWindow: (action) => ipcRenderer.invoke("window:control", action),
  openProject: (projectId) => {
    if (!["gti", "it"].includes(projectId)) return Promise.resolve(false);
    return ipcRenderer.invoke("projects:open", projectId);
  },
  notifyNewMessage: (payload) => {
    if (!payload || typeof payload !== "object") return;
    ipcRenderer.send("chat:new-message", {
      title: String(payload.title || "").slice(0, 100),
      body: String(payload.body || "").slice(0, 240),
      conversationId: String(payload.conversationId || "").slice(0, 120),
      messageId: String(payload.messageId || "").slice(0, 80),
    });
  },
  onOpenConversation: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, conversationId) => callback(conversationId);
    ipcRenderer.on("chat:open-conversation", listener);
    return () => ipcRenderer.removeListener("chat:open-conversation", listener);
  },
  checkForUpdates: () => ipcRenderer.invoke("updater:check"),
  installUpdate: () => ipcRenderer.invoke("updater:install"),
  remindLater: () => ipcRenderer.invoke("updater:remind-later"),
  onUpdateState: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, state) => callback(state);
    ipcRenderer.on("updater:state", listener);
    return () => ipcRenderer.removeListener("updater:state", listener);
  },
});
