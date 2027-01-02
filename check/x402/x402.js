// /check/x402/: before an agent pays an x402 endpoint, show the payment terms we have on record for it.
// The URL is cleaned in the browser first (credentials, query string and fragment removed). Only that cleaned URL is
// sent, as two read-only GETs to our public API (no auth, CORS open):
//   https://mcp.frontierbuilder.ai/check?resource=<url>  (Coinbase x402 Bazaar catalog + our daily check; check_payment_endpoint)
//   https://mcp.frontierbuilder.ai/check?server=<url>    (our daily MCP Registry scan; payment-required MCP servers)
// We never pay, sign or contact the endpoint from this page. Nothing is stored here.
(function () {
  'use strict';

  var MAX_LEN = 300;

  /** Returns { value, removed[], error }. `value` (scheme, host, port, path) is the only thing the page sends. */
  function sanitizeEndpointInput(raw) {
    var s = String(raw == null ? '' : raw).replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
    var removed = [];
    if (!s) return { value: '', removed: removed, error: 'empty' };
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'https://' + s;
    var u;
    try { u = new URL(s); } catch (e) { return { value: '', removed: removed, error: 'bad-url' }; }
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return { value: '', removed: removed, error: 'scheme' };
    if (!/\./.test(u.hostname)) return { value: '', removed: removed, error: 'bad-url' };
    if (u.username || u.password) removed.push('credentials');
    if (u.search) removed.push('query string');
    if (u.hash) removed.push('fragment');
    var out = u.protocol + '//' + u.host + u.pathname;
    if (out.length > MAX_LEN) return { value: '', removed: removed, error: 'too-long' };
    return { value: out, removed: removed, error: null };
  }

  if (typeof module === 'object' && module.exports) { module.exports = { sanitizeEndpointInput: sanitizeEndpointInput }; return; }
  if (typeof document === 'undefined' || !document.getElementById('x402-form')) return;

  var API = 'https://mcp.frontierbuilder.ai/check';
  var ERRORS = {
    empty: 'Paste the URL of the x402 endpoint your agent is about to pay.',
    'bad-url': 'That does not parse as a URL.',
    scheme: 'Only http(s) URLs can be checked.',
    'too-long': 'That is longer than 300 characters. Paste only the endpoint URL.'
  };
  var form = document.getElementById('x402-form');
  var input = document.getElementById('x402-input');
  var status = document.getElementById('x402-status');
  var out = document.getElementById('x402-out');
  var button = form.querySelector('button[type="submit"]');

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === 'text') n.textContent = attrs[k]; else n.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { if (c != null) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  var code = function (t) { return el('code', { text: String(t) }); };
  function row(label, value) { return el('tr', {}, [el('th', { scope: 'row', text: label }), el('td', {}, [value])]); }

  async function getJson(param, value) {
    var r = await fetch(API + '?' + param + '=' + encodeURIComponent(value), { credentials: 'omit', headers: { accept: 'application/json' } });
    if (!r.ok && r.status !== 404) throw new Error('HTTP ' + r.status);
    return r.json();
  }

  /** One table per published option: network, asset, amount, payTo. `p` is a payment object as the API returns it. */
  function termsNode(title, p, date) {
    var box = el('section', { class: 'check-result' }, [el('h2', { text: title + (date ? ' (' + date + ')' : '') })]);
    if (!p || !p.options || !p.options.length) { box.appendChild(el('p', { class: 'check-note', text: 'No payment terms on record.' })); return box; }
    var proto = p.protocol === 'x402' ? 'x402' + (p.version != null ? ' v' + p.version : '') : (p.protocol || 'payment offer');
    box.appendChild(el('p', { class: 'check-note' }, ['Protocol: ', code(proto), p.source ? ' · read from the ' + String(p.source).replace(/_/g, ' ') : '']));
    p.options.slice(0, 5).forEach(function (o, i) {
      var amount = o.amount != null ? o.amount + (o.asset_symbol ? ' ' + o.asset_symbol : '') : (o.amount_raw != null ? o.amount_raw + ' (smallest unit)' : 'not published');
      var t = el('div', { class: 'md-scroll' }, [el('table', {}, [el('tbody', {}, [
        row('Option', document.createTextNode(String(i + 1) + (o.scheme ? ' · scheme ' + o.scheme : ''))),
        row('Network', code(o.network || 'not published')),
        row('Asset', code(o.asset || 'not published')),
        row('Amount', document.createTextNode(amount)),
        row('payTo', code(o.pay_to || 'not published')),
        row('Resource', code(o.resource || p.resource || '')),
        row('Max timeout', document.createTextNode(o.max_timeout_seconds != null ? o.max_timeout_seconds + ' s' : 'not published'))
      ])])]);
      box.appendChild(t);
    });
    return box;
  }

  /** "2027-01-03 (vs 2027-01-02): payTo changed 0xA -> 0xB" from the API's change object. Facts, no judgement. */
  function changeText(c) {
    var d = (c.date || '') + (c.previous_date ? ' (vs ' + c.previous_date + ')' : '') + ': ';
    var list = function (a) { return a && a.length ? a.join(', ') : 'none'; };
    var what = String(c.kind || 'change').replace(/_/g, ' ');
    if (c.from || c.to) return d + what + ' ' + list(c.from) + ' -> ' + list(c.to);
    if (c.amount_from != null || c.amount_to != null) return d + what + ' ' + c.amount_from + ' -> ' + c.amount_to + (c.percent != null ? ' (' + (c.percent > 0 ? '+' : '') + c.percent + '%)' : '');
    return d + what;
  }

  function changesNode(changes) {
    if (!changes || !changes.length) return el('p', { class: 'check-note', text: 'Changes on record: none.' });
    var ul = el('ul', {});
    changes.slice(-10).forEach(function (c) { ul.appendChild(el('li', { text: changeText(c) })); });
    return el('div', {}, [el('p', { class: 'check-note', text: 'Changes on record:' }), ul]);
  }

  function render(value, res, srv) {
    out.textContent = '';
    var any = false;
    if (res && res.found && res.resources && res.resources.length) {
      any = true;
      res.resources.slice(0, 3).forEach(function (r) {
        out.appendChild(termsNode('Terms the endpoint published on our check', r.payment, r.payment_date));
        out.appendChild(termsNode('Terms listed in the Coinbase x402 Bazaar catalog', r.listing, r.last_listed));
        out.appendChild(changesNode(r.payment_changes));
        (r.pay_to_shared || []).forEach(function (s) {
          out.appendChild(el('p', { class: 'check-note' }, ['payTo ', code(s.pay_to), ' also appears on ' + s.resources + ' listed resources on ' + s.hosts + ' hosts.']));
        });
      });
    }
    var s = srv && srv.found ? srv.server : null;
    if (s && (s.payment || s.last_status === 'payment_required')) {
      any = true;
      out.appendChild(termsNode('Terms this MCP server published on our daily scan', s.payment, s.last_scanned));
      out.appendChild(changesNode(s.payment_changes));
      if (s.page_url) out.appendChild(el('p', { class: 'check-note' }, ['Server page: ', el('a', { href: s.page_url, text: s.page_url })]));
    }
    if (!any) {
      out.appendChild(el('p', { class: 'check-note' }, ['Not on record: ', code(value), ' is not in the Coinbase x402 Bazaar catalog or our MCP server scan as a payment-required endpoint. No data either way, not a warning.']));
    }
    out.appendChild(el('p', { class: 'check-note' }, ['Same facts as JSON: ', code('GET ' + API + '?resource=' + encodeURIComponent(value)), ' and ', code('GET ' + API + '?server=' + encodeURIComponent(value)), '. Source: Frontier Builder — https://frontierbuilder.ai']));
  }

  async function run(raw) {
    var c = sanitizeEndpointInput(raw);
    if (c.error) { status.textContent = ERRORS[c.error]; out.textContent = ''; return; }
    status.textContent = (c.removed.length ? 'Removed before sending: ' + c.removed.join(', ') + '. ' : '') + 'Looking up ' + c.value + '…';
    button.disabled = true; out.setAttribute('aria-busy', 'true');
    try {
      var both = await Promise.all([getJson('resource', c.value).catch(function () { return null; }), getJson('server', c.value).catch(function () { return null; })]);
      if (!both[0] && !both[1]) throw new Error('no answer');
      render(c.value, both[0], both[1]);
      status.textContent = (c.removed.length ? 'Removed before sending: ' + c.removed.join(', ') + '. ' : '') + 'Facts for ' + c.value + '.';
      history.replaceState(null, '', '/check/x402/?url=' + encodeURIComponent(c.value));
    } catch (e) {
      status.textContent = 'The lookup did not answer (' + e.message + '). Try again, or use the JSON API below.';
    } finally { button.disabled = false; out.setAttribute('aria-busy', 'false'); }
  }

  form.addEventListener('submit', function (ev) { ev.preventDefault(); run(input.value); });
  document.querySelectorAll('[data-x402-example]').forEach(function (b) {
    b.addEventListener('click', function () { input.value = b.getAttribute('data-x402-example'); run(input.value); });
  });
  var q = new URLSearchParams(location.search).get('url');
  if (q) { input.value = q; run(q); }
})();
