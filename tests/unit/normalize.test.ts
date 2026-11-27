import { describe, expect, it } from "vitest";
import { displayUrl, domainOf, formatPhone, isValidPhone, normalizeName, phoneDigits, safeUrl, telHref } from "@/lib/utils/normalize";

describe("normalize", () => {
  it("phoneDigits keeps the last 10 digits", () => {
    expect(phoneDigits("+1 (703) 555-0100")).toBe("7035550100");
    expect(phoneDigits("")).toBeNull();
  });
  it("validates NANP phones", () => {
    expect(isValidPhone("(703) 555-0100")).toBe(true);
    expect(isValidPhone("1-703-555-0100")).toBe(true);
    expect(isValidPhone("(703) 555-01")).toBe(false);
  });
  it("formats phones and tel links", () => {
    expect(formatPhone("7035550100")).toBe("(703) 555-0100");
    expect(telHref("(703) 555-0100")).toBe("tel:+17035550100");
  });
  it("normalizes websites without inventing them", () => {
    expect(safeUrl("TintedEdge.com/about")).toBe("https://tintededge.com/about");
    expect(safeUrl("javascript:alert(1)")).toBeNull();
    expect(safeUrl("")).toBeNull();
    expect(safeUrl("not a url")).toBeNull();
    expect(domainOf("https://www.Acme.com/x")).toBe("acme.com");
    expect(displayUrl("https://www.tintededge-example.com/")).toBe("tintededge-example.com");
  });
  it("normalizes business names for matching", () => {
    expect(normalizeName("Maple & Vine Salon, LLC")).toBe(normalizeName("maple and vine salon"));
  });
});
