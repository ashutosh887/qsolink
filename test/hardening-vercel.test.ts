// Regression: on Vercel the request socket can be null once the body is read, and /api/key must still answer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { createHandler } from "../src/server.ts";

test("POST /api/key answers when req.socket is null, as on Vercel", async () => {
  const handler = createHandler({ adaption: null } as never);
  const req = Object.assign(Readable.from([Buffer.from(JSON.stringify({ line: "WX:97035" }))]), {
    method: "POST", url: "/api/key",
    headers: { "content-type": "application/json", host: "qsolink.vercel.app", "x-forwarded-for": "1.2.3.4" },
  });
  Object.defineProperty(req, "socket", { value: null });
  const out: { status: number; body: string } = await new Promise((resolve) => {
    const res = {
      statusCode: 200, headers: {} as Record<string, unknown>,
      setHeader(k: string, v: unknown) { this.headers[k] = v; },
      writeHead(s: number, h?: Record<string, unknown>) { this.statusCode = s; Object.assign(this.headers, h ?? {}); return this; },
      end(b?: unknown) { resolve({ status: this.statusCode, body: String(b ?? "") }); },
    };
    handler(req as never, res as never);
  });
  assert.equal(out.status, 200, out.body);
  assert.equal(typeof JSON.parse(out.body).status, "string");
});
