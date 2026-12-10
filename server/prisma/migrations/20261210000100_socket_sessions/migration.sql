BEGIN;
-- CreateTable
CREATE TABLE "SocketSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "conversationId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SocketSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SocketSession_userId_expiresAt_idx" ON "SocketSession"("userId", "expiresAt");

-- CreateIndex
CREATE INDEX "SocketSession_expiresAt_idx" ON "SocketSession"("expiresAt");

-- AddForeignKey
ALTER TABLE "SocketSession" ADD CONSTRAINT "SocketSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
COMMIT;
