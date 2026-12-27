// Recount "in N days" and the 30-day highlight against the visitor's date, so the static page
// stays correct between data updates. The server-rendered HTML is the no-JS fallback.
(function () {
  var DAY = 86400000;
  var now = new Date();
  var today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  var iso = new Date(today).toISOString().slice(0, 10);
  var n30 = 0, n90 = 0;
  document.querySelectorAll('.dl-item[data-date]').forEach(function (li) {
    var d = Math.round((Date.parse(li.getAttribute('data-date') + 'T00:00:00Z') - today) / DAY);
    li.classList.toggle('dl-soon', d >= 0 && d <= 30);
    li.classList.toggle('dl-past', d < 0);
    var w = li.querySelector('.dl-when');
    if (w) w.textContent = d < 0 ? (-d) + (d === -1 ? ' day ago' : ' days ago') : d === 0 ? 'today' : 'in ' + d + (d === 1 ? ' day' : ' days');
    if (d >= 0 && d <= 30) n30++;
    if (d >= 0 && d <= 90) n90++;
  });
  var c30 = document.querySelector('.dl-count-30'), c90 = document.querySelector('.dl-count-90');
  if (c30) c30.textContent = n30;
  if (c90) c90.textContent = n90;
  var s = document.querySelector('.dl-status');
  if (s) s.textContent = 'Days are counted from today (' + iso + '). Highlighted: within 30 days. Past dates are dimmed.';
})();
