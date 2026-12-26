import "./no-network.js";
import test from "node:test";
import assert from "node:assert/strict";
import { parseLog } from "../src/parsers/index.js";

// Convention stated only in docs/DESIGN.md: multi-value headers joined with ", ".
test("conformance T2: multi-value headers are joined with ', '", () => {
  const l = JSON.stringify({ level: "info", ts: 1795140000, logger: "http.log.access", msg: "handled request", status: 200, size: 1, request: { remote_ip: "198.51.100.7", method: "GET", host: "h", uri: "/", headers: { "User-Agent": ["x"], Accept: ["text/html", "application/json"] } } });
  const { records } = parseLog(l, "caddy" as never);
  assert.equal(records[0].headers?.accept, "text/html, application/json");
});
