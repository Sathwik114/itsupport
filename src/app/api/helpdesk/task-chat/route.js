import { decryptMessage, encryptMessage } from "../../../../lib/chat-crypto";
import { ensureHelpdeskTables } from "../../../../lib/helpdesk-db";
import { asSystemLocalDate } from "../../../../lib/local-time";
import { prisma } from "../../../../lib/prisma";
import { getAuthenticatedChatUser } from "../../chat/messages/route";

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
        T.CreatedAt
      FROM dbo.ITSTaskChatMessages T
      LEFT JOIN ITSUserMast U
        ON LTRIM(RTRIM(U.EmpID)) = T.SenderEmpID
      WHERE T.RequestId = ${requestId}
      ORDER BY T.CreatedAt ASC, T.Id ASC
    `;

    const messages = (Array.isArray(rows) ? rows : []).map((row) => ({
      id: String(row.Id),
      sender: String(row.SenderName || row.SenderEmpID || ""),
      fromMe:
        String(row.SenderEmpID || "").trim().toLowerCase() ===
        currentUser.empId.toLowerCase(),
      text: decryptMessage(row.EncryptedMessage),
      time: formatTime(row.CreatedAt),
    }));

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

    let body;
    try {
      body = await request.json();
    } catch {
      return Response.json(
        { success: false, message: "Invalid request" },
        { status: 400 }
      );
    }

    const requestId = Number(body?.requestId);
    const text = String(body?.text || "").trim();
    if (!Number.isInteger(requestId) || requestId <= 0 || !text) {
      return Response.json(
        { success: false, message: "Valid requestId and message are required" },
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

    const { encryptedMessage, messageHash } = encryptMessage(text);
    const senderEmpId = currentUser.empId.slice(0, 20);
    const readByReq = isRequester ? 1 : 0;
    const readByAssg = isAssignee ? 1 : 0;

    const inserted = await prisma.$queryRaw`
      INSERT INTO dbo.ITSTaskChatMessages (
        RequestId,
        SenderEmpID,
        EncryptedMessage,
        MessageHash,
        IsReadByRequester,
        IsReadByAssignee
      )
      OUTPUT INSERTED.Id, INSERTED.CreatedAt
      VALUES (
        ${requestId},
        ${senderEmpId},
        ${encryptedMessage},
        ${messageHash},
        ${readByReq},
        ${readByAssg}
      )
    `;

    const row = Array.isArray(inserted) ? inserted[0] : null;

    return Response.json(
      {
        success: true,
        message: {
          id: row?.Id ? String(row.Id) : `${Date.now()}`,
          sender: currentUser.empName,
          fromMe: true,
          text,
          time: row?.CreatedAt
            ? formatTime(row.CreatedAt)
            : new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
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
