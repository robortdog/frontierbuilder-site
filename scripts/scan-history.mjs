// Per-server scan history for the server pages, from data the MCP drift radar already publishes
// (frontierbuilder-mcp, drift-data branch):
//   latest/timeline.json     every run and every per-server change event (tools added/removed, write-type, kinds)
//   index/<YYYY-MM-DD>.json  one file per day: url -> status, tool count, server version, tool-list hash
// Only servers in the daily drift cohort have per-day index records; for the others the page shows the 7-day
// summary (uptime7d) from servers.json. Facts only, no scores.
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const DRIFT_BASE = "https://raw.githubusercontent.com/robortdog/frontierbuilder-mcp/drift-data/";
export const HISTORY_DAYS = 14;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const STATUS_TEXT = {
  ok: "tools/list answered",
  auth_required: "credentials required",
  payment_required: "payment required",
  unreachable: "unreachable",
  error: "error (HTTP or protocol)",
};

/**
 * Loads timeline.json and the per-day index files of the last `days` calendar runs (plain YYYY-MM-DD runs;
 * same-day re-runs such as 2026-12-26.0757 are skipped for the daily table, their events are kept).
 * `dir`: a local copy of the drift-data branch (latest/timeline.json, index/<day>.json); otherwise fetched live.
 */
export async function loadHistory({ dir, days = HISTORY_DAYS, fetchImpl = fetch } = {}) {
  const get = dir
    ? async (p) => JSON.parse(await readFile(join(dir, p), "utf8"))
    : async (p) => { const r = await fetchImpl(DRIFT_BASE + p); if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`); return r.json(); };
  const timeline = await get("latest/timeline.json");
  const runs = [...new Set((timeline.runs ?? []).map((r) => r.run).filter((r) => DAY.test(r)))].sort().slice(-days);
  const index = {};
  for (const run of runs) {
    try { index[run] = (await get(`index/${run}.json`)).servers ?? {}; } catch { /* a missing day stays missing */ }
  }
  return { runs: Object.keys(index).sort(), index, events: timeline.events ?? [] };
}

/** History of one server (by URL): per-day rows (oldest first) and change events (newest first). */
export function historyFor(s, hist) {
  if (!hist) return null;
  const days = [];
  let prevSha = null;
  for (const run of hist.runs) {
    const r = hist.index[run]?.[s.url];
    if (!r) { days.push({ date: run, inScan: false }); continue; }
    const sha = r.status === "ok" ? r.sha ?? null : null;
    days.push({
      date: run,
      inScan: true,
      status: r.status,
      httpStatus: r.httpStatus ?? null,
      toolCount: r.status === "ok" && Number.isInteger(r.toolCount) ? r.toolCount : null,
      serverVersion: r.status === "ok" ? r.serverVersion ?? null : null,
      toolListSha256: sha,
      toolListChanged: sha && prevSha ? sha !== prevSha : null,
    });
    if (sha) prevSha = sha;
  }
  const events = hist.events
    .filter((e) => e.url === s.url)
    .map((e) => ({
      run: e.run, previous: e.prev, status: e.status,
      added: e.added ?? 0, removed: e.removed ?? 0, breaking: e.breaking ?? 0,
      newWrite: e.newWrite ?? 0, newDestructive: e.newDestructive ?? 0,
      suspiciousNew: e.suspiciousNew ?? 0, instructionNew: e.instructionNew ?? 0,
      kinds: e.kinds ?? {}, examples: e.examples ?? {},
    }))
    .sort((a, b) => (a.run < b.run ? 1 : a.run > b.run ? -1 : 0));
  return { tracked: days.some((d) => d.inScan), days, events };
}

const list = (xs, max = 12) => {
  const shown = xs.slice(0, max).map((n) => `<code>${esc(n)}</code>`).join(", ");
  return xs.length > max ? `${shown}, +${xs.length - max} more` : shown;
};

/** "Daily scan history" panel. */
export function historyHtml(s, h) {
  const u = s.uptime7d;
  const summary7 = u ? `Answered on ${esc(u.daysUp)} of ${esc(u.daysScanned)} scanned day${u.daysScanned === 1 ? "" : "s"} between ${esc(u.from)} and ${esc(u.to)}.` : "No daily scan in the last 7 days.";
  if (!h || !h.tracked) {
    return `    <section class="md-panel" id="history">
      <h2>Daily scan history</h2>
      <p>${summary7} Per-day records (result, tool count, tool-list hash) are published only for the servers in the daily drift re-scan; this server is scanned on the registry-wide daily list, so only its 7-day summary and latest result are kept.</p>
    </section>`;
  }
  const rows = [...h.days].reverse().map((d) => d.inScan
    ? `          <tr><td>${esc(d.date)}</td><td>${esc(STATUS_TEXT[d.status] ?? d.status)}${d.httpStatus ? ` (HTTP ${esc(d.httpStatus)})` : ""}</td><td>${d.toolCount ?? "—"}</td><td>${d.serverVersion ? `<code>${esc(d.serverVersion)}</code>` : "—"}</td><td>${d.toolListChanged === null ? "—" : d.toolListChanged ? "changed" : "same"}</td></tr>`
    : `          <tr><td>${esc(d.date)}</td><td colspan="4">not in that day's drift scan</td></tr>`).join("\n");
  return `    <section class="md-panel" id="history">
      <h2>Daily scan history</h2>
      <div class="md-scroll"><table>
        <thead><tr><th>Day (UTC)</th><th>Result</th><th>Tools</th><th>Server version</th><th>Tool list vs previous answer</th></tr></thead>
        <tbody>
${rows}
        </tbody>
      </table></div>
      <p class="md-cap">${summary7} One row per daily run of the MCP drift radar (<code>initialize</code> + <code>tools/list</code>, read-only). "Tool list" compares the SHA-256 of the full tool list with the previous day this server answered. Credentials required means the server refused without credentials that day.</p>
    </section>`;
}

const KIND_TEXT = (k) => k.replace(/_/g, " ");
/** "2026-12-26.0757" (a same-day re-run) -> "2026-12-26 07:57 UTC"; plain days unchanged. */
export const runLabel = (r) => String(r ?? "").replace(/^(\d{4}-\d{2}-\d{2})\.(\d{2})(\d{2})$/, "$1 $2:$3 UTC");

/** "Tool changes" timeline panel. */
export function changesHtml(h) {
  if (!h || !h.tracked) return "";
  if (!h.events.length) {
    return `    <section class="md-panel" id="tool-changes">
      <h2>Tool changes</h2>
      <p>No tool changes recorded by the daily drift radar for this server${h.days.length ? ` (runs from ${esc(h.days[0].date)} to ${esc(h.days[h.days.length - 1].date)})` : ""}.</p>
    </section>`;
  }
  const items = h.events.map((e) => {
    const parts = [];
    if (e.added) parts.push(`${e.added} tool${e.added === 1 ? "" : "s"} added${e.examples.added?.length ? `: ${list(e.examples.added)}` : ""}`);
    if (e.removed) parts.push(`${e.removed} removed${e.examples.removed?.length ? `: ${list(e.examples.removed)}` : ""}`);
    if (e.newWrite) parts.push(`${e.newWrite} new write/delete-type${e.newDestructive ? ` (${e.newDestructive} destructive-looking)` : ""}${e.examples.newWrite?.length ? `: ${list(e.examples.newWrite)}` : ""}`);
    if (e.breaking) parts.push(`${e.breaking} breaking change${e.breaking === 1 ? "" : "s"}`);
    if (e.suspiciousNew) parts.push(`${e.suspiciousNew} new suspicious-text rule hit${e.suspiciousNew === 1 ? "" : "s"}`);
    const kinds = Object.entries(e.kinds).map(([k, n]) => `${esc(KIND_TEXT(k))} ${esc(n)}`).join(", ");
    return `        <li><b>${esc(runLabel(e.previous))} → ${esc(runLabel(e.run))}</b>: ${parts.length ? parts.join("; ") : "edits only"}${kinds ? ` <span class="md-kinds">(${kinds})</span>` : ""}</li>`;
  }).join("\n");
  return `    <section class="md-panel" id="tool-changes">
      <h2>Tool changes</h2>
      <ul class="md-timeline">
${items}
      </ul>
      <p class="md-cap">From the <a href="/tools/mcp-drift/">MCP Schema Drift Radar</a>'s per-run diff of the tool list (<a href="${DRIFT_BASE}latest/timeline.json">timeline.json</a>). A change is a signal, not an accusation: most are normal releases.</p>
    </section>`;
}

/** The per-server raw JSON (scan.json next to the page). */
export function scanJson(s, h, { site, license, registry }) {
  return {
    server: s,
    dailyHistory: h && h.tracked ? h.days : null,
    toolChangeEvents: h && h.tracked ? h.events : null,
    page: `${site}/mcp/servers/${s.slug}/`,
    source: "Frontier Builder daily scan of the official MCP Registry",
    license: `Our scan results: ${license} (credit "Frontier Builder (frontierbuilder.ai)"). Server names, URLs and other registry metadata come from the official MCP Registry (${registry}) under its own terms.`,
    method: `${site}/mcp/servers/#method`,
  };
}
