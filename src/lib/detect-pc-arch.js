/**
 * Detects whether the 64-bit (x64, Electron 34) or 32-bit (ia32, Electron 22)
 * Windows installer suits the current PC.
 */
export async function detectRecommendedAppBuild() {
  if (typeof window === "undefined") {
    return {
      arch: "64-bit",
      message: "64-bit (x64) suits most modern Windows 10 / 11 PCs.",
    };
  }

  const ua = window.navigator.userAgent || "";
  const isLegacyWindowsUa = /Windows NT (5\.|6\.[0-3])/i.test(ua);

  // Chrome/Edge 109 was the final release supporting Windows 7 / 8 / 8.1;
  // Chrome 107-109 also freezes navigator.userAgent to "Windows NT 10.0; Win64; x64".
  const chromeMatch = ua.match(/(?:Chrome|Edg)\/(\d+)/i);
  const browserMajor = chromeMatch ? Number.parseInt(chromeMatch[1], 10) : 0;
  const isWin7Or8Browser = browserMajor > 0 && browserMajor <= 109;

  let bitness = "";
  let platformVersion = "";

  if (window.navigator.userAgentData?.getHighEntropyValues) {
    try {
      const info = await window.navigator.userAgentData.getHighEntropyValues([
        "bitness",
        "platformVersion",
      ]);
      bitness = String(info?.bitness || "");
      platformVersion = String(info?.platformVersion || "");
    } catch {
      // Ignore high-entropy hint errors and fall back to userAgent
    }
  }

  const majorPlatformVer = platformVersion
    ? Number.parseInt(platformVersion.split(".")[0], 10)
    : null;
  const isWin7Or8Platform =
    majorPlatformVer !== null && !Number.isNaN(majorPlatformVer) && majorPlatformVer < 1;

  if (isLegacyWindowsUa || isWin7Or8Platform || isWin7Or8Browser) {
    return {
      arch: "32-bit",
      message:
        "32-bit (ia32) suits your PC — Windows 7 / 8 detected (64-bit build requires Windows 10/11).",
    };
  }

  if (bitness === "32") {
    return {
      arch: "32-bit",
      message: "32-bit (ia32) suits your PC — 32-bit Windows detected.",
    };
  }

  const is64Bit =
    bitness === "64" || /Win64|WOW64|x64|amd64/i.test(ua);

  if (is64Bit) {
    const winLabel =
      majorPlatformVer !== null && majorPlatformVer >= 13
        ? "Windows 11 64-bit"
        : "Windows 10 / 11 64-bit";
    return {
      arch: "64-bit",
      message: `64-bit (x64) suits your PC — ${winLabel} detected.`,
    };
  }

  return {
    arch: "32-bit",
    message: "32-bit (ia32) suits your PC — 32-bit Windows detected.",
  };
}
