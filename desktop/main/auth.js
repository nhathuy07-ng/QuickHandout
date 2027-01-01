const fs = require("node:fs/promises");
const path = require("node:path");
const { app, BrowserWindow, net, safeStorage, session } = require("electron");
const { writeJsonAtomic } = require("./helpers/atomic-file");
const {
  getProfilePartition,
  normalizeUserId,
  resolveProfileDir
} = require("./helpers/file-paths");
const { buildCookieHeader, normalizeCanvasUrl } = require("./helpers/url-utils");

const PROFILE_META_FILE = "profile.json";
const AUTH_FILE = "auth.bin";
const TEMP_LOGIN_PARTITION = "canvas-login-temp";

let authState = {
  instanceUrl: null,
  userId: null,
  cookies: [],
  userName: null,
  insecureStorage: false,
  offlineFallback: false
};

function resetAuthState() {
  authState = {
    instanceUrl: null,
    userId: null,
    cookies: [],
    userName: null,
    insecureStorage: false,
    offlineFallback: false
  };
}

function profilesRootPath() {
  return path.join(app.getPath("userData"), "profiles");
}

function profileDirFor(identity) {
  return resolveProfileDir(app.getPath("userData"), identity);
}

function profileMetaPath(profileDir) {
  return path.join(profileDir, PROFILE_META_FILE);
}

function profileAuthPath(profileDir) {
  return path.join(profileDir, AUTH_FILE);
}

function formatCanvasUserName(user) {
  return user.name || user.short_name || `User #${user.id}`;
}

function deriveFallbackInstanceUrl(instanceDirName) {
  const hostPart = instanceDirName.replace(/_[0-9a-f]{8}$/i, "");
  return hostPart ? `https://${hostPart}` : "";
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

async function probeSelf(instanceUrl, cookies) {
  const headers = { Accept: "application/json" };
  if (cookies.length > 0) {
    headers.Cookie = buildCookieHeader(cookies);
  }
  let res;
  try {
    res = await fetch(`${instanceUrl}/api/v1/users/self`, { headers });
  } catch {
    return { status: "unreachable", user: null };
  }
  if (res.status === 401 || res.status === 403) {
    return { status: "unauthorized", user: null };
  }
  if (!res.ok) {
    return { status: "unreachable", user: null };
  }
  const user = await res.json().catch(() => null);
  if (user && typeof user.id === "number") {
    return { status: "ok", user };
  }
  return { status: "unreachable", user: null };
}

async function readProfileMeta(profileDir) {
  try {
    const raw = await fs.readFile(profileMetaPath(profileDir), "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function writeProfileMeta(profileDir, { instanceUrl, userId, userName, lastUsedAt }) {
  await writeJsonAtomic(
    profileMetaPath(profileDir),
    {
      instanceUrl,
      userId,
      userName,
      lastUsedAt: Number(lastUsedAt) || Date.now()
    },
    { spaces: 2 }
  );
}

async function readStoredAuthData(profileDir) {
  try {
    const raw = await fs.readFile(profileAuthPath(profileDir), "utf8");
    const envelope = JSON.parse(raw);

    if (envelope?.encrypted) {
      if (!safeStorage.isEncryptionAvailable()) return null;
      const decrypted = safeStorage.decryptString(Buffer.from(envelope.payload, "base64"));
      const data = JSON.parse(decrypted);
      return data && typeof data === "object" ? { data, insecureStorage: false } : null;
    }

    if (envelope?.payload && typeof envelope.payload === "object") {
      return { data: envelope.payload, insecureStorage: true };
    }

    return null;
  } catch {
    return null;
  }
}

async function persistProfileAuth(profileDir, { instanceUrl, userId, cookies, userName }) {
  const now = Date.now();
  const encrypted = safeStorage.isEncryptionAvailable();
  const payloadData = { instanceUrl, userId, cookies, userName, savedAt: now };

  const envelope = encrypted
    ? {
        encrypted: true,
        payload: safeStorage.encryptString(JSON.stringify(payloadData)).toString("base64")
      }
    : { encrypted: false, payload: payloadData };

  await writeProfileMeta(profileDir, { instanceUrl, userId, userName, lastUsedAt: now });
  await writeJsonAtomic(profileAuthPath(profileDir), envelope);
  return !encrypted;
}

async function seedPartitionCookies(partitionName, instanceUrl, cookies) {
  const targetSession = session.fromPartition(partitionName);
  for (const cookie of cookies) {
    try {
      const details = {
        url: instanceUrl,
        name: cookie.name,
        value: cookie.value,
        path: cookie.path || "/",
        secure: Boolean(cookie.secure),
        httpOnly: Boolean(cookie.httpOnly)
      };
      if (cookie.domain && !cookie.hostOnly) {
        details.domain = cookie.domain;
      }
      if (typeof cookie.expirationDate === "number") {
        details.expirationDate = cookie.expirationDate;
      }
      if (cookie.sameSite) {
        details.sameSite = cookie.sameSite;
      }
      await targetSession.cookies.set(details);
    } catch {
      // Ignore individual cookies rejected by Electron cookie setter.
    }
  }
}

async function listProfiles() {
  const root = profilesRootPath();
  let instanceDirs;
  try {
    instanceDirs = await fs.readdir(root, { withFileTypes: true });
  } catch (err) {
    if (err?.code === "ENOENT") return [];
    throw err;
  }

  const profiles = [];
  for (const instanceEntry of instanceDirs) {
    if (!instanceEntry.isDirectory()) continue;
    const instancePath = path.join(root, instanceEntry.name);
    let userDirs;
    try {
      userDirs = await fs.readdir(instancePath, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const userEntry of userDirs) {
      if (!userEntry.isDirectory() || !/^\d+$/.test(userEntry.name)) continue;
      const profileDir = path.join(instancePath, userEntry.name);
      const meta = await readProfileMeta(profileDir);
      const stored = await readStoredAuthData(profileDir);
      const authData = stored?.data;

      const userId =
        typeof meta?.userId === "number"
          ? meta.userId
          : typeof authData?.userId === "number"
            ? authData.userId
            : Number(userEntry.name);

      const rawInstanceUrl =
        meta?.instanceUrl || authData?.instanceUrl || deriveFallbackInstanceUrl(instanceEntry.name);
      if (!rawInstanceUrl) continue;

      let instanceUrl;
      try {
        instanceUrl = normalizeCanvasUrl(rawInstanceUrl);
      } catch {
        continue;
      }

      const userName = meta?.userName || authData?.userName || `User #${userId}`;
      const loggedIn = Boolean(Array.isArray(authData?.cookies) && authData.cookies.length > 0);
      const lastUsedAt = Math.max(Number(meta?.lastUsedAt) || 0, Number(authData?.savedAt) || 0);

      profiles.push({
        instanceUrl,
        userId,
        userName,
        loggedIn,
        lastUsedAt
      });
    }
  }

  return profiles.sort((a, b) => {
    if (b.lastUsedAt !== a.lastUsedAt) return b.lastUsedAt - a.lastUsedAt;
    return a.userName.localeCompare(b.userName);
  });
}

async function selectProfile({ instanceUrl, userId }) {
  let normalizedUrl;
  let normalizedUserId;
  try {
    normalizedUrl = normalizeCanvasUrl(instanceUrl);
    normalizedUserId = normalizeUserId(userId);
  } catch (err) {
    return { ok: false, error: err.message };
  }

  const profileDir = profileDirFor({ instanceUrl: normalizedUrl, userId: normalizedUserId });
  const meta = await readProfileMeta(profileDir);
  const stored = await readStoredAuthData(profileDir);
  const data = stored?.data;

  if (!stored || !Array.isArray(data?.cookies) || data.cookies.length === 0) {
    return {
      ok: false,
      needsReauth: true,
      instanceUrl: normalizedUrl,
      userId: normalizedUserId
    };
  }

  if (!net.isOnline()) {
    const userName = meta?.userName || data.userName || `User #${normalizedUserId}`;
    authState = {
      instanceUrl: normalizedUrl,
      userId: normalizedUserId,
      cookies: data.cookies,
      userName,
      insecureStorage: stored.insecureStorage,
      offlineFallback: true
    };
    await writeProfileMeta(profileDir, {
      instanceUrl: normalizedUrl,
      userId: normalizedUserId,
      userName,
      lastUsedAt: Date.now()
    }).catch(() => {});
    return { ok: true, offlineFallback: true };
  }

  const probe = await probeSelf(normalizedUrl, data.cookies);
  if (probe.status === "unreachable") {
    const userName = meta?.userName || data.userName || `User #${normalizedUserId}`;
    authState = {
      instanceUrl: normalizedUrl,
      userId: normalizedUserId,
      cookies: data.cookies,
      userName,
      insecureStorage: stored.insecureStorage,
      offlineFallback: true
    };
    await writeProfileMeta(profileDir, {
      instanceUrl: normalizedUrl,
      userId: normalizedUserId,
      userName,
      lastUsedAt: Date.now()
    }).catch(() => {});
    return { ok: true, offlineFallback: true };
  }

  if (probe.status === "unauthorized" || probe.user.id !== normalizedUserId) {
    await fs.rm(profileAuthPath(profileDir), { force: true }).catch(() => {});
    if (authState.instanceUrl === normalizedUrl && authState.userId === normalizedUserId) {
      resetAuthState();
    }
    return {
      ok: false,
      needsReauth: true,
      instanceUrl: normalizedUrl,
      userId: normalizedUserId
    };
  }

  const userName = formatCanvasUserName(probe.user);
  authState = {
    instanceUrl: normalizedUrl,
    userId: normalizedUserId,
    cookies: data.cookies,
    userName,
    insecureStorage: stored.insecureStorage,
    offlineFallback: false
  };
  await writeProfileMeta(profileDir, {
    instanceUrl: normalizedUrl,
    userId: normalizedUserId,
    userName,
    lastUsedAt: Date.now()
  }).catch(() => {});

  return { ok: true };
}

async function loadAuth() {
  resetAuthState();
  try {
    const profiles = await listProfiles();
    const mostRecentLoggedIn = profiles.find((p) => p.loggedIn);
    if (mostRecentLoggedIn) {
      await selectProfile({
        instanceUrl: mostRecentLoggedIn.instanceUrl,
        userId: mostRecentLoggedIn.userId
      });
    }
  } catch {
    resetAuthState();
  }

  return getStatus();
}

function getStatus() {
  return {
    signedIn: Boolean(
      authState.instanceUrl &&
        authState.userId != null &&
        authState.cookies.length > 0 &&
        authState.userName
    ),
    instanceUrl: authState.instanceUrl,
    userId: authState.userId,
    userName: authState.userName,
    insecureStorage: authState.insecureStorage,
    offlineFallback: authState.offlineFallback
  };
}

function getInstanceUrl() {
  return authState.instanceUrl;
}

function getProfileIdentity() {
  if (!authState.instanceUrl || authState.userId == null) {
    return null;
  }
  return {
    instanceUrl: authState.instanceUrl,
    userId: authState.userId
  };
}

function signIn(rawUrl, parentWindow, options = {}) {
  if (!net.isOnline()) {
    return Promise.resolve({
      ok: false,
      error: "You are offline. Connect to the internet to sign in."
    });
  }

  let instanceUrl;
  try {
    instanceUrl = normalizeCanvasUrl(rawUrl);
  } catch (err) {
    return Promise.resolve({ ok: false, error: err.message });
  }

  const expectedUserId =
    options && options.expectedUserId != null ? normalizeUserId(options.expectedUserId) : null;
  const partitionName =
    expectedUserId != null
      ? getProfilePartition({ instanceUrl, userId: expectedUserId })
      : TEMP_LOGIN_PARTITION;

  return new Promise((resolve) => {
    const canvasSession = session.fromPartition(partitionName);
    const preparePromise =
      partitionName === TEMP_LOGIN_PARTITION
        ? canvasSession.clearStorageData().catch(() => {})
        : Promise.resolve();

    preparePromise.then(() => {
      const loginWin = new BrowserWindow({
        width: 900,
        height: 700,
        autoHideMenuBar: true,
        parent: parentWindow || undefined,
        title: "Sign in to Canvas",
        webPreferences: {
          partition: partitionName,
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
          if (!currentUrl || new URL(currentUrl).origin !== instanceUrl) return;

          const cookies = await canvasSession.cookies.get({ url: instanceUrl });
          if (cookies.length === 0) return;

          const probe = await probeSelf(instanceUrl, cookies);
          if (probe.status !== "ok") return;
          const user = probe.user;

          finished = true;
          const userId = user.id;
          const userName = formatCanvasUserName(user);
          const targetPartition = getProfilePartition({ instanceUrl, userId });

          if (partitionName !== targetPartition) {
            await seedPartitionCookies(targetPartition, instanceUrl, cookies);
            if (partitionName === TEMP_LOGIN_PARTITION) {
              await canvasSession.clearStorageData().catch(() => {});
            }
          }

          const profileDir = profileDirFor({ instanceUrl, userId });
          const insecureStorage = await persistProfileAuth(profileDir, {
            instanceUrl,
            userId,
            cookies,
            userName
          });

          authState = {
            instanceUrl,
            userId,
            cookies,
            userName,
            insecureStorage,
            offlineFallback: false
          };

          loginWin.close();
          resolve({
            ok: true,
            instanceUrl: authState.instanceUrl,
            userId: authState.userId,
            userName: authState.userName,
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

      loginWin.loadURL(instanceUrl).catch((err) => {
        if (!finished) {
          finished = true;
          loginWin.close();
          resolve({ ok: false, error: err.message });
        }
      });
    });
  });
}

async function switchAccount() {
  resetAuthState();
}

async function signOut() {
  const identity = getProfileIdentity();
  resetAuthState();

  if (!identity) return;

  const profileDir = profileDirFor(identity);
  await fs.rm(profileAuthPath(profileDir), { force: true });
  const canvasSession = session.fromPartition(getProfilePartition(identity));
  await canvasSession.clearStorageData();
}

module.exports = {
  loadAuth,
  listProfiles,
  selectProfile,
  getStatus,
  getInstanceUrl,
  getProfileIdentity,
  getAuthHeaders,
  signIn,
  switchAccount,
  signOut
};
