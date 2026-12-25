import { Suspense } from "react";
import { jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getJwtSecret } from "../lib/auth";
import LoginPage from "./login/page";

export default function HomePage() {
  return (
    <Suspense fallback={null}>
      <AuthGate />
    </Suspense>
  );
}

async function AuthGate() {
  const token = (await cookies()).get("auth_token")?.value;
  if (token) {
    let isValid = false;
    try {
      const { payload } = await jwtVerify(token, getJwtSecret());
      if (payload?.username) {
        isValid = true;
      }
    } catch {
      isValid = false;
    }

    if (isValid) {
      redirect("/dashboard");
    }
  }

  return <LoginPage />;
}
