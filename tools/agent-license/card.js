/*
 * Agent Driver's License: card renderer. Draws a summary from parser.js onto
 * a 1200x675 canvas (the X / Twitter large-image size). No network, no fonts
 * to download: system fonts only.
 */
(function (root) {
  'use strict';

  var W = 1200, H = 675;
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

  var ink = '#101e40', blue = '#1645ce', paper = '#fff6df', orange = '#ff602c';
  var heavy = 'Impact, "Arial Black", sans-serif', mono = 'Consolas, monospace';

  // Screen-printed racing helmet, in local portrait coordinates.
  function portrait(c) {
    c.save();
    c.translate(30, 128);
    c.beginPath(); c.rect(0, 0, 400, 471); c.clip();
    function paint(color, path, edge) {
      var shape = new Path2D(path);
      c.fillStyle = color; c.fill(shape);
      if (edge) { c.strokeStyle = ink; c.lineWidth = edge; c.stroke(shape); }
    }
    function disc(x, y, r, color) {
      c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI); c.fillStyle = color; c.fill();
    }
    c.lineJoin = 'round';
    c.fillStyle = orange; c.fillRect(0, 0, 400, 471);
    for (var y = 0; y < 300; y += 6) {
      for (var x = y % 12; x < 400; x += 8) disc(x, y, 2 - y / 160, '#d43820');
    }
    disc(206, 196, 175, '#ffcc63');
    for (var i = 0; i < 20; i++) {
      c.fillStyle = orange; c.fillRect(0, 92 + i * 13, 400, 1 + i / 2);
    }
    paint(blue, 'M0 247L49 189 95 222 305 232 370 155 400 186V471H0Z');
    paint(ink, 'M0 282L68 223 115 290 327 260 400 207V471H0Z');
    paint(paper, 'M368 153L385 173 370 167 354 181Z M45 43L49 61 67 65 49 69 45 87 41 69 23 65 41 61Z M354 27L357 39 369 42 357 45 354 57 351 45 339 42 351 39Z');
    // Suit and collar
    paint(blue, 'M-10 471Q4 372 104 351L126 316 265 305 287 354Q371 376 406 471Z', 10);
    paint(paper, 'M6 432Q31 380 107 366L129 389Q69 398 51 471H20L42 421Z M294 372Q353 389 383 456L339 428Z');
    paint(ink, 'M95 361L121 309 270 317 308 381 237 462Z');
    paint(orange, 'M104 365L221 438 195 443 77 375Z M296 391L310 401 266 458Z');
    // Shell, enamel stripes, visor and terminal reflection
    paint(paper, 'M93 321Q39 260 58 156C77 42 233 4 306 99Q343 142 332 224L346 277 300 350 220 374Z', 10);
    paint(blue, 'M96 315Q48 256 64 165Q73 110 134 81Q69 155 127 249L213 364Z');
    paint(orange, 'M135 160Q143 93 218 63L253 72Q188 96 175 155Z M188 150Q201 106 265 77L277 83Q227 111 217 148Z');
    paint(ink, 'M116 189Q122 135 305 126Q342 129 349 203L327 260 206 288 139 249Z', 7);
    paint(blue, 'M151 185Q188 146 309 138L326 159Q239 148 151 201Z M178 238L225 261 319 242 331 218 318 258 216 279Z');
    paint('#83f5ff', 'M213 197L224 186 244 203 223 230 212 223 227 205Z M258 215L290 211 289 223 257 227Z');
    paint(paper, 'M158 266L222 296 330 259 351 284 319 343 232 372 155 325Z', 8);
    paint(blue, 'M170 284L222 312 241 360 175 324Z');
    paint(ink, 'M259 308L333 284 311 326 266 341Z');
    for (i = 0; i < 3; i++) paint(orange, 'M' + (269 + i * 17) + ' ' + (314 - i * 5) + 'l9 -3 -4 18 -8 3Z');
    disc(120, 231, 54, ink); disc(120, 231, 45, paper);
    disc(120, 231, 35, blue); disc(120, 231, 22, ink);
    paint(orange, 'M125 205L102 235H117L114 256 139 224H124Z');
    c.restore();
  }

  function draw(canvas, s, opts) {
    opts = opts || {};
    canvas.width = W; canvas.height = H;
    var c = canvas.getContext('2d');
    c.font = '78px ' + heavy;
    var condensed = c.measureText('2026').width < 170;
    var year = s.year == null ? 'ALL-TIME' : String(s.year);
    var serial = hash([s.sessions, s.messages.total, s.tokens.total, s.activeDays].join('|'));
    var lic = 'FB-' + year.replace('ALL-TIME', 'ALL') + '-' + ('000000' + serial % 1000000).slice(-6);
    function rect(x, y, w, h, color) {
      c.fillStyle = color; c.fillRect(x, y, w, h);
    }
    function label(str, x, y, size, width, color, font) {
      c.font = (font === heavy && condensed ? '400 ' : 'bold ') + size + 'px ' + (font || 'Arial, sans-serif');
      c.fillStyle = color || ink;
      c.fillText(String(str), x, y, width);
    }
    rect(0, 0, W, H, paper);
    // Guilloche across the stock
    c.strokeStyle = 'rgba(22,69,206,.10)';
    for (var i = 0; i < 90; i++) {
      c.beginPath();
      for (var x = 430; x <= W; x += 3) {
        c.lineTo(x, 120 + i * 6 + 24 * Math.sin(x / 56 + i / 7) * Math.sin(x / 95));
      }
      c.stroke();
    }
    rect(0, 0, W, 108, blue);
    label(year, 29, 83, 78, 179, '#ffce65', heavy);
    label('AGENT DRIVER’S LICENSE', 229, 83, 78, 813, paper, heavy);
    for (i = 0; i < 25; i++) {
      if (!(i % 2)) rect(1080 + i % 5 * 18, 9 + Math.floor(i / 5) * 18, 18, 18, paper);
    }
    portrait(c);
    rect(30, 531, 400, 68, ink);
    label('PEAK HOUR', 44, 573, 22, 128, '#ffce65');
    label(s.peakHour ? hourLabel(s.peakHour.hour) : '—', 186, 578, 36, 232, paper);

    var left = 462;
    label(sourcesLabel(s).toUpperCase(), left, 153, 25, 410, blue, mono);
    label(lic, 946, 153, 24, 224, ink, mono);
    function rule(y) { rect(left, y, 708, 2, ink); }
    rule(168);
    var t = s.tokens;
    var metrics = [
      ['SESSIONS', compact(s.sessions)], ['ACTIVE DAYS', compact(s.activeDays)],
      ['MESSAGES', compact(s.messages.total)],
      ['TOKENS' + (t.estimated ? (t.reported ? ' (PART EST.)' : ' (ESTIMATED)') : ''),
        t.total ? (t.reported ? '' : '~') + compact(t.total) : '—'],
      ['LONGEST SESSION', duration(s.longestSession && s.longestSession.ms)],
      ['FAVORITE MODEL', prettyModel(s.favoriteModel && s.favoriteModel.name)]
    ];
    metrics.forEach(function (field, j) {
      var x = [left, 686, 922][j % 3], y = j < 3 ? 202 : 336;
      var width = [210, 220, 248][j % 3];
      label(field[0], x, y, 22, width, blue);
      if (j === 5) {
        c.font = 'bold 32px Arial, sans-serif';
        label(fit(c, field[1], 320), x, y + 60, 32, width);
      } else {
        label(field[1], x, y + 76, j < 3 ? 82 : 70, width, ink, heavy);
      }
    });
    rule(296); rule(430);
    var phrase = s.phrases && s.phrases[0];
    var tools = (s.topTools || []).slice(0, 4);
    label('MOST-USED TOOLS', left, 465, 22, 300, blue);
    if (!tools.length) label('—', left, 507, 30, 80);
    tools.forEach(function (tool, j) {
      var cols = phrase ? tools.length : Math.min(2, tools.length);
      var w = 708 / cols;
      var x = left + j % cols * w, y = 504 + Math.floor(j / cols) * 46;
      var count = compact(tool.count);
      c.font = 'bold 26px ' + mono;
      var countWidth = Math.min(w * 0.42, c.measureText(count).width);
      c.font = 'bold 29px Arial, sans-serif';
      var available = w - countWidth - 23;
      var name = tool.name;
      // Keep the action visible when several tools share a long MCP prefix.
      if (c.measureText(name).width > available && name.indexOf('mcp__') === 0) {
        name = '…' + name.split('__').pop();
      }
      name = fit(c, name, available);
      var offset = c.measureText(name).width + 9;
      label(name, x, y, 29, w - countWidth - 23);
      label(count, x + offset, y, 26, countWidth, blue, mono);
    });
    if (phrase) {
      rule(520);
      label('MOST REPEATED PROMPT', left, 550, 21, 380, blue);
      c.font = 'bold 34px Arial, sans-serif';
      label('“' + fit(c, phrase.text, 547) + '”', left, 589, 34, 585);
      label('×' + compact(phrase.count), 1060, 589, 32, 108, blue);
    }
    rect(0, 617, W, 58, ink);
    var hv = hash(lic + s.lines);
    for (var b = 0, bx = 30; bx < 206; b++) {
      var bw = 1 + ((hv >>> (b % 29)) & 3);
      if (b % 2 === 0) rect(bx, 630, bw, 31, paper);
      bx += bw + 1;
    }
    label('ISSUED ' + (opts.issued || new Date().toISOString().slice(0, 10)), 230, 653, 18, 194, paper, mono);
    label(s.firstDay ? s.firstDay + ' → ' + s.lastDay : 'NO ACTIVITY', left, 653, 18, 306, paper, mono);
    if (opts.sample) {
      rect(793, 628, 179, 36, '#ffce65');
      label('SAMPLE DATA', 806, 653, 21, 153, ink);
    }
    label('frontierbuilder.ai', 1031, 652, 17, 139, paper);
    return canvas;
  }
  root.AgentLicenseCard = { draw: draw, compact: compact, duration: duration, hourLabel: hourLabel, prettyModel: prettyModel, WIDTH: W, HEIGHT: H };
})(typeof self !== 'undefined' ? self : this);
