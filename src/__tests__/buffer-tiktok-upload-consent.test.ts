import { type Prisma, type PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { createBufferUploadConsentCheck, recordBufferUploadConsent } from "@/lib/social-media/providers/buffer/tiktok-upload-consent";

const start = Date.parse("2030-01-01T12:00:00Z");
const input = { mediaAssetId: "video", sha256: "c".repeat(64), consentToTransferThisFileToBuffer: true as const };
const facts = { workspaceId: "workspace", organizationId: "buffer-org", actor: { userId: "owner", sessionVersion: 3 } };

function fixture() {
  let saved: { safeMetadata: unknown } | null = null;
  const tx = {
    workspaceMember: { findFirst: vi.fn<() => Promise<{id: string} | null>>(async () => ({ id: "member" })) },
    mediaAsset: { findFirst: vi.fn(async () => ({ id: "video", fileSize: 16_000, mimeType: "video/mp4" })) },
    auditEvent: {
      create: vi.fn(async (input: { data: { safeMetadata: unknown } }) => { saved = input.data; }),
      findMany: vi.fn(async () => saved ? [saved] : []),
    },
  };
  const database = { $transaction: vi.fn(async (work: (t: typeof tx) => Promise<unknown>) => work(tx)) };
  const policy = { ...facts, signingKey: new Uint8Array(32).fill(7), enabled: vi.fn(() => true), now: vi.fn(() => start) };
  const create = (candidate = input) => recordBufferUploadConsent(database as unknown as PrismaClient, policy, candidate);
  const verify = (authorizationId: string, changes: Record<string, string | number> = {}) =>
    createBufferUploadConsentCheck(policy)(tx as unknown as Prisma.TransactionClient, {
      workspaceId: facts.workspaceId, organizationId: facts.organizationId, mediaAssetId: input.mediaAssetId,
      authorizationId, sha256: input.sha256, size: 16_000, mimeType: "video/mp4", ...changes,
    });
  return { tx, policy, create, verify, getSaved: () => saved };
}

describe("Buffer TikTok upload-only consent", () => {
  it("records a short-lived signed grant without uploading or scheduling", async () => {
    const f = fixture();
    const out = await f.create();
    expect(out).toMatchObject({ uploaded: false, scheduled: false, expiresAt: "2030-01-01T12:15:00.000Z" });
    expect(out).not.toHaveProperty("signature");
    expect(out).not.toHaveProperty("apiKey");
    expect(await f.verify(out!.authorizationId)).toEqual(new Date(out!.expiresAt));
  });

  it("rejects an altered owned asset or an inactive/revoked membership", async () => {
    const f = fixture();
    const out = await f.create();
    f.tx.mediaAsset.findFirst.mockResolvedValueOnce({ id: "video", fileSize: 17_000, mimeType: "video/mp4" });
    expect(await f.verify(out!.authorizationId)).toBeNull();
    f.tx.workspaceMember.findFirst.mockResolvedValueOnce(null);
    expect(await f.verify(out!.authorizationId)).toBeNull();
  });

  it("does not accept a different organization, digest, or expired grant", async () => {
    const f = fixture();
    const out = await f.create();
    expect(await f.verify(out!.authorizationId, { organizationId: "other" })).toBeNull();
    expect(await f.verify(out!.authorizationId, { sha256: "f".repeat(64) })).toBeNull();
    f.policy.now.mockReturnValue(start + 900_000);
    expect(await f.verify(out!.authorizationId)).toBeNull();
  });

  it("does not accept fabricated metadata or a grant after session revocation", async () => {
    const f = fixture();
    const out = await f.create();
    const old = f.getSaved()!;
    f.tx.auditEvent.findMany.mockResolvedValueOnce([{ safeMetadata: { ...(old.safeMetadata as object), signature: "f".repeat(64) } }]);
    expect(await f.verify(out!.authorizationId)).toBeNull();
    f.policy.actor = { ...f.policy.actor, sessionVersion: 4 };
    expect(await f.verify(out!.authorizationId)).toBeNull();
  });

  it("does not write anything when disabled or missing workspace rights", async () => {
    const f = fixture();
    f.policy.enabled.mockReturnValueOnce(false);
    expect(await f.create()).toBeNull();
    f.tx.workspaceMember.findFirst.mockResolvedValueOnce(null);
    expect(await f.create()).toBeNull();
    expect(f.tx.auditEvent.create).not.toHaveBeenCalled();
  });
});
