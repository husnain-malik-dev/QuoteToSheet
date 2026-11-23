import "server-only";
import { z } from "zod";

const EnvSchema = z.object({
  GEMINI_API_KEY: z.string().trim().min(1, "GEMINI_API_KEY is not set"),
  /** Fast model used for every document. */
  GEMINI_MODEL: z.string().trim().min(1).default("gemini-flash-lite-latest"),
  /**
   * Slower, more accurate model used only when the fast model's result fails
   * the arithmetic checks (typically handwriting). "none" disables it.
   */
  GEMINI_FALLBACK_MODEL: z
    .string()
    .trim()
    .min(1)
    .default("gemini-3.5-flash")
    .transform((value) => (value.toLowerCase() === "none" ? null : value)),
});

export type ServerEnv = z.infer<typeof EnvSchema>;

let cached: ServerEnv | undefined;

/**
 * Validated server configuration. Read lazily so `next build` works without
 * secrets; the first request fails with a clear message if they are missing.
 */
export function getServerEnv(): ServerEnv {
  if (cached) return cached;
  const result = EnvSchema.safeParse({
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_MODEL: process.env.GEMINI_MODEL || undefined,
    GEMINI_FALLBACK_MODEL: process.env.GEMINI_FALLBACK_MODEL || undefined,
  });
  if (!result.success) {
    const problems = result.error.issues.map((i) => i.message).join("; ");
    throw new Error(`Invalid server environment: ${problems}`);
  }
  cached = result.data;
  return cached;
}
