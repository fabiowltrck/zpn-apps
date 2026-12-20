/* Projetos Z — interações do site (sem dependências) */
(function () {
  'use strict';

  /* ---------- tema ---------- */
  var root = document.documentElement;
  var saved = null;
  try { saved = localStorage.getItem('pz-theme'); } catch (e) {}
  var prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
  root.dataset.theme = saved || (prefersLight ? 'light' : 'dark');

  var themeBtn = document.getElementById('themeToggle');
  if (themeBtn) {
    themeBtn.setAttribute('aria-label', 'Alternar tema claro e escuro');
    themeBtn.addEventListener('click', function () {
      var next = root.dataset.theme === 'light' ? 'dark' : 'light';
      root.dataset.theme = next;
      try { localStorage.setItem('pz-theme', next); } catch (e) {}
    });
  }

  /* ---------- menu mobile ---------- */
  var nav = document.getElementById('siteNav');
  var navBtn = document.querySelector('[data-nav-toggle]');
  if (nav && navBtn) {
    navBtn.setAttribute('aria-expanded', 'false');
    navBtn.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      navBtn.setAttribute('aria-expanded', String(open));
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) {
        nav.classList.remove('open');
        navBtn.setAttribute('aria-expanded', 'false');
      }
    });
  }

  /* ---------- revelação ao rolar ---------- */
  var reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -40px' });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('in'); });
  }

  /* ---------- voltar ao topo ---------- */
  var topBtn = document.getElementById('backTop');
  function onScroll() {
    if (topBtn) topBtn.classList.toggle('show', window.scrollY > 420);
    var links = document.querySelectorAll('.header-nav a[href^="#"]');
    links.forEach(function (a) {
      var id = a.getAttribute('href').slice(1);
      var sec = document.getElementById(id);
      if (!sec) return;
      var r = sec.getBoundingClientRect();
      if (r.top < 130 && r.bottom > 130) {
        links.forEach(function (x) { x.classList.remove('is-active'); });
        a.classList.add('is-active');
      }
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  if (topBtn) topBtn.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });

  /* ---------- busca e filtros (hub) ---------- */
  var search = document.getElementById('appSearch');
  var cards = Array.prototype.slice.call(document.querySelectorAll('.app-card'));
  var chips = Array.prototype.slice.call(document.querySelectorAll('[data-filter]'));
  var empty = document.getElementById('emptyState');
  var count = document.getElementById('resultCount');
  var activeFilter = 'all';

  function applyFilters() {
    var q = search ? search.value.trim().toLowerCase() : '';
    var shown = 0;
    cards.forEach(function (card) {
      var hay = (card.getAttribute('data-name') || '') + ' ' +
                (card.getAttribute('data-description') || '') + ' ' +
                (card.getAttribute('data-tags') || '');
      var okFilter = activeFilter === 'all' || card.getAttribute('data-scope') === activeFilter;
      var okSearch = !q || hay.toLowerCase().indexOf(q) !== -1;
      var show = okFilter && okSearch;
      card.classList.toggle('hidden', !show);
      if (show) shown++;
    });
    if (empty) empty.classList.toggle('show', shown === 0);
    if (count) count.textContent = shown + (shown === 1 ? ' app' : ' apps');
  }
  chips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      activeFilter = chip.getAttribute('data-filter');
      chips.forEach(function (c) { c.classList.toggle('active', c === chip); });
      applyFilters();
    });
  });
  if (search) search.addEventListener('input', applyFilters);

  /* ---------- abas ---------- */
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.tab'));
  function selectTab(tab) {
    var name = tab.getAttribute('data-tab');
    tabs.forEach(function (t) {
      var active = t === tab;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.tab-panel').forEach(function (panel) {
      panel.classList.toggle('active', panel.getAttribute('data-panel') === name);
    });
  }
  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () { selectTab(tab); });
  });

  /* ---------- galeria / lightbox ---------- */
  var shots = Array.prototype.slice.call(document.querySelectorAll('.shot'));
  var lb = document.getElementById('lightbox');
  var lbImg = document.getElementById('lbImage');
  var lbCaption = document.getElementById('lbCaption');
  var lbIndex = document.getElementById('lbIndex');
  var current = 0;

  function renderLightbox() {
    if (!lbImg || !shots.length) return;
    var shot = shots[current];
    var img = shot.querySelector('img');
    lbImg.src = img.getAttribute('data-full') || img.src;
    lbImg.alt = img.alt || '';
    if (lbCaption) lbCaption.textContent = shot.getAttribute('data-caption') || '';
    if (lbIndex) lbIndex.textContent = (current + 1) + ' / ' + shots.length;
  }
  function openLightbox(i) {
    current = (i + shots.length) % shots.length;
    renderLightbox();
    if (lb) lb.classList.add('open');
    document.body.style.overflow = 'hidden';
  }
  function closeLightbox() {
    if (lb) lb.classList.remove('open');
    document.body.style.overflow = '';
  }
  shots.forEach(function (shot, i) {
    shot.setAttribute('tabindex', '0');
    shot.setAttribute('role', 'button');
    shot.setAttribute('aria-label', 'Ampliar captura: ' + (shot.getAttribute('data-caption') || 'captura'));
    shot.addEventListener('click', function () { openLightbox(i); });
    shot.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLightbox(i); }
    });
  });
  if (lb) {
    lb.addEventListener('click', function (e) { if (e.target === lb) closeLightbox(); });
    document.querySelectorAll('[data-lb-close]').forEach(function (b) { b.addEventListener('click', closeLightbox); });
    document.querySelectorAll('[data-lb-prev]').forEach(function (b) {
      b.addEventListener('click', function () { openLightbox(current - 1); });
    });
    document.querySelectorAll('[data-lb-next]').forEach(function (b) {
      b.addEventListener('click', function () { openLightbox(current + 1); });
    });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      closeLightbox();
      if (nav) { nav.classList.remove('open'); if (navBtn) navBtn.setAttribute('aria-expanded', 'false'); }
    }
    if (lb && lb.classList.contains('open')) {
      if (e.key === 'ArrowLeft') openLightbox(current - 1);
      if (e.key === 'ArrowRight') openLightbox(current + 1);
    }
    if (e.key === '/' && search && document.activeElement !== search) {
      var tag = (document.activeElement && document.activeElement.tagName) || '';
      if (tag !== 'INPUT' && tag !== 'TEXTAREA') { e.preventDefault(); search.focus(); }
    }
  });

  /* ---------- copiar hash ---------- */
  document.querySelectorAll('[data-copy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var target = document.querySelector(btn.getAttribute('data-copy'));
      if (!target) return;
      var text = target.textContent.trim();
      function done() {
        var old = btn.textContent;
        btn.textContent = 'Copiado ✓';
        setTimeout(function () { btn.textContent = old; }, 1600);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () {});
      } else {
        var ta = document.createElement('textarea');
        ta.value = text; document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); done(); } catch (err) {}
        document.body.removeChild(ta);
      }
    });
  });

  /* ---------- versão e links a partir das Releases ---------- */
  var scoped = Array.prototype.slice.call(document.querySelectorAll('[data-release-prefix]'));
  if (scoped.length) {
    fetch('https://api.github.com/repos/fabiowltrck/zpn-apps/releases?per_page=100')
      .then(function (r) { return r.ok ? r.json() : Promise.reject(new Error('api')); })
      .then(function (list) {
        scoped.forEach(function (scope) {
          var prefix = scope.getAttribute('data-release-prefix');
          var wanted = prefix + '-v';
          var rel = list.find(function (x) { return x.tag_name && x.tag_name.indexOf(wanted) === 0; });
          if (!rel) return;
          var version = 'v' + rel.tag_name.slice(wanted.length);
          scope.querySelectorAll('[data-field="version"]').forEach(function (el) { el.textContent = version; });
          var assets = rel.assets || [];
          var appimage = assets.find(function (a) { return /\.AppImage$/.test(a.name); });
          var sha = assets.find(function (a) { return /\.AppImage\.sha256$/.test(a.name); });
          if (appimage) {
            scope.querySelectorAll('[data-field="download"]').forEach(function (el) { el.href = appimage.browser_download_url; });
          }
          if (sha) {
            scope.querySelectorAll('[data-field="hash"]').forEach(function (el) { el.href = sha.browser_download_url; });
          }
        });
      })
      .catch(function () { /* conteúdo estático permanece válido */ });
  }
})();
