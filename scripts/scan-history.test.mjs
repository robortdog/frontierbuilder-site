import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { changesHtml, historyFor, historyHtml, loadHistory, runLabel, scanJson } from "./scan-history.mjs";

const U = "https://a.example/mcp";
const srv = (over = {}) => ({ url: U, slug: "a-example", name: "A", uptime7d: { daysUp: 2, daysScanned: 3, from: "2026-12-30", to: "2027-01-01" }, ...over });

async function fixture() {
  const dir = await mkdtemp(join(tmpdir(), "drift-"));
  await mkdir(join(dir, "latest"), { recursive: true });
  await mkdir(join(dir, "index"), { recursive: true });
  await writeFile(join(dir, "latest", "timeline.json"), JSON.stringify({
    runs: [{ run: "2026-12-30" }, { run: "2026-12-30.0757" }, { run: "2026-12-31" }, { run: "2027-01-01" }],
    events: [
      { run: "2026-12-31", prev: "2026-12-30.0757", url: U, status: "ok", added: 2, removed: 0, breaking: 0, newWrite: 1, newDestructive: 1, kinds: { tool_added: 2 }, examples: { added: ["x", "del_y"], newWrite: ["del_y"] } },
      { run: "2026-12-31", prev: "2026-12-30", url: "https://other.example/", added: 1, kinds: {} },
    ],
  }));
  const day = (servers) => JSON.stringify({ servers });
  await writeFile(join(dir, "index", "2026-12-30.json"), day({ [U]: { status: "ok", toolCount: 3, sha: "s1", serverVersion: "1.0", httpStatus: 200 } }));
  await writeFile(join(dir, "index", "2026-12-31.json"), day({ [U]: { status: "ok", toolCount: 5, sha: "s2", serverVersion: "1.1", httpStatus: 200 } }));
  await writeFile(join(dir, "index", "2027-01-01.json"), day({ [U]: { status: "auth_required", httpStatus: 401 } }));
  await writeFile(join(dir, "index", "2026-12-30.0757.json"), day({}));
  return dir;
}

test("loadHistory keeps plain days only and historyFor builds rows and events", async () => {
  const hist = await loadHistory({ dir: await fixture() });
  assert.deepEqual(hist.runs, ["2026-12-30", "2026-12-31", "2027-01-01"]);
  const h = historyFor(srv(), hist);
  assert.equal(h.tracked, true);
  assert.deepEqual(h.days.map((d) => [d.date, d.status, d.toolCount, d.toolListChanged]), [
    ["2026-12-30", "ok", 3, null],
    ["2026-12-31", "ok", 5, true],
    ["2027-01-01", "auth_required", null, null],
  ]);
  assert.equal(h.events.length, 1);
  assert.equal(h.events[0].newWrite, 1);
  const html = historyHtml(srv(), h) + changesHtml(h);
  assert.match(html, /credentials required \(HTTP 401\)/);
  assert.match(html, /2026-12-30 07:57 UTC → 2026-12-31/);
  assert.match(html, /1 new write\/delete-type \(1 destructive-looking\): <code>del_y<\/code>/);
  assert.doesNotMatch(html, /score|rating/i);
});

test("servers outside the drift cohort get the 7-day summary only", async () => {
  const hist = await loadHistory({ dir: await fixture() });
  const h = historyFor(srv({ url: "https://not-tracked.example/" }), hist);
  assert.equal(h.tracked, false);
  assert.match(historyHtml(srv(), h), /Answered on 2 of 3 scanned days/);
  assert.equal(changesHtml(h), "");
  assert.equal(historyHtml(srv(), null).includes("Daily scan history"), true);
});

test("scanJson cites the registry and licence; runLabel formats re-runs", () => {
  const j = scanJson(srv(), null, { site: "https://frontierbuilder.ai", license: "CC BY 4.0", registry: "https://registry.modelcontextprotocol.io" });
  assert.equal(j.dailyHistory, null);
  assert.match(j.license, /official MCP Registry \(https:\/\/registry\.modelcontextprotocol\.io\)/);
  assert.equal(j.page, "https://frontierbuilder.ai/mcp/servers/a-example/");
  assert.equal(runLabel("2026-12-26.0137"), "2026-12-26 01:37 UTC");
  assert.equal(runLabel("2026-12-26"), "2026-12-26");
});
