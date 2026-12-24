const dev = process.argv.includes("--dev");
if (!dev && !process.env.NODE_ENV) {
  process.env.NODE_ENV = "production";
}

const fs = require("node:fs");
const path = require("node:path");
const { createServer } = require("node:http");
const { createHash } = require("node:crypto");
const next = require("next");

function readDotEnvValue(key) {
  try {
    const envPath = path.join(__dirname, ".env");
    if (!fs.existsSync(envPath)) return "";
    const content = fs.readFileSync(envPath, "utf8");
    const match = content.match(new RegExp(`^\\s*${key}\\s*=\\s*(.+)\\s*$`, "m"));
    if (!match) return "";
    return match[1].trim().replace(/^["']|["']$/g, "");
  } catch {
    return "";
  }
}

const appHost = (process.env.APP_HOST || readDotEnvValue("APP_HOST") || "").trim();
const hostname = process.env.HOSTNAME || "0.0.0.0";
const port = Number(process.env.PORT || 8001);
const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();
const clientsByUser = new Map();

function frame(payload) {
  const body = Buffer.from(JSON.stringify(payload));
  if (body.length < 126) return Buffer.concat([Buffer.from([0x81, body.length]), body]);
  if (body.length < 65536) {
    const header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(body.length, 2);
    return Buffer.concat([header, body]);
  }
  const header = Buffer.alloc(10);
  header[0] = 0x81;
  header[1] = 127;
  header.writeBigUInt64BE(BigInt(body.length), 2);
  return Buffer.concat([header, body]);
}

function removeClient(userId, socket) {
  const clients = clientsByUser.get(userId);
  if (!clients) return;
  clients.delete(socket);
  if (!clients.size) clientsByUser.delete(userId);
}

function parseEmpId(username) {
  return String(username || "").split("@")[0].split("\\").pop().trim().toLowerCase();
}

async function authorizeUpgrade(request) {
  const cookies = Object.fromEntries(
    String(request.headers.cookie || "")
      .split(";")
      .map((item) => item.trim().split(/=(.*)/s).slice(0, 2))
      .filter(([name, value]) => name && value)
  );
  const token = cookies.auth_token;
  if (!token || !process.env.JWT_SECRET || Buffer.byteLength(process.env.JWT_SECRET) < 32) return null;
  try {
    const { jwtVerify } = await import("jose");
    const secret = new TextEncoder().encode(process.env.JWT_SECRET);
    const { payload } = await jwtVerify(token, secret);
    return parseEmpId(payload.username) || null;
  } catch {
    return null;
  }
}

function publishToUser(userId, payload) {
  for (const socket of clientsByUser.get(String(userId || "").trim().toLowerCase()) || []) {
    if (socket.destroyed) continue;
    try {
      socket.write(frame(payload));
    } catch {
      removeClient(String(userId).toLowerCase(), socket);
      socket.destroy();
    }
  }
}

globalThis.__publishChatMessage = publishToUser;

app.prepare().then(() => {
  const server = createServer((request, response) => handle(request, response));

  server.on("upgrade", async (request, socket) => {
    let pathname;
    try {
      pathname = new URL(request.url, `http://${request.headers.host}`).pathname;
    } catch {
      socket.destroy();
      return;
    }
    if (pathname !== "/api/chat/socket") return;

    const userId = await authorizeUpgrade(request);
    const key = request.headers["sec-websocket-key"];
    let trustedOrigin = false;
    try {
      trustedOrigin = new URL(request.headers.origin).host === request.headers.host;
    } catch {
      trustedOrigin = false;
    }
    if (
      !userId ||
      !trustedOrigin ||
      !key ||
      request.headers.upgrade?.toLowerCase() !== "websocket"
    ) {
      socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
      socket.destroy();
      return;
    }

    const accept = createHash("sha1")
      .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
      .digest("base64");
    socket.write(
      `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`
    );
    const clients = clientsByUser.get(userId) || new Set();
    clients.add(socket);
    clientsByUser.set(userId, clients);

    // Keep the connection alive and close it promptly when the desktop app exits.
    const heartbeat = setInterval(() => {
      if (socket.destroyed) return clearInterval(heartbeat);
      socket.write(Buffer.from([0x89, 0x00]));
    }, 25_000);
    socket.on("close", () => {
      clearInterval(heartbeat);
      removeClient(userId, socket);
    });
    socket.on("error", () => {
      clearInterval(heartbeat);
      removeClient(userId, socket);
    });
  });

  server.listen(port, hostname, () => {
    console.log(`> Ready on http://${hostname}:${port}`);
    if (appHost) {
      console.log(`> App URL: http://${appHost}:${port}`);
    }
  });
});

