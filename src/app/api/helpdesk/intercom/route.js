import { prisma } from "../../../../lib/prisma";
import { getAuthenticatedChatUser } from "../../chat/messages/route";

export async function GET() {
  try {
    const currentUser = await getAuthenticatedChatUser();
    if (!currentUser) {
      return Response.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const rows = await prisma.$queryRaw`
      SELECT
        LTRIM(RTRIM(ISNULL(EmpName, ''))) AS EmpName,
        Intercom
      FROM dbo.Intercom_Detl
      ORDER BY Intercom ASC, EmpName ASC
    `;

    const items = (Array.isArray(rows) ? rows : []).map((row) => ({
      empName: String(row.EmpName || "").trim(),
      intercom: row.Intercom !== null && row.Intercom !== undefined ? String(row.Intercom).trim() : "",
    }));

    return Response.json({ success: true, items });
  } catch (error) {
    if (
      error?.digest === "HANGING_PROMISE_REJECTION" ||
      error?.digest === "NEXT_PRERENDER_INTERRUPTED"
    ) {
      throw error;
    }
    console.error("GET /api/helpdesk/intercom error:", error);
    return Response.json(
      { success: false, message: "Unable to load intercom details" },
      { status: 500 }
    );
  }
}
