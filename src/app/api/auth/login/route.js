
import { Client, InvalidCredentialsError } from "ldapts";
import { SignJWT } from "jose";
import { cookies } from "next/headers";
import { getJwtSecret } from "../../../../lib/auth";
import { setUserPresence } from "../../../../lib/chat-db";
import { prisma } from "../../../../lib/prisma";

export async function POST(request) {
  let client;

  try {
    let credentials;
    try {
      credentials = await request.json();
    } catch {
      return Response.json(
        { success: false, message: "Invalid login request" },
        { status: 400 }
      );
    }

    const username =
      typeof credentials?.username === "string"
        ? credentials.username.trim()
        : "";
    const password =
      typeof credentials?.password === "string" ? credentials.password : "";

    if (!username || !password) {
      return Response.json(
        { success: false, message: "Username and password required" },
        { status: 400 }
      );
    }

    const normalizedEmpId = username.split("@")[0].split("\\").pop().trim();
    const registeredUsers = await prisma.$queryRaw`
      SELECT TOP 1 EmpID, ISNULL(Active, 'Y') AS Active
      FROM ITSUserMast
      WHERE LTRIM(RTRIM(EmpID)) = ${normalizedEmpId}
    `;

    if (!Array.isArray(registeredUsers) || registeredUsers.length === 0) {
      return Response.json(
        {
          success: false,
          message: "Employee ID is not registered. Please sign up first.",
        },
        { status: 403 }
      );
    }

    const activeFlag = String(registeredUsers[0].Active || "Y")
      .trim()
      .toUpperCase();
    if (activeFlag !== "Y") {
      return Response.json(
        {
          success: false,
          message: "Your ID is disabled",
        },
        { status: 403 }
      );
    }

    const ldapUrl =
      process.env.LDAP_URL?.trim() ||
      (process.env.LDAP_HOST
        ? `ldap://${process.env.LDAP_HOST.trim()}:${process.env.LDAP_PORT?.trim() || "389"}`
        : "");
    const ldapDomain = process.env.LDAP_DOMAIN?.trim();
    const ldapDebug = process.env.LDAP_DEBUG === "true";

    if (!ldapUrl || !ldapDomain) {
      console.error("LDAP_URL (or LDAP_HOST) and LDAP_DOMAIN must be configured");
      return Response.json(
        { success: false, message: "LDAP login is not configured" },
        { status: 500 }
      );
    }

    let ldapProtocol;
    try {
      ldapProtocol = new URL(ldapUrl).protocol;
    } catch (error) {
      console.error("LDAP_URL is not a valid URL:", error);
      return Response.json(
        { success: false, message: "LDAP_URL must be a valid LDAP or LDAPS URL" },
        { status: 500 }
      );
    }

    if (ldapProtocol !== "ldap:" && ldapProtocol !== "ldaps:") {
      console.error("LDAP_URL must use ldap:// or ldaps://");
      return Response.json(
        { success: false, message: "LDAP_URL must use ldap:// or ldaps://" },
        { status: 500 }
      );
    }

    let secret;
    try {
      secret = getJwtSecret();
    } catch (error) {
      console.error("JWT_SECRET is not configured correctly:", error);
      return Response.json(
        { success: false, message: "Login is not configured" },
        { status: 500 }
      );
    }

    const bindPrincipal =
      username.includes("@") || username.includes("\\")
        ? username
        : `${username}@${ldapDomain}`;

    if (ldapDebug) {
      console.log(`Connecting to LDAP at ${ldapUrl} as ${bindPrincipal}`);
    }

    client = new Client({
      url: ldapUrl,
      timeout: 5000,
      connectTimeout: 5000,
    });

    await client.bind(bindPrincipal, password);

    try {
      await setUserPresence(normalizedEmpId, true);
    } catch (presenceError) {
      console.error("Failed to mark user online:", presenceError);
    }

    const token = await new SignJWT({ username })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("30d")
      .sign(secret);

    // Store token in HTTP-only cookie; only mark secure when actually served over HTTPS
    // so HTTP LAN deployments (e.g. http://10.40.20.4:8001) persist login in Electron.
    const isHttps = (() => {
      try {
        return (
          request.headers.get("x-forwarded-proto") === "https" ||
          new URL(request.url).protocol === "https:"
        );
      } catch {
        return false;
      }
    })();

    const cookieStore = await cookies();

    cookieStore.set("auth_token", token, {
      httpOnly: true,
      secure: isHttps,
      sameSite: "lax",
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
    });

    return Response.json({
      success: true,
      message: "LDAP login successful",
    });

  } catch (error) {
    if (error instanceof InvalidCredentialsError) {
      return Response.json(
        { success: false, message: "Invalid username or password" },
        { status: 401 }
      );
    }

    console.error("LDAP authentication error:", error);

    return Response.json(
      {
        success: false,
        message: "Unable to contact the LDAP server",
      },
      { status: 503 }
    );

  } finally {
    if (client) {
      try {
        await client.unbind();
      } catch (error) {
        console.error("LDAP disconnect error:", error);
      }
    }
  }
}
