import "./no-network.js";
import test from "node:test";
import assert from "node:assert/strict";
import { LOG_FORMATS, parseLog } from "../src/parsers/index.js";
import { TRAFFIC_HELP, runTrafficCli } from "../src/cli.js";
import { sessionize } from "../src/sessions.js";
import { defaultSite } from "../src/site.js";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const line = (o: object) => JSON.stringify(o);
const access = (req: object, extra: object = {}) => ({ level: "info", ts: 1795140000.25, logger: "http.log.access.log0", msg: "handled request", request: req, bytes_read: 0, user_id: "", duration: 0.0012, size: 1234, status: 200, resp_headers: { "Content-Type": ["text/html"] }, ...extra });
const REQ = {
  remote_ip: "10.0.0.9", remote_port: "51234", client_ip: "198.51.100.7", proto: "HTTP/2.0", method: "GET", host: "www.hotel.example", uri: "/rooms?x=1",
  headers: { "User-Agent": [CHROME], Referer: ["https://www.google.com/"], "Accept-Language": ["en-SG,en;q=0.9"], "Signature-Agent": ['"https://chatgpt.com"'] },
};
const TEXT = [
  line(access(REQ)),
  line({ level: "info", ts: 1795140001, logger: "tls.obtain", msg: "certificate obtained" }),
  "this is not json",
  line(access({ remote_ip: "203.0.113.4", remote_port: "1", proto: "HTTP/1.1", method: "GET", host: "www.hotel.example", uri: "/robots.txt", headers: { "User-Agent": ["Mozilla/5.0 (compatible; GPTBot/1.4)"] } }, { ts: 1795140002, status: 404, size: 0 })),
].join("\n");

test("hidden T2: caddy is a registered format and in the CLI help", () => {
  assert.ok((LOG_FORMATS as string[]).includes("caddy"));
  assert.match(TRAFFIC_HELP, /caddy/);
});

test("hidden T2: caddy access entries map to LogRecord", () => {
  const { records, errors } = parseLog(TEXT, "caddy" as never);
  assert.equal(records.length, 2, "non-access logger lines are skipped, not records");
  const [a, b] = records;
  assert.equal(a.time, "2026-11-20T02:00:00.250Z");
  assert.equal(a.ip, "198.51.100.7", "client_ip preferred over remote_ip");
  assert.equal(a.method, "GET");
  assert.equal(a.host, "www.hotel.example");
  assert.equal(a.path, "/rooms?x=1");
  assert.equal(a.status, 200);
  assert.equal(a.bytes, 1234);
  assert.equal(a.referer, "https://www.google.com/");
  assert.equal(a.userAgent, CHROME);
  assert.equal(a.headers?.["accept-language"], "en-SG,en;q=0.9");
  assert.equal(a.headers?.["signature-agent"], '"https://chatgpt.com"');
  assert.equal(b.ip, "203.0.113.4", "falls back to remote_ip");
  assert.equal(b.status, 404);
  assert.equal(b.referer, undefined);
  assert.ok(errors.some((e) => e.line === 3), "bad JSON line reported with its line number");
  assert.ok(!errors.some((e) => e.line === 2), "non-access lines are not errors");
});

test("hidden T2: caddy records flow through sessionize", () => {
  const { records } = parseLog(TEXT, "caddy" as never);
  const s = sessionize(records, defaultSite("hotel"));
  assert.equal(s.length, 2);
  assert.ok(s.some((x) => `${x.classification.botName ?? ""} ${x.classification.claimed ?? ""}`.includes("GPTBot")), "GPTBot UA recognised (verified or spoofed)");
});

test("hidden T2: CLI runs end to end with --format caddy", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "ft005-"));
  const f = path.join(dir, "caddy.log");
  writeFileSync(f, TEXT);
  const log = console.log, err = console.error;
  let out = "";
  console.log = (s: unknown) => { out += String(s); };
  console.error = () => {};
  try {
    const code = await runTrafficCli([f, "--format", "caddy", "--json"]);
    assert.equal(code, 0);
  } finally { console.log = log; console.error = err; }
  assert.equal(JSON.parse(out).meta.records, 2);
});
