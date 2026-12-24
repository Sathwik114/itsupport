import sql from "mssql";

function parseDatabaseNames(rawValue) {
  if (!rawValue) {
    return ["Payroll", "PayrollITI", "PayTemp"];
  }

  const trimmed = rawValue.trim();
  if (trimmed.startsWith("[")) {
    try {
      const normalized = trimmed.replace(/'/g, '"');
      const parsed = JSON.parse(normalized);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((name) => String(name).trim()).filter(Boolean);
      }
    } catch {
      // Fall back to comma-separated parsing
    }
  }

  return trimmed
    .replace(/^\[|\]$/g, "")
    .split(",")
    .map((name) => name.replace(/['"]/g, "").trim())
    .filter(Boolean);
}

async function queryEmployeeInDatabase(database, empCode) {
  const server = process.env.Serbia_DB_SERVER?.trim();
  const port = Number(process.env.Serbia_DB_PORT || 1433);
  const user = process.env.Serbia_DB_USER?.trim();
  const password = process.env.Serbia_DB_PASSWORD;

  if (!server || !user || !password) {
    throw new Error("Serbia_DB connection environment variables are not configured");
  }

  const pool = new sql.ConnectionPool({
    server,
    port,
    database,
    user,
    password,
    options: {
      encrypt: false,
      trustServerCertificate: true,
    },
    connectionTimeout: 5000,
    requestTimeout: 5000,
  });

  await pool.connect();

  try {
    const primaryQuery = `
      SELECT TOP 1
        E.*,
        D.DEPTNAME,
        N.NSECTION,
        G.DESIGNAME
      FROM EMPMAST E
      LEFT JOIN DEPTMAST D
        ON E.DEPTCODE = D.DEPTCODE
      LEFT JOIN NSECMast N
        ON E.NSECCODE = N.NSECCODE
      LEFT JOIN DESIGMAST G
        ON E.DESIGCODE = G.DESIGCODE
      WHERE LTRIM(RTRIM(CAST(E.EMPCODE AS NVARCHAR(50)))) = @empCode
        AND UPPER(LTRIM(RTRIM(CAST(E.Active AS NVARCHAR(10))))) = 'Y'
    `;

    let result;
    try {
      result = await pool
        .request()
        .input("empCode", sql.NVarChar(50), empCode)
        .query(primaryQuery);
    } catch {
      // Fallback if DESIGMAST / DESIGCODE differs in this database
      const fallbackQuery = `
        SELECT TOP 1
          E.*,
          D.DEPTNAME,
          N.NSECTION
        FROM EMPMAST E
        LEFT JOIN DEPTMAST D
          ON E.DEPTCODE = D.DEPTCODE
        LEFT JOIN NSECMast N
          ON E.NSECCODE = N.NSECCODE
        WHERE LTRIM(RTRIM(CAST(E.EMPCODE AS NVARCHAR(50)))) = @empCode
          AND UPPER(LTRIM(RTRIM(CAST(E.Active AS NVARCHAR(10))))) = 'Y'
      `;

      result = await pool
        .request()
        .input("empCode", sql.NVarChar(50), empCode)
        .query(fallbackQuery);
    }

    const row = result.recordset?.[0];
    if (!row) {
      return null;
    }

    const rawEmpName =
      row.EMPNAME ?? row.ENAME ?? row.EmpName ?? row.NAME ?? "";

    return {
      database,
      empCode: String(row.EMPCODE ?? empCode).trim(),
      empName: String(rawEmpName).trim(),
      deptName: row.DEPTNAME ? String(row.DEPTNAME).trim() : "",
      sectionName: row.NSECTION ? String(row.NSECTION).trim() : "",
      designation: row.DESIGNAME ? String(row.DESIGNAME).trim() : "",
    };
  } finally {
    await pool.close();
  }
}

export async function findEmployeeInSerbiaDb(empCode) {
  const trimmedCode = String(empCode || "").trim();
  if (!trimmedCode) {
    return null;
  }

  const databases = parseDatabaseNames(process.env.Serbia_DB_NAME);

  for (const dbName of databases) {
    try {
      const employee = await queryEmployeeInDatabase(dbName, trimmedCode);
      if (employee) {
        return employee;
      }
    } catch (error) {
      console.error(`Serbia DB lookup error in ${dbName}:`, error);
    }
  }

  return null;
}

export async function getHrStatusesForEmpCodes(empCodes) {
  const uniqueCodes = Array.from(
    new Set(
      (Array.isArray(empCodes) ? empCodes : [])
        .map((c) => String(c || "").trim())
        .filter(Boolean)
    )
  );
  const statusMap = new Map();
  if (uniqueCodes.length === 0) return statusMap;

  const server = process.env.Serbia_DB_SERVER?.trim();
  const port = Number(process.env.Serbia_DB_PORT || 1433);
  const user = process.env.Serbia_DB_USER?.trim();
  const password = process.env.Serbia_DB_PASSWORD;
  if (!server || !user || !password) return statusMap;

  const databases = parseDatabaseNames(process.env.Serbia_DB_NAME);

  await Promise.allSettled(
    databases.map(async (database) => {
      const pool = new sql.ConnectionPool({
        server,
        port,
        database,
        user,
        password,
        options: { encrypt: false, trustServerCertificate: true },
        connectionTimeout: 5000,
        requestTimeout: 5000,
      });
      await pool.connect();
      try {
        for (let i = 0; i < uniqueCodes.length; i += 500) {
          const chunk = uniqueCodes.slice(i, i + 500);
          const req = pool.request();
          const placeholders = chunk.map((code, idx) => {
            const paramName = `c${idx}`;
            req.input(paramName, sql.NVarChar(50), code);
            return `@${paramName}`;
          });
          const res = await req.query(`
            SELECT
              LTRIM(RTRIM(CAST(EMPCODE AS NVARCHAR(50)))) AS EmpCode,
              UPPER(LTRIM(RTRIM(ISNULL(CAST(Active AS NVARCHAR(10)), '')))) AS Active
            FROM EMPMAST
            WHERE LTRIM(RTRIM(CAST(EMPCODE AS NVARCHAR(50)))) IN (${placeholders.join(", ")})
          `);
          for (const row of res.recordset || []) {
            const key = String(row.EmpCode || "").trim().toLowerCase();
            if (!key) continue;
            const activeVal = String(row.Active || "").trim().toUpperCase() === "Y" ? "Y" : "N";
            if (statusMap.get(key) !== "Y") {
              statusMap.set(key, activeVal);
            }
          }
        }
      } finally {
        await pool.close();
      }
    })
  );

  return statusMap;
}

