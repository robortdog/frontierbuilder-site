// Shared site chrome: the top nav (three sections: Check, Data, Tests) and the footer links.
// One source for every page: the page generators (build-mcp-servers, build-state, build-deadlines,
// corrections) import it, and scripts/apply-site-chrome.mjs writes it into the hand-written pages.
// The nav is plain HTML: each section is a <details> menu, so it opens without JavaScript, by keyboard
// and on touch screens. No URL changes: every item links a page that already exists, or a section of one.

/** Cache key for /styles.css (the nav and footer styles live there). Bump when styles.css changes. */
export const STYLES_VERSION = "nav0102";

export const SECTIONS = [
  {
    label: "Check",
    line: "Check before your agent connects or pays.",
    items: [
      ["/check/", "Server check"],
      ["/check/config/", "Config check"],
      ["/check/#diagnose", "Connection diagnosis"],
      ["/check/#payment", "Payment endpoint check (coming soon)"],
      ["/check/#ci", "GitHub Action and CI rules"],
      ["/check/#install", "MCP install"],
      ["/tools/", "All check tools"],
    ],
    // Paths (prefixes) that belong to this section, for aria-current and the open-section marker.
    owns: ["/check/", "/tools/"],
  },
  {
    label: "Data",
    line: "Our daily scan and the sources behind it, as pages, files and feeds.",
    items: [
      ["/open-data/", "Data overview"],
      ["/state/", "State of remote MCP servers"],
      ["/mcp/servers/", "Servers"],
      ["/downloads/", "Downloads (JSON and CSV)"],
      ["/open-data/#feeds", "RSS feeds"],
      ["/weekly/", "Weekly change report"],
      ["/tools/mcp-drift/", "Tool changes by server"],
      ["/mcp/servers/down/", "Down list"],
      ["/radar/", "Radar"],
      ["/deadlines/", "Deadlines"],
    ],
    owns: ["/open-data/", "/state/", "/mcp/", "/downloads/", "/weekly/", "/tools/mcp-drift/", "/radar/", "/deadlines/"],
  },
  {
    label: "Tests",
    line: "We run the tools ourselves and publish what happened.",
    items: [
      ["/tests/", "Tests overview"],
      ["/deep-tests/", "Deep tests"],
      ["/field-tests/", "Field tests"],
      ["/tests/#method", "Method"],
      ["/guides/", "Guides"],
    ],
    owns: ["/tests/", "/deep-tests/", "/field-tests/", "/guides/", "/tools/agent-harness-starter/", "/tools/agent-license/"],
  },
];

/** The section a path belongs to (longest matching prefix wins, so /tools/mcp-drift/ is Data). */
export function sectionFor(path) {
  let best = null, len = 0;
  for (const s of SECTIONS) for (const p of s.owns) if (path.startsWith(p) && p.length > len) { best = s; len = p.length; }
  return best;
}

/**
 * The <nav> element. `kind` is "topbar" (class "nav nav-sub", generated pages) or "home" (class "sections",
 * the pages with the large masthead). `path` is the page's own path, e.g. "/state/".
 */
export function navHtml(path = "/", kind = "topbar", indent = "      ") {
  const cls = kind === "home" ? "sections site-nav" : "nav nav-sub site-nav";
  const current = sectionFor(path);
  const lines = [`${indent}<nav class="${cls}" aria-label="Sections">`];
  for (const s of SECTIONS) {
    lines.push(`${indent}  <details class="nav-group" name="site-nav"${s === current ? ' data-current=""' : ""}>`);
    lines.push(`${indent}    <summary>${s.label}</summary>`);
    lines.push(`${indent}    <div class="nav-menu">`);
    lines.push(`${indent}      <p class="nav-line">${s.line}</p>`);
    for (const [href, label] of s.items) lines.push(`${indent}      <a href="${href}"${href === path ? ' aria-current="page"' : ""}>${label}</a>`);
    lines.push(`${indent}    </div>`);
    lines.push(`${indent}  </details>`);
  }
  lines.push(`${indent}</nav>`);
  return lines.join("\n");
}

export const CLAIM_URL = "https://github.com/robortdog/frontierbuilder-site/issues/new?template=claim-server.yml";
export const LICENCE_URL = "https://creativecommons.org/licenses/by/4.0/";

const FOOTER_ITEMS = [
  '<a href="/">frontierbuilder.ai</a>',
  '<a href="mailto:hi@frontierbuilder.ai">hi@frontierbuilder.ai</a>',
  '<a href="/open-data/#feeds">RSS</a>',
  '<a href="/llms.txt">/llms.txt</a>',
  '<a href="/support/">Support</a>',
  '<a href="/corrections/">Corrections</a>',
  '<a href="/privacy/">Privacy</a>',
  `<a href="/corrections/#claim">Claim your server</a>`,
  `<a href="${LICENCE_URL}">Licence: CC BY 4.0</a>`,
  '<a href="https://x.com/robortdog" target="_blank" rel="noopener">X @robortdog</a>',
];

/** The footer <ul class="footer-links"> list, the same on every page. */
export function footerLinksHtml(indent = "      ") {
  return [`${indent}<ul class="footer-links">`, ...FOOTER_ITEMS.map((a) => `${indent}  <li>${a}</li>`), `${indent}</ul>`].join("\n");
}

const NAV_RE = /^([ \t]*)<nav class="(?:nav nav-sub|sections)(?: site-nav)?" aria-label="Sections">[\s\S]*?<\/nav>/m;
const FOOT_RE = /^([ \t]*)<ul class="footer-links">[\s\S]*?<\/ul>/m;
const CSS_RE = /href="\/styles\.css\?v=[^"]*"/g;

/** Rewrites nav, footer links and the styles.css cache key in one page. Returns the new HTML (unchanged if none found). */
export function applyChrome(html, path) {
  let out = html;
  const kind = /<nav class="sections/.test(html) ? "home" : "topbar";
  out = out.replace(NAV_RE, (_, ind) => navHtml(path, kind, ind));
  out = out.replace(FOOT_RE, (_, ind) => footerLinksHtml(ind));
  out = out.replace(CSS_RE, `href="/styles.css?v=${STYLES_VERSION}"`);
  return out;
}
