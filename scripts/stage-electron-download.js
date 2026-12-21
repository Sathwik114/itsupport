const fs = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "..");
const packageInfo = require(path.join(projectRoot, "package.json"));
const installerName = `GTI IT Support Setup ${packageInfo.version}.exe`;
const blockmapName = `${installerName}.blockmap`;
const distDir = path.join(projectRoot, "dist");
const installerPath = path.join(distDir, installerName);
const blockmapPath = path.join(distDir, blockmapName);
const latestYmlPath = path.join(distDir, "latest.yml");

const downloadDirectory = path.join(projectRoot, "public", "downloads");
const downloadPath = path.join(downloadDirectory, "IT-Support-Setup.exe");
const updatesDirectory = path.join(projectRoot, "public", "electron-updates");

if (!fs.existsSync(installerPath)) {
  console.error(`Built installer was not found: ${installerPath}`);
  process.exit(1);
}

fs.mkdirSync(downloadDirectory, { recursive: true });
fs.copyFileSync(installerPath, downloadPath);
console.log(`Website download updated: ${path.relative(projectRoot, downloadPath)}`);

fs.mkdirSync(updatesDirectory, { recursive: true });
fs.copyFileSync(installerPath, path.join(updatesDirectory, installerName));
if (fs.existsSync(blockmapPath)) {
  fs.copyFileSync(blockmapPath, path.join(updatesDirectory, blockmapName));
}
if (fs.existsSync(latestYmlPath)) {
  fs.copyFileSync(latestYmlPath, path.join(updatesDirectory, "latest.yml"));
}
console.log(`Auto-update feed staged: ${path.relative(projectRoot, updatesDirectory)}`);
