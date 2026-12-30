import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  correlationId,
  parseJson,
  requirePermission,
  requireActiveTokMetricSession,
  requireSameOriginRequest,
  requireWorkspaceAccess,
  TokMetricError,
  tokMetricErrorResponse,
} from "@/lib/tokmetric/security";
import {
  initializeVideoPublish,
  type InitializeVideoPublishInput,
} from "@/lib/tokmetric/publishing/service";

import {
  isTokMetricClaimPreviewEnabled,
  readTokMetricClaimEvidence,
} from "@/lib/tokmetric/publishing/gateway-claim-preview";
import { getNativeGatewayAuthority } from "@/lib/tokmetric/publishing/native-gateway-store";
import { calculateTikTokChunkPlan } from "@/lib/tokmetric/publishing/types";

const fileSchema = z.object({
  name: z.string().min(1).max(255),
  mimeType: z.enum(["video/mp4", "video/quicktime", "video/webm"]),
  size: z.number().int().positive().max(4 * 1024 * 1024 * 1024),
  checksumSha256: z.string().regex(/^[a-f0-9]{64}$/i),
  durationSec: z.number().positive().max(600).optional(),
});

const schema = z.object({
  workspaceId: z.string().min(1),
  contentId: z.string().min(1),
  mediaAssetId: z.string().min(1),
  connectorId: z.string().min(1),
  title: z.string().max(2200),
  privacyLevel: z.enum(["PUBLIC_TO_EVERYONE", "MUTUAL_FOLLOW_FRIENDS", "FOLLOWER_OF_CREATOR", "SELF_ONLY"]),
  disableComment: z.boolean(),
  disableDuet: z.boolean(),
  disableStitch: z.boolean(),
  videoCoverTimestampMs: z.number().int().nonnegative().optional(),
  brandContentToggle: z.boolean(),
  brandOrganicToggle: z.boolean(),
  isAigc: z.boolean(),
  source: z.enum(["FILE_UPLOAD", "PULL_FROM_URL"]),
  file: fileSchema.optional(),
  videoUrl: z.string().url().max(2048).optional(),
  consentToUpload: z.literal(true),
  rightsConfirmed: z.literal(true),
  musicRightsConfirmed: z.literal(true),
  processingNoticeAccepted: z.literal(true),
});

type VideoInitPayload = Omit<
  InitializeVideoPublishInput,
  "actorId" | "correlationId" | "idempotencyKey"
>;

const previewId = z.string().min(1).max(128);
const signedPreviewSchema = schema.extend({
  workspaceId: previewId,
  contentId: previewId,
  mediaAssetId: previewId,
  connectorId: previewId,
  contentVersionId: previewId,
  approvalId: previewId,
  objectHash: z.string().regex(/^[a-f0-9]{64}$/),
  source: z.literal("FILE_UPLOAD"),
  videoUrl: z.never().optional(),
  file: fileSchema.extend({ durationSec: z.number().positive().max(600) }).strict(),
}).strict();

async function readSignedInitializationPreview(request: NextRequest, cid: string, mode: string) {
  // Explicit requests for a preview must never fall through to publishing.
  if (mode !== "1" || !isTokMetricClaimPreviewEnabled() ||
      process.env.TOKMETRIC_SIGNED_INIT_PREVIEW_ENABLED !== "true") {
    throw new TokMetricError(404, "SIGNED_INIT_PREVIEW_DISABLED", "Publishing preview is unavailable.");
  }
  const body = await parseJson(request, signedPreviewSchema);
  const workspace = process.env.TOKMETRIC_DIRECT_POST_CLAIM_PREVIEW_WORKSPACE_ID?.trim();
  if (body.workspaceId !== workspace) {
    throw new TokMetricError(403, "CLAIM_PREVIEW_WORKSPACE_FORBIDDEN", "This workspace is not enabled for claim preview.");
  }
  const { database, actorId, sessionVersion } = await getNativeGatewayAuthority(request, body.workspaceId);
  // Synthetic private-only creator profile. This is not TikTok's current setting.
  if (body.privacyLevel !== "SELF_ONLY" || body.brandContentToggle ||
      !body.disableComment || !body.disableDuet || !body.disableStitch ||
      body.file.durationSec > 60 ||
      (body.videoCoverTimestampMs != null && body.videoCoverTimestampMs >= body.file.durationSec * 1000)) {
    throw new TokMetricError(400, "FIXTURE_CREATOR_SETTINGS_MISMATCH", "Use the private test profile settings and a valid video duration and cover.");
  }
  try {
    calculateTikTokChunkPlan(body.file.size);
  } catch {
    throw new TokMetricError(400, "INVALID_VIDEO_SIZE", "Video size is invalid.");
  }
  const evidence = await readTokMetricClaimEvidence(database, {
    actorId, sessionVersion, workspaceId: body.workspaceId, connectorId: body.connectorId,
    contentId: body.contentId, versionId: body.contentVersionId, approvalId: body.approvalId,
    assetId: body.mediaAssetId, objectHash: body.objectHash, checksum: body.file.checksumSha256.toLowerCase(),
  });
  if (!evidence || evidence.fileSize !== body.file.size || evidence.mimeType !== body.file.mimeType) {
    throw new TokMetricError(409, "VIDEO_FILE_VERSION_MISMATCH", "The selected file does not match the exact approved video asset.");
  }
  if (evidence.publishLocked) {
    throw new TokMetricError(423, "TOKMETRIC_NATIVE_CLAIM_DENIED", "Publishing is locked for this workspace.");
  }
  return NextResponse.json({ ok: true, correlationId: cid, data: {
    mode: "read_only_fixture", evidenceMatched: true, settingsSource: "synthetic_private_profile",
    reserved: false, uploaded: false, published: false,
  } }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const cid = correlationId(request);
  try {
    requireSameOriginRequest(request);
    const preview = request.headers.get("x-tokmetric-publish-preview");
    if (preview !== null) return await readSignedInitializationPreview(request, cid, preview);
    const session = await requireActiveTokMetricSession(request);
    const body = await parseJson(request, schema) as VideoInitPayload;
    const membership = await requireWorkspaceAccess(body.workspaceId, session);
    requirePermission(membership, "publish", "content");

    if (body.brandContentToggle && body.privacyLevel === "SELF_ONLY") {
      throw new TokMetricError(
        400,
        "BRANDED_CONTENT_REQUIRES_VISIBLE_PRIVACY",
        "Branded content cannot be posted with SELF ONLY visibility.",
      );
    }

    const idempotencyKey = request.headers.get("idempotency-key");
    if (!idempotencyKey || idempotencyKey.length > 200) {
      return NextResponse.json(
        { ok: false, error: { code: "IDEMPOTENCY_KEY_REQUIRED", message: "A valid Idempotency-Key header is required.", correlationId: cid } },
        { status: 400 },
      );
    }

    const input: InitializeVideoPublishInput = {
      ...body,
      actorId: session.userId,
      correlationId: cid,
      idempotencyKey,
    };

    const result = await initializeVideoPublish(input);
    return NextResponse.json(
      { ok: true, correlationId: cid, data: result },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return tokMetricErrorResponse(error, cid);
  }
}
