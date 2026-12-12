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

interface FailureLockEntry {
  failures: number;
  windowStart: number;
  lockedUntil: number;
}

const MAX_LOGIN_FAILURES = 10;
const FAILURE_WINDOW_MS = 15 * 60_000;
const LOCKOUT_DURATION_MS = 15 * 60_000;

const globalForFailLock = globalThis as unknown as {
  __aiArenaFailLockMap?: Map<string, FailureLockEntry>;
};

function getFailLockStore(): Map<string, FailureLockEntry> {
  if (!globalForFailLock.__aiArenaFailLockMap) {
    globalForFailLock.__aiArenaFailLockMap = new Map();
  }
  return globalForFailLock.__aiArenaFailLockMap;
}

/**
 * Checks whether a `(scope, ip, identity)` key is temporarily locked out due to repeated failures.
 */
export function checkLoginFailureLock(lockKey: string): {
  locked: boolean;
  retryAfterSec: number;
} {
  const now = Date.now();
  const store = getFailLockStore();
  const entry = store.get(lockKey);
  if (!entry) return { locked: false, retryAfterSec: 0 };

  if (entry.lockedUntil > now) {
    return {
      locked: true,
      retryAfterSec: Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000)),
    };
  }

  if (now - entry.windowStart > FAILURE_WINDOW_MS) {
    store.delete(lockKey);
  }
  return { locked: false, retryAfterSec: 0 };
}

/**
 * Records a failed login attempt and engages a 15-minute lockout after 10 failures.
 */
export function recordLoginFailure(lockKey: string): {
  locked: boolean;
  retryAfterSec: number;
} {
  const now = Date.now();
  const store = getFailLockStore();
  const existing = store.get(lockKey);

  if (!existing || now - existing.windowStart > FAILURE_WINDOW_MS) {
    store.set(lockKey, { failures: 1, windowStart: now, lockedUntil: 0 });
    return { locked: false, retryAfterSec: 0 };
  }

  const nextFailures = existing.failures + 1;
  if (nextFailures >= MAX_LOGIN_FAILURES) {
    const lockedUntil = now + LOCKOUT_DURATION_MS;
    store.set(lockKey, {
      failures: nextFailures,
      windowStart: existing.windowStart,
      lockedUntil,
    });
    return {
      locked: true,
      retryAfterSec: Math.ceil(LOCKOUT_DURATION_MS / 1000),
    };
  }

  store.set(lockKey, {
    failures: nextFailures,
    windowStart: existing.windowStart,
    lockedUntil: existing.lockedUntil,
  });

  if (store.size > 5000) {
    for (const [k, v] of store.entries()) {
      if (v.lockedUntil <= now && now - v.windowStart > FAILURE_WINDOW_MS) {
        store.delete(k);
      }
    }
  }

  return { locked: false, retryAfterSec: 0 };
}

export function clearLoginFailures(lockKey: string): void {
  getFailLockStore().delete(lockKey);
}
