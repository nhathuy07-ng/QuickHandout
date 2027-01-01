const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("qh", {
  auth: {
    getStatus: () => ipcRenderer.invoke("auth:getStatus"),
    listProfiles: () => ipcRenderer.invoke("auth:listProfiles"),
    selectProfile: (identity) => ipcRenderer.invoke("auth:selectProfile", identity),
    signIn: (instanceUrl, options) => ipcRenderer.invoke("auth:signIn", instanceUrl, options),
    switchAccount: () => ipcRenderer.invoke("auth:switchAccount"),
    signOut: () => ipcRenderer.invoke("auth:signOut")
  },
  store: {
    getRules: () => ipcRenderer.invoke("store:getRules"),
    saveRules: (rules) => ipcRenderer.invoke("store:saveRules", rules),
    getCourseNameCache: () => ipcRenderer.invoke("store:getCourseNameCache"),
    saveCourseNameCache: (courseNamesById) => ipcRenderer.invoke("store:saveCourseNameCache", courseNamesById),
    getUnorganizedDownloads: () => ipcRenderer.invoke("store:getUnorganizedDownloads")
  },
  canvas: {
    getCourses: () => ipcRenderer.invoke("canvas:getCourses"),
    getCourseFileModules: (courseId) => ipcRenderer.invoke("canvas:getCourseFileModules", courseId)
  },
  fs: {
    pickDirectory: () => ipcRenderer.invoke("fs:pickDirectory"),
    dirExists: (dirPath) => ipcRenderer.invoke("fs:dirExists", dirPath),
    fileExistsInDir: (dirPath, filename) => ipcRenderer.invoke("fs:fileExistsInDir", dirPath, filename),
    listFiles: (dirPath) => ipcRenderer.invoke("fs:listFiles", dirPath),
    scanDefaultDownloads: () => ipcRenderer.invoke("fs:scanDefaultDownloads"),
    downloadToDir: (payload) => ipcRenderer.invoke("fs:downloadToDir", payload),
    cancelDownload: (requestId) => ipcRenderer.invoke("fs:cancelDownload", requestId),
    downloadDefault: (payload) => ipcRenderer.invoke("fs:downloadDefault", payload),
    openFileInDir: (dirPath, filename) => ipcRenderer.invoke("fs:openFileInDir", dirPath, filename),
    showFileInDir: (dirPath, filename) => ipcRenderer.invoke("fs:showFileInDir", dirPath, filename)
  },
  batch: {
    createStaging: (batchKey) => ipcRenderer.invoke("batch:createStaging", batchKey),
    commitStaging: (batchKey, destDir) => ipcRenderer.invoke("batch:commitStaging", batchKey, destDir),
    discardStaging: (batchKey) => ipcRenderer.invoke("batch:discardStaging", batchKey),
    promptCancel: () => ipcRenderer.invoke("batch:promptCancel"),
    onExitPromptOpened: (callback) => {
      ipcRenderer.on("batch:exitPromptOpened", () => callback());
    },
    onExitPromptResult: (callback) => {
      ipcRenderer.on("batch:exitPromptResult", (_event, decision) => callback(decision));
    }
  },
  external: {
    openUrl: (url) => ipcRenderer.invoke("external:openUrl", url)
  },
  net: {
    isOnline: () => ipcRenderer.invoke("net:isOnline")
  }
});
