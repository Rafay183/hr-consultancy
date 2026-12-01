(function () {
  var form = document.getElementById('inquiry');
  if (!form) return;
  var endpoint = form.getAttribute('data-endpoint');
  var status = form.querySelector('.form-status');
  var btn = form.querySelector('button[type=submit]');
  var started = Date.now();

  // 1. Pre-select the service from ?service=slug
  var params = new URLSearchParams(location.search);
  var svc = params.get('service');
  var sel = form.elements.service;
  if (svc && sel.querySelector('option[value="' + CSS.escape(svc) + '"]')) {
    sel.value = svc;
    if (svc === 'career-services' && !form.elements.company.value) form.elements.company.value = 'Individual';
    if (svc === 'career-services') form.elements.businessType.value = 'Individual / Professional';
  }
  sel.addEventListener('change', function () {
    if (sel.value === 'career-services' && !form.elements.company.value) form.elements.company.value = 'Individual';
  });

  // 2. Character counter
  var desc = form.elements.description, counter = form.querySelector('[data-count]');
  desc.addEventListener('input', function () { counter.textContent = desc.value.length; });

  // 3. Validation
  var rules = {
    fullName: function (v) { return v.trim().length >= 2 || 'Please enter your full name.'; },
    company: function (v) { return v.trim().length >= 2 || 'Please enter your company name, or "Individual".'; },
    email: function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) || 'Please enter a valid email address.'; },
    phone: function (v) { var d = v.replace(/[^\d]/g, ''); return (/^\s*(\+|00)/.test(v) && d.length >= 9 && d.length <= 16) || 'Please include your country code, e.g. +92 300 1234567.'; },
    country: function (v) { return !!v || 'Please select your country.'; },
    businessType: function (v) { return !!v || 'Please select your type of business.'; },
    service: function (v) { return !!v || 'Please choose the HR service you need.'; },
    description: function (v) { return v.trim().length >= 20 || 'Please describe your requirements (at least 20 characters).'; },
    timeline: function (v) { return !!v || 'Please select your expected timeline.'; }
  };
  function setErr(el, msg) {
    var field = el.closest('.field'); if (!field) return;
    var old = field.querySelector('.err'); if (old) old.remove();
    field.classList.toggle('invalid', !!msg);
    el.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (msg) { var p = document.createElement('p'); p.className = 'err'; p.id = el.id + '-err'; p.textContent = msg; field.appendChild(p); el.setAttribute('aria-describedby', p.id); }
  }
  function check(name) {
    var el = form.elements[name], r = rules[name](el.value);
    setErr(el, r === true ? '' : r); return r === true;
  }
  Object.keys(rules).forEach(function (n) {
    form.elements[n].addEventListener('blur', function () { if (form.elements[n].value) check(n); });
    form.elements[n].addEventListener('change', function () { if (form.elements[n].closest('.invalid')) check(n); });
  });

  function fingerprint(d) {
    var s = [d.email.toLowerCase(), d.service, d.description.trim().slice(0, 200)].join('|'), h = 0;
    for (var i = 0; i < s.length; i++) { h = ((h << 5) - h + s.charCodeAt(i)) | 0; }
    return 'inq_' + h;
  }
  function store(k, v) { try { v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v); return localStorage.getItem(k); } catch (e) { return null; } }
  function showStatus(msg) { status.textContent = msg; status.className = 'form-status' + (msg ? ' error' : ''); }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    showStatus('');
    var ok = true, first = null;
    Object.keys(rules).forEach(function (n) { if (!check(n)) { ok = false; first = first || form.elements[n]; } });
    var method = form.querySelector('input[name=contactMethod]:checked');
    var radios = form.querySelector('.radios');
    radios.closest('.field').querySelectorAll('.err').forEach(function (e) { e.remove(); });
    if (!method) { ok = false; var p = document.createElement('p'); p.className = 'err'; p.textContent = 'Please choose how you would like us to contact you.'; radios.after(p); first = first || radios.querySelector('input'); }
    var consent = form.elements.consent;
    setErr(consent, consent.checked ? '' : 'Please confirm you agree to the Privacy Policy.');
    if (!consent.checked) { ok = false; first = first || consent; }
    if (!ok) { showStatus('Please correct the highlighted fields.'); first.focus(); return; }

    // Spam checks: honeypot + minimum time on page
    if (form.elements.website.value || Date.now() - started < 4000) {
      showStatus('Something went wrong. Please wait a moment and try again.'); return;
    }

    var data = {
      fullName: form.elements.fullName.value.trim(), company: form.elements.company.value.trim(),
      email: form.elements.email.value.trim(), phone: form.elements.phone.value.trim(),
      country: form.elements.country.value, businessType: form.elements.businessType.value,
      service: sel.options[sel.selectedIndex].text.replace(/^[A-F]\.\s*/, ''), serviceSlug: sel.value,
      description: desc.value.trim(), timeline: form.elements.timeline.value,
      budget: form.elements.budget.value || 'Not specified', contactMethod: method.value,
      consent: true, website: '', pageUrl: location.href, userAgent: navigator.userAgent.slice(0, 200)
    };

    // Duplicate prevention (same email + service + description within 24h)
    var fp = fingerprint(data), prev = store(fp);
    if (prev && Date.now() - Number(prev) < 864e5) {
      showStatus('We already received this inquiry from you. We will be in touch soon — no need to submit it again.'); return;
    }
    if (!endpoint) {
      showStatus('Our online form is being connected right now. Please try again shortly.'); return;
    }

    btn.disabled = true; var label = btn.innerHTML; btn.textContent = 'Sending…';
    fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(data) })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (res && (res.ok || res.duplicate)) {
          store(fp, String(Date.now()));
          if (window.gtag) window.gtag('event', 'generate_lead', { service: data.serviceSlug });
          var s = document.getElementById('success');
          s.querySelector('[data-ref]').textContent = res.ref || '—';
          if (res.duplicate) s.querySelector('h2').textContent = 'We already have your inquiry';
          form.closest('.quote-grid').hidden = true; s.hidden = false;
          document.querySelector('.quote-hero').scrollIntoView({ behavior: 'smooth' }); s.focus({ preventScroll: true });
        } else { throw new Error(res && res.error || 'failed'); }
      })
      .catch(function () {
        showStatus('Sorry — your inquiry could not be sent. Please check your connection and try again.');
      })
      .finally(function () { btn.disabled = false; btn.innerHTML = label; });
  });
})();
