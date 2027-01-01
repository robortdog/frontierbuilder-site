// MCP config parsing for /check/config/, in the browser only. Reads a pasted claude_desktop_config.json,
// .mcp.json (Claude Code), Cursor mcp.json or VS Code mcp.json and lists its servers. For each remote server it
// returns the one value the page may send: the URL with credentials, query string, fragment and key-like path
// segments removed. Headers, env values and stdio commands are never part of that value.
//
// The block between shared:start and shared:end is copied verbatim from the GitHub Action
// (https://github.com/robortdog/frontierbuilder-mcp/blob/main/action/check.mjs) minus the `export` keywords,
// so the page and the Action read configs and clean URLs the same way. scripts/mcp-config.test.mjs checks
// the copy against the Action's current source.
(function (root) {
  'use strict';

  // shared:start
  /** Remove // and /* *\/ comments and trailing commas outside strings (VS Code's mcp.json is JSONC). */
  function stripJsonc(text) {
    let out = "", i = 0, str = false;
    while (i < text.length) {
      const c = text[i], n = text[i + 1];
      if (str) {
        out += c;
        if (c === "\\") { out += n ?? ""; i += 2; continue; }
        if (c === '"') str = false;
        i++;
      } else if (c === '"') { str = true; out += c; i++; }
      else if (c === "/" && n === "/") { while (i < text.length && text[i] !== "\n") i++; }
      else if (c === "/" && n === "*") { i += 2; while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i++; i += 2; }
      else { out += c; i++; }
    }
    return out.replace(/,(\s*[}\]])/g, "$1");
  }

  /** Remote servers in one config: { name, url } for entries with an http(s) url (mcpServers / servers / mcp.servers). */
  function serversFromConfig(json) {
    const maps = [json?.mcpServers, json?.servers, json?.mcp?.servers, json?.context_servers].filter((m) => m && typeof m === "object");
    const out = [];
    for (const m of maps) {
      for (const [name, v] of Object.entries(m)) {
        const url = v && typeof v === "object" ? v.url ?? v.serverUrl ?? v.httpUrl : undefined;
        if (typeof url === "string" && /^https?:\/\//i.test(url.trim())) out.push({ name, url: url.trim() });
      }
    }
    return out;
  }

  /** Path segments that look like a key or token: long, no dots, letters and digits mixed (or a ${VAR} placeholder). */
  const secretLike = (seg) => /^\$\{[^}]*\}$/.test(seg) || (seg.length >= 20 && /^[A-Za-z0-9_\-~%=+]+$/.test(seg) && /\d/.test(seg) && /[A-Za-z]/.test(seg));

  /** scheme://host[:port]/path with credentials, query, fragment and key-like path segments removed. Null if not http(s). */
  function cleanUrl(raw) {
    let u;
    try { u = new URL(raw.replace(/\$\{[^}]*\}/g, (m) => encodeURIComponent(m))); } catch { return null; }
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    const segs = u.pathname.split("/").map((s) => { const d = safeDecode(s); return secretLike(d) ? "REDACTED" : s; });
    return { url: `${u.protocol}//${u.host}${segs.join("/")}`, secretSegments: u.pathname.split("/").map(safeDecode).filter((s) => secretLike(s) && !s.startsWith("${")) };
  }
  function safeDecode(s) { try { return decodeURIComponent(s); } catch { return s; } }
  // shared:end

  const MAX_SERVERS = 50;
  const MAX_TEXT = 512 * 1024;

  /** What cleanUrl dropped from a raw URL, as plain labels for the page (never the values). */
  function removedParts(raw) {
    const out = [];
    let u;
    try { u = new URL(raw.replace(/\$\{[^}]*\}/g, (m) => encodeURIComponent(m))); } catch { return out; }
    if (u.username || u.password) out.push("credentials");
    if (u.search) out.push("query string");
    if (u.hash) out.push("fragment");
    if (u.pathname.split("/").map(safeDecode).some(secretLike)) out.push("key-like path segment");
    return out;
  }

  const arr = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === "string") : []);
  const base = (cmd) => String(cmd || "").trim().split(/[\\/]/).pop().replace(/\.(exe|cmd|bat)$/i, "").toLowerCase();
  const FLAGS_WITH_VALUE = {
    docker: ["-e", "--env", "--env-file", "-v", "--volume", "--mount", "-p", "--publish", "--name", "--network", "-w", "--workdir", "-u", "--user", "--entrypoint", "--platform", "-l", "--label", "--add-host", "--cpus", "-m", "--memory"],
    uvx: ["--from", "--with", "--python", "-p", "--index-url", "--extra-index-url"],
    npx: ["-p", "--package", "-c", "--call", "--registry", "--cache"],
  };

  /** First argument that is not a flag (or a flag's value). */
  function firstPositional(args, withValue) {
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a.startsWith("-")) { if (withValue.includes(a)) i++; continue; }
      return a;
    }
    return null;
  }

  /** Package or image a stdio entry runs, when it is a package runner (npx, uvx, docker run, ...). Null otherwise. */
  function stdioPackage(command, args) {
    const cmd = base(command);
    let rest = args.slice();
    let kind = null;
    if (["npx", "bunx"].includes(cmd)) kind = "npm";
    else if (["pnpm", "yarn", "bun"].includes(cmd) && ["dlx", "x"].includes(rest[0])) { kind = "npm"; rest = rest.slice(1); }
    else if (cmd === "npm" && ["exec", "x"].includes(rest[0])) { kind = "npm"; rest = rest.slice(1); }
    else if (cmd === "uvx") kind = "pypi";
    else if (cmd === "uv" && rest[0] === "tool" && rest[1] === "run") { kind = "pypi"; rest = rest.slice(2); }
    else if (cmd === "pipx" && rest[0] === "run") { kind = "pypi"; rest = rest.slice(1); }
    else if (["docker", "podman"].includes(cmd) && rest[0] === "run") { kind = "docker"; rest = rest.slice(1); }
    if (!kind) return null;
    if (kind === "npm") {
      const pkgFlag = rest.find((a) => /^--package=/.test(a));
      if (pkgFlag) return { kind, name: pkgFlag.slice(10) };
    }
    const name = firstPositional(rest, FLAGS_WITH_VALUE[kind === "npm" ? "npx" : kind === "pypi" ? "uvx" : "docker"]);
    return name && !/^https?:\/\//i.test(name) ? { kind, name } : null;
  }

  /** Remote URL behind a local bridge such as `npx mcp-remote https://...` (Claude Desktop's way to reach remote servers). */
  function bridgedUrl(pkg, args) {
    if (!pkg || pkg.kind !== "npm" || !/(^|\/)mcp-remote(@[^/]*)?$/.test(pkg.name)) return null;
    const url = args.find((a) => /^https?:\/\//i.test(a.trim()));
    return url ? url.trim() : null;
  }

  /** Where the file came from, by its top-level keys. */
  function formatOf(json) {
    if (json && json.mcpServers && typeof json.mcpServers === "object") return "mcpServers (Claude Desktop, Claude Code .mcp.json or Cursor mcp.json)";
    if (json && json.servers && typeof json.servers === "object") return "servers (VS Code mcp.json)";
    if (json && json.mcp && json.mcp.servers) return "mcp.servers (VS Code settings.json)";
    if (json && json.context_servers) return "context_servers (Zed settings)";
    return null;
  }

  /**
   * Parse pasted config text. Returns { error, format, servers[], send[] }.
   * Each server: { name, type: "remote" | "local" | "unknown", url (cleaned, remote only), removed[], via,
   * package { kind, name } (local only), command (local, file name only) }. `send` is the de-duplicated list of
   * cleaned URLs, the only values the page sends anywhere.
   */
  function parseConfig(text) {
    const res = { error: null, format: null, servers: [], send: [] };
    const t = String(text == null ? "" : text).replace(/^﻿/, "");
    if (!t.trim()) { res.error = "empty"; return res; }
    if (t.length > MAX_TEXT) { res.error = "too-big"; return res; }
    let json;
    try { json = JSON.parse(stripJsonc(t)); } catch (e) { res.error = "bad-json"; res.detail = e.message; return res; }
    res.format = formatOf(json);
    const maps = [json?.mcpServers, json?.servers, json?.mcp?.servers, json?.context_servers].filter((m) => m && typeof m === "object");
    if (!maps.length) { res.error = "no-servers-key"; return res; }
    // Remote entries exactly as the Action finds them.
    const remote = new Map();
    for (const s of serversFromConfig(json)) if (!remote.has(s.name)) remote.set(s.name, s.url);
    for (const m of maps) {
      for (const [name, v] of Object.entries(m)) {
        if (res.servers.length >= MAX_SERVERS) { res.truncated = true; break; }
        const entry = v && typeof v === "object" ? v : {};
        const args = arr(entry.args);
        let raw = remote.get(name) ?? null;
        let via = raw ? "url" : null;
        const pkg = typeof entry.command === "string" ? stdioPackage(entry.command, args) : null;
        if (!raw) { raw = bridgedUrl(pkg, args); if (raw) via = "mcp-remote"; }
        if (raw) {
          const c = cleanUrl(raw);
          if (c) {
            res.servers.push({ name, type: "remote", url: c.url, removed: removedParts(raw), via });
            if (!res.send.includes(c.url)) res.send.push(c.url);
            continue;
          }
        }
        if (typeof entry.command === "string" && entry.command.trim()) {
          res.servers.push({ name, type: "local", package: pkg, command: base(entry.command) });
        } else {
          res.servers.push({ name, type: "unknown" });
        }
      }
    }
    if (!res.servers.length) res.error = "no-servers";
    return res;
  }

  const api = { stripJsonc, serversFromConfig, secretLike, cleanUrl, removedParts, stdioPackage, parseConfig, MAX_SERVERS };
  if (typeof module === "object" && module.exports) module.exports = api;
  root.FBMcpConfig = api;
})(this);
