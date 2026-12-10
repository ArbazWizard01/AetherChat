import { formatMessage, messageDetails } from "../lib/message.js";
import { publish } from "../lib/realtime.js";
import type { Response } from "express";
import { prisma } from "../lib/prisma.js";
import type { AuthenticatedRequest } from "../middleware/authMiddleware.js";

const getUserId = (req: AuthenticatedRequest): string | undefined => {
  const user = req.user as any;
  return user?.userId || user?.id || user?._id;
};

export const getConversationMessages = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  const currentUserId = getUserId(req);
  const conversationId = (req.params.conversationId ||
    req.body.conversationId) as string;
  const cursor =
    typeof req.query.cursor === "string" ? req.query.cursor : undefined;
  const requestedLimit =
    typeof req.query.limit === "string" ? parseInt(req.query.limit, 10) : 20;

  const limit = Number.isFinite(requestedLimit) ? Math.min(100, Math.max(1, requestedLimit)) : 20;

  if (!currentUserId) {
    return res.status(401).json({ error: "Identity profile unrecognized." });
  }

  if (!conversationId) {
    return res
      .status(400)
      .json({ error: "Conversation ID parameter is required." });
  }

  try {
    const membership = await prisma.conversationMember.findUnique({
      where: {
        userId_conversationId: {
          userId: String(currentUserId),
          conversationId: String(conversationId),
        },
      },
    });

    if (!membership) {
      return res
        .status(403)
        .json({ error: "Access denied to conversation history." });
    }

    const fetchedMessages = await prisma.message.findMany({
      where: { conversationId: String(conversationId) },
      take: limit + 1,
      ...(cursor
        ? {
            cursor: { id: cursor },
            skip: 1,
          }
        : {}),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: messageDetails,
    });

    let hasMore = false;
    let nextCursor: string | null = null;

    if (fetchedMessages.length > limit) {
      hasMore = true;
      fetchedMessages.pop();
      nextCursor = fetchedMessages.at(-1)?.id || null;
    }

    const formattedMessages = fetchedMessages.reverse().map(formatMessage);

    return res.json({
      messages: formattedMessages,
      nextCursor,
      hasMore,
    });
  } catch (error) {
    console.error("Database error retrieving message timeline:", error);
    return res
      .status(500)
      .json({ error: "Failed to load paginated conversation timeline." });
  }
};

export const deleteMessage = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  try {
    const rawMessageId = req.params.messageId || req.body.messageId;
    const userId = getUserId(req);

    if (!userId || !rawMessageId) {
      return res
        .status(401)
        .json({ error: "Unauthorized session or missing message ID." });
    }

    const messageId = String(rawMessageId);

    const messageItem = await prisma.message.findFirst({
      where: { id: messageId, conversation: { members: { some: { userId } } } },
    });

    if (!messageItem) {
      return res.status(404).json({ error: "Message not found." });
    }

    if (messageItem.userId !== String(userId)) {
      return res.status(403).json({
        error: "Unauthorized: You can only delete your own messages.",
      });
    }

    await prisma.message.delete({
      where: { id: messageId },
    });

    await publish({ type: "MESSAGE_DELETED", conversationId: messageItem.conversationId, messageId });
    return res.status(200).json({ message: "Message deleted successfully." });
  } catch (error) {
    console.error("Failed to delete message:", error);
    return res
      .status(500)
      .json({ error: "Internal server error deleting message." });
  }
};

export const editMessage = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const rawMessageId = req.params.messageId || req.body.messageId;
    const userId = getUserId(req);
    const { text } = req.body;

    if (!userId || !rawMessageId) {
      return res
        .status(401)
        .json({ error: "Unauthorized session or missing message ID." });
    }

    if (!text || !text.trim()) {
      return res
        .status(400)
        .json({ error: "Message content cannot be empty." });
    }

    const messageId = String(rawMessageId);

    const messageItem = await prisma.message.findFirst({
      where: { id: messageId, conversation: { members: { some: { userId } } } },
    });

    if (!messageItem) {
      return res.status(404).json({ error: "Message not found." });
    }

    if (messageItem.userId !== String(userId)) {
      return res.status(403).json({
        error: "Unauthorized: You can only edit your own messages.",
      });
    }

    const updatedMessage = await prisma.message.update({
      where: { id: messageId },
      data: {
        text: text.trim(),
        isEdited: true,
      },
    });

    await publish({ type: "MESSAGE_EDITED", conversationId: messageItem.conversationId, messageId });
    return res.status(200).json({
      message: "Message updated successfully.",
      data: updatedMessage,
    });
  } catch (error) {
    console.error("Failed to edit message:", error);
    return res
      .status(500)
      .json({ error: "Internal server error editing message." });
  }
};

export async function updateMessageAction(req: AuthenticatedRequest, res: Response) {
  const messageId = String(req.params.messageId);
  const userId = req.user.userId;
  const pin = req.path.endsWith("/pin");
  const { emoji, isPinned } = req.body ?? {};
  if (pin ? typeof isPinned !== "boolean" : typeof emoji !== "string" || !emoji.trim() || emoji.length > 32) {
    return res.status(400).json({ error: "Invalid message action." });
  }
  const found = await prisma.$transaction(async tx => {
    // Serialize simultaneous toggles on the same message, including a user's first reaction.
    const [message] = await tx.$queryRaw<{ conversationId: string }[]>`
      SELECT m."conversationId" FROM "Message" m JOIN "ConversationMember" cm
      ON cm."conversationId" = m."conversationId"
      WHERE m.id = ${messageId} AND cm."userId" = ${userId} FOR UPDATE OF m`;
    if (!message) return false;
    if (pin) {
      await tx.message.update({ where: { id: messageId }, data: { isPinned } });
    } else {
      const where = { messageId_userId: { messageId, userId } };
      const previous = await tx.messageReaction.findUnique({ where });
      if (previous?.emoji === emoji) await tx.messageReaction.delete({ where });
      else await tx.messageReaction.upsert({ where, create: { messageId, userId, emoji }, update: { emoji } });
    }
    await publish({ type: "MESSAGE_UPDATED", conversationId: message.conversationId, messageId }, tx);
    return true;
  });
  return found ? res.json({ success: true }) : res.status(404).json({ error: "Message not found." });
}
