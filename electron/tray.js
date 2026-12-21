const { Menu, Tray, app, dialog } = require("electron");
const { APP_NAME, ICON_PATH } = require("./config");

function createAppTray({ getMainWindow, checkForUpdates, setIsQuitting }) {
  const tray = new Tray(ICON_PATH);
  tray.setToolTip(`${APP_NAME} (v${app.getVersion()})`);

  function showMainWindow() {
    const win = getMainWindow();
    if (!win || win.isDestroyed()) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }

  function buildMenu() {
    const loginSettings = app.getLoginItemSettings();

    return Menu.buildFromTemplate([
      {
        label: "Open",
        click: showMainWindow,
      },
      {
        label: "Check for Updates",
        click: () => checkForUpdates({ manual: true }),
      },
      {
        label: "Start with Windows",
        type: "checkbox",
        checked: Boolean(loginSettings.openAtLogin),
        click: (item) => {
          app.setLoginItemSettings({
            openAtLogin: Boolean(item.checked),
          });
          tray.setContextMenu(buildMenu());
        },
      },
      {
        label: "About",
        click: () => {
          showMainWindow();
          dialog.showMessageBox(getMainWindow(), {
            type: "info",
            title: `About ${APP_NAME}`,
            message: APP_NAME,
            detail: `Version: ${app.getVersion()}\nElectron: ${process.versions.electron}\nChrome: ${process.versions.chrome}`,
          });
        },
      },
      { type: "separator" },
      {
        label: "Exit",
        click: () => {
          setIsQuitting(true);
          app.quit();
        },
      },
    ]);
  }

  tray.setContextMenu(buildMenu());
  tray.on("double-click", showMainWindow);
  tray.on("click", showMainWindow);

  return tray;
}

module.exports = {
  createAppTray,
};
