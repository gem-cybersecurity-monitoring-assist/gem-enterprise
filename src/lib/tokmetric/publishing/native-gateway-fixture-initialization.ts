import { runGuardedPublishInitialization } from "./guarded-initialization";
import { createNativeGatewayStore } from "./native-gateway-store";

/** No HTTP entry point or provider client. Store gates allow only isolated preview fixtures. */
export function initializeNativeGatewayFixture(
  authority: Parameters<typeof createNativeGatewayStore>[0],
  input: Parameters<ReturnType<typeof createNativeGatewayStore>["reserve"]>[0],
) {
  const store = createNativeGatewayStore(authority);
  return runGuardedPublishInitialization({
    claim: () => store.reserve(input),
    initialize: async (jobId) => `fixture-receipt-${jobId}`,
    persist: async (jobId, fixtureReceipt) => {
      if (await store.recordFixtureReceipt({ jobId, fixtureReceipt }) !== "saved") {
        throw new Error("Fixture receipt was not stored");
      }
      return { jobId, fixtureReceipt, uploaded: false, published: false } as const;
    },
  });
}
