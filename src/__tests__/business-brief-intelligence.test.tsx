import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import IntelPage from "@/app/intel/page";
import GemBusinessBriefIssue from "@/app/intel/news/business-brief/issue-01/page";
import { accessPortalEntries } from "@/lib/accessPortals";
import { BRIEF_PATH, BRIEF_STORIES, briefStoryAnchor } from "@/lib/newsletter/businessBrief";

vi.mock("next/image", () => ({ default: () => null }));

describe("Business Brief inside GEM Intelligence", () => {
  it("renders public reading and role-specific sign-in without changing the destinations", () => {
    const html = renderToStaticMarkup(createElement(IntelPage));
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toContain(`href="${BRIEF_PATH}"`);
    expect(html).toContain('href="/intel/news"');
    expect(html).toContain('href="#platform-access"');
    expect(html).toContain('id="platform-access"');
    for (const entry of accessPortalEntries.filter(({ id }) => id !== "login")) {
      expect(html).toContain(`href="${entry.href}"`);
    }
    expect(html).not.toContain('href="/app/admin"');
    expect(html).not.toContain('href="/app/workspace"');
  });

  it("allows GEM photos in the owner preview without enabling iframe scripts", () => {
    const page = readFileSync("src/app/app/admin/campaigns/business-brief/page.tsx", "utf8");
    expect(page.match(/sandbox="([^"]*)"/)?.[1]).toBe("allow-same-origin allow-popups allow-popups-to-escape-sandbox");
    expect(page).toContain("requirePlatformOwner()");
  });

  it("returns readers to Intelligence and serves every story at its stable anchor", () => {
    const html = renderToStaticMarkup(createElement(GemBusinessBriefIssue));
    expect(html).toContain('href="/intel"');
    for (const story of BRIEF_STORIES) {
      const anchor = briefStoryAnchor(story.slug);
      expect(html).toContain(`href="#${anchor}"`);
      expect(html).toContain(`id="${anchor}"`);
    }
  });
});
