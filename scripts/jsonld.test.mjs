// node --test scripts/jsonld.test.mjs
// Validates the schema.org JSON-LD we ship: every block on the committed pages parses, and every Dataset on /state/,
// /downloads/ and the server pages meets Google's Dataset requirements plus ours (name, description, CC BY 4.0
// licence, creator Frontier Builder, dateModified, download links). No network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { datasetProblems } from "./build-mcp-servers.mjs";

const blocks = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const datasetsIn = (ld) => (ld["@type"] === "Dataset" ? [ld] : ld["@type"] === "DataCatalog" ? ld.dataset : ld.mainEntity?.["@type"] === "Dataset" ? [ld.mainEntity] : []);
const serverPages = () => readdirSync("mcp/servers", { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join("mcp/servers", d.name, "scan.json")))
  .map((d) => join("mcp/servers", d.name, "index.html"));

function check(file) {
  const html = readFileSync(file, "utf8");
  const lds = blocks(html);
  assert.ok(lds.length, `${file}: no JSON-LD`);
  const sets = lds.flatMap(datasetsIn);
  assert.ok(sets.length, `${file}: no Dataset`);
  for (const d of sets) {
    assert.deepEqual(datasetProblems(d, { strict: true }), [], `${file}: ${d.name}`);
    for (const x of [d.distribution].flat()) assert.match(x.contentUrl, /^https:\/\//);
    assert.ok(!/"(review|aggregateRating|ratingValue|score)":/i.test(JSON.stringify(d)), `${file}: facts only`);
  }
  return sets;
}

test("/state/: WebPage whose main entity is a valid Dataset with state.json as a download", () => {
  const [d] = check("state/index.html");
  assert.equal(d.name, "State of remote MCP servers");
  assert.equal(d.license, "https://creativecommons.org/licenses/by/4.0/");
  assert.equal(d.creator.name, "Frontier Builder");
  assert.ok([d.distribution].flat().some((x) => x.contentUrl === "https://frontierbuilder.ai/data/state.json"));
  const st = JSON.parse(readFileSync("data/state.json", "utf8"));
  assert.equal(d.dateModified, st.latestScan);
});

test("/downloads/: DataCatalog of valid Datasets, each with downloads", () => {
  const sets = check("downloads/index.html");
  assert.equal(sets.length, 3);
  assert.ok(sets.some((d) => [d.distribution].flat().some((x) => x.encodingFormat === "text/csv")));
});

test("server pages and the server index: valid Dataset with a download (scan.json / servers.json)", () => {
  const pages = serverPages();
  assert.ok(pages.length > 0);
  for (const f of pages) {
    const [d] = check(f);
    assert.ok([d.distribution].flat().some((x) => x.contentUrl.endsWith("/scan.json")), f);
  }
  check("mcp/servers/index.html");
});

test("every JSON-LD block on every committed page parses", () => {
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    if (d.isDirectory()) return [".git", "node_modules", ".github"].includes(d.name) ? [] : walk(join(dir, d.name));
    return d.name.endsWith(".html") ? [join(dir, d.name)] : [];
  });
  let n = 0;
  for (const f of walk(".")) n += blocks(readFileSync(f, "utf8")).length;
  assert.ok(n > 1000);
});

test("strict mode flags a Dataset without creator, dateModified, download or CC BY 4.0", () => {
  const p = datasetProblems({ "@type": "Dataset", name: "x", description: "d".repeat(60), license: "https://example.com/l" }, { strict: true });
  assert.deepEqual(p, ["creator is not Frontier Builder", "dateModified missing", "distribution missing", "license is not CC BY 4.0"]);
});
