import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  requireSocialConnectorSession,
  requireSocialConnectorWorkspace,
  tokMetricConnectorDatabase,
} from "@/lib/social-media/connector-authority";
import {
  isTokMetricClaimPreviewEnabled,
  readTokMetricClaimEvidence,
} from "@/lib/tokmetric/publishing/gateway-claim-preview";
import {
  correlationId,
  parseJson,
  requirePermission,
  requireSameOriginRequest,
  TokMetricError,
  tokMetricErrorResponse,
} from "@/lib/tokmetric/security";

const id = z.string().min(1).max(128);
const sha256 = z.string().regex(/^[a-f0-9]{64}$/);
const schema = z.object({
  workspaceId: id, connectorId: id, contentId: id, versionId: id,
  approvalId: id, assetId: id, checksum: sha256, objectHash: sha256,
}).strict();

type ClaimPreviewPayload = Omit<Parameters<typeof readTokMetricClaimEvidence>[1], "actorId" | "sessionVersion">;

export async function POST(request: NextRequest) {
  const cid = correlationId(request);
  try {
    if (!isTokMetricClaimPreviewEnabled()) {
      throw new TokMetricError(404, "DIRECT_POST_CLAIM_PREVIEW_DISABLED", "Claim preview is unavailable.");
    }
    requireSameOriginRequest(request);
    const session = await requireSocialConnectorSession(request, true);
    const workspace = process.env.TOKMETRIC_DIRECT_POST_CLAIM_PREVIEW_WORKSPACE_ID?.trim();
    const input = await parseJson(request, schema) as ClaimPreviewPayload;
    if (input.workspaceId !== workspace) {
      throw new TokMetricError(403, "CLAIM_PREVIEW_WORKSPACE_FORBIDDEN", "This workspace is not enabled for claim preview.");
    }
    const sessionVersion = session.sessionVersion;
    const database = tokMetricConnectorDatabase(session);
    if (session.authSource !== "supabase_gateway" || !database ||
        typeof sessionVersion !== "number" || !Number.isSafeInteger(sessionVersion) || sessionVersion < 0) {
      throw new TokMetricError(503, "CLAIM_PREVIEW_BACKEND_REQUIRED", "Claim preview requires a verified database for this gateway session.");
    }
    const membership = await requireSocialConnectorWorkspace(input.workspaceId, session, database);
    if (!membership) throw new TokMetricError(403, "WORKSPACE_FORBIDDEN", "Workspace membership is required.");
    requirePermission(membership, "publish", "content");
    const row = await readTokMetricClaimEvidence(database, { ...input, actorId: session.userId, sessionVersion });
    return NextResponse.json({ ok: true, correlationId: cid, data: {
      evidenceMatched: row !== null,
      workspacePublishLocked: row?.publishLocked ?? null,
      reserved: false,
      uploaded: false,
      published: false,
    } }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return tokMetricErrorResponse(error, cid);
  }
}
