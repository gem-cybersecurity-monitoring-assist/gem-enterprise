import { describe, expect, it } from "vitest";
import { preferredApprovedVideoSource } from "@/lib/tokmetric/publishing/managed-video-source";
import { validateVerifiedMediaUrl } from "@/lib/tokmetric/publishing/service";

const allowed = ["media.example.com"];
const url = (path: string) => "https://media.example.com" + path;
describe("approved rendered video handoff", () => {
  it("prepares automatic pull for an existing approved video on the verified media host", () => {
    expect(preferredApprovedVideoSource({ storageRef: url("/renders/video.mp4") }, allowed)).toBe("PULL_FROM_URL");
    expect(preferredApprovedVideoSource({ storageRef: url("/storage/v1/object/public/videos/test.mp4") }, allowed)).toBe("PULL_FROM_URL");
  });
  it.each([
    "https://media.example.com.evil.example/render.mp4", "http://media.example.com/video.mp4",
    "https://name:pass@media.example.com/video.mp4", url("/video.mp4#section"),
    url("/storage/v1/object/renders/private.mp4"), url("/storage/v1/object/sign/renders/private.mp4?token=fixture"),
  ])("never automatically selects an ineligible media reference: %s", (storageRef) => {
    expect(preferredApprovedVideoSource({ storageRef }, allowed)).toBe("FILE_UPLOAD");
  });
  it("does not treat a verified hostname as permission to pull private storage", () => {
    const previous = process.env.TOKMETRIC_VERIFIED_MEDIA_HOSTS;
    process.env.TOKMETRIC_VERIFIED_MEDIA_HOSTS = allowed.join(",");
    try {
      expect(() => validateVerifiedMediaUrl(url("/storage/v1/object/renders/private.mp4"))).toThrow(/private/i);
      expect(validateVerifiedMediaUrl(url("/renders/video.mp4")).pathname).toBe("/renders/video.mp4");
    } finally {
      if (previous === undefined) delete process.env.TOKMETRIC_VERIFIED_MEDIA_HOSTS;
      else process.env.TOKMETRIC_VERIFIED_MEDIA_HOSTS = previous;
    }
  });
});
