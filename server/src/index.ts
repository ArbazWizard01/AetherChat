import express from "express";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { WebSocketServer, WebSocket } from "ws";
import { Prisma } from "@prisma/client";
import jwt from "jsonwebtoken";
import cors from "cors";
import apiRoutes from "./routes/apiRoutes.js";
import { jwtSecret, origins } from "./lib/config.js";
import { prisma } from "./lib/prisma.js";
import { leaseExpiry, notificationListener, presenceChanged, publish, type ChatSocket } from "./lib/realtime.js";
import { handleMessage } from "./controllers/chatController.js";

const app = express();
app.disable("x-powered-by");
app.use(cors({ origin: (origin, done) => done(null, !origin || origins.has(origin)), credentials: true }));
app.get("/health", (_req, res) => { res.set("Cache-Control", "no-store").json({ status: "ok" }); });
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ limit: "10mb", extended: true }));
app.use("/api", apiRoutes);

const server = createServer(app);
const wss = new WebSocketServer({ noServer: true, maxPayload: 128 * 1024, handleProtocols: () => "aetherchat" });
const listener = notificationListener(wss);
server.on("upgrade", (req, stream, head) => {
  if (!origins.has(req.headers.origin) || !["/", "/api/server"].includes(req.url)) {
    stream.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
    return;
  }
  wss.handleUpgrade(req, stream, head, ws => wss.emit("connection", ws, req));
});

async function expireSessions() {
  const expired = await prisma.$queryRaw<{ userId: string }[]>`
    DELETE FROM "SocketSession" WHERE "expiresAt" <= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') RETURNING "userId"`;
  for (const id of new Set(expired.map(row => row.userId))) await presenceChanged(id);
}

async function heartbeat() {
  if (!wss.clients.size) return;
  const ids: string[] = [];
  for (const ws of wss.clients as Set<ChatSocket>) {
    if (!ws.ready) continue;
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
    ids.push(ws.sessionId);
  }
  if (ids.length) await prisma.socketSession.updateMany({ where: { id: { in: ids } }, data: { expiresAt: leaseExpiry() } });
  await expireSessions();
}
const timer = setInterval(() => { void heartbeat().catch(() => {
  for (const ws of wss.clients) ws.close(1012, "Presence unavailable");
}); }, 30000);
timer.unref();
wss.on("close", () => { clearInterval(timer); listener.stop(); });

wss.on("connection", (socket: ChatSocket, req) => {
  const [protocol, token] = (req.headers["sec-websocket-protocol"] || "").split(",").map(s => s.trim());
  let expires: ReturnType<typeof setTimeout>;
  try {
    if (protocol !== "aetherchat" || !token) throw new Error();
    const claims = jwt.verify(token, jwtSecret, { algorithms: ["HS256"] });
    if (typeof claims === "string" || typeof claims.userId !== "string" || !claims.exp) throw new Error();
    socket.userId = claims.userId;
    expires = setTimeout(() => socket.close(4003, "Session expired"), Math.max(1, claims.exp * 1000 - Date.now()));
  } catch {
    socket.close(4003, "Invalid session");
    return;
  }
  socket.sessionId = randomUUID();
  socket.alive = true;
  socket.on("pong", () => { socket.alive = true; });
  socket.on("error", () => socket.terminate());

  async function initialize() {
    await listener.start();
    await expireSessions();
    const session = await prisma.socketSession.create({ data: {
      id: socket.sessionId, userId: socket.userId, expiresAt: leaseExpiry()
    }, include: { user: { select: { username: true } } } });
    if (socket.readyState !== WebSocket.OPEN) return;
    socket.username = session.user.username;
    socket.ready = true;
    await presenceChanged(socket.userId);
    const rooms = await prisma.conversationMember.findMany({ where: { userId: socket.userId }, select: { conversationId: true } });
    for (const { conversationId } of rooms) {
      await prisma.$transaction(async tx => {
        const updated = await tx.message.updateMany({ where: { conversationId, userId: { not: socket.userId }, status: "SENT" }, data: { status: "DELIVERED" } });
        if (updated.count) await publish({ type: "MESSAGES_DELIVERED", conversationId, userId: socket.userId }, tx);
      });
    }
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "READY" }));
  }
  let pending = initialize().catch(() => { socket.close(1012, "Realtime unavailable"); });
  socket.on("message", raw => {
    pending = pending.then(async () => {
      if (!socket.ready || socket.readyState !== WebSocket.OPEN) return;
      const event = JSON.parse(raw.toString());
      try {
        await handleMessage(socket, event);
      } catch (error) {
        const { conversationId, clientMsgId, attemptId } = event.payload ?? {};
        if (event.type === "SEND_MESSAGE") {
          socket.send(JSON.stringify({ type: "MESSAGE_ERROR", payload: { conversationId, clientMsgId, attemptId } }));
        } else {
          const databaseFailure = error instanceof Prisma.PrismaClientKnownRequestError ? error : undefined;
          console.warn("WebSocket room or presence operation failed", {
            type: event.type, code: databaseFailure?.code, model: databaseFailure?.meta?.modelName,
          });
          socket.close(1012, "Reconnect to sync");
        }
      }
    }).catch(() => socket.close(1007, "Invalid chat packet"));
  });
  socket.on("close", () => {
    clearTimeout(expires);
    socket.ready = false;
    if (!wss.clients.size) listener.stop();
    void pending.then(async () => {
      await prisma.socketSession.deleteMany({ where: { id: socket.sessionId } });
      await presenceChanged(socket.userId);
    }).catch(() => console.error("Session cleanup deferred to lease expiry"));
  });
});

export default server;
