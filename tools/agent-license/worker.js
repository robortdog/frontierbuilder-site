/*
 * Runs parser.js off the main thread so a folder of several hundred MB does
 * not freeze the page. Receives File objects from the page, reads them
 * locally and posts back progress and the summary. No network.
 */
/* global importScripts, AgentLicenseParser */
importScripts('parser.js?v=2');

var stats = null;

self.onmessage = async function (e) {
  var msg = e.data || {};
  try {
    if (msg.type === 'parse') {
      stats = AgentLicenseParser.createStats();
      var files = msg.files || []; // [{file: File, path: string}]
      var total = files.reduce(function (a, f) { return a + f.file.size; }, 0);
      var done = 0, last = 0;
      for (var i = 0; i < files.length; i++) {
        var f = files[i].file;
        await AgentLicenseParser.parseBlob(stats, f, files[i].path || f.name, function (n) {
          var now = Date.now();
          if (now - last > 100) {
            last = now;
            self.postMessage({ type: 'progress', bytes: done + n, total: total, file: i + 1, files: files.length });
          }
        });
        done += f.size;
      }
      self.postMessage({ type: 'progress', bytes: total, total: total, file: files.length, files: files.length });
      self.postMessage({ type: 'summary', summary: AgentLicenseParser.summarize(stats, msg.options) });
    } else if (msg.type === 'summarize' && stats) {
      self.postMessage({ type: 'summary', summary: AgentLicenseParser.summarize(stats, msg.options) });
    }
  } catch (err) {
    self.postMessage({ type: 'error', message: String(err && err.message || err) });
  }
};
