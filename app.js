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
    LANG_STORAGE_KEY: 'fb_lang'
  };

  // ---------------------------------------------------------------------------
  // i18n strings. Every visible string with data-i18n has an entry here.
  // ---------------------------------------------------------------------------
  var I18N = {
    en: {
      'nav.tools': 'Tools',
      'nav.tests': 'Field Tests',
      'nav.teardowns': 'Teardowns',
      'nav.guides': 'Guides',
      'nav.radar': 'Radar',
      'hero.tagline': 'Hands-on AI Agent field tests, pain-point radar, and micro-tools you can actually use.',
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
      'td.title': 'Revenue Teardowns',
      'td.desc': 'We audit the real revenue of indie AI products, replicate the core, and show how they make money.',
      'td.q1.no': 'Quick Teardown #001',
      'td.q1.title': '27 Months, $1.7M Revenue: An AI Video Tool Now for Sale at $1.5M',
      'td.q1.mrr': '$1,725,488 all-time, $53,278 MRR',
      'td.q1.ask': '$1,500,000 (~2.9× annual revenue)',
      'td.q1.watch': 'growth came from Meta ads and influencers',
      'td.q1.summary': "Vid.AI turns an idea or script into a short video. TrustMRR (Stripe-verified) shows $1,725,488 all-time revenue, $53,278 MRR and 705 paying subscriptions after about 27 months; it is for sale for $1,500,000. Its listed channels are Meta ads and influencers, and the founder's 69% margin assumes the ads are paused.",
      'td.ask': 'Asking price: ',
      'td.watch': 'Watch out: ',
      'td.t1.no': 'Teardown #001',
      'td.t1.title': 'A $7k/Month AI Tool Is Selling for $40k. I Rebuilt Its Core with Claude in 45 Minutes',
      'td.t1.mrr': '$6,908 MRR, asking $40,000',
      'td.t1.rebuild': '~45 min with Claude Code, $0',
      'td.t1.moat': 'data and distribution, not the AI layer',
      'td.mrr': 'Revenue: ',
      'td.rebuild': 'Core rebuild: ',
      'td.moat': 'Real moat: ',
      'td.all': 'All teardowns →',
      'td.t1.summary': 'Blort AI shows $309,972 all-time revenue and $6,908 MRR on TrustMRR (Stripe-verified) and is for sale for $40,000 (0.5x revenue), with 0 Meta ads. Claude Code rebuilt its core video-teardown loop as a local MCP server in about 45 minutes for $0. The AI layer was easy; the data and product layer was not rebuilt.',
      'guides.title': 'Guides',
      'guides.desc': 'Essays and how-tos on building agents that act, distilled from our field tests.',
      'guides.label': 'Guide',
      'guides.g1.title': 'Stop Guarding Agents with Prompts: Four Safety Valves for Agents That Act',
      'guides.g1.desc': 'Tool exit codes, red lines in code and the database, fail-closed checks, and three gates before dangerous actions. Plus a six-question checklist.',
      'guides.all': 'All guides →',
      'common.copy': 'Copy',
      'common.copied': 'Copied',
      'common.download': 'Download',
      'radar.title': 'Pain-Point Radar',
      'radar.desc': 'AI products we track, what hurts when using them, and the tool that could fix it.',
      'radar.search': 'Search name, pain point, idea…',
      'radar.all': 'All',
      'radar.loading': 'Loading radar…',
      'radar.error': 'Could not load /data/radar.json. Please refresh, or open the file directly.',
      'radar.empty': 'No entries match your filter.',
      'radar.count': '{n} of {total} entries',
      'radar.pricing': 'Pricing',
      'radar.pains': 'Pain points',
      'radar.idea': 'Tool idea',
      'radar.example': 'example',
      'footer.note': 'Independent, hands-on, no sponsored rankings.'
    },
    zh: {
      'nav.tools': '工具',
      'nav.teardowns': '收入拆解',
      'nav.guides': '指南',
      'nav.tests': '实测',
      'nav.radar': '雷达',
      'hero.tagline': 'AI 前沿踩坑实测、痛点雷达与拿来即用的小工具',
      'hero.submit': '免费投稿',
      'hero.waitlist': '订阅更新',
      'waitlist.label': '邮箱',
      'waitlist.submit': '订阅',
      'waitlist.hint': '将打开你的邮件客户端。不发垃圾邮件，随时可退订。',
      'waitlist.invalid': '请输入有效的邮箱地址。',
      'waitlist.opened': '邮件客户端已打开，点击发送即可。',
      'common.example': '示例',
      'common.painPoint': '痛点',
      'common.demo': '在线演示',
      'common.time': '耗时',
      'common.cost': '实际花费',
      'common.pitfall': '关键坑点',
      'common.read': '阅读 →',
      'tools.title': '工具',
      'tools.desc': '从真实痛点出发的小工具：免费、轻量、拿来即用。',
      'tools.t1.name': 'Agent Harness 与 Verifier 起步包',
      'tools.t1.pain': 'Coding agent 会悄悄放松测试、改动范围外的文件，或在业务逻辑已坏时报告「全绿」。',
      'tools.t1.open': '打开工具',
      'tools.t1.files': 'GOAL.md · 规则文件 · receipt.md',
      'tools.t2.name': 'Agent 成本计量器',
      'tools.t2.pain': '多步 Agent 任务大量消耗 token，却看不到每个任务的成本。',
      'tools.t3.name': '2026 Agent 驾照（英文）',
      'tools.t3.files': 'Claude Code + Codex 日志 → PNG 卡片',
      'tools.t3.pain': '和 coding agent 一起干了一整年，却不知道到底用了多少：会话数、token、最活跃的时段、最常用的工具。全部在浏览器里运行，不上传任何文件。',
      'tests.title': '实测',
      'tests.desc': '我们替你跑 Agent：真实耗时、真实花费、真实踩坑。',
      'tests.a1.no': '实测 #001（英文）',
      'tests.a1.title': '一天从域名到上线 MCP：用 AI Agent 给 AI Agent 建网站',
      'tests.a1.time': '约 1 天',
      'tests.a1.cost': '$160（仅域名）',
      'tests.a1.pit': '网上一半的 MCP 上架教程已经过时',
      'tests.all': '全部实测 →',
      'tests.a2.no': '实测 #002',
      'tests.a2.title': '抓包 Coding Agent 偷偷放松测试：本地 Harness 与独立 Verifier 实战复盘',
      'tests.a2.time': '约 22 分钟（构建到凭证）',
      'tests.a2.cost': '$0（本地，无付费 API）',
      'tests.a2.pit': 'Builder 放松了 test_definitions；4/5 张卡越界',
      'tests.a3.no': '实测 #003（英文）',
      'tests.a3.title': '我审计了 1,000 个公开 MCP 服务器：你的 Agent 实际加载了什么',
      'tests.a3.time': '约 1 个晚上 + 8 分钟扫描',
      'tests.a3.cost': '$0（公开 Registry，无 API key）',
      'tests.a3.pit': '一个服务器占全部工具的 68%；先看中位数',
      'tests.a4.no': '实测 #004（英文）',
      'tests.a4.title': '当 Agent 同时加载 10 个 MCP 服务器，会发生什么',
      'tests.a4.time': '约 1 个会话，离线分析',
      'tests.a4.cost': '$0（不发任何新请求）',
      'tests.a4.pit': '同一发布者的克隆服务器把冲突率从 32% 抬到 49%',
      'td.title': '收入拆解',
      'td.desc': '我们查独立 AI 产品的真实收入，亲手把它的核心做一遍，再拆开看它靠什么赚钱。',
      'td.q1.no': '快拆 #001（英文）',
      'td.q1.title': '2 年 3 个月赚了 172 万美元：一个帮你自动做短视频的 AI 工具，开价 150 万美元出售',
      'td.q1.mrr': '累计收入 1,725,488 美元，MRR 53,278 美元',
      'td.q1.ask': '150 万美元（约 2.9 倍年收入）',
      'td.q1.watch': '增长靠 Meta 广告和网红推广',
      'td.q1.summary': 'Vid.AI：输入一个点子或一段文案，AI 自动配音、配画面、剪辑，几分钟出一条短视频。TrustMRR 上的收入由 Stripe 直接验证：成立约 27 个月，累计收入 1,725,488 美元，MRR 53,278 美元，705 个付费订阅；现开价 150 万美元出售。渠道只有 Meta 广告和网红推广，创始人说的 69% 利润率是停掉广告之后的预估。',
      'td.ask': '开价：',
      'td.watch': '注意：',
      'td.t1.no': '收入拆解 #001（英文）',
      'td.t1.title': '月入 7 千美元的 AI 工具，为什么只卖 4 万？我用 Claude 45 分钟复刻了它的核心',
      'td.t1.mrr': 'MRR 6,908 美元，标价 40,000 美元',
      'td.t1.rebuild': '约 45 分钟（Claude Code），花费 0 美元',
      'td.t1.moat': '数据和分发渠道，不是 AI 层',
      'td.mrr': '收入：',
      'td.rebuild': '核心重做：',
      'td.moat': '真正的护城河：',
      'td.all': '全部收入拆解 →',
      'td.t1.summary': 'Blort AI 在 TrustMRR 上的收入由 Stripe 接口直接验证：累计 309,972 美元，MRR 6,908 美元。它正以 40,000 美元挂牌出售，只相当于 0.5 倍收入；Meta 广告资料库里查不到它的一条广告。我让 Claude Code 把它的核心视频拆解流程做成一个本地 MCP 服务器，约 45 分钟，花费 0 美元。AI 那一层很好做，真正难的数据和产品那一层，这次完全没碰。',
      'guides.title': '指南',
      'guides.desc': '关于「会动手的 Agent」的文章与实操指南，从我们的实测中提炼。',
      'guides.label': '指南（英文）',
      'guides.g1.title': '别再只靠 Prompt 管 Agent：给会“动手”的 Agent 装上四道安全阀',
      'guides.g1.desc': '工具退出码、把红线写进代码和数据库、拿不到数据就默认拒绝、危险操作走三道门，外加一张 6 问自查清单。',
      'guides.all': '全部指南 →',
      'common.copy': '复制',
      'common.copied': '已复制',
      'common.download': '下载',
      'radar.title': '痛点雷达',
      'radar.desc': '我们追踪的 AI 产品、用起来哪里痛，以及能解决它的工具点子。',
      'radar.search': '搜索名称、痛点、点子…',
      'radar.all': '全部',
      'radar.loading': '雷达加载中…',
      'radar.error': '无法加载 /data/radar.json，请刷新页面或直接打开该文件。',
      'radar.empty': '没有符合筛选条件的条目。',
      'radar.count': '共 {total} 条，显示 {n} 条',
      'radar.pricing': '定价',
      'radar.pains': '痛点',
      'radar.idea': '工具点子',
      'radar.example': '示例',
      'footer.note': '独立、亲测、无付费排名。'
    }
  };

  var lang = 'en';
  var radar = { items: [], state: 'loading', category: 'all', query: '' };

  function t(key) {
    var table = I18N[lang] || I18N.en;
    return Object.prototype.hasOwnProperty.call(table, key) ? table[key] : (I18N.en[key] || key);
  }

  function readLang() {
    try {
      var v = window.localStorage.getItem(CONFIG.LANG_STORAGE_KEY);
      return v === 'zh' || v === 'en' ? v : null;
    } catch (e) { return null; }
  }

  function saveLang(v) {
    try { window.localStorage.setItem(CONFIG.LANG_STORAGE_KEY, v); } catch (e) { /* storage blocked: ignore */ }
  }

  function applyLang(next) {
    lang = next === 'zh' ? 'zh' : 'en';
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) {
      el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
    });
    document.querySelectorAll('[data-lang-block]').forEach(function (el) {
      el.hidden = el.getAttribute('data-lang-block') !== lang;
    });
    var tt = document.body.getAttribute('data-title-' + lang);
    if (tt) document.title = tt;
    document.querySelectorAll('.lang button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-lang') === lang));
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
      //     body: JSON.stringify({ email: email, lang: lang })
      //   }).then(function (r) { /* show success / error */ });
      //
      // Cloudflare Worker (e.g. functions/api/waitlist.js or a separate Worker):
      //   fetch('/api/waitlist', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      //     body: JSON.stringify({ email: email, lang: lang }) });
      // -----------------------------------------------------------------------
      var subject = encodeURIComponent(CONFIG.WAITLIST_SUBJECT);
      var body = encodeURIComponent('Please add me to the Pro waitlist: ' + email + '\nLanguage: ' + lang);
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
    var hay = [item.name, item.category, item.pricing, item.tool_idea, item.source]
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

  function renderItem(item) {
    var url = safeUrl(item.url);
    var title = el('h3', null, [
      url ? el('a', { href: url, target: '_blank', rel: 'noopener nofollow', text: item.name || '—' }) : el('span', { text: item.name || '—' })
    ]);
    var meta = el('div', { 'class': 'radar-meta' }, [
      item.category ? el('span', { 'class': 'pill cat', text: item.category }) : null,
      item.date ? el('span', { 'class': 'pill', text: item.date }) : null,
      item.source ? el('span', { 'class': 'pill', text: item.source }) : null,
      item.status === 'example' ? el('span', { 'class': 'pill ex', text: t('radar.example') })
        : (item.status ? el('span', { 'class': 'pill', text: item.status }) : null)
    ]);
    var col1 = el('div', null, [
      title, meta,
      el('p', { 'class': 'price' }, [el('span', { text: t('radar.pricing') + ': ' }), el('b', { text: item.pricing || '—' })])
    ]);
    var col2 = el('div', null, [
      el('p', { 'class': 'label', text: t('radar.pains') }),
      el('ul', null, asList(item.pain_points).map(function (p) { return el('li', { text: p }); }))
    ]);
    var col3 = el('div', null, [
      el('p', { 'class': 'label', text: t('radar.idea') }),
      el('p', { 'class': 'idea', text: item.tool_idea || '—' })
    ]);
    return el('li', { 'class': 'radar-item' }, [col1, col2, col3]);
  }

  function renderRadar() {
    var list = document.getElementById('radar-list');
    var status = document.getElementById('radar-status');
    if (!list) return;
    renderChips();
    list.textContent = '';
    status.className = 'radar-status';

    if (radar.state === 'loading') { status.textContent = t('radar.loading'); return; }
    if (radar.state === 'error') { status.className = 'radar-status error'; status.setAttribute('role', 'alert'); status.textContent = t('radar.error'); return; }

    var q = radar.query.trim().toLowerCase();
    var shown = radar.items.filter(function (i) {
      return (radar.category === 'all' || i.category === radar.category) && matches(i, q);
    });
    shown.forEach(function (i) { list.appendChild(renderItem(i)); });
    status.textContent = shown.length
      ? t('radar.count').replace('{n}', shown.length).replace('{total}', radar.items.length)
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
  document.querySelectorAll('.lang button').forEach(function (b) {
    b.addEventListener('click', function () {
      var v = b.getAttribute('data-lang');
      saveLang(v);
      applyLang(v);
    });
  });

  initHero();
  initRadar();
  initCopy();
  applyLang(readLang() || 'en');
})();
