import type { ComponentPropsWithoutRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import GetStartedPage from "@/app/get-started/page";
import { PortalEntryLink } from "@/components/PortalEntryLink";

vi.mock("next/link", () => ({
  default: (props: ComponentPropsWithoutRef<"a">) => <a {...props} data-client-link="" />,
}));

describe("portal entry navigation", () => {
  it("loads the access request as a document from Get Started and keeps eligibility navigation soft", () => {
    const html = renderToStaticMarkup(<GetStartedPage />);
    expect(html.match(/<a[^>]+href="\/request-access"[^>]*>/)?.[0]).toBeDefined();
    expect(html.match(/<a[^>]+href="\/request-access"[^>]*>/)?.[0]).not.toContain("data-client-link");
    expect(html.match(/<a[^>]+href="\/eligibility\/status"[^>]*>/)?.[0]).toContain("data-client-link");
  });

  it.each([
    "/client-login?next=%2Fapp%2Fworkspace",
    "/forgot-password",
    "/reset-password#synthetic-token",
    "/workspace-invitation#synthetic-token",
    "/atr/register",
    "/request-access?division=atr",
  ])("preserves %s on a document link", (href) => {
    const html = renderToStaticMarkup(<PortalEntryLink href={href}>Continue</PortalEntryLink>);
    expect(html).toContain(`href="${href}"`);
    expect(html).not.toContain("data-client-link");
  });
});
