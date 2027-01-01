/* Frontier Builder usage beacon: counts /check/ lookups and data download clicks. No cookies, no storage.
 * Sends only a fixed event name and a fixed label, e.g. {"e":"download","f":"servers-csv"}. Never the
 * searched name or URL, the page URL or the referrer. What is counted: https://frontierbuilder.ai/privacy/#usage
 * Receiver: https://github.com/robortdog/frontierbuilder-mcp/blob/main/src/events.ts */
(function (root) {
  'use strict';

  var ENDPOINT = 'https://mcp.frontierbuilder.ai/event';
  var SOURCES = ['form', 'example', 'link'];
  var FILES = ['state-json', 'scan-stats-json', 'servers-csv', 'servers-json', 'servers-index-json', 'timeline-json', 'drift-json', 'scan-json', 'radar-json', 'deadlines-json'];
  var RAW = 'https://raw.githubusercontent.com/robortdog/frontierbuilder-mcp/drift-data/latest/';
  var MCP_DATA = 'https://mcp.frontierbuilder.ai/data/';

  /** Fixed file id for a data download link, or null if the link is not one of our data files. */
  function fileId(href) {
    var u;
    try { u = new URL(href, 'https://frontierbuilder.ai/'); } catch (e) { return null; }
    var full = u.origin + u.pathname;
    var site = u.origin === 'https://frontierbuilder.ai' || (typeof location === 'object' && u.origin === location.origin);
    if (full === MCP_DATA + 'servers.csv') return 'servers-csv';
    if (full === MCP_DATA + 'servers.json') return 'servers-json';
    if (full === RAW + 'servers.json') return 'servers-index-json';
    if (full === RAW + 'timeline.json') return 'timeline-json';
    if (full === RAW + 'drift.json') return 'drift-json';
    if (!site) return null;
    if (u.pathname === '/data/state.json') return 'state-json';
    if (u.pathname === '/data/scan-stats.json') return 'scan-stats-json';
    if (u.pathname === '/data/radar.json') return 'radar-json';
    if (u.pathname === '/data/deadlines.json') return 'deadlines-json';
    if (/^\/mcp\/servers\/[^/]+\/scan\.json$/.test(u.pathname)) return 'scan-json';
    return null;
  }

  /** The exact body sent for an event; null for anything outside the fixed labels. */
  function body(e, label) {
    if (e === 'check_search' && SOURCES.indexOf(label) >= 0) return JSON.stringify({ e: e, s: label });
    if (e === 'download' && FILES.indexOf(label) >= 0) return JSON.stringify({ e: e, f: label });
    return null;
  }

  function send(e, label) {
    var b = body(e, label);
    if (!b) return false;
    try {
      // text/plain string: a "simple" request, no preflight, no cookies read; the response is ignored.
      if (root.navigator && navigator.sendBeacon) return navigator.sendBeacon(ENDPOINT, b);
    } catch (err) { /* blocked (CSP, extension): not counted */ }
    return false;
  }

  var api = { FILES: FILES, SOURCES: SOURCES, fileId: fileId, body: body, send: send, ENDPOINT: ENDPOINT };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.FBBeacon = api;
  if (typeof document === 'undefined') return;

  // One listener for every page that loads this script: a click on a link to one of our data files.
  document.addEventListener('click', function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
    if (!a) return;
    var id = fileId(a.getAttribute('href'));
    if (id) send('download', id);
  }, true);
})(this);
