// npm / PyPI package facts for server pages, read from the package profiles that frontierbuilder-mcp publishes
// (.github/workflows/packages.yml) on its drift-data branch:
//
//   latest/packages.json             manifest: latestRun, counts, part layout ({ parts: { count, path } }, path relative to latest/)
//   latest/packages/part-NNN.json    { part, latestRun, servers: { <registryId>: PackageFacts[] } }, NNN = registryIdPart()
//
// Facts only, as reported by the official MCP Registry and by npm / PyPI: versions, release dates, maintainers,
// owner / publisher changes seen between reads, install command. No scores, ratings or judgements.
// Format and part hash mirror frontierbuilder-mcp src/packages.ts (registryIdPart) and src/servers.ts (fnv1a).
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { DRIFT_BASE } from "./scan-history.mjs";

export const MANIFEST_PATH = "latest/packages.json";
/** Part paths in the manifest are relative to the manifest's folder. */
export const MANIFEST_DIR = "latest/";
export const MCP_REGISTRY_URL = "https://registry.modelcontextprotocol.io";
export const CADENCE_DAYS = 90;
const LABEL = { npm: "npm", pypi: "PyPI" };
export const SOURCES = [
  { name: "the official MCP Registry", url: MCP_REGISTRY_URL },
  { name: "the npm registry", url: "https://registry.npmjs.org" },
  { name: "the PyPI JSON API", url: "https://pypi.org" },
];

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const d10 = (s) => (typeof s === "string" && s ? s.slice(0, 10) : "unknown");
const httpUrl = (u) => typeof u === "string" && /^https:\/\/[^\s"'<>]+$/i.test(u);

/** 32-bit FNV-1a over UTF-16 code units (same as frontierbuilder-mcp src/servers.ts). */
export function fnv1a(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
export const registryIdPart = (registryId, count) => fnv1a(String(registryId).trim().toLowerCase()) % count;
export const partPath = (path, n) => path.replace("{n}", String(n).padStart(3, "0"));

/** Registry IDs a server page can have packages under. */
export const registryIdsOf = (s) => [...new Set([s.registryId, ...(Array.isArray(s.alsoListedAs) ? s.alsoListedAs : [])].filter((x) => typeof x === "string" && x.includes("/")))];

const SAFE_PATH = (p) => typeof p === "string" && p.includes("{n}") && !/^[a-z]+:|^\/|\.\./i.test(p);

export const validPackage = (p) =>
  !!p && typeof p === "object" && (p.registryType === "npm" || p.registryType === "pypi") && typeof p.name === "string" &&
  Array.isArray(p.registryIds) && Array.isArray(p.maintainers) && Array.isArray(p.ownerChanges);

/**
 * Load the manifest and the parts holding `registryIds` (from `dir`, a local drift-data checkout, or the raw GitHub
 * URL). Returns { latestRun, byId: Map<lowercased registryId, PackageFacts[]> } or null when no manifest is published.
 */
export async function loadPackages(registryIds, { dir, fetchImpl = fetch } = {}) {
  const get = dir
    ? async (p) => JSON.parse(await readFile(join(dir, p), "utf8"))
    : async (p) => { const r = await fetchImpl(DRIFT_BASE + p); if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`); return r.json(); };
  const m = await get(MANIFEST_PATH);
  const count = m?.parts?.count;
  if (!Number.isInteger(count) || count < 1 || count > 4096 || !SAFE_PATH(m.parts.path) || typeof m.latestRun !== "string") {
    throw new Error(`${MANIFEST_PATH}: unexpected layout`);
  }
  const parts = new Set(registryIds.map((id) => registryIdPart(id, count)));
  const byId = new Map();
  for (const n of [...parts].sort((a, b) => a - b)) {
    let part;
    try { part = await get(`${MANIFEST_DIR}${partPath(m.parts.path, n)}`); } catch { continue; /* a missing part leaves its servers without packages */ }
    for (const [id, list] of Object.entries(part?.servers ?? {})) {
      if (Array.isArray(list)) byId.set(id.trim().toLowerCase(), list.filter(validPackage));
    }
  }
  return { latestRun: m.latestRun, byId };
}

/** Packages listed for a server page (deduplicated by registry + name), or []. */
export function packagesFor(s, pk) {
  if (!pk) return [];
  const out = new Map();
  for (const id of registryIdsOf(s)) {
    for (const p of pk.byId.get(id.trim().toLowerCase()) ?? []) out.set(`${p.registryType}:${p.name}`, p);
  }
  return [...out.values()];
}

function ownerChange(c) {
  const when = `seen ${esc(c.seen)} (previous read ${esc(c.previous)})`;
  if (c.field === "maintainers") {
    const parts = [c.added?.length ? `added ${c.added.map(esc).join(", ")}` : "", c.removed?.length ? `removed ${c.removed.map(esc).join(", ")}` : ""].filter(Boolean);
    return `maintainers ${parts.join("; ")}, ${when}`;
  }
  const label = c.field === "publishedBy" ? "publisher of the latest version" : "organization";
  return `${label} ${esc(c.from ?? "none")} → ${esc(c.to ?? "none")}, ${when}`;
}

function packageRows(p) {
  const reg = LABEL[p.registryType];
  const rows = [];
  const link = httpUrl(p.packageUrl) ? `<a href="${esc(p.packageUrl)}">${esc(p.name)}</a>` : esc(p.name);
  rows.push(["Package", `${reg} ${link}`]);
  if (p.status === "not_found") rows.push(["Status", `not found on ${reg} (HTTP 404) on ${esc(d10(p.lastChecked))}`]);
  else if (p.status === "error" && !p.lastRead) rows.push(["Status", `not read from ${reg} yet`]);
  if (p.latestVersion) {
    const named = p.registryVersion && p.registryVersion !== p.latestVersion ? ` (the MCP Registry entry names ${esc(p.registryVersion)})` : "";
    rows.push(["Latest version", `${esc(p.latestVersion)}, published ${esc(d10(p.latestPublished))}${named}`]);
    rows.push([`Releases, ${CADENCE_DAYS} days to ${esc(p.asOf)}`, `${esc(p.releases90d ?? "unknown")} (${esc(p.versionCount ?? "?")} versions since ${esc(d10(p.firstPublished))})`]);
  }
  if (p.deprecated) rows.push(["Deprecated", `latest version is marked deprecated on npm: “${esc(p.deprecated)}”`]);
  if (p.maintainers.length) {
    const more = p.maintainers.length > 10 ? ` and ${p.maintainers.length - 10} more` : "";
    rows.push([p.registryType === "npm" ? "Maintainers" : "Owners / maintainers", `${p.maintainers.slice(0, 10).map(esc).join(", ")}${more}`]);
  }
  if (p.publishedBy) rows.push(["Latest version published by", `${esc(p.publishedBy)}${p.trustedPublisher ? " (trusted publishing)" : ""}`]);
  if (p.organization) rows.push(["PyPI organization", esc(p.organization)]);
  if (p.ownerChanges.length) rows.push(["Owner / publisher changes seen", p.ownerChanges.slice(-3).map(ownerChange).join("; ")]);
  else if (p.lastRead && p.trackedSince && p.lastRead !== p.trackedSince) rows.push(["Owner / publisher changes seen", `none since ${esc(p.trackedSince)}`]);
  if (p.install) rows.push(["Install (not run by us)", `<code>${esc(p.install)}</code>`]);
  if (p.repository && httpUrl(p.repository.url)) {
    const from = p.repository.source === "mcp-registry" ? "the MCP Registry entry" : LABEL[p.repository.source] ?? esc(p.repository.source);
    rows.push(["Repository", `<a href="${esc(p.repository.url)}">${esc(p.repository.url)}</a> (from ${from})`]);
  }
  if (p.lastRead || p.lastChecked) rows.push(["Last read", `${esc(d10(p.lastRead ?? null))}${p.lastChecked && p.lastChecked !== p.lastRead ? ` (last try ${esc(d10(p.lastChecked))})` : ""}`]);
  return rows;
}

/** "Packages" section for a server page; "" when the server's registry entry lists no npm / PyPI package we read. */
export function packagesHtml(list, pk) {
  if (!list.length) return "";
  const tables = list.map((p) => {
    const rows = packageRows(p).map(([k, v]) => `          <tr><th scope="row">${esc(k)}</th><td>${v}</td></tr>`).join("\n");
    return `      <div class="md-scroll"><table>
        <tbody>
${rows}
        </tbody>
      </table></div>`;
  }).join("\n");
  const src = SOURCES.map((s) => `<a href="${s.url}">${s.name}</a>`).join(", ").replace(/, ([^,]*)$/, " and $1");
  return `    <section class="md-panel" id="packages">
      <h2>Packages (npm / PyPI)</h2>
      <p class="md-cap">This server's entry in the official MCP Registry also lists ${list.length === 1 ? "a package" : `${list.length} packages`}. Facts as reported by ${src}${pk?.latestRun ? `, read ${esc(pk.latestRun)}` : ""}. Facts only, not a rating; we never install or run packages. <a href="/mcp/servers/#packages">How these are read</a>.</p>
${tables}
    </section>
`;
}
