/* MCP Schema Drift Radar: client-side view of the daily drift data.
 * Live data: drift-data branch of github.com/robortdog/frontierbuilder-mcp (raw.githubusercontent.com, CORS *).
 * Falls back to the bundled week-1 file. Every string from the data is rendered as text (server names and
 * tool names come from third-party servers). */
(function () {
  'use strict';
  var BASE = 'https://raw.githubusercontent.com/robortdog/frontierbuilder-mcp/drift-data/latest/';
  var FALLBACK = 'fallback.json?v=1';
  var state = { meta: null, timeline: null, servers: [], live: false, filter: 'all', q: '' };

  function $(id) { return document.getElementById(id); }
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (k === 'text') e.textContent = attrs[k];
      else if (k === 'cls') e.className = attrs[k];
      else e.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c != null) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function fmt(n) { return (n == null ? '–' : Number(n).toLocaleString('en-US')); }
  function normUrl(u) {
    u = String(u || '').trim();
    if (!u) return '';
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    try {
      var x = new URL(u);
      return (x.protocol + '//' + x.host.toLowerCase() + x.pathname.replace(/\/+$/, '') + x.search).toLowerCase();
    } catch (e) { return u.toLowerCase().replace(/\/+$/, ''); }
  }
  function getJson(url, ms) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var t = ctl ? setTimeout(function () { ctl.abort(); }, ms) : null;
    return fetch(url, { cache: 'no-cache', signal: ctl ? ctl.signal : undefined }).then(function (r) {
      if (t) clearTimeout(t);
      if (!r.ok) throw new Error(url + ': HTTP ' + r.status);
      return r.json();
    });
  }

  function load() {
    Promise.all([getJson(BASE + 'meta.json', 8000), getJson(BASE + 'timeline.json', 10000), getJson(BASE + 'drift.json', 15000)])
      .then(function (r) {
        state.meta = r[0]; state.timeline = r[1];
        state.servers = (r[2].servers || []).map(function (s) { return { url: s.url, name: s.name, status: s.status }; });
        state.live = true;
        render();
      })
      .catch(function (err) {
        getJson(FALLBACK, 8000).then(function (f) {
          state.meta = f.meta; state.timeline = f.timeline; state.servers = f.servers; state.live = false;
          state.error = String(err && err.message || err);
          render();
        }).catch(function (e2) {
          $('md-status').className = 'radar-status error';
          $('md-status').textContent = 'Could not load drift data (' + e2.message + ').';
        });
      });
  }

  function sev(e) { return (e.breaking ? 8 : 0) + (e.newDestructive ? 4 : 0) + ((e.suspiciousNew || e.instructionNew) ? 4 : 0) + (e.newWrite ? 2 : 0) + (e.prevStatus ? 1 : 0); }
  function match(e) {
    var f = state.filter;
    if (f === 'breaking' && !e.breaking) return false;
    if (f === 'write' && !e.newWrite) return false;
    if (f === 'suspicious' && !(e.suspiciousNew || e.instructionNew)) return false;
    if (f === 'status' && !e.prevStatus && e.status === 'ok') return false;
    if (state.q) {
      var q = state.q.toLowerCase();
      if (String(e.url).toLowerCase().indexOf(q) < 0 && String(e.name || '').toLowerCase().indexOf(q) < 0) return false;
    }
    return true;
  }

  function render() {
    var m = state.meta, tl = state.timeline;
    var st = $('md-status');
    st.className = 'radar-status';
    st.textContent = (state.live ? 'Live data' : 'Bundled week-1 data (live data could not be loaded' + (state.error ? ': ' + state.error : '') + ')') +
      ' · latest run ' + m.run + ' vs ' + m.prev + ' · generated ' + String(m.generated || '').slice(0, 16).replace('T', ' ') + ' UTC';
    renderHeadline(m);
    renderRuns(tl.runs || []);
    renderEvents();
  }

  function renderHeadline(m) {
    var h = m.headline || {};
    var rows = [
      ['Servers tracked in this run', h.tracked],
      ['Answered tools/list', h.stillAnswer],
      ['Changed anything visible', h.changed],
      ['Breaking changes', fmt(h.breakingChanges) + ' on ' + fmt(h.breakingServers) + ' servers'],
      ['Tools added / removed', fmt(h.toolsAdded) + ' / ' + fmt(h.toolsRemoved)],
      ['New write/delete-type tools', fmt(h.newWriteTools) + ' (' + fmt(h.newDestructiveTools) + ' destructive-looking)'],
      ['Servers with new suspicious text', h.suspiciousNewServers],
      ['Servers with new instruction-like text', h.instructionNewServers],
      ['Unstable (tool list differed on a second call, left out of alerts)', h.unstableServers]
    ];
    var tb = $('md-headline');
    tb.textContent = '';
    rows.forEach(function (r) { tb.appendChild(el('tr', null, [el('td', { text: r[0] }), el('td', { text: typeof r[1] === 'string' ? r[1] : fmt(r[1]) })])); });
    $('md-headline-cap').textContent = 'Run ' + m.run + ' compared with ' + m.prev + ' (' + m.mode + ' diff).';
    var links = $('md-links');
    links.textContent = '';
    if (m.urls && m.urls.summary) links.appendChild(el('a', { href: m.urls.summary, text: 'Full report for this run' }));
    if (m.runUrl) { links.appendChild(document.createTextNode(' · ')); links.appendChild(el('a', { href: m.runUrl, text: 'Workflow run' })); }
  }

  function renderRuns(runs) {
    var tb = $('md-runs');
    tb.textContent = '';
    runs.slice().reverse().forEach(function (r) {
      var h = r.headline || {};
      tb.appendChild(el('tr', null, [
        el('td', null, [el('a', { href: 'https://github.com/robortdog/frontierbuilder-mcp/blob/drift-data/' + r.report, text: r.run })]),
        el('td', { text: r.prev }), el('td', { text: r.mode }),
        el('td', { text: fmt(h.stillAnswer) + ' / ' + fmt(h.tracked) }), el('td', { text: fmt(h.changed) }),
        el('td', { text: fmt(h.breakingChanges) }), el('td', { text: fmt(h.newWriteTools) }),
        el('td', { text: fmt((h.suspiciousNewServers || 0) + (h.instructionNewServers || 0)) })
      ]));
    });
  }

  function eventLine(e) {
    var bits = [];
    if (e.prevStatus) bits.push(el('span', { cls: 'pill md-st', text: e.prevStatus + ' → ' + e.status }));
    else if (e.status !== 'ok') bits.push(el('span', { cls: 'pill md-st', text: 'not answering: ' + e.status }));
    if (e.breaking) bits.push(el('span', { cls: 'pill md-br', text: e.breaking + ' breaking' }));
    if (e.added) bits.push(el('span', { cls: 'pill', text: '+' + e.added + ' tools' }));
    if (e.removed) bits.push(el('span', { cls: 'pill', text: '−' + e.removed + ' tools' }));
    if (e.edits) bits.push(el('span', { cls: 'pill', text: e.kinds && e.kinds.text_or_schema_edited ? 'text/schema edited' : e.edits + (e.edits === 1 ? ' edit' : ' edits') }));
    if (e.newWrite) bits.push(el('span', { cls: 'pill md-wr', text: e.newWrite + ' new write' + (e.newDestructive ? ' (' + e.newDestructive + ' destructive-looking)' : '') }));
    if (e.suspiciousNew || e.instructionNew) bits.push(el('span', { cls: 'pill md-su', text: (e.suspiciousNew + e.instructionNew) + ' new suspicious/instruction-like' }));
    if (e.unstable) bits.push(el('span', { cls: 'pill ex', text: 'unstable: differed on a second call' }));
    var ex = e.examples || {}, lines = [];
    function add(label, xs) { if (xs && xs.length) lines.push(el('li', null, [el('span', { cls: 'muted', text: label + ': ' }), el('code', { text: xs.join(', ') })])); }
    add('breaking', ex.breaking); add('added', ex.added); add('removed', ex.removed); add('new write', ex.newWrite); add('suspicious', ex.suspicious);
    return el('li', { cls: 'md-ev' }, [
      el('div', { cls: 'md-ev-head' }, [el('time', { cls: 'md-run', text: e.prev + ' → ' + e.run })].concat(bits)),
      lines.length ? el('ul', { cls: 'md-ex' }, lines) : null
    ]);
  }

  function renderEvents() {
    var evs = (state.timeline.events || []).filter(match);
    var by = {};
    evs.forEach(function (e) { var k = normUrl(e.url); (by[k] = by[k] || { url: e.url, name: e.name, evs: [] }).evs.push(e); });
    var groups = Object.keys(by).map(function (k) { return by[k]; });
    groups.forEach(function (g) { g.evs.sort(function (a, b) { return a.run < b.run ? 1 : -1; }); g.score = Math.max.apply(null, g.evs.map(sev)); g.last = g.evs[0].run; });
    groups.sort(function (a, b) { return a.last < b.last ? 1 : a.last > b.last ? -1 : b.score - a.score; });
    var list = $('md-list');
    list.textContent = '';
    $('md-count').textContent = groups.length + ' server' + (groups.length === 1 ? '' : 's') + ' with matching changes' + (groups.length > 200 ? ' (showing 200)' : '');
    groups.slice(0, 200).forEach(function (g) {
      list.appendChild(el('li', { cls: 'radar-item md-item' }, [
        el('div', null, [el('h3', { text: g.name || g.url }), el('p', { cls: 'md-url' }, [el('code', { text: g.url })])]),
        el('ul', { cls: 'md-evs' }, g.evs.map(eventLine))
      ]));
    });
    if (!groups.length) list.appendChild(el('li', { cls: 'muted', text: 'No changes match this filter.' }));
  }

  function lookup() {
    var raw = $('md-lookup').value, k = normUrl(raw), out = $('md-lookup-out');
    out.textContent = '';
    if (!k) return;
    var s = null;
    state.servers.forEach(function (x) { if (normUrl(x.url) === k) s = x; });
    var evs = (state.timeline.events || []).filter(function (e) { return normUrl(e.url) === k; }).sort(function (a, b) { return a.run < b.run ? 1 : -1; });
    if (!s && !evs.length) {
      out.appendChild(el('p', { text: 'Not in the tracked cohort. The radar follows the 589 servers that answered tools/list without auth in the 2026-12-19 registry sample, so most MCP servers are not tracked yet.' }));
      return;
    }
    out.appendChild(el('p', null, [el('b', { text: (s && s.name) || evs[0].name }), ' ', el('code', { text: (s && s.url) || evs[0].url })]));
    out.appendChild(el('p', { text: 'Status in the latest run: ' + (s ? s.status : 'not in the latest report') + '. ' + (evs.length ? evs.length + ' change event' + (evs.length === 1 ? '' : 's') + ' recorded:' : 'No changes recorded since tracking started.') }));
    if (evs.length) out.appendChild(el('ul', { cls: 'md-evs' }, evs.map(eventLine)));
  }

  function init() {
    var chips = document.querySelectorAll('#md-chips .chip');
    Array.prototype.forEach.call(chips, function (c) {
      c.addEventListener('click', function () {
        Array.prototype.forEach.call(chips, function (o) { o.setAttribute('aria-pressed', o === c ? 'true' : 'false'); });
        state.filter = c.getAttribute('data-f');
        if (state.timeline) renderEvents();
      });
    });
    $('md-search').addEventListener('input', function () { state.q = this.value.trim(); if (state.timeline) renderEvents(); });
    $('md-lookup-form').addEventListener('submit', function (ev) { ev.preventDefault(); if (state.timeline) lookup(); });
    var u = new URLSearchParams(location.search).get('url');
    if (u) $('md-lookup').value = u;
    load();
    var iv = setInterval(function () { if (state.timeline) { clearInterval(iv); if (u) lookup(); } }, 200);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
