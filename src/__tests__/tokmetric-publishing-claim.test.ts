import assert from "node:assert/strict";
import { test } from "vitest";
import { claimPublishingJob } from "../lib/tokmetric/publishing/claim";
const collision = new Error("duplicate");
test("overlapping requests get one claim and one provider invocation", async () => {
  let inserted = false;
  let providerCalls = 0;
  const io = {
    create: async () => {
      if (inserted) throw collision;
      inserted = true;
      return { id: "local" };
    },
    isUniqueCollision: (error: unknown) => error === collision,
    inspectExisting: async () => "same" as const,
  };
  const result = await Promise.all([0,1].map(async () => {
    const result = await claimPublishingJob(io);
    if (result.kind === "claimed") providerCalls++;
    return result.kind;
  }));
  assert.deepEqual(result, ["claimed","duplicate"]);
  assert.equal(providerCalls, 1);
});
test("unique collision with mismatched fingerprint is a conflict", async () => {
  assert.deepEqual(await claimPublishingJob({
    create: async () => {throw collision},
    isUniqueCollision: () => true,
    inspectExisting: async () => "different",
  }), {kind:"conflict"});
});
test("only a proven existing row resolves a unique collision", async () => {
  await assert.rejects(claimPublishingJob({
    create: async () => {throw collision},
    isUniqueCollision: () => true,
    inspectExisting: async () => "missing",
  }), (err) => err === collision);
});
test("other storage failures do not read or initialize", async () => {
  await assert.rejects(claimPublishingJob({
    create: async () => {throw collision},
    isUniqueCollision: () => false,
    inspectExisting: async () => assert.fail("unexpected read"),
  }), (err) => err === collision);
});
