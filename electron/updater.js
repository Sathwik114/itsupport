const fs = require("node:fs");
const path = require("node:path");
const { app, BrowserWindow, dialog, net } = require("electron");
const { autoUpdater } = require("electron-updater");
const {
  ICON_PATH,
  UPDATE_CHECK_INTERVAL_MS,
  UPDATE_URL,
} = require("./config");
const { showUpdateNotification } = require("./notifications");

let updateWindow = null;
let checkInterval = null;
let isChecking = false;
let isDownloading = false;
let isDownloaded = false;
let lastNotifiedVersion = null;
let latestState = {
  phase: "idle",
  currentVersion: app.getVersion(),
  newVersion: "",
  releaseNotes: "",
  percent: 0,
  transferred: 0,
  total: 0,
};

function logUpdater(level, message) {
  try {
    const logDir = path.join(app.getPath("userData"), "logs");
    fs.mkdirSync(logDir, { recursive: true });
    const logFile = path.join(logDir, "updater.log");
    const line = `[${new Date().toISOString()}] [${level}] ${message}\n`;
    fs.appendFileSync(logFile, line, "utf8");   
  } catch {
    // Ignore file logging failures
  }
}

function sendStateToUpdateWindow() {
  if (updateWindow && !updateWindow.isDestroyed()) {
    updateWindow.webContents.send("updater:state", latestState);
  }
}

function openUpdateWindow(parentWindow) {
  if (updateWindow && !updateWindow.isDestroyed()) {
    updateWindow.show();
    updateWindow.focus();
    sendStateToUpdateWindow();
    return updateWindow;
  }

  const visibleParent =
    parentWindow && !parentWindow.isDestroyed() && parentWindow.isVisible()
      ? parentWindow
      : undefined;

  updateWindow = new BrowserWindow({
    width: 480,
    height: 410,
    resizable: false,
    minimizable: false,
    maximizable: false,
    parent: visibleParent,
    title: "Application Update",
    icon: ICON_PATH,
    backgroundColor: "#0f172a",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, "preload.js"),
    },
  });

  updateWindow.setMenuBarVisibility(false);
  updateWindow.loadFile(path.join(__dirname, "update-window.html"));
  updateWindow.webContents.once("did-finish-load", () => {
    sendStateToUpdateWindow();
  });

  updateWindow.on("closed", () => {
    updateWindow = null;
  });

  return updateWindow;
}

function hideUpdateWindow() {
  if (updateWindow && !updateWindow.isDestroyed()) {
    updateWindow.hide();
  }
}

function initUpdater({ getMainWindow, setIsQuitting }) {
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowDowngrade = false;
  autoUpdater.setFeedURL({
    provider: "generic",
    url: UPDATE_URL,
  });

  autoUpdater.on("checking-for-update", () => {
    logUpdater("INFO", `Checking for updates at ${UPDATE_URL}`);
  });

  autoUpdater.on("update-available", (info) => {
    const newVersion = String(info?.version || "");
    logUpdater("INFO", `Update available: ${newVersion}`);

    if (isDownloading) {
      return;
    }

    isDownloading = true;
    isDownloaded = false;
    latestState = {
      phase: "available",
      currentVersion: app.getVersion(),
      newVersion,
      releaseNotes: Array.isArray(info?.releaseNotes)
        ? info.releaseNotes.map((n) => n.note).join("\n")
        : String(info?.releaseNotes || ""),
      percent: 0,
      transferred: 0,
      total: 0,
    };

    if (lastNotifiedVersion !== newVersion) {
      lastNotifiedVersion = newVersion;
      showUpdateNotification({
        currentVersion: app.getVersion(),
        newVersion,
        onClick: () => openUpdateWindow(getMainWindow()),
      });
      openUpdateWindow(getMainWindow());
    }

    sendStateToUpdateWindow();
  });

  autoUpdater.on("update-not-available", (info) => {
    isDownloading = false;
    logUpdater("INFO", `Up to date (${info?.version || app.getVersion()})`);
  });

  autoUpdater.on("download-progress", (progress) => {
    latestState = {
      ...latestState,
      phase: "downloading",
      percent: progress?.percent || 0,
      transferred: progress?.transferred || 0,
      total: progress?.total || 0,
    };
    sendStateToUpdateWindow();
  });

  autoUpdater.on("update-downloaded", (info) => {
    isDownloading = false;
    isDownloaded = true;
    const newVersion = String(info?.version || latestState.newVersion || "");
    logUpdater("INFO", `Update downloaded: ${newVersion}`);

    latestState = {
      ...latestState,
      phase: "downloaded",
      newVersion,
      percent: 100,
    };

    openUpdateWindow(getMainWindow());
    sendStateToUpdateWindow();
  });

  autoUpdater.on("error", (error) => {
    isDownloading = false;
    const msg = error?.message || String(error);
    logUpdater("ERROR", `Updater error: ${msg}`);

    latestState = {
      ...latestState,
      phase: "error",
      error: "Unable to reach update server. Will retry automatically.",
    };
    sendStateToUpdateWindow();
  });

  async function checkForUpdates(arg = {}) {
    const manual = typeof arg === "boolean" ? arg : Boolean(arg?.manual);
    if (!app.isPackaged) {
      if (manual) {
        dialog.showMessageBox(getMainWindow(), {
          type: "info",
          title: "Updates",
          message: "Auto-update checks run in the packaged Windows installer build.",
          detail: `Current Version: ${app.getVersion()}`,
        });
      }
      return;
    }

    if (isChecking || isDownloading) {
      if (manual && isDownloading) {
        openUpdateWindow(getMainWindow());
      }
      return;
    }

    if (isDownloaded) {
      openUpdateWindow(getMainWindow());
      return;
    }

    if (!net.isOnline()) {
      logUpdater("WARN", "Skipped update check: network offline");
      if (manual) {
        dialog.showMessageBox(getMainWindow(), {
          type: "warning",
          title: "Offline",
          message: "No network connection available to check for updates.",
        });
      }
      return;
    }

    isChecking = true;
    try {
      const result = await autoUpdater.checkForUpdates();
      const remoteVersion = result?.updateInfo?.version;
      if (manual && (!remoteVersion || remoteVersion === app.getVersion())) {
        dialog.showMessageBox(getMainWindow(), {
          type: "info",
          title: "No Updates Available",
          message: "You are already running the latest version.",
          detail: `Installed Version: ${app.getVersion()}`,
        });
      }
    } catch (error) {
      logUpdater("ERROR", `Check failed: ${error?.message || error}`);
      if (manual) {
        dialog.showMessageBox(getMainWindow(), {
          type: "error",
          title: "Update Check Failed",
          message: "Could not contact the update server.",
          detail: error?.message || "Please try again later.",
        });
      }
    } finally {
      isChecking = false;
    }
  }

  function installUpdate() {
    if (!isDownloaded) return;
    logUpdater("INFO", `Installing update ${latestState.newVersion} via quitAndInstall`);
    setIsQuitting(true);
    setImmediate(() => {
      autoUpdater.quitAndInstall(false, true);
    });
  }

  setTimeout(() => {
    checkForUpdates({ manual: false });
  }, 5000);

  checkInterval = setInterval(() => {
    checkForUpdates({ manual: false });
  }, UPDATE_CHECK_INTERVAL_MS);

  return {
    checkForUpdates,
    installUpdate,
    hideUpdateWindow,
    stop: () => {
      if (checkInterval) clearInterval(checkInterval);
    },
  };
}

module.exports = {
  initUpdater,
};
