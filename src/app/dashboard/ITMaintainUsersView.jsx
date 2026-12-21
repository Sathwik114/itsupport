"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import styles from "./admin-views.module.css";

function isItDept(dept) {
  const d = String(dept || "").trim().toLowerCase();
  return d === "it" || d.includes("information technology");
}

export default function ITMaintainUsersView({ query }) {
  const [users, setUsers] = useState([]);
  const [busyEmpId, setBusyEmpId] = useState(null);
  const [selectedEmpId, setSelectedEmpId] = useState(null);
  const [levelModalUser, setLevelModalUser] = useState(null);
  const [selectedLevel, setSelectedLevel] = useState("1");

  const loadUsers = useCallback(async () => {
    try {
      const response = await fetch("/api/it/users", { cache: "no-store" });
      if (!response.ok) return;
      const result = await response.json();
      if (result.success && Array.isArray(result.users)) {
        setUsers(result.users);
      }
    } catch {
      // Ignore transient errors
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(loadUsers, 0);
    return () => clearTimeout(t);
  }, [loadUsers]);

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.empId.toLowerCase().includes(q) ||
        u.empName.toLowerCase().includes(q) ||
        u.dept.toLowerCase().includes(q) ||
        u.section.toLowerCase().includes(q)
    );
  }, [query, users]);

  async function handleToggleActive(user) {
    if (busyEmpId) return;
    const nextActive = user.active === "Y" ? "N" : "Y";
    setBusyEmpId(user.empId);
    try {
      const response = await fetch("/api/it/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ empId: user.empId, active: nextActive }),
      });
      if (response.ok) {
        setUsers((prev) =>
          prev.map((u) =>
            u.empId === user.empId ? { ...u, active: nextActive } : u
          )
        );
      }
    } finally {
      setBusyEmpId(null);
    }
  }

  function openLevelModal(user) {
    setLevelModalUser(user);
    setSelectedLevel(user.empLevel === "2" ? "2" : "1");
  }

  async function handleSaveLevel() {
    if (!levelModalUser || busyEmpId) return;
    if (selectedLevel !== "1" && selectedLevel !== "2") return;
    const targetUser = levelModalUser;
    setBusyEmpId(targetUser.empId);
    try {
      const response = await fetch("/api/it/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ empId: targetUser.empId, empLevel: selectedLevel }),
      });
      if (response.ok) {
        const result = await response.json().catch(() => null);
        setUsers((prev) =>
          prev.map((u) =>
            u.empId === targetUser.empId
              ? {
                  ...u,
                  empLevel: selectedLevel,
                  levUpdtBy: result?.levUpdtBy || u.levUpdtBy,
                }
              : u
          )
        );
        setLevelModalUser(null);
      }
    } finally {
      setBusyEmpId(null);
    }
  }

  return (
    <div className={`${styles.wrap} ${styles.maintainUsersWrap}`}>
      <div className={`${styles.tableWrap} ${styles.maintainUsersTableWrap}`}>
        <table className={`${styles.table} ${styles.maintainUsersTable}`}>
          <thead>
            <tr>
              <th>Employee id</th>
              <th>Name</th>
              <th>Department</th>
              <th>Section</th>
              <th>Level</th>
              <th>HR Status</th>
              <th>User status</th>
              <th>Action</th>
              <th>Updt Level</th>
              <th>Updt By</th>
            </tr>
          </thead>
          <tbody>
            {filteredUsers.length === 0 ? (
              <tr>
                <td colSpan={10} style={{ textAlign: "center", padding: "24px" }}>
                  No users found.
                </td>
              </tr>
            ) : (
              filteredUsers.map((u) => {
                const isSelected = selectedEmpId === u.empId;
                const rowClassName = [
                  u.active === "N" ? styles.userRowInactive : "",
                  isSelected ? styles.userRowSelected : "",
                ]
                  .filter(Boolean)
                  .join(" ");

                return (
                <tr
                  key={u.empId}
                  className={rowClassName || undefined}
                  aria-selected={isSelected}
                  onClick={() => setSelectedEmpId(u.empId)}
                >
                  <td>
                    <span className={styles.taskPill}>{u.empId}</span>
                  </td>
                  <td>{u.empName}</td>
                  <td>{u.dept || "-"}</td>
                  <td>{u.section || "-"}</td>
                  <td>{u.empLevel || (isItDept(u.dept) ? "-" : "USER")}</td>
                  <td>
                    {u.hrStatus === "Y" || u.hrStatus === "N" ? (
                      <span
                        className={
                          u.hrStatus === "Y" ? styles.activeYes : styles.activeNo
                        }
                      >
                        {u.hrStatus === "Y" ? "Y (Active)" : "N (Inactive)"}
                      </span>
                    ) : (
                      "-"
                    )}
                  </td>
                  <td>
                    <span
                      className={
                        u.active === "Y" ? styles.activeYes : styles.activeNo
                      }
                    >
                      {u.active === "Y" ? "Y (Active)" : "N (Inactive)"}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className={
                        u.active === "Y"
                          ? styles.inactiveActionBtn
                          : styles.activeActionBtn
                      }
                      onClick={() => handleToggleActive(u)}
                      disabled={busyEmpId === u.empId}
                    >
                      {busyEmpId === u.empId
                        ? "..."
                        : u.active === "Y"
                        ? "Inactive"
                        : "Active"}
                    </button>
                  </td>
                  <td>
                    {isItDept(u.dept) ? (
                      <button
                        type="button"
                        className={styles.updateLevelBtn}
                        onClick={() => openLevelModal(u)}
                        disabled={busyEmpId === u.empId}
                      >
                        Update
                      </button>
                    ) : null}
                  </td>
                  <td>{u.levUpdtBy || "-"}</td>
                </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {levelModalUser && (
        <div
          className={styles.reportChatBackdrop}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busyEmpId) {
              setLevelModalUser(null);
            }
          }}
        >
          <section
            className={styles.levelModal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="update-level-modal-title"
          >
            <div className={styles.levelModalHeader}>
              <h3 id="update-level-modal-title" className={styles.levelModalTitle}>
                Update Level
              </h3>
              <p className={styles.levelModalSub}>
                {levelModalUser.empName} ({levelModalUser.empId})
              </p>
            </div>
            <div className={styles.levelRadioGroup}>
              <label className={styles.levelRadioOption}>
                <input
                  type="radio"
                  name="empLevelRadio"
                  value="1"
                  checked={selectedLevel === "1"}
                  onChange={() => setSelectedLevel("1")}
                />
                <span>1</span>
              </label>
              <label className={styles.levelRadioOption}>
                <input
                  type="radio"
                  name="empLevelRadio"
                  value="2"
                  checked={selectedLevel === "2"}
                  onChange={() => setSelectedLevel("2")}
                />
                <span>2</span>
              </label>
            </div>
            <div className={styles.levelModalActions}>
              <button
                type="button"
                className={styles.levelCancelBtn}
                onClick={() => setLevelModalUser(null)}
                disabled={busyEmpId === levelModalUser.empId}
              >
                Cancel
              </button>
              <button
                type="button"
                className={styles.levelOkBtn}
                onClick={handleSaveLevel}
                disabled={busyEmpId === levelModalUser.empId}
              >
                {busyEmpId === levelModalUser.empId ? "Saving..." : "OK"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
