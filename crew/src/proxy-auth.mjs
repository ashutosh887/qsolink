// Verifies the replay-proof X-KiroCrew-Proxy-V2 signature the Crew gateway adds to proxied requests.
// Follows the Node reference verifier in the Crew App Kit API reference (Reverse Proxy Authentication).
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const MAX_SKEW_SECONDS = 60;
const NONCE_RE = /^[0-9a-f]{32}$/;
const TIMESTAMP_RE = /^[0-9]{1,12}$/;

// One verifier per process, so its nonce cache outlives each request.
export function createProxyVerifier(secret, { maxEntries = 4096 } = {}) {
  const seen = new Map(); // nonce -> expiry in epoch seconds
  return function verify({ method, target, body = Buffer.alloc(0), signature, nonce, now = Date.now() / 1000 }) {
    if (!secret || typeof signature !== "string" || typeof nonce !== "string" || !NONCE_RE.test(nonce)) return false;
    const sep = signature.indexOf(":");
    if (sep < 0) return false;
    const ts = signature.slice(0, sep);
    if (!TIMESTAMP_RE.test(ts) || Math.abs(now - Number(ts)) > MAX_SKEW_SECONDS) return false;
    const given = Buffer.from(signature.slice(sep + 1), "utf8");
    const bodyHash = createHash("sha256").update(body).digest("hex");
    const expected = Buffer.from(createHmac("sha256", secret).update(`v2:${ts}:${nonce}:${method}:${target}:${bodyHash}`).digest("hex"), "utf8");
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return false;
    for (const [key, expiry] of seen) if (expiry < now) seen.delete(key);
    if (seen.has(nonce) || seen.size >= maxEntries) return false;
    seen.set(nonce, Number(ts) + MAX_SKEW_SECONDS);
    return true;
  };
}
