import zlib from "node:zlib";
import { ensureHelpdeskTables } from "../../../../lib/helpdesk-db";
import { asSystemLocalDate, asSystemLocalIso } from "../../../../lib/local-time";
import { prisma } from "../../../../lib/prisma";
import { getAuthenticatedChatUser } from "../../chat/messages/route";

const MAX_FILE_BYTES = 50 * 1024 * 1024; // 50 MB

function formatDateTime(dateValue) {
  if (!dateValue) return "";
  const date = asSystemLocalDate(dateValue);
  if (!date) return "";
  return date.toLocaleString();
}

export async function GET() {
  try {
    const currentUser = await getAuthenticatedChatUser();
    if (!currentUser) {
      return Response.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    await ensureHelpdeskTables();

    const rows = currentUser.isIt
      ? await prisma.$queryRaw`
          SELECT
            R.Id,
            R.RequesterEmpID,
            COALESCE(NULLIF(LTRIM(RTRIM(U1.Empname)), ''), R.RequesterEmpID) AS RequesterName,
            LTRIM(RTRIM(ISNULL(U1.Dept, ''))) AS RequesterDept,
            LTRIM(RTRIM(ISNULL(U1.Section, ''))) AS RequesterSection,
            R.Description,
            R.FileName,
            R.FileType,
            R.Status,
            R.TookOverByEmpID,
            COALESCE(NULLIF(LTRIM(RTRIM(U2.Empname)), ''), R.TookOverByEmpID) AS TookOverByName,
            R.TookOverAt,
            R.CompletedByEmpID,
            COALESCE(NULLIF(LTRIM(RTRIM(U3.Empname)), ''), R.CompletedByEmpID) AS CompletedByName,
            R.CompletedAt,
            R.CreatedAt,
            (
              SELECT COUNT(*)
              FROM dbo.ITSTaskChatMessages T
              WHERE T.RequestId = R.Id
                AND LOWER(LTRIM(RTRIM(T.SenderEmpID))) <> LOWER(${currentUser.empId})
                AND (
                  (LOWER(LTRIM(RTRIM(R.RequesterEmpID))) = LOWER(${currentUser.empId}) AND T.IsReadByRequester = 0)
                  OR (LOWER(LTRIM(RTRIM(ISNULL(R.TookOverByEmpID, '')))) = LOWER(${currentUser.empId}) AND T.IsReadByAssignee = 0)
                )
            ) AS UnreadChatCount
          FROM dbo.ITSHelpdeskRequests R
          LEFT JOIN ITSUserMast U1 ON LTRIM(RTRIM(U1.EmpID)) = R.RequesterEmpID
          LEFT JOIN ITSUserMast U2 ON LTRIM(RTRIM(U2.EmpID)) = R.TookOverByEmpID
          LEFT JOIN ITSUserMast U3 ON LTRIM(RTRIM(U3.EmpID)) = R.CompletedByEmpID
          ORDER BY R.Id DESC
        `
      : await prisma.$queryRaw`
          SELECT
            R.Id,
            R.RequesterEmpID,
            COALESCE(NULLIF(LTRIM(RTRIM(U1.Empname)), ''), R.RequesterEmpID) AS RequesterName,
            LTRIM(RTRIM(ISNULL(U1.Dept, ''))) AS RequesterDept,
            LTRIM(RTRIM(ISNULL(U1.Section, ''))) AS RequesterSection,
            R.Description,
            R.FileName,
            R.FileType,
            R.Status,
            R.TookOverByEmpID,
            COALESCE(NULLIF(LTRIM(RTRIM(U2.Empname)), ''), R.TookOverByEmpID) AS TookOverByName,
            R.TookOverAt,
            R.CompletedByEmpID,
            COALESCE(NULLIF(LTRIM(RTRIM(U3.Empname)), ''), R.CompletedByEmpID) AS CompletedByName,
            R.CompletedAt,
            R.CreatedAt,
            (
              SELECT COUNT(*)
              FROM dbo.ITSTaskChatMessages T
              WHERE T.RequestId = R.Id
                AND LOWER(LTRIM(RTRIM(T.SenderEmpID))) <> LOWER(${currentUser.empId})
                AND T.IsReadByRequester = 0
            ) AS UnreadChatCount
          FROM dbo.ITSHelpdeskRequests R
          LEFT JOIN ITSUserMast U1 ON LTRIM(RTRIM(U1.EmpID)) = R.RequesterEmpID
          LEFT JOIN ITSUserMast U2 ON LTRIM(RTRIM(U2.EmpID)) = R.TookOverByEmpID
          LEFT JOIN ITSUserMast U3 ON LTRIM(RTRIM(U3.EmpID)) = R.CompletedByEmpID
          WHERE LOWER(LTRIM(RTRIM(R.RequesterEmpID))) = LOWER(${currentUser.empId})
          ORDER BY R.Id DESC
        `;

    const requests = (Array.isArray(rows) ? rows : []).map((row) => ({
      id: Number(row.Id),
      requesterEmpId: String(row.RequesterEmpID || "").trim(),
      requesterName: String(row.RequesterName || row.RequesterEmpID || "").trim(),
      requesterDept: String(row.RequesterDept || "").trim(),
      requesterSection: String(row.RequesterSection || "").trim(),
      description: String(row.Description || ""),
      file: row.FileName
        ? {
            id: String(row.Id),
            name: String(row.FileName),
            type: String(row.FileType || "application/octet-stream"),
          }
        : null,
      status: String(row.Status || "pending"),
      tookOverByEmpId: row.TookOverByEmpID
        ? String(row.TookOverByEmpID).trim()
        : null,
      tookOverByName: row.TookOverByName
        ? String(row.TookOverByName).trim()
        : null,
      tookOverAt: formatDateTime(row.TookOverAt),
      completedByEmpId: row.CompletedByEmpID
        ? String(row.CompletedByEmpID).trim()
        : null,
      completedByName: row.CompletedByName
        ? String(row.CompletedByName).trim()
        : null,
      completedAt: formatDateTime(row.CompletedAt),
      createdAt: formatDateTime(row.CreatedAt),
      createdAtIso: row.CreatedAt ? asSystemLocalIso(row.CreatedAt) : "",
      unreadChatCount: Number(row.UnreadChatCount || 0),
    }));

    return Response.json({ success: true, requests });
  } catch (error) {
    console.error("GET /api/helpdesk/requests error:", error);
    return Response.json(
      { success: false, message: "Unable to load helpdesk requests" },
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

    let description = "";
    let uploadedFile = null;

    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      description = String(formData.get("description") || "").trim();
      const maybeFile = formData.get("file");
      if (
        maybeFile &&
        typeof maybeFile === "object" &&
        "arrayBuffer" in maybeFile &&
        maybeFile.size > 0
      ) {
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
      description = String(body?.description || "").trim();
    }

    if (!description && !uploadedFile) {
      return Response.json(
        { success: false, message: "Please describe your issue or attach a file" },
        { status: 400 }
      );
    }

    if (uploadedFile && uploadedFile.size > MAX_FILE_BYTES) {
      return Response.json(
        { success: false, message: "File size must be less than 50 MB" },
        { status: 413 }
      );
    }

    await ensureHelpdeskTables();

    const requesterEmpId = currentUser.empId.slice(0, 20);
    let inserted;
    let fileName = null;
    let fileType = null;

    if (uploadedFile) {
      const rawBuffer = Buffer.from(await uploadedFile.arrayBuffer());
      const compressedBuffer = zlib.gzipSync(rawBuffer, {
        level: zlib.constants.Z_BEST_COMPRESSION,
      });
      fileName = String(uploadedFile.name || "attachment").slice(0, 255);
      fileType = String(uploadedFile.type || "application/octet-stream").slice(
        0,
        120
      );

      inserted = await prisma.$queryRaw`
        INSERT INTO dbo.ITSHelpdeskRequests (
          RequesterEmpID,
          Description,
          FileName,
          FileType,
          FileData,
          Status
        )
        OUTPUT INSERTED.Id, INSERTED.CreatedAt
        VALUES (
          ${requesterEmpId},
          ${description || "Attached file"},
          ${fileName},
          ${fileType},
          ${compressedBuffer},
          'pending'
        )
      `;
    } else {
      inserted = await prisma.$queryRaw`
        INSERT INTO dbo.ITSHelpdeskRequests (
          RequesterEmpID,
          Description,
          FileName,
          FileType,
          FileData,
          Status
        )
        OUTPUT INSERTED.Id, INSERTED.CreatedAt
        VALUES (
          ${requesterEmpId},
          ${description},
          NULL,
          NULL,
          CAST(NULL AS VARBINARY(MAX)),
          'pending'
        )
      `;
    }

    const row = Array.isArray(inserted) ? inserted[0] : null;
    const id = Number(row?.Id || 0);

    return Response.json(
      {
        success: true,
        request: {
          id,
          requesterEmpId,
          requesterName: currentUser.empName,
          requesterDept: currentUser.dept || "",
          requesterSection: currentUser.section || "",
          description: description || "Attached file",
          file: fileName
            ? {
                id: String(id),
                name: fileName,
                type: fileType || "application/octet-stream",
              }
            : null,
          status: "pending",
          tookOverByEmpId: null,
          tookOverByName: null,
          completedByEmpId: null,
          completedByName: null,
          createdAt: formatDateTime(row?.CreatedAt || new Date()),
          createdAtIso: row?.CreatedAt
            ? asSystemLocalIso(row.CreatedAt)
            : new Date().toISOString(),
          unreadChatCount: 0,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/helpdesk/requests error:", error);
    return Response.json(
      { success: false, message: "Unable to raise helpdesk request" },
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

    if (!currentUser.isIt) {
      return Response.json(
        {
          success: false,
          message: "Only Information Technology members can update request status",
        },
        { status: 403 }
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
    const action = body?.action;
    if (
      !Number.isInteger(requestId) ||
      requestId <= 0 ||
      (action !== "take_over" && action !== "complete")
    ) {
      return Response.json(
        { success: false, message: "Valid requestId and action are required" },
        { status: 400 }
      );
    }

    await ensureHelpdeskTables();

    const rows = await prisma.$queryRaw`
      SELECT TOP 1 Id, Status, TookOverByEmpID
      FROM dbo.ITSHelpdeskRequests
      WHERE Id = ${requestId}
    `;
    const existing = Array.isArray(rows) ? rows[0] : null;
    if (!existing) {
      return Response.json(
        { success: false, message: "Request not found" },
        { status: 404 }
      );
    }

    const empId = currentUser.empId.slice(0, 20);

    if (action === "take_over") {
      if (existing.Status !== "pending") {
        return Response.json(
          { success: false, message: "This request has already been taken over" },
          { status: 409 }
        );
      }

      await prisma.$executeRaw`
        UPDATE dbo.ITSHelpdeskRequests
        SET
          Status = 'took_over',
          TookOverByEmpID = ${empId},
          TookOverAt = SYSDATETIME()
        WHERE Id = ${requestId} AND Status = 'pending'
      `;

      return Response.json({
        success: true,
        requestId,
        status: "took_over",
        tookOverByEmpId: empId,
        tookOverByName: currentUser.empName,
      });
    }

    if (existing.Status !== "took_over") {
      return Response.json(
        { success: false, message: "Only took-over requests can be completed" },
        { status: 400 }
      );
    }

    await prisma.$executeRaw`
      UPDATE dbo.ITSHelpdeskRequests
      SET
        Status = 'completed',
        CompletedByEmpID = ${empId},
        CompletedAt = SYSDATETIME()
      WHERE Id = ${requestId}
    `;

    return Response.json({
      success: true,
      requestId,
      status: "completed",
      completedByEmpId: empId,
      completedByName: currentUser.empName,
    });
  } catch (error) {
    console.error("PATCH /api/helpdesk/requests error:", error);
    return Response.json(
      { success: false, message: "Unable to update helpdesk request" },
      { status: 500 }
    );
  }
}
