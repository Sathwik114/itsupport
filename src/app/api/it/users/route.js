import { ensureChatMessagesTable } from "../../../../lib/chat-db";
import { prisma } from "../../../../lib/prisma";
import { getHrStatusesForEmpCodes } from "../../../../lib/serbia-db";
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

    if (
      !currentUser.isIt ||
      (currentUser.empLevel !== "1" && currentUser.empLevel !== "2")
    ) {
      return Response.json(
        { success: false, message: "Forbidden" },
        { status: 403 }
      );
    }

    await ensureChatMessagesTable();

    const rows = await prisma.$queryRaw`
      SELECT
        LTRIM(RTRIM(EmpID)) AS EmpID,
        LTRIM(RTRIM(ISNULL(Empname, ''))) AS Empname,
        LTRIM(RTRIM(ISNULL(Dept, ''))) AS Dept,
        LTRIM(RTRIM(ISNULL(Section, ''))) AS Section,
        LTRIM(RTRIM(ISNULL(EmpLevel, ''))) AS EmpLevel,
        LTRIM(RTRIM(ISNULL(LevUpdtBy, ''))) AS LevUpdtBy,
        UPPER(LTRIM(RTRIM(ISNULL(Active, 'Y')))) AS Active
      FROM dbo.ITSUserMast
      WHERE EmpID IS NOT NULL AND LTRIM(RTRIM(EmpID)) <> ''
      ORDER BY Empname ASC, EmpID ASC
    `;

    const empCodes = (Array.isArray(rows) ? rows : [])
      .map((row) => String(row.EmpID || "").trim())
      .filter(Boolean);

    let hrStatusMap = new Map();
    try {
      hrStatusMap = await getHrStatusesForEmpCodes(empCodes);
    } catch (hrError) {
      console.error("HR status lookup error:", hrError);
    }

    const users = (Array.isArray(rows) ? rows : []).map((row) => {
      const empId = String(row.EmpID || "").trim();
      return {
        empId,
        empName: String(row.Empname || "").trim() || empId,
        dept: String(row.Dept || "").trim(),
        section: String(row.Section || "").trim(),
        empLevel: String(row.EmpLevel || "").trim(),
        levUpdtBy: String(row.LevUpdtBy || "").trim(),
        hrStatus: hrStatusMap.get(empId.toLowerCase()) || "-",
        active: String(row.Active || "Y").trim().toUpperCase() === "Y" ? "Y" : "N",
      };
    });

    return Response.json({ success: true, users });
  } catch (error) {
    console.error("GET /api/it/users error:", error);
    return Response.json(
      { success: false, message: "Unable to load users" },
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

    if (!currentUser.isIt || currentUser.empLevel !== "1") {
      return Response.json(
        { success: false, message: "Forbidden" },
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

    const empId = String(body?.empId || "").trim();
    const hasActive = body?.active === "Y" || body?.active === "N";
    const hasEmpLevel = body?.empLevel !== undefined;
    const requestedLevel = String(body?.empLevel || "").trim();

    if (!empId) {
      return Response.json(
        { success: false, message: "Employee ID is required" },
        { status: 400 }
      );
    }

    if (!hasActive && !hasEmpLevel) {
      return Response.json(
        { success: false, message: "No fields to update" },
        { status: 400 }
      );
    }

    await ensureChatMessagesTable();

    if (hasActive) {
      const active = body.active === "N" ? "N" : "Y";
      await prisma.$executeRaw`
        UPDATE dbo.ITSUserMast
        SET Active = ${active}
        WHERE LOWER(LTRIM(RTRIM(EmpID))) = LOWER(${empId})
      `;
    }

    if (hasEmpLevel) {
      if (currentUser.empLevel !== "1") {
        return Response.json(
          { success: false, message: "Only level 1 users can update user levels" },
          { status: 403 }
        );
      }
      const targetRows = await prisma.$queryRaw`
        SELECT TOP 1 LTRIM(RTRIM(ISNULL(Dept, ''))) AS Dept
        FROM dbo.ITSUserMast
        WHERE LOWER(LTRIM(RTRIM(EmpID))) = LOWER(${empId})
      `;
      const targetDept = String(
        (Array.isArray(targetRows) ? targetRows[0]?.Dept : "") || ""
      )
        .trim()
        .toLowerCase();
      const targetIsIt =
        targetDept === "it" || targetDept.includes("information technology");

      if (!targetIsIt) {
        return Response.json(
          { success: false, message: "Only IT users can be assigned level 1 or 2" },
          { status: 400 }
        );
      }

      if (requestedLevel !== "1" && requestedLevel !== "2") {
        return Response.json(
          { success: false, message: "IT user level must be 1 or 2" },
          { status: 400 }
        );
      }

      await prisma.$executeRaw`
        UPDATE dbo.ITSUserMast
        SET
          EmpLevel = ${requestedLevel},
          LevUpdtBy = ${currentUser.empId}
        WHERE LOWER(LTRIM(RTRIM(EmpID))) = LOWER(${empId})
      `;
    }

    return Response.json({
      success: true,
      empId,
      ...(hasActive ? { active: body.active } : {}),
      ...(hasEmpLevel
        ? { empLevel: requestedLevel, levUpdtBy: currentUser.empId }
        : {}),
    });
  } catch (error) {
    console.error("PATCH /api/it/users error:", error);
    return Response.json(
      { success: false, message: "Unable to update user status" },
      { status: 500 }
    );
  }
}

