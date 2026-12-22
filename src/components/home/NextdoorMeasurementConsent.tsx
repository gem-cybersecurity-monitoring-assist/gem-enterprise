"use client";

import { useState } from "react";
import { eligibleNextdoorPageView, installNextdoorPageView, type NextdoorPixelWindow } from "@/lib/marketing/nextdoor-page-view";

export function NextdoorMeasurementConsent({ enabled, id }: { enabled: boolean; id: string }) {
  const [choice, setChoice] = useState<"pending" | "declined" | "allowed" | "unavailable">("pending");
  if (!enabled || !id) return null;

  function allow() {
    const { pathname, search, hash } = window.location;
    const browserNavigator = navigator as Navigator & { globalPrivacyControl?: boolean };
    const privacySignal = browserNavigator.globalPrivacyControl === true || browserNavigator.doNotTrack === "1";
    if (!eligibleNextdoorPageView({ enabled, id, pathname, search, hash, optedIn: true, privacySignal })) {
      setChoice("unavailable");
      return;
    }
    const script = installNextdoorPageView(window as NextdoorPixelWindow, document, id);
    if (!script) {
      setChoice("unavailable");
      return;
    }
    script.addEventListener("error", () => setChoice("unavailable"), { once: true });
    setChoice("allowed");
  }

  return (
    <section aria-label="Optional ad measurement" className="mx-auto max-w-5xl px-4 pb-8 text-sm text-slate-300">
      {choice === "pending" ? (
        <>
          <p>Allow Nextdoor to measure this homepage visit for advertising? This is optional and applies to this visit only.</p>
          <div className="mt-2 flex flex-wrap gap-3">
            <button type="button" className="min-h-11 rounded-md border border-slate-500 px-3" onClick={allow}>Allow this visit</button>
            <button type="button" className="min-h-11 rounded-md border border-slate-500 px-3" onClick={() => setChoice("declined")}>No thanks</button>
            <a className="inline-flex min-h-11 items-center underline" href="/cookie-policy">Cookie policy</a>
          </div>
        </>
      ) : (
        <p role="status">{choice === "allowed" ? "Ad measurement allowed for this visit." : "No Nextdoor measurement was enabled for this visit."}</p>
      )}
    </section>
  );
}
