"use client";

import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { formatMessageDateDivider, getMessageDateKey } from "../../lib/chat-date";
import styles from "./admin-views.module.css";

function csvCell(value) {
  const str = String(value ?? "").replace(/"/g, '""');
  return `"${str}"`;
}

function formatReportDate(value) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString()
    : "-";
}

function getTodayDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getWeeksForYear(year) {
  const yearStart = new Date(year, 0, 1);
  const yearEnd = new Date(year, 11, 31);
  const firstMonday = new Date(yearStart);
  firstMonday.setDate(firstMonday.getDate() - ((firstMonday.getDay() + 6) % 7));
  const weeks = [];

  for (
    const weekStart = new Date(firstMonday);
    weekStart <= yearEnd;
    weekStart.setDate(weekStart.getDate() + 7)
  ) {
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);
    weeks.push({
      number: weeks.length + 1,
      start: new Date(Math.max(weekStart.getTime(), yearStart.getTime())),
      end: new Date(Math.min(weekEnd.getTime(), yearEnd.getTime())),
    });
  }

  return weeks.reverse();
}

function formatWeekRange({ start, end }) {
  const formatDate = (date) =>
    date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return `${formatDate(start)} – ${formatDate(end)}`;
}

function getCurrentWeekNumber() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const currentWeek = getWeeksForYear(today.getFullYear()).find(
    ({ start, end }) => today >= start && today <= end
  );
  return currentWeek?.number || 1;
}

export default function ITReportsView({ onClose, onPreviewFile }) {
  const [requests, setRequests] = useState([]);
  const [selectedReportId, setSelectedReportId] = useState(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [techFilter, setTechFilter] = useState("");
  const [dateMode, setDateMode] = useState("");
  const [selectedDate, setSelectedDate] = useState(() => getTodayDateString());
  const [selectedWeek, setSelectedWeek] = useState(() =>
    getCurrentWeekNumber()
  );
  const [weekMenuOpen, setWeekMenuOpen] = useState(false);
  const [selectedYear, setSelectedYear] = useState(() =>
    String(new Date().getFullYear())
  );
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [chatModalReport, setChatModalReport] = useState(null);
  const [taskChatMessages, setTaskChatMessages] = useState([]);
  const [taskChatLoading, setTaskChatLoading] = useState(false);
  const [taskChatError, setTaskChatError] = useState("");
  const taskChatBodyRef = useRef(null);

  const loadReports = useCallback(async () => {
    try {
      const response = await fetch("/api/helpdesk/requests", {
        cache: "no-store",
      });
      if (!response.ok) return;
      const result = await response.json();
      if (result.success && Array.isArray(result.requests)) {
        setRequests(result.requests);
      }
    } catch {
      // Ignore transient polling errors
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(loadReports, 0);
    return () => clearTimeout(t);
  }, [loadReports]);

  const openTaskChatModal = useCallback(async (report) => {
    if (!report?.id) return;
    setSelectedReportId(report.id);
    setChatModalReport(report);
    setTaskChatMessages([]);
    setTaskChatError("");
    setTaskChatLoading(true);
    try {
      const response = await fetch(
        `/api/helpdesk/task-chat?requestId=${encodeURIComponent(report.id)}`,
        { cache: "no-store" }
      );
      const result = await response.json();
      if (!response.ok || !result.success) {
        setTaskChatError(result.message || "Unable to load task chat");
        return;
      }
      setTaskChatMessages(Array.isArray(result.messages) ? result.messages : []);
    } catch {
      setTaskChatError("Unable to load task chat");
    } finally {
      setTaskChatLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!chatModalReport) return undefined;
    function handleEsc(event) {
      if (event.key === "Escape") {
        setChatModalReport(null);
      }
    }
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, [chatModalReport]);

  useLayoutEffect(() => {
    const el = taskChatBodyRef.current;
    if (!el || !chatModalReport || taskChatLoading) return;
    el.scrollTop = el.scrollHeight;
  }, [chatModalReport, taskChatLoading, taskChatMessages]);

  const technicians = useMemo(() => {
    const map = new Map();
    for (const req of requests) {
      if (req.tookOverByEmpId) {
        map.set(
          req.tookOverByEmpId,
          req.tookOverByName || req.tookOverByEmpId
        );
      }
    }
    return Array.from(map.entries()).map(([empId, name]) => ({ empId, name }));
  }, [requests]);

  const availableYears = useMemo(() => {
    const years = new Set([String(new Date().getFullYear())]);
    for (const request of requests) {
      if (!request.createdAtIso) continue;
      const year = new Date(request.createdAtIso).getFullYear();
      if (!Number.isNaN(year)) years.add(String(year));
    }
    return Array.from(years).sort((a, b) => Number(b) - Number(a));
  }, [requests]);

  const weekOptions = useMemo(
    () => getWeeksForYear(Number(selectedYear)),
    [selectedYear]
  );
  const selectedWeekOption =
    weekOptions.find((week) => week.number === selectedWeek) ||
    weekOptions[0] ||
    null;

  const filteredRequests = useMemo(() => {
    const q = query.trim().toLowerCase();
    return requests.filter((r) => {
      if (
        statusFilter &&
        statusFilter !== "all" &&
        r.status !== statusFilter
      ) {
        return false;
      }
      if (
        techFilter &&
        techFilter !== "all" &&
        r.tookOverByEmpId !== techFilter
      ) {
        return false;
      }

      const created = r.createdAtIso ? new Date(r.createdAtIso) : null;
      if (created && !Number.isNaN(created.getTime())) {
        if (dateMode === "date" && selectedDate) {
          const start = new Date(`${selectedDate}T00:00:00`);
          const end = new Date(`${selectedDate}T23:59:59.999`);
          if (created < start || created > end) return false;
        } else if (dateMode === "week") {
          const week = weekOptions.find(
            (option) => option.number === selectedWeek
          );
          if (week) {
            const start = new Date(week.start);
            start.setHours(0, 0, 0, 0);
            const end = new Date(week.end);
            end.setHours(23, 59, 59, 999);
            if (created < start || created > end) return false;
          } else {
            return false;
          }
        } else if (
          dateMode === "year" &&
          selectedYear &&
          created.getFullYear() !== Number(selectedYear)
        ) {
          return false;
        } else if (dateMode === "range") {
          if (fromDate && created < new Date(`${fromDate}T00:00:00`)) {
            return false;
          }
          if (toDate && created > new Date(`${toDate}T23:59:59.999`)) {
            return false;
          }
        }
      }

      if (!q) return true;
      return (
        `#${r.id}`.toLowerCase().includes(q) ||
        r.requesterEmpId.toLowerCase().includes(q) ||
        r.requesterName.toLowerCase().includes(q) ||
        r.requesterDept.toLowerCase().includes(q) ||
        r.requesterSection.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        (r.tookOverByName || "").toLowerCase().includes(q)
      );
    });
  }, [
    dateMode,
    fromDate,
    query,
    requests,
    selectedDate,
    selectedYear,
    statusFilter,
    techFilter,
    toDate,
    selectedWeek,
    weekOptions,
  ]);

  const summary = useMemo(() => {
    let pending = 0;
    let inProgress = 0;
    let completed = 0;
    for (const r of filteredRequests) {
      if (r.status === "pending") pending += 1;
      else if (r.status === "took_over") inProgress += 1;
      else if (r.status === "completed") completed += 1;
    }
    return {
      total: filteredRequests.length,
      pending,
      inProgress,
      completed,
    };
  }, [filteredRequests]);

  function handleYearChange(year) {
    const nextWeeks = getWeeksForYear(Number(year));
    setSelectedYear(year);
    if (!nextWeeks.some((week) => week.number === selectedWeek)) {
      setSelectedWeek(nextWeeks[0]?.number || 1);
    }
  }

  function handleExportExcel() {
    const headers = [
      "Task ID",
      "Date",
      "From User",
      "Department",
      "Section",
      "Took By",
      "Takeover Time",
      "Status",
      "Problem Description",
    ];
    const lines = [headers.map(csvCell).join(",")];
    for (const r of filteredRequests) {
      lines.push(
        [
          `#${r.id}`,
          formatReportDate(r.createdAtIso),
          `${r.requesterEmpId} | ${r.requesterName}`,
          r.requesterDept,
          r.requesterSection,
          r.tookOverByEmpId || "-",
          r.tookOverAt || "-",
          r.status.toUpperCase(),
          r.description,
        ]
          .map(csvCell)
          .join(",")
      );
    }

    const blob = new Blob([lines.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "it-helpdesk-reports.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  if (chatModalReport) {
    return (
      <div className={`${styles.wrap} ${styles.reportsWrap} ${styles.ipDetailsWrap}`}>
        <div className={styles.ipDetailsHeader}>
          <div className={styles.ipDetailsHeaderText}>
            <span className={styles.ipDetailsTitle}>
              Task #{chatModalReport.id} ·{" "}
              {chatModalReport.status === "took_over"
                ? "TOOK OVER"
                : chatModalReport.status === "completed"
                ? "COMPLETED"
                : String(chatModalReport.status || "").toUpperCase()}
              {chatModalReport.status === "took_over" && chatModalReport.tookOverAt ? (
                <span className={styles.reportHeaderTime}>
                  {" "}({chatModalReport.tookOverAt})
                </span>
              ) : chatModalReport.status === "completed" && chatModalReport.completedAt ? (
                <span className={styles.reportHeaderTime}>
                  {" "}({chatModalReport.completedAt})
                </span>
              ) : null}
            </span>
            <span className={styles.ipDetailsSub}>
              {chatModalReport.requesterEmpId} · {chatModalReport.requesterName}
              {chatModalReport.requesterDept
                ? ` · ${chatModalReport.requesterDept}`
                : ""}
              {chatModalReport.requesterSection
                ? ` · ${chatModalReport.requesterSection}`
                : ""}
            </span>
          </div>
          <button
            type="button"
            className={styles.ipDetailsBackBtn}
            onClick={() => setChatModalReport(null)}
          >
            ← Back
          </button>
        </div>

        <div className={styles.reportDetailSection}>
          <div className={`${styles.ipDetailsSubTitleWrap} ${styles.reportProblemHeaderRow}`}>
            <span className={styles.ipDetailsSectionTitle}>Problem</span>
            <span className={styles.reportProblemDate}>
              Date: {formatReportDate(chatModalReport.createdAtIso)}
            </span>
          </div>
          <div className={styles.reportProblemBox}>
            <p className={styles.reportProblemText}>
              {chatModalReport.description || "-"}
            </p>
          </div>
        </div>

        <div className={styles.reportChatSection}>
          <div className={`${styles.ipDetailsSubTitleWrap} ${styles.reportProblemHeaderRow}`}>
            <span className={styles.ipDetailsSectionTitle}>Task Chat</span>
            <span className={styles.reportProblemDate}>
              Took By: {chatModalReport.tookOverByName || chatModalReport.tookOverByEmpId || "-"}
            </span>
          </div>
          <div ref={taskChatBodyRef} className={styles.reportTaskChatFullBody}>
            {taskChatLoading ? (
              <p className={styles.reportChatEmpty}>Loading task chat...</p>
            ) : taskChatError ? (
              <p className={styles.reportChatEmpty}>{taskChatError}</p>
            ) : taskChatMessages.length === 0 ? (
              <p className={styles.reportChatEmpty}>No task chat messages yet.</p>
            ) : (
              taskChatMessages.map((m, index) => {
                const dateKey = getMessageDateKey(m.createdAtMs);
                const prevDateKey =
                  index > 0
                    ? getMessageDateKey(taskChatMessages[index - 1].createdAtMs)
                    : "";
                const showDateDivider = Boolean(dateKey && dateKey !== prevDateKey);
                return (
                  <Fragment key={m.id}>
                    {showDateDivider && (
                      <div className={styles.reportDateDividerRow}>
                        <span className={styles.reportDateDividerPill}>
                          {formatMessageDateDivider(m.createdAtMs)}
                        </span>
                      </div>
                    )}
                    <div
                      className={
                        m.fromMe
                          ? styles.reportChatBubbleMe
                          : styles.reportChatBubbleOther
                      }
                    >
                      {m.text && <div className={styles.reportChatText}>{m.text}</div>}
                      {m.file && (
                        <div className={styles.reportBubbleMedia}>
                          {m.file.type?.startsWith("image/") ? (
                            <button
                              type="button"
                              className={styles.reportBubbleImageBtn}
                              onClick={() => onPreviewFile?.(m.file)}
                              aria-label={`Open ${m.file.name}`}
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={m.file.url}
                                alt={m.file.name}
                                className={styles.reportBubbleImage}
                              />
                            </button>
                          ) : (
                            <button
                              type="button"
                              className={styles.reportFileBtn}
                              onClick={() => onPreviewFile?.(m.file)}
                            >
                              📎 {m.file.name}
                            </button>
                          )}
                        </div>
                      )}
                      <span className={styles.reportChatMeta}>
                        <span>{m.sender} · {m.time}</span>
                        {m.isSeen ? (
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            aria-label="Seen"
                            title="Seen"
                          >
                            <circle cx="12" cy="12" r="10" fill="#2563eb" />
                            <path
                              d="m7.5 12.5 3 3 6-6.5"
                              fill="none"
                              stroke="#ffffff"
                              strokeWidth="2.3"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        ) : (
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            aria-label="Unread"
                            title="Unread"
                          >
                            <circle
                              cx="12"
                              cy="12"
                              r="9"
                              fill="none"
                              stroke="#94a3b8"
                              strokeWidth="2"
                            />
                          </svg>
                        )}
                      </span>
                    </div>
                  </Fragment>
                );
              })
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <header className={styles.reportsHeader}>
        <div className={styles.reportsHeaderInfo}>
          <span className={styles.reportsHeaderTitle}>IT Reports</span>
          <span className={styles.reportsHeaderSub}>
            Helpdesk request overview
          </span>
        </div>
        <div className={`${styles.statsCol} ${styles.reportsHeaderStats}`}>
          <div className={styles.statCard}>
            <span>Total Requests</span>
            <strong>{summary.total}</strong>
          </div>
          <div className={styles.statCard}>
            <span>Pending</span>
            <strong>{summary.pending}</strong>
          </div>
          <div className={styles.statCard}>
            <span>In Progress</span>
            <strong>{summary.inProgress}</strong>
          </div>
          <div className={styles.statCard}>
            <span>Completed</span>
            <strong>{summary.completed}</strong>
          </div>
        </div>
        <button
          type="button"
          className={styles.reportsCloseBtn}
          onClick={onClose}
          aria-label="Close IT Reports"
          title="Close"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </header>

      <div className={`${styles.wrap} ${styles.reportsWrap}`}>
      <div
        className={`${styles.filterToolbar} ${
            dateMode === "range"
              ? styles.filterToolbarRange
              : dateMode === "week"
              ? styles.filterToolbarWeek
              : ""
          }`}
      >
        <div className={styles.filterField}>
          <input
            id="report-search"
            type="text"
            className={styles.filterInput}
            placeholder="Search by Task ID, User, Department, Section, Problem..."
            aria-label="Search reports"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className={styles.reportFilterGroup}>
          <div className={`${styles.filterField} ${styles.compactFilterField}`}>
            <select
              id="report-status"
              aria-label="Filter by Status"
              className={styles.filterSelect}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">Select Status</option>
              <option value="all">All Status</option>
              <option value="pending">Pending</option>
              <option value="took_over">Took Over</option>
              <option value="completed">Completed</option>
            </select>
          </div>

          <div className={`${styles.filterField} ${styles.compactFilterField}`}>
            <select
              id="report-tech"
              aria-label="Took By"
              className={styles.filterSelect}
              value={techFilter}
              onChange={(e) => setTechFilter(e.target.value)}
            >
              <option value="">Select Technician</option>
              <option value="all">All Technicians</option>
              {technicians.map((t) => (
                <option key={t.empId} value={t.empId}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div className={`${styles.filterField} ${styles.compactFilterField}`}>
            <select
              id="report-date-mode"
              aria-label="Date Filter"
              className={styles.filterSelect}
              value={dateMode}
              onChange={(e) => setDateMode(e.target.value)}
            >
              <option value="">Select Filter</option>
              <option value="date">Specific Date</option>
              <option value="week">Week</option>
              <option value="year">Year</option>
              <option value="range">Range</option>
            </select>
          </div>
        </div>

        {dateMode === "date" && (
          <div className={`${styles.filterField} ${styles.compactFilterField}`}>
            <input
              id="report-date"
              type="date"
              aria-label="Date"
              className={styles.filterInput}
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>
        )}

        {dateMode === "week" && (
          <div className={`${styles.filterField} ${styles.weekFilterField}`}>
            <div className={styles.weekFilterControls}>
              <div
                className={styles.weekPickerWrap}
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) {
                    setWeekMenuOpen(false);
                  }
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setWeekMenuOpen(false);
                }}
              >
                <button
                  type="button"
                  className={styles.weekPickerTrigger}
                  aria-haspopup="listbox"
                  aria-expanded={weekMenuOpen}
                  aria-controls="report-week-options"
                  onClick={() => setWeekMenuOpen((open) => !open)}
                >
                  <span className={styles.weekPickerLabel}>
                    <strong>
                      {selectedWeekOption
                        ? `Week ${selectedWeekOption.number}`
                        : "Select week"}
                    </strong>
                    {selectedWeekOption && (
                      <span className={styles.weekPickerRange}>
                        {formatWeekRange(selectedWeekOption)}
                      </span>
                    )}
                  </span>
                  <svg
                    className={styles.weekPickerChevron}
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </button>

                {weekMenuOpen && (
                  <div
                    id="report-week-options"
                    className={styles.weekListbox}
                    role="listbox"
                    aria-label="Select week"
                  >
                    <div className={styles.weekListHeader} aria-hidden="true">
                      <span>Week</span>
                      <span>Dates</span>
                    </div>
                    {weekOptions.map((week) => (
                      <button
                        key={week.number}
                        type="button"
                        className={`${styles.weekListOption} ${
                          week.number === selectedWeek
                            ? styles.weekListOptionActive
                            : ""
                        }`}
                        role="option"
                        aria-selected={week.number === selectedWeek}
                        onClick={() => {
                          setSelectedWeek(week.number);
                          setWeekMenuOpen(false);
                        }}
                      >
                        <span>Week {week.number}</span>
                        <span>{formatWeekRange(week)}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                aria-label="Week year"
                placeholder={String(new Date().getFullYear())}
                className={`${styles.filterInput} ${styles.weekYearSelect}`}
                style={{ width: "76px" }}
                value={selectedYear}
                onChange={(event) =>
                  handleYearChange(event.target.value.replace(/\D/g, "").slice(0, 4))
                }
                onBlur={() => {
                  if (!selectedYear || selectedYear.length < 4) {
                    handleYearChange(String(new Date().getFullYear()));
                  }
                }}
              />
            </div>
          </div>
        )}

        {dateMode === "year" && (
          <div className={styles.filterField} style={{ flex: "0 0 90px", width: "90px" }}>
            <input
              id="report-year"
              type="text"
              inputMode="numeric"
              maxLength={4}
              aria-label="Year"
              placeholder={String(new Date().getFullYear())}
              className={styles.filterInput}
              value={selectedYear}
              onChange={(e) =>
                handleYearChange(e.target.value.replace(/\D/g, "").slice(0, 4))
              }
              onBlur={() => {
                if (!selectedYear || selectedYear.length < 4) {
                  handleYearChange(String(new Date().getFullYear()));
                }
              }}
            />
          </div>
        )}

        {dateMode === "range" && (
          <>
            <div className={styles.filterField}>
              <input
                id="report-from"
                type="date"
                aria-label="From date"
                title="From date"
                className={styles.filterInput}
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </div>
            <div className={styles.filterField}>
              <input
                id="report-to"
                type="date"
                aria-label="To date"
                title="To date"
                className={styles.filterInput}
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
          </>
        )}

        <button
          type="button"
          className={`${styles.exportBtn} ${styles.reportExportBtn}`}
          onClick={handleExportExcel}
        >
          Export to Excel
        </button>
      </div>

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Task id</th>
              <th>Date</th>
              <th>From user</th>
              <th>Department</th>
              <th>Section</th>
              <th>Took by</th>
              <th>Takeover time</th>
              <th>Completed at</th>
              <th>Status</th>
              <th>Problem description</th>
            </tr>
          </thead>
          <tbody>
            {filteredRequests.length === 0 ? (
              <tr>
                <td colSpan={9} style={{ textAlign: "center", padding: "24px" }}>
                  No helpdesk requests found.
                </td>
              </tr>
            ) : (
              filteredRequests.map((r) => {
                const statusClass =
                  r.status === "pending"
                    ? styles.reportRowPending
                    : r.status === "took_over"
                    ? styles.reportRowTookOver
                    : r.status === "completed"
                    ? styles.reportRowCompleted
                    : "";
                const isSelected = selectedReportId === r.id;

                return (
                <tr
                  key={r.id}
                  className={`${statusClass} ${
                    isSelected ? styles.reportRowSelected : ""
                  }`}
                  aria-selected={isSelected}
                  tabIndex={0}
                  title="Double-click to view Task Chat"
                  onClick={() => setSelectedReportId(r.id)}
                  onDoubleClick={() => openTaskChatModal(r)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setSelectedReportId(r.id);
                    }
                  }}
                >
                  <td>
                    <span className={styles.taskPill}>#{r.id}</span>
                  </td>
                  <td>{formatReportDate(r.createdAtIso)}</td>
                  <td>{r.requesterEmpId} | {r.requesterName}</td>
                  <td>{r.requesterDept || "-"}</td>
                  <td>{r.requesterSection || "-"}</td>
                  <td>{r.tookOverByEmpId || "-"}</td>
                  <td>{r.tookOverAt || "-"}</td>
                  <td>{r.completedAt || "-"}</td>
                  <td>
                    <span
                      className={`${styles.statusBadge} ${
                        r.status === "completed"
                          ? styles.statusCompleted
                          : r.status === "pending"
                          ? styles.statusPending
                          : ""
                      }`}
                    >
                      {r.status === "took_over"
                        ? "TOOK OVER"
                        : r.status.toUpperCase()}
                    </span>
                  </td>
                  <td>{r.description}</td>
                </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      </div>
    </>
  );
}

