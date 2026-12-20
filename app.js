// Realce de navegação por hash (sem dependências)
(function () {
  function markHash() {
    var hash = location.hash.replace('#', '');
    document.querySelectorAll('[data-section]').forEach(function (el) {
      el.classList.toggle('is-target', el.id === hash);
    });
  }
  window.addEventListener('hashchange', markHash);
  markHash();
})();

// Páginas de app: atualiza versão e links a partir da Release mais recente.
// Se a API falhar, o conteúdo estático já presente continua válido.
(function () {
  var prefix = document.body.getAttribute('data-release-prefix');
  if (!prefix) return;

  function set(sel, text) {
    document.querySelectorAll(sel).forEach(function (el) { el.textContent = text; });
  }
  function setHref(sel, url) {
    document.querySelectorAll(sel).forEach(function (el) { el.href = url; });
  }

  fetch('https://api.github.com/repos/fabiowltrck/zpn-apps/releases?per_page=100')
    .then(function (r) { return r.ok ? r.json() : Promise.reject(); })
    .then(function (list) {
      var wanted = prefix + '-v';
      var rel = list.find(function (x) { return x.tag_name && x.tag_name.indexOf(wanted) === 0; });
      if (!rel) return;
      var version = rel.tag_name.slice(wanted.length);
      set('[data-field="version"]', 'v' + version);

      var assets = rel.assets || [];
      var appimage = assets.find(function (a) { return /\.AppImage$/.test(a.name); });
      var sha = assets.find(function (a) { return /\.AppImage\.sha256$/.test(a.name); });
      if (appimage) setHref('[data-field="download"]', appimage.browser_download_url);
      if (sha) setHref('[data-field="hash"]', sha.browser_download_url);
    })
    .catch(function () { /* mantém links estáticos */ });
})();
