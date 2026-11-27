import { describe, expect, it } from "vitest";
import { parseCsv, toCsv } from "@/lib/utils/csv";
import { createIndex, dedupeKeys } from "@/lib/utils/dedupe";

describe("parseCsv", () => {
  it("handles quotes, embedded commas/newlines, BOM and CRLF", () => {
    const text = '﻿name,address,notes\r\n"Tinted Edge","1120 W Broad St, Falls Church","line1\nline2"\r\nBroad St Auto Spa,1047 W Broad St,"say ""hi"""\r\n';
    const { headers, rows } = parseCsv(text);
    expect(headers).toEqual(["name", "address", "notes"]);
    expect(rows).toEqual([
      ["Tinted Edge", "1120 W Broad St, Falls Church", "line1\nline2"],
      ["Broad St Auto Spa", "1047 W Broad St", 'say "hi"'],
    ]);
  });
  it("sniffs semicolon delimiters and skips blank rows", () => {
    expect(parseCsv("a;b\n1;2\n\n").rows).toEqual([["1", "2"]]);
  });
  it("round-trips through toCsv", () => {
    const csv = toCsv(["a", "b"], [["x,y", 'q"z']]);
    expect(parseCsv(csv).rows).toEqual([["x,y", 'q"z']]);
  });
});

describe("dedupe", () => {
  it("matches in priority order: place id, phone, domain, name+zip", () => {
    const index = createIndex<string>();
    index.add(dedupeKeys({ google_place_id: "P1", phone: "703-555-0100", website: "https://a.com", name: "A", postal_code: "22046" }), "a");
    index.add(dedupeKeys({ phone: "703-555-0199", name: "Maple & Vine", postal_code: "22046" }), "b");
    expect(index.match(dedupeKeys({ google_place_id: "P1" }))).toEqual({ entry: "a", by: "place_id" });
    expect(index.match(dedupeKeys({ phone: "+1 703 555 0100" }))).toEqual({ entry: "a", by: "phone" });
    expect(index.match(dedupeKeys({ website: "www.a.com/contact" }))).toEqual({ entry: "a", by: "domain" });
    expect(index.match(dedupeKeys({ name: "Maple and Vine LLC", postal_code: "22046-1234" }))).toEqual({ entry: "b", by: "name" });
    expect(index.match(dedupeKeys({ name: "Maple and Vine" }))).toBeNull();
  });
});
