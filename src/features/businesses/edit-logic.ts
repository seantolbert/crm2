import type { AssessmentStatus } from "@/config/domain";

/**
 * Website status after an edit. "No website" is only ever set by the rep confirming it; a
 * missing URL otherwise means unverified. Adding a URL keeps an existing assessment, and
 * starts "not assessed" for a business that had none.
 */
export function nextWebsiteStatus(prev: AssessmentStatus | null, website: string | null, noWebsite: boolean): AssessmentStatus {
  if (noWebsite) return "no_website";
  if (!website) return "unverified";
  return prev === "draft" || prev === "completed" || prev === "not_audited" ? prev : "not_audited";
}
