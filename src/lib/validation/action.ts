import { z } from "zod";

/** Uniform result for server actions. Success is only returned after the write commits. */
export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string | undefined> };

export const ok = <T,>(data: T): ActionResult<T> => ({ ok: true, data });
export const fail = (error: string, fieldErrors?: Record<string, string | undefined>): ActionResult<never> => ({ ok: false, error, fieldErrors });

export function fromZod(error: z.ZodError): ActionResult<never> {
  const flat = z.flattenError(error).fieldErrors as Record<string, string[] | undefined>;
  const fieldErrors = Object.fromEntries(Object.entries(flat).map(([k, v]) => [k, v?.[0]]));
  return fail("Check the highlighted fields.", fieldErrors);
}

/** Map Postgres/PostgREST errors to a message safe to show the user. */
export function dbError(error: { code?: string; message?: string } | null | undefined, fallback = "Couldn't save. Try again."): ActionResult<never> {
  if (!error) return fail(fallback);
  if (error.code === "P0002") return fail(error.message ?? "Not found.");
  if (error.code === "22023") return fail(error.message ?? fallback);
  if (error.code === "23505") return fail("That already exists.");
  if (error.code === "23514") return fail("Some values aren't allowed. Check the form.");
  if (error.code === "23503") return fail("A linked record is missing or not yours.");
  console.error("Database error:", error);
  return fail(fallback);
}

export const uuid = z.uuid();
