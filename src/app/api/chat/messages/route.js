import zlib from "node:zlib";
import { jwtVerify } from "jose";
import { cookies } from "next/headers";
import { getJwtSecret } from "../../../../lib/auth";
import { asSystemLocalDate } from "../../../../lib/local-time";
import { decryptMessage, encryptMessage } from "../../../../lib/chat-crypto";
import {
  buildConversationKey,
  ensureChatMessagesTable,
  isUserCurrentlyOnline,
  setUserPresence,
} from "../../../../lib/chat-db";
import { prisma } from "../../../../lib/prisma";

const MAX_FILE_BYTES = 50 * 1024 * 1024; // 50 MB

function isItDept(dept) {
  const normalized = String(dept || "").trim().toLowerCase();
  return (
    normalized === "information technology" ||
    normalized === "it" ||
    normalized.includes("information technology")
  );
}

function formatMessageTime(dateValue) {
  if (!dateValue) return "";
  const date = asSystemLocalDate(dateValue);
  if (!date) return "";
  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDateTime(dateValue) {
  if (!dateValue) return "";
  const date = asSystemLocalDate(dateValue);
  if (!date) return "";
  return date.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export async function getAuthenticatedChatUser() {
  const token = (await cookies()).get("auth_token")?.value;
  if (!token) return null;

  let username;
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    username = String(payload.username || "").trim();
  } catch {
    return null;
  }

  const normalizedEmpId = username.split("@")[0].split("\\").pop().trim();
  if (!normalizedEmpId) return null;

  const rows = await prisma.$queryRaw`
    SELECT TOP 1
      LTRIM(RTRIM(EmpID)) AS EmpID,
      LTRIM(RTRIM(ISNULL(Empname, ''))) AS Empname,
      LTRIM(RTRIM(ISNULL(Dept, ''))) AS Dept,
      LTRIM(RTRIM(ISNULL(EmpLevel, ''))) AS EmpLevel,
      UPPER(LTRIM(RTRIM(ISNULL(Active, 'Y')))) AS Active
    FROM ITSUserMast
    WHERE LTRIM(RTRIM(EmpID)) = ${normalizedEmpId}
  `;

  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row || String(row.Active || "Y").trim().toUpperCase() !== "Y") return null;

  return {
    empId: String(row.EmpID || normalizedEmpId).trim(),
    empName: String(row.Empname || "").trim() || normalizedEmpId,
    dept: String(row.Dept || "").trim(),
    empLevel: String(row.EmpLevel || "").trim(),
    isIt: isItDept(row.Dept),
  };
}

async function isCustomGroupMember(empId, groupKey) {
  if (!/^group-\d+$/.test(groupKey)) return false;
  const groupId = Number(groupKey.slice(6));
  const rows = await prisma.$queryRaw`
    SELECT TOP 1 GroupId
    FROM dbo.ITSChatGroupMembers
    WHERE GroupId = ${groupId}
      AND LOWER(LTRIM(RTRIM(EmpID))) = LOWER(${empId})
  `;
  return Array.isArray(rows) && rows.length > 0;
}

async function canAccessDirectTarget(currentUser, targetEmpId) {
  if (currentUser.isIt) return true;
  const rows = await prisma.$queryRaw`
    SELECT TOP 1 LTRIM(RTRIM(ISNULL(Dept, ''))) AS Dept
    FROM ITSUserMast
    WHERE LTRIM(RTRIM(EmpID)) = ${targetEmpId}
  `;
  const row = Array.isArray(rows) ? rows[0] : null;
  return Boolean(row && isItDept(row.Dept));
}

function getTickStatus(deliveredAt, seenAt) {
  if (seenAt) return "seen";
  if (deliveredAt) return "delivered";
  return "sent";
}

function isLegacyGroupMembershipUpdate(text, senderEmpId, group) {
  if (
    !group ||
    String(senderEmpId || "").trim().toLowerCase() !==
      String(group.CreatedByEmpID || "").trim().toLowerCase()
  ) {
    return false;
  }

  const adminName = String(group.AdminName || group.CreatedByEmpID || "").trim();
  const groupName = String(group.Name || "").trim();
  return ["added", "removed"].some((action) => {
    const preposition = action === "added" ? "to" : "from";
    const prefix = `${adminName} ${action} `;
    const suffix = ` ${preposition} ${groupName}.`;
    return (
      text.startsWith(prefix) &&
      text.endsWith(suffix) &&
      text.slice(prefix.length, -suffix.length).trim().length > 0
    );
  });
}

export async function GET(request) {
  try {
    const currentUser = await getAuthenticatedChatUser();
    if (!currentUser) {
      return Response.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    await ensureChatMessagesTable();
    await setUserPresence(currentUser.empId, true);

    const { searchParams } = new URL(request.url);
    const summary = searchParams.get("summary") === "true";

    if (summary) {
      const dmPattern = `%:${currentUser.empId.toLowerCase()}:%`;
      const dmPrefix = `dm:${currentUser.empId.toLowerCase()}:%`;
      const dmSuffix = `dm:%:${currentUser.empId.toLowerCase()}`;

      const rows = await prisma.$queryRaw`
        WITH Visible AS (
          SELECT
            ConversationKey,
            SenderEmpID,
            EncryptedMessage,
            FileName,
            DeletedForEveryone,
            DeletedByName,
            DeliveredAt,
            SeenAt,
            CreatedAt,
            Id
          FROM dbo.ITSChatMessages
          WHERE (
            ConversationKey IN ('channel-it-help-desk', 'channel-gti-members', 'channel-it-personal')
            OR ConversationKey IN (
              SELECT 'group-' + CAST(GroupId AS NVARCHAR(20))
              FROM dbo.ITSChatGroupMembers
              WHERE LOWER(LTRIM(RTRIM(EmpID))) = LOWER(${currentUser.empId})
            )
            OR ConversationKey LIKE ${dmPrefix}
            OR ConversationKey LIKE ${dmSuffix}
            OR ConversationKey LIKE ${dmPattern}
          )
            AND NOT (
              DeletedForSender = 1
              AND LOWER(LTRIM(RTRIM(SenderEmpID))) = LOWER(${currentUser.empId})
            )
            AND NOT EXISTS (
              SELECT 1
              FROM dbo.ITSChatUserHidden H
              WHERE H.MessageId = dbo.ITSChatMessages.Id
                AND LOWER(LTRIM(RTRIM(H.EmpID))) = LOWER(${currentUser.empId})
            )
        ),
        Ranked AS (
          SELECT
            ConversationKey,
            SenderEmpID,
            EncryptedMessage,
            FileName,
            DeletedForEveryone,
            DeletedByName,
            DeliveredAt,
            SeenAt,
            CreatedAt,
            ROW_NUMBER() OVER (
              PARTITION BY ConversationKey
              ORDER BY CreatedAt DESC, Id DESC
            ) AS rn,
            SUM(
              CASE
                WHEN LOWER(LTRIM(RTRIM(SenderEmpID))) <> LOWER(${currentUser.empId})
                 AND SeenAt IS NULL
                 AND DeletedForEveryone = 0
                THEN 1
                ELSE 0
              END
            ) OVER (PARTITION BY ConversationKey) AS UnreadCount
          FROM Visible
        )
        SELECT
          ConversationKey,
          SenderEmpID,
          EncryptedMessage,
          FileName,
          DeletedForEveryone,
          DeletedByName,
          DeliveredAt,
          SeenAt,
          CreatedAt,
          UnreadCount
        FROM Ranked
        WHERE rn = 1
      `;

      const previews = {};
      if (Array.isArray(rows)) {
        for (const row of rows) {
          const convKey = String(row.ConversationKey || "");
          if (convKey === "channel-it-personal" && !currentUser.isIt) {
            continue;
          }

          let uiId = convKey;
          if (convKey.startsWith("dm:")) {
            const parts = convKey.split(":");
            const me = currentUser.empId.toLowerCase();
            const other = parts[1] === me ? parts[2] : parts[1];
            if (!other) continue;
            uiId = `user-${other}`;
          }

          const isDeletedForEveryone = Boolean(row.DeletedForEveryone);
          const decrypted = isDeletedForEveryone
            ? ""
            : decryptMessage(row.EncryptedMessage);
          const previewText = isDeletedForEveryone
            ? `Deleted by ${String(row.DeletedByName || "sender")}`
            : decrypted || (row.FileName ? `File: ${row.FileName}` : "");
          const fromMe =
            String(row.SenderEmpID || "").trim().toLowerCase() ===
            currentUser.empId.toLowerCase();

          previews[uiId] = {
            messageId: String(row.Id),
            text: previewText,
            time: formatMessageTime(row.CreatedAt),
            createdAtMs: row.CreatedAt ? asSystemLocalDate(row.CreatedAt).getTime() : 0,
            fromMe,
            status: fromMe ? getTickStatus(row.DeliveredAt, row.SeenAt) : null,
            unreadCount: Number(row.UnreadCount || 0),
          };
        }
      }

      return Response.json({ success: true, previews });
    }

    const conversationId = searchParams.get("conversationId")?.trim() || "";
    const target = buildConversationKey(currentUser.empId, conversationId);
    if (!target) {
      return Response.json(
        { success: false, message: "Invalid conversation" },
        { status: 400 }
      );
    }

    if (target.key === "channel-it-personal" && !currentUser.isIt) {
      return Response.json(
        { success: false, message: "Forbidden" },
        { status: 403 }
      );
    }

    if (target.key.startsWith("group-")) {
      const isMember = await isCustomGroupMember(currentUser.empId, target.key);
      if (!isMember) {
        return Response.json(
          { success: false, message: "Forbidden" },
          { status: 403 }
        );
      }
    }

    if (!target.isGroup) {
      const allowed = await canAccessDirectTarget(
        currentUser,
        target.receiverEmpId
      );
      if (!allowed) {
        return Response.json(
          { success: false, message: "Forbidden" },
          { status: 403 }
        );
      }
    }

    let group = null;
    if (target.key.startsWith("group-")) {
      const groupRows = await prisma.$queryRaw`
        SELECT TOP 1
          G.Name,
          G.CreatedByEmpID,
          COALESCE(NULLIF(LTRIM(RTRIM(U.Empname)), ''), G.CreatedByEmpID) AS AdminName
        FROM dbo.ITSChatGroups G
        LEFT JOIN ITSUserMast U
          ON LTRIM(RTRIM(U.EmpID)) = G.CreatedByEmpID
        WHERE G.Id = ${Number(target.key.slice(6))}
      `;
      group = Array.isArray(groupRows) ? groupRows[0] || null : null;
    }

    const rawLimit = Number(searchParams.get("limit"));
    const limit =
      Number.isFinite(rawLimit) && rawLimit > 0
        ? Math.min(Math.floor(rawLimit), 100)
        : 50;
    const rawBeforeId = Number(searchParams.get("beforeId"));
    const beforeId =
      Number.isFinite(rawBeforeId) && rawBeforeId > 0
        ? Math.floor(rawBeforeId)
        : null;

    if (!beforeId) {
      await prisma.$executeRaw`
        UPDATE dbo.ITSChatMessages
        SET
          DeliveredAt = COALESCE(DeliveredAt, SYSDATETIME()),
          SeenAt = SYSDATETIME()
        WHERE ConversationKey = ${target.key}
          AND LOWER(LTRIM(RTRIM(SenderEmpID))) <> LOWER(${currentUser.empId})
          AND SeenAt IS NULL
      `;
    }

    const fetchCount = limit + 1;
    const rows = beforeId
      ? await prisma.$queryRaw`
          SELECT TOP (${fetchCount})
            M.Id,
            M.SenderEmpID,
            COALESCE(NULLIF(LTRIM(RTRIM(U.Empname)), ''), M.SenderEmpID) AS SenderName,
            M.EncryptedMessage,
            M.FileName,
            M.FileType,
            M.IsForwarded,
            M.IsGroupMembershipUpdate,
            M.EditedAt,
            M.DeletedForEveryone,
            M.DeletedByName,
            M.DeliveredAt,
            M.SeenAt,
            M.CreatedAt
          FROM dbo.ITSChatMessages M
          LEFT JOIN ITSUserMast U
            ON LTRIM(RTRIM(U.EmpID)) = M.SenderEmpID
          WHERE M.ConversationKey = ${target.key}
            AND M.Id < ${beforeId}
            AND NOT (
              M.DeletedForSender = 1
              AND LOWER(LTRIM(RTRIM(M.SenderEmpID))) = LOWER(${currentUser.empId})
            )
            AND NOT EXISTS (
              SELECT 1
              FROM dbo.ITSChatUserHidden H
              WHERE H.MessageId = M.Id
                AND LOWER(LTRIM(RTRIM(H.EmpID))) = LOWER(${currentUser.empId})
            )
          ORDER BY M.Id DESC
        `
      : await prisma.$queryRaw`
          SELECT TOP (${fetchCount})
            M.Id,
            M.SenderEmpID,
            COALESCE(NULLIF(LTRIM(RTRIM(U.Empname)), ''), M.SenderEmpID) AS SenderName,
            M.EncryptedMessage,
            M.FileName,
            M.FileType,
            M.IsForwarded,
            M.IsGroupMembershipUpdate,
            M.EditedAt,
            M.DeletedForEveryone,
            M.DeletedByName,
            M.DeliveredAt,
            M.SeenAt,
            M.CreatedAt
          FROM dbo.ITSChatMessages M
          LEFT JOIN ITSUserMast U
            ON LTRIM(RTRIM(U.EmpID)) = M.SenderEmpID
          WHERE M.ConversationKey = ${target.key}
            AND NOT (
              M.DeletedForSender = 1
              AND LOWER(LTRIM(RTRIM(M.SenderEmpID))) = LOWER(${currentUser.empId})
            )
            AND NOT EXISTS (
              SELECT 1
              FROM dbo.ITSChatUserHidden H
              WHERE H.MessageId = M.Id
                AND LOWER(LTRIM(RTRIM(H.EmpID))) = LOWER(${currentUser.empId})
            )
          ORDER BY M.Id DESC
        `;

    const rawRows = Array.isArray(rows) ? rows : [];
    const hasMore = rawRows.length > limit;
    const pageRows = (hasMore ? rawRows.slice(0, limit) : rawRows).reverse();

    const messages = pageRows.map((row) => {
      const fromMe =
        String(row.SenderEmpID || "").trim().toLowerCase() ===
        currentUser.empId.toLowerCase();
      const isDeletedForEveryone = Boolean(row.DeletedForEveryone);
      const text = isDeletedForEveryone ? "" : decryptMessage(row.EncryptedMessage);

      return {
        id: String(row.Id),
        sender: String(row.SenderName || row.SenderEmpID || ""),
        fromMe,
        isForwarded: !isDeletedForEveryone && Boolean(row.IsForwarded),
        isGroupMembershipUpdate:
          Boolean(row.IsGroupMembershipUpdate) ||
          isLegacyGroupMembershipUpdate(text, row.SenderEmpID, group),
        isEdited: !isDeletedForEveryone && Boolean(row.EditedAt),
        isDeletedForEveryone,
        deletedByName: isDeletedForEveryone
          ? String(row.DeletedByName || row.SenderName || "")
          : "",
        text,
        file:
          !isDeletedForEveryone && row.FileName
            ? {
                id: String(row.Id),
                name: String(row.FileName),
                type: String(row.FileType || "application/octet-stream"),
              }
            : null,
        status: fromMe ? getTickStatus(row.DeliveredAt, row.SeenAt) : null,
        sentAt: formatDateTime(row.CreatedAt),
        deliveredAt: formatDateTime(row.DeliveredAt),
        seenAt: formatDateTime(row.SeenAt),
        time: formatMessageTime(row.CreatedAt),
        createdAtMs: row.CreatedAt ? asSystemLocalDate(row.CreatedAt).getTime() : 0,
      };
    });

    return Response.json({ success: true, messages, hasMore });
  } catch (error) {
    console.error("GET /api/chat/messages error:", error);
    return Response.json(
      { success: false, message: "Unable to load messages" },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  try {
    const currentUser = await getAuthenticatedChatUser();
    if (!currentUser) {
      return Response.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    let conversationId = "";
    let text = "";
    let isForwarded = false;
    let isGroupMembershipUpdate = false;
    let sourceMessageId = null;
    let uploadedFile = null;

    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      conversationId = String(formData.get("conversationId") || "").trim();
      text = String(formData.get("text") || "").trim();
      isForwarded = formData.get("isForwarded") === "true";
      const rawSourceId = Number(formData.get("sourceMessageId"));
      if (Number.isInteger(rawSourceId) && rawSourceId > 0) {
        sourceMessageId = rawSourceId;
      }
      const maybeFile = formData.get("file");
      if (maybeFile && typeof maybeFile === "object" && "arrayBuffer" in maybeFile && maybeFile.size > 0) {
        uploadedFile = maybeFile;
      }
    } else {
      let body;
      try {
        body = await request.json();
      } catch {
        return Response.json(
          { success: false, message: "Invalid request" },
          { status: 400 }
        );
      }
      conversationId = String(body?.conversationId || "").trim();
      text = String(body?.text || "").trim();
      isForwarded = Boolean(body?.isForwarded);
      isGroupMembershipUpdate = Boolean(body?.isGroupMembershipUpdate);
      const rawSourceId = Number(body?.sourceMessageId);
      if (Number.isInteger(rawSourceId) && rawSourceId > 0) {
        sourceMessageId = rawSourceId;
      }
    }

    if (!conversationId || (!text && !uploadedFile && !sourceMessageId)) {
      return Response.json(
        { success: false, message: "Message or file is required" },
        { status: 400 }
      );
    }

    if (uploadedFile && uploadedFile.size > MAX_FILE_BYTES) {
      return Response.json(
        { success: false, message: "File size must be less than 50 MB" },
        { status: 413 }
      );
    }

    const target = buildConversationKey(currentUser.empId, conversationId);
    if (!target) {
      return Response.json(
        { success: false, message: "Invalid conversation" },
        { status: 400 }
      );
    }

    if (target.key === "channel-gti-members" && !currentUser.isIt) {
      return Response.json(
        {
          success: false,
          message:
            "Only Information Technology members can send messages in GTI members",
        },
        { status: 403 }
      );
    }

    if (target.key === "channel-it-personal" && !currentUser.isIt) {
      return Response.json(
        { success: false, message: "Forbidden" },
        { status: 403 }
      );
    }

    if (target.key.startsWith("group-")) {
      const isMember = await isCustomGroupMember(currentUser.empId, target.key);
      if (!isMember) {
        return Response.json(
          { success: false, message: "Forbidden" },
          { status: 403 }
        );
      }
    }

    if (isGroupMembershipUpdate) {
      if (!target.key.startsWith("group-") || !target.isGroup) {
        return Response.json(
          { success: false, message: "Membership updates are only allowed in custom groups" },
          { status: 400 }
        );
      }

      const groupId = Number(target.key.slice(6));
      const groupRows = await prisma.$queryRaw`
        SELECT TOP 1 CreatedByEmpID
        FROM dbo.ITSChatGroups
        WHERE Id = ${groupId}
      `;
      const group = Array.isArray(groupRows) ? groupRows[0] : null;
      if (
        !group ||
        String(group.CreatedByEmpID || "").trim().toLowerCase() !==
          currentUser.empId.toLowerCase()
      ) {
        return Response.json(
          { success: false, message: "Only the group admin can post membership updates" },
          { status: 403 }
        );
      }
    }

    if (!target.isGroup) {
      const allowed = await canAccessDirectTarget(
        currentUser,
        target.receiverEmpId
      );
      if (!allowed) {
        return Response.json(
          { success: false, message: "Forbidden" },
          { status: 403 }
        );
      }
    }

    await ensureChatMessagesTable();
    await setUserPresence(currentUser.empId, true);

    let isDelivered = false;
    if (!target.isGroup && target.receiverEmpId) {
      isDelivered = await isUserCurrentlyOnline(target.receiverEmpId);
    } else {
      const onlineOthers = await prisma.$queryRaw`
        SELECT TOP 1 EmpID
        FROM dbo.ITSUserMast
        WHERE LOWER(LTRIM(RTRIM(EmpID))) <> LOWER(${currentUser.empId})
          AND IsOnline = 1
          AND LastSeenAt >= DATEADD(SECOND, -30, SYSDATETIME())
      `;
      isDelivered = Array.isArray(onlineOthers) && onlineOthers.length > 0;
    }

    const { encryptedMessage, messageHash } = encryptMessage(text);
    const senderEmpId = currentUser.empId.slice(0, 20);
    const receiverEmpId = target.receiverEmpId
      ? target.receiverEmpId.slice(0, 20)
      : null;

    let inserted;
    let fileName = null;
    let fileType = null;
    let compressedBuffer = null;

    if (uploadedFile) {
      const rawBuffer = Buffer.from(await uploadedFile.arrayBuffer());
      compressedBuffer = zlib.gzipSync(rawBuffer, {
        level: zlib.constants.Z_BEST_COMPRESSION,
      });
      fileName = String(uploadedFile.name || "attachment").slice(0, 255);
      fileType = String(
        uploadedFile.type || "application/octet-stream"
      ).slice(0, 120);
    } else if (sourceMessageId) {
      const sourceRows = await prisma.$queryRaw`
        SELECT TOP 1 ConversationKey, FileName, FileType, FileData, DeletedForEveryone
        FROM dbo.ITSChatMessages
        WHERE Id = ${sourceMessageId}
      `;
      const src = Array.isArray(sourceRows) ? sourceRows[0] : null;
      if (src && !src.DeletedForEveryone && src.FileData && src.FileName) {
        const srcConv = String(src.ConversationKey || "");
        const canReadSrc =
          srcConv !== "channel-it-personal" || currentUser.isIt;
        const isDmParticipant =
          !srcConv.startsWith("dm:") ||
          srcConv.split(":").includes(currentUser.empId.toLowerCase());

        if (canReadSrc && isDmParticipant) {
          fileName = String(src.FileName).slice(0, 255);
          fileType = String(src.FileType || "application/octet-stream").slice(
            0,
            120
          );
          compressedBuffer = Buffer.isBuffer(src.FileData)
            ? src.FileData
            : Buffer.from(src.FileData);
        }
      }
    }

    const isForwardedFlag = isForwarded ? 1 : 0;

    if (compressedBuffer && fileName) {
      inserted = isDelivered
        ? await prisma.$queryRaw`
            INSERT INTO dbo.ITSChatMessages (
              ConversationKey,
              SenderEmpID,
              ReceiverEmpID,
              EncryptedMessage,
              MessageHash,
              FileName,
              FileType,
              FileData,
              IsForwarded,
              DeliveredAt
            )
            OUTPUT INSERTED.Id, INSERTED.CreatedAt
            VALUES (
              ${target.key},
              ${senderEmpId},
              ${receiverEmpId},
              ${encryptedMessage},
              ${messageHash},
              ${fileName},
              ${fileType},
              ${compressedBuffer},
              ${isForwardedFlag},
              SYSDATETIME()
            )
          `
        : await prisma.$queryRaw`
            INSERT INTO dbo.ITSChatMessages (
              ConversationKey,
              SenderEmpID,
              ReceiverEmpID,
              EncryptedMessage,
              MessageHash,
              FileName,
              FileType,
              FileData,
              IsForwarded,
              DeliveredAt
            )
            OUTPUT INSERTED.Id, INSERTED.CreatedAt
            VALUES (
              ${target.key},
              ${senderEmpId},
              ${receiverEmpId},
              ${encryptedMessage},
              ${messageHash},
              ${fileName},
              ${fileType},
              ${compressedBuffer},
              ${isForwardedFlag},
              NULL
            )
          `;
    } else {
      inserted = isDelivered
        ? await prisma.$queryRaw`
            INSERT INTO dbo.ITSChatMessages (
              ConversationKey,
              SenderEmpID,
              ReceiverEmpID,
              EncryptedMessage,
              MessageHash,
              FileName,
              FileType,
              FileData,
              IsForwarded,
              IsGroupMembershipUpdate,
              DeliveredAt
            )
            OUTPUT INSERTED.Id, INSERTED.CreatedAt
            VALUES (
              ${target.key},
              ${senderEmpId},
              ${receiverEmpId},
              ${encryptedMessage},
              ${messageHash},
              NULL,
              NULL,
              CAST(NULL AS VARBINARY(MAX)),
              ${isForwardedFlag},
              ${isGroupMembershipUpdate ? 1 : 0},
              SYSDATETIME()
            )
          `
        : await prisma.$queryRaw`
            INSERT INTO dbo.ITSChatMessages (
              ConversationKey,
              SenderEmpID,
              ReceiverEmpID,
              EncryptedMessage,
              MessageHash,
              FileName,
              FileType,
              FileData,
              IsForwarded,
              IsGroupMembershipUpdate,
              DeliveredAt
            )
            OUTPUT INSERTED.Id, INSERTED.CreatedAt
            VALUES (
              ${target.key},
              ${senderEmpId},
              ${receiverEmpId},
              ${encryptedMessage},
              ${messageHash},
              NULL,
              NULL,
              CAST(NULL AS VARBINARY(MAX)),
              ${isForwardedFlag},
              ${isGroupMembershipUpdate ? 1 : 0},
              NULL
            )
          `;
    }

    const row = Array.isArray(inserted) ? inserted[0] : null;
    const messageId = row?.Id ? String(row.Id) : `${Date.now()}`;

    const message = {
      id: messageId,
      sender: currentUser.empName,
      fromMe: true,
      isForwarded,
      isGroupMembershipUpdate,
      isEdited: false,
      isDeletedForEveryone: false,
      deletedByName: "",
      text,
      file: fileName
        ? {
            id: messageId,
            name: fileName,
            type: fileType || "application/octet-stream",
          }
        : null,
      status: isDelivered ? "delivered" : "sent",
      sentAt: row?.CreatedAt ? formatDateTime(row.CreatedAt) : new Date().toLocaleString(),
      deliveredAt: isDelivered
        ? row?.CreatedAt ? formatDateTime(row.CreatedAt) : new Date().toLocaleString()
        : "",
      seenAt: "",
      time: row?.CreatedAt ? formatMessageTime(row.CreatedAt) : new Date().toLocaleTimeString(),
      createdAtMs: row?.CreatedAt ? asSystemLocalDate(row.CreatedAt).getTime() : Date.now(),
    };

    // Push direct messages to every authenticated desktop session for the receiver.
    // The established API response and database write remain unchanged.
    if (!target.isGroup && target.receiverEmpId) {
      try {
        globalThis.__publishChatMessage?.(target.receiverEmpId, {
          type: "chat.message",
          messageId,
          conversationId: `user-${senderEmpId}`,
          senderName: currentUser.empName,
          body: text || (fileName ? `Attachment: ${fileName}` : "You have a new message"),
        });
      } catch (pushError) {
        console.error("Unable to publish chat notification:", pushError);
      }
    }

    return Response.json({ success: true, message }, { status: 201 });
  } catch (error) {
    console.error("POST /api/chat/messages error:", error);
    return Response.json(
      { success: false, message: "Unable to send message" },
      { status: 500 }
    );
  }
}

export async function PATCH(request) {
  try {
    const currentUser = await getAuthenticatedChatUser();
    if (!currentUser) {
      return Response.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return Response.json(
        { success: false, message: "Invalid request" },
        { status: 400 }
      );
    }

    const messageId = Number(body?.messageId);
    const text = String(body?.text || "").trim();
    if (!Number.isInteger(messageId) || messageId <= 0 || !text) {
      return Response.json(
        { success: false, message: "Valid message ID and text are required" },
        { status: 400 }
      );
    }

    await ensureChatMessagesTable();

    const existing = await prisma.$queryRaw`
      SELECT TOP 1 Id, SenderEmpID, DeletedForEveryone, CreatedAt
      FROM dbo.ITSChatMessages
      WHERE Id = ${messageId}
    `;

    const row = Array.isArray(existing) ? existing[0] : null;
    if (!row) {
      return Response.json(
        { success: false, message: "Message not found" },
        { status: 404 }
      );
    }

    if (
      String(row.SenderEmpID || "").trim().toLowerCase() !==
      currentUser.empId.toLowerCase()
    ) {
      return Response.json(
        { success: false, message: "You can only edit your own messages" },
        { status: 403 }
      );
    }

    if (row.DeletedForEveryone) {
      return Response.json(
        { success: false, message: "Deleted messages cannot be edited" },
        { status: 400 }
      );
    }

    const createdAtMs = row.CreatedAt ? asSystemLocalDate(row.CreatedAt).getTime() : 0;
    if (Date.now() - createdAtMs > 15 * 60 * 1000) {
      return Response.json(
        {
          success: false,
          message: "Messages can only be edited within 15 minutes of sending",
        },
        { status: 400 }
      );
    }

    const { encryptedMessage, messageHash } = encryptMessage(text);

    await prisma.$executeRaw`
      UPDATE dbo.ITSChatMessages
      SET
        EncryptedMessage = ${encryptedMessage},
        MessageHash = ${messageHash},
        EditedAt = SYSDATETIME()
      WHERE Id = ${messageId}
    `;

    return Response.json({
      success: true,
      messageId: String(messageId),
      text,
      isEdited: true,
    });
  } catch (error) {
    console.error("PATCH /api/chat/messages error:", error);
    return Response.json(
      { success: false, message: "Unable to edit message" },
      { status: 500 }
    );
  }
}

async function cleanupDeletedDirectMessages() {
  await prisma.$executeRawUnsafe(`
    DECLARE @FullyDeleted TABLE (Id INT);

    INSERT INTO @FullyDeleted (Id)
    SELECT M.Id
    FROM dbo.ITSChatMessages M
    WHERE M.ReceiverEmpID IS NOT NULL
      AND LTRIM(RTRIM(M.ReceiverEmpID)) <> ''
      AND (
        M.DeletedForSender = 1
        OR EXISTS (
          SELECT 1
          FROM dbo.ITSChatUserHidden H1
          WHERE H1.MessageId = M.Id
            AND LOWER(LTRIM(RTRIM(H1.EmpID))) = LOWER(LTRIM(RTRIM(M.SenderEmpID)))
        )
      )
      AND EXISTS (
        SELECT 1
        FROM dbo.ITSChatUserHidden H2
        WHERE H2.MessageId = M.Id
          AND LOWER(LTRIM(RTRIM(H2.EmpID))) = LOWER(LTRIM(RTRIM(M.ReceiverEmpID)))
      );

    DELETE FROM dbo.ITSChatUserHidden
    WHERE MessageId IN (SELECT Id FROM @FullyDeleted);

    DELETE FROM dbo.ITSChatMessages
    WHERE Id IN (SELECT Id FROM @FullyDeleted);
  `);
}

export async function DELETE(request) {
  try {
    const currentUser = await getAuthenticatedChatUser();
    if (!currentUser) {
      return Response.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return Response.json(
        { success: false, message: "Invalid request" },
        { status: 400 }
      );
    }

    await ensureChatMessagesTable();

    const mode = String(body?.mode || "me");
    const empId = currentUser.empId.slice(0, 20);

    if (mode === "clear") {
      const conversationId = String(body?.conversationId || "").trim();
      const target = buildConversationKey(currentUser.empId, conversationId);
      if (!target) {
        return Response.json(
          { success: false, message: "Invalid conversation" },
          { status: 400 }
        );
      }

      await prisma.$executeRaw`
        INSERT INTO dbo.ITSChatUserHidden (EmpID, MessageId)
        SELECT ${empId}, M.Id
        FROM dbo.ITSChatMessages M
        WHERE M.ConversationKey = ${target.key}
          AND NOT EXISTS (
            SELECT 1
            FROM dbo.ITSChatUserHidden H
            WHERE H.MessageId = M.Id
              AND LOWER(LTRIM(RTRIM(H.EmpID))) = LOWER(${empId})
          )
      `;

      await cleanupDeletedDirectMessages();

      return Response.json({
        success: true,
        mode: "clear",
        conversationId,
      });
    }

    if (mode === "bulk") {
      const rawIds = Array.isArray(body?.messageIds) ? body.messageIds : [];
      const ids = rawIds
        .map((val) => Number(val))
        .filter((num) => Number.isInteger(num) && num > 0);

      if (ids.length === 0) {
        return Response.json(
          { success: false, message: "Select at least one message" },
          { status: 400 }
        );
      }

      for (const id of ids) {
        await prisma.$executeRaw`
          INSERT INTO dbo.ITSChatUserHidden (EmpID, MessageId)
          SELECT ${empId}, M.Id
          FROM dbo.ITSChatMessages M
          WHERE M.Id = ${id}
            AND NOT EXISTS (
              SELECT 1
              FROM dbo.ITSChatUserHidden H
              WHERE H.MessageId = M.Id
                AND LOWER(LTRIM(RTRIM(H.EmpID))) = LOWER(${empId})
            )
        `;
      }

      await cleanupDeletedDirectMessages();

      return Response.json({
        success: true,
        mode: "bulk",
        deletedIds: ids.map(String),
      });
    }

    const messageId = Number(body?.messageId);
    const deleteMode = mode === "everyone" ? "everyone" : "me";
    if (!Number.isInteger(messageId) || messageId <= 0) {
      return Response.json(
        { success: false, message: "Valid message ID is required" },
        { status: 400 }
      );
    }

    const existing = await prisma.$queryRaw`
      SELECT TOP 1 Id, SenderEmpID, CreatedAt
      FROM dbo.ITSChatMessages
      WHERE Id = ${messageId}
    `;

    const row = Array.isArray(existing) ? existing[0] : null;
    if (!row) {
      return Response.json(
        { success: false, message: "Message not found" },
        { status: 404 }
      );
    }

    if (
      String(row.SenderEmpID || "").trim().toLowerCase() !==
      currentUser.empId.toLowerCase()
    ) {
      return Response.json(
        { success: false, message: "You can only delete your own messages" },
        { status: 403 }
      );
    }

    if (deleteMode === "everyone") {
      const createdAtMs = row.CreatedAt ? asSystemLocalDate(row.CreatedAt).getTime() : 0;
      if (Date.now() - createdAtMs > 24 * 60 * 60 * 1000) {
        return Response.json(
          {
            success: false,
            message:
              "Delete for everyone is only available within 1 day of sending",
          },
          { status: 400 }
        );
      }

      const deletedByName = currentUser.empName.slice(0, 100);
      await prisma.$executeRaw`
        UPDATE dbo.ITSChatMessages
        SET
          DeletedForEveryone = 1,
          DeletedByName = ${deletedByName},
          FileName = NULL,
          FileType = NULL,
          FileData = CAST(NULL AS VARBINARY(MAX))
        WHERE Id = ${messageId}
      `;

      return Response.json({
        success: true,
        mode: "everyone",
        messageId: String(messageId),
        deletedByName,
      });
    }

    await prisma.$executeRaw`
      UPDATE dbo.ITSChatMessages
      SET DeletedForSender = 1
      WHERE Id = ${messageId}
    `;

    await cleanupDeletedDirectMessages();

    return Response.json({
      success: true,
      mode: "me",
      messageId: String(messageId),
    });
  } catch (error) {
    console.error("DELETE /api/chat/messages error:", error);
    return Response.json(
      { success: false, message: "Unable to delete message" },
      { status: 500 }
    );
  }
}
