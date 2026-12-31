import zlib from "node:zlib";
import { decryptMessage, encryptMessage } from "../../../../lib/chat-crypto";
import { ensureHelpdeskTables } from "../../../../lib/helpdesk-db";
import { asSystemLocalDate } from "../../../../lib/local-time";
import { prisma } from "../../../../lib/prisma";
import { getAuthenticatedChatUser } from "../../chat/messages/route";

const MAX_FILE_BYTES = 50 * 1024 * 1024; // 50 MB

function formatTime(dateValue) {
  if (!dateValue) return "";
  const date = asSystemLocalDate(dateValue);
  if (!date) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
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

    const { searchParams } = new URL(request.url);
    const requestId = Number(searchParams.get("requestId"));
    if (!Number.isInteger(requestId) || requestId <= 0) {
      return Response.json(
        { success: false, message: "Valid requestId is required" },
        { status: 400 }
      );
    }

    await ensureHelpdeskTables();

    const reqRows = await prisma.$queryRaw`
      SELECT TOP 1 Id, RequesterEmpID, TookOverByEmpID, Status
      FROM dbo.ITSHelpdeskRequests
      WHERE Id = ${requestId}
    `;
    const helpReq = Array.isArray(reqRows) ? reqRows[0] : null;
    if (!helpReq) {
      return Response.json(
        { success: false, message: "Request not found" },
        { status: 404 }
      );
    }

    const isRequester =
      String(helpReq.RequesterEmpID || "").trim().toLowerCase() ===
      currentUser.empId.toLowerCase();
    const isAssignee =
      String(helpReq.TookOverByEmpID || "").trim().toLowerCase() ===
      currentUser.empId.toLowerCase();

    if (!currentUser.isIt && !isRequester) {
      return Response.json(
        { success: false, message: "Forbidden" },
        { status: 403 }
      );
    }

    if (isRequester) {
      await prisma.$executeRaw`
        UPDATE dbo.ITSTaskChatMessages
        SET IsReadByRequester = 1
        WHERE RequestId = ${requestId}
          AND LOWER(LTRIM(RTRIM(SenderEmpID))) <> LOWER(${currentUser.empId})
          AND IsReadByRequester = 0
      `;
    }

    if (isAssignee) {
      await prisma.$executeRaw`
        UPDATE dbo.ITSTaskChatMessages
        SET IsReadByAssignee = 1
        WHERE RequestId = ${requestId}
          AND LOWER(LTRIM(RTRIM(SenderEmpID))) <> LOWER(${currentUser.empId})
          AND IsReadByAssignee = 0
      `;
    }

    const rows = await prisma.$queryRaw`
      SELECT
        T.Id,
        T.SenderEmpID,
        COALESCE(NULLIF(LTRIM(RTRIM(U.Empname)), ''), T.SenderEmpID) AS SenderName,
        T.EncryptedMessage,
        T.FileName,
        T.FileType,
        T.IsReadByRequester,
        T.IsReadByAssignee,
        T.CreatedAt
      FROM dbo.ITSTaskChatMessages T
      LEFT JOIN ITSUserMast U
        ON LTRIM(RTRIM(U.EmpID)) = T.SenderEmpID
      WHERE T.RequestId = ${requestId}
      ORDER BY T.CreatedAt ASC, T.Id ASC
    `;

    const requesterLower = String(helpReq.RequesterEmpID || "")
      .trim()
      .toLowerCase();

    const messages = (Array.isArray(rows) ? rows : []).map((row) => {
      const senderLower = String(row.SenderEmpID || "").trim().toLowerCase();
      const isFromRequester = senderLower === requesterLower;
      const isSeen = isFromRequester
        ? Boolean(row.IsReadByAssignee)
        : Boolean(row.IsReadByRequester);
      const fromMe = isRequester ? isFromRequester : !isFromRequester;

      return {
        id: String(row.Id),
        sender: String(row.SenderName || row.SenderEmpID || ""),
        fromMe,
        text: decryptMessage(row.EncryptedMessage),
        file: row.FileName
          ? {
              id: String(row.Id),
              name: String(row.FileName),
              type: String(row.FileType || "application/octet-stream"),
              url: `/api/helpdesk/task-chat/${row.Id}/file`,
            }
          : null,
        time: formatTime(row.CreatedAt),
        createdAtMs: row.CreatedAt ? asSystemLocalDate(row.CreatedAt).getTime() : 0,
        isSeen,
      };
    });

    return Response.json({ success: true, messages });
  } catch (error) {
    console.error("GET /api/helpdesk/task-chat error:", error);
    return Response.json(
      { success: false, message: "Unable to load task chat" },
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

    const contentType = request.headers.get("content-type") || "";
    let requestId = 0;
    let text = "";
    let uploadedFile = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      requestId = Number(formData.get("requestId"));
      text = String(formData.get("text") || "").trim();
      const maybeFile = formData.get("file");
      if (maybeFile && typeof maybeFile !== "string" && maybeFile.size > 0) {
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
      requestId = Number(body?.requestId);
      text = String(body?.text || "").trim();
    }

    if (!Number.isInteger(requestId) || requestId <= 0 || (!text && !uploadedFile)) {
      return Response.json(
        { success: false, message: "Valid requestId and message or file are required" },
        { status: 400 }
      );
    }

    if (uploadedFile && uploadedFile.size > MAX_FILE_BYTES) {
      return Response.json(
        { success: false, message: "File size must be 50 MB or less" },
        { status: 400 }
      );
    }

    await ensureHelpdeskTables();

    const reqRows = await prisma.$queryRaw`
      SELECT TOP 1 Id, RequesterEmpID, TookOverByEmpID, Status
      FROM dbo.ITSHelpdeskRequests
      WHERE Id = ${requestId}
    `;
    const helpReq = Array.isArray(reqRows) ? reqRows[0] : null;
    if (!helpReq) {
      return Response.json(
        { success: false, message: "Request not found" },
        { status: 404 }
      );
    }

    if (helpReq.Status === "completed") {
      return Response.json(
        { success: false, message: "Completed task chats are read-only" },
        { status: 400 }
      );
    }

    const isRequester =
      String(helpReq.RequesterEmpID || "").trim().toLowerCase() ===
      currentUser.empId.toLowerCase();
    const isAssignee =
      String(helpReq.TookOverByEmpID || "").trim().toLowerCase() ===
      currentUser.empId.toLowerCase();

    if (!isRequester && !isAssignee) {
      return Response.json(
        {
          success: false,
          message:
            "Only the requester or the IT engineer handling this task can send messages",
        },
        { status: 403 }
      );
    }

    let fileName = null;
    let fileType = null;
    let compressedFile = null;

    if (uploadedFile) {
      fileName = String(uploadedFile.name || "attachment").slice(0, 255);
      fileType = String(uploadedFile.type || "application/octet-stream").slice(
        0,
        120
      );
      const rawBuffer = Buffer.from(await uploadedFile.arrayBuffer());
      compressedFile = zlib.gzipSync(rawBuffer);
    }

    const { encryptedMessage, messageHash } = encryptMessage(text);
    const senderEmpId = currentUser.empId.slice(0, 20);
    const readByReq = isRequester ? 1 : 0;
    const readByAssg = isAssignee ? 1 : 0;

    const inserted = compressedFile
      ? await prisma.$queryRaw`
          INSERT INTO dbo.ITSTaskChatMessages (
            RequestId,
            SenderEmpID,
            EncryptedMessage,
            MessageHash,
            FileName,
            FileType,
            FileData,
            IsReadByRequester,
            IsReadByAssignee
          )
          OUTPUT INSERTED.Id, INSERTED.CreatedAt
          VALUES (
            ${requestId},
            ${senderEmpId},
            ${encryptedMessage},
            ${messageHash},
            ${fileName},
            ${fileType},
            ${compressedFile},
            ${readByReq},
            ${readByAssg}
          )
        `
      : await prisma.$queryRaw`
          INSERT INTO dbo.ITSTaskChatMessages (
            RequestId,
            SenderEmpID,
            EncryptedMessage,
            MessageHash,
            FileName,
            FileType,
            FileData,
            IsReadByRequester,
            IsReadByAssignee
          )
          OUTPUT INSERTED.Id, INSERTED.CreatedAt
          VALUES (
            ${requestId},
            ${senderEmpId},
            ${encryptedMessage},
            ${messageHash},
            NULL,
            NULL,
            NULL,
            ${readByReq},
            ${readByAssg}
          )
        `;

    const row = Array.isArray(inserted) ? inserted[0] : null;
    const insertedId = row?.Id ? String(row.Id) : `${Date.now()}`;

    return Response.json(
      {
        success: true,
        message: {
          id: insertedId,
          sender: currentUser.empName,
          fromMe: true,
          text,
          file: fileName
            ? {
                id: insertedId,
                name: fileName,
                type: fileType || "application/octet-stream",
                url: `/api/helpdesk/task-chat/${insertedId}/file`,
              }
            : null,
          time: row?.CreatedAt
            ? formatTime(row.CreatedAt)
            : new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          createdAtMs: row?.CreatedAt
            ? asSystemLocalDate(row.CreatedAt).getTime()
            : Date.now(),
          isSeen: false,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/helpdesk/task-chat error:", error);
    return Response.json(
      { success: false, message: "Unable to send task chat message" },
      { status: 500 }
    );
  }
}
