import { NextRequest, NextResponse } from "next/server";
import { correlationId, tokMetricErrorResponse } from "@/lib/tokmetric/security";
import { db } from "@/lib/db";
import { requireSocialConnectorSession, tokMetricConnectorDatabase } from "@/lib/social-media/connector-authority";
import { getBufferPostReviewConfig } from "@/lib/social-media/providers/buffer/tiktok-post-review";
import { getBufferConsentPreviewConfig } from "@/lib/social-media/providers/buffer/tiktok-consent-preview-config";
import { getVideoPublishingContext } from "@/lib/tokmetric/publishing/service";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const cid = correlationId(request);
  try {
    const session = await requireSocialConnectorSession(request, true);
    const scopedDatabase = tokMetricConnectorDatabase(session);
    const context = await getVideoPublishingContext(session, scopedDatabase ?? db);
    const preview = getBufferConsentPreviewConfig();
    const bufferConsent = scopedDatabase && preview &&
      context.workspaces.some(workspace => workspace.id === preview.workspaceId && !workspace.publishingDisabled && !workspace.globalEmergencyLock)
      ? { workspaceId: preview.workspaceId, handle: preview.handle } : undefined;
    return NextResponse.json(
      { ok: true, correlationId: cid, data: { ...context, bufferConsent, bufferPostReview: Boolean(bufferConsent && getBufferPostReviewConfig()) } },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    return tokMetricErrorResponse(error, cid);
  }
}
