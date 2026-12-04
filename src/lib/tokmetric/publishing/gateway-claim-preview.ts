import type { PrismaClient } from "@prisma/client";

type EvidenceInput = {
  workspaceId: string;
  actorId: string;
  sessionVersion: number;
  connectorId: string;
  contentId: string;
  versionId: string;
  approvalId: string;
  assetId: string;
  checksum: string;
  objectHash: string;
};

type CheckRow = { publishLocked: boolean; fileSize: number; mimeType: string };

export function isTokMetricClaimPreviewEnabled(env = process.env) {
  return env.VERCEL_ENV === "preview"
    && env.TOKMETRIC_DIRECT_POST_CLAIM_PREVIEW_ENABLED === "true"
    && Boolean(env.TOKMETRIC_DIRECT_POST_CLAIM_PREVIEW_WORKSPACE_ID?.trim())
    && env.TOKMETRIC_LIVE_PUBLISHING_ENABLED !== "true"
    && env.TOKMETRIC_SANDBOX_PUBLISHING_ENABLED !== "true";
}

/**
 * One parameterized, read-only snapshot of the records a native claim needs.
 * Use only the explicitly bound database returned by connector authority.
 * This preview neither reserves a claim nor represents consent to publish.
 */
export async function readTokMetricClaimEvidence(
  database: Pick<PrismaClient, "$queryRaw">,
  i: EvidenceInput,
): Promise<CheckRow | null> {
  const rows = await database.$queryRaw<CheckRow[]>`
    SELECT (w."globalEmergencyLock" OR w."publishingDisabled" OR w."connectorDisabled") AS "publishLocked",
      x."fileSize", x."mimeType"
    FROM public.tokmetric_workspaces w
    JOIN public.tokmetric_organizations o ON o.id = w."organizationId" AND o.status = 'active'
    JOIN public.tokmetric_workspace_members m ON m."workspaceId" = w.id AND m."userId" = ${i.actorId} AND m.status = 'active'
    JOIN public.users u ON u.id = m."userId" AND u."isActive" AND u.status = 'active' AND u."sessionVersion" = ${i.sessionVersion}
    JOIN public.tokmetric_roles r ON r.id = m."roleId" AND r."workspaceId" = w.id
    JOIN public.tokmetric_permissions p ON p."roleId" = r.id AND p.action = 'publish' AND p.scope IN ('content', '*')
    JOIN public.tokmetric_connectors t ON t.id = ${i.connectorId} AND t."workspaceId" = w.id
      AND t.provider = 'TIKTOK_CONTENT_POSTING_API' AND t.state = 'CONNECTED'
      AND t."disabledAt" IS NULL AND 'video.publish' = ANY (t."grantedScopes")
    JOIN public.tokmetric_contents c ON c.id = ${i.contentId} AND c."workspaceId" = w.id AND c.state = 'APPROVED'
    JOIN public.tokmetric_content_versions v ON v.id = ${i.versionId} AND v."contentId" = c.id
      AND v.id = c."currentVersionId" AND v."objectHash" = ${i.objectHash}
    JOIN public.tokmetric_approval_requests a ON a.id = ${i.approvalId} AND a."workspaceId" = w.id AND a."contentId" = c.id
      AND a."contentVersionId" = v.id AND a."objectHash" = v."objectHash" AND a.action = 'publish_content'
      AND a.state = 'APPROVED' AND a."requestedById" IS NOT NULL AND (a."expiresAt" IS NULL OR a."expiresAt" > CURRENT_TIMESTAMP)
      AND NOT EXISTS (
        SELECT 1 FROM public.tokmetric_approval_requests newer
        WHERE newer."workspaceId" = a."workspaceId" AND newer."contentId" = a."contentId"
          AND newer."contentVersionId" = a."contentVersionId" AND newer."objectHash" = a."objectHash"
          AND newer.action = a.action AND (newer."createdAt", newer.id) > (a."createdAt", a.id)
      )
    JOIN LATERAL (
      SELECT d."actorId", d.decision, d."objectHash"
      FROM public.tokmetric_approval_decisions d
      WHERE d."approvalRequestId" = a.id ORDER BY d."createdAt" DESC, d.id DESC LIMIT 1
    ) d ON d.decision = 'approve' AND d."objectHash" = a."objectHash" AND d."actorId" <> a."requestedById"
    JOIN public.tokmetric_media_assets x ON x.id = ${i.assetId} AND x."workspaceId" = w.id
      AND x.id = ANY (v."mediaAssetIds") AND x.checksum = ${i.checksum}
    WHERE w.id = ${i.workspaceId}
    LIMIT 1
  `;
  return rows[0] ?? null;
}
