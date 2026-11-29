/* Kora — scroll scenes, the weekly demo, photo cards and the mobile menu. */
(function () {
  'use strict';

  /* Real store URLs go here. While they are empty, the page says "Próximamente". */
  var STORE_LINKS = { ios: '', android: '' };

  var $ = function (selector, root) { return (root || document).querySelector(selector); };
  var $$ = function (selector, root) { return Array.from((root || document).querySelectorAll(selector)); };
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var wide = window.matchMedia('(min-width: 801px)');
  var clamp = function (value) { return Math.max(0, Math.min(1, value)); };

  /* Scroll scenes: each pinned stage reads one custom property, --p, from 0 to 1.
     Scroll stays native; one frame per scroll event, no perpetual loop. */
  var nav = $('#nav');
  var scenes = $$('.scene');
  var frame = 0;
  function renderScroll() {
    frame = 0;
    nav.classList.toggle('is-solid', window.scrollY > 24);
    scenes.forEach(function (scene) {
      if (reduceMotion.matches || !wide.matches) { scene.style.removeProperty('--p'); return; }
      var bounds = scene.getBoundingClientRect();
      var travel = Math.max(1, bounds.height - window.innerHeight);
      scene.style.setProperty('--p', clamp(-bounds.top / travel).toFixed(4));
    });
  }
  function scheduleScroll() {
    if (!frame) frame = requestAnimationFrame(renderScroll);
  }
  window.addEventListener('scroll', scheduleScroll, { passive: true });
  window.addEventListener('resize', scheduleScroll, { passive: true });
  window.addEventListener('pageshow', scheduleScroll);
  reduceMotion.addEventListener('change', scheduleScroll);
  scheduleScroll();

  /* A changed value settles in with a short move, unless motion is reduced. */
  var effects = new WeakMap();
  function setText(element, value) {
    if (element.textContent === String(value)) return;
    element.textContent = value;
    var previous = effects.get(element);
    if (previous) previous.cancel();
    if (reduceMotion.matches || !element.animate) return;
    effects.set(element, element.animate([
      { opacity: .35, transform: 'translateY(6px)' },
      { opacity: 1, transform: 'translateY(0)' }
    ], { duration: 380, easing: 'cubic-bezier(.16,1,.3,1)' }));
  }

  /* Weekly demo. The selected days are the source of truth: zero stays zero. */
  var days = $$('#week .day');
  var scenarios = { steady: [0, 2, 4], busy: [0, 3], restart: [] };
  var messages = [
    ['Volver también cuenta.', 'Sin días marcados. Tu siguiente paso empieza cuando tú quieras.'],
    ['Ya diste un paso.', 'Un momento para ti. Y eso también cuenta.'],
    ['Dos días. A tu manera.', 'La semana está llena. Tu plan encuentra espacio.'],
    ['Vas a tu ritmo.', 'Tres momentos para ti. El resto también es vida.'],
    ['Estás encontrando tu ritmo.', 'Cuatro días para moverte. Sigue escuchándote.'],
    ['La constancia se siente.', 'Cinco días registrados. También hay espacio para descansar.'],
    ['También toca descansar.', 'Seis días registrados. Cuidarte también es hacer una pausa.'],
    ['Tu semana está completa.', 'Siete días registrados. El descanso también cuenta.']
  ];
  var isChecked = function (day) { return day.getAttribute('aria-checked') === 'true'; };
  function setWeek(selected) {
    days.forEach(function (day, i) { day.setAttribute('aria-checked', String(selected.includes(i))); });
    updateWeek();
  }
  function updateWeek() {
    var count = days.filter(isChecked).length;
    setText($('#s-dias'), count);
    setText($('#days-label'), count === 1 ? 'día para ti' : 'días para ti');
    setText($('#week-title'), messages[count][0]);
    setText($('#s-nota'), messages[count][1]);
    $('#ring-fill').style.strokeDashoffset = (2 * Math.PI * 68 * (1 - count / 7)).toFixed(3);
    $('#demo').classList.toggle('is-empty', count === 0);
    $('#reset-week').disabled = count === 0;
    setText($('#s-series'), count === 0 ? 0 : count <= 1 ? 2 : count <= 3 ? 3 : 4);
    setText($('#s-reps'), count === 0 ? 0 : count <= 2 ? 12 : count <= 4 ? 10 : 8);
    $$('[data-scenario]').forEach(function (button) {
      var pattern = scenarios[button.dataset.scenario];
      var matches = days.every(function (day, i) { return isChecked(day) === pattern.includes(i); });
      button.setAttribute('aria-pressed', String(matches));
    });
  }
  days.forEach(function (day) {
    day.addEventListener('click', function () {
      day.setAttribute('aria-checked', String(!isChecked(day)));
      updateWeek();
    });
  });
  $$('[data-scenario]').forEach(function (button) {
    button.addEventListener('click', function () { setWeek(scenarios[button.dataset.scenario]); });
  });
  $('#reset-week').addEventListener('click', function () { setWeek([]); });
  updateWeek();

  /* Photo cards expand on an intentional click or keyboard action. */
  var moodButtons = $$('[data-mood]');
  function selectMood(selected) {
    moodButtons.forEach(function (button) {
      var active = button === selected;
      button.setAttribute('aria-expanded', String(active));
      button.closest('.mood').classList.toggle('is-active', active);
      $('#' + button.getAttribute('aria-controls')).hidden = !active;
    });
  }
  moodButtons.forEach(function (button, index) {
    button.addEventListener('click', function () { selectMood(button); });
    button.addEventListener('keydown', function (event) {
      var next;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % moodButtons.length;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index + moodButtons.length - 1) % moodButtons.length;
      if (event.key === 'Home') next = 0;
      if (event.key === 'End') next = moodButtons.length - 1;
      if (next !== undefined) {
        event.preventDefault();
        moodButtons[next].focus({ preventScroll: true });
        selectMood(moodButtons[next]);
      }
    });
  });
  /* The chosen feeling carries into the weekly demo. */
  var moodScenarios = { strength: 'steady', energy: 'busy', balance: 'restart' };
  $$('.mood__detail a').forEach(function (link) {
    link.addEventListener('click', function () {
      setWeek(scenarios[moodScenarios[link.closest('.mood').dataset.moodCard]]);
    });
  });

  /* The section in view is marked in the desktop nav. */
  var navLinks = $$('.nav__links a');
  if ('IntersectionObserver' in window) {
    var visible = new Map();
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) { visible.set(entry.target.id, entry.isIntersecting); });
      var current = navLinks.filter(function (link) { return visible.get(link.hash.slice(1)); }).pop();
      navLinks.forEach(function (link) {
        if (link === current) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    navLinks.forEach(function (link) { var target = $(link.hash); if (target) spy.observe(target); });
  }

  /* Store links stay inert (no href) until real URLs exist. With them, the calls
     to action point at the download instead of the demo. */
  var storeCount = 0;
  $$('[data-store]').forEach(function (store) {
    var url = STORE_LINKS[store.dataset.store];
    if (!url) return;
    storeCount++;
    store.href = url;
    store.rel = 'noopener';
    $('small', store).textContent = 'Descargar gratis';
  });
  if (storeCount) {
    $('#closing-note').textContent = 'Gratis para iOS y Android.';
    $$('[data-cta]').forEach(function (cta) {
      cta.href = '#descargar';
      cta.firstChild.textContent = 'Descargar ';
    });
  }
  $('#year').textContent = new Date().getFullYear();

  /* Mobile menu: a native dialog keeps focus inside and closes with Escape. */
  var sheet = $('#sheet');
  var menuButton = $('#menu-btn');
  menuButton.addEventListener('click', function () {
    sheet.showModal();
    menuButton.setAttribute('aria-expanded', 'true');
  });
  sheet.addEventListener('close', function () { menuButton.setAttribute('aria-expanded', 'false'); });
  $('#sheet-close').addEventListener('click', function () { sheet.close(); });
  $$('a', sheet).forEach(function (link) {
    link.addEventListener('click', function () {
      sheet.close();
      var destination = $(link.getAttribute('href'));
      if (!destination) return;
      destination.tabIndex = -1;
      destination.focus({ preventScroll: true });
    });
  });
  window.matchMedia('(min-width: 1001px)').addEventListener('change', function (event) {
    if (event.matches && sheet.open) sheet.close();
  });
})();
