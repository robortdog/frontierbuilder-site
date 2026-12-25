/*
 * Agent Driver's License: card renderer. Draws a summary from parser.js onto
 * a 1200x675 canvas (the X / Twitter large-image size). No network, no fonts
 * to download: system fonts only.
 */
(function (root) {
  'use strict';

  var W = 1200, H = 675;
  var C = {
    bg: '#07090E', card: '#0F1420', card2: '#141B2B', line: '#1E2638',
    text: '#E8EDF5', muted: '#8D97AB', accent: '#22D3EE', warn: '#FBBF24'
  };
  var SANS = '"Inter", "Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif';
  var MONO = 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';

  function compact(n) {
    if (n == null) return '—';
    var a = Math.abs(n);
    if (a >= 1e9) return (n / 1e9).toFixed(a >= 1e10 ? 1 : 2).replace(/\.?0+$/, '') + 'B';
    if (a >= 1e6) return (n / 1e6).toFixed(a >= 1e7 ? 1 : 2).replace(/\.?0+$/, '') + 'M';
    if (a >= 1e4) return (n / 1e3).toFixed(a >= 1e5 ? 0 : 1).replace(/\.0$/, '') + 'K';
    return n.toLocaleString('en-US');
  }

  function duration(ms) {
    if (!ms) return '—';
    var m = Math.round(ms / 60000);
    if (m < 60) return m + ' min';
    var h = Math.floor(m / 60), r = m % 60;
    return h + 'h ' + (r < 10 ? '0' : '') + r + 'm';
  }

  function hourLabel(h) {
    if (h == null) return '—';
    var next = (h + 1) % 24;
    var f = function (x) { return (x < 10 ? '0' : '') + x + ':00'; };
    return f(h) + '–' + f(next);
  }

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function fit(ctx, text, maxW) {
    text = String(text);
    if (ctx.measureText(text).width <= maxW) return text;
    while (text.length > 1 && ctx.measureText(text + '…').width > maxW) text = text.slice(0, -1);
    return text + '…';
  }

  // Small stable hash for the license number and the barcode pattern. It is
  // derived from the numbers on the card, so the same data gives the same card.
  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  function prettyModel(m) {
    if (!m) return '—';
    return m.replace(/^claude-/, 'Claude ').replace(/-(\d+)-(\d+)(?=$|-)/, ' $1.$2')
      .replace(/^Claude (opus|sonnet|haiku|fable)/i, function (_, n) { return 'Claude ' + n.charAt(0).toUpperCase() + n.slice(1); })
      .replace(/-\d{8}$/, '');
  }

  function sourcesLabel(s) {
    var out = [];
    if (s.sources.claude) out.push('Claude Code');
    if (s.sources.codex) out.push('Codex');
    return out.length ? out.join(' + ') : '—';
  }

  function drawClock(ctx, cx, cy, r, hours, peak) {
    var max = Math.max.apply(null, hours.concat([1]));
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = C.line; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2); ctx.stroke();
    for (var h = 0; h < 24; h++) {
      var a0 = (h / 24) * Math.PI * 2 - Math.PI / 2 + 0.02;
      var a1 = ((h + 1) / 24) * Math.PI * 2 - Math.PI / 2 - 0.02;
      var inner = r * 0.36;
      var outer = inner + (r * 0.98 - inner) * (hours[h] / max);
      if (!hours[h]) outer = inner + 3;
      ctx.beginPath();
      ctx.arc(0, 0, outer, a0, a1);
      ctx.arc(0, 0, inner, a1, a0, true);
      ctx.closePath();
      ctx.fillStyle = peak && h === peak.hour ? C.accent : hours[h] ? 'rgba(34, 211, 238, .38)' : '#1A2233';
      ctx.fill();
    }
    ctx.fillStyle = C.muted; ctx.font = '600 13px ' + MONO; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var lbl = [[0, '00'], [6, '06'], [12, '12'], [18, '18']];
    lbl.forEach(function (l) {
      var a = (l[0] / 24) * Math.PI * 2 - Math.PI / 2;
      ctx.fillText(l[1], Math.cos(a) * (r + 16), Math.sin(a) * (r + 16));
    });
    ctx.restore();
  }

  /**
   * @param canvas HTMLCanvasElement (resized to 1200x675)
   * @param s summary from AgentLicenseParser.summarize
   * @param opts {sample?: boolean, issued?: string (YYYY-MM-DD)}
   */
  function draw(canvas, s, opts) {
    opts = opts || {};
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');
    var yearLabel = s.year == null ? 'ALL-TIME' : String(s.year);

    // background
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
    var g = ctx.createRadialGradient(980, -60, 20, 980, -60, 760);
    g.addColorStop(0, 'rgba(34, 211, 238, .16)'); g.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    // card body
    var X = 40, Y = 36, CW = W - 80, CH = H - 72;
    rr(ctx, X, Y, CW, CH, 26);
    ctx.fillStyle = C.card; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#26324A'; ctx.stroke();

    // header band
    ctx.save();
    rr(ctx, X, Y, CW, CH, 26); ctx.clip();
    var hg = ctx.createLinearGradient(X, 0, X + CW, 0);
    hg.addColorStop(0, '#0E2A33'); hg.addColorStop(1, '#101828');
    ctx.fillStyle = hg; ctx.fillRect(X, Y, CW, 92);
    ctx.fillStyle = C.accent; ctx.fillRect(X, Y + 92, CW, 3);
    // faint guilloche lines
    ctx.strokeStyle = 'rgba(34, 211, 238, .06)'; ctx.lineWidth = 1;
    for (var k = 0; k < 14; k++) {
      ctx.beginPath();
      for (var xx = X; xx <= X + CW; xx += 8) {
        var yy = Y + 150 + k * 34 + Math.sin(xx / 70 + k) * 10;
        if (xx === X) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
      }
      ctx.stroke();
    }
    ctx.restore();

    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    ctx.fillStyle = C.accent; ctx.font = '700 16px ' + MONO;
    ctx.fillText('AGENT MOTOR VEHICLES · CLASS ' + sourcesLabel(s).toUpperCase(), X + 34, Y + 36);
    ctx.fillStyle = C.text; ctx.font = '800 38px ' + SANS;
    ctx.fillText(yearLabel + ' AGENT DRIVER’S LICENSE', X + 34, Y + 76);

    var lic = 'FB-' + yearLabel.replace('ALL-TIME', 'ALL') + '-' +
      ('000000' + (hash([s.sessions, s.messages.total, s.tokens.total, s.activeDays].join('|')) % 1000000)).slice(-6);
    ctx.textAlign = 'right'; ctx.fillStyle = C.muted; ctx.font = '600 14px ' + MONO;
    ctx.fillText('LICENSE NO.', X + CW - 34, Y + 36);
    ctx.fillStyle = C.text; ctx.font = '700 24px ' + MONO;
    ctx.fillText(lic, X + CW - 34, Y + 70);
    ctx.textAlign = 'left';

    // "photo": 24h activity clock
    var PX = X + 34, PY = Y + 122, PW = 300, PH = 360;
    rr(ctx, PX, PY, PW, PH, 18); ctx.fillStyle = C.card2; ctx.fill();
    ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.stroke();
    drawClock(ctx, PX + PW / 2, PY + 158, 112, s.hours || new Array(24).fill(0), s.peakHour);
    ctx.textAlign = 'center';
    ctx.fillStyle = C.muted; ctx.font = '600 13px ' + MONO;
    ctx.fillText('PEAK HOUR', PX + PW / 2, PY + 316);
    ctx.fillStyle = C.text; ctx.font = '700 24px ' + SANS;
    ctx.fillText(s.peakHour ? hourLabel(s.peakHour.hour) : '—', PX + PW / 2, PY + 345);
    ctx.textAlign = 'left';

    // fields
    var FX = PX + PW + 40, FY = PY + 4;
    var colW = (X + CW - 34 - FX) / 3;
    var tokenVal = s.tokens.total ? (s.tokens.reported ? '' : '~') + compact(s.tokens.total) : '—';
    var fields = [
      ['SESSIONS', compact(s.sessions)],
      ['ACTIVE DAYS', compact(s.activeDays)],
      ['MESSAGES', compact(s.messages.total)],
      ['TOKENS' + (s.tokens.estimated ? (s.tokens.reported ? ' (PART EST.)' : ' (ESTIMATED)') : ''), tokenVal],
      ['LONGEST SESSION', duration(s.longestSession && s.longestSession.ms)],
      ['FAVORITE MODEL', prettyModel(s.favoriteModel && s.favoriteModel.name)]
    ];
    fields.forEach(function (f, i) {
      var cx = FX + (i % 3) * colW, cy = FY + Math.floor(i / 3) * 104;
      ctx.fillStyle = C.muted; ctx.font = '600 13px ' + MONO;
      ctx.fillText(fit(ctx, f[0], colW - 16), cx, cy + 16);
      ctx.fillStyle = C.text;
      ctx.font = (i === 5 ? '700 26px ' : '800 40px ') + SANS;
      ctx.fillText(fit(ctx, f[1], colW - 16), cx, cy + (i === 5 ? 56 : 62));
    });

    // tools (+ optional phrase)
    var TY = FY + 222;
    ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(FX, TY - 14); ctx.lineTo(X + CW - 34, TY - 14); ctx.stroke();
    ctx.fillStyle = C.muted; ctx.font = '600 13px ' + MONO;
    ctx.fillText('ENDORSEMENTS · MOST-USED TOOLS', FX, TY + 12);
    var tx = FX, ty = TY + 30;
    ctx.font = '600 17px ' + MONO;
    (s.topTools || []).slice(0, 4).forEach(function (t) {
      var label = fit(ctx, t.name, 220) + '  ' + compact(t.count);
      var w = ctx.measureText(label).width + 26;
      if (tx + w > X + CW - 34) return;
      rr(ctx, tx, ty, w, 36, 10); ctx.fillStyle = '#0B0F18'; ctx.fill();
      ctx.strokeStyle = '#2A3550'; ctx.stroke();
      ctx.fillStyle = C.text; ctx.fillText(label, tx + 13, ty + 24);
      tx += w + 10;
    });
    if (!(s.topTools || []).length) { ctx.fillStyle = C.muted; ctx.fillText('—', tx, ty + 24); }

    if (s.phrases && s.phrases.length) {
      var ph = s.phrases[0];
      ctx.fillStyle = C.muted; ctx.font = '600 13px ' + MONO;
      ctx.fillText('MOST REPEATED PROMPT', FX, TY + 100);
      ctx.fillStyle = C.warn; ctx.font = '700 22px ' + SANS;
      ctx.fillText(fit(ctx, '“' + ph.text + '”  ×' + ph.count, X + CW - 34 - FX), FX, TY + 130);
    }

    // footer: barcode, issued, watermark
    var BY = Y + CH - 56;
    var hv = hash(lic + s.lines);
    ctx.fillStyle = '#3A4766';
    for (var b = 0, bx = PX; bx < PX + 300; b++) {
      var bw = 1 + ((hv >>> (b % 29)) & 3);
      if (b % 2 === 0) ctx.fillRect(bx, BY, bw, 30);
      bx += bw + 1;
    }
    ctx.fillStyle = C.muted; ctx.font = '600 13px ' + MONO;
    var range = s.firstDay ? s.firstDay + ' → ' + s.lastDay : 'no activity found';
    ctx.fillText('ISSUED ' + (opts.issued || new Date().toISOString().slice(0, 10)) + '  ·  DATA ' + range, FX, BY + 20);

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(232, 237, 245, .55)'; ctx.font = '600 15px ' + SANS;
    ctx.fillText('frontierbuilder.ai', X + CW - 34, BY + 20);
    ctx.textAlign = 'left';

    if (opts.sample) {
      ctx.save();
      ctx.translate(W - 230, H - 168);
      ctx.rotate(-0.12);
      ctx.strokeStyle = C.warn; ctx.lineWidth = 3;
      rr(ctx, -150, -34, 300, 68, 10); ctx.stroke();
      ctx.fillStyle = C.warn; ctx.font = '800 26px ' + SANS; ctx.textAlign = 'center';
      ctx.fillText('SAMPLE DATA', 0, -2);
      ctx.font = '600 13px ' + MONO;
      ctx.fillText('synthetic fixtures, not a real user', 0, 22);
      ctx.restore();
    }
    return canvas;
  }

  root.AgentLicenseCard = { draw: draw, compact: compact, duration: duration, hourLabel: hourLabel, prettyModel: prettyModel, WIDTH: W, HEIGHT: H };
})(typeof self !== 'undefined' ? self : this);
