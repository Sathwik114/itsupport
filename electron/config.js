const fs = require("node:fs");
const path = require("node:path");

function readDotEnvHost() {
  try {
    const envPath = path.join(__dirname, "..", ".env");
    if (!fs.existsSync(envPath)) return "";
    const content = fs.readFileSync(envPath, "utf8");
    const match = content.match(/^\s*APP_HOST\s*=\s*(.+)\s*$/m);
    if (!match) return "";
    return match[1].trim().replace(/^["']|["']$/g, "");
  } catch {
    return "";
  }
}

function readBundledAppHost() {
  try {
    const envJsonPath = path.join(__dirname, "app-env.json");
    if (!fs.existsSync(envJsonPath)) return "";
    const data = JSON.parse(fs.readFileSync(envJsonPath, "utf8"));
    return String(data?.appHost || "").trim();
  } catch {
    return "";
  }
}

const APP_HOST =
  (process.env.APP_HOST || "").trim() ||
  readDotEnvHost() ||
  readBundledAppHost() ||
  "10.40.20.4";

const APP_PORT = 8001;
const APP_URL =
  process.env.ELECTRON_APP_URL || `http://${APP_HOST}:${APP_PORT}`;
const UPDATE_URL =
  process.env.ELECTRON_UPDATE_URL ||
  `http://${APP_HOST}:${APP_PORT}/electron-updates/${process.arch}/`;

const parsedAppUrl = new URL(APP_URL);

module.exports = {
  APP_NAME: "IT Support Portal",
  APP_ID: "com.gti.itsupport.desktop",
  APP_HOST,
  APP_URL,
  APP_ORIGIN: parsedAppUrl.origin,
  UPDATE_URL,
  SESSION_PARTITION: "persist:itsupport",
  UPDATE_CHECK_INTERVAL_MS: 5 * 60 * 1000,
  MESSAGE_POLL_INTERVAL_MS: 5 * 1000,
  ICON_PATH: path.join(__dirname, "..", "public", "electron-icon.ico"),
};

