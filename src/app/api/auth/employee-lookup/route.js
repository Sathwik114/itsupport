import { findEmployeeInSerbiaDb } from "../../../../lib/serbia-db";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const empCode = searchParams.get("empCode")?.trim() || "";

    if (!empCode) {
      return Response.json(
        { success: false, message: "Employee ID is required" },
        { status: 400 }
      );
    }

    const employee = await findEmployeeInSerbiaDb(empCode);
    if (!employee) {
      return Response.json(
        { success: false, message: "Employee ID not found in payroll database" },
        { status: 404 }
      );
    }

    return Response.json({
      success: true,
      employee,
    });
  } catch (error) {
    if (error?.digest === "NEXT_PRERENDER_INTERRUPTED") {
      throw error;
    }
    console.error("Employee lookup error:", error);
    return Response.json(
      { success: false, message: "Unable to fetch employee details" },
      { status: 500 }
    );
  }
}
