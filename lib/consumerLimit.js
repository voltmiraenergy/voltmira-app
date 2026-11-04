// lib/consumerLimit.js — rate limiting for the consumer routes (bill reading, offer reading, assessment).
//
// The shared limiter (lib/ratelimit.js) falls back, in production without Upstash, to a counter in the live Supabase project, keyed
// by IP address. Consumer workflows must not touch that database, so they use this: Upstash when it is configured, otherwise a
// counter in memory. A memory counter is per server instance, so it does not protect a model's bill on its own: in production the
// routes that call a model stay switched off unless a limiter shared across servers exists (consumerAiAllowed).
import { isRateLimited, rateLimitBackend } from "./ratelimit.js";

/** "upstash" or "memory": never "postgres". */
export const consumerBackend = (env = process.env) => rateLimitBackend(env, { allowDb: false });

/** True when a limit shared by every server instance, and not the live database, is available. */
export const sharedLimiterAvailable = (env = process.env) => consumerBackend(env) === "upstash";

/** Local development may run on a memory counter; production may call a model only behind a shared one. */
export const consumerAiAllowed = (env = process.env) => env.NODE_ENV !== "production" || sharedLimiterAvailable(env);

/** True when the caller identified by `key` is over `max` requests in `windowMs`. Same shape as isRateLimited. */
export const consumerLimited = (key, max = 60, windowMs = 60_000, deps = {}) => isRateLimited(key, max, windowMs, { ...deps, allowDb: false });
