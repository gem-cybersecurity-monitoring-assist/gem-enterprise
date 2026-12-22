import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { tokMetricConnectorDatabase } from "@/lib/social-media/connector-authority";
import { bufferUploadConsentInput, recordBufferUploadConsent } from "@/lib/social-media/providers/buffer/tiktok-upload-consent";
import { getBufferConsentPreviewConfig } from "@/lib/social-media/providers/buffer/tiktok-consent-preview-config";
import { correlationId, parseJson, requireSameOriginRequest, TokMetricError, tokMetricErrorResponse } from "@/lib/tokmetric/security";

export async function POST(request: NextRequest) {
  const cid = correlationId(request);
  const preview = getBufferConsentPreviewConfig();
  const enabled = () => !!getBufferConsentPreviewConfig();
  try {
    requireSameOriginRequest(request);
    if (!preview) throw new TokMetricError(404, "BUFFER_UPLOAD_CONSENT_DISABLED", "Buffer upload preparation is unavailable.");
    const session = await getSessionFromRequest(request);
    if (!session || !Number.isSafeInteger(session.sessionVersion)) {
      throw new TokMetricError(401, "UNAUTHENTICATED", "Authentication is required.");
    }
    const database = tokMetricConnectorDatabase(session);
    const { workspaceId, organizationId } = preview;
    const encodedKey = process.env.TOKMETRIC_BUFFER_CONSENT_SIGNING_KEY?.trim() ?? "";
    if (!database || !/^[0-9a-f]{64}$/i.test(encodedKey)) {
      throw new TokMetricError(503, "BUFFER_CONSENT_AUTHORITY_UNVERIFIED", "The preview workspace is not configured.");
    }
    const body = await parseJson(request, bufferUploadConsentInput);
    const data = await recordBufferUploadConsent(database, {
      workspaceId, organizationId, enabled, signingKey: Buffer.from(encodedKey, "hex"),
      actor: { userId: session.userId, sessionVersion: session.sessionVersion! },
    }, body);
    if (!data) throw new TokMetricError(403, "BUFFER_CONSENT_NOT_RECORDED", "The selected video cannot be approved for transfer.");
    return NextResponse.json({ ok: true, correlationId: cid, data }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return tokMetricErrorResponse(error, cid);
  }
}
