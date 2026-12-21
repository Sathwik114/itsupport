"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import styles from "./login.module.css";

export default function LoginPage() {
  const router = useRouter();
  const cardRef = useRef(null);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loginSuccess, setLoginSuccess] = useState(false);

  function prefersReducedMotion() {
    return (
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  function handleMouseMove(e) {
    const el = cardRef.current;
    if (!el || prefersReducedMotion()) return;
    const x = e.clientX / window.innerWidth - 0.5;
    const y = e.clientY / window.innerHeight - 0.5;
    el.style.setProperty("--ry", `${x * 4.5}deg`);
    el.style.setProperty("--rx", `${-y * 3.5}deg`);
  }

  function handleMouseLeave() {
    const el = cardRef.current;
    if (!el) return;
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--rx", "0deg");
  }

  async function handleLogin(e) {
    e.preventDefault();
    setMessage("");
    setLoginSuccess(false);
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ username, password }),
      });

      const result = await response.json();

      if (response.ok && result.success) {
        setUsername("");
        setPassword("");
        setShowPassword(false);
        setLoginSuccess(true);
        await new Promise((resolve) => window.setTimeout(resolve, 1800));
        setLoginSuccess(false);
        router.push("/dashboard");
        router.refresh();
      } else {
        setMessage(result.message || "Unable to sign in");
      }
    } catch {
      setMessage("Unable to reach the login service. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className={`${styles.page} ${styles.loginPage}`}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      <div className={styles.stagePerspective}>
        <main
          ref={cardRef}
          className={styles.stageCard}
          aria-labelledby="login-title"
        >
          {/* Top Enterprise Bar */}
          <header className={styles.stageHeader}>
            <div className={styles.brandGroup}>
              <div className={styles.brandIcon} aria-hidden="true">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  <path d="M9 12l2 2 4-4" />
                </svg>
              </div>
              <div className={styles.brandTitle}>
                <strong>IT Support Portal</strong>
                <span>Enterprise Service Desk</span>
              </div>
            </div>
          </header>

          {/* Main Content */}
          <div className={styles.stageBody}>
            {/* Left: Realistic 3D Visual */}
            <section className={styles.illustrationPane} aria-hidden="true">
              <div className={styles.heroFrame}>
                <Image
                  src="/images/it-support-hero.jpg"
                  alt="IT Support specialist at desk"
                  width={640}
                  height={480}
                  priority
                  className={styles.heroImage}
                />
              </div>
            </section>

            {/* Right: Purple Rounded Login Card */}
            <section className={styles.loginPane}>
              <div className={styles.loginBox}>
                <div className={styles.loginIntro}>
                  <Image
                    src="/images/login-logo.png"
                    alt=""
                    width={64}
                    height={64}
                    className={styles.loginLogo}
                  />
                  <div>
                    <h1 id="login-title" className={styles.loginTitle}>
                      Login
                    </h1>
                    <p className={styles.loginSub}>
                      Sign in with your corporate credentials
                    </p>
                  </div>
                </div>

                <form className={styles.form} onSubmit={handleLogin} autoComplete="off">
                  <div className={styles.fieldGroup}>
                    <label htmlFor="username" className={styles.fieldLabel}>
                      Employee ID
                    </label>
                    <div className={styles.inputWrap}>
                      <svg
                        className={styles.inputIcon}
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        <path d="M12 12a4.5 4.5 0 1 0-4.5-4.5A4.5 4.5 0 0 0 12 12Zm0 2.25c-4.14 0-7.5 2.01-7.5 4.5V20h15v-1.25c0-2.49-3.36-4.5-7.5-4.5Z" />
                      </svg>
                      <input
                        id="username"
                        name="username"
                        placeholder="Enter Employee ID"
                        autoComplete="off"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  <div className={styles.fieldGroup}>
                    <label htmlFor="password" className={styles.fieldLabel}>
                      Password
                    </label>
                    <div className={styles.inputWrap}>
                      <svg
                        className={styles.inputIcon}
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        <path d="M17 9h-1V7a4 4 0 0 0-8 0v2H7a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2Zm-7-2a2 2 0 0 1 4 0v2h-4V7Z" />
                      </svg>
                      <input
                        id="password"
                        name="password"
                        type={showPassword ? "text" : "password"}
                        placeholder="Enter Password"
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                      />
                      <button
                        type="button"
                        className={styles.toggleBtn}
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? "Hide" : "Show"}
                      </button>
                    </div>
                  </div>

                  <div className={styles.optionsRow}>
                    <button
                      type="button"
                      className={styles.helpLink}
                      onClick={() => setShowHelp((prev) => !prev)}
                      aria-expanded={showHelp}
                    >
                      Need help?
                    </button>

                    <Link href="/signup" className={styles.authSwitchLink}>
                      Create account
                    </Link>
                  </div>

                  {showHelp && (
                    <div className={styles.helpPanel}>
                      Use your employee ID and system password. For account
                      unlocks , call IT Support at{" "}
                      <strong>Intercom: 1133, 1131, 1130</strong>.
                    </div>
                  )}

                  <button
                    className={styles.submitBtn}
                    type="submit"
                    disabled={isSubmitting}
                  >
                    {isSubmitting && (
                      <span className={styles.spinner} aria-hidden="true" />
                    )}
                    <span>{isSubmitting ? "Signing in..." : "Login"}</span>
                  </button>

                  <p
                    role="status"
                    aria-live="polite"
                    className={message ? styles.errorBox : styles.statusEmpty}
                  >
                    {message}
                  </p>
                </form>
              </div>
            </section>
          </div>

          {/* Footer */}
          <footer className={styles.stageFooter}>
            <span>
              <strong>IT Support Portal</strong> · Internal Employee Access
            </span>
            <Link href="/downloadITSApp" className={styles.downloadAppLink}>
              Download desktop app
            </Link>
          </footer>
        </main>
      </div>

      {(isSubmitting || loginSuccess) && (
        <div
          className={styles.loginOverlay}
          role="status"
          aria-live="polite"
          aria-atomic="true"
          aria-busy={!loginSuccess}
        >
          <div className={styles.loginModal}>
            {loginSuccess ? (
              <div className={styles.successBadge} aria-hidden="true">
                <svg
                  className={styles.successMark}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="m5 12 4 4L19 6" />
                </svg>
              </div>
            ) : (
              <span className={styles.modalSpinner} aria-hidden="true" />
            )}
            <h2 className={styles.loginModalTitle}>
              {loginSuccess ? "Login successful!" : "Checking your credentials"}
            </h2>
            <p className={styles.loginModalText}>
              {loginSuccess
                ? "Taking you to the app..."
                : "Please wait while we sign you in."}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
