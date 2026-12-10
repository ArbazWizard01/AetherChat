BEGIN;
-- Existing group receipts identified no individual reader. Keep that distinction
-- until each member opens their chat. Newly added members start at join time.
ALTER TABLE "ConversationMember" ADD COLUMN "lastReadAt" TIMESTAMP(3);
ALTER TABLE "ConversationMember" ALTER COLUMN "lastReadAt" SET DEFAULT CURRENT_TIMESTAMP;
COMMIT;
