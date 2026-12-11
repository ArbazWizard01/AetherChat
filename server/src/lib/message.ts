import type { Prisma } from "@prisma/client";

export const messageDetails = {
  user: { select: { username: true, avatarUrl: true } },
  replyTo: { select: { id: true, text: true, user: { select: { username: true } } } },
  reactions: { select: { emoji: true, user: { select: { username: true } } } },
} satisfies Prisma.MessageInclude;

export function formatMessage(msg: Prisma.MessageGetPayload<{ include: typeof messageDetails }>) {
  const reactions: Record<string, string[]> = Object.create(null);
  for (const { emoji, user } of msg.reactions) (reactions[emoji] ??= []).push(user.username);
  return {
    id: msg.id, conversationId: msg.conversationId, userId: msg.userId, clientMsgId: msg.clientMsgId,
    user: msg.user.username, avatarUrl: msg.user.avatarUrl, timeStamp: msg.createdAt,
    text: msg.text, status: msg.status, type: msg.isSystem ? "SYSTEM" : "USER",
    isSystem: msg.isSystem, isEdited: msg.isEdited, isPinned: msg.isPinned, reactions,
    replyTo: msg.replyTo && { id: msg.replyTo.id, text: msg.replyTo.text, user: msg.replyTo.user.username },
  };
}
