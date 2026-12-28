"use client";

import Image from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import packageInfo from "../../package.json";
import { detectRecommendedAppBuild } from "../lib/detect-pc-arch";
import styles from "./native-titlebar.module.css";

const subscribeNoop = () => () => {};
const getIsElectronSnapshot = () =>
  Boolean(window.electronAPI?.isElectron) || window.navigator.userAgent.includes("Electron");
const getServerSnapshot = () => false;

const PROJECTS = [
  { id: "gti", label: "GTI Applications", shortcut: "Ctrl G", url: "http://10.40.10.105/" },
  { id: "it", label: "IT Web Applications", shortcut: "Ctrl I", url: "http://10.40.10.125:8005/itweb" },
];

export default function NativeTitleBar() {
  const isElectron = useSyncExternalStore(
    subscribeNoop,
    getIsElectronSnapshot,
    getServerSnapshot
  );
  const [openMenu, setOpenMenu] = useState("");
  const [showHelp, setShowHelp] = useState(false);
  const [helpQuery, setHelpQuery] = useState("");
  const [showUpdates, setShowUpdates] = useState(false);
  const [showIntercom, setShowIntercom] = useState(false);
  const [intercomItems, setIntercomItems] = useState([]);
  const [intercomLoading, setIntercomLoading] = useState(false);
  const [intercomError, setIntercomError] = useState("");
  const [pcCheckResult, setPcCheckResult] = useState(null);
  const [appVersion, setAppVersion] = useState("");
  const [zoomLevel, setZoomLevel] = useState(0);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!isElectron) return undefined;
    document.body.dataset.electronTitlebar = "true";
    let active = true;
    window.electronAPI?.getAppVersion?.().then((version) => {
      if (active && version) setAppVersion(String(version));
    });
    detectRecommendedAppBuild().then((detected) => {
      if (active) setPcCheckResult(detected);
    });
    return () => {
      active = false;
      delete document.body.dataset.electronTitlebar;
    };
  }, [isElectron]);

  useEffect(() => {
    if (!openMenu && !showHelp && !showUpdates && !showIntercom) return undefined;

    function handlePointerDown(event) {
      if (!menuRef.current?.contains(event.target)) setOpenMenu("");
    }
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setOpenMenu("");
        setShowHelp(false);
        setShowUpdates(false);
        setShowIntercom(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenu, showHelp, showUpdates, showIntercom]);

  useEffect(() => {
    if (!isElectron) return undefined;

    function handleShortcut(event) {
      if (!event.ctrlKey || event.altKey || event.metaKey) return;

      const key = event.code === "KeyG" ? "g" : event.code === "KeyI" ? "i" : event.key;
      const isZoomIn = key === "+" || key === "=" || event.code === "NumpadAdd";
      const isZoomOut = key === "-" || key === "_" || event.code === "NumpadSubtract";

      if (event.code === "KeyM" && event.shiftKey) {
        event.preventDefault();
        window.electronAPI?.controlWindow?.("toggle-maximize");
      } else if (event.code === "KeyM" && !event.shiftKey) {
        event.preventDefault();
        window.electronAPI?.controlWindow?.("minimize");
      } else if (key.toLowerCase() === "x") {
        event.preventDefault();
        applyZoom(0);
      } else if (isZoomIn || isZoomOut) {
        event.preventDefault();
        applyZoom(zoomLevel + (isZoomIn ? 1 : -1));
      } else if (key.toLowerCase() === "h") {
        event.preventDefault();
        setOpenMenu("");
        setShowUpdates(false);
        setShowHelp(true);
      } else if (key.toLowerCase() === "u") {
        event.preventDefault();
        setOpenMenu("");
        setShowHelp(false);
        setShowUpdates(true);
      } else if (key.toLowerCase() === "w") {
        event.preventDefault();
        setShowHelp(false);
        setOpenMenu("websites");
      } else if (event.code === "KeyI" && event.shiftKey) {
        event.preventDefault();
        openIntercomModal();
      } else if (!event.shiftKey && (key.toLowerCase() === "g" || key.toLowerCase() === "i")) {
        event.preventDefault();
        openProject(key.toLowerCase() === "g" ? "gti" : "it");
      }
    }

    document.addEventListener("keydown", handleShortcut);
    return () => document.removeEventListener("keydown", handleShortcut);
  }, [isElectron, zoomLevel]);

  if (!isElectron) return null;

  function applyZoom(nextLevel) {
    const boundedLevel = Math.max(-5, Math.min(5, nextLevel));
    setZoomLevel(boundedLevel);
    if (typeof window.electronAPI?.setZoomLevel === "function") {
      window.electronAPI.setZoomLevel(boundedLevel);
    } else {
      document.body.style.zoom = `${100 + boundedLevel * 10}%`;
    }
  }

  function toggleMenu(menuName) {
    setOpenMenu((current) => (current === menuName ? "" : menuName));
  }

  function openProject(projectId) {
    const project = PROJECTS.find((item) => item.id === projectId);
    if (!project) return;

    if (typeof window.electronAPI?.openProject === "function") {
      window.electronAPI.openProject(project.id);
    } else {
      window.open(project.url, "_blank", "noopener,noreferrer");
    }
    setOpenMenu("");
    setShowHelp(false);
  }

  function runWindowAction(action) {
    setOpenMenu("");
    window.electronAPI?.controlWindow?.(action);
  }

  async function openIntercomModal() {
    setOpenMenu("");
    setShowHelp(false);
    setShowUpdates(false);
    setShowIntercom(true);
    setIntercomLoading(true);
    setIntercomError("");
    try {
      const response = await fetch("/api/helpdesk/intercom", {
        cache: "no-store",
      });
      const data = await response.json();
      if (response.status === 401) {
        setIntercomItems([]);
        setIntercomError("Please sign in to view live intercom details. IT Support Desk: Ext. 1133, 1131, 1130.");
        return;
      }
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load intercom details.");
      }
      setIntercomItems(Array.isArray(data.items) ? data.items : []);
    } catch (error) {
      setIntercomError(
        error instanceof Error ? error.message : "Unable to load intercom details."
      );
    } finally {
      setIntercomLoading(false);
    }
  }

  return (
    <>
      <header className={styles.titleBar}>
        <div className={styles.brand}>
          <Image src="/images/app-logo.png" alt="" width={18} height={18} className={styles.logo} unoptimized />
          <span><b>IT Support</b></span>
        </div>

        <nav className={styles.menuBar} ref={menuRef} aria-label="Application menu">
          <div className={styles.menuGroup}>
            <button type="button" className={styles.menuButton} aria-expanded={openMenu === "websites"} onClick={() => toggleMenu("websites")}>
              Our Websites
            </button>
            {openMenu === "websites" && (
              <div className={styles.menuPanel} role="menu">
                {PROJECTS.map((project) => (
                  <button
                    key={project.id}
                    type="button"
                    role="menuitem"
                    className={styles.menuItem}
                    onClick={() => openProject(project.id)}
                  >
                    {project.label}<span>{project.shortcut}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className={styles.menuGroup}>
            <button type="button" className={styles.menuButton} aria-expanded={openMenu === "zoom"} onClick={() => toggleMenu("zoom")}>
              View
            </button>
            {openMenu === "zoom" && (
              <div className={styles.menuPanel} role="menu">
                <button type="button" role="menuitem" className={styles.menuItem} onClick={() => applyZoom(zoomLevel + 1)}>Zoom in <span>Ctrl +</span></button>
                <button type="button" role="menuitem" className={styles.menuItem} onClick={() => applyZoom(zoomLevel - 1)}>Zoom out <span>Ctrl -</span></button>
                <button type="button" role="menuitem" className={styles.menuItem} onClick={() => applyZoom(0)}>Reset zoom <span>Ctrl X</span></button>
              </div>
            )}
          </div>

          <div className={styles.menuGroup}>
            <button type="button" className={styles.menuButton} aria-expanded={openMenu === "options"} onClick={() => toggleMenu("options")}>
              Options
            </button>
            {openMenu === "options" && (
              <div className={styles.menuPanel} role="menu">
                <button type="button" role="menuitem" className={styles.menuItem} onClick={() => runWindowAction("refresh")}>
                  <span className={styles.menuOptionLabel}><span className={styles.menuIcon} aria-hidden="true">↻</span>Refresh</span><span>Ctrl R</span>
                </button>
                <button type="button" role="menuitem" className={styles.menuItem} onClick={() => runWindowAction("minimize")}>
                  <span className={styles.menuOptionLabel}><span className={styles.menuIcon} aria-hidden="true">—</span>Minimize</span><span>Ctrl M</span>
                </button>
                <button type="button" role="menuitem" className={styles.menuItem} onClick={() => runWindowAction("restore")}>
                  <span className={styles.menuOptionLabel}><span className={styles.menuIcon} aria-hidden="true">⿻</span>Restore</span><span>Ctrl Shift M</span>
                </button>
                <button type="button" role="menuitem" className={styles.menuItem} onClick={() => runWindowAction("maximize")}>
                  <span className={styles.menuOptionLabel}><span className={styles.menuIcon} aria-hidden="true">▢</span>Maximize</span><span>Ctrl Shift M</span>
                </button>
                <div className={styles.menuSeparator} role="separator" />
                <button type="button" role="menuitem" className={styles.menuItem} onClick={() => runWindowAction("close")}>
                  <span className={styles.menuOptionLabel}><span className={styles.menuIcon} aria-hidden="true">×</span>Close</span><span>Alt+F4</span>
                </button>
              </div>
            )}
          </div>

          <div className={styles.menuGroup}>
            <button
              type="button"
              className={styles.menuButton}
              aria-expanded={showUpdates}
              onClick={() => {
                setOpenMenu("");
                setShowHelp(false);
                setShowUpdates(true);
              }}
            >
              Updates
              {Boolean(appVersion && packageInfo.version && appVersion.trim() !== packageInfo.version.trim()) && (
                <span className={styles.updateDot} title="New update available" aria-label="Update available" />
              )}
            </button>
          </div>

          <div className={styles.menuGroup}>
            <button type="button" className={styles.menuButton} aria-expanded={openMenu === "help"} onClick={() => toggleMenu("help")}>
              Help
            </button>
            {openMenu === "help" && (
              <div className={styles.menuPanel} role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className={styles.menuItem}
                  onClick={() => {
                    setOpenMenu("");
                    setShowUpdates(false);
                    setShowIntercom(false);
                    setShowHelp(true);
                  }}
                >
                  How to use the app<span>Ctrl H</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className={styles.menuItem}
                  onClick={openIntercomModal}
                >
                  IT Intercom Details<span>Ctrl Shift I</span>
                </button>
              </div>
            )}
          </div>
        </nav>
        <div className={styles.dragSpace} aria-hidden="true" />
      </header>

      {showHelp && (
        <div className={styles.helpBackdrop} role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShowHelp(false);
        }}>
          <section className={styles.helpDialog} role="dialog" aria-modal="true" aria-labelledby="app-help-title">
            <div className={styles.helpHeader}>
              <h2 id="app-help-title">How to use IT Support</h2>
              <div className={styles.helpHeaderRight}>
                <div className={styles.helpSearchWrap}>
                  <input
                    type="text"
                    className={styles.helpSearchInput}
                    placeholder="Search help..."
                    aria-label="Search help topics"
                    value={helpQuery}
                    onChange={(event) => setHelpQuery(event.target.value)}
                  />
                  {helpQuery && (
                    <button
                      type="button"
                      className={styles.helpSearchClear}
                      aria-label="Clear search"
                      onClick={() => setHelpQuery("")}
                    >
                      ×
                    </button>
                  )}
                </div>
                <button type="button" className={styles.helpClose} aria-label="Close help" onClick={() => setShowHelp(false)}>×</button>
              </div>
            </div>
            <div className={styles.helpContent}>
              {(() => {
                const q = helpQuery.trim().toLowerCase();
                const match = (text) => !q || text.toLowerCase().includes(q);
                const s1 = match("1. Create your account Login Sign Up 6-character Employee ID Employee Name Department Section CREATE ACCOUNT");
                const s2 = match("2. Sign in Login corporate credentials Employee ID system password LOGIN");
                const s3 = match("3. Use normal chats search conversation group paperclip attach file image reply forward message");
                const s4 = match("4. Use IT Helpdesk Requests Raise a Request Upload File 15 MB Submit Request status tabs filters task chat");
                const s5 = match("5. Three-dots menu Theme Dark Light Logout stop background notifications New Group IT Reports IT Maintain Users");
                const s6 = match("6. Top menu bar Shortcuts Updates Our Websites Ctrl W Ctrl G Ctrl I View Zoom Ctrl + Ctrl - Ctrl X Options Refresh Ctrl R Restore Minimize Maximize Close Alt+F4 system tray Ctrl U 64-bit 32-bit Help Ctrl H IT Intercom Details Ctrl Shift I");
                const anyMatch = s1 || s2 || s3 || s4 || s5 || s6;
                return (
                  <>
                    {!anyMatch && (
                      <p className={styles.helpEmpty}>No matching help topics found for &ldquo;{helpQuery}&rdquo;.</p>
                    )}
                    {s1 && (
                      <section>
                        <h3>1. Create your account</h3>
                        <ul>
                          <li>On the Login page, select <strong>Create account</strong>.</li>
                          <li>On the Sign Up page, enter your 6-character Employee ID.</li>
                          <li>Wait for Employee Name, Department, and Section to fill in automatically.</li>
                          <li>Check that the details are yours, then select <strong>CREATE ACCOUNT</strong>.</li>
                          <li>After the account is created, return to Login.</li>
                        </ul>
                <figure className={styles.loginGuideFigure}>
                  <div className={styles.signupGuideCard}>
                    <strong className={styles.signupGuideTitle}>Sign Up</strong>
                    <span className={styles.signupGuideSubtitle}>Type your Employee ID to auto-fill your details</span>
                    <span className={styles.signupGuideLabel}>Employee ID</span>
                    <div className={`${styles.signupGuideInput} ${styles.signupGuideActive}`}>Enter 6-character Employee ID</div>
                    <span className={styles.signupGuideLabel}>Employee Name</span>
                    <div className={styles.signupGuideInput}>Auto-filled from Employee ID</div>
                    <span className={styles.signupGuideLabel}>Department</span>
                    <div className={styles.signupGuideInput}>Auto-filled Department</div>
                    <span className={styles.signupGuideLabel}>Section</span>
                    <div className={styles.signupGuideInput}>Auto-filled Section</div>
                    <div className={styles.signupGuideSubmit}>CREATE ACCOUNT</div>
                  </div>
                        <figcaption><strong>Create account:</strong><br />Enter your Employee ID only. Confirm the automatically filled details before creating the account.</figcaption>
                        </figure>
                      </section>
                    )}
                    {s2 && (
                      <section>
                        <h3>2. Sign in</h3>
                        <ul>
                          <li>Enter your Employee ID.</li>
                          <li>Enter your system password, then select <strong>LOGIN</strong>.</li>
                        </ul>
                <figure className={styles.loginGuideFigure}>
                  <div className={styles.loginGuideCard}>
                    <div className={styles.loginGuideHeading}>
                      <span className={styles.loginGuideAvatar} aria-hidden="true">👤</span>
                      <span><strong>Login</strong><small>Sign in with your corporate credentials</small></span>
                    </div>
                    <span className={styles.loginGuideLabel}>Employee ID</span>
                    <div className={styles.loginGuideInput}>Enter Employee ID</div>
                    <span className={styles.loginGuideLabel}>Password</span>
                    <div className={styles.loginGuideInput}>Enter Password</div>
                    <div className={styles.loginGuideLinks}><span>Need help?</span><strong>Create account</strong></div>
                    <div className={styles.loginGuideSubmit}>LOGIN</div>
                  </div>
                        <figcaption><strong>Login credentials:</strong><br/> Username: Your employee ID <br/>Password: use your system password.</figcaption>
                        </figure>
                      </section>
                    )}
                    {s3 && (
                      <section>
                        <h3>3. Use normal chats</h3>
                        <ul>
                          <li>Find a person or group in the left chat list, or type a name in the Search box.</li>
                          <li>Select the person or group to open its conversation.</li>
                          <li>Type your message at the bottom and press Enter or select the send button.</li>
                          <li>Select the paperclip to attach and send a file or image.</li>
                          <li>Select a message to reply, forward, or manage it. Use the chat header for group information and options.</li>
                        </ul>
                <figure className={styles.loginGuideFigure}>
                  <div className={styles.chatListGuide}>
                    <div className={styles.chatListGuideHeader}>Sathwik <span>⋮</span></div>
                    <div className={styles.chatListGuideSearch}>⌕ &nbsp; Search users, chats, messages...</div>
                    <div className={styles.chatListGuideItem}>
                      <strong>IT Helpdesk Requests <i>0</i></strong>
                      <small>Help Desk requests</small>
                    </div>
                    <div className={styles.chatListGuideItem}>
                      <strong>GTI members</strong>
                      <small>No messages yet</small>
                    </div>
                    <div className={styles.chatListGuideItem}>
                      <strong>IT personal</strong>
                      <small>No messages yet</small>
                    </div>
                    <div className={`${styles.chatListGuideItem} ${styles.chatListGuideSelected}`}>
                      <strong>Masthan (111075) <small>09:08 AM</small></strong>
                      <small>Latest message preview</small>
                    </div>
                    <div className={styles.chatListGuideItem}>
                      <strong>Narasimha (140287)</strong>
                      <small>No messages yet</small>
                    </div>
                  </div>
                        <figcaption><strong>Choose a conversation:</strong><br />Search for a colleague or select a group from this list. The selected conversation opens beside the list.</figcaption>
                        </figure>
                      </section>
                    )}
                    {s4 && (
                      <section>
                        <h3>4. Use IT Helpdesk Requests</h3>
                        <ul>
                          <li>Select <strong>IT Helpdesk Requests</strong> from the left list.</li>
                          <li>Select <strong>Raise a Request</strong>.</li>
                          <li>Describe the problem clearly in the issue box.</li>
                          <li>Optionally select <strong>Upload File</strong> to attach a screenshot or document smaller than 15 MB.</li>
                          <li>Select <strong>Submit Request</strong>. Your request will appear in the helpdesk list.</li>
                          <li>Use the status tabs and filters to find your request. Select its chat icon to send or read updates.</li>
                        </ul>
                <figure className={styles.loginGuideFigure}>
                  <div className={styles.requestGuideCard}>
                    <div className={styles.requestGuideHeader}>
                      <strong>Raise a Request</strong>
                      <span aria-hidden="true">×</span>
                    </div>
                    <div className={styles.requestGuideBody}>
                      <span className={styles.requestGuideLabel}>Describe your issue</span>
                      <div className={styles.requestGuideTextarea}>Write your IT support request...</div>
                      <span className={styles.requestGuideLabel}>Attachment (optional, &lt; 15 MB)</span>
                      <div className={styles.requestGuideUpload}>Attach file&nbsp; · &nbsp;Upload File</div>
                      <div className={styles.requestGuideActions}>
                        <span>Cancel</span><strong>Submit Request</strong>
                      </div>
                    </div>
                  </div>
                        <figcaption><strong>Raise a Request:</strong><br />Describe the issue, attach a file if needed, then submit it. Track it from the helpdesk list.</figcaption>
                        </figure>
                      </section>
                    )}
                    {s5 && (
                      <section>
                        <h3>5. Three-dots (⋮) menu — Theme &amp; Logout</h3>
                        <ul>
                          <li>Click the <strong>⋮</strong> (three-dots) icon at the top-right of the left chat header (above the Search box).</li>
                          <li>Select <strong>Theme</strong> to open the theme popup and switch between <strong>Dark</strong> and <strong>Light</strong> mode (saved to your account).</li>
                          <li>Select <strong>Logout</strong> to sign out and stop background desktop notifications. Your login stays saved when you close/reopen the app unless you click <strong>Logout</strong>.</li>
                          <li>Additional items in the <strong>⋮</strong> menu (based on your role): <strong>New Group</strong> (create a group chat), <strong>IT Reports</strong> (view Helpdesk reports), and <strong>IT Maintain Users</strong> (enable/disable employee accounts).</li>
                        </ul>
                <figure className={styles.loginGuideFigure}>
                  <div className={styles.dotsMenuGuideCard}>
                    <div className={styles.dotsMenuGuideHeader}>
                      <span>Sathwik</span>
                      <span className={styles.dotsIconActive}>⋮</span>
                    </div>
                    <div className={styles.dotsMenuGuideDropdown}>
                      <div>IT Reports</div>
                      <div>IT Maintain Users</div>
                      <div>New Group</div>
                      <div className={styles.dotsMenuHighlight}>Theme <span>Dark / Light</span></div>
                      <div className={styles.dotsMenuLogout}>Logout</div>
                    </div>
                  </div>
                        <figcaption><strong>Three-dots (⋮) menu:</strong><br />Click the <strong>⋮</strong> icon at the top of your chat list to open the menu. Use <strong>Theme</strong> to switch between Dark and Light mode for your account, or click <strong>Logout</strong> to sign out and stop background desktop notifications. IT members also have quick access to <strong>New Group</strong>, <strong>IT Reports</strong>, and <strong>IT Maintain Users</strong>.</figcaption>
                        </figure>

                        <figure className={styles.loginGuideFigure}>
                          <div className={styles.navPreviewCard}>
                            <div className={styles.dotsSubHeader}>Choose Theme</div>
                            <div className={styles.dotsThemeGrid}>
                              <div className={styles.dotsThemeDark}><strong>Dark</strong><span>Default</span></div>
                              <div className={styles.dotsThemeLight}><strong>Light</strong><span>Bright UI</span></div>
                            </div>
                          </div>
                          <figcaption><strong>1. Theme (Dark / Light):</strong><br />Opens a popup to switch between <strong>Dark</strong> and <strong>Light</strong> theme. Your selected theme is saved to your user account and applies automatically whenever you sign in.</figcaption>
                        </figure>

                        <figure className={styles.loginGuideFigure}>
                          <div className={styles.navPreviewCard}>
                            <div className={styles.dotsSubHeader}>Account Session</div>
                            <div className={styles.dotsLogoutPreview}>
                              <div className={styles.dotsLogoutRow}><span>Logged in as</span><strong>Employee</strong></div>
                              <div className={styles.dotsLogoutBtn}>Logout &amp; Stop Notifications</div>
                            </div>
                          </div>
                          <figcaption><strong>2. Logout:</strong><br />Signs out of your account, clears your saved desktop session, and stops background message notifications. If you only close the window with <strong>×</strong>, you stay logged in and keep receiving notifications.</figcaption>
                        </figure>

                        <figure className={styles.loginGuideFigure}>
                          <div className={styles.navPreviewCard}>
                            <div className={styles.dotsSubHeader}>New Group</div>
                            <div className={styles.dotsGroupPreview}>
                              <div className={styles.dotsGroupInput}>Group Name...</div>
                              <div className={styles.dotsGroupCheck}>☑ Rajesh (IT)</div>
                              <div className={styles.dotsGroupCheck}>☑ Sathwik (IT)</div>
                              <div className={styles.dotsGroupBtn}>Create Group</div>
                            </div>
                          </div>
                          <figcaption><strong>3. New Group:</strong><br />Enter a group name, select employees using the checkboxes, and create a custom group chat. You automatically become the group admin.</figcaption>
                        </figure>

                        <figure className={styles.loginGuideFigure}>
                          <div className={styles.navPreviewCard}>
                            <div className={styles.dotsSubHeader}>IT Reports (IT Team)</div>
                            <div className={styles.dotsReportsPreview}>
                              <div className={styles.dotsReportsBadges}>
                                <span>Total: 12</span>
                                <span>Pending: 2</span>
                                <span>Done: 10</span>
                              </div>
                              <div className={styles.dotsReportsRow}><span>TASK #1</span><span>Export Excel</span></div>
                            </div>
                          </div>
                          <figcaption><strong>4. IT Reports (IT Department):</strong><br />View all IT Helpdesk requests in a table with status, technician, and date filters, plus one-click <strong>Export Excel</strong>.</figcaption>
                        </figure>

                        <figure className={styles.loginGuideFigure}>
                          <div className={styles.navPreviewCard}>
                            <div className={styles.dotsSubHeader}>IT Maintain Users (IT Level 1)</div>
                            <div className={styles.dotsUsersPreview}>
                              <div><span>230022 · Shakeer</span><span className={styles.dotsUserActive}>Enabled</span></div>
                              <div><span>250476 · Rajesh</span><span className={styles.dotsUserDisabled}>Disabled</span></div>
                            </div>
                          </div>
                          <figcaption><strong>5. IT Maintain Users (IT Level 1):</strong><br />Enable or disable employee accounts. Disabled users (<code>Active = N</code>) cannot sign in until re-enabled.</figcaption>
                        </figure>
                      </section>
                    )}
                    {s6 && (
                      <section>
                        <h3>6. Top menu bar, Shortcuts &amp; Updates</h3>
                        <ul>
                          <li><strong>Our Websites (Ctrl W):</strong> Launch <strong>GTI Applications (Ctrl G)</strong> or <strong>IT Web Applications (Ctrl I)</strong> in your browser.</li>
                          <li><strong>View:</strong> Adjust zoom with <strong>Zoom in (Ctrl +)</strong>, <strong>Zoom out (Ctrl -)</strong>, or <strong>Reset zoom (Ctrl X)</strong>.</li>
                          <li><strong>Options:</strong> <strong>Refresh (Ctrl R)</strong> reloads the page; <strong>Restore</strong> resizes to a smaller centered window; <strong>Minimize</strong> minimizes to the taskbar; <strong>Maximize</strong> fills the screen; <strong>Close (Alt+F4)</strong> hides the app to the Windows system tray so message notifications keep arriving.</li>
                          <li><strong>Updates (Ctrl U):</strong> Opens <strong>IT Support Updates &amp; Downloads</strong> to view your <strong>Current App Version</strong> vs <strong>Latest Version</strong>, click <strong>Check for Updates</strong>, or download the <strong>64-bit / 32-bit</strong> installer.</li>
                          <li><strong>Help:</strong> <strong>How to use the app (Ctrl H)</strong> opens this guide, and <strong>IT Intercom Details (Ctrl Shift I)</strong> shows IT extension numbers.</li>
                        </ul>

                        <figure className={styles.loginGuideFigure}>
                          <div className={styles.navPreviewCard}>
                            <div className={styles.navPreviewStrip}>
                              <span className={styles.navPreviewBtnActive}>Our Websites</span>
                              <span>View</span>
                              <span>Options</span>
                              <span>Updates</span>
                              <span>Help</span>
                            </div>
                            <div className={styles.navPreviewMenu}>
                              <div><strong>GTI Applications</strong><span>Ctrl G</span></div>
                              <div><strong>IT Web Applications</strong><span>Ctrl I</span></div>
                            </div>
                          </div>
                          <figcaption><strong>1. Our Websites (Ctrl W):</strong><br />Quickly open <strong>GTI Applications (Ctrl G)</strong> or <strong>IT Web Applications (Ctrl I)</strong> directly in your default web browser without leaving the app.</figcaption>
                        </figure>

                        <figure className={styles.loginGuideFigure}>
                          <div className={styles.navPreviewCard}>
                            <div className={styles.navPreviewStrip}>
                              <span>Our Websites</span>

                              <span className={styles.navPreviewBtnActive}>View</span>
                              <span>Options</span>
                              <span>Updates</span>
                              <span>Help</span>
                            </div>
                            <div className={styles.navPreviewMenu}>
                              <div><strong>Zoom in</strong><span>Ctrl +</span></div>
                              <div><strong>Zoom out</strong><span>Ctrl -</span></div>
                              <div><strong>Reset zoom</strong><span>Ctrl X</span></div>
                            </div>
                          </div>
                          <figcaption><strong>2. View (Zoom Controls):</strong><br />Increase or decrease the interface size anytime using <strong>Zoom in (Ctrl +)</strong>, <strong>Zoom out (Ctrl -)</strong>, or return to 100% with <strong>Reset zoom (Ctrl X)</strong>.</figcaption>
                        </figure>

                        <figure className={styles.loginGuideFigure}>
                          <div className={styles.navPreviewCard}>
                            <div className={styles.navPreviewStrip}>
                              <span>Our Websites</span>
                              <span>View</span>
                              <span className={styles.navPreviewBtnActive}>Options</span>
                              <span>Updates</span>
                              <span>Help</span>
                            </div>
                            <div className={styles.navPreviewMenu}>
                              <div><strong>↻ &nbsp;Refresh</strong><span>Ctrl R</span></div>
                              <div><strong>— &nbsp;Minimize</strong><span>Ctrl M</span></div>
                              <div><strong>l to search bar in the left
                                □ &nbsp;Restore</strong><span>Ctrl Shift M</span></div>
                              <div><strong>▢ &nbsp;Maximize</strong><span>Ctrl Shift M</span></div>
                              <div className={styles.navPreviewDanger}><strong>× &nbsp;Close</strong><span>Alt+F4</span></div>
                            </div>
                          </div>
                          <figcaption><strong>3. Options (Window Controls):</strong><br />Use <strong>Refresh (Ctrl R)</strong> to reload, <strong>Restore</strong> for a smaller centered window, <strong>Minimize</strong> / <strong>Maximize</strong> to resize, or <strong>Close (Alt+F4)</strong> to hide the app to the Windows system tray while keeping background notifications active.</figcaption>
                        </figure>

                        <figure className={styles.loginGuideFigure}>
                          <div className={styles.navPreviewCard}>
                            <div className={styles.navPreviewStrip}>
                              <span>Our Websites</span>
                              <span>View</span>
                              <span>Options</span>
                              <span className={styles.navPreviewBtnUpdates}>Updates</span>
                              <span>Help</span>
                            </div>
                            <div className={styles.navPreviewUpdatesBox}>
                              <div className={styles.navPreviewVerRow}>
                                <div><small>CURRENT</small><strong>v{appVersion || packageInfo.version}</strong></div>
                                <div><small>LATEST</small><strong>v{packageInfo.version}</strong></div>
                              </div>
                              <div className={styles.navPreviewCheckBtn}>Check for Updates</div>
                              <div className={styles.navPreviewDlRow}>
                                <span className={styles.navPreviewDl64}>64-bit</span>
                                <span className={styles.navPreviewDl32}>32-bit</span>
                              </div>
                            </div>
                          </div>
                          <figcaption><strong>4. Updates (Ctrl U · v{appVersion || packageInfo.version}):</strong><br />Opens the <strong>IT Support Updates &amp; Downloads</strong> popup showing your installed version, latest available version, a <strong>Check for Updates</strong> button, and direct <strong>64-bit / 32-bit</strong> installer downloads.</figcaption>
                        </figure>

                        <figure className={styles.loginGuideFigure}>
                          <div className={styles.navPreviewCard}>
                            <div className={styles.navPreviewStrip}>
                              <span>Our Websites</span>
                              <span>View</span>
                              <span>Options</span>
                              <span>Updates</span>
                              <span className={styles.navPreviewBtnActive}>Help</span>
                            </div>
                            <div className={styles.navPreviewMenu}>
                              <div><strong>How to use the app</strong><span>Ctrl H</span></div>
                              <div><strong>IT Intercom Details</strong><span>Ctrl Shift I</span></div>
                            </div>
                          </div>
                          <figcaption><strong>5. Help (Ctrl H &amp; Ctrl Shift I):</strong><br />Opens this <strong>How to use IT Support</strong> guide (<strong>Ctrl H</strong>) to search topics and shortcuts, or opens <strong>IT Intercom Details</strong> (<strong>Ctrl Shift I</strong>) to view IT extension numbers.</figcaption>
                        </figure>
                      </section>
                    )}
                  </>
                );
              })()}
            </div>
          </section>
        </div>
      )}
      {showUpdates && (
        <div className={styles.helpBackdrop} role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShowUpdates(false);
        }}>
          <section className={styles.updatesDialog} role="dialog" aria-modal="true" aria-labelledby="app-updates-title">
            <div className={styles.helpHeader}>
              <h2 id="app-updates-title">IT Support Updates &amp; Downloads</h2>
              <button type="button" className={styles.helpClose} aria-label="Close updates" onClick={() => setShowUpdates(false)}>×</button>
            </div>
            <div className={styles.updatesBody}>
              <div className={styles.versionGrid}>
                <div className={styles.versionBox}>
                  <span>Current App Version</span>
                  <strong>v{appVersion || packageInfo.version}</strong>
                </div>
                <div className={styles.versionBox}>
                  <span>Latest Version</span>
                  <strong>v{packageInfo.version}</strong>
                </div>
              </div>

              <div className={styles.updatesCheckRow}>
                <p>Check for automatic updates or download the Windows installer directly.</p>
                <button
                  type="button"
                  className={styles.checkUpdateBtn}
                  onClick={() => window.electronAPI?.checkForUpdates?.()}
                >
                  Check for Updates
                </button>
              </div>

              <div className={styles.updatesDownloadCard}>
                <div className={styles.updatesDownloadTitle}>Download IT Support App (downloadITSApp)</div>
                <div className={styles.updatesDownloadActions}>
                  <a
                    className={styles.downloadLinkBtn}
                    href="/downloads/IT-Support-Setup-64bit.exe"
                    download={`GTI IT Support Setup ${packageInfo.version}-x64.exe`}
                  >
                    Download 64-bit
                    <span>Windows 10 / 11 (x64)</span>
                  </a>
                  <a
                    className={`${styles.downloadLinkBtn} ${styles.downloadLinkBtnSecondary}`}
                    href="/downloads/IT-Support-Setup-32bit.exe"
                    download={`GTI IT Support Setup ${packageInfo.version}-ia32.exe`}
                  >
                    Download 32-bit
                    <span>Windows 7 / 10 (ia32)</span>
                  </a>
                </div>
                <div className={styles.pcCheckWrap}>
                  <div className={styles.pcCheckResult} role="status">
                    {pcCheckResult ? (
                      <>
                        <strong>Recommended: {pcCheckResult.arch}</strong> — {pcCheckResult.message}
                      </>
                    ) : (
                      "Checking your PC..."
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}
      {showIntercom && (
        <div className={styles.helpBackdrop} role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShowIntercom(false);
        }}>
          <section className={styles.intercomDialog} role="dialog" aria-modal="true" aria-labelledby="app-intercom-title">
            <div className={styles.helpHeader}>
              <h2 id="app-intercom-title">IT Intercom Details</h2>
              <button type="button" className={styles.helpClose} aria-label="Close intercom details" onClick={() => setShowIntercom(false)}>×</button>
            </div>
            <div className={styles.intercomBody}>
              {intercomLoading && (
                <p className={styles.intercomMessage}>Loading intercom details...</p>
              )}
              {!intercomLoading && intercomError && (
                <p className={styles.intercomMessage} role="alert">{intercomError}</p>
              )}
              {!intercomLoading && !intercomError && intercomItems.length === 0 && (
                <p className={styles.intercomMessage}>No intercom numbers found.</p>
              )}
              {!intercomLoading && !intercomError && intercomItems.length > 0 && (
                <div className={styles.intercomList}>
                  {intercomItems.map((item, idx) => (
                    <div key={`${item.intercom}-${idx}`} className={styles.intercomRow}>
                      <span className={styles.intercomName}>{item.empName || "-"}</span>
                      <span className={styles.intercomExt}>Ext. {item.intercom || "-"}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
