// Runs before first paint so the page never flashes the wrong theme. External file, so the strict CSP allows it.
(function () {
  var t = localStorage.getItem('sv_theme') || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  document.documentElement.dataset.theme = t;
})();
