import { env } from '../config/env.js';

export interface RateLimitPolicy {
  readonly limit: number;
  readonly ttl: number;
  readonly blockDuration: number;
}

function policy(limit: number): RateLimitPolicy {
  return {
    limit,
    ttl: env.rateLimit.ttlMs,
    blockDuration: env.rateLimit.blockMs,
  };
}

/**
 * Route-level overrides for endpoints that are expensive or attractive to
 * abuse. The global default stays permissive enough for normal navigation.
 */
export const RATE_LIMITS = {
  ai: policy(20),
  uploads: policy(60),
  archive: policy(10),
  exports: policy(30),
  auditExport: policy(5),
  whatsapp: policy(30),
  whatsappWebhook: policy(600),
  sync: policy(120),
} as const;
