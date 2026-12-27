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
      'radar.count': '{n} of {total} confirmed entries',
      'radar.previewCount': 'Newest {n} of {total} confirmed pitfalls',
      'radar.seeAll': 'See all {n} pitfalls →',
      'radar.watchMore': '+ {w} on the watchlist',
      'radar.moreCats': 'More (+{n}) →',
      'radar.moreCatsAll': 'More →',
      'radar.showMore': 'Show {n} more ({left} left)',
      'radar.tool': 'Tool',
      'radar.watchShort': 'unverified',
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
  //   Home (#radar-preview): the newest confirmed entries as one-line rows, top category
  //   chips, a search box that submits to /radar/?q=, and links to the full radar.
  //   /radar/ (#radar-page): filters + search, every entry collapsed to one row (click to
  //   expand), confirmed first, watchlist in its own collapsed group, PAGE rows at a time.
  //   Both read /data/radar.json as it is, so any number of entries works.
  // ---------------------------------------------------------------------------
  var RADAR_PREVIEW_ROWS = 5;
  var RADAR_PREVIEW_CHIPS = 6;
  var RADAR_PAGE = 20;
  var RADAR_PATH = '/radar/';

  var radar = { items: [], state: 'loading', category: 'all', query: '', limit: RADAR_PAGE, watchLimit: RADAR_PAGE, open: {} };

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

  function isWatch(item) { return item && item.tier === 'watch'; }

  function matches(item, q) {
    if (!q) return true;
    var hay = [item.name, item.category, item.pricing, item.workaround, item.source, item.evidence, item.claim]
      .concat(asList(item.pain_points)).join(' ').toLowerCase();
    return q.split(/\s+/).every(function (w) { return hay.indexOf(w) !== -1; });
  }

  // Categories sorted by number of entries (most first), then name.
  function categoryCounts(items) {
    var counts = {};
    items.forEach(function (i) { if (i.category) counts[i.category] = (counts[i.category] || 0) + 1; });
    return Object.keys(counts).map(function (c) { return { cat: c, n: counts[c] }; })
      .sort(function (a, b) { return b.n - a.n || a.cat.localeCompare(b.cat); });
  }

  function rowKey(item, i) {
    return String(item.id || ('entry-' + i)).replace(/[^A-Za-z0-9_-]/g, '-');
  }

  function firstLine(item) {
    return isWatch(item) ? (item.claim || '—') : (asList(item.pain_points)[0] || '—');
  }

  // The one-line summary shared by both pages: tool, [category], evidence, date, first pitfall.
  function rowSummary(item, withCategory) {
    var badge = isWatch(item)
      ? el('span', { 'class': 'pill watch rrow-ev', text: t('radar.watchShort') })
      : (item.evidence ? el('span', { 'class': 'pill rrow-ev', text: item.evidence }) : el('span', { 'class': 'rrow-ev' }));
    return [
      el('span', { 'class': 'rrow-name', text: item.name || '—' }),
      withCategory ? (item.category ? el('span', { 'class': 'pill cat rrow-cat', text: item.category }) : el('span', { 'class': 'rrow-cat' })) : null,
      badge,
      item.date ? el('time', { 'class': 'rrow-date', datetime: item.date, text: item.date }) : el('span', { 'class': 'rrow-date' }),
      el('span', { 'class': 'rrow-pit', text: firstLine(item) })
    ];
  }

  function sourceLine(item) {
    if (!item.source) return null;
    return el('p', { 'class': 'price' }, [el('span', { text: t('radar.source') + ': ' }),
      safeUrl(item.source_url) ? el('a', { href: safeUrl(item.source_url), target: '_blank', rel: 'noopener nofollow', text: item.source }) : el('span', { text: item.source })]);
  }

  // Expanded detail: the same three columns the radar always had.
  function rowDetail(item) {
    var url = safeUrl(item.url);
    var col1 = el('div', null, [
      el('p', { 'class': 'label', text: t('radar.tool') }),
      el('p', { 'class': 'rrow-tool' }, [url ? el('a', { href: url, target: '_blank', rel: 'noopener nofollow', text: item.name || '—' }) : el('span', { text: item.name || '—' })]),
      el('div', { 'class': 'radar-meta' }, [
        item.category ? el('span', { 'class': 'pill cat', text: item.category }) : null,
        isWatch(item) ? el('span', { 'class': 'pill watch', text: t('radar.watchPill') })
          : (item.evidence ? el('span', { 'class': 'pill', text: t('radar.evidence') + ': ' + item.evidence }) : null),
        item.status === 'example' ? el('span', { 'class': 'pill ex', text: t('radar.example') }) : null
      ]),
      el('p', { 'class': 'price' }, [el('span', { text: t('radar.pricing') + ': ' }), el('b', { text: item.pricing || '—' })])
    ]);
    if (isWatch(item)) {
      return [col1, el('div', { 'class': 'rrow-wide' }, [
        el('p', { 'class': 'label', text: t('radar.claim') }),
        el('p', { 'class': 'claim', text: item.claim || '—' }),
        sourceLine(item)
      ])];
    }
    return [col1,
      el('div', null, [
        el('p', { 'class': 'label', text: t('radar.pains') }),
        el('ul', null, asList(item.pain_points).map(function (p) { return el('li', { text: p }); })),
        sourceLine(item)
      ]),
      el('div', null, [
        el('p', { 'class': 'label', text: t('radar.workaround') }),
        el('p', { 'class': 'idea', text: item.workaround || '—' })
      ])];
  }

  function loadRadar(done) {
    fetch(CONFIG.RADAR_URL, { headers: { 'Accept': 'application/json' } })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (data) {
        if (!Array.isArray(data)) throw new Error('radar.json must be an array');
        radar.items = data.filter(function (i) { return i && typeof i === 'object'; })
          .sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); });
        radar.state = 'ready';
        done();
      })
      .catch(function (err) {
        radar.state = 'error';
        done();
        if (window.console && console.warn) console.warn('[radar] load failed:', err && err.message);
      });
  }

  function radarStatus(status) {
    status.className = 'radar-status';
    status.removeAttribute('role');
    if (radar.state === 'loading') { status.textContent = t('radar.loading'); return false; }
    if (radar.state === 'error') { status.className = 'radar-status error'; status.setAttribute('role', 'alert'); status.textContent = t('radar.error'); return false; }
    return true;
  }

  function radarHref(params, hash) {
    var qs = Object.keys(params).filter(function (k) { return params[k]; })
      .map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&');
    return RADAR_PATH + (qs ? '?' + qs : '') + (hash ? '#' + hash : '');
  }

  // --- Home preview ----------------------------------------------------------
  function renderRadarPreview() {
    var list = document.getElementById('radar-preview-list');
    var status = document.getElementById('radar-status');
    var chips = document.getElementById('radar-chips');
    var more = document.getElementById('radar-more');
    var watchLink = document.getElementById('radar-watch-link');
    if (!list) return;
    list.textContent = '';
    chips.textContent = '';
    if (!radarStatus(status)) return;

    var confirmed = radar.items.filter(function (i) { return !isWatch(i); });
    var watch = radar.items.length - confirmed.length;
    var cats = categoryCounts(confirmed);
    cats.slice(0, RADAR_PREVIEW_CHIPS).forEach(function (c) {
      chips.appendChild(el('a', { 'class': 'chip', href: radarHref({ cat: c.cat }) }, [
        el('span', { text: c.cat }), el('span', { 'class': 'chip-n', text: String(c.n) })
      ]));
    });
    var hiddenCats = categoryCounts(radar.items).length - Math.min(RADAR_PREVIEW_CHIPS, cats.length);
    chips.appendChild(el('a', { 'class': 'chip chip-more', href: RADAR_PATH,
      text: hiddenCats > 0 ? t('radar.moreCats').replace('{n}', hiddenCats) : t('radar.moreCatsAll') }));

    confirmed.slice(0, RADAR_PREVIEW_ROWS).forEach(function (item, i) {
      list.appendChild(el('li', { 'class': 'rrow' }, [
        el('a', { 'class': 'rrow-head', href: radarHref({}, rowKey(item, radar.items.indexOf(item))) }, rowSummary(item, false))
      ]));
    });
    status.textContent = confirmed.length
      ? t('radar.previewCount').replace('{n}', Math.min(RADAR_PREVIEW_ROWS, confirmed.length)).replace('{total}', confirmed.length)
      : t('radar.empty');
    if (more) {
      more.textContent = t('radar.seeAll').replace('{n}', confirmed.length);
      more.hidden = false;
    }
    if (watchLink) {
      watchLink.textContent = t('radar.watchMore').replace('{w}', watch);
      watchLink.hidden = !watch;
    }
  }

  function initRadarPreview() {
    if (!document.getElementById('radar-preview')) return;
    renderRadarPreview();
    loadRadar(renderRadarPreview);
  }

  // --- /radar/ page ----------------------------------------------------------
  function toggleRow(li, head, body, key, open) {
    head.setAttribute('aria-expanded', String(open));
    body.hidden = !open;
    li.classList.toggle('open', open);
    if (open) radar.open[key] = true; else delete radar.open[key];
  }

  function renderPageRow(item, key) {
    var bodyId = 'rd-' + key;
    var li = el('li', { 'class': 'rrow' + (isWatch(item) ? ' watch' : ''), id: key });
    var head = el('button', { type: 'button', 'class': 'rrow-head', 'aria-expanded': 'false', 'aria-controls': bodyId },
      rowSummary(item, true).concat([el('span', { 'class': 'rrow-chev', 'aria-hidden': 'true' })]));
    var body = el('div', { 'class': 'rrow-body' + (isWatch(item) ? ' watch' : ''), id: bodyId, hidden: '' }, rowDetail(item));
    head.addEventListener('click', function () { toggleRow(li, head, body, key, body.hidden); });
    li.appendChild(head);
    li.appendChild(body);
    if (radar.open[key]) toggleRow(li, head, body, key, true);
    return li;
  }

  function renderList(list, moreBtn, entries, limit) {
    list.textContent = '';
    entries.slice(0, limit).forEach(function (e) { list.appendChild(renderPageRow(e.item, e.key)); });
    var left = entries.length - limit;
    moreBtn.hidden = left <= 0;
    if (left > 0) moreBtn.textContent = t('radar.showMore').replace('{n}', Math.min(RADAR_PAGE, left)).replace('{left}', left);
  }

  function renderRadarChips() {
    var wrap = document.getElementById('radar-chips');
    wrap.textContent = '';
    if (radar.state !== 'ready') return;
    var cats = categoryCounts(radar.items);
    [{ cat: 'all', label: t('radar.all'), n: radar.items.length }].concat(cats.map(function (c) { return { cat: c.cat, label: c.cat, n: c.n }; }))
      .forEach(function (c) {
        var b = el('button', { type: 'button', 'class': 'chip', 'aria-pressed': String(radar.category === c.cat) }, [
          el('span', { text: c.label }), el('span', { 'class': 'chip-n', text: String(c.n) })
        ]);
        b.addEventListener('click', function () {
          radar.category = c.cat;
          radar.limit = RADAR_PAGE; radar.watchLimit = RADAR_PAGE;
          syncRadarUrl();
          renderRadarPage();
        });
        wrap.appendChild(b);
      });
  }

  function syncRadarUrl() {
    if (!window.history || !history.replaceState) return;
    var url = radarHref({ q: radar.query.trim(), cat: radar.category === 'all' ? '' : radar.category }, location.hash.replace(/^#/, ''));
    history.replaceState(null, '', url);
  }

  function renderRadarPage() {
    var list = document.getElementById('radar-list');
    var status = document.getElementById('radar-status');
    var watchWrap = document.getElementById('watchlist');
    var watchList = document.getElementById('radar-watch-list');
    var watchCount = document.getElementById('radar-watch-count');
    var more = document.getElementById('radar-more');
    var watchMore = document.getElementById('radar-watch-more');
    if (!list) return;
    renderRadarChips();
    list.textContent = '';
    watchList.textContent = '';
    more.hidden = true;
    watchMore.hidden = true;
    watchWrap.hidden = true;
    if (!radarStatus(status)) return;

    var q = radar.query.trim().toLowerCase();
    var entries = radar.items.map(function (item, i) { return { item: item, key: rowKey(item, i) }; })
      .filter(function (e) { return (radar.category === 'all' || e.item.category === radar.category) && matches(e.item, q); });
    var confirmed = entries.filter(function (e) { return !isWatch(e.item); });
    var watch = entries.filter(function (e) { return isWatch(e.item); });
    renderList(list, more, confirmed, radar.limit);
    if (watch.length) {
      renderList(watchList, watchMore, watch, radar.watchLimit);
      watchCount.textContent = String(watch.length);
      watchWrap.hidden = false;
    }
    var confirmedTotal = radar.items.filter(function (i) { return !isWatch(i); }).length;
    status.textContent = entries.length
      ? t('radar.count').replace('{n}', confirmed.length).replace('{total}', confirmedTotal) +
        (watch.length ? t('radar.watchCount').replace('{w}', watch.length) : '')
      : t('radar.empty');
  }

  // /radar/#<entry-id> opens that entry (and shows enough rows to include it);
  // /radar/#watchlist opens the watchlist group.
  function openFromHash() {
    var key = decodeURIComponent(location.hash.replace(/^#/, ''));
    if (!key || radar.state !== 'ready') return;
    var watchWrap = document.getElementById('watchlist');
    if (key === 'watchlist') { watchWrap.open = true; return; }
    var all = radar.items.map(function (item, i) { return { item: item, key: rowKey(item, i) }; });
    var hit = null;
    all.forEach(function (e) { if (e.key === key) hit = e; });
    if (!hit) return;
    radar.category = 'all'; radar.query = '';
    document.getElementById('radar-search').value = '';
    var group = all.filter(function (e) { return isWatch(e.item) === isWatch(hit.item); });
    var pos = group.indexOf(hit) + 1;
    if (isWatch(hit.item)) { radar.watchLimit = Math.max(radar.watchLimit, Math.ceil(pos / RADAR_PAGE) * RADAR_PAGE); watchWrap.open = true; }
    else radar.limit = Math.max(radar.limit, Math.ceil(pos / RADAR_PAGE) * RADAR_PAGE);
    radar.open[key] = true;
    renderRadarPage();
    var node = document.getElementById(key);
    if (node) {
      node.scrollIntoView({ block: 'start' });
      var head = node.querySelector('.rrow-head');
      if (head) head.focus({ preventScroll: true });
    }
  }

  function initRadarPage() {
    var search = document.getElementById('radar-search');
    if (!document.getElementById('radar-page') || !search) return;
    var params = new URLSearchParams(location.search);
    radar.query = params.get('q') || '';
    radar.category = params.get('cat') || 'all';
    search.value = radar.query;
    search.addEventListener('input', function () {
      radar.query = search.value;
      radar.limit = RADAR_PAGE; radar.watchLimit = RADAR_PAGE;
      syncRadarUrl();
      renderRadarPage();
    });
    var form = document.getElementById('radar-form');
    if (form) form.addEventListener('submit', function (e) { e.preventDefault(); });
    document.getElementById('radar-more').addEventListener('click', function () { radar.limit += RADAR_PAGE; renderRadarPage(); });
    document.getElementById('radar-watch-more').addEventListener('click', function () { radar.watchLimit += RADAR_PAGE; renderRadarPage(); });
    window.addEventListener('hashchange', openFromHash);
    renderRadarPage();
    loadRadar(function () {
      // An unknown category in ?cat= falls back to All.
      if (radar.category !== 'all' && !radar.items.some(function (i) { return i.category === radar.category; })) radar.category = 'all';
      renderRadarPage();
      openFromHash();
    });
  }

  // ---------------------------------------------------------------------------
  // MCP server lookup: filters the static /mcp/servers/ index table client-side.
  // The index is fetched once, on first focus or input. No backend. Every form[data-lookup]
  // on the page (hero, drift card) gets its own box; a .lookup-examples block hides while typing.
  // ---------------------------------------------------------------------------
  var lookup = { rows: null, state: 'idle', forms: [] };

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

  function renderLookup() { lookup.forms.forEach(renderLookupForm); }

  function renderLookupForm(f) {
    var input = f.input, list = f.list, status = f.status, max = f.max;
    list.textContent = '';
    if (f.examples) f.examples.hidden = !!input.value.trim();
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
    hits.slice(0, max).forEach(function (r) {
      list.appendChild(el('li', null, [el('a', { href: r.href }, [
        el('span', { 'class': 'lk-name', text: r.name }),
        el('span', { 'class': 'lk-url', text: r.url }),
        el('span', { 'class': 'lk-facts', text: serverFacts(r) })
      ])]));
    });
    status.textContent = (hits.length > max ? t('lookup.count').replace('{shown}', max) : t('lookup.countAll'))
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
    document.querySelectorAll('form[data-lookup]').forEach(function (form) {
      var f = {
        input: form.querySelector('input.search'),
        list: form.querySelector('.lookup-results'),
        status: form.querySelector('.lookup-status'),
        examples: form.querySelector('.lookup-examples'),
        max: parseInt(form.getAttribute('data-lookup-max'), 10) || 8
      };
      if (!f.input || !f.list || !f.status) return;
      lookup.forms.push(f);
      f.input.addEventListener('focus', loadServerIndex);
      f.input.addEventListener('input', function () { loadServerIndex(); renderLookupForm(f); });
      form.addEventListener('submit', function (e) {
        var first = f.list.querySelector('a');
        if (first) { e.preventDefault(); window.location.href = first.getAttribute('href'); }
        else if (lookup.state === 'ready' || lookup.state === 'loading') e.preventDefault();
      });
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
  initRadarPreview();
  initRadarPage();
  initServerLookup();
  initCopy();
  applyStrings();
})();
