import "./no-network.js";
import test from "node:test";
import assert from "node:assert/strict";
import * as cli from "../src/cli.js";

const parse = (cli as unknown as { parseTrafficArgs: (a: string[]) => Record<string, unknown> }).parseTrafficArgs;

test("hidden T3: parseTrafficArgs is exported and parses valid input", () => {
  assert.equal(typeof parse, "function");
  const a = parse(["a.log"]);
  assert.equal(a.file, "a.log");
  assert.equal(a.format, "nginx");
  const b = parse(["a.log", "--format", "vercel", "--json", "--window", "60"]);
  assert.equal(b.format, "vercel");
});

test("hidden T3: bad input throws a clear Error", () => {
  assert.throws(() => parse(["a.log", "--format", "bogus"]), (e: Error) => /--format|bogus/.test(e.message) && /cloudflare-json/.test(e.message));
  assert.throws(() => parse(["a.log", "--out"]), /--out/);
  assert.throws(() => parse(["a.log", "--out", "--json"]), /--out/);
  assert.throws(() => parse(["a.log", "--window", "abc"]), /--window/);
  assert.throws(() => parse(["a.log", "--window", "-5"]), /--window/);
  assert.throws(() => parse(["a.log", "--type", "spa"]), /--type/);
});

test("hidden T3: runTrafficCli returns 2 on bad args and keeps help behaviour", async () => {
  const log = console.log, err = console.error;
  console.log = () => {}; console.error = () => {};
  try {
    assert.equal(await cli.runTrafficCli(["missing-file.log", "--format", "bogus"]), 2);
    assert.equal(await cli.runTrafficCli(["missing-file.log", "--window", "abc"]), 2);
    assert.equal(await cli.runTrafficCli([]), 2);
    assert.equal(await cli.runTrafficCli(["--help"]), 0);
  } finally { console.log = log; console.error = err; }
});
