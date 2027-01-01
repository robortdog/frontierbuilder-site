// /check/config/: config parsing in the browser (check/mcp-config.js) and what may leave it.
//   node --test scripts/mcp-config.test.mjs
// The shared block must match the GitHub Action's source (robortdog/frontierbuilder-mcp action/check.mjs).
// Set FB_ACTION_SRC=<path to check.mjs> to compare offline; otherwise it is fetched from GitHub (skipped offline).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const C = require("../check/mcp-config.js");
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const SECRETS = ["s3cret", "tok123", "sk-live-abcdef", "Bearer", "ghp_", "hunter2", "/Users/me", "my-private-name"];
const noSecrets = (values) => { for (const v of values) for (const s of SECRETS) assert.ok(!v.includes(s), `${s} in ${v}`); };

test("Claude Code .mcp.json: http and sse servers, headers and env never read", () => {
  const r = C.parseConfig(JSON.stringify({
    mcpServers: {
      linear: { type: "http", url: "https://mcp.linear.app/mcp" },
      gh: { type: "http", url: "https://user:s3cret@api.githubcopilot.com/mcp/?token=tok123#x", headers: { Authorization: "Bearer ghp_hunter2" } },
      keyed: { type: "sse", url: "https://mcp.example.com/sk-live-abcdef0123456789xyz/sse" },
      fs: { command: "npx", args: ["-y", "@modelcontextprotocol/server-filesystem", "/Users/me/p"], env: { KEY: "hunter2" } },
    },
  }));
  assert.equal(r.error, null);
  assert.deepEqual(r.send, ["https://mcp.linear.app/mcp", "https://api.githubcopilot.com/mcp/", "https://mcp.example.com/REDACTED/sse"]);
  noSecrets(r.send);
  assert.deepEqual(r.servers[1].removed, ["credentials", "query string", "fragment"]);
  assert.deepEqual(r.servers[2].removed, ["key-like path segment"]);
  assert.deepEqual(r.servers[3], { name: "fs", type: "local", package: { kind: "npm", name: "@modelcontextprotocol/server-filesystem" }, command: "npx" });
  // What the page may send never includes a server's config name either.
  assert.ok(!r.send.some((u) => u.includes("gh") && !u.includes("githubcopilot")));
});

test("Claude Desktop: stdio packages (npx, uvx, docker, pipx) and mcp-remote bridges", () => {
  const r = C.parseConfig(`{
    // comments and trailing commas, as in JSONC
    "mcpServers": {
      "bridge": { "command": "npx", "args": ["-y", "mcp-remote@0.1.2", "https://mcp.example.com/sse?api_key=tok123", "--header", "Authorization: Bearer hunter2"] },
      "git": { "command": "uvx", "args": ["--python", "3.12", "mcp-server-git", "--repository", "/Users/me/repo"] },
      "pg": { "command": "docker", "args": ["run", "-i", "--rm", "-e", "PGPASS=hunter2", "mcp/postgres:latest", "postgres://x"] },
      "fetch": { "command": "C:\\\\Program Files\\\\nodejs\\\\npx.cmd", "args": ["--package=@scope/fetch-mcp@1.0.0", "fetch-mcp"] },
      "pipx": { "command": "pipx", "args": ["run", "some-mcp"] },
      "script": { "command": "node", "args": ["/Users/me/server.js"] },
      "odd": { "disabled": true },
    },
  }`);
  assert.equal(r.error, null);
  assert.deepEqual(r.send, ["https://mcp.example.com/sse"]);
  noSecrets(r.send);
  const by = Object.fromEntries(r.servers.map((s) => [s.name, s]));
  assert.equal(by.bridge.type, "remote");
  assert.equal(by.bridge.via, "mcp-remote");
  assert.deepEqual(by.git.package, { kind: "pypi", name: "mcp-server-git" });
  assert.deepEqual(by.pg.package, { kind: "docker", name: "mcp/postgres:latest" });
  assert.deepEqual(by.fetch.package, { kind: "npm", name: "@scope/fetch-mcp@1.0.0" });
  assert.equal(by.fetch.command, "npx");
  assert.deepEqual(by.pipx.package, { kind: "pypi", name: "some-mcp" });
  assert.deepEqual(by.script, { name: "script", type: "local", package: null, command: "node" });
  assert.deepEqual(by.odd, { name: "odd", type: "unknown" });
});

test("Cursor mcp.json and VS Code servers; duplicates sent once; ${VAR} path segments redacted", () => {
  const cursor = C.parseConfig('{"mcpServers":{"a":{"url":"https://mcp.example.com/mcp"},"b":{"url":"https://mcp.example.com/mcp?x=1"},"c":{"url":"https://x.example.com/${API_KEY}/mcp"}}}');
  assert.deepEqual(cursor.send, ["https://mcp.example.com/mcp", "https://x.example.com/REDACTED/mcp"]);
  assert.equal(cursor.servers.length, 3);
  const vs = C.parseConfig('{"servers":{"s":{"type":"http","url":"https://mcp.example.com/mcp"}},"inputs":[]}');
  assert.deepEqual(vs.send, ["https://mcp.example.com/mcp"]);
  assert.match(vs.format, /VS Code/);
});

test("errors: empty, bad JSON, no servers key, non-http URLs are not sent", () => {
  assert.equal(C.parseConfig("  ").error, "empty");
  assert.equal(C.parseConfig("{ nope").error, "bad-json");
  assert.equal(C.parseConfig('{"foo":1}').error, "no-servers-key");
  assert.equal(C.parseConfig('{"mcpServers":{}}').error, "no-servers");
  const r = C.parseConfig('{"mcpServers":{"f":{"url":"file:///etc/passwd"},"j":{"url":"javascript:alert(1)"}}}');
  assert.deepEqual(r.send, []);
  assert.ok(r.servers.every((s) => s.type === "unknown"));
  const many = { mcpServers: {} };
  for (let i = 0; i < 80; i++) many.mcpServers[`s${i}`] = { url: `https://m${i}.example.com/mcp` };
  const big = C.parseConfig(JSON.stringify(many));
  assert.equal(big.servers.length, C.MAX_SERVERS);
  assert.equal(big.truncated, true);
});

test("the page sends only parsed.send values, to /check, without cookies or referrer", () => {
  const js = read("check/config/config.js");
  assert.equal((js.match(/fetch\(/g) || []).length, 2, "one /check lookup and one same-origin HEAD for server pages");
  assert.match(js, /fetch\(API \+ '\?server=' \+ encodeURIComponent\(url\), \{[^}]*credentials: 'omit', referrerPolicy: 'no-referrer'/);
  assert.match(js, /var API = 'https:\/\/mcp\.frontierbuilder\.ai\/check';/);
  assert.match(js, /var queue = p\.send\.slice\(\);/);
  assert.doesNotMatch(js, /sendBeacon|XMLHttpRequest|localStorage|sessionStorage|document\.cookie/);
  const html = read("check/config/index.html");
  assert.match(html, /<meta http-equiv="Content-Security-Policy" content="[^"]*connect-src 'self' https:\/\/mcp\.frontierbuilder\.ai;/);
  assert.ok(html.indexOf('src="/check/mcp-config.js') < html.indexOf('src="/check/config/config.js'));
  assert.match(html, /<h2>What is sent<\/h2>/);
  assert.match(read("_headers"), /\/check\/\*\n  Content-Security-Policy: [^\n]*connect-src 'self' https:\/\/mcp\.frontierbuilder\.ai;/);
});

test("linked from /check/, /tools/, llms.txt, index.json, the sitemap and the privacy page", () => {
  assert.ok(read("check/index.html").includes('href="/check/config/"'));
  assert.ok(read("tools/index.html").includes('href="/check/config/"'));
  assert.ok(read("llms.txt").includes("https://frontierbuilder.ai/check/config/"));
  assert.ok(JSON.parse(read("index.json")).pages.some((p) => p.url === "https://frontierbuilder.ai/check/config/"));
  assert.ok(read("sitemap.xml").includes("<loc>https://frontierbuilder.ai/check/config/</loc>"));
  assert.ok(read("privacy/index.html").includes('id="check-config"'));
});

/** Source of a top-level function or const in a file, each line trimmed. */
function sourceOf(text, name) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const start = lines.findIndex((l) => new RegExp(`^\\s*(export\\s+)?(function ${name}\\(|const ${name} =)`).test(l));
  if (start === -1) return null;
  const indent = /^\s*/.exec(lines[start])[0];
  let end = start;
  if (!lines[start].trimEnd().endsWith("{")) end = start; // one-liner
  else while (end < lines.length && lines[end] !== `${indent}}`) end++;
  return lines.slice(start, end + 1).map((l) => l.trim().replace(/^export\s+/, "")).join("\n");
}

test("shared block matches the GitHub Action's stripJsonc, serversFromConfig, secretLike, cleanUrl, safeDecode", async (t) => {
  let action = null, src = "FB_ACTION_SRC";
  if (process.env.FB_ACTION_SRC) action = readFileSync(process.env.FB_ACTION_SRC, "utf8");
  else {
    src = "https://raw.githubusercontent.com/robortdog/frontierbuilder-mcp/main/action/check.mjs";
    try {
      const res = await fetch(src, { signal: AbortSignal.timeout(15000) });
      if (res.ok) action = await res.text();
    } catch { /* offline */ }
  }
  if (!action) return t.skip(`could not load the Action source (${src})`);
  const mine = read("check/mcp-config.js");
  const shared = mine.slice(mine.indexOf("// shared:start"), mine.indexOf("// shared:end"));
  for (const name of ["stripJsonc", "serversFromConfig", "secretLike", "cleanUrl", "safeDecode"]) {
    const a = sourceOf(action, name);
    assert.ok(a, `${name} not found in the Action source`);
    assert.equal(sourceOf(shared, name), a, `${name} differs from the Action (${src}); copy it into check/mcp-config.js`);
  }
  // And the two agree on real configs: same remote servers, same cleaned URLs.
  const dir = mkdtempSync(join(tmpdir(), "fb-action-"));
  const file = join(dir, "check.mjs");
  writeFileSync(file, action);
  const A = await import(pathToFileURL(file).href);
  const cfg = '{"mcpServers":{"a":{"url":"https://u:p@mcp.example.com/k/abcdefghij0123456789/mcp?x=1"},"b":{"command":"npx","args":["x"]}},"servers":{"c":{"serverUrl":"https://c.example.com/mcp"}}}';
  const json = JSON.parse(A.stripJsonc(cfg));
  const theirs = A.serversFromConfig(json).map((s) => A.cleanUrl(s.url).url);
  assert.deepEqual(C.parseConfig(cfg).send, theirs);
});
