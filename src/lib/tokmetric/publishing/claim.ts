type Outcome<T> = { kind: "claimed"; job: T } | { kind: "duplicate" } | { kind: "conflict" };

/** The storage adapter must atomically create the job and durable fingerprint. */
export async function claimPublishingJob<T>(input: {
  create: () => Promise<T>;
  isUniqueCollision: (error: unknown) => boolean;
  inspectExisting: () => Promise<"missing" | "same" | "different">;
}): Promise<Outcome<T>> {
  try {
    return { kind: "claimed", job: await input.create() };
  } catch (error) {
    if (!input.isUniqueCollision(error)) throw error;
    const existing = await input.inspectExisting();
    if (existing === "missing") throw error;
    return { kind: existing === "same" ? "duplicate" : "conflict" };
  }
}
