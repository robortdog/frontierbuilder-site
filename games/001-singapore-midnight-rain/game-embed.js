// Loads the game iframe only when the visitor asks for it (about 18 MB).
(function () {
  var btn = document.getElementById('start');
  var stage = document.getElementById('stage');
  if (!btn || !stage) return;
  btn.addEventListener('click', function () {
    var f = document.createElement('iframe');
    f.src = 'play/';
    f.title = 'Singapore Midnight Rain, playable game';
    f.setAttribute('allow', 'fullscreen; autoplay');
    f.setAttribute('allowfullscreen', '');
    stage.textContent = '';
    stage.appendChild(f);
    f.addEventListener('load', function () { try { f.contentWindow.focus(); } catch (e) {} f.focus(); });
  });
})();
