-- Dashboard-managed client activation pages (e.g. /client/leonard,
-- managed from /app/admin/client-activation).
-- Owner activation step: apply this migration to the production database.
-- Until then the public page serves built-in defaults and dashboard saves
-- fail honestly with CLIENT_ACTIVATION_STORAGE_NOT_READY.
CREATE TABLE IF NOT EXISTS "client_activation_pages" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "clientName" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'NOT_CONFIGURED',
    "noticeTitle" TEXT NOT NULL,
    "noticeBody" TEXT NOT NULL,
    "pendingTitle" TEXT NOT NULL,
    "pendingBody" TEXT NOT NULL,
    "closureTitle" TEXT NOT NULL,
    "closureBody" TEXT NOT NULL,
    "contactEmail" TEXT NOT NULL,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "client_activation_pages_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "client_activation_pages_slug_key"
    ON "client_activation_pages"("slug");
