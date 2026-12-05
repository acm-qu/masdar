// Fixed-window per-IP limiter. In-memory, so each lsnode worker counts separately;
// shortcut: limits are per worker (~3x effective), upgrade to a DB-backed counter if abuse appears.
export default function rateLimit({ max, windowMs }) {
  const hits = new Map();
  setInterval(() => hits.clear(), windowMs).unref();
  return (req, res, next) => {
    const n = (hits.get(req.ip) || 0) + 1;
    hits.set(req.ip, n);
    if (n > max) return res.status(429).json({ error: 'Too many requests. Please try again later.' });
    next();
  };
}
