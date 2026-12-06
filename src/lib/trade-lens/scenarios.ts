export const paths = {
  rally: { label: "Rally after a drop", prices: [100, 105, 96, 88, 104, 110, 120] },
  reversal: { label: "Rally that reverses", prices: [100, 105, 112, 106, 97, 92, 85] },
  sideways: { label: "Choppy market", prices: [100, 97, 104, 98, 101, 95, 100] },
} as const;

export type PathKey = keyof typeof paths;

export function comparePath(key: PathKey, delay: number, feeBps: number) {
  const prices = paths[key].prices;
  const start = Number.isFinite(delay) ? Math.max(0, Math.min(3, Math.trunc(delay))) : 0;
  const fee = (Number.isFinite(feeBps) ? Math.max(0, Math.min(200, feeBps)) : 0) / 10_000;
  const first = prices[start];
  if (first === undefined) throw new Error("Unknown entry step");
  // Synthetic long spot trade. Buy fee deducted from opening budget;
  // sell fee applied to proceeds. Mark open equity to price before exit.
  const follower = prices.map((price, i) => i < start ? 100 : 100 * (1 - fee) * price / first);
  const last = follower.length - 1;
  follower[last] = (follower[last] ?? 0) * (1 - fee);
  const leader = prices.map(price => Number(price));
  let peak = 100;
  let drawdown = 0;
  for (const value of follower) {
    peak = Math.max(peak, value);
    drawdown = Math.max(drawdown, (peak - value) / peak * 100);
  }
  const end = leader[last] ?? 100;
  const noFees = 100 * end / first;
  const followerEnd = follower[last] ?? 100;
  return {
    leader, follower, entryPrice: first, start,
    leaderReturn: end - 100, followerReturn: followerEnd - 100,
    entryEffect: noFees - end, feeEffect: followerEnd - noFees,
    drawdown,
  };
}
