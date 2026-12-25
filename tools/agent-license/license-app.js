/*
 * 2026 Agent Driver's License: page logic. Collects .jsonl files from a
 * folder pick or a drag-and-drop, hands them to worker.js (or parses on the
 * main thread if workers are unavailable), then draws the card with card.js.
 * The only network requests this page makes are for its own files and, if you
 * click "Try with sample data", the synthetic sample logs in ./sample/.
 */
/* global AgentLicenseParser, AgentLicenseCard */
(function () {
  'use strict';

  var YEAR = 2026;
  var $ = function (id) { return document.getElementById(id); };
  var drop = $('al-drop'), folder = $('al-folder'), filesInput = $('al-files'), sampleBtn = $('al-sample');
  var yearBox = $('al-year'), phrasesBox = $('al-phrases');
  var progress = $('al-progress'), bar = $('al-bar'), status = $('al-status');
  var result = $('al-result'), canvas = $('al-canvas'), statsEl = $('al-stats'), dl = $('al-download');

  var worker = null;
  var mainStats = null;       // used when there is no worker
  var lastSummary = null;
  var isSample = false;
  var busy = false;

  function options() {
    return { year: yearBox.checked ? YEAR : null, includePhrases: phrasesBox.checked };
  }

  function mb(n) { return (n / 1048576).toFixed(n > 10485760 ? 0 : 1) + ' MB'; }

  function setStatus(text, isError) {
    progress.hidden = false;
    status.textContent = text;
    status.classList.toggle('al-error', !!isError);
  }

  function getWorker() {
    if (worker !== null) return worker;
    try { worker = new Worker('worker.js?v=2'); } catch (e) { worker = false; }
    if (worker) {
      worker.onmessage = function (e) {
        var m = e.data;
        if (m.type === 'progress') onProgress(m.bytes, m.total, m.file, m.files);
        else if (m.type === 'summary') onSummary(m.summary);
        else if (m.type === 'error') { busy = false; setStatus('Could not read the logs: ' + m.message, true); }
      };
      worker.onerror = function () {
        // e.g. opened from file:// where workers are blocked: fall back
        worker.terminate(); worker = false;
        if (pending) { var p = pending; pending = null; parseOnMain(p); }
      };
    }
    return worker;
  }

  var pending = null;

  function onProgress(bytes, total, file, files) {
    bar.max = total || 1; bar.value = bytes;
    setStatus('Reading file ' + file + ' of ' + files + ' · ' + mb(bytes) + ' of ' + mb(total));
  }

  async function parseOnMain(list) {
    mainStats = AgentLicenseParser.createStats();
    var total = list.reduce(function (a, f) { return a + f.file.size; }, 0), done = 0;
    for (var i = 0; i < list.length; i++) {
      await AgentLicenseParser.parseBlob(mainStats, list[i].file, list[i].path, function (n) { onProgress(done + n, total, i + 1, list.length); });
      done += list[i].file.size;
      await new Promise(function (r) { setTimeout(r, 0); }); // let the page breathe
    }
    onProgress(total, total, list.length, list.length);
    onSummary(AgentLicenseParser.summarize(mainStats, options()));
  }

  function run(list, sample) {
    if (busy) return;
    list = list.filter(function (f) { return /\.jsonl$/i.test(f.path || f.file.name); });
    if (!list.length) {
      setStatus('No .jsonl files found there. Pick ~/.claude/projects or ~/.codex/sessions.', true);
      return;
    }
    busy = true; isSample = !!sample;
    result.hidden = true;
    bar.value = 0;
    setStatus('Found ' + list.length + ' log files. Reading…');
    var w = getWorker();
    if (w) { pending = list; w.postMessage({ type: 'parse', files: list, options: options() }); }
    else parseOnMain(list);
  }

  function resummarize() {
    if (busy || !lastSummary) return;
    if (worker) worker.postMessage({ type: 'summarize', options: options() });
    else if (mainStats) onSummary(AgentLicenseParser.summarize(mainStats, options()));
  }

  // ---------------------------------------------------------------------------
  // Output
  // ---------------------------------------------------------------------------

  function today() {
    var d = new Date(), m = d.getMonth() + 1, dd = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (dd < 10 ? '0' : '') + dd;
  }

  function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }

  function row(label, value) {
    var dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = label; dd.textContent = value;
    statsEl.appendChild(dt); statsEl.appendChild(dd);
  }

  function onSummary(s) {
    busy = false; pending = null;
    lastSummary = s;
    var found = s.files.claude + s.files.codex;
    setStatus('Read ' + fmt(found) + ' session log' + (found === 1 ? '' : 's') +
      ' (' + fmt(s.files.claude) + ' Claude Code, ' + fmt(s.files.codex) + ' Codex' +
      (s.files.unknown ? ', ' + fmt(s.files.unknown) + ' other .jsonl skipped' : '') + ').' +
      (isSample ? ' This is synthetic sample data.' : ''));
    if (!s.messages.total) {
      setStatus(status.textContent + (s.year ? ' No activity found in ' + s.year + '. Untick “Only count activity in 2026” to see all time.' : ' No sessions found in these files.'), true);
      result.hidden = true;
      return;
    }
    AgentLicenseCard.draw(canvas, s, { sample: isSample, issued: today() });

    statsEl.textContent = '';
    var C = AgentLicenseCard, t = s.tokens;
    row('Period', (s.year ? s.year + ' only' : 'all time') + ' · ' + s.firstDay + ' → ' + s.lastDay);
    row('Sessions', fmt(s.sessions));
    row('Active days', fmt(s.activeDays));
    row('Messages', fmt(s.messages.total) + ' (' + fmt(s.messages.prompts) + ' prompts, ' + fmt(s.messages.replies) + ' replies)');
    row('Tokens', fmt(t.total) + (t.estimated ? ' (of which ' + fmt(t.estimated) + ' estimated)' : ' (all from usage fields)'));
    row('  breakdown', 'input ' + fmt(t.input) + ' · output ' + fmt(t.output) + ' · cache read ' + fmt(t.cacheRead) + ' · cache write ' + fmt(t.cacheWrite));
    row('Peak hour', s.peakHour ? C.hourLabel(s.peakHour.hour) + ' (' + fmt(s.peakHour.count) + ' prompts)' : '—');
    row('Longest session', s.longestSession ? C.duration(s.longestSession.ms) + ' active (' + (s.longestSession.source === 'codex' ? 'Codex' : 'Claude Code') + ')' : '—');
    row('Most-used tools', s.topTools.length ? s.topTools.map(function (x) { return x.name + ' ' + fmt(x.count); }).join(' · ') : '—');
    row('Models', s.models.length ? s.models.map(function (x) { return x.name + ' ' + fmt(x.count); }).join(' · ') : '—');
    if (s.phrases) row('Repeated prompts', s.phrases.length ? s.phrases.map(function (x) { return '“' + x.text + '” ×' + x.count; }).join(' · ') : 'none sent twice or more');
    if (s.badLines) row('Unreadable lines', fmt(s.badLines) + ' (skipped)');
    result.hidden = false;
  }

  dl.addEventListener('click', function () {
    var name = 'agent-license-' + (lastSummary && lastSummary.year ? lastSummary.year : 'all-time') + (isSample ? '-sample' : '') + '.png';
    canvas.toBlob(function (blob) {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    }, 'image/png');
  });

  yearBox.addEventListener('change', resummarize);
  phrasesBox.addEventListener('change', resummarize);

  // ---------------------------------------------------------------------------
  // Input: folder picker, file picker, drag and drop, sample
  // ---------------------------------------------------------------------------

  function fromInput(input) {
    return Array.prototype.map.call(input.files, function (f) {
      return { file: f, path: f.webkitRelativePath || f.name };
    });
  }
  folder.addEventListener('change', function () { run(fromInput(folder)); folder.value = ''; });
  filesInput.addEventListener('change', function () { run(fromInput(filesInput)); filesInput.value = ''; });

  function readAllEntries(reader) {
    // readEntries returns batches (100 at a time in Chrome); call until empty
    return new Promise(function (resolve, reject) {
      var all = [];
      (function next() {
        reader.readEntries(function (batch) {
          if (!batch.length) resolve(all);
          else { all = all.concat(Array.prototype.slice.call(batch)); next(); }
        }, reject);
      })();
    });
  }

  async function walk(entry, out) {
    if (entry.isFile) {
      if (!/\.jsonl$/i.test(entry.name)) return;
      var file = await new Promise(function (res, rej) { entry.file(res, rej); });
      out.push({ file: file, path: entry.fullPath || file.name });
      if (out.length % 200 === 0) setStatus('Finding log files… ' + out.length);
    } else if (entry.isDirectory) {
      var children = await readAllEntries(entry.createReader());
      for (var i = 0; i < children.length; i++) await walk(children[i], out);
    }
  }

  ['dragenter', 'dragover'].forEach(function (ev) {
    drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('is-over'); });
  });
  ['dragleave', 'dragend'].forEach(function (ev) {
    drop.addEventListener(ev, function () { drop.classList.remove('is-over'); });
  });
  // keep a stray drop elsewhere from navigating away to the file
  window.addEventListener('dragover', function (e) { e.preventDefault(); });
  window.addEventListener('drop', function (e) { e.preventDefault(); });

  drop.addEventListener('drop', async function (e) {
    e.preventDefault();
    drop.classList.remove('is-over');
    if (busy) return;
    var items = e.dataTransfer && e.dataTransfer.items;
    var out = [];
    try {
      if (items && items.length && items[0].webkitGetAsEntry) {
        var entries = [];
        for (var i = 0; i < items.length; i++) { var en = items[i].webkitGetAsEntry(); if (en) entries.push(en); }
        setStatus('Finding log files…');
        for (var j = 0; j < entries.length; j++) await walk(entries[j], out);
      } else {
        out = Array.prototype.map.call(e.dataTransfer.files, function (f) { return { file: f, path: f.name }; });
      }
    } catch (err) {
      setStatus('Could not open that folder: ' + (err && err.message || err) + '. Try the folder picker instead.', true);
      return;
    }
    run(out);
  });

  sampleBtn.addEventListener('click', async function () {
    if (busy) return;
    try {
      setStatus('Loading synthetic sample logs…');
      var names = await (await fetch('sample/index.json')).json();
      var list = [];
      for (var i = 0; i < names.length; i++) {
        var blob = await (await fetch('sample/' + names[i])).blob();
        list.push({ file: new File([blob], names[i]), path: 'sample/' + names[i] });
      }
      run(list, true);
    } catch (err) {
      setStatus('Could not load the sample: ' + (err && err.message || err), true);
    }
  });
})();
