import { ensureChatMessagesTable } from "../../../../lib/chat-db";
import { prisma } from "../../../../lib/prisma";
import { findEmployeeInSerbiaDb } from "../../../../lib/serbia-db";

function clip(value, maxLength) {
  return String(value || "").trim().slice(0, maxLength);
}

export async function POST(request) {
  try {
    let body;
    try {
      body = await request.json();
    } catch {
      return Response.json(
        { success: false, message: "Invalid signup request" },
        { status: 400 }
      );
    }

    const empCode = clip(body?.empCode, 20);
    if (!empCode) {
      return Response.json(
        { success: false, message: "Employee ID is required" },
        { status: 400 }
      );
    }

    const existing = await prisma.$queryRaw`
      SELECT TOP 1 EmpID
      FROM ITSUserMast
      WHERE LTRIM(RTRIM(EmpID)) = ${empCode}
    `;

    if (Array.isArray(existing) && existing.length > 0) {
      return Response.json(
        {
          success: false,
          message: "This Employee ID is already registered. Please sign in.",
        },
        { status: 409 }
      );
    }

    const employee = await findEmployeeInSerbiaDb(empCode);
    if (!employee) {
      return Response.json(
        {
          success: false,
          message: "Active employee ID was not found in the payroll database",
        },
        { status: 404 }
      );
    }

    const empName = clip(employee.empName || employee.designation || empCode, 50);
    const dept = clip(employee.deptName, 50);
    const section = clip(employee.sectionName, 50);
    const defaultEmpLevel =
      dept.replace(/\s+/g, " ").toLowerCase() === "information technology"
        ? "2"
        : "USER";
    const empLevel = clip(body?.empLevel || defaultEmpLevel, 10);

    await ensureChatMessagesTable();

    await prisma.$executeRaw`
      INSERT INTO ITSUserMast (EmpID, EmpLevel, Dept, Section, Empname, Active, Theme, IsOnline)
      VALUES (${empCode}, ${empLevel}, ${dept}, ${section}, ${empName || empCode}, 'Y', 'light', 0)
    `;

    return Response.json(
      {
        success: true,
        message: "Account registered successfully. You can now log in.",
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Signup error:", error);
    return Response.json(
      { success: false, message: "Unable to complete registration" },
      { status: 500 }
    );
  }
}
