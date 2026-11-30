/**
 * @file src/lib/log-safe.ts
 * @description What the API routes may write to the server's logs: sizes, counts, model names, timings and error kinds,
 * never the text people type or the text a model writes.
 * @author Thomas J McLeish
 * @copyright (c) 2026 Thomas J McLeish
 * @license MIT
 *
 * @see Key Concepts: Logging, Privacy
 *
 * Vercel keeps every line a route writes to the console, and whoever runs the site can read them. Notes, chat messages,
 * style references, suggestions and letters belong to the person writing, so the routes log their length instead.
 * src/__tests__/api/no-content-in-logs.test.ts fails if any route logs them.
 */

/** The length of a value if it is text, otherwise 0. Use in place of the text itself. */
export function chars(value: unknown): number {
  return typeof value === 'string' ? value.length : 0;
}

/**
 * Describes an error by its kind, and its HTTP status or code when it has one, e.g. "RateLimitError, status 429".
 *
 * Never the message: an OpenRouter moderation refusal quotes the flagged input, and a JSON parse error quotes the text
 * it failed on. Log this instead of the error object.
 */
export function describeError(error: unknown): string {
  if (!(error instanceof Error)) return `non-Error thrown (${typeof error})`;
  const { status, code } = error as Error & { status?: unknown; code?: unknown };
  const parts = [error.name || 'Error'];
  if (typeof status === 'number') parts.push(`status ${status}`);
  if (typeof code === 'string' || typeof code === 'number') parts.push(`code ${code}`);
  return parts.join(', ');
}

/** Milliseconds since `start` (a Date.now() value), for timing a model call. */
export function msSince(start: number): number {
  return Date.now() - start;
}
