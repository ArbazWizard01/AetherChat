import { randomUUID } from "node:crypto";
import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authMiddleware.js";
import { prisma } from "../lib/prisma.js";
import { getOrSeedAetherBot } from "../lib/aiBot.js";
import { publish } from "../lib/realtime.js";
import { generateAetherResponse } from "../services/aiService.js";
import { AI_FAILURES, buildContext } from "../lib/aiPolicy.js";

export async function requestBotReply(req: AuthenticatedRequest, res: Response) {
  const correlationId = randomUUID();
  const started = Date.now();
  const deadline = started + 45000;
  const userId = req.user.userId;
  const messageId = String(req.params.messageId);
  res.set("Cache-Control", "no-store");
  let conversationId: string | undefined;
  let claimed = false;
  try {
    const source = await prisma.message.findFirst({ where: { id: messageId, userId,
      isSystem: false, conversation: { members: { some: { userId } } } },
      select: { id: true, conversationId: true, createdAt: true, text: true,
        replyTo: { select: { id: true, userId: true, text: true } } } });
    if (!source) return res.status(404).json({ error: "Message not found." });
    const botId = await getOrSeedAetherBot();
    if (userId === botId) return res.json({ status: "ignored" });
    conversationId = source.conversationId;
    if (source.replyTo?.userId !== botId && !/@aetherbot\b/i.test(source.text)) {
      const direct = await prisma.conversation.findFirst({ where: { id: conversationId,
        isGroup: false, members: { some: { userId: botId } } }, select: { id: true } });
      if (!direct) return res.json({ status: "ignored" });
    }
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
    const activity = { conversationId, messageId, requestId: correlationId, expiresAt: deadline + 15000 };
    const [recent] = await Promise.all([
      prisma.message.findMany({
        where: { conversationId, isSystem: false, id: { notIn: [source.id, ...(source.replyTo ? [source.replyTo.id] : [])] },
          OR: [{ createdAt: { lt: source.createdAt } }, { createdAt: source.createdAt, id: { lt: source.id } }] },
        take: 8, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { text: true, user: { select: { username: true } } },
      }),
      publish({ ...activity, type: "BOT_THINKING" }),
    ]);
    let typing: Promise<void> | undefined;
    const answer = await generateAetherResponse(buildContext(recent, source.text, source.replyTo?.text), correlationId, deadline, () => {
      typing = publish({ ...activity, type: "BOT_TYPING" })
        .catch(() => console.warn("aetherbot", { correlationId, category: "typing_publish" }));
    });
    await typing;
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
      await publish({ ...activity, type: "BOT_FINISHED" }, tx);
    });
    return res.json({ status: answer.ok ? "completed" : "unavailable" });
  } catch {
    console.error("aetherbot", { correlationId, category: "request_lifecycle", durationMs: Date.now() - started });
    if (claimed && conversationId) await publish({ type: "BOT_FINISHED", conversationId, messageId, requestId: correlationId })
      .catch(() => console.warn("aetherbot", { correlationId, category: "typing_cleanup" }));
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
