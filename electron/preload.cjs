const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("goodnotes", {
  platform: process.platform,
  version: "1.0.0",
  openPdfDialog: () => ipcRenderer.invoke("dialog:openPdf"),
  readPdfFromPath: (filePath) => ipcRenderer.invoke("pdf:readFromPath", filePath),
  exportPagesToPdf: () => ipcRenderer.invoke("pdf:exportPages"),
  onPrepareClose: (callback) => {
    const listener = () => callback();
    ipcRenderer.on("app:prepare-close", listener);
    return () => ipcRenderer.removeListener("app:prepare-close", listener);
  },
  reportReady: () => ipcRenderer.send("app:renderer-ready"),
  confirmClose: (allowClose) => ipcRenderer.send("app:close-decision", allowClose === true),
  setWindowTheme: (theme) => ipcRenderer.send("window:set-theme", theme === "dark" ? "dark" : "light"),
});
