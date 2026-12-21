"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import styles from "../login/login.module.css";

export default function SignupPage() {
  const router = useRouter();
  const cardRef = useRef(null);

  const [empCode, setEmpCode] = useState("");
  const [empName, setEmpName] = useState("");
  const [deptName, setDeptName] = useState("");
  const [sectionName, setSectionName] = useState("");
  const [isFetching, setIsFetching] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [signupStatus, setSignupStatus] = useState("");
  const [signupStatusMessage, setSignupStatusMessage] = useState("");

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

  useEffect(() => {
    const trimmed = empCode.trim();
    if (trimmed.length !== 6) {
      return undefined;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setError("");
      setIsFetching(true);

      try {
        const response = await fetch(
          `/api/auth/employee-lookup?empCode=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        const result = await response.json();

        if (response.ok && result.success && result.employee) {
          setEmpName(result.employee.empName || "");
          setDeptName(result.employee.deptName || "");
          setSectionName(result.employee.sectionName || "");
        } else {
          setEmpName("");
          setDeptName("");
          setSectionName("");
          if (response.status === 404) {
            setSignupStatusMessage("Please check the ID and try again.");
            setSignupStatus("notFound");
          } else {
            setError(result.message || "Unable to find employee details.");
          }
        }
      } catch (err) {
        if (err?.name !== "AbortError") {
          setError("Unable to fetch employee details from payroll database.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsFetching(false);
        }
      }
    }, 450);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [empCode]);

  function handleEmpCodeChange(e) {
    const nextValue = e.target.value;
    setEmpCode(nextValue);
    setEmpName("");
    setDeptName("");
    setSectionName("");
    setError("");
    setSignupStatus("");
    setSignupStatusMessage("");
    setIsFetching(false);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSignupStatus("");
    setSignupStatusMessage("");

    const trimmed = empCode.trim();
    if (trimmed.length !== 6) {
      setError("Employee ID must be exactly 6 characters.");
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch("/api/auth/signup", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          empCode: trimmed,
          empName,
          deptName,
          sectionName,
        }),
      });

      const result = await response.json();

      if (response.ok && result.success) {
        setEmpCode("");
        setEmpName("");
        setDeptName("");
        setSectionName("");
        setSignupStatus("success");
        await new Promise((resolve) => window.setTimeout(resolve, 1800));
        setSignupStatus("");
        router.push("/login");
      } else if (response.status === 409) {
        setSignupStatusMessage(
          result.message || "This account already exists. Please sign in."
        );
        setSignupStatus("exists");
      } else {
        setError(result.message || "Unable to register employee");
      }
    } catch {
      setError("Unable to reach the registration service. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className={`${styles.page} ${styles.signupPage}`}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      <div className={styles.stagePerspective}>
        <main
          ref={cardRef}
          className={styles.stageCard}
          aria-labelledby="signup-title"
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
            {/* Left: Crisp Vector IT Support Illustration */}
            <section className={styles.illustrationPane} aria-hidden="true">
              <div className={styles.heroFrame}>
                <svg
                  className={styles.heroVector}
                  viewBox="0 0 540 420"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <defs>
                    <linearGradient id="signupBgBlob" x1="60" y1="40" x2="480" y2="380" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#eff6ff" />
                      <stop offset="100%" stopColor="#e0e7ff" />
                    </linearGradient>
                    <linearGradient id="signupMonitorGrad" x1="150" y1="75" x2="400" y2="235" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#3b82f6" />
                      <stop offset="100%" stopColor="#1e40af" />
                    </linearGradient>
                    <linearGradient id="signupDeskGrad" x1="60" y1="252" x2="480" y2="252" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#1e293b" />
                      <stop offset="100%" stopColor="#334155" />
                    </linearGradient>
                  </defs>

                  <path
                    d="M72 204 C72 104, 154 46, 276 52 C398 58, 474 128, 466 226 C458 322, 368 358, 254 352 C140 346, 72 302, 72 204 Z"
                    fill="url(#signupBgBlob)"
                  />
                  <ellipse cx="270" cy="364" rx="195" ry="12" fill="#e2e8f0" />

                  <rect x="148" y="74" width="248" height="156" rx="12" fill="#0f172a" />
                  <rect x="156" y="82" width="232" height="136" rx="7" fill="url(#signupMonitorGrad)" />

                  <rect x="172" y="96" width="84" height="108" rx="6" fill="#ffffff" fillOpacity="0.14" />
                  <circle cx="192" cy="116" r="8" fill="#ffd147" />
                  <rect x="206" y="112" width="38" height="5" rx="2.5" fill="#ffffff" fillOpacity="0.9" />
                  <rect x="182" y="134" width="62" height="5" rx="2.5" fill="#ffffff" fillOpacity="0.55" />
                  <rect x="182" y="146" width="52" height="5" rx="2.5" fill="#ffffff" fillOpacity="0.55" />
                  <rect x="182" y="158" width="58" height="5" rx="2.5" fill="#ffffff" fillOpacity="0.55" />
                  <rect x="182" y="176" width="44" height="14" rx="4" fill="#22c55e" />

                  <rect x="268" y="96" width="106" height="30" rx="6" fill="#ffffff" fillOpacity="0.95" />
                  <circle cx="283" cy="111" r="6" fill="#22c55e" />
                  <rect x="296" y="106" width="60" height="4" rx="2" fill="#1e293b" />
                  <rect x="296" y="114" width="42" height="3.5" rx="1.75" fill="#64748b" />

                  <rect x="268" y="134" width="106" height="30" rx="6" fill="#ffffff" fillOpacity="0.95" />
                  <circle cx="283" cy="149" r="6" fill="#3b82f6" />
                  <rect x="296" y="144" width="56" height="4" rx="2" fill="#1e293b" />
                  <rect x="296" y="152" width="46" height="3.5" rx="1.75" fill="#64748b" />

                  <rect x="268" y="172" width="106" height="32" rx="6" fill="#ffffff" fillOpacity="0.95" />
                  <circle cx="283" cy="188" r="6" fill="#f5b418" />
                  <rect x="296" y="183" width="64" height="4" rx="2" fill="#1e293b" />
                  <rect x="296" y="191" width="36" height="3.5" rx="1.75" fill="#64748b" />

                  <path d="M256 230 L288 230 L296 254 L248 254 Z" fill="#1e293b" />
                  <rect x="232" y="250" width="80" height="6" rx="3" fill="#0f172a" />

                  <path d="M98 220 C84 202, 86 176, 98 168 C108 182, 108 202, 102 220 Z" fill="#38bdf8" />
                  <path d="M104 220 C104 194, 118 170, 128 176 C130 192, 120 208, 108 220 Z" fill="#0284c7" />
                  <path d="M102 220 C98 198, 100 162, 110 156 C116 172, 112 200, 106 220 Z" fill="#0ea5e9" />
                  <polygon points="90,220 120,220 114,254 96,254" fill="#f5b418" />
                  <rect x="87" y="216" width="36" height="6" rx="3" fill="#ffd147" />

                  <rect x="410" y="226" width="24" height="28" rx="4" fill="#2563eb" />
                  <path d="M434 232 C442 232, 442 246, 434 246" stroke="#2563eb" strokeWidth="3.5" strokeLinecap="round" />
                  <rect x="366" y="246" width="34" height="8" rx="2" fill="#cbd5e1" />

                  <rect x="64" y="254" width="412" height="10" rx="5" fill="url(#signupDeskGrad)" />
                  <rect x="92" y="264" width="8" height="98" rx="3" fill="#1e293b" />
                  <rect x="440" y="264" width="8" height="98" rx="3" fill="#1e293b" />
                </svg>
              </div>
            </section>

            {/* Right: Employee Sign Up Card */}
            <section className={styles.loginPane}>
              <div className={`${styles.loginBox} ${styles.signupBox}`}>
                <h1 id="signup-title" className={styles.loginTitle}>
                  Sign Up
                </h1>
                <p className={`${styles.loginSub} ${styles.signupSub}`}>
                  Type your Employee ID to auto-fill your details
                </p>

                <form className={styles.form} onSubmit={handleSubmit} autoComplete="off">
                  <div className={styles.fieldGroup}>
                    <label htmlFor="empCode" className={styles.fieldLabel}>
                      Employee ID {isFetching ? "(Fetching...)" : ""}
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
                        id="empCode"
                        name="empCode"
                        autoComplete="off"
                        placeholder="Enter 6-character Employee ID"
                        maxLength={6}
                        value={empCode}
                        onChange={handleEmpCodeChange}
                        required
                      />
                    </div>
                  </div>

                  <div className={styles.fieldGroup}>
                    <label htmlFor="empName" className={styles.fieldLabel}>
                      Employee Name
                    </label>
                    <div className={styles.inputWrap}>
                      <input
                        id="empName"
                        name="empName"
                        className={styles.readOnlyInput}
                        placeholder="Auto-fetched from Employee ID"
                        value={empName}
                        readOnly
                      />
                      <svg
                        className={styles.fieldErrorIcon}
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                      >
                        <circle cx="12" cy="12" r="9" />
                        <line x1="5.6" y1="5.6" x2="18.4" y2="18.4" />
                      </svg>
                    </div>
                  </div>

                  <div className={styles.fieldGroup}>
                    <label htmlFor="deptName" className={styles.fieldLabel}>
                      Department
                    </label>
                    <div className={styles.inputWrap}>
                      <input
                        id="deptName"
                        name="deptName"
                        className={styles.readOnlyInput}
                        placeholder="Auto-fetched Department"
                        value={deptName}
                        readOnly
                      />
                      <svg
                        className={styles.fieldErrorIcon}
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                      >
                        <circle cx="12" cy="12" r="9" />
                        <line x1="5.6" y1="5.6" x2="18.4" y2="18.4" />
                      </svg>
                    </div>
                  </div>

                  <div className={styles.fieldGroup}>
                    <label htmlFor="sectionName" className={styles.fieldLabel}>
                      Section
                    </label>
                    <div className={styles.inputWrap}>
                      <input
                        id="sectionName"
                        name="sectionName"
                        className={styles.readOnlyInput}
                        placeholder="Auto-fetched Section"
                        value={sectionName}
                        readOnly
                      />
                      <svg
                        className={styles.fieldErrorIcon}
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                      >
                        <circle cx="12" cy="12" r="9" />
                        <line x1="5.6" y1="5.6" x2="18.4" y2="18.4" />
                      </svg>
                    </div>
                  </div>

                  <button
                    className={styles.submitBtn}
                    type="submit"
                    disabled={isSubmitting}
                  >
                    {isSubmitting && (
                      <span className={styles.spinner} aria-hidden="true" />
                    )}
                    <span>{isSubmitting ? "Submitting..." : "Create Account"}</span>
                  </button>

                  {error && (
                    <p role="status" aria-live="polite" className={styles.errorBox}>
                      {error}
                    </p>
                  )}

                </form>

                <p className={styles.authSwitch}>
                  Already registered?{" "}
                  <Link href="/login" className={styles.authSwitchLink}>
                    Sign in
                  </Link>
                </p>
              </div>
            </section>
          </div>

          {/* Footer */}
          <footer className={styles.stageFooter}>
            <span>
              <strong>IT Support Portal</strong> · Internal Employee Access
            </span>
          </footer>
        </main>
      </div>

      {(isSubmitting || signupStatus) && (
        <div
          className={styles.loginOverlay}
          role="status"
          aria-live={
            signupStatus === "exists" || signupStatus === "notFound"
              ? "assertive"
              : "polite"
          }
          aria-atomic="true"
          aria-busy={isSubmitting && !signupStatus}
        >
          <div className={styles.loginModal}>
            {signupStatus === "notFound" ? (
              <Image
                src="/images/employee-id-not-found.png"
                alt="Employee not found illustration"
                width={351}
                height={320}
                unoptimized
                className={styles.signupStatusImage}
              />
            ) : signupStatus === "exists" ? (
              <Image
                src="/images/already-exists.png"
                alt="Existing account icon"
                width={512}
                height={512}
                unoptimized
                className={styles.signupStatusImage}
              />
            ) : signupStatus === "success" ? (
              <div className={styles.signupSuccessBadge} aria-hidden="true">
                <svg
                  className={styles.signupIdCardMark}
                  viewBox="0 0 32 22"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="1" y="1" width="30" height="20" rx="2" fill="#ffffff" />
                  <circle cx="8" cy="8" r="2.5" fill="#dbeafe" />
                  <path d="M4.5 17c.4-2.7 1.6-4 3.5-4s3.1 1.3 3.5 4" />
                  <path d="M16 6h11m-11 4h11m-11 4h8" />
                </svg>
              </div>
            ) : (
              <span className={styles.modalSpinner} aria-hidden="true" />
            )}
            <h2 className={styles.loginModalTitle}>
              {signupStatus === "success"
                ? "Account created successfully!"
                : signupStatus === "exists"
                  ? "Account already exists"
                  : signupStatus === "notFound"
                    ? "Employee ID not found"
                  : "Creating your account..."}
            </h2>
            <p className={styles.loginModalText}>
              {signupStatus === "success"
                ? "Taking you to the login page..."
                : signupStatus === "exists" || signupStatus === "notFound"
                  ? signupStatusMessage
                  : "Please wait while we register your account."}
            </p>
            {(signupStatus === "exists" || signupStatus === "notFound") && (
              <button
                type="button"
                className={styles.signupDismissBtn}
                onClick={() => setSignupStatus("")}
              >
                OK
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
