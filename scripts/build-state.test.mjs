// node --test scripts/build-state.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stateData, statePage, barChart, REPROBE, DRIFT_BASE, datasets, downloadsPage, checked, stateJsonLd } from "./build-state.mjs";
import { datasetProblems } from "./build-mcp-servers.mjs";

const stats = {
  latestScan: "2027-01-01",
  serversTracked: 1000,
  latestStatus: { answeredToolsList: 570, credentialsRequired: 340, credentialsRequiredByAuth: { oauth: 290, unknown: 50 }, unreachable: 30, error: 60 },
  toolListSeen: 575,
  toolListWithWriteTools: 230,
  toolListWithDestructiveTools: 100,
  toolChanges: { report: "https://github.com/robortdog/frontierbuilder-mcp/blob/drift-data/reports/2027-01-01/drift-summary.md" },
  data: `${DRIFT_BASE}latest/servers.json`,
};
const run = (run, prev, h, mode = "full") => ({ run, prev, mode, headline: { tracked: 586, toolsAdded: 0, toolsRemoved: 0, newWriteTools: 0, ...h } });
const files = {
  timeline: {
    runs: [
      run("2026-12-26", "2026-12-19", { toolsAdded: 265 }, "metrics-only"),
      run("2026-12-30", "2026-12-29", { toolsAdded: 13, toolsRemoved: 1 }),
      run("2026-12-31", "2026-12-30", { toolsAdded: 17 }),
      run("2027-01-01", "2026-12-31", { toolsAdded: 17, toolsRemoved: 1, newWriteTools: 5 }),
    ],
    events: [
      { run: "2026-12-26", url: "https://old.example/mcp", status: "ok", kinds: { tool_added: 1 } },
      { run: "2026-12-30", url: "https://a.example/mcp", status: "ok", kinds: { tool_added: 1 } },
      { run: "2026-12-31", url: "https://a.example/mcp", status: "ok", kinds: { tool_added: 1 } },
      { run: "2027-01-01", url: "https://b.example/mcp", status: "ok", kinds: { description_changed: 1 } },
      { run: "2027-01-01", url: "https://c.example/mcp", status: "error", kinds: {} },
    ],
  },
  registry: {
    "2026-12-28": { latestServers: 109335, remote: 79548 },
    "2027-01-01": { latestServers: 113784, remote: 83317 },
  },
  expand: {
    "2026-12-31": { counts: { ok: 60, auth_required: 30, error: 6, unreachable: 4, skipped: 9 } },
    "2027-01-01": { counts: { ok: 57, auth_required: 34, error: 6, unreachable: 3, not_scanned: 101 } },
  },
};

test("today's shares come from scan-stats and add up", () => {
  const st = stateData(stats, files);
  assert.equal(st.status.answered.pct, 57);
  assert.equal(st.status.login.pct, 34);
  assert.equal(st.status.loginOAuth.count + st.status.loginOther.count, st.status.login.count);
  assert.equal(st.status.down.count, 90);
  assert.equal(st.status.down.pct, 9);
  assert.equal(st.tools.withWriteTools.pct, 40);
  assert.equal(st.tools.withDeleteTools.count, 100);
  assert.equal(st.registry.remote, 83317);
  assert.equal(st.reprobe, REPROBE);
});

test("payment_required: counted and tiled only when present", () => {
  const none = stateData(stats, files);
  assert.equal(none.status.paymentRequired.count, 0);
  assert.doesNotMatch(statePage(none), /ask for payment/);
  const withPay = stateData({ ...stats, latestStatus: { ...stats.latestStatus, paymentRequired: 10 } }, files);
  assert.equal(withPay.status.paymentRequired.pct, 1);
  assert.match(statePage(withPay), /ask for payment, HTTP 402 with a payment offer \(10\)/);
});

test("this week: only runs whose previous scan is inside the 7 days; unique servers; status-only events left out", () => {
  const c = stateData(stats, files).changesThisWeek;
  assert.equal(c.runs, 3);
  assert.equal(c.serversChanged, 2);
  assert.equal(c.toolsAdded, 47);
  assert.equal(c.toolsRemoved, 2);
  assert.equal(c.from, "2026-12-29");
  assert.equal(c.to, "2027-01-01");
});

test("new this week: registry growth from the earliest held day in the window; no backfill", () => {
  const n = stateData(stats, files).newThisWeek;
  assert.deepEqual([n.from, n.to, n.entries, n.remote], ["2026-12-28", "2027-01-01", 4449, 3769]);
  const one = stateData(stats, { ...files, registry: { "2027-01-01": files.registry["2027-01-01"] } });
  assert.equal(one.newThisWeek, null);
  assert.equal(one.history.registry.length, 1);
});

test("history: scan status drops skipped/not_scanned; metrics-only run left out of tool changes", () => {
  const h = stateData(stats, files).history;
  assert.deepEqual(h.scanStatus.map((x) => x.scanned), [100, 100]);
  assert.deepEqual(h.toolChanges.map((x) => x.date), ["2026-12-30", "2026-12-31", "2027-01-01"]);
});

test("page: every headline number is a link to its source; cite, data link, registry credit", () => {
  const html = statePage(stateData(stats, files));
  for (const m of html.matchAll(/<a class="st-num" href="([^"]+)">/g)) assert.match(m[1], /^https:\/\//);
  assert.equal([...html.matchAll(/class="st-num"/g)].length, 11);
  assert.match(html, /id="cite"/);
  assert.match(html, /href="\/data\/state\.json"/);
  assert.match(html, /href="https:\/\/registry\.modelcontextprotocol\.io"/);
  assert.match(html, /<a href="\/state\/" aria-current="page">State of remote MCP servers<\/a>/);
  assert.match(html, /CC BY 4\.0/);
  assert.doesNotMatch(html, /style="/);
  assert.doesNotMatch(html, /\b(score|rating|dangerous|unsafe)\b/i);
});

test("chart: stacked bars carry a tooltip per segment and a legend", () => {
  const svg = barChart({ id: "x", label: "x", days: ["2027-01-01"], stacked: true, series: [{ name: "A", color: "#000", values: [60] }, { name: "B", color: "#111", values: [40] }] });
  assert.match(svg, /<title>2027-01-01: A 60%<\/title>/);
  assert.match(svg, /st-legend/);
});

test("committed data/state.json renders", () => {
  const st = JSON.parse(readFileSync("data/state.json", "utf8"));
  const s = st.status;
  assert.equal(s.answered.count + s.login.count + s.error.count + s.unreachable.count, st.tracked.servers);
  assert.ok(statePage(st).includes(st.latestScan));
});

test("Dataset JSON-LD: every dataset is valid; a broken one fails the build", () => {
  const st = stateData(stats, files);
  for (const d of Object.values(datasets(st))) assert.deepEqual(datasetProblems(d, { strict: true }), [], d.name);
  assert.equal(datasets(st).state.temporalCoverage, "2026-12-28/2027-01-01");
  const bad = stateJsonLd(st, { title: "t", description: "d" });
  delete bad.mainEntity.creator;
  assert.throws(() => checked(bad), /creator/);
  const html = downloadsPage(st);
  const ld = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1]);
  assert.equal(ld["@type"], "DataCatalog");
  assert.equal(ld.dataset.length, 3);
  assert.match(html, /CC BY 4\.0/);
});
