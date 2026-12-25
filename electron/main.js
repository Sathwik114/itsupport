const fs = require("node:fs");
const http = require("node:http");
const https = require("node:https");
const path = require("node:path");
<<<<<<< HEAD
const {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  powerMonitor,
  safeStorage,
  screen,
  session,
  shell,
} = require("electron");
=======
const { app, BrowserWindow, ipcMain, Menu, powerMonitor, screen, session, shell } = require("electron");
>>>>>>> 7b85916816749a7ab13f4dc602da26a2aae54e1d
const {
  APP_NAME,
  APP_ID,
  APP_URL,
  APP_ORIGIN,
  SESSION_PARTITION,
  MESSAGE_POLL_INTERVAL_MS,
  ICON_PATH,
} = require("./config");
const { createAppTray } = require("./tray");
const { initUpdater } = require("./updater");
const { showMessageNotification } = require("./notifications");

let mainWindow = null;
let tray = null;
let updater = null;
let isQuitting = false;
let pollTimer = null;
let connectivityTimer = null;
let connectivityCheckInFlight = false;
let consecutiveConnectivityFailures = 0;

// Background notification tracking
let pollerInitialized = false;
let lastKnownMessages = new Map(); // conversationId -> { unreadCount, lastMessageId, lastTimestamp }
let lastKnownRequestIds = new Set();
let recentlyNotifiedKeys = new Map(); // key -> timestamp

const DEFAULT_WINDOW_WIDTH = 1280;
const DEFAULT_WINDOW_HEIGHT = 820;

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    focusMainWindow();
  });
}

function setIsQuitting(value) {
  isQuitting = Boolean(value);
}

function getMainWindow() {
  return mainWindow;
}

function focusMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow();
    return;
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  if (!mainWindow.isVisible()) {
    mainWindow.show();
  }
  mainWindow.focus();
}

function openConversationInApp(conversationId) {
  focusMainWindow();
  if (!conversationId || !mainWindow || mainWindow.isDestroyed()) return;

  const sendOpen = () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("chat:open-conversation", conversationId);
    }
  };

  if (mainWindow.webContents.isLoading()) {
    mainWindow.webContents.once("did-finish-load", sendOpen);
  } else {
    sendOpen();
  }
}

function pruneNotifiedKeys() {
  const now = Date.now();
  for (const [key, ts] of recentlyNotifiedKeys.entries()) {
    if (now - ts > 60_000) {
      recentlyNotifiedKeys.delete(key);
    }
  }
}

function notifyOnce(dedupeKey, { title, body, conversationId }) {
  pruneNotifiedKeys();
  if (dedupeKey && recentlyNotifiedKeys.has(dedupeKey)) {
    return;
  }
  if (dedupeKey) {
    recentlyNotifiedKeys.set(dedupeKey, Date.now());
  }

  showMessageNotification({
    title: title || APP_NAME,
    body: body || "You have a new message.",
    onClick: () => openConversationInApp(conversationId),
  });
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: DEFAULT_WINDOW_WIDTH,
    height: DEFAULT_WINDOW_HEIGHT,
    minWidth: 960,
    minHeight: 640,
    title: APP_NAME,
    icon: ICON_PATH,
    ...(process.platform === "win32"
      ? {
          titleBarStyle: "hidden",
          titleBarOverlay: {
            color: "#f3f4f6",
            symbolColor: "#334155",
            height: 32,
          },
        }
      : {}),
    show: false,
    autoHideMenuBar: true,
    backgroundColor: "#0b141a",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      partition: SESSION_PARTITION,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  mainWindow.once("ready-to-show", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
    }
  });

  // Hide to tray when user closes the window unless explicitly exiting/updating
  mainWindow.on("close", (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  // Restrict navigation to the trusted app origin only
  mainWindow.webContents.on("will-navigate", (event, targetUrl) => {
    try {
      const parsed = new URL(targetUrl);
      if (parsed.origin !== APP_ORIGIN) {
        event.preventDefault();
        if (parsed.protocol === "https:" || parsed.protocol === "http:") {
          shell.openExternal(targetUrl);
        }
      }
    } catch {
      event.preventDefault();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.origin === APP_ORIGIN) {
        return { action: "allow" };
      }
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        shell.openExternal(url);
      }
    } catch {
      // Ignore malformed URLs
    }
    return { action: "deny" };
  });

  mainWindow.webContents.on("before-input-event", (event, input) => {
    const ctrlOrCmd = input.control || input.meta;
    const key = (input.key || "").toLowerCase();
    const shortcutKey =
      input.code === "KeyG" ? "g" : input.code === "KeyI" ? "i" : key;

    if (ctrlOrCmd && !input.shift && !input.alt && (shortcutKey === "r" || input.code === "KeyR")) {
      event.preventDefault();
      mainWindow.webContents.reload();
      return;
    }

    if (ctrlOrCmd && !input.alt && !input.shift && ["g", "i"].includes(shortcutKey)) {
      event.preventDefault();
      shell.openExternal(
        shortcutKey === "g"
          ? "http://10.40.10.105/"
          : "http://10.40.10.125:8005/itweb"
      );
      return;
    }

    // Block browser-like shortcuts (devtools, print, back/forward)
    if (
      key === "f5" ||
      key === "f12" ||
      (ctrlOrCmd && key === "p") ||
      (ctrlOrCmd && input.shift && (["j", "c", "r"].includes(key) || input.code === "KeyR")) ||
      (input.alt && ["arrowleft", "arrowright"].includes(key))
    ) {
      event.preventDefault();
    }
  });

  mainWindow.webContents.on("context-menu", (_event, params) => {
    const template = [];
    if (params.isEditable) {
      template.push(
        { role: "cut", enabled: params.editFlags.canCut },
        { role: "copy", enabled: params.editFlags.canCopy },
        { role: "paste", enabled: params.editFlags.canPaste },
        { type: "separator" },
        { role: "selectAll", enabled: params.editFlags.canSelectAll }
      );
    } else if (params.selectionText && params.selectionText.trim().length > 0) {
      template.push({ role: "copy" });
    }
    if (template.length > 0) {
      Menu.buildFromTemplate(template).popup({ window: mainWindow });
    }
  });

  mainWindow.webContents.on("did-fail-load", (_event, errorCode, errorDescription) => {
    // Allow retry if the Next.js server is temporarily unreachable
    if (errorCode === -3) return; // ERR_ABORTED
    console.error(`[main] Failed to load ${APP_URL}: ${errorDescription} (${errorCode})`);
    showOfflinePage();
  });

  mainWindow.loadURL(APP_URL);
}

function showOfflinePage() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const currentUrl = mainWindow.webContents.getURL() || "";
  if (currentUrl.includes("offline.html")) return;
  mainWindow.loadFile(path.join(__dirname, "offline.html"), {
    query: { appUrl: APP_URL, appName: APP_NAME },
  });
}

function checkAppReachable() {
  return new Promise((resolve) => {
    try {
      const parsed = new URL(`${APP_URL}/login`);
      const client = parsed.protocol === "https:" ? https : http;
      const req = client.request(
        parsed,
        { method: "HEAD", timeout: 2500 },
        (res) => {
          res.resume();
          resolve(Boolean(res.statusCode && res.statusCode < 502));
        }
      );
      req.on("timeout", () => {
        req.destroy();
        resolve(false);
      });
      req.on("error", () => resolve(false));
      req.end();
    } catch {
      resolve(false);
    }
  });
}

async function monitorAppConnectivity() {
  if (isQuitting || connectivityCheckInFlight) return;
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const currentUrl = mainWindow.webContents.getURL() || "";
  if (!currentUrl || currentUrl.includes("offline.html")) {
    consecutiveConnectivityFailures = 0;
    return;
  }

  connectivityCheckInFlight = true;
  try {
    const reachable = await checkAppReachable();
    if (reachable) {
      consecutiveConnectivityFailures = 0;
    } else {
      consecutiveConnectivityFailures += 1;
      if (consecutiveConnectivityFailures >= 2) {
        consecutiveConnectivityFailures = 0;
        showOfflinePage();
      }
    }
  } finally {
    connectivityCheckInFlight = false;
  }
}

async function getAuthTokenCookie() {
  const ses = session.fromPartition(SESSION_PARTITION);
  const cookies = await ses.cookies.get({ url: APP_URL, name: "auth_token" });
  return cookies?.[0]?.value || null;
}

function resetPollerState() {
  pollerInitialized = false;
  lastKnownMessages.clear();
  lastKnownRequestIds.clear();
}

function fetchJson(targetUrl, headers = {}) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(targetUrl);
    const client = parsed.protocol === "https:" ? https : http;
    const req = client.request(
      parsed,
      { method: "GET", headers },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          const status = res.statusCode || 0;
          const body = Buffer.concat(chunks).toString("utf8");
          resolve({
            ok: status >= 200 && status < 300,
            status,
            json: async () => JSON.parse(body),
          });
        });
      }
    );
    req.setTimeout(10_000, () => {
      req.destroy(new Error("Request timed out"));
    });
    req.on("error", reject);
    req.end();
  });
}

async function pollBackgroundMessages() {
  try {
    const token = await getAuthTokenCookie();
    if (!token) {
      resetPollerState();
      return;
    }

    const headers = {
      Cookie: `auth_token=${token}`,
      Accept: "application/json",
    };

    const windowHiddenOrUnfocused =
      !mainWindow ||
      mainWindow.isDestroyed() ||
      !mainWindow.isVisible() ||
      !mainWindow.isFocused();

    // 1. Poll chat message summary
    const summaryRes = await fetchJson(`${APP_URL}/api/chat/messages?summary=true`, headers);

    if (summaryRes.status === 401 || summaryRes.status === 403) {
      if (summaryRes.status === 401) {
        clearPersistedAuthToken();
      }
      resetPollerState();
      return;
    }

    if (summaryRes.ok) {
      const data = await summaryRes.json();
      const summaries = data?.previews && typeof data.previews === "object"
        ? Object.entries(data.previews).map(([conversationId, info]) => ({
            conversationId,
            unreadCount: info?.unreadCount || 0,
            messageId: info?.messageId || "",
            fromMe: Boolean(info?.fromMe),
            text: info?.text || "",
            createdAtMs: info?.createdAtMs || 0,
          }))
        : Array.isArray(data?.summaries)
          ? data.summaries
          : Array.isArray(data)
            ? data
            : Object.entries(data?.unreadCounts || {}).map(([conversationId, unreadCount]) => ({
                conversationId,
                unreadCount,
                lastMessage: data?.lastMessages?.[conversationId] || null,
              }));

      for (const item of summaries) {
        const convId = item.conversationId || item.id;
        if (!convId) continue;

        const unreadCount = Number(item.unreadCount || 0);
        const lastMsg = item.lastMessage || item;
        const lastMessageId =
          lastMsg?.id ||
          lastMsg?.messageId ||
          item.messageId ||
          (item.createdAtMs ? String(item.createdAtMs) : null);
        const lastTimestamp =
          lastMsg?.createdAt || lastMsg?.timestamp || item.createdAtMs || "";
        const prev = lastKnownMessages.get(convId);

        if (pollerInitialized && windowHiddenOrUnfocused && !item.fromMe) {
          const hasMoreUnread = prev ? unreadCount > prev.unreadCount : unreadCount > 0;
          const hasNewMessageId =
            lastMessageId && prev && prev.lastMessageId && lastMessageId !== prev.lastMessageId;

          if ((hasMoreUnread || hasNewMessageId) && unreadCount > 0) {
            const friendlyTitle =
              convId === "channel-it-help-desk"
                ? "IT Help Desk"
                : convId === "channel-gti-members"
                  ? "GTI Members"
                  : convId === "channel-it-personal"
                    ? "IT Personal"
                    : convId.startsWith("user-")
                      ? `New Message (${convId.slice(5)})`
                      : lastMsg?.senderName ||
                        lastMsg?.sender?.name ||
                        item.title ||
                        item.name ||
                        "New Message";
            const preview =
              item.text ||
              lastMsg?.text ||
              lastMsg?.content ||
              (lastMsg?.fileName ? `Attachment: ${lastMsg.fileName}` : "Sent you a message");

            notifyOnce(`chat:${convId}:${lastMessageId || unreadCount}`, {
              title: friendlyTitle,
              body: preview,
              conversationId: convId,
            });
          }
        }

        lastKnownMessages.set(convId, {
          unreadCount,
          lastMessageId,
          lastTimestamp,
        });
      }
    }

    // 2. Poll IT Helpdesk requests for new requests or task updates
    const helpdeskRes = await fetchJson(`${APP_URL}/api/helpdesk/requests`, headers);

    if (helpdeskRes.ok) {
      const helpData = await helpdeskRes.json();
      const requests = Array.isArray(helpData?.requests) ? helpData.requests : [];

      for (const req of requests) {
        const reqId = req.id;
        if (!reqId) continue;

        if (pollerInitialized && windowHiddenOrUnfocused && !lastKnownRequestIds.has(reqId)) {
          notifyOnce(`helpdesk:new:${reqId}`, {
            title: `IT Help Desk — Task #${reqId}`,
            body: req.description || req.message || "New helpdesk request submitted.",
            conversationId: "channel-it-help-desk",
          });
        }
        lastKnownRequestIds.add(reqId);
      }
    }

    pollerInitialized = true;
  } catch (err) {
    // Network/server temporarily unavailable — stay silent and retry next interval
    if (err?.code !== "ECONNREFUSED") {
      console.error("[poller] Error checking messages:", err?.message || err);
    }
  }
}

function registerIpcHandlers() {
  ipcMain.handle("app:get-version", () => app.getVersion());

  ipcMain.handle("window:set-zoom-level", (event, level) => {
    if (event.sender !== mainWindow?.webContents) return false;
    const zoomLevel = Number(level);
    if (!Number.isFinite(zoomLevel)) return false;
    const boundedLevel = Math.max(-5, Math.min(5, zoomLevel));
    mainWindow.webContents.setZoomFactor(1 + boundedLevel * 0.1);
    return true;
  });

  ipcMain.handle("window:control", (event, action) => {
    if (event.sender !== mainWindow?.webContents || !mainWindow) return false;

    switch (action) {
      case "refresh":
        mainWindow.webContents.reload();
        return true;
      case "restore": {
        const applyCenteredRestoreBounds = () => {
          if (!mainWindow || mainWindow.isDestroyed()) return;
          const { workArea } = screen.getDisplayMatching(mainWindow.getBounds());
          const width = Math.min(
            workArea.width,
            Math.max(960, Math.min(1080, Math.round(workArea.width * 0.8)))
          );
          const height = Math.min(
            workArea.height,
            Math.max(640, Math.min(700, Math.round(workArea.height * 0.82)))
          );
          mainWindow.setBounds({
            x: Math.round(workArea.x + (workArea.width - width) / 2),
            y: Math.round(workArea.y + (workArea.height - height) / 2),
            width,
            height,
          });
          mainWindow.show();
          mainWindow.focus();
        };

        if (mainWindow.isMinimized()) mainWindow.restore();
        if (mainWindow.isMaximized()) {
          let applied = false;
          const runOnce = () => {
            if (applied) return;
            applied = true;
            applyCenteredRestoreBounds();
          };
          mainWindow.once("unmaximize", runOnce);
          mainWindow.unmaximize();
          setTimeout(runOnce, 80);
        } else {
          applyCenteredRestoreBounds();
        }
        return true;
      }
      case "minimize":
        mainWindow.minimize();
        return true;
      case "maximize":
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.maximize();
        mainWindow.focus();
        return true;
      case "toggle-maximize":
        if (mainWindow.isMaximized()) {
          let applied = false;
          const runOnce = () => {
            if (applied) return;
            applied = true;
            const { workArea } = screen.getDisplayMatching(mainWindow.getBounds());
            const width = Math.min(
              workArea.width,
              Math.max(960, Math.min(1080, Math.round(workArea.width * 0.8)))
            );
            const height = Math.min(
              workArea.height,
              Math.max(640, Math.min(700, Math.round(workArea.height * 0.82)))
            );
            mainWindow.setBounds({
              x: Math.round(workArea.x + (workArea.width - width) / 2),
              y: Math.round(workArea.y + (workArea.height - height) / 2),
              width,
              height,
            });
            mainWindow.show();
            mainWindow.focus();
          };
          mainWindow.once("unmaximize", runOnce);
          mainWindow.unmaximize();
          setTimeout(runOnce, 80);
        } else {
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.show();
          mainWindow.maximize();
          mainWindow.focus();
        }
        return true;
      case "close":
        mainWindow.close();
        return true;
      default:
        return false;
    }
  });

  ipcMain.handle("projects:open", (event, projectId) => {
    if (event.sender !== mainWindow?.webContents) return false;
    const projectUrls = {
      gti: "http://10.40.10.105/",
      it: "http://10.40.10.125:8005/itweb",
    };
    const targetUrl = projectUrls[projectId];
    if (!targetUrl) return false;
    shell.openExternal(targetUrl);
    return true;
  });

  ipcMain.handle("updater:check", () => {
    if (updater) {
      updater.checkForUpdates(true);
    }
  });

  ipcMain.handle("updater:install", () => {
    if (updater) {
      updater.installUpdate();
    }
  });

  ipcMain.handle("updater:remind-later", () => {
    if (updater) {
      updater.hideUpdateWindow();
    }
  });

  ipcMain.on("chat:new-message", (_event, payload) => {
    if (!payload || typeof payload !== "object") return;
    const conversationId =
      typeof payload.conversationId === "string" ? payload.conversationId : undefined;
    const messageId = payload.messageId || payload.id || Date.now();

    notifyOnce(`chat:${conversationId || "general"}:${messageId}`, {
      title: typeof payload.title === "string" ? payload.title : APP_NAME,
      body: typeof payload.body === "string" ? payload.body : "New message received",
      conversationId,
    });
  });
}

<<<<<<< HEAD
function getSessionBackupPath() {
  return path.join(app.getPath("userData"), "session.dat");
}

function savePersistedAuthToken(token) {
  if (!token) return;
  try {
    const filePath = getSessionBackupPath();
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    if (safeStorage.isEncryptionAvailable()) {
      const encrypted = safeStorage.encryptString(token);
      fs.writeFileSync(
        filePath,
        JSON.stringify({ encrypted: true, data: encrypted.toString("base64") }),
        "utf8"
      );
    } else {
      fs.writeFileSync(
        filePath,
        JSON.stringify({
          encrypted: false,
          data: Buffer.from(token, "utf8").toString("base64"),
        }),
        "utf8"
      );
    }
  } catch {
    // Ignore hardware session write errors
  }
}

function clearPersistedAuthToken() {
  try {
    const filePath = getSessionBackupPath();
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore cleanup errors
  }
}

async function restorePersistedAuthToken() {
  try {
    const ses = session.fromPartition(SESSION_PARTITION);
    const existing = await ses.cookies.get({ url: APP_URL, name: "auth_token" });
    if (existing?.[0]?.value) {
      savePersistedAuthToken(existing[0].value);
      return;
    }

    const filePath = getSessionBackupPath();
    if (!fs.existsSync(filePath)) return;

    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    if (!parsed?.data) return;

    let token = "";
    const rawBuf = Buffer.from(parsed.data, "base64");
    if (parsed.encrypted) {
      if (!safeStorage.isEncryptionAvailable()) return;
      token = safeStorage.decryptString(rawBuf);
    } else {
      token = rawBuf.toString("utf8");
    }

    if (!token) return;

    const parsedUrl = new URL(APP_URL);
    await ses.cookies.set({
      url: APP_URL,
      name: "auth_token",
      value: token,
      path: "/",
      httpOnly: true,
      secure: parsedUrl.protocol === "https:",
      sameSite: "lax",
      expirationDate: Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60,
    });
    await ses.cookies.flushStore();
  } catch {
    // Ignore restore errors
  }
}

=======
>>>>>>> 7b85916816749a7ab13f4dc602da26a2aae54e1d
function flushSessionCookies() {
  try {
    const ses = session.fromPartition(SESSION_PARTITION);
    ses.cookies.flushStore().catch(() => {});
  } catch {
    // Ignore cookie flush errors
  }
}

function setupSessionPermissions() {
  const appSession = session.fromPartition(SESSION_PARTITION);
  appSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const url = webContents.getURL();
    callback(permission === "notifications" && url.startsWith(APP_ORIGIN));
  });
<<<<<<< HEAD
  appSession.cookies.on("changed", (_event, cookie, cause, removed) => {
    if (cookie?.name === "auth_token") {
      if (removed && (cause === "explicit" || cause === "expired-overwrite")) {
        clearPersistedAuthToken();
      } else if (!removed && cookie.value) {
        savePersistedAuthToken(cookie.value);
      }
=======
  appSession.cookies.on("changed", (_event, cookie) => {
    if (cookie?.name === "auth_token") {
>>>>>>> 7b85916816749a7ab13f4dc602da26a2aae54e1d
      flushSessionCookies();
    }
  });
}

app.whenReady().then(async () => {
  app.setAppUserModelId(APP_ID);
  Menu.setApplicationMenu(null);

  await restorePersistedAuthToken();
  setupSessionPermissions();
  registerIpcHandlers();
  createMainWindow();

  updater = initUpdater({
    getMainWindow,
    setIsQuitting,
  });

  tray = createAppTray({
    getMainWindow,
    checkForUpdates: () => updater && updater.checkForUpdates(true),
    setIsQuitting,
  });

  // Start background polling so notifications work even when the window is closed to tray
  pollBackgroundMessages();
  pollTimer = setInterval(pollBackgroundMessages, MESSAGE_POLL_INTERVAL_MS);
  connectivityTimer = setInterval(monitorAppConnectivity, 4000);

  powerMonitor.on("shutdown", () => {
    isQuitting = true;
    flushSessionCookies();
  });

  app.on("activate", () => {
    focusMainWindow();
  });
});

app.on("before-quit", () => {
  isQuitting = true;
  flushSessionCookies();
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  if (connectivityTimer) {
    clearInterval(connectivityTimer);
    connectivityTimer = null;
  }
  if (updater) {
    updater.stop();
  }
});

// Keep app running in system tray when all windows are closed on Windows
app.on("window-all-closed", () => {
  if (isQuitting && process.platform !== "darwin") {
    app.quit();
  }
});
