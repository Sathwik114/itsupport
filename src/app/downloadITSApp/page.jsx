import Link from "next/link";
import packageInfo from "../../../package.json";
import DownloadPcChecker from "./DownloadPcChecker";
import styles from "./download-app.module.css";

export const metadata = {
  title: "Download IT Support",
  description: "Download the IT Support desktop app for Windows.",
};

export default function DownloadITSupportAppPage() {
  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <div className={styles.appMark} aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <path d="M12 3 20 6v5.5c0 5.1-3.4 8.1-8 9.5-4.6-1.4-8-4.4-8-9.5V6l8-3Z" />
            <path d="m8.5 12 2.3 2.3 4.8-5" />
          </svg>
        </div>
        <p className={styles.eyebrow}>GTI IT SUPPORT</p>
        <h1>Download the IT Support app</h1>
        <p className={styles.description}>
          Install the Windows desktop app for employee chats and IT Helpdesk Requests.
        </p>
        <p className={styles.version}>Version {packageInfo.version} · Windows 64-bit &amp; 32-bit</p>
        <div className={styles.downloadActions}>
          <a
            className={styles.downloadButton}
            href="/downloads/IT-Support-Setup-64bit.exe"
            download={`GTI IT Support Setup ${packageInfo.version}-x64.exe`}
          >
            Download 64-bit
            <span>Recommended for most PCs</span>
          </a>
          <a
            className={`${styles.downloadButton} ${styles.downloadButtonSecondary}`}
            href="/downloads/IT-Support-Setup-32bit.exe"
            download={`GTI IT Support Setup ${packageInfo.version}-ia32.exe`}
          >
            Download 32-bit
            <span>For 32-bit (x86) Windows</span>
          </a>
        </div>
        <DownloadPcChecker />
        <p className={styles.note}>After the download finishes, open the installer and follow the setup steps.</p>
        <Link href="/login" className={styles.backLink}>Back to sign in</Link>
      </section>
    </main>
  );
}
