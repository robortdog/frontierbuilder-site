#!/usr/bin/env node
// Generates the static MCP server pages from the per-server index that the daily MCP drift radar
// publishes (frontierbuilder-mcp, drift-data branch, latest/servers.json):
//
//   mcp/servers/index.html            index of every scanned server + method section (#method)
//   mcp/servers/<slug>/index.html     one page per server (facts only, plain table)
//   mcp/servers/<slug>/badge.svg      README badge for the server's maintainer (scan date, auth seen)
//   mcp/servers/<slug>/feed.xml       RSS feed of the server's tool changes (scripts/server-feed.mjs)
//   sitemap.xml                       block between the mcp-servers markers is rewritten
//   data/mcp-servers.json             coverage summary (servers tracked, pages, latest scan) for the homepage
//   data/mcp-servers-down.json        /down/ list: current rows plus one frozen edition per ISO week
//   mcp/servers/down/feed.xml         RSS of the weekly /down/ editions
//
// Pages below the indexing threshold (see isIndexable) are marked noindex and left out of the sitemap.
// No dependencies. Usage:
//   node scripts/build-mcp-servers.mjs                    # fetch the live servers.json
//   node scripts/build-mcp-servers.mjs path/to/servers.json
import { mkdir, readFile, rm, writeFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DATA_PATH as CORRECTIONS_DATA, serverBlock, validateCorrections } from "./corrections.mjs";
import { changesHtml, historyFor, historyHtml, loadHistory, runLabel, scanJson } from "./scan-history.mjs";
import { FEED_FILE, serverFeed } from "./server-feed.mjs";
import { loadPackages, packagesFor, packagesHtml, registryIdsOf } from "./packages.mjs";

export const SCAN_FILE = "scan.json";

export const SERVERS_URL = "https://raw.githubusercontent.com/robortdog/frontierbuilder-mcp/drift-data/latest/servers.json";
export const SITE = "https://frontierbuilder.ai";
export const BASE_PATH = "/mcp/servers/";
export const MCP_ENDPOINT = "https://mcp.frontierbuilder.ai/mcp";
export const METHOD_PATH = `${BASE_PATH}#method`;
export const REGISTRY_SOURCE =
  "Data source: the official MCP Registry (<a href=\"https://registry.modelcontextprotocol.io\">https://registry.modelcontextprotocol.io</a>), public API <code>/v0/servers</code>; we re-scan the listed remote servers that answer without credentials read-only every day.";
const CSS_VERSION = "d4f4678c";
export const BEACON_VERSION = "1";

export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const STATUS_TEXT = {
  ok: "tools/list answered",
  auth_required: "credentials required",
  payment_required: "payment required (HTTP 402 with a payment offer)",
  unreachable: "unreachable (DNS, timeout or connection error)",
  error: "error (HTTP or protocol error)",
};
const AUTH_TEXT = { none: "none", api_key: "API key", oauth: "OAuth", unknown: "unknown" };

/** Days a server answered (tool list or credential challenge) in the last 7 daily scans. */
export const MIN_DAYS_ANSWERED = 2;
/**
 * Indexing threshold (2027-01-01; replaces "answered tools/list at least once", from #19). A server page is indexed
 * only when it carries real scan data of its own:
 *   1. re-scanned daily (not the one-off 2026-12-19 sample), and
 *   2. it answered our scanner on at least MIN_DAYS_ANSWERED of the last 7 daily scans (uptime7d.daysUp), so the
 *      facts come from repeated scans, not a single probe, and
 *   3. the facts are definite: a tool list was seen (tool count, write/delete-type tools, changes), or the server
 *      refused with an identified OAuth setup (auth "oauth": its WWW-Authenticate challenge led to published
 *      protected-resource metadata naming an authorization server; the page shows that check).
 * Everything else stays noindex: scanned once only, unreachable or erroring, a refusal whose auth could not be
 * identified ("unknown"), or fewer than MIN_DAYS_ANSWERED answered days (new servers get indexed as scans accrue).
 */
export function isIndexable(s) {
  if (s.tracking !== "daily") return false;
  if ((s.uptime7d?.daysUp ?? 0) < MIN_DAYS_ANSWERED) return false;
  return !!s.lastOk || s.auth === "oauth";
}

/**
 * Servers that get a page: the 2026-12-19 sample (its daily cohort, and sample servers that later joined the
 * registry-wide list, marked inSample). Other servers on the registry-wide daily list (scanList "registry", from
 * 2026-12-29; in servers.json or its part files) are queryable over MCP but get no page yet, so the page count
 * stays the same whichever layout servers.json has.
 */
export const pageServers = (idx) => ({ ...idx, servers: idx.servers.filter((s) => s.scanList !== "registry" || s.inSample) });
/**
 * Coverage, counted the same way as the MCP server's check_mcp_server (frontierbuilder-mcp src/servers.ts coverage()):
 * every server in servers.json plus the registry-wide servers kept in its part files (parts.total).
 */
export function coverage(idx) {
  let cohortDaily = 0, registryInIndex = 0, sampleOnce = 0;
  for (const s of idx.servers) {
    if (s.scanList === "registry") registryInIndex++;
    else if (s.tracking === "daily") cohortDaily++;
    else sampleOnce++;
  }
  const inParts = Number.isInteger(idx.parts?.total) ? idx.parts.total : 0;
  return { total: idx.servers.length + inParts, cohortDaily, registry: registryInIndex + inParts, sampleOnce };
}

export const SUMMARY_PATH = "data/mcp-servers.json";

/** Small summary the homepage entry row reads (scripts/build-home-entry.mjs); rewritten by every build. */
export function summary(full) {
  const c = coverage(full);
  return {
    latestScan: full.latestScan,
    serversTracked: c.total,
    dailyCohort: c.cohortDaily,
    registryWide: c.registry,
    scannedOnce: c.sampleOnce,
    serverPages: pageServers(full).servers.length,
    source: "Official MCP Registry (https://registry.modelcontextprotocol.io), public API /v0/servers",
    data: SERVERS_URL,
    generatedBy: "scripts/build-mcp-servers.mjs",
  };
}

const fmt = (n) => Number(n).toLocaleString("en-US");
const slugOk = (s) => typeof s === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s);

export function validate(idx) {
  if (!idx || !Array.isArray(idx.servers) || typeof idx.latestScan !== "string") throw new Error("servers.json: missing servers / latestScan");
  const seen = new Set();
  for (const s of idx.servers) {
    if (!slugOk(s.slug)) throw new Error(`servers.json: bad slug ${JSON.stringify(s.slug)}`);
    if (seen.has(s.slug)) throw new Error(`servers.json: duplicate slug ${s.slug}`);
    seen.add(s.slug);
    if (typeof s.name !== "string" || typeof s.url !== "string" || !Array.isArray(s.writeTools)) throw new Error(`servers.json: bad entry ${s.slug}`);
  }
  return idx;
}

const names = (xs, max = 40) => {
  if (!xs.length) return "";
  const shown = xs.slice(0, max).map((n) => `<code>${esc(n)}</code>`).join(", ");
  return xs.length > max ? `${shown}, +${xs.length - max} more` : shown;
};

export function recentHtml(s) {
  const r = s.recent;
  if (!r) return s.tracking === "once" ? "Not available (scanned once, not in the daily re-scan cohort)" : "Not available (fewer than two successful scans)";
  const parts = [
    r.added.length ? `${r.added.length} tool(s) added: ${names(r.added)}` : "No tools added",
    r.removed.length ? `${r.removed.length} tool(s) removed: ${names(r.removed)}` : "no tools removed",
    r.versionChanged
      ? `server version changed (<code>${esc(r.versionFrom ?? "none")}</code> → <code>${esc(r.versionTo ?? "none")}</code>)`
      : `server version unchanged${r.versionTo ? ` (<code>${esc(r.versionTo)}</code>)` : ""}`,
  ];
  return `${esc(r.from)} → ${esc(r.to)}: ${parts.join("; ")}`;
}

/** "initialize 120 ms, tools/list 70 ms (median of 3 tries on <date>; from one GitHub Actions region, not your latency)". */
export function latencyHtml(s) {
  const tries = s.latencyTries ?? 1;
  const parts = [s.initializeMs !== undefined ? `initialize ${esc(s.initializeMs)} ms` : "", s.toolsListMs !== undefined ? `tools/list ${esc(s.toolsListMs)} ms` : ""].filter(Boolean);
  return `${parts.join(", ")} (${tries > 1 ? `median of ${esc(tries)} tries` : "1 try"} on ${esc(s.lastScanned)}; measured from one GitHub Actions region, not your latency: <a href="${METHOD_PATH}">how</a>)`;
}

/** 7-day uptime: a percentage only with 7 scanned days, otherwise "n of m days". */
export function uptimeHtml(u) {
  if (!u) return "Not available yet (no daily scan in the last 7 days)";
  const span = `${esc(u.from)} to ${esc(u.to)}`;
  if (u.pct !== null && u.pct !== undefined) return `${esc(u.pct)}% (answered on ${esc(u.daysUp)} of 7 days, ${span})`;
  return `Answered on ${esc(u.daysUp)} of ${esc(u.daysScanned)} scanned day${u.daysScanned === 1 ? "" : "s"} (${span}); only ${esc(u.daysScanned)} of 7 days scanned so far, so no percentage yet`;
}

/** [label, html] rows: the same facts check_mcp_server returns. */
export function factRows(s) {
  const rows = [
    ["Server", esc(s.name)],
    ["Registry name", `<code>${esc(s.registryId)}</code>`],
    ["URL", `<code>${esc(s.url)}</code> (${esc(s.transport)})`],
    ["Tracking", s.tracking === "daily" ? `Re-scanned daily since ${esc(s.trackedSince ?? "2026-12-19")}${s.scanList === "registry" ? " (registry-wide list)" : ""}` : "Scanned once, on 2026-12-19; not re-scanned daily"],
    ["Last scanned", `${esc(s.lastScanned)}, result: ${esc(STATUS_TEXT[s.lastStatus] ?? s.lastStatus)}${s.lastStatusDetail ? ` (<code>${esc(s.lastStatusDetail)}</code>)` : ""}`],
    ["Last successful tools/list", esc(s.lastOk ?? "never")],
    ["Auth seen", `${esc(AUTH_TEXT[s.auth] ?? s.auth)} — ${esc(s.authEvidence)}`],
  ];
  if (s.authScheme) rows.push(["Auth the server advertised", esc(s.authScheme)]);
  if (s.httpStatus !== undefined && s.httpStatus !== null) rows.push(["HTTP status (latest scan)", esc(s.httpStatus)]);
  if (s.initializeMs !== undefined || s.toolsListMs !== undefined) {
    rows.push(["Latency (latest scan)", latencyHtml(s)]);
  }
  if (s.tracking === "daily") rows.push(["Uptime, last 7 days", uptimeHtml(s.uptime7d)]);
  if (s.serverVersion) rows.push(["Server version (serverInfo)", `<code>${esc(s.serverVersion)}</code>`]);
  if (s.toolCount === null || s.toolCount === undefined) {
    rows.push(["Tools", "Not seen (tools/list never answered our scanner)"]);
  } else {
    rows.push(["Tools", `${esc(s.toolCount)}${s.lastOk && s.lastOk !== s.lastScanned ? ` as of ${esc(s.lastOk)}` : ""}`]);
    rows.push(["Write/delete-type tools", s.writeTools.length ? `${s.writeTools.length}: ${names(s.writeTools)}` : "0"]);
    rows.push(["of which destructive/delete-type", s.destructiveTools.length ? `${s.destructiveTools.length}: ${names(s.destructiveTools)}` : "0"]);
    rows.push(["Suspicious-text rule hits", s.suspiciousRules.length ? names(s.suspiciousRules) : "none"]);
  }
  rows.push(["Recent changes (scans about 7 days apart)", recentHtml(s)]);
  if (s.unstable) rows.push(["Note", "The tool list differed between two back-to-back calls in the latest run."]);
  return rows;
}

function layout({ title, description, path, noindex, body, jsonLd, feed }) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self' https://mcp.frontierbuilder.ai; object-src 'none'; base-uri 'none'; form-action 'none'">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
${noindex ? '  <meta name="robots" content="noindex">\n' : ""}  <meta name="theme-color" content="#07090E">
  <link rel="canonical" href="${SITE}${path}">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="alternate" type="application/rss+xml" href="/feed.xml" title="Frontier Builder">
${feed ? `  <link rel="alternate" type="application/rss+xml" href="${esc(feed.href)}" title="${esc(feed.title)}">\n` : ""}  <meta property="og:site_name" content="Frontier Builder">
  <meta property="og:type" content="website">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${SITE}${path}">
  <link rel="stylesheet" href="/styles.css?v=${CSS_VERSION}">
  <link rel="stylesheet" href="/tools/mcp-drift/drift.css?v=2">
${jsonLd ? `  <script type="application/ld+json">${ldJson(jsonLd)}</script>\n` : ""}</head>
<body>
<!--email_off-->
  <header class="topbar">
    <div class="wrap topbar-inner">
      <a class="logo" href="/" aria-label="Frontier Builder home">
        <svg width="22" height="22" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#0F1420"/><path d="M9 23V9h12M9 16h9" stroke="#22D3EE" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="23.5" cy="22.5" r="2.5" fill="#22D3EE"/></svg>
        <span>Frontier Builder</span>
      </a>
      <nav class="nav nav-sub" aria-label="Sections">
        <a href="/check/">Check</a>
        <a href="/mcp/servers/">Servers</a>
        <a href="/state/">State</a>
        <a href="/deadlines/">Deadlines</a>
        <a href="/radar/">Radar</a>
        <a href="/deep-tests/">Deep Tests</a>
        <a href="/field-tests/">Field Tests</a>
        <a href="/weekly/">Weekly</a>
        <a href="/tools/">Tools</a>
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
        <p class="muted small">${REGISTRY_SOURCE}</p>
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

const sourceLine = (scanDate) =>
  `    <p class="md-cap">Scan date: ${esc(scanDate)}. Method: <a href="${METHOD_PATH}">${SITE}${METHOD_PATH}</a><br>Source: Frontier Builder — <a href="/">https://frontierbuilder.ai</a></p>`;

const NO_CORRECTIONS = { corrections: [], responses: [] };

export const REGISTRY_URL = "https://registry.modelcontextprotocol.io";
/** Licence of our scan results (not of the registry metadata they are based on). */
export const DATA_LICENSE = "https://creativecommons.org/licenses/by/4.0/";
export const LICENSE_TEXT = `Licence: our scan data is <a href="${DATA_LICENSE}">CC BY 4.0</a>; credit "Frontier Builder (frontierbuilder.ai)". Server names, URLs and other registry metadata come from the official MCP Registry (<a href="${REGISTRY_URL}">${REGISTRY_URL}</a>) under its own terms, so our licence covers only our scan results.`;
/** The server's entry in the official MCP Registry's public API (search by its registry name). */
export const registryEntryUrl = (s) => `${REGISTRY_URL}/v0/servers?search=${encodeURIComponent(s.registryId ?? s.name).replace(/%2F/gi, "/")}`;

/** JSON for a <script type="application/ld+json"> block: "<" escaped so a value can never close the script. */
export const ldJson = (o) => JSON.stringify(o).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");

export const hostOf = (url) => { try { return new URL(url).host; } catch { return String(url ?? ""); } };

/**
 * "<name> MCP server" as people search for it, without doubling "MCP": "Foo" -> "Foo MCP server",
 * "Foo MCP" / "Foo MCP Server" -> "Foo MCP server"; a name that has "MCP" elsewhere ("Arclan MCP Registry",
 * "ai.smithery/x-mcp") is kept as is (`plain` true, so callers write "<name>: MCP server ...").
 */
export function serverLabel(name) {
  const n = String(name ?? "").trim();
  const m = /^(.*\S)\s+mcp(?:\s+server)?$/i.exec(n);
  if (m) return { label: `${m[1]} MCP server`, plain: false };
  if (/\bmcp\b/i.test(n)) return { label: n, plain: true };
  return { label: `${n} MCP server`, plain: false };
}

const hasTools = (s) => s.toolCount !== null && s.toolCount !== undefined;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Plain text: "no tool changes between A and B" / "2 tools added and 1 removed between A and B" / ... */
export function changesText(s) {
  const r = s.recent;
  if (!r) return s.tracking === "once" ? "no change history (scanned once)" : "no change history yet (fewer than two successful scans)";
  const p = [];
  if (r.added.length) p.push(`${plural(r.added.length, "tool")} added`);
  if (r.removed.length) p.push(`${p.length ? r.removed.length : plural(r.removed.length, "tool")} removed`);
  if (r.versionChanged) p.push("server version changed");
  return `${p.length ? p.join(p.length === 2 ? " and " : ", ").replace(/, (?=[^,]*$)/, ", and ") : "no tool or version changes"} between ${r.from} and ${r.to}`;
}

/** Title, meta description and the 2-sentence summary, all from scan fields only. */
export function pageText(s, { disambiguate = false } = {}) {
  const { label, plain } = serverLabel(s.name);
  const host = hostOf(s.url);
  const who = disambiguate ? `${label} (${s.registryId ?? host})` : label;
  const auth = AUTH_TEXT[s.auth] ?? s.auth;
  const status = STATUS_TEXT[s.lastStatus] ?? s.lastStatus;
  const tools = hasTools(s) ? `${plural(s.toolCount, "tool")} (${s.writeTools.length} write/delete-type)` : "tools not seen";
  const title = s.lastOk
    ? `${who}${plain ? ": MCP server" : ":"} auth, tools and changes (scanned ${s.lastScanned})`
    : `${who}${plain ? ": MCP server" : ":"} auth and scan result (scanned ${s.lastScanned})`;
  const description = `${label} at ${host}: auth seen: ${auth}, ${tools}, ${changesText(s)}. Read-only scan on ${s.lastScanned}; facts only, no ratings.`;
  const s1 = `${s.name} is a remote MCP server listed in the official MCP Registry ${s.registryId && s.registryId !== s.name ? `as ${s.registryId}` : "under that name"}, at ${host}.`;
  const s2 = hasTools(s)
    ? `Our read-only scan on ${s.lastScanned} got: ${status}, auth seen: ${auth}; ${s.lastOk && s.lastOk !== s.lastScanned ? `its last tool list (${s.lastOk}) had` : "it listed"} ${plural(s.toolCount, "tool")}, ${s.writeTools.length} of them write/delete-type by name or annotation, with ${changesText(s)}.`
    : `Our read-only scan on ${s.lastScanned} got: ${status}, auth seen: ${auth}; it has never answered tools/list to our scanner, so no tools are listed.`;
  return { label, title, description, summary: [s1, s2] };
}

/** ISO 8601 temporalCoverage: one date when the period is a single day, else "from/to". */
export const coveragePeriod = (from, to) => (from === to ? to : `${from}/${to}`);

// Dataset markup (Google Dataset structured data: https://developers.google.com/search/docs/appearance/structured-data/dataset).
// Required: name, description (50-5000 characters). We also require `license`: the owner chose CC BY 4.0 for our scan
// results (2026-12-31). Registry metadata stays under the official MCP Registry's own terms; the licence covers only our scans.
/** Problems in a Dataset JSON-LD object against Google's Dataset requirements and the formats we emit; [] when fine. */
export function datasetProblems(d, { strict = false } = {}) {
  const p = [];
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (d?.["@type"] !== "Dataset") return ["@type is not Dataset"];
  if (typeof d.name !== "string" || !d.name.trim()) p.push("name missing");
  const n = typeof d.description === "string" ? d.description.length : 0;
  if (n < 50 || n > 5000) p.push(`description length ${n} (must be 50-5000)`);
  if (d.url !== undefined && !/^https:\/\//.test(d.url)) p.push("url not absolute https");
  if (d.dateModified !== undefined && !iso.test(d.dateModified)) p.push(`dateModified not YYYY-MM-DD: ${d.dateModified}`);
  if (d.temporalCoverage !== undefined) {
    const [a, b, ...rest] = String(d.temporalCoverage).split("/");
    if (rest.length || !iso.test(a) || (b !== undefined && (!iso.test(b) || b <= a))) p.push(`temporalCoverage not a date or a forward YYYY-MM-DD/YYYY-MM-DD period: ${d.temporalCoverage}`);
  }
  for (const k of ["creator", "publisher"]) if (d[k] !== undefined && !["Organization", "Person"].includes(d[k]["@type"])) p.push(`${k} is not an Organization or Person`);
  for (const dl of [d.distribution ?? []].flat()) {
    if (dl["@type"] !== "DataDownload" || !/^https:\/\//.test(dl.contentUrl ?? "")) p.push("distribution needs a DataDownload with an https contentUrl");
    if (!dl.encodingFormat) p.push("distribution encodingFormat missing");
  }
  if (!/^https:\/\//.test(typeof d.license === "string" ? d.license : d.license?.url ?? "")) p.push("license missing or not a URL");
  // What every Dataset we publish carries (Google Dataset Search reads these): creator, dateModified, a download.
  if (strict) {
    if (d.creator?.name !== "Frontier Builder") p.push("creator is not Frontier Builder");
    if (d.dateModified === undefined) p.push("dateModified missing");
    if (![d.distribution ?? []].flat().length) p.push("distribution missing");
    if (d.license !== DATA_LICENSE) p.push("license is not CC BY 4.0");
  }
  return p;
}

/** Fails the build instead of shipping Dataset markup that breaks a Google requirement. */
function checkedLd(ld) {
  const p = datasetProblems(ld.mainEntity, { strict: true });
  if (p.length) throw new Error(`Dataset JSON-LD for ${ld.url}: ${p.join("; ")}`);
  return ld;
}

/** schema.org: a WebPage (dateModified = scan date) whose main entity is the scan record as a Dataset. Facts only. */
export function serverJsonLd(s, { title, description }) {
  const url = `${SITE}${BASE_PATH}${s.slug}/`;
  const org = { "@type": "Organization", name: "Frontier Builder", url: `${SITE}/` };
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": url,
    url,
    name: title,
    description,
    inLanguage: "en",
    dateModified: s.lastScanned,
    isPartOf: { "@type": "WebSite", name: "Frontier Builder", url: `${SITE}/` },
    breadcrumb: {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Frontier Builder", item: `${SITE}/` },
        { "@type": "ListItem", position: 2, name: "MCP servers", item: `${SITE}${BASE_PATH}` },
        { "@type": "ListItem", position: 3, name: s.name, item: url },
      ],
    },
    mainEntity: {
      "@type": "Dataset",
      name: `Scan facts: ${s.name} (${s.registryId ?? hostOf(s.url)})`,
      description,
      url,
      dateModified: s.lastScanned,
      ...(s.trackedSince && s.trackedSince <= s.lastScanned ? { temporalCoverage: coveragePeriod(s.trackedSince, s.lastScanned) } : {}),
      creator: org,
      publisher: org,
      license: DATA_LICENSE,
      isBasedOn: registryEntryUrl(s),
      measurementTechnique: `${SITE}${METHOD_PATH}`,
      distribution: { "@type": "DataDownload", name: SCAN_FILE, encodingFormat: "application/json", contentUrl: `${url}${SCAN_FILE}` },
      variableMeasured: ["auth seen", "HTTP status", "tool count", "write/delete-type tools", "suspicious-text rule hits", "recent tool changes"],
    },
  };
}

// README badge: a static SVG per server, rewritten by every build (so it shows the latest scan date).
// Facts only: the scan date and the auth we saw. No score, rating, colour coding or pass/fail.
export const BADGE_FILE = "badge.svg";
export const BADGE_LABEL = "Frontier Builder";
export const badgeUrl = (s) => `${SITE}${BASE_PATH}${s.slug}/${BADGE_FILE}`;
export const badgeValue = (s) => `scanned ${s.lastScanned} · auth seen: ${AUTH_TEXT[s.auth] ?? s.auth}`;
/** The one line a maintainer pastes into their README. */
export const badgeMarkdown = (s) => `[![${BADGE_LABEL}: ${badgeValue(s).replace(/[[\]]/g, "")}](${badgeUrl(s)})](${SITE}${BASE_PATH}${s.slug}/)`;

// Approximate advance widths (px) of 11px Verdana, as shields.io-style badges use; textLength pins the
// rendered width to these numbers, so a different fallback font still fits the box.
const NARROW = new Set([..."ijlI.,:;|!'()[] "]);
const WIDE = new Set([..."mwMW@%"]);
export function textWidth(t) {
  let w = 0;
  for (const c of String(t)) w += NARROW.has(c) ? 4 : WIDE.has(c) ? 10 : /[A-Z0-9]/.test(c) ? 7.5 : c === "·" ? 5 : 6.6;
  return Math.ceil(w);
}

export function badgeSvg(s) {
  const label = BADGE_LABEL, value = badgeValue(s);
  const lw = textWidth(label) + 12, vw = textWidth(value) + 12, w = lw + vw;
  const title = `${label}: ${value}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="20" role="img" aria-label="${esc(title)}">
  <title>${esc(title)}</title>
  <clipPath id="r"><rect width="${w}" height="20" rx="3" fill="#fff"/></clipPath>
  <g clip-path="url(#r)">
    <rect width="${lw}" height="20" fill="#0F1420"/>
    <rect x="${lw}" width="${vw}" height="20" fill="#334155"/>
  </g>
  <g font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11" text-rendering="geometricPrecision">
    <text x="${lw / 2}" y="14" text-anchor="middle" fill="#22D3EE" textLength="${lw - 12}" lengthAdjust="spacingAndGlyphs">${esc(label)}</text>
    <text x="${lw + vw / 2}" y="14" text-anchor="middle" fill="#fff" textLength="${vw - 12}" lengthAdjust="spacingAndGlyphs">${esc(value)}</text>
  </g>
</svg>
`;
}

function badgeSection(s) {
  const id = "badge-md";
  return `<section class="md-panel" id="badge">
      <h2>README badge</h2>
      <p><img src="${BASE_PATH}${esc(s.slug)}/${BADGE_FILE}" alt="${esc(`${BADGE_LABEL}: ${badgeValue(s)}`)}" height="20"></p>
      <p>Maintain this server? Paste this line into your README. It shows the date of our latest scan and the auth we saw, and links to this page.</p>
      <p class="md-url"><code id="${id}">${esc(badgeMarkdown(s))}</code></p>
      <p><button type="button" class="btn btn-primary btn-sm" data-copy-target="${id}" data-i18n="common.copy" aria-label="Copy badge Markdown">Copy</button></p>
      <p class="md-cap">The badge states facts only (scan date, auth seen), never a score, rating or pass/fail. It is a static image at <code>${esc(badgeUrl(s))}</code>, regenerated with this page after each daily scan; GitHub caches images for a while, so the date can lag by a few hours. A server that leaves our sample loses its page and its badge. Something wrong? <a href="/corrections/">Corrections</a>.</p>
    </section>`;
}

/** `corrections`: data/corrections.json (validated), for the corrections block. */
export function serverPage(s, corrections = NO_CORRECTIONS, opts = {}) {
  const path = `${BASE_PATH}${s.slug}/`;
  const text = pageText(s, opts);
  const { title, description } = text;
  const rows = factRows(s).map(([k, v]) => `          <tr><th scope="row">${esc(k)}</th><td>${v}</td></tr>`).join("\n");
  const call = JSON.stringify({ server: s.url });
  const body = `    <header class="article-head">
      <p class="eyebrow"><a href="${BASE_PATH}">MCP servers</a> · scan facts · English only</p>
      <h1>${esc(text.label)}</h1>
      <p class="md-summary">${text.summary.map(esc).join(" ")}</p>
      <p class="article-meta">What Frontier Builder's read-only scanner observed. Facts only: no scores, ratings or verdicts. How each field is measured: <a href="${METHOD_PATH}">method</a>. Source: this server's entry in the <a href="${esc(registryEntryUrl(s))}">official MCP Registry</a>.</p>
    </header>

    <section class="md-panel">
      <h2>Scan facts</h2>
      <div class="md-scroll"><table>
        <tbody>
${rows}
        </tbody>
      </table></div>
${sourceLine(s.lastScanned)}
      <p class="md-cap">Raw data for this server (scan record, daily history, tool changes): <a href="${BASE_PATH}${s.slug}/${SCAN_FILE}">${SCAN_FILE}</a>.</p>
    </section>

${historyHtml(s, opts.history)}
${changesHtml(opts.history)}
${packagesHtml(packagesFor(s, opts.packages), opts.packages)}
    ${serverBlock(s, corrections)}

    ${badgeSection(s)}

    <div class="prose md-notes">
      <h2>Query this from an agent</h2>
      <p>The same facts are available over MCP: connect to <code>${MCP_ENDPOINT}</code> (no auth) and call <code>check_mcp_server(${esc(call)})</code>. Claude Code: <code>claude mcp add --transport http frontierbuilder ${MCP_ENDPOINT}</code>.</p>
      <p>How these fields are measured: <a href="${METHOD_PATH}">method</a>. All scanned servers: <a href="${BASE_PATH}">MCP servers</a>. Daily changes across servers: <a href="/tools/mcp-drift/">MCP Schema Drift Radar</a>. Think something here is wrong? <a href="/corrections/">Corrections</a> explains how we check reports and lists every correction.</p>
    </div>`;
  const feed = { href: `${path}${FEED_FILE}`, title: `${s.name}: tool changes` };
  return layout({ title, description, path, noindex: !isIndexable(s), body, jsonLd: checkedLd(serverJsonLd(s, text)), feed });
}

export function indexPage(full) {
  const idx = pageServers(full);
  const servers = [...idx.servers].sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }) || a.slug.localeCompare(b.slug));
  const ok = idx.servers.filter(isIndexable).length;
  const daily = idx.servers.filter((s) => s.tracking === "daily").length;
  const cov = coverage(full);
  const others = cov.total - idx.servers.length;
  const recentShort = (s) => {
    const r = s.recent;
    if (!r) return "—";
    const p = [];
    if (r.added.length) p.push(`+${r.added.length}`);
    if (r.removed.length) p.push(`−${r.removed.length}`);
    if (r.versionChanged) p.push("version");
    return p.length ? p.join(", ") : "none";
  };
  const rows = servers.map((s) => {
    const tools = s.toolCount === null || s.toolCount === undefined ? "—" : String(s.toolCount);
    const wr = s.toolCount === null || s.toolCount === undefined ? "—" : `${s.writeTools.length} (${s.destructiveTools.length})`;
    return `          <tr><td><a href="${BASE_PATH}${s.slug}/">${esc(s.name)}</a><br><code class="md-url">${esc(s.url)}</code></td><td>${esc(s.lastScanned)}</td><td>${esc(STATUS_TEXT[s.lastStatus]?.split(" (")[0] ?? s.lastStatus)}</td><td>${esc(AUTH_TEXT[s.auth] ?? s.auth)}</td><td>${tools}</td><td>${wr}</td><td>${recentShort(s)}</td></tr>`;
  }).join("\n");
  const body = `    <header class="article-head">
      <p class="eyebrow"><a href="/tools/">Tools</a> · MCP servers · data updated daily · English only</p>
      <h1>MCP servers: scan facts</h1>
      <p class="article-meta">Frontier Builder's read-only scanner tracks ${fmt(cov.total)} remote MCP servers listed in the official MCP Registry. This list has one page per server from a fixed random sample of the registry (2026-12-19): ${fmt(idx.servers.length)} servers, ${fmt(daily)} of them re-scanned daily${others > 0 ? `. The other ${fmt(others)} are on the registry-wide daily scan and have no page yet; agents can look them up over MCP` : ""}. Each page lists what we observed: last scan, auth seen, HTTP status, latency, 7-day uptime, tool count, write- and delete-type tools, suspicious-text rule hits and recent tool changes. Facts only, no scores or ratings. Agents can query the same data over MCP: <code>check_mcp_server</code> at <code>${MCP_ENDPOINT}</code>.</p>
    </header>

    <section class="md-panel" id="lists">
      <h2>Lists</h2>
      <ul class="md-timeline">
${LISTS.map((l) => `        <li><a href="${BASE_PATH}${l.slug}/">${esc(l.name)}</a></li>`).join("\n")}
      </ul>
      <p class="md-cap">Each list has a one-sentence definition, the count and a table linking to the server pages; rebuilt with the daily scan. Today's numbers across every tracked server: <a href="/state/">State of remote MCP servers</a>.</p>
    </section>

    <section class="md-panel">
      <h2>All scanned servers</h2>
      <div class="md-scroll"><table>
        <thead><tr><th>Server</th><th>Last scanned</th><th>Result</th><th>Auth seen</th><th>Tools</th><th>Write (delete)</th><th>Recent changes</th></tr></thead>
        <tbody>
${rows}
        </tbody>
      </table></div>
      <p class="md-cap">${ok} pages are open to search engines: servers re-scanned daily that answered our scanner on at least ${MIN_DAYS_ANSWERED} of the last 7 days with a tool list or an identified OAuth setup. The other ${idx.servers.length - ok} pages (scanned once, unreachable, auth not identified, or too few scans so far) are kept out of search indexes.</p>
${sourceLine(idx.latestScan)}
    </section>

    <div class="prose md-notes">
      <h2 id="method">Method</h2>
      <ul>
        <li><strong>Data source.</strong> ${REGISTRY_SOURCE.replace("Data source: the", "The")}</li>
        <li id="license"><strong>Licence.</strong> ${LICENSE_TEXT.replace("Licence: our", "Our")}</li>
        <li><strong>Which servers.</strong> A fixed-seed random sample (seed 20261219) of 1,000 unique remote endpoints from the official MCP Registry, scanned on 2026-12-19 (<a href="/field-tests/003-mcp-audit/">Field Test #003</a>). The servers that answered <code>tools/list</code> without credentials that day are re-scanned every day at 02:00 UTC by the <a href="/tools/mcp-drift/">MCP Schema Drift Radar</a>. The rest were scanned once.${cov.registry ? ` Since 2026-12-29 a registry-wide daily scan also covers remote servers across the whole registry and grows each run (${fmt(cov.registry)} so far, ${fmt(cov.total)} servers tracked in total); those servers can be looked up with <code>check_mcp_server</code> but do not have a page here yet.` : ""} A server we do not track has no scan data, which is not a signal either way.</li>
        <li><strong>Read-only.</strong> Each scan sends only <code>initialize</code>, <code>notifications/initialized</code> and <code>tools/list</code>; no tool is ever called and no credentials are ever tried. 10 s timeout, at most 1 retry, one request per host at a time. Daily scans run from GitHub Actions, and some servers block those IP ranges, so "unreachable" or "credentials required" can be about the scanner rather than the server.</li>
        <li><strong>Auth seen.</strong> <i>none</i>: <code>tools/list</code> answered without credentials. <i>OAuth</i>: the server refused (HTTP 401/403), its own <code>WWW-Authenticate</code> challenge pointed to its OAuth protected-resource metadata (RFC 9728), and that published document names an authorization server. We read that one document the server linked to and nothing else. <i>unknown</i>: the server asked for credentials but did not point to such metadata (for example a plain <code>Bearer</code> challenge or an auth error in the response), or it never answered. When a server refuses, its page also shows what it advertised: the <code>WWW-Authenticate</code> scheme and, if present, the authorization server. We never label a server <i>API key</i>, because a refusal does not say which kind of key it wants. Servers scanned before 2026-12-29 were recorded without the scheme and stay <i>unknown</i> until their next scan.</li>
        <li><strong>HTTP status.</strong> The status code of the last HTTP response in the latest scan (for example 200, or 401 when the server asked for credentials). Absent when no HTTP response came back (DNS failure, timeout, refused connection).</li>
        <li><strong>Uptime, last 7 days</strong> (what counts as up). A server counts as <i>up</i> on a day when it answered that day's scan: <code>tools/list</code> answered, or it refused with a credentials challenge (it is running, it just wants auth). It counts as <i>down</i> when the scan got no answer (DNS failure, timeout, connection error) or an HTTP or protocol error (for example HTTP 5xx or a reply that is not MCP). One scan per server per day counts (the last one, UTC); days a server was not scanned are left out, never filled in. The percentage is days up out of 7 and is only shown once all 7 of the last 7 days were scanned; before that the page says "answered on n of m scanned days". Daily history starts 2026-12-26 for the daily cohort and 2026-12-29 for the registry-wide list. Our scanner runs from GitHub Actions, and a server that blocks those IP ranges counts as down here even if it works for you.</li>
        <li><strong>Latency.</strong> <i>initialize</i>: milliseconds from sending the <code>initialize</code> request until its answer arrived, including DNS lookup, TCP and TLS setup of the first connection (for the older SSE transport, also opening the event stream). <i>tools/list</i>: milliseconds for all <code>tools/list</code> pages. Servers in the daily cohort are probed 3 times back to back (1 s apart, one request at a time per site, no retries, stopped early if the server answers HTTP 429 or 503) and the page shows the median; the second and third tries may reuse the open connection. Servers on the registry-wide list are probed once, so their figure is a single try. Measured from a GitHub-hosted <code>ubuntu-latest</code> runner, in whichever single region GitHub runs it; network distance alone can add hundreds of milliseconds, so this is not the latency you or your users will see. Latency is only recorded for the latest scan.</li>
        <li><strong>Write/delete-type tools.</strong> A tool counts as write-type if the server's own annotations say so (<code>readOnlyHint: false</code> or <code>destructiveHint: true</code>) or its name or description starts with a write verb (create, update, send, delete…). <i>Destructive/delete-type</i> is the subset with <code>destructiveHint: true</code> or a destructive verb (delete, remove, cancel, transfer…). A tool marked <code>readOnlyHint: true</code> is trusted. This is a name/annotation classification, not a test of what the tool does.</li>
        <li><strong>Suspicious-text rule hits.</strong> Rule ids that matched tool or parameter descriptions: the medium- and high-severity rules from <a href="/field-tests/003-mcp-audit/">Field Test #003</a> (hidden-instruction tags, "ignore previous instructions", concealment from the user, credential paths, Unicode smuggling, system-prompt references) plus instruction-like phrases such as "always call this tool". A match is a pattern hit, not proof of intent.</li>
        <li><strong>Recent changes.</strong> Tool names in the latest successful <code>tools/list</code> compared with the newest one at least 7 days older (or the oldest we have), plus whether <code>serverInfo.version</code> changed. The two dates compared are shown.</li>
        <li><strong>Data and code.</strong> <a href="${esc(SERVERS_URL)}">servers.json</a> (regenerated daily) · <a href="https://github.com/robortdog/frontierbuilder-mcp/blob/main/audit/src/serverindex.ts">index builder</a> · <a href="https://github.com/robortdog/frontierbuilder-mcp/blob/main/audit/src/checks.ts">classification rules</a>. These pages are rebuilt from servers.json with <code>scripts/build-mcp-servers.mjs</code>, so the scan date on each page shows how fresh it is.</li>
        <li><strong>README badge.</strong> Every server page has a badge its maintainer can paste into a README: one Markdown line showing "Frontier Builder: scanned &lt;date&gt; · auth seen: &lt;none, OAuth or unknown&gt;" and linking to the page. It is a static SVG regenerated with the pages after each daily scan. It states facts only, never a score, rating or pass/fail, and showing it is not an endorsement.</li>
        <li id="packages"><strong>Packages (npm / PyPI).</strong> When a server's entry in the <a href="https://registry.modelcontextprotocol.io">official MCP Registry</a> also lists an npm or PyPI package, its page shows what the <a href="https://registry.npmjs.org">npm registry</a> or the <a href="https://pypi.org">PyPI JSON API</a> reports for it: latest version and its date, releases in the last 90 days, maintainers or owners, the account that published the latest version (npm, with trusted publishing if used), owner or publisher changes seen between our reads, the install command derived from the registry entry (never run by us) and the repository. Read with plain GET requests by the <a href="https://github.com/robortdog/frontierbuilder-mcp/blob/main/.github/workflows/packages.yml">package profiles workflow</a>; data in <a href="https://raw.githubusercontent.com/robortdog/frontierbuilder-mcp/drift-data/latest/packages.json">packages.json</a> and its <code>latest/packages/part-NNN.json</code> files. Facts only, no score or rating; a package we have not read yet is not shown.</li>
        <li id="claim"><strong>Claim your server.</strong> Every server page has a line <i>Is this your server? Claim it</i>. It opens a public GitHub issue form in our site repository (no account with us, no email collected by us) where a maintainer can send corrections, get the README badge snippet, and follow the server's tool changes through its RSS feed at <code>/mcp/servers/&lt;slug&gt;/${FEED_FILE}</code> (one item per daily run with a tool-list change; servers outside the daily drift re-scan have an empty feed). <a href="/corrections/#claim">How claims work</a>.</li>
        <li><strong>Corrections.</strong> Think a fact is wrong? Use <i>Report a correction</i> on the server's page. <a href="/corrections/">Corrections</a> explains how we re-check a report, how maintainers show they own a server (GitHub account in the <code>io.github.&lt;user&gt;</code> registry namespace, a verify file or a README line), and lists every correction with its date and source issue.</li>
        <li>Want a server added? <a href="https://github.com/robortdog/frontierbuilder-mcp/issues">Open an issue</a> or email <a href="mailto:hi@frontierbuilder.ai">hi@frontierbuilder.ai</a>.</li>
      </ul>
    </div>`;
  const indexDescription = `Read-only scan facts for ${fmt(cov.total)} remote MCP servers from the official MCP Registry (${fmt(idx.servers.length)} with their own page): auth seen, tool count, write/delete-type tools, suspicious-text rule hits and recent tool changes. No scores.`;
  const indexTitle = "MCP servers: auth, tools and changes for remote MCP servers · Frontier Builder";
  const url = `${SITE}${BASE_PATH}`;
  const org = { "@type": "Organization", name: "Frontier Builder", url: `${SITE}/` };
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": url,
    url,
    name: indexTitle,
    description: indexDescription,
    inLanguage: "en",
    dateModified: idx.latestScan,
    isPartOf: { "@type": "WebSite", name: "Frontier Builder", url: `${SITE}/` },
    mainEntity: {
      "@type": "Dataset",
      name: "Frontier Builder MCP server scan facts",
      description: indexDescription,
      url,
      dateModified: idx.latestScan,
      ...(typeof idx.baselineScan === "string" && idx.baselineScan <= idx.latestScan ? { temporalCoverage: coveragePeriod(idx.baselineScan, idx.latestScan) } : {}),
      creator: org,
      publisher: org,
      license: DATA_LICENSE,
      isBasedOn: REGISTRY_URL,
      measurementTechnique: `${SITE}${METHOD_PATH}`,
      distribution: [
        { "@type": "DataDownload", name: "servers.json", encodingFormat: "application/json", contentUrl: SERVERS_URL },
        { "@type": "DataDownload", name: "servers.csv", encodingFormat: "text/csv", contentUrl: "https://mcp.frontierbuilder.ai/data/servers.csv" },
      ],
    },
  };
  return layout({ title: indexTitle, description: indexDescription, path: BASE_PATH, noindex: false, body, jsonLd: checkedLd(jsonLd) });
}

export const SITEMAP_START = "  <!-- mcp-servers:start (generated by scripts/build-mcp-servers.mjs) -->";
export const SITEMAP_END = "  <!-- mcp-servers:end -->";

export function updateSitemap(xml, full) {
  const idx = pageServers(full);
  const lines = [`  <url><loc>${SITE}${BASE_PATH}</loc><lastmod>${esc(idx.latestScan)}</lastmod></url>`];
  for (const l of LISTS) lines.push(`  <url><loc>${SITE}${BASE_PATH}${l.slug}/</loc><lastmod>${esc(idx.latestScan)}</lastmod></url>`);
  for (const s of [...idx.servers].filter(isIndexable).sort((a, b) => a.slug.localeCompare(b.slug))) {
    lines.push(`  <url><loc>${SITE}${BASE_PATH}${s.slug}/</loc><lastmod>${esc(s.lastScanned)}</lastmod></url>`);
  }
  const block = [SITEMAP_START, ...lines, SITEMAP_END].join("\n");
  // Work on LF text: a CRLF checkout (Windows, core.autocrlf) used to defeat the marker
  // regex, so a second block was appended instead of replacing the first.
  let text = xml.replace(/\r\n/g, "\n");
  if (!text.includes("</urlset>")) throw new Error("sitemap.xml: no </urlset>");
  // Drop every generated block (there may be more than one), any hand-written <url> for a
  // page the block owns, and every later copy of any other URL.
  const re = /[ \t]*<!-- mcp-servers:start[^\n]*-->\n[\s\S]*?<!-- mcp-servers:end -->[ \t]*\n?/g;
  const SLOT = "\u0000mcp-servers\u0000";
  let n = 0;
  text = text.replace(re, () => (n++ === 0 ? SLOT : ""));
  const owned = new Set(lines.map((l) => /<loc>([^<]+)<\/loc>/.exec(l)[1]));
  const seen = new Set();
  text = text.replace(/[ \t]*<url>\s*<loc>([^<]+)<\/loc>[\s\S]*?<\/url>[ \t]*\n?/g, (all, loc) => {
    if (owned.has(loc) || seen.has(loc)) return "";
    seen.add(loc);
    return all;
  });
  // Put the block back where the first one was (stable diffs), else before </urlset>.
  if (!text.includes(SLOT)) text = text.replace("</urlset>", `${SLOT}</urlset>`);
  return text.replace(SLOT, `${block}\n`);
}

/** Lower-cased names used by more than one page; those titles get the registry name so each stays unique. */
export function duplicateNames(servers) {
  const n = new Map();
  for (const s of servers) { const k = s.name.trim().toLowerCase(); n.set(k, (n.get(k) || 0) + 1); }
  return new Set([...n].filter(([, c]) => c > 1).map(([k]) => k));
}

/**
 * `hist`: loadHistory() result (daily index files + timeline events), or null when unavailable.
 * `pk`: loadPackages() result (npm / PyPI package facts by registry ID), or null when unavailable.
 */
export async function build(full, root, hist = null, pk = null) {
  validate(full);
  const idx = pageServers(full);
  const cp = join(root, CORRECTIONS_DATA);
  const corrections = existsSync(cp) ? validateCorrections(JSON.parse(await readFile(cp, "utf8"))) : NO_CORRECTIONS;
  const dir = join(root, "mcp", "servers");
  // Drop pages for servers that left the index.
  if (existsSync(dir)) {
    const keep = new Set([...idx.servers.map((s) => s.slug), ...LIST_SLUGS]);
    for (const d of await readdir(dir, { withFileTypes: true })) {
      if (d.isDirectory() && !keep.has(d.name)) await rm(join(dir, d.name), { recursive: true });
    }
  }
  for (const s of idx.servers) if (LIST_SLUGS.has(s.slug)) throw new Error(`server slug ${s.slug} collides with a list page`);
  const dup = duplicateNames(idx.servers);
  for (const s of idx.servers) {
    await mkdir(join(dir, s.slug), { recursive: true });
    const history = historyFor(s, hist);
    await writeFile(join(dir, s.slug, "index.html"), serverPage(s, corrections, { disambiguate: dup.has(s.name.trim().toLowerCase()), history, packages: pk }));
    await writeFile(join(dir, s.slug, SCAN_FILE), `${JSON.stringify(scanJson(s, history, { site: SITE, license: `CC BY 4.0 (${DATA_LICENSE})`, registry: REGISTRY_URL }), null, 2)}\n`);
    await writeFile(join(dir, s.slug, BADGE_FILE), badgeSvg(s));
    await writeFile(join(dir, s.slug, FEED_FILE), serverFeed(s, history && history.tracked ? history.events : null));
  }
  await writeFile(join(dir, "index.html"), indexPage(full));
  const lists = await buildLists(full, dir, hist, root);
  await mkdir(join(root, "data"), { recursive: true });
  await writeFile(join(root, SUMMARY_PATH), `${JSON.stringify(summary(full), null, 2)}\n`);
  const smPath = join(root, "sitemap.xml");
  await writeFile(smPath, updateSitemap(await readFile(smPath, "utf8"), idx));
  return { pages: idx.servers.length, indexable: idx.servers.filter(isIndexable).length, tracked: coverage(full).total, lists };
}

// ---------------------------------------------------------------------------------------------------------------
// Filtered lists (/mcp/servers/<list>/): indexable, data-first pages over the servers that have a page here.
// Each: one-sentence definition, count, a table linking to the server pages, last updated date. Facts we hold only;
// neutral wording ("write or delete-type tools seen", never "dangerous").

/** A server is on /down/ only after this many daily scans in a row failed (error or unreachable): 7, one week. */
export const DOWN_MIN_DAYS = 7;
const FAILED = new Set(["error", "unreachable"]);

/**
 * One-off re-probe of the 2027-01-01 run's error/unreachable servers (frontierbuilder-mcp PR #66): how often "down"
 * in our scan is really down. A fixed fact about that day; shown on /down/ and /state/ (build-state.mjs re-exports it).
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

/**
 * Consecutive failed daily scans, newest first. Daily drift cohort: from the per-day records (a day the server was not
 * in the scan ends the streak). Registry-wide list: only the 7-day summary is kept, so a streak is counted only when
 * every scanned day of the last 7 failed. null when the latest scan did not fail. HTTP 429 (rate limited) is not a failure.
 * Also returns when it was first seen down (`since`; `sinceAtLeast` when the streak reaches back past our records, so the
 * real start is that day or earlier) and the last day it answered (`lastAnswered`: a tool list or a credentials
 * challenge; `lastAnsweredBasis` "daily records", or "tools/list" when only the last successful tool list is known).
 */
export function downStreak(s, history) {
  // HTTP 429 means the host rate-limited our scanner: it answered, so it never counts as a failed day.
  if (!FAILED.has(s.lastStatus) || s.httpStatus === 429 || /HTTP 429/.test(s.lastStatusDetail ?? "")) return null;
  const fallback = s.lastOk ? { lastAnswered: s.lastOk, lastAnsweredBasis: "tools/list" } : { lastAnswered: null, lastAnsweredBasis: null };
  if (history?.tracked) {
    const days = [...history.days].reverse();
    let n = 0, since = null, i = 0;
    for (; i < days.length; i++) {
      const d = days[i];
      if (!d.inScan || !FAILED.has(d.status) || d.httpStatus === 429) break;
      n++; since = d.date;
    }
    if (!n) return null;
    const answered = days.slice(i).find((d) => d.inScan && (!FAILED.has(d.status) || d.httpStatus === 429));
    const last = answered ? { lastAnswered: answered.date, lastAnsweredBasis: "daily records" } : fallback;
    return { days: n, since, sinceAtLeast: i === days.length, basis: "daily records", ...last };
  }
  const u = s.uptime7d;
  if (u && u.daysScanned > 0 && u.daysUp === 0) {
    return { days: u.daysScanned, since: u.from, sinceAtLeast: true, basis: `all ${u.daysScanned} scanned day${u.daysScanned === 1 ? "" : "s"} ${u.from} to ${u.to}`, ...fallback };
  }
  return null;
}

/** "2027-01-01" -> "2026-W53" (ISO 8601 week) and the Monday that starts it. */
export function isoWeek(day) {
  const d = new Date(`${day}T00:00:00Z`);
  const wd = (d.getUTCDay() + 6) % 7; // Monday 0
  const thu = new Date(d.getTime() + (3 - wd) * 864e5);
  const y = thu.getUTCFullYear();
  const week = 1 + Math.floor((thu - Date.UTC(y, 0, 1)) / 864e5 / 7);
  return { week: `${y}-W${String(week).padStart(2, "0")}`, monday: new Date(d.getTime() - wd * 864e5).toISOString().slice(0, 10) };
}

/** Tool-list change events of the last 7 days: runs whose previous scan is inside the week, server answered, something changed. */
export function weekChanges(s, hist, latest) {
  if (!hist) return [];
  const start = new Date(Date.parse(`${latest}T00:00:00Z`) - 7 * 864e5).toISOString().slice(0, 10);
  return hist.events
    .filter((e) => e.url === s.url && e.status === "ok" && Object.keys(e.kinds ?? {}).length && String(e.prev).slice(0, 10) >= start && String(e.run).slice(0, 10) <= latest)
    .sort((a, b) => (a.run < b.run ? 1 : -1));
}

const downSince = (d) => `${d.sinceAtLeast ? "on or before " : ""}${esc(d.since ?? "—")}`;
const downLast = (d) => (d.lastAnswered ? `${esc(d.lastAnswered)}${d.lastAnsweredBasis === "tools/list" ? " (last tool list)" : ""}` : "not seen answering");
const serverCell = (s) => `<a href="${BASE_PATH}${s.slug}/">${esc(s.name)}</a><br><code class="md-url">${esc(s.url)}</code>`;
const toolNames = (xs, max = 5) => (xs.length ? names(xs, max) : "—");
const kindsText = (evs) => {
  const k = {};
  for (const e of evs) for (const [n, c] of Object.entries(e.kinds ?? {})) k[n] = (k[n] ?? 0) + c;
  return Object.entries(k).sort((a, b) => b[1] - a[1]).map(([n, c]) => `${esc(n.replace(/_/g, " "))} ${c}`).join(", ");
};

export const LISTS = [
  {
    slug: "with-delete-tools",
    name: "MCP servers with delete-type tools seen",
    definition: "Servers whose last tool list had at least one delete-type tool: a tool marked <code>destructiveHint: true</code> by the server or named with a destructive verb (delete, remove, cancel, transfer…).",
    match: (s) => hasTools(s) && s.destructiveTools.length > 0,
    head: ["Server", "Delete-type tools", "Tools", "Last tool list"],
    row: (s) => [serverCell(s), `${s.destructiveTools.length}: ${toolNames(s.destructiveTools)}`, esc(s.toolCount), esc(s.lastOk ?? "—")],
  },
  {
    slug: "with-write-tools",
    name: "MCP servers with write or delete-type tools seen",
    definition: "Servers whose last tool list had at least one write-type tool: marked <code>readOnlyHint: false</code> or <code>destructiveHint: true</code> by the server, or named or described with a write verb (create, update, send, delete…).",
    match: (s) => hasTools(s) && s.writeTools.length > 0,
    head: ["Server", "Write/delete-type tools", "Tools", "Last tool list"],
    row: (s) => [serverCell(s), `${s.writeTools.length}: ${toolNames(s.writeTools)}`, esc(s.toolCount), esc(s.lastOk ?? "—")],
  },
  {
    slug: "oauth",
    name: "MCP servers that ask for OAuth",
    definition: "Servers that refused our scanner without credentials and whose <code>WWW-Authenticate</code> challenge pointed to published OAuth protected-resource metadata (RFC 9728) naming an authorization server.",
    match: (s) => s.auth === "oauth",
    head: ["Server", "What the server advertised", "Last scanned", "Result"],
    row: (s) => [serverCell(s), esc(s.authScheme ?? "—"), esc(s.lastScanned), esc(STATUS_TEXT[s.lastStatus]?.split(" (")[0] ?? s.lastStatus)],
  },
  {
    slug: "no-auth-seen",
    name: "MCP servers that answered without credentials",
    definition: "Servers whose latest scan got a <code>tools/list</code> answer without any credentials (auth seen: none).",
    match: (s) => s.auth === "none" && s.lastStatus === "ok",
    head: ["Server", "Tools", "Write/delete-type", "Last scanned"],
    row: (s) => [serverCell(s), esc(s.toolCount ?? "—"), hasTools(s) ? `${s.writeTools.length} (${s.destructiveTools.length})` : "—", esc(s.lastScanned)],
  },
  {
    slug: "changed-this-week",
    name: "MCP servers whose tools changed this week",
    definition: "Servers in the daily drift re-scan whose tool list changed (tools, parameters, descriptions, annotations or server version) in a daily run whose previous scan was within the last 7 days.",
    needs: "history",
    match: (s, c) => weekChanges(s, c.hist, c.latest).length > 0,
    head: ["Server", "Runs with a change", "What changed", "Tools added / removed"],
    row: (s, c) => {
      const evs = weekChanges(s, c.hist, c.latest);
      const add = evs.reduce((a, e) => a + (e.added ?? 0), 0), rem = evs.reduce((a, e) => a + (e.removed ?? 0), 0);
      return [serverCell(s), evs.map((e) => esc(runLabel(e.run))).join(", "), kindsText(evs), `+${add} / −${rem}`];
    },
  },
  {
    slug: "down",
    name: "MCP servers that did not answer for 7 days in a row",
    nav: "did not answer 7 days in a row (weekly)",
    eyebrow: "weekly list · rechecked daily",
    definition: `Servers whose last ${DOWN_MIN_DAYS} or more daily scans in a row got no answer (DNS, timeout, connection error) or an HTTP or protocol error. A tool list or a credentials challenge counts as an answer; HTTP 429 (rate limiting of our scanner) does not count as a failure.`,
    needs: "history",
    feed: { href: `${BASE_PATH}down/feed.xml`, title: "MCP servers that did not answer for 7 days in a row (weekly)" },
    noteHtml: () => `This lists what our scanner saw, nothing more. Servers leave this list automatically once they answer a daily scan. Our scans run from GitHub Actions and some hosts block those IP ranges, so a server here may work for you. How often "no answer" means really down: on ${REPROBE.date} we re-probed ${REPROBE.sampled} randomly chosen servers from that day's error and unreachable results one by one, and ${REPROBE.reallyDown} of ${REPROBE.sampled} were really down (<a href="${REPROBE.source}">re-probe method and results</a>; summary on <a href="/state/">State of remote MCP servers</a>).`,
    match: (s, c) => (downStreak(s, historyFor(s, c.hist))?.days ?? 0) >= DOWN_MIN_DAYS,
    head: ["Server", "First seen down", "Last answered", "Days in a row", "Latest result"],
    row: (s, c) => {
      const d = downStreak(s, historyFor(s, c.hist));
      return [serverCell(s), downSince(d), downLast(d), `${d.days}${d.basis === "daily records" ? "" : ` (${esc(d.basis)})`}`, `${esc(STATUS_TEXT[s.lastStatus] ?? s.lastStatus)}${s.lastStatusDetail ? ` (<code>${esc(s.lastStatusDetail)}</code>)` : ""}`];
    },
  },
];
export const LIST_SLUGS = new Set(LISTS.map((l) => l.slug));
export const LIST_MARKER = 'data-server-list';

/** Rows of one list: servers with a page that match, sorted by name. */
export function listRows(def, full, ctx) {
  return pageServers(full).servers.filter((s) => def.match(s, ctx)).sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }) || a.slug.localeCompare(b.slug));
}

const navName = (l) => l.nav ?? l.name.replace(/^MCP servers /, "");
const listNav = (cur) => LISTS.map((l) => (l.slug === cur ? `<b>${esc(navName(l))}</b>` : `<a href="${BASE_PATH}${l.slug}/">${esc(navName(l))}</a>`)).join(" · ");

export function listPage(def, rows, full, ctx) {
  const path = `${BASE_PATH}${def.slug}/`;
  const n = rows.length, total = pageServers(full).servers.length;
  const updated = full.latestScan;
  const plain = def.definition.replace(/<[^>]+>/g, "");
  const title = `${def.name}: ${fmt(n)} of ${fmt(total)} (updated ${updated}) · Frontier Builder`;
  const description = `${fmt(n)} of the ${fmt(total)} remote MCP servers with a Frontier Builder page. ${plain} From our daily read-only scan of the official MCP Registry; facts only, no scores.`.slice(0, 300);
  const table = n
    ? `      <div class="md-scroll"><table>
        <thead><tr>${def.head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
        <tbody>
${rows.map((s) => `          <tr>${def.row(s, ctx).map((c) => `<td>${c}</td>`).join("")}</tr>`).join("\n")}
        </tbody>
      </table></div>`
    : "      <p>No server matches today.</p>";
  const body = `    <header class="article-head" ${LIST_MARKER}="${esc(def.slug)}">
      <p class="eyebrow"><a href="${BASE_PATH}">MCP servers</a> · ${esc(def.eyebrow ?? "list · updated daily")} · English only</p>
      <h1>${esc(def.name)}</h1>
      <p class="md-summary">${def.definition}</p>
      <p class="article-meta"><b>${fmt(n)}</b> of the ${fmt(total)} servers with a page here. Last updated: <time datetime="${esc(updated)}">${esc(updated)}</time>. Server names and URLs come from the <a href="${REGISTRY_URL}">official MCP Registry</a>; the facts are our read-only scan (<a href="${METHOD_PATH}">method</a>).</p>
${def.note ? `      <p class="md-note">${esc(def.note)}</p>\n` : ""}${def.noteHtml ? `      <p class="md-note">${def.noteHtml()}</p>\n` : ""}${def.feed ? `      <p class="md-cap">Follow it: <a href="${esc(def.feed.href)}">RSS feed</a>, one edition per week (ISO week, frozen on the first daily rebuild of the week). Data: <a href="/${DOWN_DATA}">/${DOWN_DATA}</a>.</p>\n` : ""}    </header>

    <section class="md-panel">
      <h2>${fmt(n)} server${n === 1 ? "" : "s"}</h2>
${table}
${sourceLine(updated)}
      <p class="md-cap">${LICENSE_TEXT}</p>
    </section>
${ctx?.editions?.length && def.feed ? editionsHtml(ctx.editions) : ""}
    <div class="prose md-notes">
      <h2>Other lists</h2>
      <p>${listNav(def.slug)}</p>
      <p>Covers the ${fmt(total)} servers that have a page (a fixed random sample of the registry, 2026-12-19); the registry-wide scan of ${fmt(coverage(full).total)} servers is summarised on <a href="/state/">State of remote MCP servers</a> and queryable with <a href="/check/">Check</a>. Something wrong? <a href="/corrections/">Corrections</a>.</p>
    </div>`;
  return layout({ title, description, path, noindex: false, body, feed: def.feed });
}

export const DOWN_DATA = "data/mcp-servers-down.json";
export const DOWN_EDITIONS = 26;

/** One /down/ row as data (for the JSON file and the weekly feed). */
export function downEntry(s, ctx) {
  const d = downStreak(s, historyFor(s, ctx.hist));
  return { slug: s.slug, name: s.name, registryId: s.registryId ?? null, url: s.url, firstSeenDown: d.since, firstSeenDownAtLeast: d.sinceAtLeast, lastAnswered: d.lastAnswered, lastAnsweredBasis: d.lastAnsweredBasis, daysInARow: d.days, latestResult: s.lastStatus };
}

/**
 * data/mcp-servers-down.json: today's rows plus one edition per ISO week. An edition is written by the first rebuild
 * of its week and then left as it is, so the weekly feed does not change under readers. Keeps DOWN_EDITIONS weeks.
 */
export function downData(prev, rows, full, ctx) {
  const current = rows.map((s) => downEntry(s, ctx));
  const { week, monday } = isoWeek(full.latestScan);
  const editions = [...(prev?.editions ?? [])];
  if (!editions.some((e) => e.week === week)) editions.push({ week, weekStart: monday, asOf: full.latestScan, count: current.length, servers: current });
  editions.sort((a, b) => (a.week < b.week ? 1 : -1));
  return {
    list: `${SITE}${BASE_PATH}down/`,
    definition: `Servers with a Frontier Builder page whose last ${DOWN_MIN_DAYS}+ daily scans in a row got no answer or an HTTP/protocol error (HTTP 429 excluded). Servers leave the list once they answer.`,
    minDays: DOWN_MIN_DAYS,
    updated: full.latestScan,
    source: `Frontier Builder daily read-only scan; server names and URLs from the official MCP Registry (${REGISTRY_URL})`,
    reprobe: { date: REPROBE.date, sampled: REPROBE.sampled, reallyDown: REPROBE.reallyDown, source: REPROBE.source },
    license: `Our scan results: CC BY 4.0 (${DATA_LICENSE})`,
    current,
    editions: editions.slice(0, DOWN_EDITIONS),
  };
}

/** RSS 2.0 of the weekly editions, newest first. Stable: dates come from the data, not the clock. */
export function downFeed(data) {
  const link = `${SITE}${BASE_PATH}down/`;
  const items = data.editions.map((e) => {
    const lines = e.servers.map((x) => `${x.name} (${x.url}): first seen down ${x.firstSeenDownAtLeast ? "on or before " : ""}${x.firstSeenDown ?? "unknown"}, last answered ${x.lastAnswered ?? "not seen"}`);
    const desc = `${e.count} server${e.count === 1 ? "" : "s"} with a Frontier Builder page did not answer our daily scan for ${data.minDays}+ days in a row as of ${e.asOf}.${lines.length ? ` ${lines.join("; ")}.` : ""} Servers leave the list once they answer; some hosts block our scanner. Re-probe method (${data.reprobe.reallyDown} of ${data.reprobe.sampled} really down): ${data.reprobe.source}. Server names and URLs: the official MCP Registry, ${REGISTRY_URL}.`;
    return `    <item>
      <title>${esc(`Week ${e.week}: ${e.count} MCP server${e.count === 1 ? "" : "s"} did not answer for ${data.minDays} days in a row`)}</title>
      <link>${link}</link>
      <guid isPermaLink="false">${esc(`${link}#${e.week}`)}</guid>
      <pubDate>${new Date(`${e.asOf}T03:00:00Z`).toUTCString()}</pubDate>
      <description>${esc(desc)}</description>
    </item>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>MCP servers that did not answer for 7 days in a row (weekly) · Frontier Builder</title>
    <link>${link}</link>
    <atom:link href="${link}feed.xml" rel="self" type="application/rss+xml"/>
    <description>Weekly list of remote MCP servers (from the official MCP Registry, with a Frontier Builder page) that got no answer or an HTTP/protocol error on ${data.minDays}+ daily read-only scans in a row. Facts only; servers leave the list once they answer.</description>
    <language>en</language>
    <lastBuildDate>${new Date(`${data.updated}T03:00:00Z`).toUTCString()}</lastBuildDate>
${items.length ? `${items.join("\n")}\n` : ""}  </channel>
</rss>
`;
}

function editionsHtml(editions) {
  return `
    <section class="md-panel" id="editions">
      <h2>Weekly editions</h2>
      <div class="md-scroll"><table>
        <thead><tr><th>ISO week</th><th>Week starts</th><th>As of</th><th>Servers</th></tr></thead>
        <tbody>
${editions.map((e) => `          <tr><td>${esc(e.week)}</td><td>${esc(e.weekStart)}</td><td>${esc(e.asOf)}</td><td>${esc(e.count)}</td></tr>`).join("\n")}
        </tbody>
      </table></div>
      <p class="md-cap">Each edition is the list as of the first daily rebuild of that week; the table above is today's. Every edition, server by server: <a href="${BASE_PATH}down/feed.xml">RSS feed</a> and <a href="/${DOWN_DATA}">/${DOWN_DATA}</a>.</p>
    </section>
`;
}

/** Writes every list page. Lists that need the daily history are left as they are when it is unavailable. */
export async function buildLists(full, dir, hist, root = null) {
  const ctx = { hist, latest: full.latestScan };
  const out = {};
  for (const def of LISTS) {
    if (def.needs === "history" && !hist) continue;
    const rows = listRows(def, full, ctx);
    await mkdir(join(dir, def.slug), { recursive: true });
    let pageCtx = ctx;
    if (def.slug === "down" && root) {
      const dp = join(root, DOWN_DATA);
      const data = downData(existsSync(dp) ? JSON.parse(await readFile(dp, "utf8")) : null, rows, full, ctx);
      await mkdir(dirname(dp), { recursive: true });
      await writeFile(dp, `${JSON.stringify(data, null, 2)}\n`);
      await writeFile(join(dir, def.slug, "feed.xml"), downFeed(data));
      pageCtx = { ...ctx, editions: data.editions };
    }
    await writeFile(join(dir, def.slug, "index.html"), listPage(def, rows, full, pageCtx));
    out[def.slug] = rows.length;
  }
  return out;
}

async function main() {
  const src = process.argv[2];
  const idx = src
    ? JSON.parse(await readFile(src, "utf8"))
    : await (async () => { const r = await fetch(SERVERS_URL); if (!r.ok) throw new Error(`${SERVERS_URL}: HTTP ${r.status}`); return r.json(); })();
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  // Per-day history + tool-change events (DRIFT_DIR: local copy of the drift-data branch). Pages still build without it.
  let hist = null;
  try { hist = await loadHistory({ dir: process.env.DRIFT_DIR || undefined }); }
  catch (e) { console.warn(`scan history unavailable, pages built without it: ${e.message}`); }
  // npm / PyPI package facts (frontierbuilder-mcp packages.yml). Pages still build without them.
  let pk = null;
  try { pk = await loadPackages(pageServers(idx).servers.flatMap(registryIdsOf), { dir: process.env.DRIFT_DIR || undefined }); }
  catch (e) { console.warn(`package profiles unavailable, pages built without them: ${e.message}`); }
  const res = await build(idx, root, hist, pk);
  console.log(`mcp servers: ${res.tracked} tracked, ${res.pages} pages (${res.indexable} indexable), latest scan ${idx.latestScan}; lists ${JSON.stringify(res.lists)}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
