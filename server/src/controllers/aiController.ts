import { randomUUID } from "node:crypto";
import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authMiddleware.js";
import { prisma } from "../lib/prisma.js";
import { getOrSeedAetherBot } from "../lib/aiBot.js";
import { publish } from "../lib/realtime.js";
import { generateAetherResponse } from "../services/aiService.js";
import { AI_FAILURES } from "../lib/aiPolicy.js";

export async function requestBotReply(req: AuthenticatedRequest, res: Response) {
  const correlationId = randomUUID();
  const started = Date.now();
  const deadline = started + 70000; // Leave 20s for database finalization before Vercel's 90s limit.
  const userId = req.user.userId;
  const messageId = String(req.params.messageId);
  res.set("Cache-Control", "no-store");
  let conversationId: string | undefined;
  let botId: string | undefined;
  let claimed = false;
  async function stopTyping() {
    if (!claimed || !conversationId || !botId) return;
    const generating = await prisma.aiRequest.count({ where: {
      messageId: { not: messageId }, status: "RUNNING", expiresAt: { gt: new Date() }, message: { conversationId },
    } }).catch(() => 0);
    if (!generating) await publish({ type: "USER_STOPPED_TYPING", conversationId, userId: botId })
      .catch(() => console.warn("aetherbot", { correlationId, category: "typing_cleanup" }));
  }
  try {
    const source = await prisma.message.findFirst({ where: { id: messageId, userId,
      isSystem: false, conversation: { members: { some: { userId } } } },
      include: { replyTo: { select: { userId: true } } } });
    if (!source) return res.status(404).json({ error: "Message not found." });
    botId = await getOrSeedAetherBot();
    if (userId === botId) return res.json({ status: "ignored" });
    conversationId = source.conversationId;
    const direct = await prisma.conversation.findFirst({ where: { id: conversationId,
      isGroup: false, members: { some: { userId: botId } } }, select: { id: true } });
    if (!direct && source.replyTo?.userId !== botId && !/@aetherbot\b/i.test(source.text)) return res.json({ status: "ignored" });
    const claim = await prisma.$transaction(async tx => {
      // Serialize only admission, never hold a DB transaction during generation.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"ai:" + userId}, 0))::text`;
      const existing = await tx.aiRequest.findUnique({ where: { messageId } });
      if (existing && (existing.status !== "RUNNING" || existing.expiresAt > new Date())) return "duplicate";
      if (await tx.message.findFirst({ where: { replyToId: messageId, userId: botId } })) return "duplicate";
      const count = await tx.aiRequest.count({ where: { userId, createdAt: { gt: new Date(Date.now() - 60000) } } });
      if (count >= 6 && !existing) return "limited";
      await tx.aiRequest.upsert({ where: { messageId },
        create: { messageId, userId, claimId: correlationId, expiresAt: new Date(deadline + 15000) },
        update: { claimId: correlationId, expiresAt: new Date(deadline + 15000), createdAt: new Date() } });
      return "claimed";
    });
    if (claim === "duplicate") return res.json({ status: "already_requested" });
    if (claim === "limited") return res.status(429).set("Retry-After", "60").json({ error: AI_FAILURES[4] });
    claimed = true;
    await publish({ type: "USER_TYPING", conversationId, userId: botId });
    const answer = await generateAetherResponse(messageId, correlationId, deadline);
    await prisma.$transaction(async tx => {
      const owned = await tx.aiRequest.updateMany({ where: { messageId, claimId: correlationId, status: "RUNNING" },
        data: { status: answer.ok ? "SUCCEEDED" : "FAILED" } });
      if (!owned.count) return;
      if (!await tx.message.findFirst({ where: { replyToId: messageId, userId: botId } })) {
        const peers = await tx.socketSession.findMany({ where: {
          expiresAt: { gt: new Date() }, userId: { not: botId },
          user: { memberships: { some: { conversationId } } },
        }, select: { userId: true, conversationId: true } });
        const readers = peers.filter(peer => peer.conversationId === conversationId).map(peer => peer.userId);
        const reply = await tx.message.create({ data: { conversationId, userId: botId,
          text: answer.text, replyToId: messageId, status: readers.length ? "READ" : peers.length ? "DELIVERED" : "SENT" } });
        if (readers.length) await tx.conversationMember.updateMany({
          where: { conversationId, userId: { in: readers }, OR: [{ lastReadAt: null }, { lastReadAt: { lt: reply.createdAt } }] },
          data: { lastReadAt: reply.createdAt },
        });
        await tx.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
        await publish({ type: "NEW_MESSAGE", conversationId, messageId: reply.id }, tx);
      }
    });
    await stopTyping();
    return res.json({ status: answer.ok ? "completed" : "unavailable" });
  } catch {
    console.error("aetherbot", { correlationId, category: "request_lifecycle", durationMs: Date.now() - started });
    await stopTyping();
    return res.status(503).json({ error: "AetherBot is temporarily unavailable.", correlationId });
  } finally {
    console.info("aetherbot_request", { correlationId, durationMs: Date.now() - started, claimed });
  }
}

// Reconnection recovers only recent, owned, unfinished messages; no continuous polling.
export async function recoverBotRequests(req: AuthenticatedRequest, res: Response) {
  const botId = await getOrSeedAetherBot();
  const messages = await prisma.message.findMany({
    where: { userId: req.user.userId, isSystem: false, createdAt: { gt: new Date(Date.now() - 300000) },
      conversation: { members: { some: { userId: req.user.userId } } },
      AND: [{ OR: [{ text: { contains: "@AetherBot", mode: "insensitive" } }, { replyTo: { userId: botId } }, { conversation: { isGroup: false, members: { some: { userId: botId } } } }] }],
      OR: [{ aiRequest: null }, { aiRequest: { status: "RUNNING", expiresAt: { lt: new Date() } } }] },
    orderBy: { createdAt: "desc" }, take: 20, select: { id: true },
  });
  res.set("Cache-Control", "no-store").json({ messageIds: messages.map(m => m.id) });
}
