// node --test scripts/build-scan-stats.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stats } from "./build-scan-stats.mjs";

const s = (lastStatus, auth, toolCount = null, writeTools = [], destructiveTools = []) => ({ lastStatus, auth, toolCount, writeTools, destructiveTools });

test("counts every server in the index and its part files by latest status", () => {
  const index = { latestScan: "2027-01-01", servers: [s("ok", "none", 3, ["create_x", "delete_x"], ["delete_x"]), s("auth_required", "oauth")] };
  const parts = [{ servers: [s("auth_required", "unknown"), s("unreachable", "unknown"), s("ok", "none", 0)] }, { servers: [s("error", "unknown"), s("payment_required", "unknown")] }];
  const meta = { run: "2027-01-01", prev: "2026-12-31", headline: { tracked: 586, stillAnswer: 564, changed: 79, toolsAdded: 17, toolsRemoved: 1, newWriteTools: 5 } };
  const r = stats(index, parts, meta);
  assert.equal(r.serversTracked, 7);
  assert.deepEqual(r.latestStatus, { answeredToolsList: 2, credentialsRequired: 2, credentialsRequiredByAuth: { oauth: 1, unknown: 1 }, paymentRequired: 1, unreachable: 1, error: 1 });
  assert.equal(r.toolListSeen, 2);
  assert.equal(r.toolListWithWriteTools, 1);
  assert.equal(r.toolListWithDestructiveTools, 1);
  assert.equal(r.toolChanges.serversChanged, 79);
  assert.equal(r.toolChanges.answeredBoth, 564);
  assert.match(r.source, /official MCP Registry/);
});

test("no meta: tool changes are null, counts still work", () => {
  const r = stats({ latestScan: "2027-01-01", servers: [s("ok", "none", 1)] }, [], null);
  assert.equal(r.toolChanges, null);
  assert.equal(r.serversTracked, 1);
});

test("committed data/scan-stats.json adds up", () => {
  const d = JSON.parse(readFileSync("data/scan-stats.json", "utf8"));
  const l = d.latestStatus;
  // paymentRequired added 2027-01-01 (absent in files built before it).
  assert.equal(l.answeredToolsList + l.credentialsRequired + (l.paymentRequired ?? 0) + l.unreachable + l.error, d.serversTracked);
  assert.match(d.latestScan, /^\d{4}-\d{2}-\d{2}$/);
});
