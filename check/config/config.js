// /check/config/: paste an MCP config, see our scan facts per server. The config is parsed in this page
// (check/mcp-config.js); nothing of it is uploaded. The only values sent are the cleaned remote URLs, one
// GET https://mcp.frontierbuilder.ai/check?server=<cleaned URL> each, without cookies or referrer.
// The same code runs the home page box (form#home-check) when what was pasted there is a config; a name or
// URL typed there goes to /check/ instead (check/check.js). Nothing is passed between pages.
(function () {
  'use strict';
  var C = window.FBMcpConfig;
  if (!C) return;

  var API = 'https://mcp.frontierbuilder.ai/check';
  var AUTH_TEXT = { none: 'none (answered without credentials)', api_key: 'API key', oauth: 'OAuth', unknown: 'unknown' };
  var STATUS = {
    ok: { text: 'answered tools/list', label: null },
    auth_required: { text: 'credentials required', label: null },
    payment_required: { text: 'payment required (HTTP 402 with a payment offer)', label: 'Payment required' },
    unreachable: { text: 'unreachable (DNS, timeout or connection error)', label: 'Down in latest scan' },
    error: { text: 'error (HTTP or protocol error)', label: 'Down in latest scan' }
  };
  var ERRORS = {
    empty: 'Paste the contents of your MCP config file, or choose the file.',
    'too-big': 'That is larger than 512 KB. Paste only the MCP config file.',
    'bad-json': 'That is not valid JSON (comments and trailing commas are fine).',
    'no-servers-key': 'No "mcpServers", "servers" or "mcp.servers" object found. Paste a claude_desktop_config.json, .mcp.json or mcp.json.',
    'no-servers': 'The config lists no servers.'
  };
  var PKG_KIND = { npm: 'npm package', pypi: 'PyPI package', docker: 'container image' };

  var isTest = location.hostname !== 'frontierbuilder.ai';
  var $ = function (id) { return document.getElementById(id); };

  /** A pasted config starts with { (JSON) or a comment (JSONC); a server name or URL never does. */
  function looksLikeConfig(v) { return /^\s*(\{|\/\/|\/\*)/.test(String(v || '')); }

  // o: form, text, preview, status, out, optional file and sample; gate(value) = handle this value here.
  function mount(o) {
  var form = o.form, text = o.text, file = o.file, sample = o.sample, preview = o.preview, status = o.status, out = o.out;
  var gate = o.gate || function () { return true; };
  var button = form.querySelector('button[type="submit"]');
  var idleLabel = button.textContent;
  var seq = 0;
  var parsed = null;

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (k === 'text') n.textContent = attrs[k];
      else if (k === 'class') n.className = attrs[k];
      else n.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c != null) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  var code = function (t) { return el('code', { text: t }); };
  function codeList(names, max) {
    max = max || 20;
    var f = document.createDocumentFragment();
    names.slice(0, max).forEach(function (n, i) { if (i) f.appendChild(document.createTextNode(', ')); f.appendChild(code(n)); });
    if (names.length > max) f.appendChild(document.createTextNode(', +' + (names.length - max) + ' more'));
    return f;
  }
  var plural = function (n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); };
  function row(label, value) { return el('tr', null, [el('th', { scope: 'row', text: label }), el('td', null, [value])]); }
  var txt = function (s) { return document.createTextNode(s); };

  // Local step: parse and show exactly what would be sent. Runs on every edit; sends nothing.
  function showPreview() {
    if (!gate(text.value)) {
      parsed = null;
      preview.replaceChildren();
      out.replaceChildren();
      status.textContent = '';
      button.disabled = false;
      button.textContent = idleLabel;
      return;
    }
    parsed = C.parseConfig(text.value);
    preview.replaceChildren();
    out.replaceChildren();
    status.textContent = '';
    if (parsed.error) {
      button.disabled = true;
      button.textContent = 'Check servers';
      if (text.value.trim()) preview.appendChild(el('p', { class: 'check-note', text: ERRORS[parsed.error] + (parsed.detail ? ' (' + parsed.detail + ')' : '') }));
      return;
    }
    var remote = parsed.servers.filter(function (s) { return s.type === 'remote'; });
    var local = parsed.servers.length - remote.length;
    var head = 'Found ' + plural(parsed.servers.length, 'server') + ' (' + remote.length + ' remote, ' + local + ' local or other)' + (parsed.format ? ' under ' + parsed.format : '') + '.' + (parsed.truncated ? ' Only the first ' + C.MAX_SERVERS + ' are read.' : '');
    var kids = [el('p', { text: head })];
    if (parsed.send.length) {
      kids.push(el('p', { class: 'cfg-send-h', text: 'Pressing Check sends only these ' + plural(parsed.send.length, 'value') + ', one request each:' }));
      kids.push(el('ul', { class: 'cfg-send' }, parsed.send.map(function (u) { return el('li', null, [code(u)]); })));
    } else {
      kids.push(el('p', { class: 'cfg-send-h', text: 'No remote servers: nothing will be sent. Local servers are listed below as not scanned.' }));
    }
    preview.appendChild(el('div', { class: 'cfg-preview-box' }, kids));
    button.disabled = false;
    button.textContent = parsed.send.length ? 'Check ' + plural(parsed.send.length, 'server') : 'Show servers';
  }

  async function lookup(url) {
    var headers = { accept: 'application/json' };
    if (isTest) headers['x-fb-test'] = '1';
    var res = await fetch(API + '?server=' + encodeURIComponent(url), { headers: headers, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  }

  // Link a server page only when it exists (server pages cover part of the tracked servers).
  async function pagePath(pageUrl) {
    if (!pageUrl) return null;
    var p;
    try { p = new URL(pageUrl); } catch (e) { return null; }
    if (p.origin !== 'https://frontierbuilder.ai' || !/^\/mcp\/servers\/[a-z0-9-]+\/$/.test(p.pathname)) return null;
    try { var r = await fetch(p.pathname, { method: 'HEAD', credentials: 'omit' }); return r.ok ? p.pathname : null; } catch (e) { return null; }
  }

  function recentNode(s) {
    var r = s.recent_changes;
    if (!r) return txt(s.tracking === 'once' ? 'not available (scanned once, not re-scanned daily)' : 'not available yet (fewer than two successful scans)');
    if (!r.added.length && !r.removed.length && !r.version_changed) return txt(r.from + ' → ' + r.to + ': no tools added or removed, server version unchanged');
    var f = document.createDocumentFragment();
    f.appendChild(txt(r.from + ' → ' + r.to + ': '));
    var parts = [];
    if (r.added.length) parts.push([plural(r.added.length, 'tool') + ' added: ', codeList(r.added)]);
    if (r.removed.length) parts.push([plural(r.removed.length, 'tool') + ' removed: ', codeList(r.removed)]);
    if (r.version_changed) parts.push(['server version ', code(r.version_from || 'none'), ' → ', code(r.version_to || 'none')]);
    parts.forEach(function (p, i) { if (i) f.appendChild(txt('; ')); p.forEach(function (x) { f.appendChild(typeof x === 'string' ? txt(x) : x); }); });
    if (s.last_tool_change) f.appendChild(txt('. Last tool change recorded: ' + s.last_tool_change));
    return f;
  }

  // Status labels only (down, payment required); every other fact is in the table, unranked.
  function labels(s) {
    var l = [];
    var st = STATUS[s.last_status];
    if (st && st.label) l.push(st.label);
    return l.length ? el('p', { class: 'cfg-labels' }, l.map(function (x) { return el('span', { class: 'cfg-label', text: x }); })) : null;
  }

  function card(title, sub, kids) {
    return el('section', { class: 'check-result cfg-card' }, [el('h3', null, [title]), sub].concat(kids));
  }

  function renderRemote(srv, sc, page) {
    var sent = row('Sent', code(srv.url));
    var removed = srv.removed.length ? el('p', { class: 'check-note', text: 'Removed in your browser before sending: ' + srv.removed.join(', ') + '.' }) : null;
    var viaNote = srv.via === 'mcp-remote' ? el('p', { class: 'check-note', text: 'Read from the mcp-remote arguments of this local entry.' }) : null;
    if (!sc.found || !sc.server) {
      return card(srv.name, el('p', { class: 'cfg-labels' }, [el('span', { class: 'cfg-label cfg-label-muted', text: 'Not tracked' })]), [
        el('div', { class: 'md-scroll' }, [el('table', null, [el('tbody', null, [sent, row('Our data', txt('No server matching this URL in our latest scan. No facts either way.'))])])]),
        removed, viaNote
      ]);
    }
    var s = sc.server;
    var st = STATUS[s.last_status];
    var hasTools = s.tool_count !== null && s.tool_count !== undefined;
    var rows = [
      sent,
      row('Matched', sc.match_confidence !== null && sc.match_confidence < 1
        ? el('span', null, ['closest match ', code(s.registry_id || s.name), ' (' + Math.round(sc.match_confidence * 100) + '%)'])
        : el('span', null, [code(s.registry_id || s.name), s.tracking === 'daily' ? ', re-scanned daily' : ', scanned once'])),
      row('Last scan', txt(s.last_scanned + ': ' + (st ? st.text : s.last_status))),
      row('Last answered', txt(s.last_ok ? s.last_ok + ' (last scan where tools/list answered)' : 'never: tools/list has not answered our scanner')),
      row('Auth seen', txt(AUTH_TEXT[s.auth_seen] || s.auth_seen))
    ];
    if (hasTools) {
      var w = el('span');
      w.appendChild(txt(s.write_tools.length ? s.write_tools.length + ' of ' + s.tool_count + ': ' : '0 of ' + s.tool_count));
      if (s.write_tools.length) w.appendChild(codeList(s.write_tools));
      if (s.destructive_tools && s.destructive_tools.length) { w.appendChild(txt('. Delete/destructive-type among them: ')); w.appendChild(codeList(s.destructive_tools)); }
      rows.push(row('Write/delete-type tools', w));
    } else {
      rows.push(row('Write/delete-type tools', txt('not seen (no tool list from our scanner)')));
    }
    rows.push(row('Recent tool changes', recentNode(s)));
    var link = page
      ? el('p', null, [el('a', { class: 'btn btn-primary btn-sm', href: page, text: 'Server page →' })])
      : el('p', { class: 'check-note' }, ['No server page for this one yet; ', el('a', { href: '/check/?q=' + encodeURIComponent(srv.url), text: 'open it in /check/' }), '.']);
    return card(srv.name, labels(s), [el('div', { class: 'md-scroll' }, [el('table', null, [el('tbody', null, rows)])]), removed, viaNote, link]);
  }

  function renderLocal(srv) {
    var what = srv.package
      ? el('span', null, [PKG_KIND[srv.package.kind] + ' ', code(srv.package.name)])
      : el('span', null, ['runs ', code(srv.command), ' (no package name found)']);
    return card(srv.name, el('p', { class: 'cfg-labels' }, [el('span', { class: 'cfg-label cfg-label-muted', text: 'Local (stdio): not scanned' })]), [
      el('div', { class: 'md-scroll' }, [el('table', null, [el('tbody', null, [
        row('Runs', what),
        row('Sent', txt('nothing')),
        row('Our data', txt('We scan remote MCP servers only; local servers run on your machine and are not scanned.'))
      ])])])
    ]);
  }

  function renderUnknown(srv) {
    return card(srv.name, el('p', { class: 'cfg-labels' }, [el('span', { class: 'cfg-label cfg-label-muted', text: 'Not read' })]), [
      el('p', { class: 'check-note', text: 'No http(s) url and no command in this entry, so there is nothing to look up. Nothing was sent.' })
    ]);
  }

  function renderError(srv, msg) {
    return card(srv.name, null, [
      el('div', { class: 'md-scroll' }, [el('table', null, [el('tbody', null, [row('Sent', code(srv.url)), row('Lookup', txt('failed (' + msg + '); try again later'))])])])
    ]);
  }

  async function run() {
    if (!parsed || parsed.error) { showPreview(); return; }
    var my = ++seq;
    var p = parsed;
    button.disabled = true;
    out.setAttribute('aria-busy', 'true');
    out.replaceChildren();
    var slots = p.servers.map(function (srv) {
      var slot = el('div');
      if (srv.type === 'local') slot.appendChild(renderLocal(srv));
      else if (srv.type === 'unknown') slot.appendChild(renderUnknown(srv));
      else slot.appendChild(card(srv.name, null, [el('p', { class: 'check-note' }, ['Checking ', code(srv.url), '…'])]));
      out.appendChild(slot);
      return slot;
    });
    status.textContent = p.send.length ? 'Sending ' + plural(p.send.length, 'cleaned URL') + ' to mcp.frontierbuilder.ai/check…' : 'No remote servers; nothing sent.';
    // One request per distinct URL, at most 4 at a time.
    var cache = {};
    var queue = p.send.slice();
    var dataDate = null;
    async function worker() {
      while (queue.length) {
        var u = queue.shift();
        try { var sc = await lookup(u); cache[u] = { sc: sc, page: sc.found && sc.server ? await pagePath(sc.server.page_url) : null }; if (sc.data_date) dataDate = sc.data_date; }
        catch (e) { cache[u] = { error: e && e.message ? e.message : 'network error' }; }
        if (my !== seq) return;
        p.servers.forEach(function (srv, i) {
          if (srv.type !== 'remote' || srv.url !== u) return;
          var r = cache[u];
          slots[i].replaceChildren(r.error ? renderError(srv, r.error) : renderRemote(srv, r.sc, r.page));
        });
      }
    }
    var workers = [];
    for (var i = 0; i < Math.min(4, p.send.length); i++) workers.push(worker());
    await Promise.all(workers);
    if (my !== seq) return;
    out.setAttribute('aria-busy', 'false');
    button.disabled = false;
    var failed = p.send.filter(function (u) { return cache[u] && cache[u].error; }).length;
    status.textContent = (p.send.length ? 'Sent only ' + plural(p.send.length, 'cleaned URL') + '.' + (failed ? ' ' + failed + ' lookup(s) failed.' : '') : 'Nothing sent.') +
      ' Source: Frontier Builder daily scan of the official MCP Registry' + (dataDate ? ' (' + dataDate + ')' : '') + '. Facts only, no scores.';
  }

  var timer = null;
  text.addEventListener('input', function () { seq++; clearTimeout(timer); timer = setTimeout(showPreview, 150); });
  form.addEventListener('submit', function (ev) {
    if (!gate(text.value)) return; // not a config: the form's other handler takes it
    ev.preventDefault(); clearTimeout(timer); if (!parsed) showPreview(); run();
  });
  if (file) file.addEventListener('change', function () {
    var f = file.files && file.files[0];
    if (!f) return;
    if (f.size > 512 * 1024) { status.textContent = ERRORS['too-big']; return; }
    // FileReader reads the file inside this page; it is not uploaded.
    var r = new FileReader();
    r.onload = function () { text.value = String(r.result || ''); seq++; showPreview(); };
    r.readAsText(f);
    file.value = '';
  });
  if (sample) sample.addEventListener('click', function () {
    text.value = JSON.stringify({
      mcpServers: {
        linear: { type: 'http', url: 'https://mcp.linear.app/mcp' },
        github: { type: 'http', url: 'https://api.githubcopilot.com/mcp/', headers: { Authorization: 'Bearer ${GITHUB_TOKEN}' } },
        'remote-via-bridge': { command: 'npx', args: ['-y', 'mcp-remote', 'https://mcp.example.com/sse?token=not-sent'] },
        filesystem: { command: 'npx', args: ['-y', '@modelcontextprotocol/server-filesystem', '/Users/me/projects'] },
        git: { command: 'uvx', args: ['mcp-server-git'], env: { GIT_TOKEN: 'not-read' } }
      }
    }, null, 2);
    seq++;
    showPreview();
    text.focus();
  });
  showPreview();
  return { run: run };
  }

  if ($('cfg-form')) mount({ form: $('cfg-form'), text: $('cfg-text'), file: $('cfg-file'), sample: $('cfg-sample'), preview: $('cfg-preview'), status: $('cfg-status'), out: $('cfg-out') });
  var home = $('home-check');
  if (home && $('home-check-input')) {
    home.setAttribute('data-config-ready', '');
    mount({ form: home, text: $('home-check-input'), preview: $('home-cfg-preview'), status: $('home-cfg-status'), out: $('home-cfg-out'), gate: looksLikeConfig });
  }
})();
