import { describe, expect, it } from "vitest";
import { autoMap, buildCandidates, planImport, type Existing } from "@/features/import/logic";

describe("autoMap", () => {
  it("matches common export headers once each", () => {
    expect(autoMap(["Business Name", "Category", "Street", "Zip", "Phone #", "URL", "Owner", "Yelp Rating", "Notes"])).toEqual([
      "name", "industry", "address", "postal_code", "phone", "website", "contact_name", null, null,
    ]);
    expect(autoMap(["title", "address", "lat", "lng", "placeId", "E-mail"])).toEqual(["name", "address", "latitude", "longitude", "google_place_id", "contact_email"]);
    expect(autoMap(["Name", "Company"])).toEqual(["name", null]);
  });
});

describe("buildCandidates", () => {
  const mapping = autoMap(["Name", "Address", "Phone", "Website", "Owner", "Email", "Lat", "Lng"]);
  it("normalizes values and warns instead of failing", () => {
    const { candidates, skipped, warnings } = buildCandidates(
      [
        ["Tinted Edge", "1120 W Broad St", "(703) 555-0121", "tintededge.com", "Dana", "DANA@X.COM", "", ""],
        ["Bad Data Co", "1 Main St", "555-01", "not a url", "", "nope", "91", "-77"],
        ["", "2 Main St", "", "", "", "", "", ""],
        ["No Address", "", "", "", "", "", "", ""],
        ["Coords Only", "", "", "", "", "", "38.88", "-77.17"],
      ],
      mapping,
    );
    expect(candidates.map((c) => c.row)).toEqual([1, 2, 5]);
    expect(candidates[0]!.business.website).toBe("https://tintededge.com/");
    expect(candidates[0]!.contact).toEqual({ name: "Dana", email: "dana@x.com", role: null });
    expect(candidates[1]!.business).toMatchObject({ phone: null, website: null, latitude: null, longitude: null });
    expect(candidates[2]!.business).toMatchObject({ latitude: 38.88, longitude: -77.17 });
    expect(skipped.map((s) => [s.row, s.reason])).toEqual([[3, "Missing business name"], [4, "Missing address"]]);
    expect(warnings).toEqual({ invalidPhone: [2], invalidWebsite: [2], invalidEmail: [2], badCoordinates: [2] });
  });
});

describe("planImport", () => {
  it("merges into existing records and drops in-file duplicates", () => {
    const existing: Existing[] = [{ id: "e1", name: "Maple & Vine Salon", phone: "(703) 555-0132", website: null, postal_code: "22046", google_place_id: null }];
    const { candidates } = buildCandidates(
      [
        ["Maple and Vine", "210 N Maple Ave", "703.555.0132"],
        ["New Shop", "1 Main St", "703-555-0001"],
        ["New Shop LLC", "1 Main St", "+1 703 555 0001"],
      ],
      autoMap(["Name", "Address", "Phone"]),
    );
    const { planned, duplicates } = planImport(candidates, existing);
    expect(planned.map((p) => [p.row, p.action, p.action === "update" ? p.by : null])).toEqual([[1, "update", "phone"], [2, "create", null]]);
    expect(duplicates).toEqual([{ row: 3, reason: "Duplicate of row 2", values: [] }]);
  });
});
