import { describe, expect, it } from "vitest";
import { cn } from "@/lib/utils/cn";

describe("cn", () => {
  it("keeps custom font sizes next to colors", () => {
    expect(cn("text-tab font-medium", "text-primary")).toBe("text-tab font-medium text-primary");
    expect(cn("text-label text-subtle")).toBe("text-label text-subtle");
  });
  it("still dedupes conflicting sizes", () => {
    expect(cn("text-label", "text-body")).toBe("text-body");
  });
});
