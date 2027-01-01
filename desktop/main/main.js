const os = require("node:os");
const path = require("node:path");
const { app, BrowserWindow, ipcMain, Menu, net, shell } = require("electron");
const { resolvePinnedUserDataPath } = require("./helpers/file-paths");
const { assertHttpUrl } = require("./helpers/url-utils");

// Pin platform-specific userData directory so renaming package.json never orphans user data.
app.setPath(
  "userData",
  resolvePinnedUserDataPath({
    platform: process.platform,
    env: process.env,
    homedir: os.homedir(),
    fallbackPath: app.getPath("userData")
  })
);



const auth = require("./auth");
const batchStaging = require("./batch-staging");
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
  mainWindow.on("close", (event) => {
    batchStaging.handleWindowCloseDuringBatch(event, mainWindow);
  });
  mainWindow.on("closed", () => {
    batchStaging.resetCloseGuard();
    mainWindow = null;
  });

}

function registerIpc() {
  ipcMain.handle("auth:getStatus", () => auth.getStatus());
  ipcMain.handle("auth:listProfiles", () => auth.listProfiles());
  ipcMain.handle("auth:selectProfile", (_event, identity) => auth.selectProfile(identity));
  ipcMain.handle("auth:signIn", (_event, instanceUrl, options) =>
    auth.signIn(instanceUrl, mainWindow, options)
  );
  ipcMain.handle("auth:switchAccount", () => auth.switchAccount());
  ipcMain.handle("auth:signOut", () => auth.signOut());

  ipcMain.handle("store:getRules", () => store.getRules());
  ipcMain.handle("store:saveRules", (_event, rules) => store.saveRules(rules));
  ipcMain.handle("store:getCourseNameCache", () => store.getCourseNameCache());
  ipcMain.handle("store:saveCourseNameCache", (_event, courseNamesById) =>
    store.saveCourseNameCache(courseNamesById)
  );
  ipcMain.handle("store:getUnorganizedDownloads", () => store.getUnorganizedDownloads());

  ipcMain.handle("canvas:getCourses", () => canvasApi.getCourses());
  ipcMain.handle("canvas:getCourseFileModules", (_event, courseId) =>
    canvasApi.getCourseFileModules(courseId)
  );

  ipcMain.handle("fs:pickDirectory", () => fsOps.pickDirectory(mainWindow));
  ipcMain.handle("fs:dirExists", (_event, dirPath) => fsOps.dirExists(dirPath));
  ipcMain.handle("fs:fileExistsInDir", (_event, dirPath, filename) =>
    fsOps.fileExistsInDir(dirPath, filename)
  );
  ipcMain.handle("fs:listFiles", (_event, dirPath) => fsOps.listFiles(dirPath));
  ipcMain.handle("fs:scanDefaultDownloads", () => fsOps.scanDefaultDownloads());
  ipcMain.handle("fs:downloadToDir", (_event, payload) => fsOps.downloadToDir(payload));
  ipcMain.handle("fs:cancelDownload", (_event, requestId) => fsOps.cancelDownload(requestId));
  ipcMain.handle("fs:downloadDefault", (_event, payload) => fsOps.downloadDefault(payload));
  ipcMain.handle("fs:openFileInDir", (_event, dirPath, filename) =>
    fsOps.openFileInDir(dirPath, filename)
  );
  ipcMain.handle("fs:showFileInDir", (_event, dirPath, filename) =>
    fsOps.showFileInDir(dirPath, filename)
  );

  ipcMain.handle("batch:createStaging", (_event, batchKey) =>
    batchStaging.createBatchStaging(batchKey)
  );
  ipcMain.handle("batch:commitStaging", (_event, batchKey, destDir) =>
    batchStaging.commitBatchStaging(batchKey, destDir)
  );
  ipcMain.handle("batch:discardStaging", (_event, batchKey) =>
    batchStaging.discardBatchStaging(batchKey)
  );
  ipcMain.handle("batch:promptCancel", () => batchStaging.promptCancelBatch(mainWindow));

  ipcMain.handle("external:openUrl", (_event, url) => shell.openExternal(assertHttpUrl(url)));
  ipcMain.handle("net:isOnline", () => net.isOnline());
}

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  await batchStaging.cleanupStaleStagingDirs();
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
