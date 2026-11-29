(function () {
  'use strict';

  var KEY = 'kora-lang-position';
  var MAX_AGE = 15000;

  function marks() {
    return Array.from(document.querySelectorAll('main > section, .legal h1, .legal h2'));
  }
  function topOf(element) {
    return element.getBoundingClientRect().top + window.scrollY;
  }
  function endOf(list, index) {
    return index + 1 < list.length ? topOf(list[index + 1]) : document.documentElement.scrollHeight;
  }

  function save() {
    var list = marks();
    var y = window.scrollY;
    var index = -1;
    list.forEach(function (element, i) { if (topOf(element) <= y + 1) index = i; });
    try {
      if (index < 0) { sessionStorage.removeItem(KEY); return; }
      var start = topOf(list[index]);
      var ratio = (y - start) / Math.max(1, endOf(list, index) - start);
      sessionStorage.setItem(KEY, JSON.stringify({ index: index, ratio: ratio, at: Date.now() }));
    } catch (error) {}
  }

  function restore(saved) {
    var list = marks();
    var element = list[saved.index];
    if (!element) return;
    var start = topOf(element);
    var target = start + saved.ratio * (endOf(list, saved.index) - start);
    window.scrollTo({ top: Math.round(target), behavior: 'instant' });
  }

  Array.from(document.querySelectorAll('.lang a')).forEach(function (link) {
    link.addEventListener('click', save);
  });

  var saved = null;
  try {
    saved = JSON.parse(sessionStorage.getItem(KEY));
    sessionStorage.removeItem(KEY);
  } catch (error) {}
  if (!saved || Date.now() - saved.at > MAX_AGE) return;

  var touched = false;
  ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (type) {
    window.addEventListener(type, function () { touched = true; }, { once: true, passive: true });
  });
  restore(saved);
  window.addEventListener('load', function () { if (!touched) restore(saved); });
})();
