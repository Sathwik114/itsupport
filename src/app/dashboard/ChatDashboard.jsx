"use client";

import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { formatMessageDateDivider, getMessageDateKey } from "../../lib/chat-date";
import styles from "./dashboard.module.css";
import HelpdeskView from "./HelpdeskView";
import ITMaintainUsersView from "./ITMaintainUsersView";
import ITReportsView from "./ITReportsView";

const SHARED_CHANNELS = [
  {
    id: "channel-it-help-desk",
    name: "IT Helpdesk Requests",
    subtitle: "IT Support Channel",
    isGroup: true,
  },
  {
    id: "channel-gti-members",
    name: "GTI members",
    subtitle: "Company Group",
    isGroup: true,
  },
];

const IT_ONLY_CHANNELS = [
  {
    id: "channel-it-personal",
    name: "IT personal",
    subtitle: "Information Technology Group",
    isGroup: true,
  },
];

const QUICK_EMOJIS = [
  "😀", "😃", "😄", "😁", "😅", "😂", "😊", "😉", "😍", "🤔",
  "🥰", "😎", "😢", "😡",  "👍", "👎", "👏", "🙌", "🙏", "👌",
  "🤝", "🎉", "🔥", "✅",  "❌", "⚠️", "⏳", "💻", "🖥️", "📱",
  "🔧", "⚙️", "📁", "📎", "📌", "🚀", "🫶", "🖕", "👋", "👉",
  "❤️", "💯", "💪", "🎯", "🎵", "🎮", "⭐", "💡", "🔒", "🧠",
  "🙈", "🙉", "🙊", "🏏", "⚽", "🏀",, "🎾", "🍗","☕", "🍕",
  "🍔", "🍜", "🎂", "🍨", "🥚", "🐔", "🍾", "🍺","🚲", "🏍️",
  "🚗", "✈️"
];

function CloseModalButton({ onClick, className }) {
  return (
    <button
      type="button"
      className={`${styles.iconBtn} ${className || ""}`}
      onClick={onClick}
      aria-label="Close"
      title="Close"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <line x1="18" y1="6" x2="6" y2="18" />
        <line x1="6" y1="6" x2="18" y2="18" />
      </svg>
    </button>
  );
}

function MessageTicks({ status }) {
  if (!status) return null;

  const isBlue = status === "seen";
  const isDouble = status === "delivered" || status === "seen";

  return (
    <span
      className={isBlue ? styles.tickBlue : styles.tickGray}
      aria-label={
        status === "seen"
          ? "Seen"
          : status === "delivered"
          ? "Delivered"
          : "Sent"
      }
      title={
        status === "seen"
          ? "Seen"
          : status === "delivered"
          ? "Delivered"
          : "Sent"
      }
    >
      {isDouble ? (
        <svg
          width="16"
          height="11"
          viewBox="0 0 16 11"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M1.5 5.8L4.3 8.6L10.3 2.2" />
          <path d="M5.8 5.8L8.6 8.6L14.6 2.2" />
        </svg>
      ) : (
        <svg
          width="12"
          height="11"
          viewBox="0 0 12 11"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M1.5 5.8L4.3 8.6L10.3 2.2" />
        </svg>
      )}
    </span>
  );
}

function isItDepartmentUser(user) {
  const department = String(user?.dept || "").trim().toLowerCase();
  return (
    department === "information technology" ||
    department === "it" ||
    department.includes("information technology")
  );
}

export default function ChatDashboard({
  currentUser,
  users,
  allUsers,
  isItDepartment = false,
  initialTheme = "light",
}) {
  const router = useRouter();
  const menuRef = useRef(null);
  const chatMenuRef = useRef(null);
  const emojiRef = useRef(null);
  const composerInputRef = useRef(null);
  const fileInputRef = useRef(null);
  const messagesEndRef = useRef(null);
  const messagesAreaRef = useRef(null);
  const loadingOlderRef = useRef(false);
  const scrollRestoreRef = useRef(null);
  const initialScrolledChatRef = useRef(null);
  const prevLastMsgIdRef = useRef(null);

  const [hasMoreOlderByChat, setHasMoreOlderByChat] = useState({});
  const [loadingOlder, setLoadingOlder] = useState(false);

  const [customGroups, setCustomGroups] = useState([]);
  const [activeUsers, setActiveUsers] = useState(allUsers || []);

  const conversations = useMemo(() => {
    const channels = isItDepartment
      ? [...SHARED_CHANNELS, ...IT_ONLY_CHANNELS]
      : SHARED_CHANNELS;

    const groupChats = customGroups.map((g) => ({
      id: g.id,
      name: g.name,
      subtitle: `${g.members.length} members · Admin: ${g.adminName}`,
      isGroup: true,
      adminName: g.adminName,
      adminEmpId: g.adminEmpId,
      groupId: g.groupId,
      customMembers: g.members,
    }));

    const userChats = (users || []).map((u) => ({
      id: `user-${u.empId}`,
      name: u.empName ? `${u.empName} (${u.empId})` : u.empId,
      subtitle: [u.dept, u.section].filter(Boolean).join(" · ") || u.empId,
      isGroup: false,
    }));

    return [...channels, ...groupChats, ...userChats];
  }, [customGroups, isItDepartment, users]);

  const [activeId, setActiveId] = useState(null);
  const [activePanel, setActivePanel] = useState(null);
  const [sidebarQuery, setSidebarQuery] = useState("");
  const [itUsersQuery, setItUsersQuery] = useState("");
  const [viewingIpDetails, setViewingIpDetails] = useState(false);
  const [chatSearchOpen, setChatSearchOpen] = useState(false);
  const [chatSearchQuery, setChatSearchQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [theme, setTheme] = useState(initialTheme);
  const [themeModalOpen, setThemeModalOpen] = useState(false);
  const [themeSaveError, setThemeSaveError] = useState("");
  const [isSavingTheme, setIsSavingTheme] = useState(false);
  const [newGroupModalOpen, setNewGroupModalOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupQuery, setNewGroupQuery] = useState("");
  const [newGroupMembers, setNewGroupMembers] = useState([]);
  const [newGroupError, setNewGroupError] = useState("");
  const [chatMenuOpen, setChatMenuOpen] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [deleteSelectedConfirmOpen, setDeleteSelectedConfirmOpen] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedMsgIds, setSelectedMsgIds] = useState([]);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [openMsgMenuId, setOpenMsgMenuId] = useState(null);
  const [replyTo, setReplyTo] = useState(null);
  const [editingMsg, setEditingMsg] = useState(null);
  const [infoMsg, setInfoMsg] = useState(null);
  const [deleteMsg, setDeleteMsg] = useState(null);
  const [previewFile, setPreviewFile] = useState(null);
  const [groupInfoOpen, setGroupInfoOpen] = useState(false);
  const [teamStatusOpen, setTeamStatusOpen] = useState(false);
  const [intercomOpen, setIntercomOpen] = useState(false);
  const [intercomItems, setIntercomItems] = useState([]);
  const [intercomLoaded, setIntercomLoaded] = useState(false);
  const [intercomError, setIntercomError] = useState("");
  const [groupMemberQuery, setGroupMemberQuery] = useState("");
  const [groupAddQuery, setGroupAddQuery] = useState("");
  const [groupAddSelectedIds, setGroupAddSelectedIds] = useState([]);
  const [groupMemberActionError, setGroupMemberActionError] = useState("");
  const [isUpdatingGroupMembers, setIsUpdatingGroupMembers] = useState(false);
  const [showAddGroupMembers, setShowAddGroupMembers] = useState(false);
  const [pendingGroupMemberAction, setPendingGroupMemberAction] = useState(null);
  const [teamStatusRequests, setTeamStatusRequests] = useState([]);
  const [teamStatusLoaded, setTeamStatusLoaded] = useState(false);
  const [teamStatusError, setTeamStatusError] = useState("");
  const [forwardMsg, setForwardMsg] = useState(null);
  const [forwardQuery, setForwardQuery] = useState("");
  const [selectedForwardIds, setSelectedForwardIds] = useState([]);
  const [draft, setDraft] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [sendError, setSendError] = useState("");
  const [messagesByChat, setMessagesByChat] = useState({});
  const [previewsByChat, setPreviewsByChat] = useState({});
  const [helpdeskPendingCountState, setHelpdeskPendingCountState] =
    useState(null);
  const [isSending, setIsSending] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (typeof window === "undefined" || !window.electronAPI?.onOpenConversation) {
      return undefined;
    }
    return window.electronAPI.onOpenConversation((conversationId) => {
      if (conversationId) {
        setActivePanel(null);
        setActiveId(conversationId);
      }
    });
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !window.electronAPI?.isElectron) {
      return undefined;
    }

    let stopped = false;
    let reconnectTimer;
    let socket;

    function connect() {
      if (stopped) return;
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      socket = new WebSocket(`${protocol}//${window.location.host}/api/chat/socket`);
      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data?.type !== "chat.message" || !data.messageId) return;
          window.electronAPI.notifyNewMessage({
            title: data.senderName || "New Message",
            body: data.body || "You have a new message.",
            conversationId: data.conversationId,
            messageId: data.messageId,
          });
        } catch {
          // Ignore malformed or unrelated realtime events.
        }
      };
      socket.onclose = () => {
        if (!stopped) reconnectTimer = setTimeout(connect, 3000);
      };
      socket.onerror = () => socket.close();
    }

    connect();
    return () => {
      stopped = true;
      clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [currentUser.empId]);

  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 15000);
    return () => clearInterval(interval);
  }, []);

  const activeChat = activeId
    ? conversations.find((c) => c.id === activeId) || null
    : null;
  const helpdeskPendingCountSummary =
    helpdeskPendingCountState?.empId === currentUser.empId
      ? helpdeskPendingCountState
      : null;
  const helpdeskPendingCount = helpdeskPendingCountSummary?.count ?? null;
  const helpdeskRequestCountError = helpdeskPendingCountSummary?.error || "";
  const isItHelpDeskChat = activeChat?.id === "channel-it-help-desk";
  const isBuiltInTeamChannel = [
    "channel-it-personal",
    "channel-gti-members",
    "channel-it-help-desk",
  ].includes(activeChat?.id);
  const canManageActiveGroup =
    Boolean(activeChat?.groupId) &&
    activeChat.adminEmpId?.toLowerCase() === currentUser.empId.toLowerCase();
  const showItTeamStatus =
    teamStatusOpen &&
    isItDepartment &&
    isItHelpDeskChat;

  useEffect(() => {
    let active = true;
    let requestInFlight = false;

    async function loadHelpdeskRequestCount() {
      if (requestInFlight) return;
      requestInFlight = true;
      try {
        const response = await fetch("/api/helpdesk/requests", {
          cache: "no-store",
        });
        const result = await response.json();
        if (
          !response.ok ||
          !result.success ||
          !Array.isArray(result.requests)
        ) {
          throw new Error(result.message || "Unable to load helpdesk requests.");
        }
        if (active) {
          setHelpdeskPendingCountState({
            empId: currentUser.empId,
            count: result.requests.filter(
              (request) => request.status === "pending"
            ).length,
            error: "",
          });
        }
      } catch (error) {
        console.error("Unable to load helpdesk request count:", error);
        if (active) {
          setHelpdeskPendingCountState({
            empId: currentUser.empId,
            count: null,
            error: "Unable to load requests",
          });
        }
      } finally {
        requestInFlight = false;
      }
    }

    const initialTimer = setTimeout(loadHelpdeskRequestCount, 0);
    const interval = setInterval(loadHelpdeskRequestCount, 5000);
    return () => {
      active = false;
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [currentUser.empId]);

  useEffect(() => {
    if (!showItTeamStatus) return undefined;

    let active = true;
    let requestInFlight = false;

    async function loadTeamStatus() {
      if (requestInFlight) return;
      requestInFlight = true;
      setTeamStatusError("");
      try {
        const response = await fetch("/api/helpdesk/requests", {
          cache: "no-store",
        });
        const result = await response.json();
        if (!response.ok || !result.success || !Array.isArray(result.requests)) {
          if (active) {
            setTeamStatusError(
              result.message || "Unable to load IT team task status."
            );
          }
          return;
        }

        if (active) {
          setTeamStatusRequests(result.requests);
          setTeamStatusError("");
        }
      } catch (error) {
        console.error("Unable to load IT team task status:", error);
        if (active) {
          setTeamStatusError("Unable to load IT team task status.");
        }
      } finally {
        requestInFlight = false;
        if (active) setTeamStatusLoaded(true);
      }
    }

    const initialTimer = setTimeout(() => {
      loadTeamStatus();
    }, 0);
    const interval = setInterval(loadTeamStatus, 5000);

    return () => {
      active = false;
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [showItTeamStatus]);

  useEffect(() => {
    function handleDocumentClick(event) {
      if (menuOpen && menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
      if (
        chatMenuOpen &&
        chatMenuRef.current &&
        !chatMenuRef.current.contains(event.target)
      ) {
        setChatMenuOpen(false);
      }
      if (emojiOpen && emojiRef.current && !emojiRef.current.contains(event.target)) {
        setEmojiOpen(false);
      }
      if (
        openMsgMenuId &&
        !(event.target instanceof Element && event.target.closest("[data-msg-menu]"))
      ) {
        setOpenMsgMenuId(null);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        setChatMenuOpen(false);
        setClearConfirmOpen(false);
        setEmojiOpen(false);
        setOpenMsgMenuId(null);
        setForwardMsg(null);
        setForwardQuery("");
        setSelectedForwardIds([]);
        setInfoMsg(null);
        setDeleteMsg(null);
        setPreviewFile(null);
        setGroupInfoOpen(false);
        setPendingGroupMemberAction(null);
        setTeamStatusOpen(false);
        setGroupMemberQuery("");
        setThemeModalOpen(false);
        setNewGroupModalOpen(false);
      }
    }

    document.addEventListener("mousedown", handleDocumentClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleDocumentClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [chatMenuOpen, emojiOpen, menuOpen, openMsgMenuId]);

  const loadSummaries = useCallback(async () => {
    try {
      const response = await fetch("/api/chat/messages?summary=true", {
        cache: "no-store",
      });
      if (!response.ok) return;
      const result = await response.json();
      if (result.success && result.previews) {
        const normalized = {};
        for (const [key, value] of Object.entries(result.previews)) {
          normalized[key.toLowerCase()] = value;
        }
        setPreviewsByChat(normalized);
      }
    } catch {
      // Ignore transient polling errors
    }
  }, []);

  const loadConversationMessages = useCallback(async (conversationId) => {
    if (!conversationId) return;
    try {
      const response = await fetch(
        `/api/chat/messages?conversationId=${encodeURIComponent(conversationId)}&limit=50`,
        { cache: "no-store" }
      );
      if (!response.ok) return;
      const result = await response.json();
      if (result.success && Array.isArray(result.messages)) {
        let shouldUpdateHasMore = false;
        setMessagesByChat((prev) => {
          const existing = prev[conversationId];
          const incoming = result.messages;
          if (!Array.isArray(existing) || existing.length === 0 || incoming.length === 0) {
            shouldUpdateHasMore = true;
            return {
              ...prev,
              [conversationId]: incoming,
            };
          }
          const firstIncomingId = Number(incoming[0].id);
          const olderExisting = existing.filter(
            (m) => Number(m.id) < firstIncomingId
          );
          if (olderExisting.length === 0) {
            shouldUpdateHasMore = true;
            return {
              ...prev,
              [conversationId]: incoming,
            };
          }
          return {
            ...prev,
            [conversationId]: [...olderExisting, ...incoming],
          };
        });
        if (shouldUpdateHasMore) {
          setHasMoreOlderByChat((prev) => ({
            ...prev,
            [conversationId]: Boolean(result.hasMore),
          }));
        }
        setPreviewsByChat((prev) => {
          const key = conversationId.toLowerCase();
          if (!prev[key]) return prev;
          return {
            ...prev,
            [key]: { ...prev[key], unreadCount: 0 },
          };
        });
      }
    } catch {
      // Ignore transient polling errors
    }
  }, []);

  const loadOlderMessages = useCallback(
    async (conversationId) => {
      if (!conversationId || loadingOlderRef.current) return;
      if (!hasMoreOlderByChat[conversationId]) return;
      const currentList = messagesByChat[conversationId] || [];
      const oldestId = currentList[0]?.id;
      if (!oldestId) return;

      loadingOlderRef.current = true;
      setLoadingOlder(true);
      try {
        const response = await fetch(
          `/api/chat/messages?conversationId=${encodeURIComponent(conversationId)}&limit=50&beforeId=${encodeURIComponent(oldestId)}`,
          { cache: "no-store" }
        );
        if (!response.ok) return;
        const result = await response.json();
        if (result.success && Array.isArray(result.messages)) {
          const el = messagesAreaRef.current;
          if (el) {
            scrollRestoreRef.current = {
              prevScrollHeight: el.scrollHeight,
              prevScrollTop: el.scrollTop,
            };
          }
          setMessagesByChat((prev) => {
            const existing = prev[conversationId] || [];
            const seenIds = new Set(existing.map((m) => m.id));
            const older = result.messages.filter((m) => !seenIds.has(m.id));
            if (older.length === 0) return prev;
            return {
              ...prev,
              [conversationId]: [...older, ...existing],
            };
          });
          setHasMoreOlderByChat((prev) => ({
            ...prev,
            [conversationId]: Boolean(result.hasMore),
          }));
        }
      } catch {
        // Ignore transient errors
      } finally {
        loadingOlderRef.current = false;
        setLoadingOlder(false);
      }
    },
    [hasMoreOlderByChat, messagesByChat]
  );

  const loadCustomGroups = useCallback(async () => {
    try {
      const response = await fetch("/api/chat/groups", { cache: "no-store" });
      if (!response.ok) return;
      const result = await response.json();
      if (result.success && Array.isArray(result.groups)) {
        setCustomGroups(result.groups);
        if (Array.isArray(result.activeUsers)) {
          setActiveUsers(result.activeUsers);
        }
      }
    } catch {
      // Ignore transient errors
    }
  }, []);

  useEffect(() => {
    const initialTimer = setTimeout(() => {
      loadSummaries();
      loadCustomGroups();
    }, 0);
    const interval = setInterval(() => {
      loadSummaries();
      loadCustomGroups();
    }, 5000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [loadCustomGroups, loadSummaries]);

  useEffect(() => {
    if (!activeId) return undefined;
    const initialTimer = setTimeout(() => {
      loadConversationMessages(activeId);
    }, 0);
    const interval = setInterval(() => {
      loadConversationMessages(activeId);
    }, 4000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [activeId, loadConversationMessages]);

  const sortedConversations = useMemo(() => {
    const getLatestTs = (conv) => {
      const msgs = messagesByChat[conv.id] || [];
      const latest = msgs[msgs.length - 1];
      if (latest?.createdAtMs) return latest.createdAtMs;
      return previewsByChat[conv.id.toLowerCase()]?.createdAtMs || 0;
    };

    const pinnedCount = isItDepartment ? 3 : 2;
    const pinned = conversations.slice(0, pinnedCount);
    const rest = conversations
      .slice(pinnedCount)
      .map((conv, index) => ({ conv, index, ts: getLatestTs(conv) }))
      .sort((a, b) => (b.ts !== a.ts ? b.ts - a.ts : a.index - b.index))
      .map((item) => item.conv);

    return [...pinned, ...rest];
  }, [conversations, isItDepartment, messagesByChat, previewsByChat]);

  const filteredConversations = useMemo(() => {
    const q = sidebarQuery.trim().toLowerCase();
    if (!q) return sortedConversations;

    return sortedConversations.filter((conv) => {
      if (conv.name.toLowerCase().includes(q)) return true;
      const preview = previewsByChat[conv.id.toLowerCase()];
      if (preview?.text?.toLowerCase().includes(q)) return true;
      const msgs = messagesByChat[conv.id] || [];
      return msgs.some((m) => m.text.toLowerCase().includes(q));
    });
  }, [messagesByChat, previewsByChat, sidebarQuery, sortedConversations]);

  const activeMessages = useMemo(() => {
    if (!activeChat) return [];
    const msgs = messagesByChat[activeChat.id] || [];
    const q = chatSearchQuery.trim().toLowerCase();
    if (!q) return msgs;
    return msgs.filter(
      (m) =>
        m.text.toLowerCase().includes(q) ||
        m.file?.name?.toLowerCase().includes(q)
    );
  }, [activeChat, chatSearchQuery, messagesByChat]);

  useLayoutEffect(() => {
    const el = messagesAreaRef.current;
    if (!el || !activeId) return;

    if (scrollRestoreRef.current) {
      const { prevScrollHeight, prevScrollTop } = scrollRestoreRef.current;
      scrollRestoreRef.current = null;
      el.scrollTop = el.scrollHeight - prevScrollHeight + prevScrollTop;
      return;
    }

    const lastMsg = activeMessages[activeMessages.length - 1] || null;
    const lastMsgId = lastMsg ? lastMsg.id : null;

    if (initialScrolledChatRef.current !== activeId) {
      if (activeMessages.length > 0) {
        el.scrollTop = el.scrollHeight;
        initialScrolledChatRef.current = activeId;
        prevLastMsgIdRef.current = lastMsgId;
      }
      return;
    }

    if (lastMsgId && lastMsgId !== prevLastMsgIdRef.current) {
      const distanceFromBottom =
        el.scrollHeight - el.scrollTop - el.clientHeight;
      if (lastMsg?.fromMe || distanceFromBottom < 180) {
        el.scrollTop = el.scrollHeight;
      }
    }
    prevLastMsgIdRef.current = lastMsgId;
  }, [activeId, activeMessages]);

  const handleMessagesScroll = useCallback(() => {
    const el = messagesAreaRef.current;
    if (!el || !activeId) return;
    if (
      el.scrollTop <= 40 &&
      hasMoreOlderByChat[activeId] &&
      !loadingOlderRef.current
    ) {
      loadOlderMessages(activeId);
    }
  }, [activeId, hasMoreOlderByChat, loadOlderMessages]);

  const isReadOnlyChannel =
    activeChat?.id === "channel-gti-members" && !isItDepartment;

  const forwardTargets = useMemo(() => {
    const q = forwardQuery.trim().toLowerCase();
    return sortedConversations.filter((conv) => {
      if (conv.id === "channel-gti-members" && !isItDepartment) return false;
      if (!q) return true;
      return (
        conv.name.toLowerCase().includes(q) ||
        conv.subtitle?.toLowerCase().includes(q)
      );
    });
  }, [forwardQuery, isItDepartment, sortedConversations]);

  const groupParticipants = useMemo(() => {
    if (!activeChat?.isGroup) return [];
    const pool = activeChat.customMembers
      ? activeChat.customMembers
      : activeUsers;
    const members =
      activeChat.id === "channel-it-personal"
        ? pool.filter(isItDepartmentUser)
        : pool;

    const q = groupMemberQuery.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.empName?.toLowerCase().includes(q) ||
        m.empId?.toLowerCase().includes(q) ||
        m.dept?.toLowerCase().includes(q)
    );
  }, [activeChat, activeUsers, groupMemberQuery]);

  const groupMemberCount = useMemo(() => {
    if (!activeChat?.isGroup) return 0;
    const pool = activeChat.customMembers
      ? activeChat.customMembers
      : activeUsers;
    return activeChat.id === "channel-it-personal"
      ? pool.filter(isItDepartmentUser).length
      : pool.length;
  }, [activeChat, activeUsers]);

  const itTeamMembers = useMemo(() => {
    const pool = activeUsers;
    const membersById = new Map();
    for (const member of pool) {
      const empId = String(member?.empId || "").trim();
      if (empId && isItDepartmentUser(member)) {
        const key = empId.toLowerCase();
        if (!membersById.has(key)) membersById.set(key, member);
      }
    }
    return Array.from(membersById.values()).sort((a, b) =>
      String(a.empName || a.empId).localeCompare(String(b.empName || b.empId))
    );
  }, [activeUsers]);

  const teamStatusRows = useMemo(() => {
    const tasksByAssignee = new Map();
    for (const request of teamStatusRequests) {
      if (request.status !== "took_over" || !request.tookOverByEmpId) continue;
      const key = request.tookOverByEmpId.toLowerCase();
      const tasks = tasksByAssignee.get(key) || [];
      tasks.push(request);
      tasksByAssignee.set(key, tasks);
    }

    return itTeamMembers.map((member) => {
      const empId = String(member.empId || "").trim();
      const name = member.empName || empId;
      const tasks = tasksByAssignee.get(empId.toLowerCase()) || [];
      if (tasks.length === 0) {
        return { id: `${empId}-idle`, name, status: "No Active Tasks" };
      }
      const taskIds = tasks
        .map((task) => task.id)
        .sort((a, b) =>
          String(a).localeCompare(String(b), undefined, { numeric: true })
        )
        .join(", ");
      return {
        id: empId,
        name,
        status: `Working on Task ${taskIds}`,
      };
    });
  }, [itTeamMembers, teamStatusRequests]);

  const newGroupCandidateUsers = useMemo(() => {
    const pool = activeUsers.filter(
      (u) => u.empId.toLowerCase() !== currentUser.empId.toLowerCase()
    );
    const q = newGroupQuery.trim().toLowerCase();
    if (!q) return pool;
    return pool.filter(
      (u) =>
        u.empName?.toLowerCase().includes(q) ||
        u.empId?.toLowerCase().includes(q) ||
        u.dept?.toLowerCase().includes(q)
    );
  }, [activeUsers, currentUser.empId, newGroupQuery]);

  const groupAddCandidateUsers = useMemo(() => {
    if (!activeChat?.groupId) return [];
    const memberIds = new Set(
      (activeChat.customMembers || []).map((member) =>
        member.empId.toLowerCase()
      )
    );
    const query = groupAddQuery.trim().toLowerCase();
    return activeUsers.filter((user) => {
      if (memberIds.has(user.empId.toLowerCase())) return false;
      if (!query) return true;
      return (
        user.empName?.toLowerCase().includes(query) ||
        user.empId?.toLowerCase().includes(query) ||
        user.dept?.toLowerCase().includes(query)
      );
    });
  }, [activeChat, activeUsers, groupAddQuery]);

  async function handleAddGroupMembers() {
    if (!activeChat?.groupId || groupAddSelectedIds.length === 0) return;
    setGroupMemberActionError("");
    setIsUpdatingGroupMembers(true);
    try {
      const response = await fetch("/api/chat/groups", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          groupId: activeChat.groupId,
          action: "add",
          memberEmpIds: groupAddSelectedIds,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to add group members.");
      }

      const selectedMembers = activeUsers.filter((user) =>
        groupAddSelectedIds.includes(user.empId)
      );
      setCustomGroups((groups) =>
        groups.map((group) =>
          group.groupId === activeChat.groupId
            ? {
                ...group,
                members: [...group.members, ...selectedMembers],
              }
            : group
        )
      );
      setGroupAddSelectedIds([]);
      setGroupAddQuery("");
      setShowAddGroupMembers(false);
      await loadCustomGroups();
      try {
        await postGroupMemberAnnouncement(
          "added",
          selectedMembers.map((member) => member.empName || member.empId)
        );
      } catch (error) {
        console.error("Unable to post group member announcement:", error);
        setGroupMemberActionError(
          "Members were added, but the group announcement could not be saved."
        );
      }
    } catch (error) {
      console.error("Unable to add group members:", error);
      setGroupMemberActionError(
        error instanceof Error ? error.message : "Unable to add group members."
      );
    } finally {
      setIsUpdatingGroupMembers(false);
    }
  }

  async function handleRemoveGroupMember(memberEmpId) {
    if (!activeChat?.groupId || !memberEmpId) return;
    setGroupMemberActionError("");
    setIsUpdatingGroupMembers(true);
    try {
      const response = await fetch("/api/chat/groups", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          groupId: activeChat.groupId,
          action: "remove",
          memberEmpId,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to remove group member.");
      }

      setCustomGroups((groups) =>
        groups.map((group) =>
          group.groupId === activeChat.groupId
            ? {
                ...group,
                members: group.members.filter(
                  (member) =>
                    member.empId.toLowerCase() !== memberEmpId.toLowerCase()
                ),
              }
            : group
        )
      );
      await loadCustomGroups();
      const removedMember = activeChat.customMembers.find(
        (member) => member.empId.toLowerCase() === memberEmpId.toLowerCase()
      );
      try {
        await postGroupMemberAnnouncement("removed", [
          removedMember?.empName || memberEmpId,
        ]);
      } catch (error) {
        console.error("Unable to post group member announcement:", error);
        setGroupMemberActionError(
          "The member was removed, but the group announcement could not be saved."
        );
      }
    } catch (error) {
      console.error("Unable to remove group member:", error);
      setGroupMemberActionError(
        error instanceof Error
          ? error.message
          : "Unable to remove group member."
      );
    } finally {
      setIsUpdatingGroupMembers(false);
    }
  }

  async function handleLeaveGroup() {
    if (!activeChat?.groupId || isUpdatingGroupMembers) return;
    const leavingGroupId = activeChat.groupId;
    const leavingChatId = activeChat.id;
    setIsUpdatingGroupMembers(true);
    setGroupMemberActionError("");

    try {
      const response = await fetch("/api/chat/groups", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          groupId: leavingGroupId,
          action: "leave",
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to leave group.");
      }

      setCustomGroups((groups) =>
        groups.filter((group) => group.groupId !== leavingGroupId)
      );
      setMessagesByChat((prev) => {
        const next = { ...prev };
        delete next[leavingChatId];
        return next;
      });
      setPreviewsByChat((prev) => {
        const next = { ...prev };
        delete next[leavingChatId];
        return next;
      });
      setGroupInfoOpen(false);
      setGroupMemberQuery("");
      setActiveId((prev) => (prev === leavingChatId ? null : prev));
      await loadCustomGroups();
      await loadSummaries();
    } catch (error) {
      console.error("Unable to leave group:", error);
      setGroupMemberActionError(
        error instanceof Error ? error.message : "Unable to leave group."
      );
    } finally {
      setIsUpdatingGroupMembers(false);
    }
  }

  async function postGroupMemberAnnouncement(action, memberNames) {
    const text = `${currentUser.empName || currentUser.empId} ${action} ${memberNames.join(", ")} ${
      action === "added" ? "to" : "from"
    } ${activeChat.name}.`;
    const response = await fetch("/api/chat/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        conversationId: activeChat.id,
        text,
        isGroupMembershipUpdate: true,
      }),
    });
    const result = await response.json();
    if (!response.ok || !result.success || !result.message) {
      throw new Error(result.message || "Unable to save group announcement.");
    }

    setMessagesByChat((messages) => ({
      ...messages,
      [activeChat.id]: [...(messages[activeChat.id] || []), result.message],
    }));
    await loadSummaries();
  }

  async function handleCreateGroup() {
    setNewGroupError("");
    const name = newGroupName.trim();
    if (!name) {
      setNewGroupError("Group name is required");
      return;
    }
    if (newGroupMembers.length === 0) {
      setNewGroupError("Select at least one member");
      return;
    }

    setIsSending(true);
    try {
      const response = await fetch("/api/chat/groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          memberEmpIds: newGroupMembers,
        }),
      });
      const result = await response.json();
      if (response.ok && result.success && result.group) {
        setCustomGroups((prev) => [result.group, ...prev]);
        setNewGroupModalOpen(false);
        setNewGroupName("");
        setNewGroupQuery("");
        setNewGroupMembers([]);
        setActivePanel(null);
        setActiveId(result.group.id);
      } else {
        setNewGroupError(result.message || "Unable to create group");
      }
    } catch {
      setNewGroupError("Unable to create group. Please try again.");
    } finally {
      setIsSending(false);
    }
  }

  function handleFileChange(e) {
    const file = e.target.files?.[0] || null;
    if (file && file.size > 50 * 1024 * 1024) {
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      setSendError("File size must be less than 50 MB");
      return;
    }
    setSelectedFile(file);
    setSendError("");
  }

  function clearSelectedFile() {
    setSelectedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  async function handleSendMessage(e) {
    if (e) e.preventDefault();
    const rawText = draft.trim();

    if (editingMsg) {
      if (!rawText || isSending) return;
      setSendError("");
      setIsSending(true);
      try {
        const response = await fetch("/api/chat/messages", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messageId: editingMsg.id,
            text: rawText,
          }),
        });
        const result = await response.json();
        if (response.ok && result.success) {
          setMessagesByChat((prev) => ({
            ...prev,
            [activeChat.id]: (prev[activeChat.id] || []).map((m) =>
              m.id === editingMsg.id ? { ...m, text: rawText, isEdited: true } : m
            ),
          }));
          setEditingMsg(null);
          setDraft("");
          loadSummaries();
        } else {
          setSendError(result.message || "Unable to edit message");
        }
      } catch {
        setSendError("Unable to edit message. Please try again.");
      } finally {
        setIsSending(false);
      }
      return;
    }

    if (!activeChat || (!rawText && !selectedFile) || isReadOnlyChannel || isSending) {
      return;
    }

    const replyQuote = replyTo
      ? `↩ ${replyTo.sender}: ${
          replyTo.text || (replyTo.file ? replyTo.file.name : "")
        }\n`
      : "";
    const text = replyQuote ? `${replyQuote}${rawText}`.trim() : rawText;

    setSendError("");
    setIsSending(true);

    try {
      let response;
      if (selectedFile) {
        const formData = new FormData();
        formData.append("conversationId", activeChat.id);
        formData.append("text", text);
        formData.append("file", selectedFile);

        response = await fetch("/api/chat/messages", {
          method: "POST",
          body: formData,
        });
      } else {
        response = await fetch("/api/chat/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            conversationId: activeChat.id,
            text,
          }),
        });
      }

      const result = await response.json();
      if (response.ok && result.success && result.message) {
        setMessagesByChat((prev) => ({
          ...prev,
          [activeChat.id]: [...(prev[activeChat.id] || []), result.message],
        }));
        setPreviewsByChat((prev) => ({
          ...prev,
          [activeChat.id.toLowerCase()]: {
            text:
              result.message.text ||
              (result.message.file ? `File: ${result.message.file.name}` : ""),
            time: result.message.time,
            createdAtMs: result.message.createdAtMs || Date.now(),
            fromMe: true,
            status: result.message.status,
            unreadCount: 0,
          },
        }));
        setDraft("");
        setReplyTo(null);
        clearSelectedFile();
      } else {
        setSendError(result.message || "Unable to send message");
      }
    } catch {
      setSendError("Unable to send message. Please try again.");
    } finally {
      setIsSending(false);
    }
  }

  function toggleForwardTarget(targetId) {
    setSelectedForwardIds((prev) =>
      prev.includes(targetId)
        ? prev.filter((id) => id !== targetId)
        : [...prev, targetId]
    );
  }

  async function handleForwardSubmit() {
    if (!forwardMsg || selectedForwardIds.length === 0 || isSending) return;
    const text = forwardMsg.text || "";
    const sourceMessageId = forwardMsg.file ? forwardMsg.id : null;
    if (!text && !sourceMessageId) {
      setForwardMsg(null);
      setForwardQuery("");
      setSelectedForwardIds([]);
      return;
    }

    setIsSending(true);
    try {
      const results = await Promise.all(
        selectedForwardIds.map(async (targetId) => {
          const response = await fetch("/api/chat/messages", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              conversationId: targetId,
              text,
              isForwarded: true,
              sourceMessageId,
            }),
          });
          const result = await response.json();
          return { targetId, ok: response.ok, result };
        })
      );

      const failed = results.find((r) => !r.ok);
      if (failed) {
        setSendError(failed.result?.message || "Unable to forward to some chats");
      }

      setPreviewsByChat((prev) => {
        const next = { ...prev };
        for (const item of results) {
          if (item.ok && item.result?.success && item.result?.message) {
            const msg = item.result.message;
            next[item.targetId.toLowerCase()] = {
              text:
                msg.text || (msg.file ? `File: ${msg.file.name}` : ""),
              time: msg.time,
              createdAtMs: msg.createdAtMs || Date.now(),
              fromMe: true,
              status: msg.status,
              unreadCount: 0,
            };
          }
        }
        return next;
      });

      const firstTargetId = selectedForwardIds[0];
      setForwardMsg(null);
      setForwardQuery("");
      setSelectedForwardIds([]);
      if (firstTargetId) {
        setActiveId(firstTargetId);
        loadConversationMessages(firstTargetId);
      }
    } catch {
      setSendError("Unable to forward message. Please try again.");
    } finally {
      setIsSending(false);
    }
  }

  async function handleDeleteMessage(mode) {
    if (!deleteMsg || !activeChat || isSending) return;
    setSendError("");
    setIsSending(true);
    try {
      const response = await fetch("/api/chat/messages", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messageId: deleteMsg.id,
          mode,
        }),
      });
      const result = await response.json();
      if (response.ok && result.success) {
        setMessagesByChat((prev) => {
          const list = prev[activeChat.id] || [];
          const updated =
            mode === "me"
              ? list.filter((m) => m.id !== deleteMsg.id)
              : list.map((m) =>
                  m.id === deleteMsg.id
                    ? {
                        ...m,
                        isDeletedForEveryone: true,
                        deletedByName:
                          result.deletedByName || currentUser.empName,
                        text: "",
                        file: null,
                        isForwarded: false,
                        isEdited: false,
                      }
                    : m
                );
          return { ...prev, [activeChat.id]: updated };
        });
        setDeleteMsg(null);
        loadSummaries();
      } else {
        setSendError(result.message || "Unable to delete message");
      }
    } catch {
      setSendError("Unable to delete message. Please try again.");
    } finally {
      setIsSending(false);
    }
  }

  function toggleSelectMsg(msgId) {
    setSelectedMsgIds((prev) =>
      prev.includes(msgId)
        ? prev.filter((id) => id !== msgId)
        : [...prev, msgId]
    );
  }

  async function handleClearChat() {
    if (!activeChat || isSending) return;
    setSendError("");
    setIsSending(true);
    try {
      const response = await fetch("/api/chat/messages", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: activeChat.id,
          mode: "clear",
        }),
      });
      const result = await response.json();
      if (response.ok && result.success) {
        setMessagesByChat((prev) => ({
          ...prev,
          [activeChat.id]: [],
        }));
        setPreviewsByChat((prev) => {
          const next = { ...prev };
          delete next[activeChat.id.toLowerCase()];
          return next;
        });
        setClearConfirmOpen(false);
        setSelectionMode(false);
        setSelectedMsgIds([]);
      } else {
        setSendError(result.message || "Unable to clear chat");
      }
    } catch {
      setSendError("Unable to clear chat. Please try again.");
    } finally {
      setIsSending(false);
    }
  }

  async function handleBulkDeleteSelected() {
    if (!activeChat || selectedMsgIds.length === 0 || isSending) return;
    setSendError("");
    setIsSending(true);
    try {
      const response = await fetch("/api/chat/messages", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messageIds: selectedMsgIds,
          mode: "bulk",
        }),
      });
      const result = await response.json();
      if (response.ok && result.success) {
        const deletedSet = new Set(selectedMsgIds);
        setMessagesByChat((prev) => ({
          ...prev,
          [activeChat.id]: (prev[activeChat.id] || []).filter(
            (m) => !deletedSet.has(m.id)
          ),
        }));
        setSelectionMode(false);
        setSelectedMsgIds([]);
        loadSummaries();
      } else {
        setSendError(result.message || "Unable to delete selected messages");
      }
    } catch {
      setSendError("Unable to delete selected messages. Please try again.");
    } finally {
      setIsSending(false);
    }
  }

  async function handleSelectTheme(nextTheme) {
    setThemeSaveError("");
    setIsSavingTheme(true);
    try {
      const response = await fetch("/api/user/theme", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theme: nextTheme }),
      });
      const result = await response.json();
      if (!response.ok || !result.success || result.theme !== nextTheme) {
        throw new Error(result.message || "Unable to save theme.");
      }

      setTheme(result.theme);
      setThemeModalOpen(false);
    } catch (error) {
      console.error("Unable to save user theme:", error);
      setThemeSaveError(
        error instanceof Error ? error.message : "Unable to save theme."
      );
    } finally {
      setIsSavingTheme(false);
    }
  }

  async function handleLogout() {
    setIsLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      setMenuOpen(false);
      setIsLoggingOut(false);
      setActivePanel(null);
      setActiveId(null);
      router.push("/login");
      router.refresh();
    }
  }

  return (
    <div className={styles.shell} data-theme={theme}>
      {/* Left Sidebar */}
      <aside className={styles.sidebar}>
        <header className={styles.sidebarHeader}>
          <span className={styles.currentUser}>
            {currentUser.empName || currentUser.empId}
          </span>

          <div ref={menuRef}>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Account menu"
              aria-expanded={menuOpen}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                <circle cx="12" cy="5" r="2" />
                <circle cx="12" cy="12" r="2" />
                <circle cx="12" cy="19" r="2" />
              </svg>
            </button> 


            {menuOpen && (
              <div className={styles.menuDropdown} role="menu">
                {isItDepartment && (
                  <button
                    type="button"
                    className={styles.menuItem}
                    onClick={() => {
                      setMenuOpen(false);
                      setActiveId(null);
                      setActivePanel("reports");
                    }}
                    role="menuitem"
                  >
                    <svg
                      className={styles.menuItemIcon}
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M4 3h12l4 4v14H4V3Zm11 1.5V8h3.5L15 4.5ZM7 11h10V9H7v2Zm0 4h10v-2H7v2Zm0 4h7v-2H7v2Z" />
                    </svg>
                    IT Reports
                  </button>
                )}
                {isItDepartment &&
                  (currentUser.empLevel === "1" || currentUser.empLevel === "2") && (
                  <button
                    type="button"
                    className={styles.menuItem}
                    onClick={() => {
                      setMenuOpen(false);
                      setActiveId(null);
                      setActivePanel("maintain_users");
                      setViewingIpDetails(false);
                    }}
                    role="menuitem"
                  >
                    <svg
                      className={styles.menuItemIcon}
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0v1H5v-1Zm16-9h-2v-2h-2V7h2V5h2v2h2v2h-2v2Z" />
                    </svg>
                    IT Maintain Users
                  </button>
                )}
                {String(currentUser.empLevel || "").trim().toUpperCase() !== "USER" && (
                  <button
                    type="button"
                    className={styles.menuItem}
                    onClick={() => {
                      setMenuOpen(false);
                      setNewGroupName("");
                      setNewGroupQuery("");
                      setNewGroupMembers([]);
                      setNewGroupError("");
                      setNewGroupModalOpen(true);
                    }}
                    role="menuitem"
                  >
                    <svg
                      className={styles.menuItemIcon}
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM8 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm8 2c-1.3 0-2.5.4-3.4 1.1A6 6 0 0 1 15 20v1h7v-1a6 6 0 0 0-6-6ZM8 14a6 6 0 0 0-6 6v1h11v-1a6 6 0 0 0-5-5.9V14Z" />
                    </svg>
                    New Group
                  </button>
                )}
                <button
                  type="button"
                  className={styles.menuItem}
                  onClick={() => {
                    setMenuOpen(false);
                    setThemeSaveError("");
                    setThemeModalOpen(true);
                  }}
                  role="menuitem"
                >
                  <svg
                    className={styles.menuItemIcon}
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M12 3a1 1 0 0 1 1 1v1a1 1 0 1 1-2 0V4a1 1 0 0 1 1-1Zm0 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12Zm8-7a1 1 0 0 1 1 1h-2a1 1 0 0 1 1-1ZM4 11a1 1 0 0 1 0 2H3a1 1 0 0 1 0-2h1Zm13.66-5.24 1.41-1.42 1.42 1.42-1.42 1.41-1.41-1.41ZM5.34 17.24l1.41-1.41 1.42 1.41-1.42 1.42-1.41-1.42Zm13.73 1.42-1.41-1.42 1.41-1.41 1.42 1.41-1.42 1.42ZM5.34 5.76l1.41-1.42 1.42 1.42-1.42 1.41-1.41-1.41ZM11 20h2v1h-2v-1Z" />
                  </svg>
                  Theme
                </button>
                <button
                  type="button"
                  className={`${styles.menuItem} ${styles.menuItemDanger}`}
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                  role="menuitem"
                >
                  <svg
                    className={styles.menuItemIcon}
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M10 3h10v18H10v-2h8V5h-8V3Zm1.7 5.3L13.1 10H4v4h9.1l-1.4 1.7 1.5 1.3 3.8-5-3.8-5-1.5 1.3Z" />
                  </svg>
                  {isLoggingOut ? "Logging out..." : "Logout"}
                </button>
              </div>
            )}
          </div>
        </header>

        <div className={styles.searchBarWrap}>
          <div className={styles.searchInputBox}>
            <svg
              className={styles.searchIcon}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <input
              type="search"
              placeholder="Search users, chats, messages..."
              value={sidebarQuery}
              onChange={(e) => setSidebarQuery(e.target.value)}
              aria-label="Search users, chats, messages"
            />
          </div>
        </div>

        <div className={styles.chatList} role="list">
          {filteredConversations.length === 0 ? (
            <p className={styles.emptyList}>No matching chats or users</p>
          ) : (
            filteredConversations.map((conv) => {
              const msgs = messagesByChat[conv.id] || [];
              const latest = msgs[msgs.length - 1];
              const serverPreview = previewsByChat[conv.id.toLowerCase()];
              const preview = latest
                ? {
                    text:
                      latest.text ||
                      (latest.file ? `File: ${latest.file.name}` : ""),
                    time: latest.time,
                    fromMe: latest.fromMe,
                    status: latest.status,
                    unreadCount:
                      conv.id === activeChat?.id
                        ? 0
                        : serverPreview?.unreadCount || 0,
                  }
                : serverPreview;
              const isHelpdeskConversation =
                conv.id === "channel-it-help-desk";
              const isActive = conv.id === activeChat?.id;

              return (
                <button
                  key={conv.id}
                  type="button"
                  role="listitem"
                  className={`${styles.chatItem} ${
                    isActive ? styles.chatItemActive : ""
                  }`}
                  onClick={() => {
                    setActivePanel(null);
                    setActiveId(conv.id);
                    setMenuOpen(false);
                    setChatMenuOpen(false);
                    setClearConfirmOpen(false);
                    setGroupInfoOpen(false);
                    setTeamStatusOpen(false);
                    setSelectionMode(false);
                    setSelectedMsgIds([]);
                    setOpenMsgMenuId(null);
                    setReplyTo(null);
                    setEditingMsg(null);
                    setSendError("");
                    clearSelectedFile();
                  }}
                >
                  <div className={styles.chatTopRow}>
                    <span className={styles.chatName}>{conv.name}</span>
                    {preview?.time && (
                      <span className={styles.chatTime}>{preview.time}</span>
                    )}
                  </div>
                  <div className={styles.previewRow}>
                    {preview?.fromMe && <MessageTicks status={preview.status} />}
                    <span className={styles.chatPreview}>
                      {isHelpdeskConversation
                        ? helpdeskRequestCountError ||
                          (helpdeskPendingCount === null
                            ? "Loading requests..."
                            : "Help Desk requests")
                        : preview
                          ? preview.text
                          : "No messages yet"}
                    </span>
                    {isHelpdeskConversation &&
                    helpdeskPendingCount !== null &&
                    !helpdeskRequestCountError ? (
                      <span
                        className={styles.unreadBadge}
                        aria-label={`${helpdeskPendingCount} pending helpdesk requests`}
                        title={`${helpdeskPendingCount} pending requests`}
                      >
                        {helpdeskPendingCount}
                      </span>
                    ) : (
                      !isActive &&
                      preview?.unreadCount > 0 && (
                      <span className={styles.unreadBadge}>
                        {preview.unreadCount}
                      </span>
                      )
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right Main Chat Pane */}
      <main className={styles.chatPane}>
        {activePanel === "reports" ? (
          <ITReportsView
            onPreviewFile={(file) => setPreviewFile(file)}
            onClose={() => {
              setActivePanel(null);
              setActiveId(null);
            }}
          />
        ) : activePanel === "maintain_users" ? (
          <>
            {!viewingIpDetails && (
              <header className={styles.chatHeader}>
                <div className={styles.chatHeaderInfo}>
                  <span className={styles.chatHeaderTitle}>IT Maintain Users</span>
                  <span className={styles.chatHeaderSub}>
                    Manage employee active status (Y / N)
                  </span>
                </div>
                <div
                  className={`${styles.searchInputBox} ${styles.maintainUsersSearchBox}`}
                >
                  <input
                    type="text"
                    placeholder="Search by ID, Name, Department..."
                    value={itUsersQuery}
                    onChange={(event) => setItUsersQuery(event.target.value)}
                    aria-label="Search users by ID, name, or department"
                  />
                </div>
                <CloseModalButton
                  className={styles.maintainUsersCloseButton}
                  onClick={() => {
                    setViewingIpDetails(false);
                    setActivePanel(null);
                    setActiveId(null);
                  }}
                />
              </header>
            )}
            <ITMaintainUsersView
              query={itUsersQuery}
              onIpDetailsChange={setViewingIpDetails}
              canManageLevels={currentUser.empLevel === "1"}
            />
          </>
        ) : !activeChat ? (
          <div className={styles.emptyChatState}>
            <svg
              className={styles.emptyChatIcon}
              width="58"
              height="58"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M20 2H4c-1.1 0-2 .9-2 2v11c0 1.1.9 2 2 2h3v3l4-3h9c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2Z" />
            </svg>
            <h2 className={styles.emptyChatTitle}>
              Select a conversation to start chatting
            </h2>
            <p className={styles.emptyChatSub}>
              Choose a user or group from the sidebar
            </p>
          </div>
        ) : (
          <>
            <header className={styles.chatHeader}>
              <div className={styles.chatHeaderInfo}>
                <span className={styles.chatHeaderTitle}>{activeChat.name}</span>
                {activeChat.subtitle && (
                  <span className={styles.chatHeaderSub}>
                    {activeChat.subtitle}
                  </span>
                )}
              </div>

              <div className={styles.chatHeaderActions} ref={chatMenuRef}>
                {activeChat.isGroup && (
                  <button
                    type="button"
                    className={styles.iconBtn}
                    onClick={() => {
                      setChatMenuOpen(false);
                      setTeamStatusOpen(false);
                      setGroupMemberQuery("");
                      setGroupMemberActionError("");
                      setShowAddGroupMembers(false);
                      setGroupInfoOpen(true);
                    }}
                    aria-label={
                      isBuiltInTeamChannel ? "Channel information" : "Group info"
                    }
                    title={
                      isBuiltInTeamChannel
                        ? "Channel information"
                        : "Group info"
                    }
                  >
                    <svg
                      width="19"
                      height="19"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 4.2a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Zm1.5 11h-3v-1.6h.7v-3.2h-.7v-1.6h2.3v4.8h.7v1.6Z" />
                    </svg>
                  </button>
                )}

                {isItHelpDeskChat && (
                  <button
                    type="button"
                    className={styles.iconBtn}
                    onClick={async () => {
                      setChatMenuOpen(false);
                      setGroupInfoOpen(false);
                      setTeamStatusOpen(false);
                      setIntercomOpen(true);
                      setIntercomError("");
                      try {
                        const res = await fetch("/api/helpdesk/intercom", {
                          cache: "no-store",
                        });
                        const data = await res.json();
                        if (!res.ok || !data.success) {
                          throw new Error(data.message || "Unable to load intercom numbers.");
                        }
                        setIntercomItems(Array.isArray(data.items) ? data.items : []);
                      } catch (err) {
                        setIntercomError(
                          err instanceof Error
                            ? err.message
                            : "Unable to load intercom numbers."
                        );
                      } finally {
                        setIntercomLoaded(true);
                      }
                    }}
                    aria-label="IT Intercom Numbers"
                    title="IT Intercom Numbers"
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                    </svg>
                  </button>
                )}

                {isItHelpDeskChat && isItDepartment && (
                  <button
                    type="button"
                    className={styles.iconBtn}
                    onClick={() => {
                      setChatMenuOpen(false);
                      setGroupInfoOpen(false);
                      setTeamStatusOpen(true);
                    }}
                    aria-label="IT Team Status"
                    title="IT Team Status"
                  >
                    <svg
                      width="19"
                      height="19"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                      <circle cx="9" cy="7" r="4" />
                      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                    </svg>
                  </button>
                )}

                {!isItHelpDeskChat && (
                  <button
                    type="button"
                    className={styles.iconBtn}
                    onClick={() => setChatMenuOpen((prev) => !prev)}
                    aria-label="Chat options"
                    title="Chat options"
                    aria-expanded={chatMenuOpen}
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <rect x="3" y="4" width="4" height="4" rx="1" />
                      <rect x="10" y="4" width="4" height="4" rx="1" />
                      <rect x="17" y="4" width="4" height="4" rx="1" />
                      <rect x="3" y="10" width="4" height="4" rx="1" />
                      <rect x="10" y="10" width="4" height="4" rx="1" />
                      <rect x="17" y="10" width="4" height="4" rx="1" />
                      <rect x="3" y="16" width="4" height="4" rx="1" />
                      <rect x="10" y="16" width="4" height="4" rx="1" />
                      <rect x="17" y="16" width="4" height="4" rx="1" />
                    </svg>
                  </button>
                )}

                {chatMenuOpen && !isItHelpDeskChat && (
                  <div className={styles.chatHeaderMenu} role="menu">
                    <button
                      type="button"
                      className={styles.msgDropdownItem}
                      role="menuitem"
                      onClick={() => {
                        setChatMenuOpen(false);
                        setClearConfirmOpen(true);
                      }}
                    >
                      <svg
                        className={styles.msgDropdownIcon}
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                      >
                        <path d="M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12ZM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4Z" />
                      </svg>
                      <span>Clear chat</span>
                    </button>

                    <button
                      type="button"
                      className={styles.msgDropdownItem}
                      role="menuitem"
                      onClick={() => {
                        setChatMenuOpen(false);
                        setSelectionMode(true);
                        setSelectedMsgIds([]);
                      }}
                    >
                      <svg
                        className={styles.msgDropdownIcon}
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                      >
                        <path d="M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2Zm-9 14-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9Z" />
                      </svg>
                      <span>Select messages</span>
                    </button>
                  </div>
                )}

                {!isItHelpDeskChat && (
                  <button
                    type="button"
                    className={styles.iconBtn}
                    onClick={() => {
                      setChatSearchOpen((prev) => !prev);
                      setChatSearchQuery("");
                    }}
                    aria-label="Search in conversation"
                    title="Search in conversation"
                  >
                    <svg
                      width="19"
                      height="19"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <circle cx="11" cy="11" r="7" />
                      <path d="M20 20l-3.5-3.5" />
                    </svg>
                  </button>
                )}
              </div>
            </header>

            {activeChat.id === "channel-it-help-desk" ? (
              <HelpdeskView
                currentUser={currentUser}
                isItDepartment={isItDepartment}
                onPreviewFile={(file) => setPreviewFile(file)}
              />
            ) : (
              <>
                {chatSearchOpen && (
                  <div className={styles.inlineSearchBar}>
                    <div className={styles.searchInputBox}>
                      <input
                        type="text"
                        placeholder="Search messages in this chat..."
                        value={chatSearchQuery}
                        onChange={(e) => setChatSearchQuery(e.target.value)}
                        autoFocus
                      />
                    </div>
                    <CloseModalButton
                      onClick={() => {
                        setChatSearchOpen(false);
                        setChatSearchQuery("");
                      }}
                    />
                  </div>
                )}

                <div
                  ref={messagesAreaRef}
                  className={styles.messagesArea}
                  onScroll={handleMessagesScroll}
                >
              {loadingOlder && (
                <p className={styles.noMessages}>Loading older messages...</p>
              )}
              {activeMessages.length === 0 ? (
                <p className={styles.noMessages}>No messages yet</p>
              ) : (
                activeMessages.map((msg, index) => {
                  const dateKey = getMessageDateKey(msg.createdAtMs);
                  const prevDateKey =
                    index > 0
                      ? getMessageDateKey(activeMessages[index - 1].createdAtMs)
                      : "";
                  const showDateDivider = Boolean(dateKey && dateKey !== prevDateKey);
                  const dateDivider = showDateDivider ? (
                    <div className={styles.dateDividerRow}>
                      <span className={styles.dateDividerPill}>
                        {formatMessageDateDivider(msg.createdAtMs)}
                      </span>
                    </div>
                  ) : null;

                  if (msg.isGroupMembershipUpdate) {
                    return (
                      <Fragment key={msg.id}>
                        {dateDivider}
                        <div
                          className={styles.groupMembershipEventRow}
                          role="status"
                        >
                          <div className={styles.groupMembershipEvent}>
                            <span>{msg.text}</span>
                            <span className={styles.groupMembershipEventTime}>
                              {msg.time}
                            </span>
                          </div>
                        </div>
                      </Fragment>
                    );
                  }

                  const isMenuOpen = openMsgMenuId === msg.id;
                  const isSelected = selectedMsgIds.includes(msg.id);

                  return (
                    <Fragment key={msg.id}>
                      {dateDivider}
                      <div
                        className={styles.msgSelectableRow}
                      onClick={() => {
                        if (selectionMode) {
                          toggleSelectMsg(msg.id);
                        }
                      }}
                      style={
                        selectionMode
                          ? {
                              cursor: "pointer",
                              borderRadius: "8px",
                              backgroundColor: isSelected
                                ? "rgba(0, 168, 132, 0.14)"
                                : undefined,
                            }
                          : undefined
                      }
                    >
                      {selectionMode && (
                        <input
                          type="checkbox"
                          className={styles.msgCheckbox}
                          checked={isSelected}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => toggleSelectMsg(msg.id)}
                          aria-label={`Select message from ${msg.sender}`}
                        />
                      )}
                      <div
                        className={msg.fromMe ? styles.msgRowMe : styles.msgRowOther}
                        style={{ flex: 1 }}
                      >
                        <div
                          className={msg.fromMe ? styles.bubbleMe : styles.bubbleOther}
                        >
                        {!msg.fromMe && (
                          <div className={styles.bubbleHeader}>
                            <span className={styles.msgSender}>{msg.sender}</span>
                            <div className={styles.msgMenuWrap} data-msg-menu>
                              <button
                                type="button"
                                className={`${styles.msgMenuBtn} ${
                                  isMenuOpen ? styles.msgMenuBtnOpen : ""
                                }`}
                                onClick={() =>
                                  setOpenMsgMenuId((prev) =>
                                    prev === msg.id ? null : msg.id
                                  )
                                }
                                aria-label="Message options"
                                aria-expanded={isMenuOpen}
                              >
                                <svg
                                  width="14"
                                  height="14"
                                  viewBox="0 0 24 24"
                                  fill="currentColor"
                                >
                                  <circle cx="12" cy="5" r="2.2" />
                                  <circle cx="12" cy="12" r="2.2" />
                                  <circle cx="12" cy="19" r="2.2" />
                                </svg>
                              </button>

                              {isMenuOpen && (
                                <div className={styles.msgDropdown} role="menu">
                                  <button
                                    type="button"
                                    className={styles.msgDropdownItem}
                                    role="menuitem"
                                    onClick={() => {
                                      setReplyTo(msg);
                                      setEditingMsg(null);
                                      setOpenMsgMenuId(null);
                                    }}
                                  >
                                    <svg
                                      className={styles.msgDropdownIcon}
                                      width="16"
                                      height="16"
                                      viewBox="0 0 24 24"
                                      fill="currentColor"
                                    >
                                      <path d="M10 9V5l-7 7 7 7v-4.1c5 0 8.5 1.6 11 5.1-1-5-4-10-11-11Z" />
                                    </svg>
                                    <span>Reply</span>
                                  </button>

                                  <button
                                    type="button"
                                    className={styles.msgDropdownItem}
                                    role="menuitem"
                                    onClick={() => {
                                      setForwardMsg(msg);
                                      setForwardQuery("");
                                      setSelectedForwardIds([]);
                                      setOpenMsgMenuId(null);
                                    }}
                                  >
                                    <svg
                                      className={styles.msgDropdownIcon}
                                      width="16"
                                      height="16"
                                      viewBox="0 0 24 24"
                                      fill="currentColor"
                                    >
                                      <path d="M14 9V5l7 7-7 7v-4.1c-5 0-8.5 1.6-11 5.1 1-5 4-10 11-11Z" />
                                    </svg>
                                    <span>Forward</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        {msg.fromMe && (
                          <div className={styles.meBubbleTop}>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              {msg.isForwarded && (
                                <div className={styles.forwardedTag}>
                                  <svg
                                    width="13"
                                    height="13"
                                    viewBox="0 0 24 24"
                                    fill="currentColor"
                                    aria-hidden="true"
                                  >
                                    <path d="M14 9V5l7 7-7 7v-4.1c-5 0-8.5 1.6-11 5.1 1-5 4-10 11-11Z" />
                                  </svg>
                                  <span>Forwarded</span>
                                </div>
                              )}
                              {msg.isDeletedForEveryone ? (
                                <span className={styles.deletedText}>
                                  Deleted by {msg.deletedByName || msg.sender}
                                </span>
                              ) : (
                                msg.text && <span>{msg.text}</span>
                              )}
                            </div>

                            <div className={styles.msgMenuWrap} data-msg-menu>
                              <button
                                type="button"
                                className={`${styles.msgMenuBtn} ${
                                  isMenuOpen ? styles.msgMenuBtnOpen : ""
                                }`}
                                onClick={() =>
                                  setOpenMsgMenuId((prev) =>
                                    prev === msg.id ? null : msg.id
                                  )
                                }
                                aria-label="Message options"
                                aria-expanded={isMenuOpen}
                              >
                                <svg
                                  width="14"
                                  height="14"
                                  viewBox="0 0 24 24"
                                  fill="currentColor"
                                >
                                  <circle cx="12" cy="5" r="2.2" />
                                  <circle cx="12" cy="12" r="2.2" />
                                  <circle cx="12" cy="19" r="2.2" />
                                </svg>
                              </button>

                              {isMenuOpen && (
                                <div
                                  className={`${styles.msgDropdown} ${styles.msgDropdownRight}`}
                                  role="menu"
                                >
                                  {!msg.isDeletedForEveryone && (
                                    <>
                                      <button
                                        type="button"
                                        className={styles.msgDropdownItem}
                                        role="menuitem"
                                        onClick={() => {
                                          setReplyTo(msg);
                                          setEditingMsg(null);
                                          setOpenMsgMenuId(null);
                                        }}
                                      >
                                        <svg
                                          className={styles.msgDropdownIcon}
                                          width="16"
                                          height="16"
                                          viewBox="0 0 24 24"
                                          fill="currentColor"
                                        >
                                          <path d="M10 9V5l-7 7 7 7v-4.1c5 0 8.5 1.6 11 5.1-1-5-4-10-11-11Z" />
                                        </svg>
                                        <span>Reply</span>
                                      </button>

                                      <button
                                        type="button"
                                        className={styles.msgDropdownItem}
                                        role="menuitem"
                                        onClick={() => {
                                          setForwardMsg(msg);
                                          setForwardQuery("");
                                          setSelectedForwardIds([]);
                                          setOpenMsgMenuId(null);
                                        }}
                                      >
                                        <svg
                                          className={styles.msgDropdownIcon}
                                          width="16"
                                          height="16"
                                          viewBox="0 0 24 24"
                                          fill="currentColor"
                                        >
                                          <path d="M14 9V5l7 7-7 7v-4.1c-5 0-8.5 1.6-11 5.1 1-5 4-10 11-11Z" />
                                        </svg>
                                        <span>Forward</span>
                                      </button>
                                    </>
                                  )}

                                  <button
                                    type="button"
                                    className={styles.msgDropdownItem}
                                    role="menuitem"
                                    onClick={() => {
                                      setInfoMsg(msg);
                                      setOpenMsgMenuId(null);
                                    }}
                                  >
                                    <svg
                                      className={styles.msgDropdownIcon}
                                      width="16"
                                      height="16"
                                      viewBox="0 0 24 24"
                                      fill="currentColor"
                                    >
                                      <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm1 15h-2v-6h2Zm0-8h-2V7h2Z" />
                                    </svg>
                                    <span>Info</span>
                                  </button>

                                  {!msg.isDeletedForEveryone &&
                                    msg.text &&
                                    msg.createdAtMs > 0 &&
                                    nowMs - msg.createdAtMs <= 15 * 60 * 1000 && (
                                      <button
                                        type="button"
                                        className={styles.msgDropdownItem}
                                        role="menuitem"
                                        onClick={() => {
                                          setEditingMsg(msg);
                                          setReplyTo(null);
                                          setDraft(msg.text);
                                          setOpenMsgMenuId(null);
                                        }}
                                      >
                                        <svg
                                          className={styles.msgDropdownIcon}
                                          width="16"
                                          height="16"
                                          viewBox="0 0 24 24"
                                          fill="none"
                                          stroke="currentColor"
                                          strokeWidth="2"
                                        >
                                          <path d="M12 20h9" />
                                          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                                        </svg>
                                        <span>Edit</span>
                                      </button>
                                    )}

                                  {!msg.isDeletedForEveryone && (
                                    <button
                                      type="button"
                                      className={styles.msgDropdownItem}
                                      role="menuitem"
                                      onClick={() => {
                                        setDeleteMsg(msg);
                                        setOpenMsgMenuId(null);
                                      }}
                                    >
                                      <svg
                                        className={styles.msgDropdownIcon}
                                        width="16"
                                        height="16"
                                        viewBox="0 0 24 24"
                                        fill="currentColor"
                                      >
                                        <path d="M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12ZM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4Z" />
                                      </svg>
                                      <span>Delete</span>
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        {!msg.fromMe && (
                          <>
                            {msg.isForwarded && (
                              <div className={styles.forwardedTag}>
                                <svg
                                  width="13"
                                  height="13"
                                  viewBox="0 0 24 24"
                                  fill="currentColor"
                                  aria-hidden="true"
                                >
                                  <path d="M14 9V5l7 7-7 7v-4.1c-5 0-8.5 1.6-11 5.1 1-5 4-10 11-11Z" />
                                </svg>
                                <span>Forwarded</span>
                              </div>
                            )}
                            {msg.isDeletedForEveryone ? (
                              <span className={styles.deletedText}>
                                Deleted by {msg.deletedByName || msg.sender}
                              </span>
                            ) : (
                              msg.text && <span>{msg.text}</span>
                            )}
                          </>
                        )}
                        {!msg.isDeletedForEveryone && msg.file && (
                          <div>
                            {msg.file.type?.startsWith("image/") ? (
                              <button
                                type="button"
                                className={styles.bubbleImageBtn}
                                onClick={() => setPreviewFile(msg.file)}
                                aria-label={`Open ${msg.file.name}`}
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={`/api/chat/files/${msg.file.id}`}
                                  alt={msg.file.name}
                                  className={styles.bubbleImage}
                                />
                              </button>
                            ) : (
                              <button
                                type="button"
                                className={styles.fileLink}
                                style={{
                                  border: 0,
                                  cursor: "pointer",
                                  font: "inherit",
                                }}
                                onClick={() => setPreviewFile(msg.file)}
                              >
                                <svg
                                  width="15"
                                  height="15"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                >
                                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                  <polyline points="14 2 14 8 20 8" />
                                </svg>
                                <span>{msg.file.name}</span>
                              </button>
                            )}
                          </div>
                        )}
                        <span className={styles.msgTime}>
                          {msg.isEdited && (
                            <span className={styles.editedTag}>Edited</span>
                          )}
                          <span>{msg.time}</span>
                          {msg.fromMe && <MessageTicks status={msg.status} />}
                        </span>
                      </div>
                    </div>
                  </div>
                    </Fragment>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {sendError && (
              <div className={styles.sendErrorBanner} role="alert">
                {sendError}
              </div>
            )}

            {editingMsg && !isReadOnlyChannel && (
              <div className={styles.replyPreviewBar}>
                <div className={styles.replyPreviewText}>
                  <strong>Editing message</strong>
                  <span>{editingMsg.text}</span>
                </div>
                <button
                  type="button"
                  className={styles.removeFileBtn}
                  onClick={() => {
                    setEditingMsg(null);
                    setDraft("");
                  }}
                >
                  Cancel
                </button>
              </div>
            )}

            {replyTo && !editingMsg && !isReadOnlyChannel && (
              <div className={styles.replyPreviewBar}>
                <div className={styles.replyPreviewText}>
                  <strong>Replying to {replyTo.sender}</strong>
                  <span>
                    {replyTo.text ||
                      (replyTo.file ? `File: ${replyTo.file.name}` : "")}
                  </span>
                </div>
                <button
                  type="button"
                  className={styles.removeFileBtn}
                  onClick={() => setReplyTo(null)}
                >
                  Cancel
                </button>
              </div>
            )}

            {selectedFile && !isReadOnlyChannel && (
              <div className={styles.attachmentBar}>
                <span className={styles.attachmentName}>
                  Attached: {selectedFile.name}
                </span>
                <button
                  type="button"
                  className={styles.removeFileBtn}
                  onClick={clearSelectedFile}
                >
                  Remove
                </button>
              </div>
            )}

            {selectionMode ? (
              <div className={styles.selectionBar}>
                <span className={styles.selectionCount}>
                  {selectedMsgIds.length} selected
                </span>
                <div className={styles.selectionActions}>
                  <button
                    type="button"
                    className={styles.selectionDeleteBtn}
                    onClick={() => setDeleteSelectedConfirmOpen(true)}
                    disabled={selectedMsgIds.length === 0 || isSending}
                  >
                    {isSending ? "Deleting..." : "Delete"}
                  </button>
                  <button
                    type="button"
                    className={styles.selectionCancelBtn}
                    onClick={() => {
                      setSelectionMode(false);
                      setSelectedMsgIds([]);
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : isReadOnlyChannel ? (
              <div className={styles.readOnlyNotice}>
                Only Information Technology members can send messages in GTI members
              </div>
            ) : (
              <form className={styles.composer} onSubmit={handleSendMessage}>
                <input
                  ref={fileInputRef}
                  type="file"
                  className={styles.hiddenFileInput}
                  onChange={handleFileChange}
                />

                <button
                  type="button"
                  className={styles.iconBtn}
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Attach file"
                  title="Attach file"
                >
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
                    <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                  </svg>
                </button>

                <div className={styles.composerInputWrap} ref={emojiRef}>
                  <input
                    ref={composerInputRef}
                    type="text"
                    className={styles.composerInput}
                    placeholder="Type a message..."
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
                  />

                  <button
                    type="button"
                    className={styles.emojiBtn}
                    onClick={() => setEmojiOpen((prev) => !prev)}
                    aria-label="Insert emoji"
                    title="Insert emoji"
                    aria-expanded={emojiOpen}
                  >
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm-3.5 7.5A1.5 1.5 0 1 1 7 11a1.5 1.5 0 0 1 1.5-1.5Zm7 0A1.5 1.5 0 1 1 14 11a1.5 1.5 0 0 1 1.5-1.5ZM12 17.5a5.5 5.5 0 0 1-4.88-3h9.76a5.5 5.5 0 0 1-4.88 3Z" />
                    </svg>
                  </button>

                  {emojiOpen && (
                    <div
                      className={styles.emojiPicker}
                      role="dialog"
                      aria-label="Emoji picker"
                    >
                      {QUICK_EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          className={styles.emojiItem}
                          onClick={() => {
                            setDraft((prev) => `${prev}${emoji}`);
                            setEmojiOpen(false);
                            composerInputRef.current?.focus();
                          }}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  className={styles.sendBtn}
                  disabled={isSending}
                  aria-label="Send message"
                  title="Send message"
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
                  </svg>
                </button>
              </form>
            )}
              </>
            )}
          </>
        )}
      </main>

      {/* Forward Message Modal */}
      {forwardMsg && (
        <div className={styles.forwardOverlay} role="dialog" aria-modal="true">
          <div className={styles.forwardModal}>
            <div className={styles.forwardHeader}>
              <h3>Forward message to</h3>
              <CloseModalButton
                onClick={() => {
                  setForwardMsg(null);
                  setForwardQuery("");
                  setSelectedForwardIds([]);
                }}
              />
            </div>
            <div className={styles.forwardSearchWrap}>
              <div className={styles.searchInputBox}>
                <svg
                  className={styles.searchIcon}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-3.5-3.5" />
                </svg>
                <input
                  type="search"
                  placeholder="Search users or groups..."
                  value={forwardQuery}
                  onChange={(e) => setForwardQuery(e.target.value)}
                  autoFocus
                />
              </div>
            </div>
            <div className={styles.forwardList}>
              {forwardTargets.length === 0 ? (
                <p className={styles.emptyList}>No matching users or groups</p>
              ) : (
                forwardTargets.map((target) => {
                  const checked = selectedForwardIds.includes(target.id);
                  return (
                    <label key={target.id} className={styles.forwardItem}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleForwardTarget(target.id)}
                      />
                      <div className={styles.forwardItemInfo}>
                        <strong>{target.name}</strong>
                        {target.subtitle && <span>{target.subtitle}</span>}
                      </div>
                    </label>
                  );
                })
              )}
            </div>
            <div className={styles.forwardFooter}>
              <button
                type="button"
                className={styles.forwardSubmitBtn}
                onClick={handleForwardSubmit}
                disabled={selectedForwardIds.length === 0 || isSending}
              >
                {isSending
                  ? "Forwarding..."
                  : `Forward (${selectedForwardIds.length})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Message Info Modal */}
      {infoMsg && (
        <div className={styles.forwardOverlay} role="dialog" aria-modal="true">
          <div className={styles.forwardModal}>
            <div className={styles.forwardHeader}>
              <h3>Message info</h3>
              <CloseModalButton onClick={() => setInfoMsg(null)} />
            </div>
            <div className={styles.infoBody}>
              <div className={styles.infoRow}>
                <span className={styles.infoLabel}>Sent</span>
                <span className={styles.infoValue}>
                  {infoMsg.sentAt || infoMsg.time || "-"}
                </span>
              </div>
              <div className={styles.infoRow}>
                <span className={styles.infoLabel}>
                  <MessageTicks status="delivered" />
                  <span>Delivered</span>
                </span>
                <span className={styles.infoValue}>
                  {infoMsg.deliveredAt || "Not delivered yet"}
                </span>
              </div>
              <div className={styles.infoRow}>
                <span className={styles.infoLabel}>
                  <MessageTicks status="seen" />
                  <span>Seen</span>
                </span>
                <span className={styles.infoValue}>
                  {infoMsg.seenAt || "Not seen yet"}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* File Preview Modal */}
      {previewFile && (
        <div
          className={styles.forwardOverlay}
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewFile(null);
          }}
        >
          <div className={styles.fileModal}>
            <div className={styles.forwardHeader}>
              <h3>{previewFile.name}</h3>
              <div className={styles.filePreviewHeaderActions}>
                <a
                  href={`${previewFile.url || `/api/chat/files/${previewFile.id}`}?download=true`}
                  className={styles.fileDownloadBtn}
                >
                  Download
                </a>
                <CloseModalButton onClick={() => setPreviewFile(null)} />
              </div>
            </div>
            <div className={styles.filePreviewBody}>
              {previewFile.type?.startsWith("image/") ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={previewFile.url || `/api/chat/files/${previewFile.id}`}
                  alt={previewFile.name}
                  className={styles.filePreviewImg}
                />
              ) : previewFile.type?.startsWith("video/") ? (
                <video
                  src={previewFile.url || `/api/chat/files/${previewFile.id}`}
                  controls
                  className={styles.filePreviewMedia}
                />
              ) : previewFile.type?.startsWith("audio/") ? (
                <audio
                  src={previewFile.url || `/api/chat/files/${previewFile.id}`}
                  controls
                  className={styles.filePreviewMedia}
                />
              ) : previewFile.type === "application/pdf" ||
                previewFile.type?.startsWith("text/") ? (
                <iframe
                  src={previewFile.url || `/api/chat/files/${previewFile.id}`}
                  title={previewFile.name}
                  className={styles.filePreviewFrame}
                />
              ) : (
                <div className={styles.filePreviewFallback}>
                  <p>
                    Inline preview is not supported for{" "}
                    <strong>{previewFile.name}</strong>.
                  </p>
                  <a
                    href={`${previewFile.url || `/api/chat/files/${previewFile.id}`}?download=true`}
                    className={styles.fileDownloadBtn}
                  >
                    Download file
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* New Group Modal */}
      {newGroupModalOpen && (
        <div
          className={styles.forwardOverlay}
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setNewGroupModalOpen(false);
          }}
        >
          <div className={styles.forwardModal}>
            <div className={styles.forwardHeader}>
              <h3>New Group</h3>
              <CloseModalButton onClick={() => setNewGroupModalOpen(false)} />
            </div>

            <div className={styles.forwardSearchWrap}>
              <div className={styles.searchInputBox} style={{ marginBottom: "8px" }}>
                <input
                  type="text"
                  placeholder="Enter group name..."
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  autoFocus
                />
              </div>
              <div className={styles.searchInputBox}>
                <svg
                  className={styles.searchIcon}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-3.5-3.5" />
                </svg>
                <input
                  type="search"
                  placeholder="Search users..."
                  value={newGroupQuery}
                  onChange={(e) => setNewGroupQuery(e.target.value)}
                />
              </div>
            </div>

            <div className={styles.forwardList}>
              {newGroupCandidateUsers.length === 0 ? (
                <p className={styles.emptyList}>No matching users</p>
              ) : (
                newGroupCandidateUsers.map((u) => {
                  const checked = newGroupMembers.includes(u.empId);
                  return (
                    <label key={u.empId} className={styles.forwardItem}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setNewGroupMembers((prev) =>
                            prev.includes(u.empId)
                              ? prev.filter((id) => id !== u.empId)
                              : [...prev, u.empId]
                          )
                        }
                      />
                      <div className={styles.forwardItemInfo}>
                        <strong>{u.empName || u.empId}</strong>
                        <span>
                          {u.empId}
                          {u.dept ? ` · ${u.dept}` : ""}
                        </span>
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            {newGroupError && (
              <div className={styles.sendErrorBanner}>{newGroupError}</div>
            )}

            <div className={styles.forwardFooter}>
              <button
                type="button"
                className={styles.forwardSubmitBtn}
                onClick={handleCreateGroup}
                disabled={isSending}
              >
                {isSending
                  ? "Creating..."
                  : `Create Group (${newGroupMembers.length})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Theme Selection Modal */}
      {themeModalOpen && (
        <div
          className={styles.forwardOverlay}
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setThemeModalOpen(false);
          }}
        >
          <div className={`${styles.forwardModal} ${styles.themePickerModal}`}>
            <div className={styles.forwardHeader}>
              <h3>Choose Theme</h3>
              <CloseModalButton onClick={() => setThemeModalOpen(false)} />
            </div>
            <div className={styles.themeOptionsBody}>
              {themeSaveError && (
                <div className={styles.sendErrorBanner} role="alert">
                  {themeSaveError}
                </div>
              )}
              <button
                type="button"
                disabled={isSavingTheme}
                aria-pressed={theme === "dark"}
                className={`${styles.themeOptionBtn} ${
                  theme === "dark" ? styles.themeOptionActive : ""
                }`}
                onClick={() => handleSelectTheme("dark")}
              >
                <span className={`${styles.themePreview} ${styles.themePreviewDark}`} aria-hidden="true">
                  <span className={styles.themePreviewSidebar}>
                    <span />
                    <span />
                    <span />
                  </span>
                  <span className={styles.themePreviewContent}>
                    <span className={styles.themePreviewTopbar} />
                    <span className={styles.themePreviewLine} />
                    <span className={styles.themePreviewBubble} />
                  </span>
                </span>
                <span className={styles.themeOptionDetails}>
                  <span>
                    <strong>Dark</strong>
                    <small>Easy on the eyes in low light</small>
                  </span>
                  <span className={styles.themeOptionCheck} aria-hidden="true">
                    {theme === "dark" ? "✓" : ""}
                  </span>
                </span>
              </button>
              <button
                type="button"
                disabled={isSavingTheme}
                aria-pressed={theme === "light"}
                className={`${styles.themeOptionBtn} ${
                  theme === "light" ? styles.themeOptionActive : ""
                }`}
                onClick={() => handleSelectTheme("light")}
              >
                <span className={`${styles.themePreview} ${styles.themePreviewLight}`} aria-hidden="true">
                  <span className={styles.themePreviewSidebar}>
                    <span />
                    <span />
                    <span />
                  </span>
                  <span className={styles.themePreviewContent}>
                    <span className={styles.themePreviewTopbar} />
                    <span className={styles.themePreviewLine} />
                    <span className={styles.themePreviewBubble} />
                  </span>
                </span>
                <span className={styles.themeOptionDetails}>
                  <span>
                    <strong>Light</strong>
                    <small>Bright and clear</small>
                  </span>
                  <span className={styles.themeOptionCheck} aria-hidden="true">
                    {theme === "light" ? "✓" : ""}
                  </span>
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Group Info Modal */}
      {groupInfoOpen && activeChat?.isGroup && (
        <div
          className={styles.forwardOverlay}
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setGroupInfoOpen(false);
              setGroupMemberQuery("");
            }
          }}
        >
          <div className={styles.forwardModal}>
            <div className={styles.forwardHeader}>
              <div className={styles.groupInfoHeading}>
                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                  <span className={styles.groupHeaderSingleRow}>
                    {activeChat.name}
                  </span>
                  {!isBuiltInTeamChannel && activeChat?.groupId && (
                    <button
                      type="button"
                      className={styles.groupRemoveMemberBtn}
                      style={{
                        padding: "3px 8px",
                        fontSize: "11px",
                        lineHeight: "1.2",
                        minHeight: "unset",
                      }}
                      disabled={isUpdatingGroupMembers}
                      onClick={() =>
                        setPendingGroupMemberAction({
                          action: "leave",
                          groupName: activeChat.name,
                        })
                      }
                    >
                      Leave Group
                    </button>
                  )}
                </div>
                <span className={styles.groupHeaderSub}>
                  Admin:{" "}
                  {isBuiltInTeamChannel
                    ? "IT Team"
                    : activeChat.adminName || "Unknown"}
                  {isBuiltInTeamChannel && ` · ${groupMemberCount} members`}
                </span>
              </div>
              <CloseModalButton
                onClick={() => {
                  setGroupInfoOpen(false);
                  setGroupMemberQuery("");
                }}
              />
            </div>

            <div className={styles.forwardSearchWrap}>
              <div className={styles.searchInputBox}>
                <svg
                  className={styles.searchIcon}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-3.5-3.5" />
                </svg>
                <input
                  type="search"
                  placeholder="Search by name, emp code, or dept..."
                  value={groupMemberQuery}
                  onChange={(e) => setGroupMemberQuery(e.target.value)}
                  autoFocus
                />
              </div>
            </div>

            <div className={styles.groupParticipantsHeader}>
              <span>Participants ({groupMemberCount})</span>
              {canManageActiveGroup && (
                <button
                  type="button"
                  className={styles.groupManageBtn}
                  onClick={() => {
                    setGroupMemberActionError("");
                    setShowAddGroupMembers((open) => !open);
                    setGroupAddSelectedIds([]);
                    setGroupAddQuery("");
                  }}
                >
                  {showAddGroupMembers ? "Cancel adding" : "Add members"}
                </button>
              )}
            </div>
            {groupMemberActionError && (
              <div className={styles.sendErrorBanner} role="alert">
                {groupMemberActionError}
              </div>
            )}
            {showAddGroupMembers && canManageActiveGroup && (
              <div className={styles.groupAddMembersPanel}>
                <div className={styles.searchInputBox}>
                  <input
                    type="search"
                    placeholder="Search active users..."
                    value={groupAddQuery}
                    onChange={(event) => setGroupAddQuery(event.target.value)}
                    aria-label="Search active users to add"
                  />
                </div>
                <div className={styles.groupAddCandidates}>
                  {groupAddCandidateUsers.length === 0 ? (
                    <p className={styles.emptyList}>No active users to add</p>
                  ) : (
                    groupAddCandidateUsers.map((user) => (
                      <label key={user.empId} className={styles.forwardItem}>
                        <input
                          type="checkbox"
                          checked={groupAddSelectedIds.includes(user.empId)}
                          onChange={() =>
                            setGroupAddSelectedIds((selected) =>
                              selected.includes(user.empId)
                                ? selected.filter((id) => id !== user.empId)
                                : [...selected, user.empId]
                            )
                          }
                        />
                        <div className={styles.forwardItemInfo}>
                          <strong>{user.empName || user.empId}</strong>
                          <span>
                            {user.empId}
                            {user.dept ? ` · ${user.dept}` : ""}
                          </span>
                        </div>
                      </label>
                    ))
                  )}
                </div>
                <button
                  type="button"
                  className={styles.forwardSubmitBtn}
                  disabled={
                    isUpdatingGroupMembers || groupAddSelectedIds.length === 0
                  }
                  onClick={() =>
                    setPendingGroupMemberAction({
                      action: "add",
                      memberEmpIds: [...groupAddSelectedIds],
                    })
                  }
                >
                  {isUpdatingGroupMembers
                    ? "Adding..."
                    : `Add selected (${groupAddSelectedIds.length})`}
                </button>
              </div>
            )}
            <div className={styles.groupParticipantsList}>
              {groupParticipants.length === 0 ? (
                <p className={styles.emptyList}>No matching members</p>
              ) : (
                groupParticipants.map((member) => (
                  <div
                    key={member.empId}
                    className={styles.groupParticipantItem}
                  >
                    <div className={styles.groupParticipantDetails}>
                      <span>{member.empName || member.empId}</span>
                      <span className={styles.groupParticipantDept}>
                        {member.dept
                          ? `${member.dept} · ${member.empId}`
                          : member.empId}
                      </span>
                    </div>
                    {canManageActiveGroup &&
                      member.empId.toLowerCase() !==
                        activeChat.adminEmpId.toLowerCase() && (
                        <button
                          type="button"
                          className={styles.groupRemoveMemberBtn}
                          disabled={isUpdatingGroupMembers}
                          onClick={() =>
                            setPendingGroupMemberAction({
                              action: "remove",
                              memberEmpId: member.empId,
                              memberName: member.empName || member.empId,
                            })
                          }
                        >
                          Remove
                        </button>
                      )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {pendingGroupMemberAction && activeChat?.groupId && (
        <div
          className={styles.forwardOverlay}
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="group-member-confirm-title"
          onClick={(event) => {
            if (event.target === event.currentTarget && !isUpdatingGroupMembers) {
              setPendingGroupMemberAction(null);
            }
          }}
        >
          <div className={styles.forwardModal}>
            <div className={styles.forwardHeader}>
              <h3 id="group-member-confirm-title">
                {pendingGroupMemberAction.action === "leave"
                  ? "Leave Group"
                  : `Confirm ${
                      pendingGroupMemberAction.action === "add"
                        ? "addition"
                        : "removal"
                    }`}
              </h3>
              <CloseModalButton
                onClick={() => {
                  if (!isUpdatingGroupMembers) {
                    setPendingGroupMemberAction(null);
                  }
                }}
              />
            </div>
            <div className={styles.infoBody}>
              <p>
                {pendingGroupMemberAction.action === "leave"
                  ? `Are you sure you want to leave ${pendingGroupMemberAction.groupName}? This group chat will be deleted from your chat list.`
                  : pendingGroupMemberAction.action === "add"
                  ? `Add ${activeUsers
                      .filter((user) =>
                        pendingGroupMemberAction.memberEmpIds.includes(
                          user.empId
                        )
                      )
                      .map((user) => user.empName || user.empId)
                      .join(", ")} to ${activeChat.name}?`
                  : `Remove ${pendingGroupMemberAction.memberName} from ${activeChat.name}?`}
              </p>
            </div>
            <div className={styles.forwardFooter}>
              <button
                type="button"
                className={styles.groupManageBtn}
                disabled={isUpdatingGroupMembers}
                onClick={() => setPendingGroupMemberAction(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={styles.forwardSubmitBtn}
                disabled={isUpdatingGroupMembers}
                onClick={async () => {
                  const action = pendingGroupMemberAction;
                  if (!action) return;
                  setPendingGroupMemberAction(null);
                  if (action.action === "leave") {
                    await handleLeaveGroup();
                  } else if (action.action === "add") {
                    await handleAddGroupMembers();
                  } else {
                    await handleRemoveGroupMember(action.memberEmpId);
                  }
                }}
              >
                {isUpdatingGroupMembers ? "Updating..." : "OK"}
              </button>
            </div>
          </div>
        </div>
      )}

      {intercomOpen && (
        <div
          className={styles.forwardOverlay}
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIntercomOpen(false);
          }}
        >
          <div
            className={`${styles.forwardModal} ${styles.itTeamStatusModal}`}
            style={{ width: "min(380px, 92vw)", height: "auto", maxHeight: "360px" }}
          >
            <aside className={styles.itTeamStatusPanel}>
              <div className={styles.itTeamStatusHeader}>
                <h3>IT Intercom Numbers</h3>
                <CloseModalButton onClick={() => setIntercomOpen(false)} />
              </div>
              <div className={styles.itTeamStatusList}>
                {intercomError && (
                  <p className={styles.itTeamStatusMessage} role="alert">
                    {intercomError}
                  </p>
                )}
                {!intercomLoaded && intercomItems.length === 0 && (
                  <p className={styles.itTeamStatusMessage}>
                    Loading intercom numbers...
                  </p>
                )}
                {intercomLoaded &&
                  !intercomError &&
                  intercomItems.length === 0 && (
                    <p className={styles.itTeamStatusMessage}>
                      No intercom numbers found.
                    </p>
                  )}
                {intercomItems.map((item, idx) => (
                  <div
                    key={`${item.intercom}-${idx}`}
                    className={styles.itTeamStatusItem}
                    style={{
                      display: "flex",
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "10px",
                      padding: "8px 12px",
                    }}
                  >
                    <span className={styles.itTeamStatusName}>
                      {item.empName || "-"}
                    </span>
                    <span className={styles.itTeamStatusTask}>
                      Ext. {item.intercom || "-"}
                    </span>
                  </div>
                ))}
              </div>
            </aside>
          </div>
        </div>
      )}

      {showItTeamStatus && (
        <div
          className={styles.forwardOverlay}
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setTeamStatusOpen(false);
          }}
        >
          <div
            className={`${styles.forwardModal} ${styles.itTeamStatusModal}`}
          >
            <aside className={styles.itTeamStatusPanel}>
              <div className={styles.itTeamStatusHeader}>
                <h3>IT Team Status</h3>
                <CloseModalButton onClick={() => setTeamStatusOpen(false)} />
              </div>
              <div className={styles.itTeamStatusList}>
                {teamStatusError && (
                  <p className={styles.itTeamStatusMessage} role="alert">
                    {teamStatusError}
                  </p>
                )}
                {!teamStatusLoaded && teamStatusRows.length === 0 && (
                  <p className={styles.itTeamStatusMessage}>
                    Loading team status...
                  </p>
                )}
                {teamStatusLoaded &&
                  !teamStatusError &&
                  teamStatusRows.length === 0 && (
                    <p className={styles.itTeamStatusMessage}>
                      No IT team members found.
                    </p>
                  )}
                {teamStatusRows.map((row) => (
                  <div key={row.id} className={styles.itTeamStatusItem}>
                    <span className={styles.itTeamStatusName}>{row.name}</span>
                    <span className={styles.itTeamStatusTask}>
                      {row.status}
                    </span>
                  </div>
                ))}
              </div>
            </aside>
          </div>
        </div>
      )}

      {/* Delete Selected Messages Confirmation Modal */}
      {deleteSelectedConfirmOpen && activeChat && (
        <div className={styles.forwardOverlay} role="dialog" aria-modal="true">
          <div className={styles.forwardModal}>
            <div className={styles.forwardHeader}>
              <h3>Delete selected messages</h3>
              <CloseModalButton
                onClick={() => setDeleteSelectedConfirmOpen(false)}
              />
            </div>
            <div className={styles.confirmBody}>
              Delete <strong>{selectedMsgIds.length}</strong> selected{" "}
              {selectedMsgIds.length === 1 ? "message" : "messages"} for you?
            </div>
            <div className={styles.confirmActions}>
              <button
                type="button"
                className={styles.selectionCancelBtn}
                onClick={() => setDeleteSelectedConfirmOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={styles.selectionDeleteBtn}
                disabled={isSending}
                onClick={async () => {
                  setDeleteSelectedConfirmOpen(false);
                  await handleBulkDeleteSelected();
                }}
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear Chat Confirmation Modal */}
      {clearConfirmOpen && activeChat && (
        <div className={styles.forwardOverlay} role="dialog" aria-modal="true">
          <div className={styles.forwardModal}>
            <div className={styles.forwardHeader}>
              <h3>Clear chat</h3>
              <CloseModalButton onClick={() => setClearConfirmOpen(false)} />
            </div>
            <div className={styles.confirmBody}>
              Clear all messages in <strong>{activeChat.name}</strong>?
            </div>
            <div className={styles.confirmActions}>
              <button
                type="button"
                className={styles.selectionCancelBtn}
                onClick={() => setClearConfirmOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={styles.selectionDeleteBtn}
                onClick={handleClearChat}
                disabled={isSending}
              >
                {isSending ? "Clearing..." : "OK"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Message Modal */}
      {deleteMsg && (
        <div className={styles.forwardOverlay} role="dialog" aria-modal="true">
          <div className={styles.forwardModal}>
            <div className={styles.forwardHeader}>
              <h3>Delete message</h3>
              <CloseModalButton onClick={() => setDeleteMsg(null)} />
            </div>
            <div className={styles.deleteActions}>
              {deleteMsg.createdAtMs > 0 &&
                nowMs - deleteMsg.createdAtMs <= 24 * 60 * 60 * 1000 && (
                  <button
                    type="button"
                    className={styles.deleteOptionBtn}
                    onClick={() => handleDeleteMessage("everyone")}
                    disabled={isSending}
                  >
                    Delete for everyone
                  </button>
                )}
              <button
                type="button"
                className={styles.deleteOptionBtn}
                onClick={() => handleDeleteMessage("me")}
                disabled={isSending}
              >
                Delete for me
              </button>
              <button
                type="button"
                className={styles.deleteCancelBtn}
                onClick={() => setDeleteMsg(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
