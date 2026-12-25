/* global AgentLicenseParser, AgentLicenseCard */
(async function () {
  var q = new URLSearchParams(location.search);
  var stats = AgentLicenseParser.createStats({ utc: q.get('utc') === '1' });
  var names = await (await fetch('../sample/index.json')).json();
  for (var i = 0; i < names.length; i++) {
    AgentLicenseParser.parseText(stats, await (await fetch('../sample/' + names[i])).text(), names[i]);
  }
  var s = AgentLicenseParser.summarize(stats, { year: 2026, includePhrases: q.get('phrases') === '1' });
  AgentLicenseCard.draw(document.getElementById('c'), s, { sample: true, issued: q.get('issued') || undefined });
  document.title = 'done';
})();
