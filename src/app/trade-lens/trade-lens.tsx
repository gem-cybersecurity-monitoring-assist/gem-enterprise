"use client";

import { useState } from "react";
import { comparePath, paths, type PathKey } from "@/lib/trade-lens/scenarios";

const percent = (n: number) => String(n < -0.005 ? "−" : n > 0.005 ? "+" : "") + Math.abs(n).toFixed(2) + "%";

export function TradeLens() {
  const [scenario, setScenario] = useState<PathKey>("rally");
  const [delay, setDelay] = useState(1);
  const [fee, setFee] = useState(50);
  const result = comparePath(scenario, delay, fee);
  const values = [...result.leader, ...result.follower];
  const floor = Math.min(100, ...values) - 4;
  const span = Math.max(100, ...values) - floor + 4;
  const points = (series: readonly number[]) => series.map((v, i) => [24 + i * (512 / (series.length - 1)), 136 - 120 * (v - floor) / span].join(",")).join(" ");

  return (
    <main className="min-h-screen bg-[#0a1418] px-5 py-12 text-slate-100 sm:py-20">
      <div className="mx-auto max-w-5xl">
        <div className="text-xs font-semibold tracking-[0.24em] text-teal-300">GEM TRADE LENS</div>
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-tight sm:text-6xl">Same trade idea. Two different outcomes.</h1>
        <p className="mt-5 max-w-2xl text-lg text-slate-300">A trader shows a gain. What would you have earned if you copied them? Change the entry delay and trading fee to see what shifts.</p>
        <p className="mt-5 inline-flex rounded-full border border-teal-400/30 px-3 py-1 text-xs font-semibold text-teal-200">SIMULATED EXAMPLES · NO WALLET REQUIRED</p>

        <div className="mt-9 grid gap-6 lg:grid-cols-[1fr_2fr]">
          <section aria-label="Scenario settings" className="rounded-2xl border border-white/10 bg-white/5 p-5 sm:p-6">
            <h2 className="text-lg font-semibold">Set your example</h2>
            <label className="mt-5 block text-sm">Market path
              <select value={scenario} onChange={(e) => setScenario(e.target.value as PathKey)} className="mt-2 block w-full rounded-lg border border-slate-600 bg-[#111f25] p-2">
                {Object.entries(paths).map(([key, path]) => <option key={key} value={key}>{path.label}</option>)}
              </select>
            </label>
            <label className="mt-5 block text-sm">Follower entry delay: <strong>{delay} {delay === 1 ? "step" : "steps"}</strong>
              <input className="mt-2 block w-full accent-teal-300" type="range" min={0} max={3} step={1} value={delay} onChange={e => setDelay(Number(e.target.value))} />
            </label>
            <label className="mt-5 block text-sm">Follower fee per side: <strong>{(fee / 100).toFixed(2)}%</strong>
              <input className="mt-2 block w-full accent-teal-300" type="range" min={0} max={200} step={5} value={fee} onChange={e => setFee(Number(e.target.value))} />
            </label>
            <p className="mt-5 text-sm text-slate-400">Each step is one illustrative price observation, not a fixed time interval.</p>
          </section>

          <section aria-label="Comparison results" className="rounded-2xl border border-white/10 bg-white/5 p-5 sm:p-6">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3" aria-live="polite">
              <div><div className="text-sm text-blue-200">Trader gross</div><strong className="text-2xl">{percent(result.leaderReturn)}</strong></div>
              <div><div className="text-sm text-teal-200">Follower after fees</div><strong className="text-2xl">{percent(result.followerReturn)}</strong></div>
              <div className="col-span-2 sm:col-span-1"><div className="text-sm text-slate-300">Follower peak-to-trough drop</div><strong className="text-2xl">{result.drawdown.toFixed(2)}%</strong></div>
            </div>
            <svg role="img" aria-label="Illustrative trader and follower account values over the same price observations, beginning at 100" viewBox="0 0 560 148" className="my-5 w-full overflow-visible">
              <line x1="24" x2="536" y1={136-120*(100-floor)/span} y2={136-120*(100-floor)/span} stroke="#64748b" strokeDasharray="4 6" />
              <polyline points={points(result.leader)} fill="none" stroke="#93c5fd" strokeWidth="3" strokeDasharray="7 5" strokeLinejoin="round" />
              <polyline points={points(result.follower)} fill="none" stroke="#5eead4" strokeWidth="4" strokeLinejoin="round" />
            </svg>
            <div className="text-sm text-slate-300">Difference from later entry: <strong className="text-white">{percent(result.entryEffect)}</strong> · Difference from fees: <strong className="text-white">{percent(result.feeEffect)}</strong></div>
            <p className="mt-2 text-xs text-slate-400">Differences are percentage points of the same starting budget.</p>
          </section>
        </div>

        <details className="mt-7 rounded-2xl border border-white/10 p-5 text-sm text-slate-300">
          <summary className="cursor-pointer font-semibold text-slate-100">How the comparison works</summary>
          <p className="mt-3">Both start with 100 units. The trader enters at the first price and is shown before fees. The follower stays in cash until the selected entry step, then pays the chosen fee on entry and exit. Both exit at the final price. Drawdown is the largest percentage drop from a previous high in the follower’s illustrated account value.</p>
          <p className="mt-3">Examples do not represent real traders or forecast results. They exclude slippage beyond the stated entry difference, taxes, funding costs, and missed fills. No trades are placed and no account information is requested by this tool.</p>
        </details>
      </div>
    </main>
  );
}
