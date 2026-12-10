import type { IncomingEvent } from "../types/chat.js";
import { prisma } from "../lib/prisma.js";
import { markRead, publish, type ChatSocket } from "../lib/realtime.js";
export async function handleMessage(socket: ChatSocket, event: IncomingEvent) {
  const { type, payload } = event;
  const conversationId = payload?.conversationId;
  const { userId, sessionId } = socket;
  if (typeof conversationId !== "string") return;
  if (type === "LEAVE_ROOM") {
    if (socket.room === conversationId) {
      socket.room = undefined;
      await prisma.socketSession.updateMany({ where: { id: sessionId }, data: { conversationId: null } });
    }
    return;
  }
  const member = await prisma.conversationMember.findUnique({ where: { userId_conversationId: { userId, conversationId } } });
  if (!member) {
    socket.send(JSON.stringify({ type: "SECURITY_ALERT", payload: { conversationId, clientMsgId: type === "SEND_MESSAGE" ? payload.clientMsgId : undefined, text: "Conversation membership required." } }));
    return;
  }
  if (type === "JOIN_ROOM") {
    socket.room = conversationId;
    await prisma.socketSession.update({ where: { id: sessionId }, data: { conversationId } });
    await markRead(userId, conversationId);
    await publish({ type: "ONLINE_USERS", conversationId });
  } else if (type === "TYPING_START" || type === "TYPING_STOP") {
    await publish({ type: type === "TYPING_START" ? "USER_TYPING" : "USER_STOPPED_TYPING", conversationId, userId });
  } else if (type === "SEND_MESSAGE") {
    const text = payload.text;
    if (typeof text !== "string" || !text.trim()) throw new Error("Empty message");
    const reply = payload.replyTo && await prisma.message.findFirst({
      where: { id: String(payload.replyTo.id), conversationId }, select: { id: true, userId: true }
    });
    if (payload.replyTo && !reply) throw new Error("Invalid reply");
    const clientMsgId = typeof payload.clientMsgId === "string" ? payload.clientMsgId.slice(0, 128) : undefined;
    await prisma.$transaction(async tx => {
      if (clientMsgId) {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${userId + ":" + clientMsgId}, 0))::text`;
        const existing = await tx.message.findUnique({ where: { userId_clientMsgId: { userId, clientMsgId } } });
        if (existing) {
          if (existing.conversationId !== conversationId) throw new Error("Invalid message identifier");
          await publish({ type: "NEW_MESSAGE", conversationId, messageId: existing.id, clientMsgId }, tx);
          return existing;
        }
      }
      const peers = await tx.socketSession.findMany({ where: { expiresAt: { gt: new Date() }, userId: { not: userId },
        user: { memberships: { some: { conversationId } } } }, select: { conversationId: true, userId: true } });
      const status = peers.some(s => s.conversationId === conversationId) ? "READ" : peers.length ? "DELIVERED" : "SENT";
      const message = await tx.message.create({ data: { text, userId, clientMsgId, conversationId, replyToId: reply?.id, status } });
      const readers = peers.filter(peer => peer.conversationId === conversationId).map(peer => peer.userId);
      if (readers.length) await tx.conversationMember.updateMany({ where: { conversationId, userId: { in: readers }, OR: [{ lastReadAt: null }, { lastReadAt: { lt: message.createdAt } }] }, data: { lastReadAt: message.createdAt } });
      await tx.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
      await publish({ type: "NEW_MESSAGE", conversationId, messageId: message.id, clientMsgId }, tx);
      return message;
    });
  }
}
