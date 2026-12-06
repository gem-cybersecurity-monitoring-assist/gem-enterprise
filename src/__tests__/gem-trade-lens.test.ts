import { describe, expect, it } from "vitest";
import { comparePath } from "@/lib/trade-lens/scenarios";

describe("GEM Trade Lens comparison", () => {
  it("matches both results without delay or fees", () => {
    const r = comparePath("rally", 0, 0);
    expect(r.leaderReturn).toBe(20);
    expect(r.followerReturn).toBe(20);
    expect(r.drawdown).toBeCloseTo((105 - 88) / 105 * 100);
  });

  it("keeps the follower in cash until entry and compounds two fees", () => {
    const r = comparePath("rally", 1, 50);
    expect(r.follower[0]).toBe(100);
    expect(r.entryPrice).toBe(105);
    expect(r.followerReturn).toBeCloseTo(100 * 120 / 105 * 0.995 ** 2 - 100);
    expect(r.leaderReturn + r.entryEffect + r.feeEffect).toBeCloseTo(r.followerReturn);
  });

  it("can show a loss and the drawdown from a later peak", () => {
    const r = comparePath("reversal", 0, 0);
    expect(r.followerReturn).toBe(-15);
    expect(r.drawdown).toBeCloseTo((112 - 85) / 112 * 100);
  });

  it("bounds unsupported or non-finite settings", () => {
    expect(comparePath("sideways", Infinity, NaN)).toEqual(comparePath("sideways", 0, 0));
    expect(comparePath("sideways", 500, 1000)).toEqual(comparePath("sideways", 3, 200));
  });
});
