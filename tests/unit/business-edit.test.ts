import { describe, expect, it } from "vitest";
import { nextWebsiteStatus } from "@/features/businesses/edit-logic";

describe("nextWebsiteStatus", () => {
  it("only says no website when the rep confirms it", () => {
    expect(nextWebsiteStatus("completed", "https://a.com/", true)).toBe("no_website");
    expect(nextWebsiteStatus("no_website", null, false)).toBe("unverified");
    expect(nextWebsiteStatus(null, null, false)).toBe("unverified");
  });
  it("keeps an assessment when a URL is present, else starts not assessed", () => {
    expect(nextWebsiteStatus("completed", "https://a.com/", false)).toBe("completed");
    expect(nextWebsiteStatus("draft", "https://a.com/", false)).toBe("draft");
    expect(nextWebsiteStatus("unverified", "https://a.com/", false)).toBe("not_audited");
    expect(nextWebsiteStatus("no_website", "https://a.com/", false)).toBe("not_audited");
    expect(nextWebsiteStatus(null, "https://a.com/", false)).toBe("not_audited");
  });
});
