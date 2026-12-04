import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  correlationId, parseJson, requirePermission, requireSameOriginRequest, TokMetricError, tokMetricErrorResponse,
} from "@/lib/tokmetric/security";
import {
  requireSocialConnectorSession, requireSocialConnectorWorkspace, tokMetricConnectorDatabase,
} from "@/lib/social-media/connector-authority";
import { preflightBufferTikTok } from "@/lib/social-media/providers/buffer/tiktok-preflight";

const requestSchema = z.object({ workspaceId: z.string().min(1).max(256) }).strict();

export async function POST(request: NextRequest) {
  const cid = correlationId(request);
  try {
    requireSameOriginRequest(request);
    const session = await requireSocialConnectorSession(request, true);
    const { workspaceId } = await parseJson(request, requestSchema);
    const scoped = tokMetricConnectorDatabase(session);
    if (session.authSource === "supabase_gateway" && !scoped) {
      throw new TokMetricError(503, "BUFFER_WORKSPACE_AUTHORITY_UNVERIFIED", "The workspace authority is unavailable.");
    }
    const membership = await requireSocialConnectorWorkspace(workspaceId, session, scoped);
    // No implicit administrator or cross-tenant fallback for this integration.
    if (!membership || membership.status !== "active") {
      throw new TokMetricError(403, "WORKSPACE_FORBIDDEN", "An active workspace membership is required.");
    }
    requirePermission(membership, "publish", "content");

    const data = process.env.TOKMETRIC_BUFFER_PREFLIGHT_ENABLED === "true" &&
      workspaceId === process.env.TOKMETRIC_BUFFER_WORKSPACE_ID?.trim()
      ? await preflightBufferTikTok({
        apiKey: process.env.TOKMETRIC_BUFFER_API_KEY ?? "",
        organizationId: process.env.TOKMETRIC_BUFFER_ORGANIZATION_ID ?? "",
        channelId: process.env.TOKMETRIC_BUFFER_TIKTOK_CHANNEL_ID ?? "",
        serviceId: process.env.TOKMETRIC_BUFFER_TIKTOK_SERVICE_ID ?? "",
      })
      : { status: "blocked", reason: "not_configured", publishingEnabled: false };
    return NextResponse.json({ ok: true, correlationId: cid, data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return tokMetricErrorResponse(error, cid);
  }
}
