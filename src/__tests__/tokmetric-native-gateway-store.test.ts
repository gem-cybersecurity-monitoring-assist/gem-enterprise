import { Prisma } from "@prisma/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/social-media/connector-authority", () => ({
  requireSocialConnectorSession: vi.fn(),
  requireSocialConnectorWorkspace: vi.fn(),
  tokMetricConnectorDatabase: vi.fn(),
}));
import { createNativeGatewayStore } from "@/lib/tokmetric/publishing/native-gateway-store";

const input = {
  workspaceId: "workspace", idempotencyKey: "fixture:intent", requestHash: "digest",
  connectorId: "connector", contentId: "content", versionId: "version", approvalId: "approval",
  assetId: "asset", objectHash: "object", checksum: "checksum",
};

function fixture() {
  const tx = {
    $queryRaw: vi.fn().mockResolvedValueOnce([{ publishLocked: false }]).mockResolvedValueOnce([{ id: "inserted" }]),
    jobAttempt: { create: vi.fn().mockResolvedValue({}) },
    publishJob: { findUnique: vi.fn(), updateMany: vi.fn(), findFirst: vi.fn() },
  };
  const transact = vi.fn((work: (value: typeof tx) => unknown) => work(tx));
  const read = vi.fn();
  const authority = { workspaceId: "workspace", actorId: "actor", sessionVersion: 3,
    database: { $transaction: transact, $queryRaw: read } as unknown as Parameters<typeof createNativeGatewayStore>[0]["database"],
  };
  return { store: createNativeGatewayStore(authority), tx, transact, read };
}

describe("TokMetric native gateway database adapter", () => {
  beforeEach(() => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("TOKMETRIC_NATIVE_STORE_FIXTURE_ENABLED", "true");
    vi.stubEnv("TOKMETRIC_DIRECT_POST_CLAIM_PREVIEW_WORKSPACE_ID", "workspace");
    vi.stubEnv("TOKMETRIC_LIVE_PUBLISHING_ENABLED", "false");
    vi.stubEnv("TOKMETRIC_SANDBOX_PUBLISHING_ENABLED", "false");
  });
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ["VERCEL_ENV", "production"], ["TOKMETRIC_NATIVE_STORE_FIXTURE_ENABLED", "false"],
    ["TOKMETRIC_DIRECT_POST_CLAIM_PREVIEW_WORKSPACE_ID", "wrong"],
    ["TOKMETRIC_LIVE_PUBLISHING_ENABLED", "true"], ["TOKMETRIC_SANDBOX_PUBLISHING_ENABLED", "true"],
  ])("does not open a transaction with %s=%s", async (key, value) => {
    vi.stubEnv(key, value);
    const {store, transact} = fixture();
    await expect(store.reserve(input)).rejects.toMatchObject({code: "TOKMETRIC_NATIVE_STORE_DISABLED"});
    expect(transact).not.toHaveBeenCalled();
  });

  it("rejects non-fixture keys and a different workspace before database work", async () => {
    const {store, transact} = fixture();
    await expect(store.reserve({...input, idempotencyKey:"real-key"})).rejects.toMatchObject({code:"TOKMETRIC_FIXTURE_KEY_REQUIRED"});
    await expect(store.reserve({...input,workspaceId:"other"})).rejects.toMatchObject({code:"WORKSPACE_FORBIDDEN"});
    expect(transact).not.toHaveBeenCalled();
  });

  it("rechecks signed-in approval in the transaction and reserves a fixture-only job", async () => {
    const {store, tx, transact} = fixture();
    expect(await store.reserve(input)).toMatchObject({kind:"claimed",jobId:expect.stringMatching(/^fixture-job-/)});
    expect(transact).toHaveBeenCalledWith(expect.any(Function), {isolationLevel:"Serializable"});
    expect(tx.$queryRaw.mock.calls[0].slice(1,3)).toEqual(["actor",3]);
    expect(tx.jobAttempt.create).toHaveBeenCalledWith({data:expect.objectContaining({
      attempt:1, safeMetadata:expect.objectContaining({event:"native_fixture_claimed",approvalId:input.approvalId}),
    })});
  });

  it("blocks stale or locked evidence before allocating any job", async () => {
    const {store,tx} = fixture();
    tx.$queryRaw.mockReset().mockResolvedValue([{publishLocked:true}]);
    await expect(store.reserve(input)).rejects.toMatchObject({code:"TOKMETRIC_NATIVE_CLAIM_DENIED"});
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.jobAttempt.create).not.toHaveBeenCalled();
  });

  it("does not allocate a second attempt for an exact duplicate", async () => {
    const {store,tx} = fixture();
    tx.$queryRaw.mockReset().mockResolvedValueOnce([{publishLocked:false}]).mockResolvedValueOnce([]);
    tx.publishJob.findUnique.mockResolvedValue({
      ...input, requestedById:"actor", contentVersionId:input.versionId,
      attempts:[{safeMetadata:{...input,event:"native_fixture_claimed"}}],
    });
    expect(await store.reserve(input)).toEqual({kind:"duplicate"});
    expect(tx.jobAttempt.create).not.toHaveBeenCalled();
  });

  it("only retries known serialization conflicts", async () => {
    const {store,transact} = fixture();
    transact.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError("fixture serialization conflict",{
      code:"P2034", clientVersion:"test",
    }));
    expect(await store.reserve(input)).toMatchObject({kind:"claimed"});
    expect(transact).toHaveBeenCalledTimes(2);
  });

  it("reads fixture recovery from the same project without exposing a credential or asserting delivery", async () => {
    const {store, read, transact} = fixture();
    const jobId = "fixture-job-00000000-0000-0000-0000-000000000001";
    read.mockResolvedValue([{internalState:"RUNNING", externalState:"UPLOAD_INITIALIZED",
      hasFixtureReceipt:true, credentialReferencePresent:true, credentialReferenceFresh:true,
      secretRef:"must-not-be-returned"}]);
    expect(await store.readFixtureRecovery({jobId, environment:"sandbox"})).toEqual({
      internalState:"RUNNING",externalState:"UPLOAD_INITIALIZED",hasFixtureReceipt:true,
      credentialReferencePresent:true,credentialReferenceFresh:true,
      credentialGrantVerified:false,providerQueried:false,published:false,
    });
    expect(read.mock.calls[0].slice(1)).toEqual(["actor",3,"oauth:sandbox",jobId,"workspace","actor"]);
    const sql = read.mock.calls[0][0].join("?");
    expect(sql).toContain('u."sessionVersion"');
    expect(sql).toContain('t."workspaceId" = w.id');
    expect(sql).toContain('j."requestedById"');
    expect(sql).not.toContain('"secretRef"');
    expect(transact).not.toHaveBeenCalled();
  });

  it("rejects non-fixture or disabled recovery and treats missing scoped rows as unavailable", async () => {
    const {store, read} = fixture();
    const jobId = "fixture-job-00000000-0000-0000-0000-000000000001";
    await expect(store.readFixtureRecovery({jobId:"real-job", environment:"production"}))
      .rejects.toMatchObject({code:"TOKMETRIC_FIXTURE_KEY_REQUIRED"});
    vi.stubEnv("TOKMETRIC_LIVE_PUBLISHING_ENABLED","true");
    await expect(store.readFixtureRecovery({jobId, environment:"production"}))
      .rejects.toMatchObject({code:"TOKMETRIC_NATIVE_STORE_DISABLED"});
    expect(read).not.toHaveBeenCalled();
    vi.stubEnv("TOKMETRIC_LIVE_PUBLISHING_ENABLED","false");
    read.mockResolvedValue([]);
    expect(await store.readFixtureRecovery({jobId, environment:"production"})).toBeNull();
  });

  it("binds receipt updates to fixture job, workspace, actor, and an empty receipt", async () => {
    const {store,tx,transact} = fixture();
    const jobId="fixture-job-00000000-0000-0000-0000-000000000001";
    await expect(store.recordFixtureReceipt({jobId:"another-job",fixtureReceipt:"fixture-ok"}))
      .rejects.toMatchObject({code:"TOKMETRIC_FIXTURE_RECEIPT_REQUIRED"});
    expect(transact).not.toHaveBeenCalled();
    tx.publishJob.updateMany.mockResolvedValue({count:0});
    tx.publishJob.findFirst.mockResolvedValue({externalRequestId:"fixture-previous"});
    expect(await store.recordFixtureReceipt({jobId,fixtureReceipt:"fixture-different"})).toBe("not_saved");
    expect(tx.publishJob.updateMany).toHaveBeenCalledWith({
      where:expect.objectContaining({id:jobId,workspaceId:"workspace",requestedById:"actor",
        idempotencyKey:{startsWith:"fixture:"},externalRequestId:null,externalState:"UNKNOWN",
      }),
      data:{externalRequestId:"fixture-different",externalState:"UPLOAD_INITIALIZED"},
    });
  });
});
