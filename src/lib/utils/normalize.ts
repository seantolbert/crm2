/**
 * Normalization shared by the browser and server actions, so a duplicate key
 * computed on one side always matches the other. Ported from ../crm js/lib/normalize.js.
 *
 * phoneDigits() and domainOf() mirror the generated columns
 * businesses.phone_digits and businesses.website_domain.
 */

/** Last 10 digits, or null. '+1 (703) 555-0100' → '7035550100'. */
export function phoneDigits(phone: string | null | undefined): string | null {
  const digits = String(phone ?? "").replace(/\D/g, "");
  return digits ? digits.slice(-10) : null;
}

/** A NANP number has 10 digits, or 11 starting with 1. */
export function isValidPhone(phone: string | null | undefined): boolean {
  const digits = String(phone ?? "").replace(/\D/g, "");
  return digits.length === 10 || (digits.length === 11 && digits.startsWith("1"));
}

/** Host without scheme or www., lowercased. 'https://www.Acme.com/x' → 'acme.com'. */
export function domainOf(website: string | null | undefined): string | null {
  const match = String(website ?? "").match(/^\s*([a-z]+:\/\/)?(www\.)?([^/:?#\s]+)/i);
  return match?.[3] ? match[3].toLowerCase() : null;
}

export function normalizeEmail(email: string | null | undefined): string | null {
  const value = String(email ?? "").trim().toLowerCase();
  return value || null;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function isEmail(email: string | null | undefined): boolean {
  return EMAIL_RE.test(String(email ?? "").trim());
}

/** tel: href. 10 digits are assumed to be NANP. */
export function telHref(phone: string | null | undefined): string | null {
  const raw = String(phone ?? "");
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.length === 10) return `tel:+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `tel:+${digits}`;
  return `tel:${raw.trim().startsWith("+") ? "+" : ""}${digits}`;
}

/** (703) 555-0100 for NANP numbers; anything else is returned unchanged. */
export function formatPhone(phone: string | null | undefined): string {
  const digits = String(phone ?? "").replace(/\D/g, "");
  const ten = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  if (ten.length === 10) return `(${ten.slice(0, 3)}) ${ten.slice(3, 6)}-${ten.slice(6)}`;
  return phone ?? "";
}

/** Absolute http(s) URL with a lowercased host, or null for anything else. */
export function safeUrl(url: string | null | undefined): string | null {
  const value = String(url ?? "").trim();
  if (!value) return null;
  try {
    const parsed = new URL(/^[a-z]+:\/\//i.test(value) ? value : `https://${value}`);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (!parsed.hostname.includes(".")) return null;
    parsed.hostname = parsed.hostname.toLowerCase();
    return parsed.href;
  } catch {
    return null;
  }
}

/** Display form of a URL: host + path without scheme, www. or trailing slash. */
export function displayUrl(url: string | null | undefined): string {
  return String(url ?? "")
    .replace(/^[a-z]+:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/$/, "");
}

/** Lowercased, punctuation-free name for duplicate matching. */
export function normalizeName(name: string | null | undefined): string {
  return String(name ?? "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(llc|inc|co|corp|ltd|the)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
