// Validates server-cards/*.json against the MCP Server Card schema (SEP-2127)
// and checks that .well-known/ai-catalog.json points at every card.
// Usage: node scripts/validate-server-card.mjs <schema.json> [card.json ...]
// Needs ajv@8 and ajv-formats@3 (CI installs them with --no-save).
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { readFileSync, readdirSync } from 'node:fs';

const [schemaPath, ...args] = process.argv.slice(2);
if (!schemaPath) { console.error('usage: validate-server-card.mjs <schema.json> [card.json ...]'); process.exit(2); }
const cards = args.length ? args : readdirSync('server-cards').filter((f) => f.endsWith('.json')).map((f) => `server-cards/${f}`);

const ajv = new Ajv2020({ allErrors: true, strict: false });
(addFormats.default || addFormats)(ajv);
ajv.addSchema(JSON.parse(readFileSync(schemaPath, 'utf-8')), 'schema.json');
const validate = ajv.getSchema('schema.json#/$defs/ServerCard');

let failed = 0;
for (const file of cards) {
  const ok = validate(JSON.parse(readFileSync(file, 'utf-8')));
  console.log(`${ok ? 'VALID' : 'INVALID'} ${file}`);
  if (!ok) { failed++; console.log(JSON.stringify(validate.errors, null, 2)); }
}

const catalog = JSON.parse(readFileSync('.well-known/ai-catalog.json', 'utf-8'));
const urls = new Set((catalog.entries || []).filter((e) => e.type === 'application/mcp-server-card+json').map((e) => e.url));
for (const file of cards) {
  const url = `https://frontierbuilder.ai/${file}`;
  if (!urls.has(url)) { failed++; console.log(`MISSING from .well-known/ai-catalog.json: ${url}`); }
}
if (typeof catalog.specVersion !== 'string' || !Array.isArray(catalog.entries)) { failed++; console.log('INVALID .well-known/ai-catalog.json: needs specVersion and entries'); }
else console.log(`OK .well-known/ai-catalog.json (specVersion ${catalog.specVersion}, ${catalog.entries.length} entr${catalog.entries.length === 1 ? 'y' : 'ies'})`);

process.exit(failed ? 1 : 0);
