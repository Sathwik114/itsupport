import zlib from "node:zlib";
import { ensureChatMessagesTable } from "../../../../../lib/chat-db";
import { prisma } from "../../../../../lib/prisma";
import { getAuthenticatedChatUser } from "../../messages/route";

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
        { success: false, message: "Invalid file ID" },
        { status: 400 }
      );
    }

    await ensureChatMessagesTable();

    const rows = await prisma.$queryRaw`
      SELECT TOP 1 ConversationKey, FileName, FileType, FileData
      FROM dbo.ITSChatMessages
      WHERE Id = ${messageId}
    `;

    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row || !row.FileData || !row.FileName) {
      return Response.json(
        { success: false, message: "File not found" },
        { status: 404 }
      );
    }

    const convKey = String(row.ConversationKey || "");
    if (convKey === "channel-it-personal" && !currentUser.isIt) {
      return Response.json(
        { success: false, message: "Forbidden" },
        { status: 403 }
      );
    }

    if (convKey.startsWith("dm:")) {
      const parts = convKey.split(":");
      const me = currentUser.empId.toLowerCase();
      if (parts[1] !== me && parts[2] !== me) {
        return Response.json(
          { success: false, message: "Forbidden" },
          { status: 403 }
        );
      }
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
    console.error("GET /api/chat/files/[id] error:", error);
    return Response.json(
      { success: false, message: "Unable to download file" },
      { status: 500 }
    );
  }
}
