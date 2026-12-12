import { describe, expect, it } from "vitest";
import { eligibleNextdoorPageView, installNextdoorPageView, type NextdoorPixelWindow } from "../lib/marketing/nextdoor-page-view";

const id = "12345678-1234-1234-1234-123456789abc";
const base = { enabled: true, id, pathname: "/", search: "", hash: "", optedIn: true, privacySignal: false };

describe("Nextdoor opt-in measurement", () => {
  it("allows an opted-in, clean homepage visit only", () => {
    expect(eligibleNextdoorPageView(base)).toBe(true);
    for (const override of [
      { enabled: false }, { optedIn: false }, { privacySignal: true }, { pathname: "/app" },
      { search: "?private=test" }, { hash: "#private" }, { id: "bad-value" },
    ]) expect(eligibleNextdoorPageView({ ...base, ...override })).toBe(false);
  });

  it("initializes only one script and queues only PAGE_VIEW without customer fields", () => {
    const scripts: Array<{ src: string }> = [];
    const browser = {} as NextdoorPixelWindow;
    const document = {
      createElement: () => ({}),
      getElementById: () => null,
      head: { appendChild: (script: { src: string }) => scripts.push(script) },
    } as unknown as Document;
    expect(installNextdoorPageView(browser, document, id)).not.toBeNull();
    expect(installNextdoorPageView(browser, document, id)).toBeNull();
    expect(scripts).toHaveLength(1);
    expect(scripts[0].src).toBe("https://ads.nextdoor.com/public/pixel/ndp.js?id=" + id);
    expect(browser.ndp?.queue).toEqual([["init", id, {}], ["track", "PAGE_VIEW"]]);
  });
});
