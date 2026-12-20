// Pequeno realce de navegação por hash (sem dependências)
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
