"use client";

import { useEffect, useState } from "react";
import { detectRecommendedAppBuild } from "../../lib/detect-pc-arch";
import styles from "./download-app.module.css";

export default function DownloadPcChecker() {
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

  return (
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
  );
}
