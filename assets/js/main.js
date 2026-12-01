(function () {
  var header = document.querySelector('.site-header');
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('nav');
  var onScroll = function () { header.classList.toggle('scrolled', window.scrollY > 8); };
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();

  if (toggle) toggle.addEventListener('click', function () {
    var open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', open);
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    nav.classList.toggle('open', open);
    document.body.classList.toggle('nav-open', open);
  });

  document.querySelectorAll('.menu-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var wrap = btn.parentElement, open = !wrap.classList.contains('open');
      wrap.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', open);
    });
  });
  document.addEventListener('click', function (ev) {
    document.querySelectorAll('.has-menu.open').forEach(function (m) {
      if (!m.contains(ev.target) && window.innerWidth > 1080) { m.classList.remove('open'); m.querySelector('.menu-btn').setAttribute('aria-expanded', 'false'); }
    });
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') {
      document.querySelectorAll('.has-menu.open').forEach(function (m) { m.classList.remove('open'); });
      if (nav && nav.classList.contains('open')) toggle.click();
    }
  });

  // Gentle reveal on scroll
  if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    var els = document.querySelectorAll('.svc-card, .del, .why-card, .engage-card, .process li, .contrast-col, .contact-card');
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -40px 0px' });
    els.forEach(function (el) { el.classList.add('reveal'); io.observe(el); });
  }

  // Track quote-button clicks if analytics is enabled
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest && ev.target.closest('a[href*="get-a-quote"]');
    if (a && window.gtag) window.gtag('event', 'quote_click', { link_url: a.href });
  });
})();
