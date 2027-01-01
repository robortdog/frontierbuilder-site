#!/usr/bin/env node
// Writes data/scan-stats.json: the live numbers on the homepage, counted from the daily scan the MCP drift radar
// publishes (frontierbuilder-mcp, drift-data branch):
//   latest/servers.json + latest/servers/part-NNN.json   every tracked server (same set as check_mcp_server)
//   latest/meta.json                                       headline of the latest daily tool-diff run
// Counts only; each server's latest scan result as published. No dependencies.
//   node scripts/build-scan-stats.mjs                 fetch live
//   node scripts/build-scan-stats.mjs <dir>           read servers.json, servers/part-NNN.json and meta.json from <dir>
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const BASE = "https://raw.githubusercontent.com/robortdog/frontierbuilder-mcp/drift-data/latest/";
export const OUT = "data/scan-stats.json";
const partPath = (path, n) => path.replace("{n}", String(n).padStart(3, "0"));

/** Pure: counts from the index, its part files and the drift meta. */
export function stats(index, parts, meta) {
  const all = [...index.servers, ...parts.flatMap((p) => p.servers)];
  const status = {}, auth = {};
  let withTools = 0, writeTools = 0, destructiveTools = 0;
  for (const s of all) {
    status[s.lastStatus] = (status[s.lastStatus] ?? 0) + 1;
    if (s.lastStatus === "auth_required") auth[s.auth] = (auth[s.auth] ?? 0) + 1;
    if (Number.isInteger(s.toolCount)) {
      withTools++;
      if ((s.writeTools ?? []).length) writeTools++;
      if ((s.destructiveTools ?? []).length) destructiveTools++;
    }
  }
  const h = meta?.headline ?? {};
  return {
    latestScan: index.latestScan,
    serversTracked: all.length,
    latestStatus: {
      answeredToolsList: status.ok ?? 0,
      credentialsRequired: status.auth_required ?? 0,
      credentialsRequiredByAuth: auth,
      paymentRequired: status.payment_required ?? 0,
      unreachable: status.unreachable ?? 0,
      error: status.error ?? 0,
    },
    toolListSeen: withTools,
    toolListWithWriteTools: writeTools,
    toolListWithDestructiveTools: destructiveTools,
    toolChanges: meta ? {
      run: meta.run,
      previous: meta.prev,
      serversCompared: h.tracked,
      answeredBoth: h.stillAnswer,
      serversChanged: h.changed,
      toolsAdded: h.toolsAdded,
      toolsRemoved: h.toolsRemoved,
      newWriteTools: h.newWriteTools,
      report: meta.urls?.summary ?? null,
    } : null,
    definitions: {
      serversTracked: "Remote servers listed in the official MCP Registry that our daily read-only scan tracks (same count as check_mcp_server's servers_tracked).",
      credentialsRequired: "Servers whose latest scan got an HTTP 401/403 or an auth error before tools/list (they ask for credentials).",
      paymentRequired: "Servers whose latest scan got an HTTP 402 with a payment offer for the caller (e.g. x402) before tools/list. Nothing is paid; a 402 from a hosting platform that disabled the project counts as error.",
      toolChanges: "Daily tool-list diff of the servers re-scanned for drift: servers whose tools, parameters, descriptions, annotations or server version changed between the two latest runs.",
    },
    source: "Frontier Builder daily scan of the official MCP Registry (https://registry.modelcontextprotocol.io)",
    data: `${BASE}servers.json`,
    generatedBy: "scripts/build-scan-stats.mjs",
  };
}

async function load(dir) {
  const get = dir
    ? async (p) => JSON.parse(await readFile(join(dir, p), "utf8"))
    : async (p) => { const r = await fetch(BASE + p); if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`); return r.json(); };
  const index = await get("servers.json");
  const n = index.parts?.count ?? 0;
  const parts = [];
  for (let i = 0; i < n; i += 16) parts.push(...(await Promise.all(Array.from({ length: Math.min(16, n - i) }, (_, k) => get(partPath(index.parts.path, i + k))))));
  const meta = await get("meta.json").catch(() => null);
  if (index.parts && parts.reduce((a, p) => a + p.servers.length, 0) !== index.parts.total) throw new Error("part files do not add up to parts.total");
  return { index, parts, meta };
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/build-scan-stats.mjs")) {
  const { index, parts, meta } = await load(process.argv[2]);
  const s = stats(index, parts, meta);
  await writeFile(OUT, JSON.stringify(s, null, 2) + "\n");
  console.log(`scan-stats: ${s.serversTracked} servers, ${s.latestStatus.credentialsRequired} ask for credentials, ${s.toolChanges?.serversChanged} changed tools (${s.toolChanges?.previous} → ${s.toolChanges?.run}), latest scan ${s.latestScan}`);
}
