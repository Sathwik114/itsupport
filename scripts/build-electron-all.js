const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const projectRoot = path.resolve(__dirname, "..");
const packageInfo = require(path.join(projectRoot, "package.json"));
const version = packageInfo.version;

function readAppHostFromEnv() {
  if (process.env.APP_HOST && process.env.APP_HOST.trim()) {
    return process.env.APP_HOST.trim();
  }
  const envPath = path.join(projectRoot, ".env");
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, "utf8");
    const match = content.match(/^\s*APP_HOST\s*=\s*(.+)\s*$/m);
    if (match && match[1].trim()) {
      return match[1].trim().replace(/^["']|["']$/g, "");
    }
  }
  return "10.40.20.4";
}

const appHost = readAppHostFromEnv();
const appUrl = `http://${appHost}:8001`;
fs.writeFileSync(
  path.join(projectRoot, "electron", "app-env.json"),
  JSON.stringify({ appHost, appUrl }, null, 2) + "\n",
  "utf8"
);
console.log(`Using APP_HOST=${appHost} (${appUrl})`);

const electronBuilderCli = require.resolve("electron-builder/cli.js");

const downloadDirectory = path.join(projectRoot, "public", "downloads");
fs.mkdirSync(downloadDirectory, { recursive: true });

const architectures = [
  { arch: "x64", downloadFileName: "IT-Support-Setup-64bit.exe", electronVersion: null },
  { arch: "ia32", downloadFileName: "IT-Support-Setup-32bit.exe", electronVersion: "22.3.27" },
];

for (const { arch, downloadFileName, electronVersion } of architectures) {
  const outDir = path.join(projectRoot, "dist", arch);
  const workDir = path.join(projectRoot, "dist", `.build-${arch}-${Date.now()}`);
  const artifactName = `GTI IT Support Setup ${version}-${arch}.exe`;
  const blockmapName = `${artifactName}.blockmap`;

  fs.mkdirSync(outDir, { recursive: true });

  console.log(`\n=== Building Windows ${arch} installer ===`);
  const builderArgs = [
    electronBuilderCli,
    "--win",
    "nsis",
    `--${arch}`,
    `--config.directories.output=${path.relative(projectRoot, workDir).replace(/\\/g, "/")}`,
    `--config.nsis.artifactName=GTI IT Support Setup \${version}-${arch}.\${ext}`,
    `--config.publish.url=${appUrl}/electron-updates/${arch}/`,
  ];
  if (electronVersion) {
    builderArgs.push(`--config.electronVersion=${electronVersion}`);
  }

  execFileSync(process.execPath, builderArgs, {
    cwd: projectRoot,
    stdio: "inherit",
  });

  const builtInstallerPath = path.join(workDir, artifactName);
  const builtBlockmapPath = path.join(workDir, blockmapName);
  const builtLatestYmlPath = path.join(workDir, "latest.yml");

  if (!fs.existsSync(builtInstallerPath)) {
    throw new Error(`Built installer not found: ${builtInstallerPath}`);
  }

  fs.copyFileSync(builtInstallerPath, path.join(outDir, artifactName));
  if (fs.existsSync(builtBlockmapPath)) {
    fs.copyFileSync(builtBlockmapPath, path.join(outDir, blockmapName));
  }
  if (fs.existsSync(builtLatestYmlPath)) {
    fs.copyFileSync(builtLatestYmlPath, path.join(outDir, "latest.yml"));
  }

  const publicDownloadPath = path.join(downloadDirectory, downloadFileName);
  fs.copyFileSync(builtInstallerPath, publicDownloadPath);
  console.log(`Website download updated: ${path.relative(projectRoot, publicDownloadPath)}`);

  const archUpdatesDir = path.join(projectRoot, "public", "electron-updates", arch);
  fs.mkdirSync(archUpdatesDir, { recursive: true });
  fs.copyFileSync(builtInstallerPath, path.join(archUpdatesDir, artifactName));
  if (fs.existsSync(builtBlockmapPath)) {
    fs.copyFileSync(builtBlockmapPath, path.join(archUpdatesDir, blockmapName));
  }
  if (fs.existsSync(builtLatestYmlPath)) {
    fs.copyFileSync(builtLatestYmlPath, path.join(archUpdatesDir, "latest.yml"));
  }
  console.log(`Auto-update feed staged: ${path.relative(projectRoot, archUpdatesDir)}`);

  try {
    fs.rmSync(workDir, { recursive: true, force: true });
  } catch {
    // Ignore transient Windows file locks on temp unpacked directory
  }
}

