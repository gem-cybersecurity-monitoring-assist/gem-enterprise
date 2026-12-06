import { describe, expect, it } from "vitest";
import {
  clientActivationDefaults,
  clientActivationStatusLabel,
  getClientActivationDefault,
  getClientActivationHomeForProject,
  mergeClientActivationConfig,
} from "./clientActivation";

describe("client activation dashboard configuration", () => {
  it("keeps Leonard's live page content as the built-in default", () => {
    const leonard = getClientActivationDefault("leonard");
    expect(leonard).not.toBeNull();
    expect(leonard?.status).toBe("NOT_CONFIGURED");
    expect(leonard?.noticeTitle).toContain("urgent activation needed");
    expect(leonard?.pendingBody).toContain("$330 purchase");
    expect(leonard?.contactEmail).toBe(
      "contact@gemcybersecurityassist.com",
    );
  });

  it("returns null for unknown client pages", () => {
    expect(getClientActivationDefault("unknown-client")).toBeNull();
  });

  it("merges dashboard-saved values over defaults without blanking fields", () => {
    const fallback = clientActivationDefaults.leonard;
    const merged = mergeClientActivationConfig(fallback, {
      status: "ACTIVATED",
      noticeTitle: "Platform access configured",
      noticeBody: "   ",
    });
    expect(merged.status).toBe("ACTIVATED");
    expect(merged.noticeTitle).toBe("Platform access configured");
    expect(merged.noticeBody).toBe(fallback.noticeBody);
    expect(merged.slug).toBe("leonard");
  });

  it("rejects an unknown stored status and keeps the default", () => {
    const fallback = clientActivationDefaults.leonard;
    const merged = mergeClientActivationConfig(fallback, {
      status: "SOMETHING_ELSE" as never,
    });
    expect(merged.status).toBe(fallback.status);
  });

  it("gives Leonard's project a findable home in admin and client workspace", () => {
    const home = getClientActivationHomeForProject(
      "Infinite Wealth & Well-Being",
    );
    expect(home?.slug).toBe("leonard");
    expect(home?.adminPath).toBe("/app/admin/client-activation");
    expect(home?.workspacePath).toBe("/app/workspace#client-activation");
    expect(home?.publicPath).toBe("/client/leonard");
    expect(getClientActivationHomeForProject("Some Other Project")).toBeNull();
  });

  it("labels activation status in plain words", () => {
    expect(clientActivationStatusLabel("NOT_CONFIGURED")).toContain(
      "blocked until the bill is cleared",
    );
    expect(clientActivationStatusLabel("ACTIVATED")).toContain("access open");
  });
});
