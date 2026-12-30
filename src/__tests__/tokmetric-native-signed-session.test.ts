import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fixtureDatabaseUrl = process.env.FIXTURE_SIGNED_ROUTE_DATABASE_URL;
if (fixtureDatabaseUrl &&
    !/^postgresql:\/\/gem_fixture:[a-f0-9-]{36}@127\.0\.0\.1:[0-9]{1,5}\/postgres$/.test(fixtureDatabaseUrl)) {
  throw new Error("Signed-route proof requires a disposable loopback database");
}

const fixtureDb = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  workspaceMember: { findFirst: vi.fn() },
  $queryRaw: vi.fn(),
  $transaction: vi.fn(),
  initializeVideoPublish: vi.fn(),
}));
vi.mock("@prisma/client", async (importOriginal) => {
  const original = await importOriginal<typeof import("@prisma/client")>();
  return { ...original, PrismaClient: class FixtureClient {
    user = fixtureDb.user;
    workspaceMember = fixtureDb.workspaceMember;
    $queryRaw = fixtureDb.$queryRaw;
    $transaction = fixtureDb.$transaction;
  } };
});
vi.mock("@/lib/db", () => ({ db: {
  user: { findUnique: () => { throw new Error("Unexpected shared database access"); } },
  workspaceMember: { findFirst: () => { throw new Error("Unexpected shared database access"); } },
} }));

vi.mock("@/lib/tokmetric/publishing/service", () => ({ initializeVideoPublish: fixtureDb.initializeVideoPublish }));
import { POST } from "@/app/api/tokmetric/publishing/claim-preview/route";
import { POST as initialize } from "@/app/api/tokmetric/publishing/init/route";
import { SESSION_COOKIE } from "@/lib/auth";
import { wrapGatewayToken } from "@/lib/supabase-gateway";
import { getNativeGatewayAuthority, createNativeGatewayStore } from "@/lib/tokmetric/publishing/native-gateway-store";
import { initializeNativeGatewayFixture } from "@/lib/tokmetric/publishing/native-gateway-fixture-initialization";
import { encryptCredential } from "@/lib/tokmetric/oauth/crypto";

const origin = "https://tokmetric-preview.example.test";
const project = "abcdefghijklmnopqrst";
const gateway = `https://${project}.supabase.co/functions/v1`;
const token = "test-only-gateway-session-token";
const workspaceId = "fixture-workspace";
const fixture = {
  workspaceId, connectorId: "connector", contentId: "content", versionId: "version",
  approvalId: "approval", assetId: "asset", checksum: "a".repeat(64), objectHash: "b".repeat(64),
};
const account = {
  id: "fixture-publisher", email: "publisher@example.test", role: "admin",
  organizationId: "fixture-org", isActive: true, status: "active", sessionVersion: 7,
};
function request(cookie?: string) {
  return new NextRequest(origin + "/api/tokmetric/publishing/claim-preview", {
    method: "POST", headers: {
      origin, "content-type": "application/json",
      ...(cookie ? { cookie: `${SESSION_COOKIE}=${cookie}` } : {}),
    }, body: JSON.stringify(fixture),
  });
}

const initFixture = {
  workspaceId, connectorId: fixture.connectorId, contentId: fixture.contentId,
  contentVersionId: fixture.versionId, mediaAssetId: fixture.assetId, approvalId: fixture.approvalId,
  objectHash: fixture.objectHash, source: "FILE_UPLOAD", privacyLevel: "SELF_ONLY",
  title: "Synthetic preview", disableComment: true, disableDuet: true, disableStitch: true,
  brandContentToggle: false, brandOrganicToggle: false, isAigc: false,
  consentToUpload: true, rightsConfirmed: true, musicRightsConfirmed: true, processingNoticeAccepted: true,
  file: { name: "fixture.mp4", mimeType: "video/mp4", size: 16, durationSec: 5, checksumSha256: fixture.checksum },
};

function initRequest(changes = {}, preview = "1") {
  return new NextRequest(origin + "/api/tokmetric/publishing/init", {
    method: "POST", headers: {
      origin, "content-type": "application/json", "x-tokmetric-publish-preview": preview,
      cookie: `${SESSION_COOKIE}=${wrapGatewayToken(token)}`,
    }, body: JSON.stringify({ ...initFixture, ...changes }),
  });
}

describe("TokMetric native preview with the real gateway session and authority path", () => {
  let transport: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("TOKMETRIC_DIRECT_POST_CLAIM_PREVIEW_ENABLED", "true");
    vi.stubEnv("TOKMETRIC_SIGNED_INIT_PREVIEW_ENABLED", "true");
    vi.stubEnv("TOKMETRIC_DIRECT_POST_CLAIM_PREVIEW_WORKSPACE_ID", workspaceId);
    vi.stubEnv("TOKMETRIC_LIVE_PUBLISHING_ENABLED", "false");
    vi.stubEnv("TOKMETRIC_SANDBOX_PUBLISHING_ENABLED", "false");
    vi.stubEnv("SOCIAL_GATEWAY_DIRECT_TRANSACTIONS_ENABLED", "true");
    vi.stubEnv("GEM_SUPABASE_GATEWAY_BASE_URL", gateway);
    vi.stubEnv("GEM_SUPABASE_GATEWAY_ANON_KEY", "fixture-only");
    vi.stubEnv("GEM_SOCIAL_POSTGRES_PRISMA_URL", `postgresql://postgres@db.${project}.supabase.co/postgres`);
    fixtureDb.user.findUnique.mockResolvedValue(account);
    fixtureDb.workspaceMember.findFirst.mockResolvedValue({
      role: { permissions: [{ action: "publish", scope: "content" }] },
    });
    fixtureDb.$queryRaw.mockResolvedValue([{ publishLocked: false, fileSize: 16, mimeType: "video/mp4" }]);
    transport = vi.fn(async (url: string, init: RequestInit) => {
      if (url !== gateway + "/gem-auth-gateway" || init.method !== "POST") {
        throw new Error("Unexpected network destination in fixture");
      }
      const body = JSON.parse(String(init.body));
      if (body.action !== "verify" || body.token !== token) return Response.json({}, { status: 401 });
      return Response.json({ session: {
        userId: account.id, email: account.email, role: account.role,
        sessionVersion: account.sessionVersion, kycStatus: "approved", entitlements: [],
      } });
    });
    vi.stubGlobal("fetch", transport);
  });
  afterEach(() => {
    expect(fixtureDb.initializeVideoPublish).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("resolves the gateway cookie, rechecks active DB membership, and reads exact approval without provider traffic", async () => {
    const result = await POST(request(wrapGatewayToken(token)));
    expect(result.status).toBe(200);
    expect(await result.json()).toMatchObject({ data: {
      evidenceMatched: true, workspacePublishLocked: false, reserved: false, uploaded: false, published: false,
    } });
    expect(transport).toHaveBeenCalledTimes(1);
    expect(fixtureDb.user.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: account.id } }));
    expect(fixtureDb.workspaceMember.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ userId: account.id, workspaceId, status: "active" }),
    }));
    expect(fixtureDb.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it("refuses a missing session before making network or database calls", async () => {
    expect((await POST(request())).status).toBe(401);
    expect(transport).not.toHaveBeenCalled();
    expect(fixtureDb.user.findUnique).not.toHaveBeenCalled();
  });

  it("refuses a rejected gateway session before using the database", async () => {
    expect((await POST(request(wrapGatewayToken(token + "-invalid")))).status).toBe(401);
    expect(transport).toHaveBeenCalledTimes(1);
    expect(fixtureDb.user.findUnique).not.toHaveBeenCalled();
  });

  it("refuses a revoked database session before reading workspace evidence", async () => {
    fixtureDb.user.findUnique.mockResolvedValue({ ...account, sessionVersion: 8 });
    const result = await POST(request(wrapGatewayToken(token)));
    expect(result.status).toBe(401);
    expect(await result.json()).toMatchObject({ error: { code: "SESSION_REVOKED" } });
    expect(fixtureDb.workspaceMember.findFirst).not.toHaveBeenCalled();
    expect(fixtureDb.$queryRaw).not.toHaveBeenCalled();
  });

  it("denies a database belonging to a different Supabase project", async () => {
    vi.stubEnv("GEM_SOCIAL_POSTGRES_PRISMA_URL", "postgresql://postgres@db.zzzzzzzzzzzzzzzzzzzz.supabase.co/postgres");
    expect((await POST(request(wrapGatewayToken(token)))).status).toBe(503);
    expect(fixtureDb.user.findUnique).not.toHaveBeenCalled();
    expect(fixtureDb.$queryRaw).not.toHaveBeenCalled();
  });

  it("denies a verified account with no active workspace membership", async () => {
    fixtureDb.workspaceMember.findFirst.mockResolvedValue(null);
    expect((await POST(request(wrapGatewayToken(token)))).status).toBe(403);
    expect(fixtureDb.$queryRaw).not.toHaveBeenCalled();
  });

  it("verifies signed-in permissions, rights and file evidence at the actual init boundary without sending", async () => {
    const response = await initialize(initRequest());
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({ data: {
      mode: "read_only_fixture", evidenceMatched: true, settingsSource: "synthetic_private_profile",
      reserved: false, uploaded: false, published: false,
    } });
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["VERCEL_ENV", "production"], ["TOKMETRIC_SIGNED_INIT_PREVIEW_ENABLED", "false"],
    ["TOKMETRIC_LIVE_PUBLISHING_ENABLED", "true"], ["TOKMETRIC_SANDBOX_PUBLISHING_ENABLED", "true"],
  ])("never falls back to live initialization with %s=%s", async (key, value) => {
    vi.stubEnv(key, value);
    expect((await initialize(initRequest())).status).toBe(404);
    expect(transport).not.toHaveBeenCalled();
  });

  it.each([
    "consentToUpload", "rightsConfirmed", "musicRightsConfirmed", "processingNoticeAccepted",
  ])("rejects missing %s before reading evidence", async (key) => {
    expect((await initialize(initRequest({ [key]: false }))).status).toBe(400);
    expect(fixtureDb.$queryRaw).not.toHaveBeenCalled();
  });

  it("rejects arbitrary preview header values instead of falling through", async () => {
    expect((await initialize(initRequest({}, "anything"))).status).toBe(404);
    expect(transport).not.toHaveBeenCalled();
  });

  it("rejects public visibility and other privileges the synthetic creator does not have", async () => {
    expect((await initialize(initRequest({ privacyLevel: "PUBLIC_TO_EVERYONE" }))).status).toBe(400);
    expect((await initialize(initRequest({ disableDuet: false }))).status).toBe(400);
    expect(fixtureDb.$queryRaw).not.toHaveBeenCalled();
  });

  it("blocks a workspace operator without direct publish permission", async () => {
    fixtureDb.workspaceMember.findFirst.mockResolvedValue({ role: { permissions: [] } });
    expect((await initialize(initRequest())).status).toBe(403);
    expect(fixtureDb.$queryRaw).not.toHaveBeenCalled();
  });

  it("blocks media length mismatches and workspaces under lock", async () => {
    expect((await initialize(initRequest({ file: { ...initFixture.file, size: 17 } }))).status).toBe(409);
    fixtureDb.$queryRaw.mockResolvedValue([{ publishLocked: true, fileSize: 16, mimeType: "video/mp4" }]);
    expect((await initialize(initRequest())).status).toBe(423);
  });

  it.runIf(Boolean(fixtureDatabaseUrl))("binds a signed-in preview to the isolated native fixture and recovers simulated status", async () => {
    if (!fixtureDatabaseUrl) throw new Error("The disposable database is required");
    const { PrismaClient } = await vi.importActual<typeof import("@prisma/client")>("@prisma/client");
    const database = new PrismaClient({ datasourceUrl: fixtureDatabaseUrl });
    const key = "fixture:signed-flow";
    vi.stubEnv("TOKMETRIC_NATIVE_STORE_FIXTURE_ENABLED", "true");
    vi.stubEnv("TOKMETRIC_TOKEN_ENCRYPTION_KEY", "fixture-only-test-key");
    try {
      fixtureDb.user.findUnique.mockImplementation(args => database.user.findUnique(args));
      fixtureDb.workspaceMember.findFirst.mockImplementation(args => database.workspaceMember.findFirst(args));
      fixtureDb.$queryRaw.mockImplementation((strings, ...values) => database.$queryRaw(strings, ...values));
      fixtureDb.$transaction.mockImplementation((work, options) => database.$transaction(work, options));

      const preview = await initialize(initRequest());
      expect(preview.status).toBe(200);
      expect(await preview.json()).toMatchObject({ data: { evidenceMatched: true, reserved: false, published: false } });
      const authority = await getNativeGatewayAuthority(initRequest(), workspaceId);
      const store = createNativeGatewayStore(authority);
      const intent = { ...fixture, idempotencyKey: key, requestHash: "signed-fixture-digest" };
      const receipt = await initializeNativeGatewayFixture(authority, intent);
      expect(receipt).toMatchObject({ uploaded: false, published: false });
      await expect(initializeNativeGatewayFixture(authority, intent)).rejects.toMatchObject({ code: "PUBLISH_ALREADY_INITIALIZED" });
      expect(await database.publishJob.count({ where: { idempotencyKey: key } })).toBe(1);

      const expiresAt = new Date(Date.now() + 3600000);
      await database.connector.update({ where: { id: fixture.connectorId }, data: { externalAccountId: "fixture-account" } });
      await database.connectorCredentialReference.create({ data: {
        connectorId: fixture.connectorId, referenceType: "oauth:sandbox", expiresAt,
        secretRef: encryptCredential({ provider: "TIKTOK_CONTENT_POSTING_API", environment: "sandbox",
          externalAccountId: "fixture-account", accessToken: "fixture-token", grantedScopes: ["video.publish"],
          expiresAt: expiresAt.toISOString() }),
      } });
      expect(await store.readFixtureGrantEvidence({ jobId: receipt.jobId, environment: "sandbox" }))
        .toEqual({ storedGrantValidated: true, providerQueried: false, published: false });
      expect(await store.recordFixtureStatus({ ...receipt, status: "PUBLISH_COMPLETE" })).toBe("saved");
      const freshAuthority = await getNativeGatewayAuthority(initRequest(), workspaceId);
      expect(await createNativeGatewayStore(freshAuthority).readFixtureStatus(receipt))
        .toEqual({ fixtureStatus: "PUBLISH_COMPLETE", simulated: true, providerQueried: false, published: false });
      expect((await database.publishJob.findUniqueOrThrow({ where: { id: receipt.jobId } })).externalState)
        .toBe("UPLOAD_INITIALIZED");
      await database.user.update({ where: { id: account.id }, data: { sessionVersion: account.sessionVersion + 1 } });
      expect(await store.readFixtureStatus(receipt)).toBeNull();
      await expect(getNativeGatewayAuthority(initRequest(), workspaceId)).rejects.toMatchObject({ code: "SESSION_REVOKED" });
      expect(transport).toHaveBeenCalledTimes(4);
    } finally {
      await database.user.update({ where: { id: account.id }, data: { sessionVersion: account.sessionVersion } });
      await database.connectorCredentialReference.deleteMany({ where: { connectorId: fixture.connectorId, referenceType: "oauth:sandbox" } });
      await database.connector.update({ where: { id: fixture.connectorId }, data: { externalAccountId: null } });
      await database.publishJob.deleteMany({ where: { workspaceId, idempotencyKey: key } });
      await database.$disconnect();
    }
  });

  it.runIf(Boolean(fixtureDatabaseUrl))("reads real Postgres evidence through the signed-in handler without creating a job", async () => {
    if (!fixtureDatabaseUrl) throw new Error("The disposable database is required");
    const { PrismaClient } = await vi.importActual<typeof import("@prisma/client")>("@prisma/client");
    const database = new PrismaClient({ datasourceUrl: fixtureDatabaseUrl });
    try {
      fixtureDb.user.findUnique.mockImplementation((args) => database.user.findUnique(args));
      fixtureDb.workspaceMember.findFirst.mockImplementation((args) => database.workspaceMember.findFirst(args));
      fixtureDb.$queryRaw.mockImplementation((strings, ...values) => database.$queryRaw(strings, ...values));
      expect(await database.publishJob.count()).toBe(0);
      const result = await POST(request(wrapGatewayToken(token)));
      expect(result.status).toBe(200);
      expect(await result.json()).toMatchObject({ data: {
        evidenceMatched: true, workspacePublishLocked: false, reserved: false, uploaded: false, published: false,
      } });
      expect((await initialize(initRequest())).status).toBe(200);
      const prior = await database.approvalRequest.findUniqueOrThrow({ where: { id: fixture.approvalId } });
      const newer = await database.approvalRequest.create({ data: {
        workspaceId, contentId: fixture.contentId, contentVersionId: fixture.versionId,
        requestedById: "requester", requiredRole: "reviewer", action: "publish_content",
        objectHash: fixture.objectHash, state: "APPROVAL_REQUIRED", createdAt: new Date(prior.createdAt.getTime() + 1000),
      } });
      expect((await initialize(initRequest())).status).toBe(409);
      await database.approvalRequest.delete({ where: { id: newer.id } });
      await database.mediaAsset.update({ where: { id: fixture.assetId }, data: { checksum: "c".repeat(64) } });
      const changed = await POST(request(wrapGatewayToken(token)));
      expect(changed.status).toBe(200);
      expect(await changed.json()).toMatchObject({ data: {
        evidenceMatched: false, workspacePublishLocked: null, reserved: false, uploaded: false, published: false,
      } });
      expect((await initialize(initRequest())).status).toBe(409);
      await database.user.update({ where: { id: account.id }, data: { sessionVersion: account.sessionVersion + 1 } });
      const revoked = await POST(request(wrapGatewayToken(token)));
      expect(revoked.status).toBe(401);
      expect(await revoked.json()).toMatchObject({ error: { code: "SESSION_REVOKED" } });
      expect((await initialize(initRequest())).status).toBe(401);
      expect(fixtureDb.$queryRaw).toHaveBeenCalledTimes(5);
      expect(await database.publishJob.count()).toBe(0);
      expect(transport).toHaveBeenCalledTimes(7);
    } finally {
      await database.$disconnect();
    }
  });

});
