import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BRIEF_ORIGIN, BRIEF_PATH, BRIEF_STORIES, briefStoryAnchor, briefStoryUrl } from "@/lib/newsletter/businessBrief";
import { renderBusinessBriefPreview } from "@/lib/newsletter/businessBriefEmail";

describe("GEM Business Brief", () => {
  it("uses one GEM-owned issue URL with three distinct, matching story anchors", () => {
    const preview = renderBusinessBriefPreview();
    const stories = BRIEF_STORIES.map((story) => {
      const url = new URL(briefStoryUrl(story.slug));
      expect(url.origin).toBe(BRIEF_ORIGIN);
      expect(url.pathname).toBe(BRIEF_PATH);
      expect(url.hash).toBe(`#${briefStoryAnchor(story.slug)}`);
      expect(preview.html.split(`href="${url.href}"`)).toHaveLength(4);
      expect(preview.text).toContain(url.href);
      expect(existsSync(`public${story.image}`)).toBe(true);
      expect(preview.html).toContain(`src="${BRIEF_ORIGIN}${story.image}"`);
      return url.hash;
    });
    expect(new Set(stories).size).toBe(3);
  });

  it("can render images and story links on the deployment being reviewed", () => {
    const preview = renderBusinessBriefPreview({ sameDeployment: true });
    for (const story of BRIEF_STORIES) {
      expect(preview.html.split(`href="${BRIEF_PATH}#${briefStoryAnchor(story.slug)}" target="_blank" rel="noopener noreferrer"`)).toHaveLength(4);
      expect(preview.html).toContain(`src="${story.image}"`);
    }
    expect(preview.html).toContain(`href="${BRIEF_PATH}" target="_blank" rel="noopener noreferrer"`);
    expect(renderBusinessBriefPreview().html).not.toContain('target="_blank"');
  });

  it("marks the email as internal and requires real compliance details", () => {
    const preview = renderBusinessBriefPreview();
    expect(preview.subject).toContain("GEM Business Brief");
    expect(preview.html).toContain("Internal preview only");
    expect(preview.html).toContain("recipient-specific unsubscribe");
    expect(preview.html).not.toContain("{{");
    expect(preview.text).toContain("Do not send.");
  });
});
