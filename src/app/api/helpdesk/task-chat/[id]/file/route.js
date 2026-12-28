import zlib from "node:zlib";
import { ensureHelpdeskTables } from "../../../../../../lib/helpdesk-db";
import { prisma } from "../../../../../../lib/prisma";
import { getAuthenticatedChatUser } from "../../../../chat/messages/route";

export async function GET(request, context) {
  try {
    const currentUser = await getAuthenticatedChatUser();
    if (!currentUser) {
      return Response.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const params = await context.params;
    const messageId = Number(params?.id);
    if (!Number.isInteger(messageId) || messageId <= 0) {
      return Response.json(
        { success: false, message: "Invalid message ID" },
        { status: 400 }
      );
    }

    await ensureHelpdeskTables();

    const rows = await prisma.$queryRaw`
      SELECT TOP 1
        T.FileName,
        T.FileType,
        T.FileData,
        R.RequesterEmpID
      FROM dbo.ITSTaskChatMessages T
      INNER JOIN dbo.ITSHelpdeskRequests R
        ON R.Id = T.RequestId
      WHERE T.Id = ${messageId}
    `;

    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row || !row.FileData || !row.FileName) {
      return Response.json(
        { success: false, message: "File not found" },
        { status: 404 }
      );
    }

    const isOwner =
      String(row.RequesterEmpID || "").trim().toLowerCase() ===
      currentUser.empId.toLowerCase();

    if (!currentUser.isIt && !isOwner) {
      return Response.json(
        { success: false, message: "Forbidden" },
        { status: 403 }
      );
    }

    const compressed = Buffer.isBuffer(row.FileData)
      ? row.FileData
      : Buffer.from(row.FileData);
    const decompressed = zlib.gunzipSync(compressed);
    const safeName = String(row.FileName).replace(/["\r\n]/g, "_");

    const { searchParams } = new URL(request.url);
    const forceDownload = searchParams.get("download") === "true";
    const disposition = forceDownload ? "attachment" : "inline";

    return new Response(decompressed, {
      status: 200,
      headers: {
        "Content-Type": row.FileType || "application/octet-stream",
        "Content-Disposition": `${disposition}; filename="${safeName}"`,
      },
    });
  } catch (error) {
    console.error("GET /api/helpdesk/task-chat/[id]/file error:", error);
    return Response.json(
      { success: false, message: "Unable to open file" },
      { status: 500 }
    );
  }
}
