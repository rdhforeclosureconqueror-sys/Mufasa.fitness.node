"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { installRugbyProfileRoutes } = require("../src/routes/rugbyProfileRoutes");

test("Rugby private reads and writes run the authentication guard first", () => {
  const routes = new Map();
  const app = Object.fromEntries(["get", "post", "put"].map(method => [method,
    (path, ...handlers) => routes.set(`${method.toUpperCase()} ${path}`, handlers)]));
  let touchedStore = false;
  const requireAuth = (_req, res, _next) => res.status(401).json({ ok: false });
  const userStore = new Proxy({}, { get() { touchedStore = true; throw Error("Unexpected data access"); } });
  installRugbyProfileRoutes({ app, requireAuth, userStore });
  for (const route of ["GET /api/me/rugby/profile", "GET /api/me/rugby/assessments",
    "GET /api/me/rugby/checkins", "PUT /api/me/rugby/profile",
    "POST /api/me/rugby/assessments", "POST /api/me/rugby/checkins"]) {
    const handlers = routes.get(route);
    assert.ok(handlers, route);
    assert.equal(handlers[0], requireAuth, route);
    const res = { status(code) { this.code = code; return this; }, json(body) { this.body = body; } };
    handlers[0]({}, res, () => assert.fail("Anonymous request must not continue"));
    assert.equal(res.code, 401, route);
  }
  assert.equal(touchedStore, false);
});
