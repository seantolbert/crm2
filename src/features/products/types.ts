export const PRODUCT_KINDS = ["website", "app", "service"] as const;
export type ProductKind = (typeof PRODUCT_KINDS)[number];
export const PRODUCT_KIND_LABEL: Record<ProductKind, string> = { website: "Website", app: "App", service: "Service" };

export type Product = {
  id: string;
  name: string;
  shortName: string | null;
  kind: ProductKind;
  placeTypes: string[];
  searchTerms: string[];
  oneTimeValue: number;
  monthlyValue: number;
  pitch: string | null;
  color: string | null;
  active: boolean;
  sortOrder: number;
};

/** The label to show on chips: the short name when set. */
export const productLabel = (p: Pick<Product, "name" | "shortName">) => p.shortName || p.name;

/** Fixed swatch order for new products; products keep their color once saved. */
export const PRODUCT_COLORS = ["#74e0bc", "#8db8e0", "#e8b65d", "#b9a3f0", "#e8a07a", "#7ac8e8", "#d98fb8", "#a7c46e"] as const;

export type ProductPreset = Omit<Product, "id" | "active" | "sortOrder" | "color" | "oneTimeValue" | "monthlyValue">;

/**
 * Starter products for the niches you sell to. Places types are Google's own categories
 * (used to filter searches); search words are used where Google has no category.
 * Prices start at your Settings defaults and are yours to edit.
 */
export const PRODUCT_PRESETS: ProductPreset[] = [
  { name: "Auto repair website", shortName: "Auto repair", kind: "website", placeTypes: ["car_repair"], searchTerms: ["auto repair shop", "mechanic", "brake and transmission repair"], pitch: null },
  { name: "Auto detailing website", shortName: "Detailing", kind: "website", placeTypes: [], searchTerms: ["auto detailing", "car detailing", "mobile detailing", "ceramic coating"], pitch: null },
  { name: "Window tint website", shortName: "Tint", kind: "website", placeTypes: [], searchTerms: ["window tinting", "auto window tint", "paint protection film"], pitch: null },
  { name: "Barber website", shortName: "Barbers", kind: "website", placeTypes: ["barber_shop"], searchTerms: ["barber shop", "barbershop"], pitch: null },
  { name: "HVAC sheet metal ordering app", shortName: "HVAC app", kind: "app", placeTypes: [], searchTerms: ["hvac contractor", "heating and air conditioning contractor", "ductwork contractor"], pitch: null },
];
