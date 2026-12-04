/**
 * Lightweight, dependency-free in-memory fixed-window rate limiter.
 * Uses bounded storage and an unref'd cleanup interval to prevent memory leaks
 * and avoid blocking graceful process shutdown.
 */
export const createRateLimiter = ({
  windowMs = 60 * 1000,
  max = 60,
  message = "Too many requests, please try again later.",
  keyGenerator,
} = {}) => {
  const hits = new Map();
  const MAX_ENTRIES = 10000;

  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits.entries()) {
      if (now >= entry.resetAt) {
        hits.delete(key);
      }
    }
  }, Math.min(windowMs, 5 * 60 * 1000));

  if (typeof cleanupTimer.unref === "function") {
    cleanupTimer.unref();
  }

  return (req, res, next) => {
    const now = Date.now();
    const rawKey = keyGenerator
      ? keyGenerator(req)
      : req.user?._id
        ? `user:${req.user._id}`
        : `ip:${req.ip || req.socket?.remoteAddress || "unknown"}`;

    const key = String(rawKey);
    let entry = hits.get(key);

    if (!entry || now >= entry.resetAt) {
      if (!entry && hits.size >= MAX_ENTRIES) {
        const oldestKey = hits.keys().next().value;
        if (oldestKey !== undefined) {
          hits.delete(oldestKey);
        }
      }
      entry = { count: 1, resetAt: now + windowMs };
      hits.set(key, entry);
    } else {
      entry.count += 1;
    }

    const remaining = Math.max(0, max - entry.count);
    res.setHeader("X-RateLimit-Limit", String(max));
    res.setHeader("X-RateLimit-Remaining", String(remaining));
    res.setHeader("X-RateLimit-Reset", String(Math.ceil(entry.resetAt / 1000)));

    if (entry.count > max) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader("Retry-After", String(retryAfterSec));
      return res.status(429).json({
        success: false,
        message,
        retryAfterSeconds: retryAfterSec,
      });
    }

    return next();
  };
};
