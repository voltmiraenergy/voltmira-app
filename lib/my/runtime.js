// lib/my/runtime.js: what the route files hand to the handlers in lib/my: the real environment, the caller's address, and the consumer limiter
// (Upstash when configured, otherwise this process's memory; never the live database, see lib/consumerLimit.js).
import { clientIp } from "../ratelimit.js";
import { consumerLimited } from "../consumerLimit.js";

export const deps = (req) => ({ env: process.env, ip: clientIp(req), limited: consumerLimited });
