"use client";

import { useEffect, useState } from "react";
import { detectRecommendedAppBuild } from "../../lib/detect-pc-arch";
import styles from "./download-app.module.css";

export default function DownloadPcChecker({ version }) {
  const [result, setResult] = useState(null);

  useEffect(() => {
    let active = true;
    detectRecommendedAppBuild().then((detected) => {
      if (active) setResult(detected);
    });
    return () => {
      active = false;
    };
  }, []);

  const is32BitPc = result?.arch === "32-bit";
  const is64BitPc = result?.arch === "64-bit";

  return (
    <>
      <div
        className={`${styles.downloadActions} ${
          is32BitPc ? styles.downloadActionsSingle : ""
        }`}
      >
        {!is32BitPc && (
          <a
            className={`${styles.downloadButton} ${
              is64BitPc ? styles.downloadButtonRecommended : ""
            }`}
            href="/downloads/IT-Support-Setup-64bit.exe"
            download={`GTI IT Support Setup ${version}-x64.exe`}
          >
            Download 64-bit
            <span>Recommended for most PCs</span>
          </a>
        )}
        <a
          className={`${styles.downloadButton} ${styles.downloadButtonSecondary} ${
            is32BitPc ? styles.downloadButtonRecommended : ""
          }`}
          href="/downloads/IT-Support-Setup-32bit.exe"
          download={`GTI IT Support Setup ${version}-ia32.exe`}
        >
          Download 32-bit
          <span>For 32-bit (x86) Windows</span>
        </a>
      </div>

      <div className={styles.pcCheckWrap}>
        <div className={styles.pcCheckResult} role="status">
          {result ? (
            <>
              <strong>Recommended: {result.arch}</strong> — {result.message}
            </>
          ) : (
            "Checking your PC..."
          )}
        </div>
      </div>
    </>
  );
}
