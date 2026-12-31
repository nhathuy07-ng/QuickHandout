const fs = require("node:fs/promises");
const path = require("node:path");
const { app, BrowserWindow, net, safeStorage, session } = require("electron");
const { writeJsonAtomic } = require("./helpers/atomic-file");
const { buildCookieHeader, normalizeCanvasUrl } = require("./helpers/url-utils");

const CANVAS_PARTITION = "persist:canvas";

let authState = {
  baseUrl: null,
  cookies: [],
  userName: null,
  insecureStorage: false
};

function authFilePath() {
  return path.join(app.getPath("userData"), "auth.bin");
}

function formatCanvasUserName(user) {
  return user.name || user.short_name || `User #${user.id}`;
}

function getAuthHeaders(extra = {}) {
  const headers = {
    Accept: "application/json",
    ...extra
  };
  if (authState.cookies.length > 0) {
    headers.Cookie = buildCookieHeader(authState.cookies);
    const csrf = authState.cookies.find((c) => c.name === "_csrf_token");
    if (csrf?.value) {
      headers["X-CSRF-Token"] = decodeURIComponent(csrf.value);
    }
  }
  return headers;
}

async function probeSelf(baseUrl, cookies) {
  const headers = { Accept: "application/json" };
  if (cookies.length > 0) {
    headers.Cookie = buildCookieHeader(cookies);
  }
  const res = await fetch(`${baseUrl}/api/v1/users/self`, { headers });
  if (!res.ok) return null;
  const user = await res.json().catch(() => null);
  return user && typeof user.id === "number" ? user : null;
}

async function persistAuth(baseUrl, cookies, userName = null) {
  const savedAt = Date.now();
  const encrypted = safeStorage.isEncryptionAvailable();

  const envelope = encrypted
    ? {
        encrypted: true,
        payload: safeStorage.encryptString(
          JSON.stringify({ baseUrl, cookies, userName, savedAt })
        ).toString("base64")
      }
    : { encrypted: false, payload: { baseUrl, cookies, userName, savedAt } };

  await writeJsonAtomic(authFilePath(), envelope);
  return !encrypted;
}

async function readStoredAuthData() {
  const raw = await fs.readFile(authFilePath(), "utf8");
  const envelope = JSON.parse(raw);

  if (envelope?.encrypted) {
    if (!safeStorage.isEncryptionAvailable()) return null;
    const decrypted = safeStorage.decryptString(Buffer.from(envelope.payload, "base64"));
    return { data: JSON.parse(decrypted), insecureStorage: false };
  }

  if (envelope?.payload) {
    return { data: envelope.payload, insecureStorage: true };
  }

  return null;
}

async function loadAuth() {
  try {
    const stored = await readStoredAuthData();
    const data = stored?.data;
    if (!stored || !data?.baseUrl || !Array.isArray(data?.cookies)) {
      return getStatus();
    }

    if (!net.isOnline()) {
      authState = {
        baseUrl: data.baseUrl,
        cookies: data.cookies,
        userName: data.userName || "Offline session",
        insecureStorage: stored.insecureStorage
      };
      return getStatus();
    }

    const user = await probeSelf(data.baseUrl, data.cookies).catch(() => null);
    authState = user
      ? {
          baseUrl: data.baseUrl,
          cookies: data.cookies,
          userName: formatCanvasUserName(user),
          insecureStorage: stored.insecureStorage
        }
      : {
          baseUrl: data.baseUrl,
          cookies: [],
          userName: null,
          insecureStorage: stored.insecureStorage
        };
  } catch (err) {
    if (err?.code !== "ENOENT") {
      authState = { baseUrl: null, cookies: [], userName: null, insecureStorage: false };
    }
  }

  return getStatus();
}

function getStatus() {
  return {
    signedIn: Boolean(authState.baseUrl && authState.cookies.length > 0 && authState.userName),
    baseUrl: authState.baseUrl,
    userName: authState.userName,
    insecureStorage: authState.insecureStorage
  };
}

function getBaseUrl() {
  return authState.baseUrl;
}

function signIn(rawUrl, parentWindow) {
  let baseUrl;
  try {
    baseUrl = normalizeCanvasUrl(rawUrl);
  } catch (err) {
    return Promise.resolve({ ok: false, error: err.message });
  }

  return new Promise((resolve) => {
    const canvasSession = session.fromPartition(CANVAS_PARTITION);
    const loginWin = new BrowserWindow({
      width: 900,
      height: 700,
      autoHideMenuBar: true,
      parent: parentWindow || undefined,
      title: "Sign in to Canvas",
      webPreferences: {
        partition: CANVAS_PARTITION,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    });
    loginWin.setMenuBarVisibility(false);

    let finished = false;
    let checking = false;

    async function tryCapture() {
      if (finished || checking) return;
      checking = true;
      try {
        const currentUrl = loginWin.webContents.getURL();
        if (!currentUrl || new URL(currentUrl).origin !== baseUrl) return;

        const cookies = await canvasSession.cookies.get({ url: baseUrl });
        if (cookies.length === 0) return;

        const user = await probeSelf(baseUrl, cookies);
        if (!user) return;

        finished = true;
        const userName = formatCanvasUserName(user);
        const insecureStorage = await persistAuth(baseUrl, cookies, userName);
        authState = {
          baseUrl,
          cookies,
          userName,
          insecureStorage
        };

        loginWin.close();
        resolve({
          ok: true,
          userName: authState.userName,
          baseUrl: authState.baseUrl,
          insecureStorage
        });
      } catch {
        // Ignore transient navigation/network failures while user is signing in.
      } finally {
        checking = false;
      }
    }

    loginWin.webContents.on("did-finish-load", tryCapture);
    loginWin.webContents.on("did-navigate", tryCapture);

    loginWin.on("closed", () => {
      if (!finished) {
        finished = true;
        resolve({ ok: false, error: "Sign-in cancelled." });
      }
    });

    loginWin.loadURL(baseUrl).catch((err) => {
      if (!finished) {
        finished = true;
        loginWin.close();
        resolve({ ok: false, error: err.message });
      }
    });
  });
}

async function signOut() {
  authState = { baseUrl: null, cookies: [], userName: null, insecureStorage: false };
  await fs.rm(authFilePath(), { force: true });
  const canvasSession = session.fromPartition(CANVAS_PARTITION);
  await canvasSession.clearStorageData();
}

module.exports = {
  loadAuth,
  getStatus,
  getBaseUrl,
  getAuthHeaders,
  signIn,
  signOut
};
