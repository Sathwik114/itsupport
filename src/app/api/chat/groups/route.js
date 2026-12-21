import { ensureChatMessagesTable } from "../../../../lib/chat-db";
import { prisma } from "../../../../lib/prisma";
import { getAuthenticatedChatUser } from "../messages/route";

export async function GET() {
  try {
    const currentUser = await getAuthenticatedChatUser();
    if (!currentUser) {
      return Response.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    await ensureChatMessagesTable();

    const groupRows = await prisma.$queryRaw`
      SELECT
        G.Id,
        G.Name,
        G.CreatedByEmpID,
        COALESCE(NULLIF(LTRIM(RTRIM(U.Empname)), ''), G.CreatedByEmpID) AS AdminName
      FROM dbo.ITSChatGroups G
      LEFT JOIN ITSUserMast U ON LTRIM(RTRIM(U.EmpID)) = G.CreatedByEmpID
      WHERE EXISTS (
        SELECT 1
        FROM dbo.ITSChatGroupMembers M
        WHERE M.GroupId = G.Id
          AND LOWER(LTRIM(RTRIM(M.EmpID))) = LOWER(${currentUser.empId})
      )
      ORDER BY G.Id DESC
    `;

    const memberRows = await prisma.$queryRaw`
      SELECT
        M.GroupId,
        LTRIM(RTRIM(M.EmpID)) AS EmpID,
        COALESCE(NULLIF(LTRIM(RTRIM(U.Empname)), ''), M.EmpID) AS Empname,
        LTRIM(RTRIM(ISNULL(U.Dept, ''))) AS Dept
      FROM dbo.ITSChatGroupMembers M
      LEFT JOIN ITSUserMast U ON LTRIM(RTRIM(U.EmpID)) = M.EmpID
      WHERE M.GroupId IN (
        SELECT GroupId
        FROM dbo.ITSChatGroupMembers
        WHERE LOWER(LTRIM(RTRIM(EmpID))) = LOWER(${currentUser.empId})
      )
        AND UPPER(LTRIM(RTRIM(ISNULL(U.Active, 'Y')))) = 'Y'
      ORDER BY Empname ASC
    `;

    const activeUserRows = await prisma.$queryRaw`
      SELECT
        LTRIM(RTRIM(EmpID)) AS EmpID,
        COALESCE(NULLIF(LTRIM(RTRIM(Empname)), ''), LTRIM(RTRIM(EmpID))) AS Empname,
        LTRIM(RTRIM(ISNULL(Dept, ''))) AS Dept,
        LTRIM(RTRIM(ISNULL(Section, ''))) AS Section
      FROM dbo.ITSUserMast
      WHERE EmpID IS NOT NULL
        AND LTRIM(RTRIM(EmpID)) <> ''
        AND UPPER(LTRIM(RTRIM(ISNULL(Active, 'Y')))) = 'Y'
      ORDER BY Empname ASC, EmpID ASC
    `;

    const membersByGroup = {};
    if (Array.isArray(memberRows)) {
      for (const m of memberRows) {
        const gid = Number(m.GroupId);
        if (!membersByGroup[gid]) membersByGroup[gid] = [];
        membersByGroup[gid].push({
          empId: String(m.EmpID || "").trim(),
          empName: String(m.Empname || "").trim(),
          dept: String(m.Dept || "").trim(),
        });
      }
    }

    const groups = (Array.isArray(groupRows) ? groupRows : []).map((g) => {
      const id = Number(g.Id);
      return {
        id: `group-${id}`,
        groupId: id,
        name: String(g.Name || "").trim(),
        adminEmpId: String(g.CreatedByEmpID || "").trim(),
        adminName: String(g.AdminName || g.CreatedByEmpID || "").trim(),
        members: membersByGroup[id] || [],
      };
    });

    const activeUsers = (Array.isArray(activeUserRows) ? activeUserRows : []).map(
      (row) => ({
        empId: String(row.EmpID || "").trim(),
        empName: String(row.Empname || row.EmpID || "").trim(),
        dept: String(row.Dept || "").trim(),
        section: String(row.Section || "").trim(),
      })
    );

    return Response.json({ success: true, groups, activeUsers });
  } catch (error) {
    console.error("GET /api/chat/groups error:", error);
    return Response.json(
      { success: false, message: "Unable to load groups" },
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

    const groupId = Number(body?.groupId);
    const action = body?.action;
    if (!Number.isInteger(groupId) || groupId <= 0) {
      return Response.json(
        { success: false, message: "Valid groupId is required" },
        { status: 400 }
      );
    }
    if (action !== "add" && action !== "remove" && action !== "leave") {
      return Response.json(
        { success: false, message: "Valid member action is required" },
        { status: 400 }
      );
    }

    await ensureChatMessagesTable();
    const groupRows = await prisma.$queryRaw`
      SELECT TOP 1 CreatedByEmpID
      FROM dbo.ITSChatGroups
      WHERE Id = ${groupId}
    `;
    const group = Array.isArray(groupRows) ? groupRows[0] : null;
    if (!group) {
      return Response.json(
        { success: false, message: "Group not found" },
        { status: 404 }
      );
    }
    if (action === "leave") {
      await prisma.$executeRaw`
        DELETE FROM dbo.ITSChatGroupMembers
        WHERE GroupId = ${groupId}
          AND LOWER(LTRIM(RTRIM(EmpID))) = LOWER(${currentUser.empId})
      `;
      return Response.json({ success: true });
    }

    if (
      String(group.CreatedByEmpID || "").trim().toLowerCase() !==
      currentUser.empId.toLowerCase()
    ) {
      return Response.json(
        { success: false, message: "Only the group admin can manage members" },
        { status: 403 }
      );
    }

    if (action === "add") {
      const rawIds = Array.isArray(body?.memberEmpIds) ? body.memberEmpIds : [];
      const memberIds = Array.from(
        new Set(
          rawIds
            .map((id) => String(id || "").trim().slice(0, 20))
            .filter(Boolean)
        )
      );
      if (memberIds.length === 0) {
        return Response.json(
          { success: false, message: "Select at least one active member" },
          { status: 400 }
        );
      }

      for (const empId of memberIds) {
        const activeRows = await prisma.$queryRaw`
          SELECT TOP 1 EmpID
          FROM dbo.ITSUserMast
          WHERE LOWER(LTRIM(RTRIM(EmpID))) = LOWER(${empId})
            AND UPPER(LTRIM(RTRIM(ISNULL(Active, 'Y')))) = 'Y'
        `;
        if (!Array.isArray(activeRows) || activeRows.length === 0) {
          return Response.json(
            { success: false, message: "Only active users can be added" },
            { status: 400 }
          );
        }

        await prisma.$executeRaw`
          INSERT INTO dbo.ITSChatGroupMembers (GroupId, EmpID)
          SELECT ${groupId}, ${empId}
          WHERE NOT EXISTS (
            SELECT 1
            FROM dbo.ITSChatGroupMembers
            WHERE GroupId = ${groupId}
              AND LOWER(LTRIM(RTRIM(EmpID))) = LOWER(${empId})
          )
        `;
      }
    } else {
      const empId = String(body?.memberEmpId || "").trim().slice(0, 20);
      if (!empId) {
        return Response.json(
          { success: false, message: "Employee ID is required" },
          { status: 400 }
        );
      }
      if (
        empId.toLowerCase() ===
        String(group.CreatedByEmpID || "").trim().toLowerCase()
      ) {
        return Response.json(
          { success: false, message: "The group admin cannot be removed" },
          { status: 400 }
        );
      }
      await prisma.$executeRaw`
        DELETE FROM dbo.ITSChatGroupMembers
        WHERE GroupId = ${groupId}
          AND LOWER(LTRIM(RTRIM(EmpID))) = LOWER(${empId})
      `;
    }

    return Response.json({ success: true });
  } catch (error) {
    console.error("PATCH /api/chat/groups error:", error);
    return Response.json(
      { success: false, message: "Unable to update group members" },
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

    if (String(currentUser.empLevel || "").trim().toUpperCase() === "USER") {
      return Response.json(
        { success: false, message: "You do not have permission to create groups" },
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

    const name = String(body?.name || "").trim().slice(0, 100);
    const rawMembers = Array.isArray(body?.memberEmpIds)
      ? body.memberEmpIds
      : [];

    if (!name) {
      return Response.json(
        { success: false, message: "Group name is required" },
        { status: 400 }
      );
    }

    const memberSet = new Set([currentUser.empId]);
    for (const id of rawMembers) {
      const clean = String(id || "").trim().slice(0, 20);
      if (!clean) continue;

      const activeRows = await prisma.$queryRaw`
        SELECT TOP 1 EmpID
        FROM dbo.ITSUserMast
        WHERE LOWER(LTRIM(RTRIM(EmpID))) = LOWER(${clean})
          AND UPPER(LTRIM(RTRIM(ISNULL(Active, 'Y')))) = 'Y'
      `;
      if (!Array.isArray(activeRows) || activeRows.length === 0) {
        return Response.json(
          { success: false, message: "Only active users can be added" },
          { status: 400 }
        );
      }
      memberSet.add(clean);
    }

    if (memberSet.size < 2) {
      return Response.json(
        { success: false, message: "Select at least one member" },
        { status: 400 }
      );
    }

    await ensureChatMessagesTable();

    const adminEmpId = currentUser.empId.slice(0, 20);
    const inserted = await prisma.$queryRaw`
      INSERT INTO dbo.ITSChatGroups (Name, CreatedByEmpID)
      OUTPUT INSERTED.Id
      VALUES (${name}, ${adminEmpId})
    `;

    const groupId = Number(inserted?.[0]?.Id || 0);
    if (!groupId) {
      throw new Error("Failed to create group");
    }

    for (const memberId of memberSet) {
      await prisma.$executeRaw`
        INSERT INTO dbo.ITSChatGroupMembers (GroupId, EmpID)
        VALUES (${groupId}, ${memberId})
      `;
    }

    const memberRows = await prisma.$queryRaw`
      SELECT
        LTRIM(RTRIM(M.EmpID)) AS EmpID,
        COALESCE(NULLIF(LTRIM(RTRIM(U.Empname)), ''), M.EmpID) AS Empname,
        LTRIM(RTRIM(ISNULL(U.Dept, ''))) AS Dept
      FROM dbo.ITSChatGroupMembers M
      LEFT JOIN ITSUserMast U ON LTRIM(RTRIM(U.EmpID)) = M.EmpID
      WHERE M.GroupId = ${groupId}
        AND UPPER(LTRIM(RTRIM(ISNULL(U.Active, 'Y')))) = 'Y'
      ORDER BY Empname ASC
    `;

    const members = (Array.isArray(memberRows) ? memberRows : []).map((m) => ({
      empId: String(m.EmpID || "").trim(),
      empName: String(m.Empname || "").trim(),
      dept: String(m.Dept || "").trim(),
    }));

    return Response.json(
      {
        success: true,
        group: {
          id: `group-${groupId}`,
          groupId,
          name,
          adminEmpId,
          adminName: currentUser.empName,
          members,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/chat/groups error:", error);
    return Response.json(
      { success: false, message: "Unable to create group" },
      { status: 500 }
    );
  }
}
