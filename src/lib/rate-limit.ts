interface BucketEntry {
  timestamps: number[];
}

declare global {
  var __aiArenaRateLimitMap: Map<string, BucketEntry> | undefined;
}

function getStore(): Map<string, BucketEntry> {
  if (!globalThis.__aiArenaRateLimitMap) {
    globalThis.__aiArenaRateLimitMap = new Map();
  }
  return globalThis.__aiArenaRateLimitMap;
}

/**
 * Lightweight sliding-window rate limiter safe for college NAT IPs
 * when scoped by (route + ip + identifier) while blocking rapid brute force.
 */
export function checkRateLimit(
  bucketKey: string,
  limit: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const store = getStore();
  const cutoff = now - windowMs;

  const entry = store.get(bucketKey) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((t) => t > cutoff);

  if (entry.timestamps.length >= limit) {
    const oldest = entry.timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    store.set(bucketKey, entry);
    return { allowed: false, retryAfterSec };
  }

  entry.timestamps.push(now);
  store.set(bucketKey, entry);

  // Bounded memory cleanup under high traffic
  if (store.size > 5000) {
    for (const [k, v] of store.entries()) {
      if (v.timestamps.length === 0 || v.timestamps[v.timestamps.length - 1] <= cutoff) {
        store.delete(k);
      }
    }
  }

  return { allowed: true, retryAfterSec: 0 };
}

export function getClientIp(headers: Headers): string {
  const xff = headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]?.trim() || "unknown";
  return headers.get("x-real-ip") || "unknown";
}
