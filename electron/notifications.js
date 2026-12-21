const { Notification } = require("electron");
const { APP_NAME, ICON_PATH } = require("./config");

function showMessageNotification({ title, body, onClick }) {
  if (!Notification.isSupported()) return null;

  const notification = new Notification({
    title: title || APP_NAME,
    body: body || "You have a new message",
    icon: ICON_PATH,
    silent: false,
  });

  if (typeof onClick === "function") {
    notification.on("click", onClick);
  }

  notification.show();
  return notification;
}

function showUpdateNotification({ currentVersion, newVersion, onClick }) {
  if (!Notification.isSupported()) return null;

  const notification = new Notification({
    title: "Application Update Available",
    body: `A new version is available.\nCurrent Version: ${currentVersion}\nNew Version: ${newVersion}`,
    icon: ICON_PATH,
  });

  if (typeof onClick === "function") {
    notification.on("click", onClick);
  }

  notification.show();
  return notification;
}

module.exports = {
  showMessageNotification,
  showUpdateNotification,
};
