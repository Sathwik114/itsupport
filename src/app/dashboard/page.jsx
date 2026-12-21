import { Suspense } from "react";
import { jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getJwtSecret } from "../../lib/auth";
import { getUserTheme } from "../../lib/chat-db";
import { prisma } from "../../lib/prisma";
import ChatDashboard from "./ChatDashboard";

export default function DashboardPage() {
  return (
    <Suspense fallback={<p>Loading dashboard...</p>}>
      <AuthenticatedDashboard />
    </Suspense>
  );
}

async function AuthenticatedDashboard() {
  const token = (await cookies()).get("auth_token")?.value;
  if (!token) {
    redirect("/login");
  }

  const secret = getJwtSecret();
  let username;
  try {
    const { payload } = await jwtVerify(token, secret);
    username = String(payload.username || "").trim();
  } catch {
    redirect("/login");
  }

  const normalizedEmpId = username.split("@")[0].split("\\").pop().trim();

  let currentUser = {
    empId: normalizedEmpId,
    empName: normalizedEmpId,
    dept: "",
    section: "",
    empLevel: "",
  };
  let users = [];

  try {
    const rows = await prisma.$queryRaw`
      SELECT
        LTRIM(RTRIM(EmpID)) AS EmpID,
        LTRIM(RTRIM(ISNULL(Empname, ''))) AS Empname,
        LTRIM(RTRIM(ISNULL(Dept, ''))) AS Dept,
        LTRIM(RTRIM(ISNULL(Section, ''))) AS Section,
        LTRIM(RTRIM(ISNULL(EmpLevel, ''))) AS EmpLevel,
        UPPER(LTRIM(RTRIM(ISNULL(Active, 'Y')))) AS Active
      FROM ITSUserMast
      WHERE EmpID IS NOT NULL AND LTRIM(RTRIM(EmpID)) <> ''
      ORDER BY Empname ASC, EmpID ASC
    `;

    if (Array.isArray(rows)) {
      const seen = new Set();
      for (const row of rows) {
        const empId = String(row.EmpID || "").trim();
        if (!empId || seen.has(empId)) continue;
        seen.add(empId);

        const isActive =
          String(row.Active || "Y").trim().toUpperCase() === "Y";

        const mapped = {
          empId,
          empName: String(row.Empname || "").trim() || empId,
          dept: String(row.Dept || "").trim(),
          section: String(row.Section || "").trim(),
          empLevel: String(row.EmpLevel || "").trim(),
        };

        if (empId.toLowerCase() === normalizedEmpId.toLowerCase()) {
          if (!isActive) {
            redirect("/login");
          }
          currentUser = mapped;
        } else if (isActive) {
          users.push(mapped);
        }
      }
    }
  } catch (error) {
    console.error("Failed to load ITSUserMast users:", error);
  }

  const isItDept = (dept) => {
    const normalized = String(dept || "").trim().toLowerCase();
    return (
      normalized === "information technology" ||
      normalized === "it" ||
      normalized.includes("information technology")
    );
  };

  const isItDepartment = isItDept(currentUser.dept);

  const visibleUsers = isItDepartment
    ? users
    : users.filter((u) => isItDept(u.dept));

  const allUsers = [currentUser, ...users].sort((a, b) =>
    a.empName.localeCompare(b.empName)
  );

  let initialTheme = "light";
  try {
    initialTheme = await getUserTheme(currentUser.empId);
  } catch (error) {
    console.error("Failed to load user theme:", error);
  }

  return (
    <ChatDashboard
      currentUser={currentUser}
      users={visibleUsers}
      allUsers={allUsers}
      isItDepartment={isItDepartment}
      initialTheme={initialTheme}
    />
  );
}
