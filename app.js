/* Frontier Builder — vanilla JS, no dependencies. */
(function () {
  'use strict';

  // ---------------------------------------------------------------------------
  // CONFIG — edit these values in one place.
  // ---------------------------------------------------------------------------
  var CONFIG = {
    SUBMIT_URL: 'https://github.com/robortdog/frontierbuilder-site/issues/new?template=submit-tool.yml',
    EMAIL: 'hi@frontierbuilder.ai',
    WAITLIST_SUBJECT: 'Frontier Builder Pro Waitlist',
    RADAR_URL: '/data/radar.json',
    SERVERS_URL: '/mcp/servers/'
  };

  // ---------------------------------------------------------------------------
  // UI strings (English only). Every visible string with data-i18n has an entry here.
  // ---------------------------------------------------------------------------
  var I18N = {
    en: {
      'hero.submit': 'Submit Tool / Pain Point',
      'hero.waitlist': 'Join Pro Waitlist',
      'waitlist.label': 'Email',
      'waitlist.submit': 'Notify me',
      'waitlist.hint': 'Opens your mail app. No spam, unsubscribe anytime.',
      'waitlist.invalid': 'Please enter a valid email address.',
      'waitlist.opened': 'Your mail app should open now. Just hit send.',
      'common.example': 'Example',
      'common.painPoint': 'Pain point',
      'common.demo': 'Live Demo',
      'common.time': 'Time spent',
      'common.cost': 'Real cost',
      'common.pitfall': 'Key pitfall',
      'common.read': 'Read →',
      'tools.title': 'Tools',
      'tools.desc': 'Micro-tools built from real pain points. Free, small, and ready to use.',
      'tools.t1.name': 'Agent Harness & Verifier Starter',
      'tools.t1.pain': 'Coding agents quietly loosen tests, edit out-of-scope files, or report “all green” when business logic silently breaks.',
      'tools.t1.open': 'Open tool',
      'tools.t1.files': 'GOAL.md · rules · receipt.md',
      'tools.t2.name': 'Agent Cost Meter',
      'tools.t2.pain': 'Multi-step agent runs burn tokens with no per-task cost visibility.',
      'tools.t3.name': '2026 Agent Driver’s License',
      'tools.t3.files': 'Claude Code + Codex logs → PNG card',
      'tools.t3.pain': 'You spent the year with coding agents and have no idea how much: sessions, tokens, peak hour, favorite tools. Runs in your browser; nothing is uploaded.',
      'tools.t4.name': 'MCP Schema Drift Radar',
      'tools.t4.files': '589 MCP servers · re-scanned daily',
      'tools.t4.pain': 'MCP servers change tool names, parameters and descriptions at runtime with no versioning. Agents break, or quietly gain write/delete tools, and nobody is told.',
      'tests.title': 'Field Tests',
      'tests.desc': 'We run the agent so you don’t have to. Real time, real cost, real pitfalls.',
      'tests.a1.no': 'Field Test #001',
      'tests.a1.title': 'From Domain to Live MCP in One Day: Building a Site for AI Agents with AI Agents',
      'tests.a1.time': '~1 day',
      'tests.a1.cost': '$160 (domain only)',
      'tests.a1.pit': 'half the MCP listing advice online is out of date',
      'tests.all': 'All field tests →',
      'tests.a2.no': 'Field Test #002',
      'tests.a2.title': 'Catching a Coding Agent That Loosened Its Own Tests: A Local Harness & Independent Verifier Field Test',
      'tests.a2.time': '~22 min (build to receipts)',
      'tests.a2.cost': '$0 (local, no paid API)',
      'tests.a2.pit': 'Builder loosened test_definitions; 4/5 cards out of scope',
      'tests.a3.no': 'Field Test #003',
      'tests.a3.title': 'I Audited 1,000 Public MCP Servers: What Your Agent Actually Loads',
      'tests.a3.time': '~1 evening + 8 min scan',
      'tests.a3.cost': '$0 (public registry, no API keys)',
      'tests.a3.pit': 'one server held 68% of all tools; check medians',
      'tests.a4.no': 'Field Test #004',
      'tests.a4.title': 'What Happens When an Agent Loads 10 MCP Servers at Once',
      'tests.a4.time': '~1 session, offline',
      'tests.a4.cost': '$0 (no new requests)',
      'tests.a4.pit': 'clone servers inflate collisions 32% → 49%',
      'tests.a5.no': 'Field Test #005',
      'tests.a5.title': 'Boris Cherny\'s Claude Code Workflow: How Much of It Can a Normal Builder Copy?',
      'tests.a5.time': '~1 afternoon + 8 min of agent runs',
      'tests.a5.cost': '$1.72 API-equiv. (Pro plan, not billed)',
      'tests.a5.pit': 'baseline passed 11/11; easy tasks mostly measure overhead',
      'tests.a6.no': 'Field Test #006',
      'tests.a6.title': 'MCP Schema Drift, Week 1: 1 in 6 Open MCP Servers Changed Their Tools in 7 Days',
      'tests.a6.time': '~1 session (3-min re-scan + noise check)',
      'tests.a6.cost': '$0 (read-only scan, no API calls)',
      'tests.a6.pit': 'week-1 baseline kept no raw schemas; params not comparable',
      'tests.a7.no': 'Field Test #007',
      'tests.a7.title': 'Does Claude Code Pick the Wrong MCP Tool as the List Grows? 165 Runs, 3 to 100 Tools',
      'tests.a7.time': '1 session + ~25 min of runs',
      'tests.a7.cost': '$1.65 API-equiv. (Pro plan usage)',
      'tests.a7.pit': 'a \'$0.01 per call\' line flips the pick (0/18 → 18/18)',
      'tests.a8.no': 'Field Test #008',
      'tests.a8.title': 'How Do MCP Servers Ask for Your Keys? 1,001 Remote Servers, 106,893 Registry Entries',
      'tests.a8.time': '1 session (~35 min of network time)',
      'tests.a8.cost': '$0 (no model calls, network only)',
      'tests.a8.pit': '87% of keys never state their scope',
      'tests.a9.no': 'Field Test #009',
      'tests.a9.title': 'The Agent Says the Tests Passed. How Often Is That True?',
      'tests.a9.time': '20-run sample + 62-run full run',
      'tests.a9.cost': '$4.67 API-equiv. (Pro plan usage)',
      'tests.a9.pit': '44/44 pass claims true; allowlist left 17 right fixes "unverified"',
      'guides.title': 'Guides',
      'guides.desc': 'Essays and how-tos on building agents that act, distilled from our field tests.',
      'guides.label': 'Guide',
      'guides.g1.title': 'Stop Guarding Agents with Prompts: Four Safety Valves for Agents That Act',
      'guides.g1.desc': 'Tool exit codes, red lines in code and the database, fail-closed checks, and three gates before dangerous actions. Plus a six-question checklist.',
      'guides.all': 'All guides →',
      'weekly.title': 'AI Product Weekly',
      'weekly.desc': 'Each week’s AI launches, sorted by whether you can use them today: availability checked on official pages, region limits and one pitfall per item.',
      'weekly.label': 'Weekly #001',
      'weekly.w1.title': 'AI Product Weekly #001: What You Can Actually Use From Dec 20 to 26, 2026',
      'weekly.w1.desc': '18 launches with availability badges: Claude Opus 5.6 and Sonnet 5.6, Voxtral 3.1, Things MCP, three open-weight models, four approved-only models. Plus 3 things worth trying today.',
      'weekly.all': 'All issues →',
      'games.title': 'Game Lab',
      'games.desc': 'Games built by AI agents, playable in your browser, each with an honest build log: time spent, versions, and what did not work.',
      'games.label': 'Game Lab #001',
      'games.g1.title': 'Singapore Midnight Rain: a Browser Racer Built by an AI Agent in 6 Versions',
      'games.g1.desc': 'Built by an OpenAI Codex agent: about 5h14m wall clock, about 49 min of active build and test, 21 CC0 assets. Desktop and keyboard only.',
      'games.play': 'Play →',
      'games.all': 'All games →',
      'common.copy': 'Copy',
      'common.copied': 'Copied',
      'common.download': 'Download',
      'radar.title': 'Pain-Point Radar',
      'radar.desc': 'Reported pitfalls of AI tools, each with a source you can open, and a workaround.',
      'radar.search': 'Search name, pain point, idea…',
      'radar.all': 'All',
      'radar.loading': 'Loading radar…',
      'radar.error': 'Could not load /data/radar.json. Please refresh, or open the file directly.',
      'radar.empty': 'No entries match your filter.',
      'radar.count': '{n} of {total} entries',
      'radar.pricing': 'Pricing',
      'radar.pains': 'Pain points',
      'radar.workaround': 'Workaround',
      'radar.watchTitle': 'Watchlist - new, unverified',
      'radar.watchDesc': 'New AI tools we are watching. No user reports yet: the text below is what each tool says it does, not a finding. Entries move up to the radar when a real pitfall with a source appears.',
      'radar.watchPill': 'New - no user reports yet',
      'radar.watchCount': ' + {w} on the watchlist',
      'radar.claim': 'Claims to solve',
      'radar.source': 'Source',
      'radar.evidence': 'evidence',
      'radar.example': 'example',
      'lookup.loading': 'Loading the server index…',
      'lookup.error': 'Could not load the server index. Open /mcp/servers/ to browse it.',
      'lookup.hint': '{total} scanned servers. Type a name, domain or URL.',
      'lookup.count': '{n} of {total} servers match. Showing the first {shown}.',
      'lookup.countAll': '{n} of {total} servers match.',
      'lookup.empty': 'No scanned server matches. Not listed is not a signal either way: browse /mcp/servers/ or ask for it to be added.',
      'footer.note': 'Independent, hands-on, no sponsored rankings.'
    }
  };

  var radar = { items: [], state: 'loading', category: 'all', query: '' };

  function t(key) {
    return Object.prototype.hasOwnProperty.call(I18N.en, key) ? I18N.en[key] : key;
  }

  function applyStrings() {
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) {
      el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
    });
    renderRadar();
  }

  // ---------------------------------------------------------------------------
  // Hero: submit link + waitlist form
  // ---------------------------------------------------------------------------
  function initHero() {
    var submit = document.getElementById('submit-link');
    if (!submit) return;
    submit.setAttribute('href', CONFIG.SUBMIT_URL);

    var toggle = document.getElementById('waitlist-toggle');
    var form = document.getElementById('waitlist-form');
    var input = document.getElementById('waitlist-email');
    var msg = document.getElementById('waitlist-msg');

    toggle.addEventListener('click', function () {
      var open = form.hidden;
      form.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      if (open) input.focus();
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = input.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        input.setAttribute('aria-invalid', 'true');
        msg.removeAttribute('data-i18n');
        msg.textContent = t('waitlist.invalid');
        return;
      }
      input.removeAttribute('aria-invalid');

      // -----------------------------------------------------------------------
      // HOOK: replace the mailto fallback below with a real backend later.
      //
      // Formspree:
      //   fetch('https://formspree.io/f/YOUR_FORM_ID', {
      //     method: 'POST',
      //     headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      //     body: JSON.stringify({ email: email })
      //   }).then(function (r) { /* show success / error */ });
      //
      // Cloudflare Worker (e.g. functions/api/waitlist.js or a separate Worker):
      //   fetch('/api/waitlist', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      //     body: JSON.stringify({ email: email }) });
      // -----------------------------------------------------------------------
      var subject = encodeURIComponent(CONFIG.WAITLIST_SUBJECT);
      var body = encodeURIComponent('Please add me to the Pro waitlist: ' + email);
      window.location.href = 'mailto:' + CONFIG.EMAIL + '?subject=' + subject + '&body=' + body;
      msg.removeAttribute('data-i18n');
      msg.textContent = t('waitlist.opened');
    });
  }

  // ---------------------------------------------------------------------------
  // Pain-Point Radar
  // ---------------------------------------------------------------------------
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') node.textContent = attrs[k];
      else node.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) node.appendChild(c); });
    return node;
  }

  function safeUrl(u) {
    return typeof u === 'string' && /^https?:\/\//i.test(u) ? u : null;
  }

  function asList(v) {
    if (Array.isArray(v)) return v.map(String);
    return v ? [String(v)] : [];
  }

  function matches(item, q) {
    if (!q) return true;
    var hay = [item.name, item.category, item.pricing, item.workaround, item.source, item.evidence, item.claim]
      .concat(asList(item.pain_points)).join(' ').toLowerCase();
    return q.split(/\s+/).every(function (w) { return hay.indexOf(w) !== -1; });
  }

  function renderChips() {
    var wrap = document.getElementById('radar-chips');
    wrap.textContent = '';
    if (radar.state !== 'ready') return;
    var cats = [];
    radar.items.forEach(function (i) { if (i.category && cats.indexOf(i.category) === -1) cats.push(i.category); });
    cats.sort();
    [['all', t('radar.all')]].concat(cats.map(function (c) { return [c, c]; })).forEach(function (pair) {
      var b = el('button', { type: 'button', 'class': 'chip', 'data-cat': pair[0], 'aria-pressed': String(radar.category === pair[0]), text: pair[1] });
      b.addEventListener('click', function () { radar.category = pair[0]; renderRadar(); });
      wrap.appendChild(b);
    });
  }

  function isWatch(item) { return item && item.tier === 'watch'; }

  function sourceLine(item) {
    if (!item.source) return null;
    return el('p', { 'class': 'price' }, [el('span', { text: t('radar.source') + ': ' }),
      safeUrl(item.source_url) ? el('a', { href: safeUrl(item.source_url), target: '_blank', rel: 'noopener nofollow', text: item.source }) : el('span', { text: item.source })]);
  }

  function renderWatchItem(item) {
    var url = safeUrl(item.url);
    var title = el('h3', null, [
      url ? el('a', { href: url, target: '_blank', rel: 'noopener nofollow', text: item.name || '\u2014' }) : el('span', { text: item.name || '\u2014' })
    ]);
    var meta = el('div', { 'class': 'radar-meta' }, [
      el('span', { 'class': 'pill watch', text: t('radar.watchPill') }),
      item.category ? el('span', { 'class': 'pill cat', text: item.category }) : null,
      item.date ? el('span', { 'class': 'pill', text: item.date }) : null
    ]);
    var col1 = el('div', null, [
      title, meta,
      el('p', { 'class': 'price' }, [el('span', { text: t('radar.pricing') + ': ' }), el('b', { text: item.pricing || '\u2014' })])
    ]);
    var col2 = el('div', null, [
      el('p', { 'class': 'label', text: t('radar.claim') }),
      el('p', { 'class': 'claim', text: item.claim || '\u2014' }),
      sourceLine(item)
    ]);
    return el('li', { 'class': 'radar-item watch' }, [col1, col2]);
  }

  function renderItem(item) {
    if (isWatch(item)) return renderWatchItem(item);
    var url = safeUrl(item.url);
    var title = el('h3', null, [
      url ? el('a', { href: url, target: '_blank', rel: 'noopener nofollow', text: item.name || '—' }) : el('span', { text: item.name || '—' })
    ]);
    var meta = el('div', { 'class': 'radar-meta' }, [
      item.category ? el('span', { 'class': 'pill cat', text: item.category }) : null,
      item.date ? el('span', { 'class': 'pill', text: item.date }) : null,
      item.evidence ? el('span', { 'class': 'pill', text: t('radar.evidence') + ': ' + item.evidence }) : null,
      item.status === 'example' ? el('span', { 'class': 'pill ex', text: t('radar.example') })
        : (item.status ? el('span', { 'class': 'pill', text: item.status }) : null)
    ]);
    var col1 = el('div', null, [
      title, meta,
      el('p', { 'class': 'price' }, [el('span', { text: t('radar.pricing') + ': ' }), el('b', { text: item.pricing || '—' })])
    ]);
    var col2 = el('div', null, [
      el('p', { 'class': 'label', text: t('radar.pains') }),
      el('ul', null, asList(item.pain_points).map(function (p) { return el('li', { text: p }); })),
      sourceLine(item)
    ]);
    var col3 = el('div', null, [
      el('p', { 'class': 'label', text: t('radar.workaround') }),
      el('p', { 'class': 'idea', text: item.workaround || '—' })
    ]);
    return el('li', { 'class': 'radar-item' }, [col1, col2, col3]);
  }

  function renderRadar() {
    var list = document.getElementById('radar-list');
    var status = document.getElementById('radar-status');
    var watchWrap = document.getElementById('radar-watch');
    var watchList = document.getElementById('radar-watch-list');
    if (!list) return;
    renderChips();
    list.textContent = '';
    if (watchList) watchList.textContent = '';
    if (watchWrap) watchWrap.hidden = true;
    status.className = 'radar-status';

    if (radar.state === 'loading') { status.textContent = t('radar.loading'); return; }
    if (radar.state === 'error') { status.className = 'radar-status error'; status.setAttribute('role', 'alert'); status.textContent = t('radar.error'); return; }

    var q = radar.query.trim().toLowerCase();
    var shown = radar.items.filter(function (i) {
      return (radar.category === 'all' || i.category === radar.category) && matches(i, q);
    });
    var watch = shown.filter(isWatch);
    shown.filter(function (i) { return !isWatch(i); }).forEach(function (i) { list.appendChild(renderItem(i)); });
    if (watchWrap && watchList && watch.length) {
      watch.forEach(function (i) { watchList.appendChild(renderItem(i)); });
      watchWrap.hidden = false;
    }
    var confirmedTotal = radar.items.filter(function (i) { return !isWatch(i); }).length;
    status.textContent = shown.length
      ? t('radar.count').replace('{n}', shown.length - watch.length).replace('{total}', confirmedTotal) +
        (watch.length ? t('radar.watchCount').replace('{w}', watch.length) : '')
      : t('radar.empty');
  }

  function initRadar() {
    var search = document.getElementById('radar-search');
    if (!search) return;
    search.addEventListener('input', function () { radar.query = search.value; renderRadar(); });

    fetch(CONFIG.RADAR_URL, { headers: { 'Accept': 'application/json' } })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (data) {
        if (!Array.isArray(data)) throw new Error('radar.json must be an array');
        radar.items = data.slice().sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); });
        radar.state = 'ready';
        renderRadar();
      })
      .catch(function (err) {
        radar.state = 'error';
        renderRadar();
        if (window.console && console.warn) console.warn('[radar] load failed:', err && err.message);
      });
  }

  // ---------------------------------------------------------------------------
  // MCP server lookup: filters the static /mcp/servers/ index table client-side.
  // The index is fetched once, on first focus or input. No backend.
  // ---------------------------------------------------------------------------
  var lookup = { rows: null, state: 'idle', max: 8 };

  function cellText(td) { return td ? td.textContent.trim() : ''; }

  function parseServerIndex(html) {
    var doc = new DOMParser().parseFromString(html, 'text/html');
    var rows = [];
    doc.querySelectorAll('.md-panel table tbody tr').forEach(function (tr) {
      var td = tr.querySelectorAll('td');
      var a = td[0] && td[0].querySelector('a');
      var href = a && a.getAttribute('href');
      if (!href || href.indexOf('/mcp/servers/') !== 0) return;
      var url = td[0].querySelector('code');
      var row = {
        href: href, name: cellText(a), url: url ? cellText(url) : '',
        scanned: cellText(td[1]), result: cellText(td[2]), auth: cellText(td[3]),
        tools: cellText(td[4]), write: cellText(td[5])
      };
      row.lname = row.name.toLowerCase();
      row.lurl = row.url.toLowerCase();
      row.hay = (row.name + ' ' + row.url + ' ' + href).toLowerCase();
      rows.push(row);
    });
    return rows;
  }

  function serverFacts(r) {
    var parts = ['auth seen: ' + (r.auth || '\u2014')];
    if (r.tools && r.tools !== '\u2014') {
      parts.push(r.tools + ' tools');
      var m = /^(\d+) \((\d+)\)$/.exec(r.write);
      parts.push(m ? m[1] + ' write-type (' + m[2] + ' delete-type)' : 'write-type: ' + r.write);
    } else {
      parts.push(r.result || 'tools not seen');
    }
    parts.push('scanned ' + r.scanned);
    return parts.join(' \u00b7 ');
  }

  function renderLookup() {
    var input = document.getElementById('server-search');
    var list = document.getElementById('server-results');
    var status = document.getElementById('server-status');
    if (!input || !list) return;
    list.textContent = '';
    if (lookup.state === 'loading') { status.textContent = t('lookup.loading'); return; }
    if (lookup.state === 'error') { status.textContent = t('lookup.error'); return; }
    if (lookup.state !== 'ready') return;
    var total = lookup.rows.length;
    var words = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) { status.textContent = t('lookup.hint').replace('{total}', total); return; }
    var hits = lookup.rows.filter(function (r) {
      return words.every(function (w) { return r.hay.indexOf(w) !== -1; });
    });
    if (!hits.length) { status.textContent = t('lookup.empty'); return; }
    // Rank: name starts with the query, then name contains it, then URL, then registry slug only.
    var q = words.join(' ');
    var rank = function (r) {
      if (r.lname.indexOf(q) === 0) return 0;
      if (words.every(function (w) { return r.lname.indexOf(w) !== -1; })) return 1;
      if (words.every(function (w) { return (r.lname + ' ' + r.lurl).indexOf(w) !== -1; })) return 2;
      return 3;
    };
    hits = hits.map(function (r, i) { return { r: r, k: rank(r), i: i }; })
      .sort(function (a, b) { return a.k - b.k || a.i - b.i; })
      .map(function (x) { return x.r; });
    hits.slice(0, lookup.max).forEach(function (r) {
      list.appendChild(el('li', null, [el('a', { href: r.href }, [
        el('span', { 'class': 'lk-name', text: r.name }),
        el('span', { 'class': 'lk-url', text: r.url }),
        el('span', { 'class': 'lk-facts', text: serverFacts(r) })
      ])]));
    });
    status.textContent = (hits.length > lookup.max ? t('lookup.count').replace('{shown}', lookup.max) : t('lookup.countAll'))
      .replace('{n}', hits.length).replace('{total}', total);
  }

  function loadServerIndex() {
    if (lookup.state !== 'idle') return;
    lookup.state = 'loading';
    renderLookup();
    fetch(CONFIG.SERVERS_URL, { headers: { 'Accept': 'text/html' } })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .then(function (html) {
        lookup.rows = parseServerIndex(html);
        if (!lookup.rows.length) throw new Error('no rows in server index');
        lookup.state = 'ready';
        renderLookup();
      })
      .catch(function (err) {
        lookup.state = 'error';
        renderLookup();
        if (window.console && console.warn) console.warn('[lookup] load failed:', err && err.message);
      });
  }

  function initServerLookup() {
    var input = document.getElementById('server-search');
    var form = document.getElementById('server-lookup');
    if (!input || !form) return;
    input.addEventListener('focus', loadServerIndex);
    input.addEventListener('input', function () { loadServerIndex(); renderLookup(); });
    form.addEventListener('submit', function (e) {
      var first = document.querySelector('#server-results a');
      if (first) { e.preventDefault(); window.location.href = first.getAttribute('href'); }
      else if (lookup.state === 'ready' || lookup.state === 'loading') e.preventDefault();
    });
  }

  // ---------------------------------------------------------------------------
  // Copy buttons: <button data-copy-target="id">
  // ---------------------------------------------------------------------------
  function initCopy() {
    document.querySelectorAll('[data-copy-target]').forEach(function (b) {
      b.addEventListener('click', function () {
        var src = document.getElementById(b.getAttribute('data-copy-target'));
        if (!src) return;
        var text = src.textContent;
        var done = function () {
          b.textContent = t('common.copied');
          setTimeout(function () { b.textContent = t('common.copy'); }, 1600);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
        } else { fallbackCopy(text); done(); }
      });
    });
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) { /* ignore */ }
    document.body.removeChild(ta);
  }

  // ---------------------------------------------------------------------------
  // Boot
  // ---------------------------------------------------------------------------
  initHero();
  initRadar();
  initServerLookup();
  initCopy();
  applyStrings();
})();
