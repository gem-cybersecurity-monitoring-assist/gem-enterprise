import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { tokMetricConnectorDatabase } from "@/lib/social-media/connector-authority";
import { bufferPostReviewInput, getBufferPostReviewConfig, prepareBufferPostReview } from "@/lib/social-media/providers/buffer/tiktok-post-review";
import { correlationId, parseJson, requireSameOriginRequest, TokMetricError, tokMetricErrorResponse } from "@/lib/tokmetric/security";

export async function POST(request: NextRequest) {
  const cid = correlationId(request);
  try {
    requireSameOriginRequest(request);
    const config = getBufferPostReviewConfig();
    if (!config) throw new TokMetricError(404, "BUFFER_POST_REVIEW_DISABLED", "The Buffer post review preview is unavailable.");
    const session = await getSessionFromRequest(request);
    if (!session || !Number.isSafeInteger(session.sessionVersion)) {
      throw new TokMetricError(401, "UNAUTHENTICATED", "Authentication is required.");
    }
    const database = tokMetricConnectorDatabase(session);
    if (!database) throw new TokMetricError(503, "BUFFER_POST_REVIEW_AUTHORITY_UNVERIFIED", "The preview workspace is unavailable.");
    const input = await parseJson(request, bufferPostReviewInput);
    const data = await prepareBufferPostReview(database, {
      ...config, actor: { userId: session.userId, sessionVersion: session.sessionVersion! },
    }, input);
    if (!data) throw new TokMetricError(409, "BUFFER_POST_REVIEW_NOT_READY", "The selected video, caption, posting time or permissions could not be verified.");
    return NextResponse.json({ ok: true, correlationId: cid, data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return tokMetricErrorResponse(error, cid);
  }
}
