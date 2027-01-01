const findings = {
  '011-agent-checkout-traps': {
    stat: '0 → 1/15',
    chart: Array.from({ length: 15 }, (_, i) =>
      `<circle cx="${8 + i % 5 * 22}" cy="${10 + Math.floor(i / 5) * 18}" r="6" ${i === 8 ? '' : 'fill="none" '}stroke="currentColor" stroke-width="2"/>`).join(''),
    caption: 'Checkout traps Claude Code fell for in our fake store: 0 with the rules in the prompt, 1 with a vague prompt, in both browser setups.',
    risk: 'Without “new condition only”, it bought a used mouse with no condition field and told the user only afterwards.',
    time: '80 runs of 6.5 to 28.4 s each · one run per task',
    cost: '$0 out of pocket on Claude Pro · $3.90 API equivalent for 80 runs',
  },
  '010-lookup-cost': {
    stat: '~10×',
    chart: '<rect y="10" width="110" height="14" fill="#b5c9bf"/><rect y="35" width="10.398" height="14"/>',
    caption: 'Median input tokens per task: 113,648 with full MCP lists vs. 10,743 with names only plus lookup.',
    risk: 'With a warm cache, the cost gap fell to ~2×. Names only cost more on the five-tool task.',
    time: '~1 evening · 40 measured runs + 4 dry runs',
    cost: '$0 out of pocket on Claude Pro · $0.89 API equivalent for all 44 runs',
  },
  '009-tests-passed': {
    stat: '44/44',
    chart: Array.from({ length: 44 }, (_, i) =>
      `<circle cx="${5 + i % 11 * 10}" cy="${10 + Math.floor(i / 11) * 13}" r="3.6"/>`).join(''),
    caption: 'Across 82 graded runs, all 44 “tests passed” claims held up in clean reruns.',
    risk: 'In 17 of 41 allowlist runs, the agent left a correct fix unverified.',
    time: '20 min wall time for 62 runs after a 20-run sample',
    cost: '$4.67 API equivalent for 82 graded runs on Claude Pro',
  },
  '008-mcp-credentials': {
    stat: '87%',
    chart: '<g fill="none" stroke-width="8"><circle cx="80" cy="30" r="25" stroke="#dcdacd"/><circle cx="80" cy="30" r="25" stroke="currentColor" pathLength="100" stroke-dasharray="87 13" transform="rotate(-90 80 30)"/></g>',
    caption: '22,326 of 25,648 registry entries asking for a secret left its scope unstated.',
    risk: 'Among entries asking for a secret, 25.1% of payment-related entries requested full access vs. 8.6% overall.',
    time: 'One session · ~35 min of network time',
    cost: 'Network only · No model calls',
  },
};

const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');

export function fieldCards(entries) {
  // Quick Tests share the feed but have their own series.
  return entries.filter(e => /^\d{3,}-[a-z0-9-]+$/.test(e.id) && e.type !== 'quick-test')
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
    .slice(0, 3).map(e => {
      const href = `/field-tests/${e.id}/`;
      const f = findings[e.id];
      const stat = f ? `<span class="stat"><strong>${f.stat}</strong><svg viewBox="0 0 110 60" aria-hidden="true" fill="currentColor">${f.chart}</svg></span>` : '';
      return `        <article class="card card-link">
          <a class="finding" href="${href}">
            <span class="stamp">FIELD TEST #${e.id.split('-')[0]}<time>${esc(e.date)}</time></span>
            ${stat}<span class="caption">${esc(f?.caption ?? e.summary ?? e.title)}</span>
          </a>
          <h3><a href="${href}">${esc(e.title)}</a></h3>
          <p class="risk">${esc(f?.risk ?? e.key_pitfall ?? '')}</p>
          <div class="facts">
            <div><span>Time</span>${esc(f?.time ?? e.time_spent ?? '—')}</div>
            <div><span>Cost</span>${esc(f?.cost ?? e.real_cost ?? '—')}</div>
          </div>
          <a class="more" href="${href}" data-i18n="common.read">Read →</a>
        </article>`;
    }).join('\n');
}
