const menu = document.querySelector('.menu'), nav = document.querySelector('#nav');
menu.addEventListener('click', () => {
  const open = nav.classList.toggle('open');
  menu.setAttribute('aria-expanded', open);
});
nav.addEventListener('click', e => {
  if (e.target.closest('a')) { nav.classList.remove('open'); menu.setAttribute('aria-expanded', 'false'); }
});

// Buttons such as "Offer to volunteer" preselect the matching interest.
document.querySelectorAll('[data-interest]').forEach(a => a.addEventListener('click', () => {
  document.querySelector('#interest').value = a.dataset.interest;
}));

// Registration buttons switch to "Register now" when Race Roster opens.
if (Date.now() >= Date.parse('2027-01-15T12:00:00-08:00')) {
  document.querySelectorAll('[data-register]').forEach(a => { a.textContent = 'Register now'; });
}

const form = document.querySelector('#signup');
if (form) {
  const cfg = window.SITE_CONFIG || {}, note = document.querySelector('#signup-note');
  const ready = /^https:\/\/[^/]+\.list-manage\.com\/subscribe\/post\?/.test(cfg.mailchimpUrl || '');
  if (ready) {
    const u = new URL(cfg.mailchimpUrl);
    form.action = u.href;
    form.querySelector('.trap input').name = `b_${u.searchParams.get('u')}_${u.searchParams.get('id')}`;
    if (cfg.mailchimpInterestField) form.querySelector('#interest').name = cfg.mailchimpInterestField;
  }
  form.addEventListener('submit', e => {
    if (ready) { note.textContent = 'Finish signing up in the Mailchimp tab that just opened.'; return; }
    e.preventDefault();
    note.textContent = 'Sign-up opens soon. Your email was not saved, so please check back.';
  });
}

const bq = document.querySelector('#bq');
if (bq) {
  const men = [175,180,185,195,200,210,230,245,260,275,290], out = document.querySelector('#bq-out');
  const hms = s => `${Math.floor(s/3600)}:${String(Math.floor(s%3600/60)).padStart(2,'0')}:${String(Math.floor(s%60)).padStart(2,'0')}`;
  const pace = (s, d) => { const p = Math.floor(s/d); return `${Math.floor(p/60)}:${String(p%60).padStart(2,'0')}`; };
  const show = () => {
    const t = (men[+bq.age.value] + (bq.cat.value === 'men' ? 0 : 30)) * 60;
    out.querySelector('.time').textContent = hms(t);
    out.querySelector('.pace').textContent = `${pace(t, 42.195)} per km, or ${pace(t, 26.2188)} per mile`;
    out.querySelector('.safe').textContent = `${hms(t - 317)} would have made the 2027 cutoff (5:17 under standard).`;
  };
  bq.addEventListener('change', show); show();
}

// Motion. Turned off by the visitor's reduced-motion setting or the footer's pause button.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement, btn = document.querySelector('.motion');
  const store = { get: () => { try { return localStorage.getItem('motion'); } catch { return null; } },
                  set: v => { try { localStorage.setItem('motion', v); } catch {} } };
  let paused = store.get() === 'off', frame = 0, last = 0, boost = 0, lastY = null, y = null, visible = true;
  // Scroll position comes from scroll events, so the animation never forces a layout to read it.
  addEventListener('scroll', () => { y = scrollY; }, { passive: true });
  const svg = document.querySelector('.stripes'), check = document.querySelector('.check');

  // A runner on each speed line. They move on their own and surge as you scroll.
  const runners = [...document.querySelectorAll('.runner')].map((el, i) => {
    const r = { el, start: +el.dataset.x, len: 90 + (i * 67) % 130, speed: 150 + (i * 83) % 190 };
    r.x = r.start - r.len + (i * 211) % 700;
    el.setAttribute('width', r.len);
    if (i === 3) el.classList.add('lead');
    return r;
  });
  const place = r => r.el.setAttribute('transform', `translate(${r.x.toFixed(1)} 0)`);

  function tick(t) {
    const dt = Math.min((t - last) / 1000, .05); last = t;
    const cur = y ?? lastY ?? 0; if (lastY === null) lastY = cur;
    const dy = cur - lastY; lastY = cur;
    boost = Math.min(5, boost * Math.exp(-3 * dt) + Math.abs(dy) / 60);
    if (visible) runners.forEach(r => {
      r.x += r.speed * (1 + boost) * dt;
      if (r.x > 780) r.x = r.start - r.len;
      place(r);
    });
    check.style.backgroundPositionX = `${(cur * .35) % 22}px`;
    frame = requestAnimationFrame(tick);
  }
  function apply() {
    const on = !paused && !reduce.matches;
    root.classList.toggle('still', !on);
    btn.hidden = reduce.matches;
    btn.textContent = paused ? 'Play motion' : 'Pause motion';
    cancelAnimationFrame(frame);
    if (on) { last = performance.now(); lastY = y ?? lastY; frame = requestAnimationFrame(tick); }
    else runners.forEach(place);
  }
  btn.addEventListener('click', () => { paused = !paused; store.set(paused ? 'off' : 'on'); apply(); });
  reduce.addEventListener('change', apply);
  if (svg) new IntersectionObserver(e => { visible = e[e.length - 1].isIntersecting; }).observe(svg);

  // Distances count up once, the first time they are seen.
  const count = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    count.unobserve(e.target);
    if (root.classList.contains('still')) return;
    const el = e.target, km = el.dataset.km, dec = (km.split('.')[1] || '').length, t0 = performance.now();
    const step = t => {
      const p = Math.min(Math.max((t - t0) / 1100, 0), 1);
      el.textContent = root.classList.contains('still') || p === 1 ? `${km} km` : `${(km * (1 - (1 - p) ** 4)).toFixed(dec)} km`;
      if (p < 1 && !root.classList.contains('still')) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }), { threshold: .6 });
  document.querySelectorAll('[data-km]').forEach(el => count.observe(el));
  if (paused) root.classList.add('noenter'); // skip entrances, and never replay them on Play
  apply();
})();

// Course maps: a runner follows the route; dragging the elevation slider takes over.
document.querySelectorAll('.course').forEach(sec => {
  const route = sec.querySelector('.route'), here = sec.querySelector('.here'), input = sec.querySelector('input');
  const cross = sec.querySelector('.cross'), total = +sec.dataset.nominal;
  const len = route.getTotalLength(), n = +input.max;
  let held = false, seen = false, f = 0, last = 0;
  const show = p => {
    const pt = route.getPointAtLength(len * p);
    here.setAttribute('cx', pt.x); here.setAttribute('cy', pt.y);
    cross.setAttribute('transform', `translate(${p * 1000} 0)`);
    const km = `${(total * p).toFixed(1)} km`;
    sec.querySelector('.rk').textContent = km;
    return km;
  };
  const hold = () => { held = true; f = input.value / n; input.setAttribute('aria-valuetext', show(f)); };
  input.addEventListener('input', hold);
  input.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const r = input.getBoundingClientRect();
    input.value = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * n; hold();
  });
  input.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') held = false; });
  input.addEventListener('blur', () => { held = false; });
  new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; }).observe(sec);
  const tick = t => {
    const dt = Math.min((t - last) / 1000, .05); last = t;
    if (seen && !held && document.activeElement !== input && !document.documentElement.classList.contains('still')) {
      f = (f + dt / 28) % 1; show(f); input.value = f * n;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick); show(0);
});
