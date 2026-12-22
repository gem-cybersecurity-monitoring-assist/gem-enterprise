import { TokMetricError } from "@/lib/tokmetric/security";

export type InitializationClaim =
  | { kind: "claimed"; jobId: string }
  | { kind: "duplicate" | "conflict" };

/**
 * Only a committed new claim can start an external initialization. A failed
 * transport or receipt write is ambiguous; never retry or clear the claim here.
 */
export async function runGuardedPublishInitialization<Receipt, Result>(input: {
  claim: () => Promise<InitializationClaim>;
  initialize: (jobId: string) => Promise<Receipt>;
  persist: (jobId: string, receipt: Receipt) => Promise<Result>;
}): Promise<Result> {
  const claim = await input.claim();
  if (claim.kind === "conflict") {
    throw new TokMetricError(409, "IDEMPOTENCY_CONFLICT", "This key cannot be used for this publishing request.");
  }
  if (claim.kind !== "claimed") {
    throw new TokMetricError(409, "PUBLISH_ALREADY_INITIALIZED", "This request is already reserved. Check its status before trying again.");
  }
  try {
    const receipt = await input.initialize(claim.jobId);
    return await input.persist(claim.jobId, receipt);
  } catch {
    throw new TokMetricError(
      502,
      "PUBLISH_INITIALIZATION_UNCONFIRMED",
      "TikTok publishing could not be confirmed. Check the existing job and TikTok before trying again.",
    );
  }
}
