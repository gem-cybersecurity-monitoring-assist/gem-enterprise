import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const nextConfig = require("../../next.config.js") as {
  redirects: () => Promise<
    Array<{ source: string; destination: string; permanent: boolean }>
  >;
};

describe("public truth routing", () => {
  it("routes public demo and preview entry points to controlled production pages", async () => {
    const redirects = await nextConfig.redirects();
    expect(existsSync(join(process.cwd(), "src/app/community/page.tsx"))).toBe(true);
    expect(existsSync(join(process.cwd(), "src/app/hub/page.tsx"))).toBe(true);

    expect(redirects).toEqual(
      expect.arrayContaining([
        {
          source: "/enterprise-demo",
          destination: "/enterprise-solutions",
          permanent: false,
        },
        {
          source: "/enterprise-demo/watch",
          destination: "/enterprise-solutions",
          permanent: false,
        },
        {
          source: "/preview",
          destination: "/company",
          permanent: false,
        },
        {
          source: "/tokmetric/review-demo",
          destination: "/tokmetric/app-review",
          permanent: false,
        },
      ]),
    );
  });

  it("presents the community hub professionally with membership by request and review", async () => {
    const redirects = await nextConfig.redirects();
    expect(redirects).toContainEqual({
      source: "/community",
      destination: "/community-hub",
      permanent: false,
    });

    const pageSource = readFileSync(
      join(process.cwd(), "src/app/community-hub/page.tsx"),
      "utf8",
    );
    expect(pageSource).toContain("Membership by request and review");
    expect(pageSource).not.toContain("Fictional interface preview");
    expect(pageSource).not.toContain("Sample interface");
  });

  it("permanently sends registration to the canonical get-started journey", async () => {
    const redirects = await nextConfig.redirects();

    expect(redirects).toContainEqual({
      source: "/register",
      destination: "/get-started",
      permanent: true,
    });
  });
});
