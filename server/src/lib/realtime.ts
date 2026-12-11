import { secureDatabaseUrl } from "./databaseUrl.js";
import { messageDetails, formatMessage } from "./message.js";
import pg from "pg";
import { WebSocket, type WebSocketServer } from "ws";
import { prisma, databaseUrl } from "./prisma.js";
import type { Prisma } from "@prisma/client";

export interface ChatSocket extends WebSocket {
  sessionId: string;
  userId: string;
  username: string;
  room?: string;
  alive: boolean;
  ready: boolean;
}

type ContactNotice = { type: "CONVERSATIONS_CHANGED" | "FRIEND_REQUEST_RECEIVED" | "FRIEND_REQUEST_ACCEPTED" | "FRIEND_REQUEST_REJECTED"; userIds: string[]; requestId?: string; receiverId?: string };

type Notice = {
  type: "NEW_MESSAGE" | "MESSAGES_READ" | "MESSAGES_DELIVERED" | "ONLINE_USERS" |
    "USER_TYPING" | "USER_STOPPED_TYPING" | "CONVERSATIONS_CHANGED" | "MESSAGE_EDITED" | "MESSAGE_UPDATED" | "MESSAGE_DELETED" |
    "BOT_THINKING" | "BOT_TYPING" | "BOT_FINISHED";
  conversationId: string;
  userId?: string;
  messageId?: string;
  requestId?: string;
  expiresAt?: number;
};

export async function publish(event: Notice | ContactNotice, db: Prisma.TransactionClient = prisma) {
  // NOTIFY has an 8KB limit. Message bodies and profiles always come from PostgreSQL.
  await db.$queryRaw`SELECT pg_notify('aetherchat_events', ${JSON.stringify(event)})::text`;
}

export const leaseExpiry = () => new Date(Date.now() + 90000);

export async function presenceChanged(userId: string) {
  await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    const online = !!await tx.socketSession.findFirst({ where: { userId, expiresAt: { gt: new Date() } } });
    await tx.user.updateMany({ where: { id: userId, isOnline: !online },
      data: { isOnline: online, ...(!online && { lastSeen: new Date() }) } });
    const rooms = await tx.conversationMember.findMany({ where: { userId }, select: { conversationId: true } });
    for (const { conversationId } of rooms) await publish({ type: "ONLINE_USERS", conversationId }, tx);
  });
}

export async function markRead(userId: string, conversationId: string) {
  await prisma.$transaction(async tx => {
    await tx.conversationMember.update({ where: { userId_conversationId: { userId, conversationId } },
      data: { lastReadAt: new Date() } });
    await tx.message.updateMany({ where: { conversationId, userId: { not: userId }, status: { not: "READ" } }, data: { status: "READ" } });
    await publish({ type: "MESSAGES_READ", conversationId, userId }, tx);
  });
}

async function dispatch(wss: WebSocketServer, event: Notice | ContactNotice) {
  const sockets = [...wss.clients] as ChatSocket[];
  if (!sockets.some(s => s.ready)) return;
  if ("userIds" in event) {
    const { userIds, ...payload } = event;
    for (const socket of sockets) {
      if (socket.ready && socket.readyState === WebSocket.OPEN && userIds.includes(socket.userId)) {
        socket.send(JSON.stringify({ type: event.type, payload }));
      }
    }
    return;
  }
  const { conversationId, type, userId } = event;
  const members = await prisma.conversationMember.findMany({ where: { conversationId },
    select: { userId: true, user: { select: { username: true, sessions: {
      where: { expiresAt: { gt: new Date() } }, take: 1, select: { id: true }
    } } } } });
  const ids = new Set(members.map(m => m.userId));
  const recipients = sockets.filter(s => s.ready && ids.has(s.userId));
  if (!recipients.length) return;
  let payload: Record<string, unknown> = { conversationId, userId };
  if (type === "NEW_MESSAGE" || type === "MESSAGE_EDITED" || type === "MESSAGE_UPDATED") {
    const msg = await prisma.message.findFirst({ where: { id: event.messageId, conversationId },
      include: messageDetails });
    if (!msg) return;
    const conversation = type === "NEW_MESSAGE" ? await prisma.conversation.findUnique({ where: { id: conversationId }, select: { isGroup: true } }) : null;
    payload = { ...formatMessage(msg),
      requestsBot: type === "NEW_MESSAGE" && !msg.isSystem && msg.user.username !== "AetherBot" && (
        /@aetherbot\b/i.test(msg.text) || msg.replyTo?.user.username === "AetherBot" ||
        (!conversation?.isGroup && members.some(m => m.user.username === "AetherBot"))
      ) };
  } else if (type === "ONLINE_USERS") {
    payload.users = members.filter(m => m.user.sessions.length).map(m => m.user.username);
  } else if (type === "USER_TYPING" || type === "USER_STOPPED_TYPING") {
    payload.username = members.find(m => m.userId === userId)?.user.username;
    if (!payload.username && userId) {
      // AetherBot can also be mentioned in groups it has not joined.
      payload.username = (await prisma.user.findUnique({ where: { id: userId }, select: { username: true } }))?.username;
    }
  } else if (type.startsWith("BOT_")) {
    payload = { conversationId, requestId: event.requestId, messageId: event.messageId, expiresAt: event.expiresAt };
  } else if (type === "MESSAGE_DELETED") payload.id = event.messageId;
  const packet = JSON.stringify({ type, payload });
  for (const socket of recipients) {
    if (socket.readyState !== WebSocket.OPEN) continue;
    if ((type === "USER_TYPING" || type === "USER_STOPPED_TYPING") &&
        (socket.room !== conversationId || socket.userId === userId)) continue;
    socket.send(packet);
  }
}

// One direct LISTEN session per instance with connected browsers. A broken listener
// forces clients to reconnect and recover authoritative history over HTTP.
export function notificationListener(wss: WebSocketServer) {
  let current: pg.Client | undefined;
  let starting: Promise<void> | undefined;
  let pending = Promise.resolve();
  function stop() {
    const old = current;
    current = undefined;
    starting = undefined;
    if (old) void old.end().catch(() => {});
  }
  function fail(client: pg.Client) {
    if (client !== current) return;
    for (const ws of wss.clients) ws.close(1012, "Reconnect to sync");
    stop();
  }
  return {
    start() {
      if (starting) return starting;
      const connectionString = secureDatabaseUrl(process.env.DIRECT_URL || process.env.DATABASE_URL_UNPOOLED || databaseUrl);
      if (new URL(connectionString).hostname.split(".")[0].endsWith("-pooler")) {
        throw new Error("DIRECT_URL or DATABASE_URL_UNPOOLED requires a direct Neon endpoint for LISTEN");
      }
      const client = new pg.Client({ connectionString, connectionTimeoutMillis: 10000 });
      current = client;
      client.on("error", () => fail(client));
      client.on("end", () => fail(client));
      client.on("notification", note => {
        pending = pending.then(() => dispatch(wss, JSON.parse(note.payload!))).catch(() => fail(client));
      });
      starting = client.connect().then(async () => { await client.query("LISTEN aetherchat_events"); })
        .catch(err => { fail(client); throw err; });
      return starting;
    },
    stop,
  };
}
