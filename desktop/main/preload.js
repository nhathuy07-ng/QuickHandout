const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("qh", {
  auth: {
    getStatus: () => ipcRenderer.invoke("auth:getStatus"),
    signIn: (baseUrl) => ipcRenderer.invoke("auth:signIn", baseUrl),
    signOut: () => ipcRenderer.invoke("auth:signOut")
  },
  store: {
    getRules: () => ipcRenderer.invoke("store:getRules"),
    saveRules: (rules) => ipcRenderer.invoke("store:saveRules", rules),
    getBookmarks: () => ipcRenderer.invoke("store:getBookmarks"),
    saveBookmarks: (bookmarks) => ipcRenderer.invoke("store:saveBookmarks", bookmarks),
    getCourseNames: () => ipcRenderer.invoke("store:getCourseNames"),
    saveCourseNames: (names) => ipcRenderer.invoke("store:saveCourseNames", names)
  },
  canvas: {
    getCourses: () => ipcRenderer.invoke("canvas:getCourses"),
    getCourseFileModules: (courseId) => ipcRenderer.invoke("canvas:getCourseFileModules", courseId)
  },
  fs: {
    pickDirectory: () => ipcRenderer.invoke("fs:pickDirectory"),
    dirExists: (dirPath) => ipcRenderer.invoke("fs:dirExists", dirPath),
    listFiles: (dirPath) => ipcRenderer.invoke("fs:listFiles", dirPath),
    downloadToDir: (payload) => ipcRenderer.invoke("fs:downloadToDir", payload),
    downloadDefault: (payload) => ipcRenderer.invoke("fs:downloadDefault", payload),
    openFile: (filePath) => ipcRenderer.invoke("fs:openFile", filePath),
    showInFolder: (filePath) => ipcRenderer.invoke("fs:showInFolder", filePath)
  },
  external: {
    openUrl: (url) => ipcRenderer.invoke("external:openUrl", url)
  }
});
