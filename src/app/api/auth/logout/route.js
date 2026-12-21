import { jwtVerify } from "jose";
import { cookies } from "next/headers";
import { getJwtSecret } from "../../../../lib/auth";
import { setUserPresence } from "../../../../lib/chat-db";

export async function POST(request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("auth_token")?.value;

  if (token) {
    try {
      const { payload } = await jwtVerify(token, getJwtSecret());
      const username = String(payload.username || "").trim();
      const empId = username.split("@")[0].split("\\").pop().trim();
      if (empId) {
        await setUserPresence(empId, false);
      }
    } catch {
      // Ignore invalid/expired token during logout
    }
  }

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

  cookieStore.set("auth_token", "", {
    httpOnly: true,
    secure: isHttps,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });

  return Response.json({
    success: true,
    message: "Logged out",
  });
}
