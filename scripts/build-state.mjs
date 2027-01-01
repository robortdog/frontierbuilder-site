#!/usr/bin/env node
// State of remote MCP servers (/state/): one page of today's numbers plus simple trends, rebuilt with the daily refresh.
//
// Inputs (all already published; nothing is backfilled, a day we do not hold is left out):
//   data/scan-stats.json                          today's counts over every tracked server (scripts/build-scan-stats.mjs)
//   drift-data registry/<day>.json                official MCP Registry size per day (entries, remote, packages)
//   drift-data expand/runs/<day>.json             registry-wide scan of that day: servers scanned and their status
//   drift-data latest/timeline.json               every drift run's headline and per-server tool-change events
// Outputs:
//   data/state.json                               every number on the page, its source URL and the daily history (CC BY 4.0)
//   state/index.html                              the page, rendered from data/state.json only
//   downloads/index.html                          data downloads page (schema.org DataCatalog of our datasets)
// Usage:
//   node scripts/build-state.mjs                  fetch drift-data live, write data/state.json and state/index.html
//   node scripts/build-state.mjs --dir=<path>     read a local copy of the drift-data branch instead
//   node scripts/build-state.mjs --check          re-render state/index.html from data/state.json; fail if it differs
// No dependencies. Facts only, no scores.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { datasetProblems, ldJson } from "./build-mcp-servers.mjs";
import { renderCard, pngSize, W as OG_W, H as OG_H } from "./og-image.mjs";

export const SITE = "https://frontierbuilder.ai";
export const PATH = "/state/";
export const DRIFT_BASE = "https://raw.githubusercontent.com/robortdog/frontierbuilder-mcp/drift-data/";
export const REGISTRY_URL = "https://registry.modelcontextprotocol.io";
export const DATA_LICENSE = "https://creativecommons.org/licenses/by/4.0/";
export const STATE_JSON = "data/state.json";
export const STATE_HTML = "state/index.html";
export const DOWNLOADS_PATH = "/downloads/";
export const DOWNLOADS_HTML = "downloads/index.html";
const CSS_VERSION = "d4f4678c";
export const BEACON_VERSION = "1";
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * One-off re-probe of the 2027-01-01 run's error/unreachable servers (frontierbuilder-mcp PR #66). A fixed fact about
 * that day, shown next to today's error and unreachable shares; not recomputed daily.
 */
export const REPROBE = {
  date: "2027-01-01",
  sampled: 100,
  population: 6292,
  reallyDown: 93,
  runProbed: 69842,
  reportedPct: 9.0,
  estimatePct: 8.4,
  interval95: "7.8–8.7%",
  source: "https://github.com/robortdog/frontierbuilder-mcp/blob/main/reports/2027-01-01-error-sample.md",
};

export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmt = (n) => Number(n).toLocaleString("en-US");
const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : 0);
const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const human = (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** Reads the drift-data files the page needs. Days come from the drift timeline; a missing file is skipped. */
export async function collect({ dir, fetchImpl = fetch, latest } = {}) {
  const get = dir
    ? async (p) => JSON.parse(await readFile(join(dir, p), "utf8"))
    : async (p) => { const r = await fetchImpl(DRIFT_BASE + p); if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`); return r.json(); };
  const timeline = await get("latest/timeline.json");
  const days = new Set((timeline.runs ?? []).map((r) => String(r.run).slice(0, 10)).filter((d) => DAY.test(d)));
  if (latest) days.add(latest);
  const registry = {}, expand = {};
  for (const d of [...days].sort()) {
    try { registry[d] = await get(`registry/${d}.json`); } catch { /* not held for that day */ }
    try { expand[d] = await get(`expand/runs/${d}.json`); } catch { /* no registry-wide run that day */ }
  }
  return { timeline, registry, expand };
}

/** Pure: every number on the page, with its source, from scan-stats.json and the drift-data files. */
export function stateData(stats, { timeline, registry, expand }) {
  const latest = stats.latestScan;
  if (!DAY.test(latest ?? "")) throw new Error("scan-stats: latestScan missing");
  const l = stats.latestStatus;
  const tracked = stats.serversTracked;
  const regDays = Object.keys(registry).filter((d) => d <= latest).sort();
  const regDay = regDays.at(-1);
  if (!regDay) throw new Error("no registry/<day>.json held");
  const reg = registry[regDay];

  // "This week": the 7 days before the latest scan. A drift run counts when the scan it compares against is inside it.
  const weekStart = addDays(latest, -7);
  const runs = (timeline.runs ?? []).filter((r) => r.run.slice(0, 10) <= latest);
  const weekRuns = runs.filter((r) => String(r.prev).slice(0, 10) >= weekStart);
  const weekRunIds = new Set(weekRuns.map((r) => r.run));
  // A tool-list change event: the server answered and something in its tools changed (status-only events are left out).
  const changeEvents = (timeline.events ?? []).filter((e) => e.status === "ok" && Object.keys(e.kinds ?? {}).length);
  const weekEvents = changeEvents.filter((e) => weekRunIds.has(e.run));
  const sum = (xs, k) => xs.reduce((a, r) => a + (r.headline?.[k] ?? 0), 0);
  const lastRun = runs.at(-1);
  const weekFrom = weekRuns.length ? weekRuns.map((r) => String(r.prev).slice(0, 10)).sort()[0] : null;

  // Registry growth this week: latest held day against the earliest held day inside the week.
  const regWeek = regDays.filter((d) => d >= weekStart);
  const regFrom = regWeek[0];

  const history = {
    registry: regDays.map((d) => ({ date: d, entries: registry[d].latestServers, remote: registry[d].remote, source: `${DRIFT_BASE}registry/${d}.json` })),
    scanStatus: Object.keys(expand).filter((d) => d <= latest).sort().map((d) => {
      const c = expand[d].counts ?? {};
      const row = { date: d, ok: c.ok ?? 0, authRequired: c.auth_required ?? 0, error: c.error ?? 0, unreachable: c.unreachable ?? 0 };
      // payment_required (HTTP 402 with a payment offer) from 2027-01-02 on: counted in scanned, no own series (a handful a day).
      return { ...row, scanned: row.ok + row.authRequired + row.error + row.unreachable + (c.payment_required ?? 0), source: `${DRIFT_BASE}expand/runs/${d}.json` };
    }),
    toolChanges: [...new Set(runs.filter((r) => r.mode !== "metrics-only").map((r) => r.run.slice(0, 10)))].sort().map((d) => {
      const rs = runs.filter((r) => r.mode !== "metrics-only" && r.run.slice(0, 10) === d);
      const ids = new Set(rs.map((r) => r.run));
      const servers = new Set(changeEvents.filter((e) => ids.has(e.run)).map((e) => e.url)).size;
      return { date: d, serversChanged: servers, toolsAdded: sum(rs, "toolsAdded"), toolsRemoved: sum(rs, "toolsRemoved"), cohort: rs.at(-1).headline?.tracked ?? null };
    }),
  };

  const scanStats = `${SITE}/data/scan-stats.json`;
  const serversJson = stats.data ?? `${DRIFT_BASE}latest/servers.json`;
  const timelineUrl = `${DRIFT_BASE}latest/timeline.json`;
  return {
    title: "State of remote MCP servers",
    latestScan: latest,
    url: `${SITE}${PATH}`,
    registry: { date: regDay, entries: reg.latestServers, remote: reg.remote, source: `${DRIFT_BASE}registry/${regDay}.json`, registry: REGISTRY_URL },
    tracked: { servers: tracked, source: scanStats, data: serversJson },
    status: {
      answered: { count: l.answeredToolsList, pct: pct(l.answeredToolsList, tracked) },
      login: { count: l.credentialsRequired, pct: pct(l.credentialsRequired, tracked) },
      loginOAuth: { count: l.credentialsRequiredByAuth?.oauth ?? 0, pct: pct(l.credentialsRequiredByAuth?.oauth ?? 0, tracked) },
      loginOther: { count: l.credentialsRequired - (l.credentialsRequiredByAuth?.oauth ?? 0), pct: pct(l.credentialsRequired - (l.credentialsRequiredByAuth?.oauth ?? 0), tracked) },
      paymentRequired: { count: l.paymentRequired ?? 0, pct: pct(l.paymentRequired ?? 0, tracked) },
      error: { count: l.error, pct: pct(l.error, tracked) },
      unreachable: { count: l.unreachable, pct: pct(l.unreachable, tracked) },
      down: { count: l.error + l.unreachable, pct: pct(l.error + l.unreachable, tracked) },
      source: scanStats,
    },
    reprobe: REPROBE,
    tools: {
      toolListSeen: stats.toolListSeen,
      withWriteTools: { count: stats.toolListWithWriteTools, pct: pct(stats.toolListWithWriteTools, stats.toolListSeen) },
      withDeleteTools: Number.isInteger(stats.toolListWithDestructiveTools)
        ? { count: stats.toolListWithDestructiveTools, pct: pct(stats.toolListWithDestructiveTools, stats.toolListSeen) }
        : null,
      source: scanStats,
    },
    changesThisWeek: weekRuns.length ? {
      from: weekFrom,
      to: lastRun.run.slice(0, 10),
      runs: weekRuns.length,
      cohort: lastRun.headline?.tracked ?? null,
      serversChanged: new Set(weekEvents.map((e) => e.url)).size,
      toolsAdded: sum(weekRuns, "toolsAdded"),
      toolsRemoved: sum(weekRuns, "toolsRemoved"),
      newWriteTools: sum(weekRuns, "newWriteTools"),
      source: timelineUrl,
      latestReport: stats.toolChanges?.report ?? null,
    } : null,
    newThisWeek: regFrom && regFrom < regDay ? {
      from: regFrom,
      to: regDay,
      entries: reg.latestServers - registry[regFrom].latestServers,
      remote: reg.remote - registry[regFrom].remote,
      source: [`${DRIFT_BASE}registry/${regFrom}.json`, `${DRIFT_BASE}registry/${regDay}.json`],
    } : null,
    history,
    definitions: {
      registryEntries: "Server names in the official MCP Registry's public API (/v0/servers), latest version of each.",
      remote: "Registry servers that list at least one remote (HTTP) endpoint.",
      tracked: "Remote servers from the registry that our daily read-only scan tracks (initialize and tools/list only, no credentials).",
      answered: "Latest scan: tools/list answered without credentials.",
      login: "Latest scan: HTTP 401/403 or an auth error before tools/list. OAuth = the challenge led to published OAuth protected-resource metadata (RFC 9728); other = any other refusal.",
      paymentRequired: "Latest scan: HTTP 402 with a payment offer for the caller (for example x402). Nothing is paid; a 402 from a hosting platform that disabled the project counts as error.",
      error: "Latest scan: an HTTP or protocol error (for example HTTP 5xx or a reply that is not MCP).",
      unreachable: "Latest scan: no answer (DNS failure, timeout or connection error).",
      writeTools: "Servers whose last tool list has at least one write-type tool (by the server's annotations or a write verb in the name or description). Delete-type is the subset with destructiveHint or a destructive verb.",
      toolChanges: "Servers in the daily drift cohort whose tool list, parameters, descriptions, annotations or server version changed in a drift run in the period.",
      newThisWeek: "Growth of the official MCP Registry between the earliest and latest registry counts we hold inside the last 7 days.",
    },
    license: `CC BY 4.0 (${DATA_LICENSE}); credit "Frontier Builder (frontierbuilder.ai)". Registry metadata and counts of registry entries describe the official MCP Registry (${REGISTRY_URL}) and keep its terms.`,
    method: `${SITE}/mcp/servers/#method`,
    generatedBy: "scripts/build-state.mjs",
  };
}

// --- charts: inline SVG, no script, native <title> tooltips; each has a table view ---

// Categorical slots (validated for CVD and contrast on the #0F1420 panel): answered, login, error, unreachable.
export const COLORS = { answered: "#1AA3BA", login: "#8B7CF6", error: "#E0699F", unreachable: "#BE8F27" };
const W = 640, H = 200, PAD = { l: 52, r: 8, t: 10, b: 24 };
const niceMax = (v) => { if (v <= 0) return 1; const p = 10 ** Math.floor(Math.log10(v)); return Math.ceil(v / p) * p; };
const short = (d) => d.slice(5);

/** Grouped (or stacked-to-100%) bars. series: [{ key, name, color, values[] }]. */
export function barChart({ id, label, days, series, stacked = false, unit = "" }) {
  const iw = W - PAD.l - PAD.r, ih = H - PAD.t - PAD.b;
  const max = stacked ? 100 : niceMax(Math.max(...series.flatMap((s) => s.values)));
  const y = (v) => PAD.t + ih - (v / max) * ih;
  const slot = iw / Math.max(days.length, 1);
  const gap = 2;
  const bw = stacked ? Math.min(44, slot * 0.6) : Math.min(22, (slot * 0.7) / series.length);
  const out = [];
  for (const t of [0, max / 2, max]) {
    out.push(`<line x1="${PAD.l}" x2="${W - PAD.r}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}" stroke="#1E2638" stroke-width="1"/>`);
    out.push(`<text x="${PAD.l - 6}" y="${(y(t) + 4).toFixed(1)}" text-anchor="end" fill="#8D97AB" font-size="11">${stacked ? `${t}%` : fmt(t)}</text>`);
  }
  days.forEach((d, i) => {
    const cx = PAD.l + slot * i + slot / 2;
    if (stacked) {
      let acc = 0;
      for (const s of series) {
        const v = s.values[i];
        if (!v) continue;
        const top = y(acc + v), h = y(acc) - top;
        out.push(`<rect x="${(cx - bw / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(h - gap, 0.5).toFixed(1)}" fill="${s.color}"><title>${esc(`${d}: ${s.name} ${v}%`)}</title></rect>`);
        acc += v;
      }
    } else {
      const x0 = cx - (bw * series.length + gap * (series.length - 1)) / 2;
      series.forEach((s, k) => {
        const v = s.values[i];
        const top = y(v);
        out.push(`<rect x="${(x0 + k * (bw + gap)).toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(y(0) - top, 0.5).toFixed(1)}" rx="2" fill="${s.color}"><title>${esc(`${d}: ${s.name} ${fmt(v)}${unit}`)}</title></rect>`);
      });
    }
    out.push(`<text x="${cx.toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="#8D97AB" font-size="11">${esc(short(d))}</text>`);
  });
  const legend = series.length > 1
    ? `<ul class="st-legend">${series.map((s) => `<li><svg width="10" height="10" aria-hidden="true"><rect width="10" height="10" rx="2" fill="${s.color}"/></svg>${esc(s.name)}</li>`).join("")}</ul>`
    : "";
  return `${legend}<svg class="st-chart" id="${esc(id)}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${out.join("")}</svg>`;
}

const table = (head, rows) =>
  `<details class="st-table"><summary>Table view</summary><div class="md-scroll"><table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`)
    .join("")}</tbody></table></div></details>`;

const src = (url, text = "source") => `<a class="st-src" href="${esc(url)}">${esc(text)}</a>`;

function tile(value, label, source, note = "") {
  return `        <li class="st-tile"><a class="st-num" href="${esc(source)}">${value}</a><span class="st-label">${label}</span>${note ? `<span class="st-note">${note}</span>` : ""}</li>`;
}

const NAV = [["/check/", "Check"], ["/mcp/servers/", "Servers"], ["/state/", "State"], ["/deadlines/", "Deadlines"], ["/radar/", "Radar"], ["/deep-tests/", "Deep Tests"], ["/field-tests/", "Field Tests"], ["/weekly/", "Weekly"], ["/tools/", "Tools"]];

/** Shared page shell (head, nav, footer) for /state/ and /downloads/. */
function shell({ title, description, path, body, jsonLd = null, head = "", css = [], og = null }) {
  const img = og ?? { url: `${SITE}/og-image.png`, width: 1600, height: 900, alt: "Frontier Builder: independent risk data for AI agent tools" };
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self' https://mcp.frontierbuilder.ai; object-src 'none'; base-uri 'none'; form-action 'none'">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta name="theme-color" content="#07090E">
  <link rel="canonical" href="${SITE}${path}">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="alternate" type="application/rss+xml" href="/feed.xml" title="Frontier Builder">
${head}  <meta property="og:site_name" content="Frontier Builder">
  <meta property="og:type" content="website">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${SITE}${path}">
  <meta property="og:image" content="${esc(img.url)}">
  <meta property="og:image:width" content="${img.width}">
  <meta property="og:image:height" content="${img.height}">
  <meta property="og:image:alt" content="${esc(img.alt)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:site" content="@robortdog">
  <meta name="twitter:image" content="${esc(img.url)}">
  <link rel="stylesheet" href="/styles.css?v=${CSS_VERSION}">
  <link rel="stylesheet" href="/tools/mcp-drift/drift.css?v=2">
${css.map((c) => `  <link rel="stylesheet" href="${c}">
`).join("")}${jsonLd ? `  <script type="application/ld+json">${ldJson(jsonLd)}</script>
` : ""}</head>
<body>
<!--email_off-->
  <header class="topbar">
    <div class="wrap topbar-inner">
      <a class="logo" href="/" aria-label="Frontier Builder home">
        <svg width="22" height="22" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#0F1420"/><path d="M9 23V9h12M9 16h9" stroke="#22D3EE" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="23.5" cy="22.5" r="2.5" fill="#22D3EE"/></svg>
        <span>Frontier Builder</span>
      </a>
      <nav class="nav nav-sub" aria-label="Sections">
${NAV.map(([href, label]) => `        <a href="${href}"${href === path ? ' aria-current="page"' : ""}>${label}</a>`).join("\n")}
      </nav>
    </div>
  </header>

  <main class="wrap article-wrap tool-wrap" lang="en">
${body}
  </main>

  <footer class="footer">
    <div class="wrap footer-inner">
      <div>
        <strong>Frontier Builder</strong>
        <p class="muted small" data-i18n="footer.note">Independent, hands-on, no sponsored rankings.</p>
        <p class="muted small">Data source: the official MCP Registry (<a href="${REGISTRY_URL}">${REGISTRY_URL}</a>), public API <code>/v0/servers</code>; we scan the listed remote servers read-only every day.</p>
      </div>
      <ul class="footer-links">
        <li><a href="/">frontierbuilder.ai</a></li>
        <li><a href="mailto:hi@frontierbuilder.ai">hi@frontierbuilder.ai</a></li>
        <li><a href="/feed.xml">RSS</a></li>
        <li><a href="/llms.txt">/llms.txt</a></li>
        <li><a href="/guides/">Guides</a></li>
        <li><a href="/corrections/">Corrections</a></li>
        <li><a href="/privacy/">Privacy</a></li>
        <li><a href="/support/">Support</a></li>
        <li><a href="https://x.com/robortdog" target="_blank" rel="noopener">X @robortdog</a></li>
      </ul>
    </div>
  </footer>
  <script src="/app.js?v=${CSS_VERSION}" defer></script>
  <script src="/beacon.js?v=${BEACON_VERSION}" defer></script>
<!--/email_off-->
</body>
</html>
`;
}

export const STATE_OG = "state/og.png";
/** The /state/ social card: the share that answer without login, in plain type (scripts/og-image.mjs). */
export function stateCard(st) {
  const s = st.status;
  return {
    kicker: `State of remote MCP servers · ${st.latestScan}`,
    number: `${s.answered.pct.toFixed(1)}%`,
    label: `of ${fmt(st.tracked.servers)} tracked remote MCP servers answered tools/list without login; ${s.login.pct.toFixed(1)}% ask for login, ${s.down.pct.toFixed(1)}% error or unreachable`,
    footer: "frontierbuilder.ai/state · source: official MCP Registry + our daily scan · CC BY 4.0",
  };
}
const stateOg = (st) => {
  const c = stateCard(st);
  return { url: `${SITE}/${STATE_OG}?v=${st.latestScan}`, width: OG_W, height: OG_H, alt: `${c.number} ${c.label} (${st.latestScan})` };
};

/** Pure: the /state/ page from data/state.json. */
export function statePage(st) {
  const s = st.status, t = st.tools, c = st.changesThisWeek, n = st.newThisWeek, r = st.reprobe;
  const title = `State of remote MCP servers (${st.latestScan}) · Frontier Builder`;
  const description = `${fmt(st.registry.remote)} remote servers in the official MCP Registry; we track ${fmt(st.tracked.servers)}. Latest daily scan: ${s.answered.pct.toFixed(1)}% answer without login, ${s.login.pct.toFixed(1)}% ask for login, ${s.down.pct.toFixed(1)}% error or unreachable. Facts only, updated daily.`;
  const h = st.history;
  const regChart = h.registry.length
    ? barChart({
      id: "chart-registry",
      label: `Official MCP Registry size per day, ${h.registry[0].date} to ${h.registry.at(-1).date}`,
      days: h.registry.map((x) => x.date),
      series: [
        { name: "Registry entries", color: COLORS.answered, values: h.registry.map((x) => x.entries) },
        { name: "With a remote endpoint", color: COLORS.login, values: h.registry.map((x) => x.remote) },
      ],
    }) + table(["Day", "Registry entries", "Remote", "Source"], h.registry.map((x) => [esc(x.date), fmt(x.entries), fmt(x.remote), src(x.source, "registry/" + x.date + ".json")]))
    : "<p>No registry counts held yet.</p>";
  const stRows = h.scanStatus.map((x) => ({ ...x, p: { ok: pct(x.ok, x.scanned), authRequired: pct(x.authRequired, x.scanned), error: pct(x.error, x.scanned), unreachable: pct(x.unreachable, x.scanned) } }));
  const statusChart = stRows.length
    ? barChart({
      id: "chart-status",
      label: "Registry-wide daily scan: share of scanned servers by result, per day",
      days: stRows.map((x) => x.date),
      stacked: true,
      series: [
        { name: "Answered tools/list", color: COLORS.answered, values: stRows.map((x) => x.p.ok) },
        { name: "Asked for login", color: COLORS.login, values: stRows.map((x) => x.p.authRequired) },
        { name: "Error", color: COLORS.error, values: stRows.map((x) => x.p.error) },
        { name: "Unreachable", color: COLORS.unreachable, values: stRows.map((x) => x.p.unreachable) },
      ],
    }) + table(["Day", "Scanned", "Answered", "Login", "Error", "Unreachable", "Source"], stRows.map((x) => [esc(x.date), fmt(x.scanned), `${fmt(x.ok)} (${x.p.ok}%)`, `${fmt(x.authRequired)} (${x.p.authRequired}%)`, `${fmt(x.error)} (${x.p.error}%)`, `${fmt(x.unreachable)} (${x.p.unreachable}%)`, src(x.source, "expand/runs/" + x.date + ".json")]))
    : "<p>No registry-wide scan runs held yet.</p>";
  const chChart = h.toolChanges.length
    ? barChart({
      id: "chart-changes",
      label: "Servers in the daily drift cohort with a tool-list change, per day",
      days: h.toolChanges.map((x) => x.date),
      series: [{ name: "Servers changed", color: COLORS.answered, values: h.toolChanges.map((x) => x.serversChanged) }],
    }) + table(["Day", "Servers changed", "Tools added", "Tools removed", "Cohort"], h.toolChanges.map((x) => [esc(x.date), fmt(x.serversChanged), fmt(x.toolsAdded), fmt(x.toolsRemoved), x.cohort === null ? "—" : fmt(x.cohort)]))
    : "<p>No drift runs held yet.</p>";
  const cite = `Frontier Builder, "State of remote MCP servers", ${st.latestScan}, ${st.url}. Data: CC BY 4.0. Registry data: official MCP Registry (${REGISTRY_URL}).`;

  const body = `    <header class="article-head">
      <p class="eyebrow">frontierbuilder.ai/state · rebuilt daily · English only</p>
      <h1>State of remote MCP servers</h1>
      <p class="article-meta">Today's numbers from the <a href="${REGISTRY_URL}">official MCP Registry</a> and our daily read-only scan of the remote servers it lists (<code>initialize</code> and <code>tools/list</code> only, no credentials, no tool calls). Facts only, no scores. Every number links to the file it comes from. Latest scan: <time datetime="${esc(st.latestScan)}">${esc(human(st.latestScan))}</time>.</p>
    </header>

    <section class="md-panel" aria-labelledby="st-today">
      <h2 id="st-today">Today</h2>
      <ul class="st-tiles">
${tile(fmt(st.registry.entries), `servers in the official MCP Registry (${esc(st.registry.date)})`, st.registry.source)}
${tile(fmt(st.registry.remote), "of them list a remote endpoint", st.registry.source)}
${tile(fmt(st.tracked.servers), "remote servers we track", st.tracked.source, `${src(st.tracked.data, "servers.json")}`)}
${tile(`${s.answered.pct.toFixed(1)}%`, `answer tools/list without login (${fmt(s.answered.count)})`, s.source)}
${tile(`${s.login.pct.toFixed(1)}%`, `ask for login (${fmt(s.login.count)})`, s.source, `OAuth ${s.loginOAuth.pct.toFixed(1)}% (${fmt(s.loginOAuth.count)}) · other ${s.loginOther.pct.toFixed(1)}% (${fmt(s.loginOther.count)})`)}
${s.paymentRequired?.count ? tile(`${s.paymentRequired.pct.toFixed(1)}%`, `ask for payment, HTTP 402 with a payment offer (${fmt(s.paymentRequired.count)})`, s.source) + "\n" : ""}${tile(`${s.error.pct.toFixed(1)}%`, `error (${fmt(s.error.count)})`, s.source)}
${tile(`${s.unreachable.pct.toFixed(1)}%`, `unreachable (${fmt(s.unreachable.count)})`, s.source)}
${tile(fmt(t.withWriteTools.count), `servers with write-type tools seen (${t.withWriteTools.pct.toFixed(1)}% of ${fmt(t.toolListSeen)} with a tool list)`, t.source)}
${t.withDeleteTools ? tile(fmt(t.withDeleteTools.count), `with delete-type tools seen (${t.withDeleteTools.pct.toFixed(1)}%)`, t.source) : ""}
${c ? tile(fmt(c.serversChanged), `servers changed tools this week (of ${fmt(c.cohort)} re-scanned for drift, ${esc(c.from)} to ${esc(c.to)})`, c.source, `${fmt(c.toolsAdded)} tools added, ${fmt(c.toolsRemoved)} removed`) : ""}
${n ? tile(`+${fmt(n.entries)}`, `new registry entries this week (${esc(n.from)} to ${esc(n.to)})`, n.source[1], `+${fmt(n.remote)} with a remote endpoint · ${src(n.source[0], `registry/${n.from}.json`)}`) : ""}
      </ul>
      <p class="md-cap"><b>Down, re-checked.</b> Error and unreachable together are ${s.down.pct.toFixed(1)}% (${fmt(s.down.count)}) of tracked servers in the latest scan. On ${esc(r.date)} we re-probed a random sample of ${r.sampled} of that day's ${fmt(r.population)} error/unreachable servers one by one: ${r.reallyDown} were really down (DNS, TLS, refused, persistent timeout, 5xx, 404/410, hosting disabled). That puts about ${r.estimatePct}% of the ${fmt(r.runProbed)} servers probed that day really down (95% interval ${esc(r.interval95)}), against ${r.reportedPct}% reported by the scan. ${src(r.source, "Re-probe write-up")}.</p>
      <p class="md-cap">Shares are of all ${fmt(st.tracked.servers)} tracked servers, each by its latest scan. Our scanner runs from GitHub Actions; a server that blocks those IP ranges shows as unreachable or asking for login even if it works for you. Write- and delete-type are a name/annotation classification, not a test of what a tool does. <a href="${esc(st.method)}">Method</a>.</p>
      <p class="md-cap">Server-by-server lists (servers with a page): <a href="/mcp/servers/with-delete-tools/">delete-type tools seen</a> · <a href="/mcp/servers/with-write-tools/">write or delete-type tools seen</a> · <a href="/mcp/servers/oauth/">ask for OAuth</a> · <a href="/mcp/servers/no-auth-seen/">answered without credentials</a> · <a href="/mcp/servers/changed-this-week/">tools changed this week</a> · <a href="/mcp/servers/down/">failed several scans in a row</a>.</p>
    </section>

    <section class="md-panel" aria-labelledby="st-registry">
      <h2 id="st-registry">Registry size per day</h2>
      ${regChart}
      <p class="md-cap">Counted from the official MCP Registry's public API each day. Days before our first count are not shown; nothing is backfilled.</p>
    </section>

    <section class="md-panel" aria-labelledby="st-status">
      <h2 id="st-status">Registry-wide scan: result per day</h2>
      ${statusChart}
      <p class="md-cap">Share of servers scanned by that day's registry-wide run (the number scanned grows as the scan list grows, so early days cover far fewer servers; see the table).</p>
    </section>

    <section class="md-panel" aria-labelledby="st-changes">
      <h2 id="st-changes">Tool changes per day</h2>
      ${chChart}
      <p class="md-cap">Servers in the daily drift cohort (re-scanned for tool changes since 2026-12-19) with at least one change event that day: tools, parameters, descriptions, annotations or server version. Same-day re-runs are added up. Source: ${src(`${DRIFT_BASE}latest/timeline.json`, "timeline.json")}${c?.latestReport ? `; latest ${src(c.latestReport, "drift summary")}` : ""}.</p>
    </section>

    <div class="prose md-notes">
      <h2 id="cite">How to cite</h2>
      <p class="md-url"><code id="st-cite">${esc(cite)}</code></p>
      <p><button type="button" class="btn btn-primary btn-sm" data-copy-target="st-cite" data-i18n="common.copy" aria-label="Copy citation">Copy</button></p>
      <h2 id="data">Data</h2>
      <ul>
        <li><a href="/${STATE_JSON}">/${STATE_JSON}</a>: every number on this page, its source URL and the daily history behind the charts (JSON, rebuilt daily).</li>
        <li><a href="/data/scan-stats.json">/data/scan-stats.json</a>: today's counts over every tracked server.</li>
        <li>Every tracked server: <a href="https://mcp.frontierbuilder.ai/data/servers.csv">servers.csv</a> · <a href="https://mcp.frontierbuilder.ai/data/servers.json">servers.json</a> (<a href="https://mcp.frontierbuilder.ai/data/">column guide</a>).</li>
        <li>All our datasets with formats and licence: <a href="${DOWNLOADS_PATH}">Data downloads</a>.</li>
        <li>Raw daily files: <a href="https://github.com/robortdog/frontierbuilder-mcp/tree/drift-data">drift-data branch</a> (<code>registry/</code>, <code>expand/runs/</code>, <code>latest/</code>, <code>reports/</code>).</li>
      </ul>
      <p>Licence: our scan data is <a href="${DATA_LICENSE}">CC BY 4.0</a>; credit "Frontier Builder (frontierbuilder.ai)". Server names, URLs and registry counts describe the <a href="${REGISTRY_URL}">official MCP Registry</a> and keep its terms. Look up one server: <a href="/check/">Check</a>. Per-server pages: <a href="/mcp/servers/">MCP servers</a>. Think a number is wrong? <a href="/corrections/">Corrections</a>.</p>
    </div>`;

  return shell({ title, description, path: PATH, body, og: stateOg(st), jsonLd: checked(stateJsonLd(st, { title, description })), head: `  <link rel="alternate" type="application/json" href="/${STATE_JSON}" title="State of remote MCP servers (JSON)">
`, css: ["/state/state.css?v=1"] });
}

// --- schema.org Dataset markup (Google Dataset Search, AI search). Facts only: no ratings or reviews. ---

const ORG = { "@type": "Organization", name: "Frontier Builder", url: `${SITE}/` };
const BULK_CSV = "https://mcp.frontierbuilder.ai/data/servers.csv";
const BULK_JSON = "https://mcp.frontierbuilder.ai/data/servers.json";
const dl = (name, contentUrl, encodingFormat = "application/json") => ({ "@type": "DataDownload", name, encodingFormat, contentUrl });
const span = (from, to) => (from && from < to ? `${from}/${to}` : to);
const firstDay = (st) => [st.history.registry[0]?.date, st.history.scanStatus[0]?.date, st.history.toolChanges[0]?.date].filter(Boolean).sort()[0];

/** The datasets we publish, from data/state.json. Every one passes datasetProblems(..., { strict: true }). */
export function datasets(st) {
  const latest = st.latestScan;
  const base = { creator: ORG, publisher: ORG, license: DATA_LICENSE, dateModified: latest, isAccessibleForFree: true, inLanguage: "en", isBasedOn: REGISTRY_URL, measurementTechnique: st.method };
  return {
    state: {
      "@type": "Dataset",
      name: "State of remote MCP servers",
      description: `Daily numbers on remote MCP servers listed in the official MCP Registry: registry entries and remote count, servers tracked by Frontier Builder's read-only scan (${fmt(st.tracked.servers)} on ${latest}), share that answer tools/list, ask for login (OAuth or other), error or are unreachable, servers with write- or delete-type tools, tool changes and new registry entries per week, and the daily history behind the trend charts. Facts only, no scores.`,
      url: `${SITE}${PATH}`,
      ...base,
      temporalCoverage: span(firstDay(st), latest),
      keywords: ["MCP", "Model Context Protocol", "MCP servers", "MCP Registry", "remote MCP servers", "OAuth", "uptime"],
      variableMeasured: ["registry entries", "remote servers", "servers tracked", "answered tools/list", "asked for login", "error", "unreachable", "servers with write-type tools", "servers with delete-type tools", "servers with tool changes"],
      distribution: [dl("state.json", `${SITE}/${STATE_JSON}`), dl("scan-stats.json", `${SITE}/data/scan-stats.json`)],
    },
    servers: {
      "@type": "Dataset",
      name: "Remote MCP server scan facts (every tracked server)",
      description: `One row per remote MCP server tracked by Frontier Builder's daily read-only scan of the official MCP Registry (${fmt(st.tracked.servers)} servers on ${latest}): last scan date and result, auth seen, HTTP status, tool count, write- and delete-type tools, suspicious-text rule hits and recent tool changes. Facts only, no scores.`,
      url: `${SITE}${DOWNLOADS_PATH}#servers`,
      ...base,
      temporalCoverage: span("2026-12-19", latest),
      keywords: ["MCP", "MCP servers", "MCP Registry", "tools/list", "auth"],
      variableMeasured: ["last scan result", "auth seen", "HTTP status", "tool count", "write/delete-type tools", "suspicious-text rule hits", "recent tool changes"],
      distribution: [dl("servers.csv", BULK_CSV, "text/csv"), dl("servers.json", BULK_JSON), dl("servers.json (index of the scan)", st.tracked.data)],
    },
    changes: {
      "@type": "Dataset",
      name: "MCP server tool changes, daily (MCP Schema Drift Radar)",
      description: "Every daily drift run over the MCP servers re-scanned for tool changes since 2026-12-19: headline counts per run and one event per server and run with tools added or removed, parameter, description and annotation changes and new write- or delete-type tools. From read-only tools/list scans; a change is a signal, not an accusation.",
      url: `${SITE}${DOWNLOADS_PATH}#changes`,
      ...base,
      temporalCoverage: span("2026-12-19", latest),
      keywords: ["MCP", "schema drift", "tool changes", "MCP servers"],
      variableMeasured: ["servers changed", "tools added", "tools removed", "breaking changes", "new write-type tools"],
      distribution: [dl("timeline.json", `${DRIFT_BASE}latest/timeline.json`), dl("drift.json", `${DRIFT_BASE}latest/drift.json`)],
    },
  };
}

/** Throws instead of shipping a Dataset that breaks a Google requirement or misses creator, dateModified, download or licence. */
export function checked(ld) {
  const sets = ld["@type"] === "DataCatalog" ? ld.dataset : [ld.mainEntity];
  for (const d of sets) {
    const p = datasetProblems(d, { strict: true });
    if (p.length) throw new Error(`Dataset JSON-LD ${d.name}: ${p.join("; ")}`);
  }
  return ld;
}

export function stateJsonLd(st, { title, description }) {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${SITE}${PATH}`,
    url: `${SITE}${PATH}`,
    name: title,
    description,
    inLanguage: "en",
    dateModified: st.latestScan,
    isPartOf: { "@type": "WebSite", name: "Frontier Builder", url: `${SITE}/` },
    mainEntity: datasets(st).state,
  };
}

export function downloadsJsonLd(st) {
  const d = datasets(st);
  return {
    "@context": "https://schema.org",
    "@type": "DataCatalog",
    "@id": `${SITE}${DOWNLOADS_PATH}`,
    name: "Frontier Builder MCP scan data",
    description: "Downloads of Frontier Builder's read-only scan data on remote MCP servers from the official MCP Registry, under CC BY 4.0.",
    url: `${SITE}${DOWNLOADS_PATH}`,
    inLanguage: "en",
    creator: ORG,
    publisher: ORG,
    license: DATA_LICENSE,
    dateModified: st.latestScan,
    dataset: [d.state, d.servers, d.changes],
  };
}

/** Pure: /downloads/, every data file we publish with its format, update cadence and licence. */
export function downloadsPage(st) {
  const d = datasets(st);
  const title = "Data downloads: remote MCP server scan data (CC BY 4.0) · Frontier Builder";
  const description = `Download Frontier Builder's scan data on remote MCP servers from the official MCP Registry: the State of remote MCP servers numbers, every tracked server (${fmt(st.tracked.servers)}) as CSV or JSON, and daily tool changes. CC BY 4.0, updated daily.`;
  const files = (ds) => [ds.distribution].flat().map((x) => `<a href="${esc(x.contentUrl)}">${esc(x.name)}</a> <span class="muted">(${esc(x.encodingFormat)})</span>`).join(" · ");
  const section = (id, ds, extra) => `    <section class="md-panel" id="${id}">
      <h2>${esc(ds.name)}</h2>
      <p>${esc(ds.description)}</p>
      <p>Files: ${files(ds)}</p>
${extra ? `      <p class="md-cap">${extra}</p>\n` : ""}      <p class="md-cap">Updated daily; last updated <time datetime="${esc(ds.dateModified)}">${esc(ds.dateModified)}</time>. Covers ${esc(ds.temporalCoverage.replace("/", " to "))}.</p>
    </section>`;
  const body = `    <header class="article-head">
      <p class="eyebrow">frontierbuilder.ai/downloads · CC BY 4.0 · updated daily · English only</p>
      <h1>Data downloads</h1>
      <p class="article-meta">Frontier Builder's read-only scan data on remote MCP servers listed in the <a href="${REGISTRY_URL}">official MCP Registry</a>. Our scan data is <a href="${DATA_LICENSE}">CC BY 4.0</a>: use it, credit "Frontier Builder (frontierbuilder.ai)". Server names, URLs and registry counts come from the official MCP Registry and keep its terms. Facts only, no scores. How it is measured: <a href="${esc(st.method)}">method</a>.</p>
    </header>

${section("state", d.state, `The numbers on <a href="${PATH}">State of remote MCP servers</a>, each with its source URL, plus the daily history behind its charts.`)}

${section("servers", d.servers, `Column guide: <a href="https://mcp.frontierbuilder.ai/data/">mcp.frontierbuilder.ai/data/</a>. One server at a time: <a href="/check/">Check</a>, the HTTP API <code>https://mcp.frontierbuilder.ai/check?server=&lt;name or URL&gt;</code>, or each server page's <code>scan.json</code> (for example <a href="/mcp/servers/">MCP servers</a> → a server → Raw data).`)}

${section("changes", d.changes, `Per-run reports: <a href="https://github.com/robortdog/frontierbuilder-mcp/tree/drift-data/reports">reports/&lt;run&gt;/drift-summary.md</a>. Per-day records: <code>index/&lt;day&gt;.json</code> on the <a href="https://github.com/robortdog/frontierbuilder-mcp/tree/drift-data">drift-data branch</a>.`)}

    <div class="prose md-notes">
      <h2 id="cite">How to cite</h2>
      <p class="md-url"><code id="dl-cite">${esc(`Frontier Builder, "Remote MCP server scan data", ${st.latestScan}, ${SITE}${DOWNLOADS_PATH}. CC BY 4.0. Registry data: official MCP Registry (${REGISTRY_URL}).`)}</code></p>
      <p><button type="button" class="btn btn-primary btn-sm" data-copy-target="dl-cite" data-i18n="common.copy" aria-label="Copy citation">Copy</button></p>
      <p>Machine-readable: this page carries schema.org <code>Dataset</code> markup for each dataset above (name, description, licence, creator, dateModified, download links). Something wrong? <a href="/corrections/">Corrections</a>.</p>
    </div>`;
  return shell({ title, description, path: DOWNLOADS_PATH, body, jsonLd: checked(downloadsJsonLd(st)) });
}

async function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const args = process.argv.slice(2);
  const check = args.includes("--check");
  const dir = args.find((a) => a.startsWith("--dir="))?.slice(6);
  if (check) {
    const st = JSON.parse(await readFile(join(root, STATE_JSON), "utf8"));
    const og = pngSize(await readFile(join(root, STATE_OG)).catch(() => null));
    if (!og || og[0] !== OG_W || og[1] !== OG_H) { console.error(`${STATE_OG} missing: run node scripts/build-state.mjs`); process.exit(1); }
    for (const [file, want] of [[STATE_HTML, statePage(st)], [DOWNLOADS_HTML, downloadsPage(st)]]) {
      const cur = (await readFile(join(root, file), "utf8").catch(() => "")).replace(/\r\n/g, "\n");
      if (cur !== want) { console.error(`${file} out of date: run node scripts/build-state.mjs`); process.exit(1); }
    }
    console.log(`ok: ${STATE_HTML} and ${DOWNLOADS_HTML} match ${STATE_JSON} (latest scan ${st.latestScan})`);
    return;
  }
  const stats = JSON.parse(await readFile(join(root, "data/scan-stats.json"), "utf8"));
  const st = stateData(stats, await collect({ dir, latest: stats.latestScan }));
  await writeFile(join(root, STATE_JSON), `${JSON.stringify(st, null, 2)}\n`);
  await mkdir(join(root, "state"), { recursive: true });
  await writeFile(join(root, STATE_HTML), statePage(st));
  await writeFile(join(root, STATE_OG), renderCard(stateCard(st)));
  await mkdir(join(root, "downloads"), { recursive: true });
  await writeFile(join(root, DOWNLOADS_HTML), downloadsPage(st));
  console.log(`state: registry ${st.registry.entries} (${st.registry.remote} remote), tracked ${st.tracked.servers}, answered ${st.status.answered.pct.toFixed(1)}%, login ${st.status.login.pct.toFixed(1)}%, down ${st.status.down.pct.toFixed(1)}%, changed this week ${st.changesThisWeek?.serversChanged}, latest ${st.latestScan}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
