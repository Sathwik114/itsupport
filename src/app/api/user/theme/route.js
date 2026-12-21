import { setUserTheme } from "../../../../lib/chat-db";
import { getAuthenticatedChatUser } from "../../chat/messages/route";

export async function POST(request) {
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

    const theme = body?.theme === "light" ? "light" : "dark";
    const savedTheme = await setUserTheme(currentUser.empId, theme);

    return Response.json({ success: true, theme: savedTheme });
  } catch (error) {
    console.error("POST /api/user/theme error:", error);
    return Response.json(
      { success: false, message: "Unable to save theme" },
      { status: 500 }
    );
  }
}
