const os = require("node:os");
const path = require("node:path");
const { app, BrowserWindow, ipcMain, Menu, shell } = require("electron");

// Pin platform-specific userData directory so renaming package.json never orphans user data.
function resolvePinnedUserDataPath() {
  switch (process.platform) {
    case "linux": {
      const configHome = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config");
      return path.join(configHome, "quickhandout");
    }
    case "darwin":
      return path.join(os.homedir(), "Library", "Application Support", "QuickHandout");
    case "win32": {
      const appData = process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming");
      return path.join(appData, "QuickHandout");
    }
    default:
      return app.getPath("userData");
  }
}

app.setPath("userData", resolvePinnedUserDataPath());

const auth = require("./auth");
const canvasApi = require("./canvas-api");
const fsOps = require("./fs");
const store = require("./store");

let mainWindow = null;

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 620,
    height: 720,
    autoHideMenuBar: true,
    title: "QuickHandout",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  mainWindow.setMenuBarVisibility(false);

  mainWindow.loadFile(path.join(__dirname, "..", "renderer", "index.html"));
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function registerIpc() {
  ipcMain.handle("auth:getStatus", () => auth.getStatus());
  ipcMain.handle("auth:signIn", (_event, baseUrl) => auth.signIn(baseUrl, mainWindow));
  ipcMain.handle("auth:signOut", () => auth.signOut());

  ipcMain.handle("store:getRules", () => store.getRules());
  ipcMain.handle("store:saveRules", (_event, rules) => store.saveRules(rules));
  ipcMain.handle("store:getBookmarks", () => store.getBookmarks());
  ipcMain.handle("store:saveBookmarks", (_event, bookmarks) => store.saveBookmarks(bookmarks));
  ipcMain.handle("store:getCourseNames", () => store.getCourseNames());
  ipcMain.handle("store:saveCourseNames", (_event, names) => store.saveCourseNames(names));

  ipcMain.handle("canvas:getCourses", () => canvasApi.getCourses());
  ipcMain.handle("canvas:getCourseFileModules", (_event, courseId) =>
    canvasApi.getCourseFileModules(courseId)
  );

  ipcMain.handle("fs:pickDirectory", () => fsOps.pickDirectory(mainWindow));
  ipcMain.handle("fs:dirExists", (_event, dirPath) => fsOps.dirExists(dirPath));
  ipcMain.handle("fs:listFiles", (_event, dirPath) => fsOps.listFiles(dirPath));
  ipcMain.handle("fs:downloadToDir", (_event, payload) => fsOps.downloadToDir(payload));
  ipcMain.handle("fs:downloadDefault", (_event, payload) => fsOps.downloadDefault(payload));
  ipcMain.handle("fs:openFile", (_event, filePath) => fsOps.openFile(filePath));
  ipcMain.handle("fs:showInFolder", (_event, filePath) => fsOps.showInFolder(filePath));

  ipcMain.handle("external:openUrl", (_event, url) => {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error("Refusing to open non-HTTP(S) URL.");
    }
    return shell.openExternal(parsed.toString());
  });
}

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  await auth.loadAuth();
  registerIpc();
  createMainWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
