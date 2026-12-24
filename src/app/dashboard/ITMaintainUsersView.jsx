"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import styles from "./admin-views.module.css";

function isItDept(dept) {
  const d = String(dept || "").trim().toLowerCase();
  return d === "it" || d.includes("information technology");
}

export default function ITMaintainUsersView({
  query,
  onIpDetailsChange,
  canManageLevels = false,
}) {
  const [users, setUsers] = useState([]);
  const [busyEmpId, setBusyEmpId] = useState(null);
  const [selectedEmpId, setSelectedEmpId] = useState(null);
  const [levelModalUser, setLevelModalUser] = useState(null);
  const [selectedLevel, setSelectedLevel] = useState("1");
  const [ipDetailsUser, setIpDetailsUser] = useState(null);
  const [ipDetails, setIpDetails] = useState([]);
  const [ipDetailsQuery, setIpDetailsQuery] = useState("");
  const [computerDetails, setComputerDetails] = useState([]);
  const [computerDetailsQuery, setComputerDetailsQuery] = useState("");
  const [monitorDetails, setMonitorDetails] = useState([]);
  const [monitorDetailsQuery, setMonitorDetailsQuery] = useState("");
  const [peripheralDetails, setPeripheralDetails] = useState([]);
  const [peripheralDetailsQuery, setPeripheralDetailsQuery] = useState("");
  const [ipDetailsLoading, setIpDetailsLoading] = useState(false);
  const [ipDetailsError, setIpDetailsError] = useState("");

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

  async function openIpDetailsView(user) {
    if (!user?.empId) return;
    setSelectedEmpId(user.empId);
    setIpDetailsUser(user);
    onIpDetailsChange?.(true);
    setIpDetails([]);
    setIpDetailsQuery("");
    setComputerDetails([]);
    setComputerDetailsQuery("");
    setMonitorDetails([]);
    setMonitorDetailsQuery("");
    setPeripheralDetails([]);
    setPeripheralDetailsQuery("");
    setIpDetailsError("");
    setIpDetailsLoading(true);
    try {
      const response = await fetch(
        `/api/it/users/ip-details?empId=${encodeURIComponent(user.empId)}`,
        { cache: "no-store" }
      );
      const result = await response.json();
      if (!response.ok || !result.success) {
        setIpDetailsError(result.message || "Unable to load IP address details");
        return;
      }
      setIpDetails(Array.isArray(result.details) ? result.details : []);
      setComputerDetails(
        Array.isArray(result.computerDetails) ? result.computerDetails : []
      );
      setMonitorDetails(
        Array.isArray(result.monitorDetails) ? result.monitorDetails : []
      );
      setPeripheralDetails(
        Array.isArray(result.peripheralDetails) ? result.peripheralDetails : []
      );
    } catch {
      setIpDetailsError("Unable to load IP address details");
    } finally {
      setIpDetailsLoading(false);
    }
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

  const filteredIpDetails = useMemo(() => {
    const q = ipDetailsQuery.trim().toLowerCase();
    if (!q) return ipDetails;
    return ipDetails.filter((item) =>
      [
        item.assetId,
        item.devType,
        item.serialIp,
        item.pcName,
        item.priVlan,
        item.priIp,
        item.priMac,
        item.location,
        item.reason,
        item.active,
      ].some((val) => String(val || "").toLowerCase().includes(q))
    );
  }, [ipDetails, ipDetailsQuery]);

  const filteredComputerDetails = useMemo(() => {
    const q = computerDetailsQuery.trim().toLowerCase();
    if (!q) return computerDetails;
    return computerDetails.filter((item) =>
      [
        item.assetId,
        item.refNo,
        item.priIp,
        item.priMac,
        item.model,
        item.machineType,
        item.productName,
        item.serialNo,
        item.cpu,
        item.ramType,
        item.ramSize,
        item.videoInterfaces,
        item.ssd,
        item.hdd,
        item.graphicCard,
        item.operatingSystem,
        item.location,
        item.status,
      ].some((val) => String(val || "").toLowerCase().includes(q))
    );
  }, [computerDetails, computerDetailsQuery]);

  const filteredMonitorDetails = useMemo(() => {
    const q = monitorDetailsQuery.trim().toLowerCase();
    if (!q) return monitorDetails;
    return monitorDetails.filter((item) =>
      [
        item.assetId,
        item.refNo,
        item.brand,
        item.model,
        item.size,
        item.panelType,
        item.resolution,
        item.interfaceType,
        item.serialNo,
        item.location,
        item.status,
      ].some((val) => String(val || "").toLowerCase().includes(q))
    );
  }, [monitorDetails, monitorDetailsQuery]);

  const filteredPeripheralDetails = useMemo(() => {
    const q = peripheralDetailsQuery.trim().toLowerCase();
    if (!q) return peripheralDetails;
    return peripheralDetails.filter((item) =>
      [
        item.assetId,
        item.refNo,
        item.brand,
        item.model,
        item.category,
        item.type,
        item.interfaceType,
        item.serialNo,
        item.warranty,
        item.status,
      ].some((val) => String(val || "").toLowerCase().includes(q))
    );
  }, [peripheralDetails, peripheralDetailsQuery]);

  if (ipDetailsUser) {
    return (
      <div className={`${styles.wrap} ${styles.maintainUsersWrap} ${styles.ipDetailsWrap}`}>
        <div className={styles.ipDetailsHeader}>
          <div className={styles.ipDetailsHeaderText}>
            <span className={styles.ipDetailsTitle}>IT Asset Details</span>
            <span className={styles.ipDetailsSub}>
              {ipDetailsUser.empId} · {ipDetailsUser.empName}
              {ipDetailsUser.dept ? ` · ${ipDetailsUser.dept}` : ""}
            </span>
          </div>
          <button
            type="button"
            className={styles.ipDetailsBackBtn}
            onClick={() => {
              setIpDetailsUser(null);
              onIpDetailsChange?.(false);
            }}
          >
            ← Back
          </button>
        </div>

        <div className={styles.ipDetailsSubBar}>
          <div className={styles.ipDetailsSubTitleWrap}>
            <span className={styles.ipDetailsSectionTitle}>IP Address Details</span>
          </div>
          <input
            type="text"
            className={styles.ipDetailsSearchInput}
            placeholder="Search Asset ID, PC Name, IP, MAC..."
            aria-label="Search IT asset details"
            value={ipDetailsQuery}
            onChange={(e) => setIpDetailsQuery(e.target.value)}
          />
        </div>

        <div className={`${styles.tableWrap} ${styles.ipDetailsTableWrap}`}>
          <table className={`${styles.table} ${styles.ipDetailsTable}`}>
            <thead>
              <tr>
                <th>IP ID</th>
                <th>Device Type</th>
                <th>Serial Ip</th>
                <th>PC Name</th>
                <th>PriVlan</th>
                <th>Primary Ip</th>
                <th>Primary Mac</th>
                <th>Location</th>
                <th>Active</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody>
              {ipDetailsLoading ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: "center", padding: "24px" }}>
                    Loading IP address details...
                  </td>
                </tr>
              ) : ipDetailsError ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: "center", padding: "24px" }}>
                    {ipDetailsError}
                  </td>
                </tr>
              ) : filteredIpDetails.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: "center", padding: "24px" }}>
                    No IP address details found for {ipDetailsUser.empId}.
                  </td>
                </tr>
              ) : (
                filteredIpDetails.map((item, idx) => (
                  <tr key={`${item.assetId}-${item.priIp}-${idx}`}>
                    <td>
                      <span className={styles.taskPill}>
                        {item.assetId || "-"}
                      </span>
                    </td>
                    <td>{item.devType || "-"}</td>
                    <td>{item.serialIp || "-"}</td>
                    <td>{item.pcName || "-"}</td>
                    <td>{item.priVlan || "-"}</td>
                    <td>{item.priIp || "-"}</td>
                    <td>{item.priMac || "-"}</td>
                    <td>{item.location || "-"}</td>
                    <td>{item.active || "-"}</td>
                    <td>{item.reason || "-"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className={styles.ipDetailsSubBar}>
          <div className={styles.ipDetailsSubTitleWrap}>
            <span className={styles.ipDetailsSectionTitle}>Computer Details</span>
          </div>
          <input
            type="text"
            className={styles.ipDetailsSearchInput}
            placeholder="Search Asset ID, RefNo, Model, SerialNo..."
            aria-label="Search computer details"
            value={computerDetailsQuery}
            onChange={(e) => setComputerDetailsQuery(e.target.value)}
          />
        </div>

        <div className={`${styles.tableWrap} ${styles.computerDetailsTableWrap}`}>
          <table className={`${styles.table} ${styles.ipDetailsTable}`}>
            <thead>
              <tr>
                <th>Asset ID</th>
                <th>RefNo</th>
                <th>PriIp</th>
                <th>PriMac</th>
                <th>Model</th>
                <th>MachineType</th>
                <th>ProductName</th>
                <th>SerialNo</th>
                <th>CPU</th>
                <th>RamType</th>
                <th>RamSize</th>
                <th>VideoInterfaces</th>
                <th>SSD</th>
                <th>HDD</th>
                <th>GraphicCard</th>
                <th>OperatingSystem</th>
                <th>Location</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {ipDetailsLoading ? (
                <tr>
                  <td colSpan={18} style={{ textAlign: "center", padding: "24px" }}>
                    Loading computer details...
                  </td>
                </tr>
              ) : ipDetailsError ? (
                <tr>
                  <td colSpan={18} style={{ textAlign: "center", padding: "24px" }}>
                    {ipDetailsError}
                  </td>
                </tr>
              ) : filteredComputerDetails.length === 0 ? (
                <tr>
                  <td colSpan={18} style={{ textAlign: "center", padding: "24px" }}>
                    No computer details found for {ipDetailsUser.empId}.
                  </td>
                </tr>
              ) : (
                filteredComputerDetails.map((item, idx) => (
                  <tr key={`${item.assetId}-${item.serialNo}-${idx}`}>
                    <td>
                      <span className={styles.taskPill}>
                        {item.assetId || "-"}
                      </span>
                    </td>
                    <td>{item.refNo || "-"}</td>
                    <td>{item.priIp || "-"}</td>
                    <td>{item.priMac || "-"}</td>
                    <td>{item.model || "-"}</td>
                    <td>{item.machineType || "-"}</td>
                    <td>{item.productName || "-"}</td>
                    <td>{item.serialNo || "-"}</td>
                    <td>{item.cpu || "-"}</td>
                    <td>{item.ramType || "-"}</td>
                    <td>{item.ramSize || "-"}</td>
                    <td>{item.videoInterfaces || "-"}</td>
                    <td>{item.ssd || "-"}</td>
                    <td>{item.hdd || "-"}</td>
                    <td>{item.graphicCard || "-"}</td>
                    <td>{item.operatingSystem || "-"}</td>
                    <td>{item.location || "-"}</td>
                    <td>{item.status || "-"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className={styles.ipDetailsSubBar}>
          <div className={styles.ipDetailsSubTitleWrap}>
            <span className={styles.ipDetailsSectionTitle}>Monitor Details</span>
          </div>
          <input
            type="text"
            className={styles.ipDetailsSearchInput}
            placeholder="Search Asset ID, Brand, Model, SerialNo..."
            aria-label="Search monitor details"
            value={monitorDetailsQuery}
            onChange={(e) => setMonitorDetailsQuery(e.target.value)}
          />
        </div>

        <div className={`${styles.tableWrap} ${styles.computerDetailsTableWrap}`}>
          <table className={`${styles.table} ${styles.ipDetailsTable}`}>
            <thead>
              <tr>
                <th>Asset ID</th>
                <th>RefNo</th>
                <th>Brand</th>
                <th>Model</th>
                <th>Size</th>
                <th>PanelType</th>
                <th>Resolution</th>
                <th>Interface</th>
                <th>SerialNo</th>
                <th>Location</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {ipDetailsLoading ? (
                <tr>
                  <td colSpan={11} style={{ textAlign: "center", padding: "24px" }}>
                    Loading monitor details...
                  </td>
                </tr>
              ) : ipDetailsError ? (
                <tr>
                  <td colSpan={11} style={{ textAlign: "center", padding: "24px" }}>
                    {ipDetailsError}
                  </td>
                </tr>
              ) : filteredMonitorDetails.length === 0 ? (
                <tr>
                  <td colSpan={11} style={{ textAlign: "center", padding: "24px" }}>
                    No monitor details found for {ipDetailsUser.empId}.
                  </td>
                </tr>
              ) : (
                filteredMonitorDetails.map((item, idx) => (
                  <tr key={`${item.assetId}-${item.serialNo}-${idx}`}>
                    <td>
                      <span className={styles.taskPill}>
                        {item.assetId || "-"}
                      </span>
                    </td>
                    <td>{item.refNo || "-"}</td>
                    <td>{item.brand || "-"}</td>
                    <td>{item.model || "-"}</td>
                    <td>{item.size || "-"}</td>
                    <td>{item.panelType || "-"}</td>
                    <td>{item.resolution || "-"}</td>
                    <td>{item.interfaceType || "-"}</td>
                    <td>{item.serialNo || "-"}</td>
                    <td>{item.location || "-"}</td>
                    <td>{item.status || "-"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className={styles.ipDetailsSubBar}>
          <div className={styles.ipDetailsSubTitleWrap}>
            <span className={styles.ipDetailsSectionTitle}>Peripheral Details</span>
          </div>
          <input
            type="text"
            className={styles.ipDetailsSearchInput}
            placeholder="Search Asset ID, Brand, Category, SerialNo..."
            aria-label="Search peripheral details"
            value={peripheralDetailsQuery}
            onChange={(e) => setPeripheralDetailsQuery(e.target.value)}
          />
        </div>

        <div className={`${styles.tableWrap} ${styles.computerDetailsTableWrap}`}>
          <table className={`${styles.table} ${styles.ipDetailsTable}`}>
            <thead>
              <tr>
                <th>Asset ID</th>
                <th>RefNo</th>
                <th>Brand</th>
                <th>Model</th>
                <th>Category</th>
                <th>Type</th>
                <th>Interface</th>
                <th>SerialNo</th>
                <th>Warranty</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {ipDetailsLoading ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: "center", padding: "24px" }}>
                    Loading peripheral details...
                  </td>
                </tr>
              ) : ipDetailsError ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: "center", padding: "24px" }}>
                    {ipDetailsError}
                  </td>
                </tr>
              ) : filteredPeripheralDetails.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: "center", padding: "24px" }}>
                    No peripheral details found for {ipDetailsUser.empId}.
                  </td>
                </tr>
              ) : (
                filteredPeripheralDetails.map((item, idx) => (
                  <tr key={`${item.assetId}-${item.serialNo}-${idx}`}>
                    <td>
                      <span className={styles.taskPill}>
                        {item.assetId || "-"}
                      </span>
                    </td>
                    <td>{item.refNo || "-"}</td>
                    <td>{item.brand || "-"}</td>
                    <td>{item.model || "-"}</td>
                    <td>{item.category || "-"}</td>
                    <td>{item.type || "-"}</td>
                    <td>{item.interfaceType || "-"}</td>
                    <td>{item.serialNo || "-"}</td>
                    <td>{item.warranty || "-"}</td>
                    <td>{item.status || "-"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className={`${styles.wrap} ${styles.maintainUsersWrap}`}>
      <div className={`${styles.tableWrap} ${styles.maintainUsersTableWrap}`}>
        <table
          className={`${styles.table} ${styles.maintainUsersTable} ${
            canManageLevels ? "" : styles.maintainUsersTableNoLevel
          }`}
        >
          <thead>
            <tr>
              <th>Employee ID</th>
              <th>Name</th>
              <th>Department</th>
              <th>Section</th>
              <th>Level</th>
              <th>HR Status</th>
              <th>User Status</th>
              {canManageLevels && <th>Action</th>}
              {canManageLevels && <th>Updt Level</th>}
              {canManageLevels && <th>Updt By</th>}
            </tr>
          </thead>
          <tbody>
            {filteredUsers.length === 0 ? (
              <tr>
                <td
                  colSpan={canManageLevels ? 10 : 7}
                  style={{ textAlign: "center", padding: "24px" }}
                >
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
                  title="Double-click to view IP Address Details"
                  onClick={() => setSelectedEmpId(u.empId)}
                  onDoubleClick={() => openIpDetailsView(u)}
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
                  {canManageLevels && (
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
                          ? "Make Inactive"
                          : "Make Active"}
                      </button>
                    </td>
                  )}
                  {canManageLevels && (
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
                  )}
                  {canManageLevels && <td>{u.levUpdtBy || "-"}</td>}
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

