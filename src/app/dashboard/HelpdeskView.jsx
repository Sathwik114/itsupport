"use client";

import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { formatMessageDateDivider, getMessageDateKey } from "../../lib/chat-date";

const TASK_QUICK_EMOJIS = [
  "😀", "😃", "😄", "😁", "😅", "😂", "😊", "😉", "😍", "🤔",
  "🥰", "😎", "😢", "😡", "👍", "👎", "👏", "🙌", "🙏", "👌",
  "🤝", "🎉", "🔥", "✅", "❌", "⚠️", "⏳", "💻", "🖥️", "📱",
  "🔧", "⚙️", "📁", "📎", "📌", "🚀", "👋", "👉", "❤️", "💯",
  "💪", "🎯", "⭐", "💡", "🔒", "☕",
];
import styles from "./helpdesk.module.css";

const MAX_FILE_BYTES = 50 * 1024 * 1024;

function getTodayDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function HelpdeskView({
  currentUser,
  isItDepartment,
  onPreviewFile,
}) {
  const raiseFileInputRef = useRef(null);
  const taskChatFileInputRef = useRef(null);
  const taskUploadTargetIdRef = useRef(null);
  const taskEmojiRef = useRef(null);
  const taskChatMessagesRef = useRef(null);
  const initialScrolledTaskChatRef = useRef(null);
  const prevTaskLastMsgIdRef = useRef(null);
  const [requests, setRequests] = useState([]);
  const [activeTab, setActiveTab] = useState("pending");
  const [filterMode, setFilterMode] = useState("");
  const [singleDate, setSingleDate] = useState(() => getTodayDateString());
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [selectedMonth, setSelectedMonth] = useState("");
  const [selectedYear, setSelectedYear] = useState(() => String(new Date().getFullYear()));
  const [raiseModalOpen, setRaiseModalOpen] = useState(false);
  const [raiseDesc, setRaiseDesc] = useState("");
  const [raiseFile, setRaiseFile] = useState(null);
  const [raiseError, setRaiseError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [openChatId, setOpenChatId] = useState(null);
  const [taskMessages, setTaskMessages] = useState({});
  const [taskDrafts, setTaskDrafts] = useState({});
  const [taskFiles, setTaskFiles] = useState({});
  const [taskEmojiOpenId, setTaskEmojiOpenId] = useState(null);
  const [taskSendingId, setTaskSendingId] = useState(null);
  const [actionBusyId, setActionBusyId] = useState(null);

  const loadRequests = useCallback(async () => {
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

  const loadTaskChat = useCallback(async (requestId) => {
    if (!requestId) return;
    try {
      const response = await fetch(
        `/api/helpdesk/task-chat?requestId=${requestId}`,
        { cache: "no-store" }
      );
      if (!response.ok) return;
      const result = await response.json();
      if (result.success && Array.isArray(result.messages)) {
        setTaskMessages((prev) => ({
          ...prev,
          [requestId]: result.messages,
        }));
        setRequests((prev) =>
          prev.map((r) =>
            r.id === requestId ? { ...r, unreadChatCount: 0 } : r
          )
        );
      }
    } catch {
      // Ignore transient polling errors
    }
  }, []);

  useEffect(() => {
    const initial = setTimeout(loadRequests, 0);
    const interval = setInterval(loadRequests, 5000);
    return () => {
      clearTimeout(initial);
      clearInterval(interval);
    };
  }, [loadRequests]);

  useEffect(() => {
    if (!openChatId) return undefined;
    const initial = setTimeout(() => loadTaskChat(openChatId), 0);
    const interval = setInterval(() => loadTaskChat(openChatId), 4000);
    return () => {
      clearTimeout(initial);
      clearInterval(interval);
    };
  }, [openChatId, loadTaskChat]);

  useLayoutEffect(() => {
    if (!openChatId) {
      initialScrolledTaskChatRef.current = null;
      prevTaskLastMsgIdRef.current = null;
      return;
    }
    const el = taskChatMessagesRef.current;
    if (!el) return;

    const msgs = taskMessages[openChatId] || [];
    const lastMsg = msgs[msgs.length - 1] || null;
    const lastMsgId = lastMsg ? lastMsg.id : null;

    if (initialScrolledTaskChatRef.current !== openChatId) {
      if (msgs.length > 0) {
        el.scrollTop = el.scrollHeight;
        initialScrolledTaskChatRef.current = openChatId;
        prevTaskLastMsgIdRef.current = lastMsgId;
      }
      return;
    }

    if (lastMsgId && lastMsgId !== prevTaskLastMsgIdRef.current) {
      const distanceFromBottom =
        el.scrollHeight - el.scrollTop - el.clientHeight;
      if (lastMsg?.fromMe || distanceFromBottom < 160) {
        el.scrollTop = el.scrollHeight;
      }
    }
    prevTaskLastMsgIdRef.current = lastMsgId;
  }, [openChatId, taskMessages]);

  const dateFilteredRequests = useMemo(() => {
    return requests.filter((req) => {
      const created = req.createdAtIso ? new Date(req.createdAtIso) : null;
      if (!created || Number.isNaN(created.getTime())) return true;
      if (!filterMode) return true;

      if (filterMode === "date") {
        if (!singleDate) return true;
        const start = new Date(`${singleDate}T00:00:00`);
        const end = new Date(`${singleDate}T23:59:59.999`);
        return created >= start && created <= end;
      }

      if (filterMode === "month") {
        if (!selectedMonth) return true;
        const [yearStr, monthStr] = selectedMonth.split("-");
        return (
          created.getFullYear() === Number(yearStr) &&
          created.getMonth() + 1 === Number(monthStr)
        );
      }

      if (filterMode === "year") {
        if (!selectedYear) return true;
        return created.getFullYear() === Number(selectedYear);
      }

      if (!fromDate && !toDate) return true;
      if (fromDate) {
        const start = new Date(`${fromDate}T00:00:00`);
        if (created < start) return false;
      }
      if (toDate) {
        const end = new Date(`${toDate}T23:59:59.999`);
        if (created > end) return false;
      }
      return true;
    });
  }, [
    filterMode,
    fromDate,
    requests,
    selectedMonth,
    selectedYear,
    singleDate,
    toDate,
  ]);

  const counts = useMemo(() => {
    const me = currentUser.empId.toLowerCase();
    let pending = 0;
    let tookOver = 0;
    let tookOverByMe = 0;
    let tookOverByMeUnread = 0;
    let completed = 0;
    let completedByMe = 0;
    let completedByMeUnread = 0;
    let tookOverUnread = 0;
    let completedUnread = 0;

    for (const r of dateFilteredRequests) {
      if (r.status === "pending") pending += 1;
      if (r.status === "took_over") {
        tookOver += 1;
        tookOverUnread += r.unreadChatCount || 0;
        if ((r.tookOverByEmpId || "").toLowerCase() === me) {
          tookOverByMe += 1;
          tookOverByMeUnread += r.unreadChatCount || 0;
        }
      }
      if (r.status === "completed") {
        completed += 1;
        completedUnread += r.unreadChatCount || 0;
        if ((r.completedByEmpId || "").toLowerCase() === me) {
          completedByMe += 1;
          completedByMeUnread += r.unreadChatCount || 0;
        }
      }
    }

    return {
      pending,
      tookOver,
      tookOverByMe,
      completed,
      completedByMe,
      tookOverUnread,
      tookOverByMeUnread,
      completedUnread,
      completedByMeUnread,
    };
  }, [currentUser.empId, dateFilteredRequests]);

  const visibleRequests = useMemo(() => {
    const me = currentUser.empId.toLowerCase();
    return dateFilteredRequests.filter((r) => {
      const tookId = (r.tookOverByEmpId || "").toLowerCase();
      const compId = (r.completedByEmpId || "").toLowerCase();

      if (!isItDepartment) {
        if (activeTab === "pending") return r.status === "pending";
        if (activeTab === "took_over") return r.status === "took_over";
        if (activeTab === "completed") return r.status === "completed";
        return true;
      }

      if (activeTab === "pending") return r.status === "pending";
      if (activeTab === "took_over_me")
        return r.status === "took_over" && tookId === me;
      if (activeTab === "completed_me")
        return r.status === "completed" && compId === me;
      if (activeTab === "all_took_over")
        return r.status === "took_over";
      if (activeTab === "all_completed") return r.status === "completed";
      return true;
    });
  }, [activeTab, currentUser.empId, dateFilteredRequests, isItDepartment]);

  async function handleRaiseSubmit(e) {
    e.preventDefault();
    setRaiseError("");
    const desc = raiseDesc.trim();
    if (!desc && !raiseFile) {
      setRaiseError("Please enter a message or attach a file.");
      return;
    }
    if (raiseFile && raiseFile.size > MAX_FILE_BYTES) {
      setRaiseError("File size must be less than 50 MB.");
      return;
    }

    setIsSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("description", desc);
      if (raiseFile) {
        formData.append("file", raiseFile);
      }

      const response = await fetch("/api/helpdesk/requests", {
        method: "POST",
        body: formData,
      });
      const result = await response.json();
      if (response.ok && result.success && result.request) {
        setRequests((prev) => [result.request, ...prev]);
        setRaiseDesc("");
        setRaiseFile(null);
        setRaiseModalOpen(false);
        setActiveTab("pending");
      } else {
        setRaiseError(result.message || "Unable to submit request");
      }
    } catch {
      setRaiseError("Unable to submit request. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleStatusAction(requestId, action) {
    if (actionBusyId) return;
    setActionBusyId(requestId);
    try {
      const response = await fetch("/api/helpdesk/requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId, action }),
      });
      const result = await response.json();
      if (response.ok && result.success) {
        await loadRequests();
        if (action === "take_over") {
          setActiveTab("took_over_me");
          setOpenChatId(requestId);
        }
      }
    } finally {
      setActionBusyId(null);
    }
  }

  useEffect(() => {
    if (!taskEmojiOpenId) return undefined;
    function handleOutside(event) {
      if (taskEmojiRef.current && !taskEmojiRef.current.contains(event.target)) {
        setTaskEmojiOpenId(null);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [taskEmojiOpenId]);

  async function handleSendTaskMessage(e, requestId) {
    e.preventDefault();
    const text = String(taskDrafts[requestId] || "").trim();
    const file = taskFiles[requestId] || null;
    if ((!text && !file) || taskSendingId === requestId) return;

    setTaskSendingId(requestId);
    try {
      let response;
      if (file) {
        const formData = new FormData();
        formData.append("requestId", String(requestId));
        formData.append("text", text);
        formData.append("file", file);
        response = await fetch("/api/helpdesk/task-chat", {
          method: "POST",
          body: formData,
        });
      } else {
        response = await fetch("/api/helpdesk/task-chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ requestId, text }),
        });
      }
      const result = await response.json();
      if (response.ok && result.success && result.message) {
        setTaskMessages((prev) => ({
          ...prev,
          [requestId]: [...(prev[requestId] || []), result.message],
        }));
        setTaskDrafts((prev) => ({ ...prev, [requestId]: "" }));
        setTaskFiles((prev) => ({ ...prev, [requestId]: null }));
        setTaskEmojiOpenId(null);
      }
    } finally {
      setTaskSendingId(null);
    }
  }

  const tabs = isItDepartment
    ? [
        {
          id: "pending",
          label: `Pending (${counts.pending})`,
        },
        {
          id: "took_over_me",
          label: `Took Over By Me (${counts.tookOverByMe})`,
          unreadCount: counts.tookOverByMeUnread,
        },
        {
          id: "completed_me",
          label: `Completed By Me (${counts.completedByMe})`,
          unreadCount: counts.completedByMeUnread,
        },
        {
          id: "all_took_over",
          label: `All Took Over (${counts.tookOver})`,
          unreadCount: counts.tookOverUnread,
        },
        {
          id: "all_completed",
          label: `All Completed (${counts.completed})`,
          unreadCount: counts.completedUnread,
        },
      ]
    : [
        {
          id: "pending",
          label: `Pending (${counts.pending})`,
        },
        {
          id: "took_over",
          label: `Took Over (${counts.tookOver})`,
        },
        {
          id: "completed",
          label: `Completed (${counts.completed})`,
        },
      ];

  return (
    <div className={styles.wrap}>
      <div className={styles.toolbar}>
        <div className={styles.toolbarLeft}>
          <div className={styles.tabs}>
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`${styles.tabBtn} ${
                  activeTab === tab.id ? styles.tabBtnActive : ""
                }`}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
                {tab.unreadCount > 0 && (
                  <span
                    className={styles.tabUnreadBadge}
                    aria-label={`${tab.unreadCount} unread task chat messages`}
                    title={`${tab.unreadCount} unread task chat messages`}
                  >
                    {tab.unreadCount}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.dateFilters}>
          <label className={styles.dateLabel}>
            <span>Filter:</span>
            <select
              className={styles.dateInput}
              value={filterMode}
              onChange={(e) => setFilterMode(e.target.value)}
            >
              <option value="">Select Filter</option>
              <option value="range">Range</option>
              <option value="date">Date</option>
              <option value="month">Month</option>
              <option value="year">Year</option>
            </select>
          </label>

          {filterMode === "date" && (
            <label className={styles.dateLabel}>
              <span>Date:</span>
              <input
                type="date"
                className={styles.dateInput}
                value={singleDate}
                onChange={(e) => setSingleDate(e.target.value)}
              />
            </label>
          )}

          {filterMode === "range" && (
            <>
              <label className={styles.dateLabel}>
                <span>From:</span>
                <input
                  type="date"
                  className={styles.dateInput}
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                />
              </label>
              <label className={styles.dateLabel}>
                <span>To:</span>
                <input
                  type="date"
                  className={styles.dateInput}
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                />
              </label>
            </>
          )}

          {filterMode === "month" && (
            <label className={styles.dateLabel}>
              <span>Month:</span>
              <input
                type="month"
                className={styles.dateInput}
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
              />
            </label>
          )}

          {filterMode === "year" && (
            <label className={styles.dateLabel}>
              <span>Year:</span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                placeholder="YYYY"
                className={styles.dateInput}
                style={{ width: "84px" }}
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value.replace(/\D/g, "").slice(0, 4))}
              />
            </label>
          )}
        </div>
      </div>

      {!isItDepartment && (
        <div className={styles.raiseBannerWrap}>
          <button
            type="button"
            className={styles.raiseBannerBtn}
            onClick={() => {
              setRaiseError("");
              setRaiseModalOpen(true);
            }}
          >
            Raise a Request
          </button>
        </div>
      )}

      <div className={styles.listArea}>
        {visibleRequests.length === 0 ? (
          <div className={styles.emptyState}>
            <span>No requests match the selected status.</span>
          </div>
        ) : (
          visibleRequests.map((req) => {
            const me = currentUser.empId.toLowerCase();
            const isRequester = req.requesterEmpId.toLowerCase() === me;
            const isAssignee = (req.tookOverByEmpId || "").toLowerCase() === me;
            const canChatInTask =
              req.status !== "completed" && (isRequester || isAssignee);
            const isChatOpen = openChatId === req.id;
            const msgs = taskMessages[req.id] || [];

            return (
              <article
                key={req.id}
                className={`${styles.card} ${isChatOpen ? styles.cardChatOpen : ""}`}
              >
                <div className={styles.cardTop}>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                    <span className={styles.taskBadge}>TASK #{req.id}</span>
                    <div style={{ display: "flex", flexDirection: "column", gap: "2px", justifyContent: "center" }}>
                      <span
                        className={styles.requesterName}
                        style={{ fontSize: "13px", lineHeight: "1.2" }}
                      >
                        {req.requesterName}
                        {req.requesterSection ? ` · ${req.requesterSection}` : ""}
                      </span>
                      <span
                        className={styles.timestamp}
                        style={{ fontSize: "11.5px", lineHeight: "1.2" }}
                      >
                        {req.createdAt}
                      </span>
                    </div>
                  </div>

                  <div className={styles.cardTopRight}>
                    <button
                      type="button"
                      className={styles.chatIconBtn}
                      onClick={() =>
                        setOpenChatId((prev) =>
                          prev === req.id ? null : req.id
                        )
                      }
                      aria-label={`Open chat for Task #${req.id}`}
                      title="Task Chat"
                    >
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        <path d="M20 2H4c-1.1 0-2 .9-2 2v13c0 1.1.9 2 2 2h4v3l4-3h8c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2Z" />
                      </svg>
                      {req.unreadChatCount > 0 && (
                        <span className={styles.chatCountBadge}>
                          {req.unreadChatCount}
                        </span>
                      )}
                    </button>

                    {isItDepartment && req.status === "pending" ? (
                      <button
                        type="button"
                        className={styles.takeOverBtn}
                        onClick={() => handleStatusAction(req.id, "take_over")}
                        disabled={actionBusyId === req.id}
                      >
                        {actionBusyId === req.id ? "TAKING..." : "TAKE OVER"}
                      </button>
                    ) : (
                      <span className={styles.statusPill}>
                        {req.status === "completed"
                          ? "COMPLETED"
                          : req.status === "took_over"
                          ? "TOOK OVER"
                          : "PENDING"}
                      </span>
                    )}
                  </div>
                </div>

                <div className={styles.descriptionBox}>
                  <p className={styles.descriptionText}>{req.description}</p>

                  <div className={styles.cardFooterRow}>
                    <div className={styles.badgesGroup}>
                      {req.file && (
                        <button
                          type="button"
                          className={styles.attachChip}
                          onClick={() =>
                            onPreviewFile({
                              id: req.file.id,
                              name: req.file.name,
                              type: req.file.type,
                              url: `/api/helpdesk/requests/${req.id}/file`,
                            })
                          }
                        >
                          <span className={styles.chipLabel}>Attachment</span>
                          <span className={styles.chipValue}>
                            {req.file.name}
                          </span>
                        </button>
                      )}

                      {req.tookOverByName && (
                        <div className={styles.tookByChip}>
                          <span className={styles.chipLabel}>Took By</span>
                          <span className={styles.chipValue}>
                            {req.tookOverByName}
                          </span>
                        </div>
                      )}
                    </div>

                      {isItDepartment &&
                        req.status === "took_over" &&
                        isAssignee && (
                          <button
                            type="button"
                            className={styles.completeBtn}
                            onClick={() =>
                              handleStatusAction(req.id, "complete")
                            }
                            disabled={actionBusyId === req.id}
                          >
                            MARK AS COMPLETED
                          </button>
                        )}

                      {req.status === "completed" && req.completedAt && (
                        <div className={styles.completedAt} style={{ marginLeft: "auto" }}>
                          Completed at: {req.completedAt}
                        </div>
                      )}
                  </div>
                </div>

                {isChatOpen && (
                  <div className={styles.taskChatBox}>
                    <div className={styles.taskChatHeader}>
                      <span>Task Chat</span>
                      <button
                        type="button"
                        className={styles.taskChatClose}
                        onClick={() => setOpenChatId(null)}
                        aria-label="Close task chat"
                      >
                        ×
                      </button>
                    </div>

                    <div ref={taskChatMessagesRef} className={styles.taskChatMessages}>
                      {msgs.length === 0 ? (
                        <p className={styles.taskChatEmpty}>No messages yet.</p>
                      ) : (
                        msgs.map((m, index) => {
                          const dateKey = getMessageDateKey(m.createdAtMs);
                          const prevDateKey =
                            index > 0
                              ? getMessageDateKey(msgs[index - 1].createdAtMs)
                              : "";
                          const showDateDivider = Boolean(
                            dateKey && dateKey !== prevDateKey
                          );
                          return (
                            <Fragment key={m.id}>
                              {showDateDivider && (
                                <div className={styles.taskDateDividerRow}>
                                  <span className={styles.taskDateDividerPill}>
                                    {formatMessageDateDivider(m.createdAtMs)}
                                  </span>
                                </div>
                              )}
                              <div
                                className={
                                  m.fromMe
                                    ? styles.taskBubbleMe
                                    : styles.taskBubbleOther
                                }
                              >
                                {m.text && <div>{m.text}</div>}
                                {m.file && (
                                  <div className={styles.taskBubbleMedia}>
                                    {m.file.type?.startsWith("image/") ? (
                                      <button
                                        type="button"
                                        className={styles.taskBubbleImageBtn}
                                        onClick={() => onPreviewFile?.(m.file)}
                                        aria-label={`Open ${m.file.name}`}
                                      >
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                          src={m.file.url}
                                          alt={m.file.name}
                                          className={styles.taskBubbleImage}
                                        />
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        className={styles.taskFileBtn}
                                        onClick={() => onPreviewFile?.(m.file)}
                                      >
                                        <span>📎 {m.file.name}</span>
                                      </button>
                                    )}
                                  </div>
                                )}
                                <span className={styles.taskBubbleMeta}>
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

                    {canChatInTask ? (
                      <div className={styles.taskComposerWrap}>
                        {taskFiles[req.id] && (
                          <div className={styles.taskSelectedFileBar}>
                            <span>📎 {taskFiles[req.id].name}</span>
                            <button
                              type="button"
                              className={styles.taskSelectedFileClear}
                              onClick={() =>
                                setTaskFiles((prev) => ({ ...prev, [req.id]: null }))
                              }
                              aria-label="Remove attachment"
                            >
                              ×
                            </button>
                          </div>
                        )}
                        <form
                          className={styles.taskChatComposer}
                          onSubmit={(e) => handleSendTaskMessage(e, req.id)}
                        >
                          <button
                            type="button"
                            className={styles.taskComposerIconBtn}
                            aria-label="Attach image or file"
                            title="Attach image or file"
                            onClick={() => {
                              taskUploadTargetIdRef.current = req.id;
                              taskChatFileInputRef.current?.click();
                            }}
                          >
                            <svg
                              width="17"
                              height="17"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                            </svg>
                          </button>

                          <div
                            className={styles.taskInputEmojiWrap}
                            ref={taskEmojiOpenId === req.id ? taskEmojiRef : null}
                          >
                            <input
                              type="text"
                              className={styles.taskChatInput}
                              placeholder={`Message ${
                                isAssignee
                                  ? req.requesterName
                                  : req.tookOverByName || "IT Support"
                              }...`}
                              value={taskDrafts[req.id] || ""}
                              onChange={(e) =>
                                setTaskDrafts((prev) => ({
                                  ...prev,
                                  [req.id]: e.target.value,
                                }))
                              }
                              onPaste={(e) => {
                                const items = e.clipboardData?.items;
                                if (!items) return;
                                for (const item of items) {
                                  if (item.kind === "file") {
                                    const pasted = item.getAsFile();
                                    if (pasted) {
                                      e.preventDefault();
                                      setTaskFiles((prev) => ({
                                        ...prev,
                                        [req.id]: pasted,
                                      }));
                                      break;
                                    }
                                  }
                                }
                              }}
                            />
                            <button
                              type="button"
                              className={styles.taskEmojiBtn}
                              aria-label="Insert emoji"
                              title="Insert emoji"
                              onClick={() =>
                                setTaskEmojiOpenId((prev) =>
                                  prev === req.id ? null : req.id
                                )
                              }
                            >
                              😊
                            </button>
                            {taskEmojiOpenId === req.id && (
                              <div
                                className={styles.taskEmojiPicker}
                                role="dialog"
                                aria-label="Emoji picker"
                              >
                                {TASK_QUICK_EMOJIS.map((emoji) => (
                                  <button
                                    key={emoji}
                                    type="button"
                                    className={styles.taskEmojiItem}
                                    onClick={() =>
                                      setTaskDrafts((prev) => ({
                                        ...prev,
                                        [req.id]: `${prev[req.id] || ""}${emoji}`,
                                      }))
                                    }
                                  >
                                    {emoji}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>

                          <button
                            type="submit"
                            className={styles.taskChatSendBtn}
                            disabled={taskSendingId === req.id}
                          >
                            {taskSendingId === req.id ? "..." : "Send"}
                          </button>
                        </form>
                      </div>
                    ) : (
                      <div className={styles.taskChatReadOnly}>Read-only</div>
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>

      <input
        ref={taskChatFileInputRef}
        type="file"
        accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.zip"
        style={{ display: "none" }}
        onChange={(e) => {
          const targetId = taskUploadTargetIdRef.current;
          const file = e.target.files?.[0] || null;
          if (targetId && file) {
            setTaskFiles((prev) => ({ ...prev, [targetId]: file }));
          }
          e.target.value = "";
        }}
      />

      {raiseModalOpen && (
        <div
          className={styles.modalOverlay}
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRaiseModalOpen(false);
          }}
        >
          <div className={styles.modalCard}>
            <div className={styles.modalHeader}>
              <h3>Raise a Request</h3>
              <button
                type="button"
                className={styles.taskChatClose}
                onClick={() => setRaiseModalOpen(false)}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <form className={styles.modalForm} onSubmit={handleRaiseSubmit}>
              <label className={styles.modalLabel}>
                <span>Describe your issue</span>
                <textarea
                  className={styles.modalTextarea}
                  placeholder="Write your IT support request..."
                  value={raiseDesc}
                  onChange={(e) => setRaiseDesc(e.target.value)}
                  required={!raiseFile}
                />
              </label>

              <div className={styles.modalLabel}>
                <span>Attachment (optional, &lt; 15 MB)</span>
                <input
                  ref={raiseFileInputRef}
                  type="file"
                  className={styles.modalFileInput}
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    if (file && file.size > MAX_FILE_BYTES) {
                      setRaiseError("File size must be less than 50 MB.");
                      setRaiseFile(null);
                      e.target.value = "";
                      return;
                    }
                    setRaiseError("");
                    setRaiseFile(file);
                  }}
                />
                <button
                  type="button"
                  className={styles.uploadBtn}
                  onClick={() => raiseFileInputRef.current?.click()}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                  </svg>
                  <span>{raiseFile ? "Change File" : "Upload File"}</span>
                </button>
                {raiseFile && (
                  <div className={styles.selectedFileRow}>
                    <span className={styles.selectedFileName}>
                      {raiseFile.name}
                    </span>
                    <button
                      type="button"
                      className={styles.removeSelectedFile}
                      onClick={() => {
                        setRaiseFile(null);
                        if (raiseFileInputRef.current) {
                          raiseFileInputRef.current.value = "";
                        }
                      }}
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>

              {raiseError && <p className={styles.modalError}>{raiseError}</p>}

              <div className={styles.modalActions}>
                <button
                  type="button"
                  className={styles.tabBtn}
                  onClick={() => setRaiseModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={styles.completeBtn}
                  disabled={isSubmitting}
                >
                  {isSubmitting ? "Submitting..." : "Submit Request"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
