(function () {
  'use strict';

  var API_BASE = 'https://api.koralabs.fit/api/v1';

  var CONTRACT = {
    request: '/account-deletion/requests',
    confirm: '/account-deletion/confirm',
    status: function (deletionId) { return '/account-deletion/requests/' + encodeURIComponent(deletionId); },
    statusChecks: [30000, 90000, 180000]
  };

  var TEXT = {
    es: {
      sending: 'Enviando…',
      confirming: 'Eliminando…',
      emailInvalid: 'Escribe un correo electrónico válido, por ejemplo nombre@correo.com.',
      badRequest: 'No pudimos procesar ese correo. Revisa que esté bien escrito.',
      tooMany: 'Hiciste demasiadas solicitudes. Espera {t} e inténtalo de nuevo.',
      tooManyConfirm: 'Demasiados intentos con este enlace. Espera {t} e inténtalo de nuevo. No se eliminó nada.',
      minutes: function (n) { return n <= 1 ? 'un minuto' : n + ' minutos'; },
      someMinutes: 'unos minutos',
      offline: 'No pudimos conectar con Kora. Revisa tu conexión e inténtalo de nuevo.',
      server: 'El servicio no está disponible en este momento. Inténtalo más tarde o escríbenos a support@koralabs.fit.',
      confirmServer: 'No pudimos registrar la eliminación. No se eliminó nada. Inténtalo más tarde o escríbenos a support@koralabs.fit.',
      confirmUncertain: 'Se cortó la conexión mientras enviábamos la confirmación. Es posible que la eliminación se haya registrado. Vuelve a abrir el enlace del correo para comprobarlo o escríbenos a support@koralabs.fit.',
      statusDone: 'La eliminación de tu cuenta se completó.',
      statusWaiting: 'La eliminación sigue en curso. No necesitas hacer nada más.',
      statusUnknown: 'No pudimos consultar el estado ahora. La eliminación sigue registrada; no necesitas hacer nada más.'
    },
    en: {
      sending: 'Sending…',
      confirming: 'Deleting…',
      emailInvalid: 'Enter a valid email address, for example name@email.com.',
      badRequest: 'We could not process that email. Check that it is spelled correctly.',
      tooMany: 'You made too many requests. Wait {t} and try again.',
      tooManyConfirm: 'Too many attempts with this link. Wait {t} and try again. Nothing was deleted.',
      minutes: function (n) { return n <= 1 ? 'one minute' : n + ' minutes'; },
      someMinutes: 'a few minutes',
      offline: 'We could not reach Kora. Check your connection and try again.',
      server: 'The service is not available right now. Try again later or write to support@koralabs.fit.',
      confirmServer: 'We could not register the deletion. Nothing was deleted. Try again later or write to support@koralabs.fit.',
      confirmUncertain: 'The connection dropped while we were sending the confirmation. The deletion may have been registered. Open the link in the email again to check, or write to support@koralabs.fit.',
      statusDone: 'The deletion of your account is complete.',
      statusWaiting: 'The deletion is still in progress. You do not need to do anything else.',
      statusUnknown: 'We could not check the status right now. The deletion is still registered; you do not need to do anything else.'
    }
  };
  var t = TEXT[document.documentElement.lang.slice(0, 2)] || TEXT.es;

  var $ = function (selector, root) { return (root || document).querySelector(selector); };
  var flow = $('#flujo');
  if (!flow) return;

  var token = readToken();
  var steps = Array.prototype.slice.call(flow.querySelectorAll('[data-step]'));
  function show(name, focus) {
    steps.forEach(function (step) { step.hidden = step.getAttribute('data-step') !== name; });
    var heading = $('[data-step="' + name + '"] [data-focus]', flow);
    if (focus !== false && heading) heading.focus();
  }

  function readToken() {
    var found = null;
    var hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    var query = new URLSearchParams(window.location.search);
    if (hash.has('token')) found = hash.get('token');
    else if (query.has('token')) found = query.get('token');
    if (found !== null || hash.has('token') || query.has('token')) {
      query.delete('token');
      var rest = query.toString();
      window.history.replaceState(null, '', window.location.pathname + (rest ? '?' + rest : ''));
    }
    if (found && /^[A-Za-z0-9_-]{32,128}$/.test(found)) return found;
    return found === null ? null : '';
  }

  function api(path, body) {
    return window.fetch(API_BASE.replace(/\/+$/, '') + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? { Accept: 'application/json' } : { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      redirect: 'error'
    }).then(function (response) {
      return response.text().then(function (text) {
        var data = null;
        try { data = text ? JSON.parse(text) : null; } catch (error) { data = null; }
        return { status: response.status, data: data, retryAfter: response.headers.get('Retry-After') };
      });
    });
  }

  function wait(retryAfter) {
    var seconds = parseInt(retryAfter, 10);
    if (!isFinite(seconds) || seconds <= 0) return t.someMinutes;
    return t.minutes(Math.ceil(seconds / 60));
  }

  function busy(button, label) {
    if (!button.dataset.label) button.dataset.label = button.querySelector('.btn__text').textContent;
    button.querySelector('.btn__text').textContent = label || button.dataset.label;
    button.disabled = !!label;
    button.setAttribute('aria-busy', label ? 'true' : 'false');
  }

  function say(element, message) {
    element.textContent = message || '';
    element.hidden = !message;
  }

  if (!API_BASE) {
    show('unavailable', false);
    return;
  }
  flow.classList.add('is-live');

  var form = $('#solicitud', flow);
  var email = $('#correo', flow);
  var requestError = $('#solicitud-error', flow);
  var requestButton = $('button[type="submit"]', form);
  var sending = false;

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (sending) return;
    var value = email.value.trim();
    if (!email.checkValidity() || !value) {
      say(requestError, t.emailInvalid);
      email.setAttribute('aria-invalid', 'true');
      email.focus();
      return;
    }
    email.removeAttribute('aria-invalid');
    say(requestError, '');
    sending = true;
    busy(requestButton, t.sending);
    api(CONTRACT.request, { email: value }).then(function (result) {
      if (result.status >= 200 && result.status < 300) {
        form.reset();
        show('sent');
      } else if (result.status === 400 || result.status === 422) {
        say(requestError, t.badRequest);
        email.setAttribute('aria-invalid', 'true');
        email.focus();
      } else if (result.status === 429) {
        say(requestError, t.tooMany.replace('{t}', wait(result.retryAfter)));
      } else {
        say(requestError, t.server);
      }
    }, function () {
      say(requestError, t.offline);
    }).then(function () {
      sending = false;
      busy(requestButton, '');
    });
  });

  Array.prototype.forEach.call(flow.querySelectorAll('[data-action="new-request"]'), function (button) {
    button.addEventListener('click', function () {
      token = null;
      show('request');
      email.focus();
    });
  });

  var understood = $('#entiendo', flow);
  var confirmButton = $('#confirmar', flow);
  var confirmError = $('#confirmar-error', flow);
  var confirming = false;
  var blockedUntil = 0;

  understood.addEventListener('change', function () {
    confirmButton.disabled = !understood.checked || confirming || Date.now() < blockedUntil;
  });

  function enter(value) {
    token = value;
    if (token === null) { show('request', false); return; }
    if (token === '') { show('invalid'); return; }
    understood.checked = false;
    confirmButton.disabled = true;
    say(confirmError, '');
    show('confirm');
  }
  window.addEventListener('hashchange', function () {
    var next = readToken();
    if (next !== null && !confirming) enter(next);
  });
  enter(token);

  confirmButton.addEventListener('click', function () {
    if (confirming || !understood.checked || Date.now() < blockedUntil) return;
    confirming = true;
    say(confirmError, '');
    busy(confirmButton, t.confirming);
    api(CONTRACT.confirm, { token: token, confirm: true }).then(function (result) {
      var status = result.data && result.data.status;
      if (result.status === 200 && status === 'DELETED') {
        token = null;
        show('done');
      } else if (result.status === 202) {
        token = null;
        show('pending');
        var deletionId = result.data && result.data.deletionId;
        if (deletionId) checkStatus(deletionId, 0);
      } else if (result.status === 400) {
        token = null;
        show('invalid');
      } else if (result.status === 429) {
        var seconds = parseInt(result.retryAfter, 10);
        blockedUntil = Date.now() + (isFinite(seconds) && seconds > 0 ? seconds * 1000 : 60000);
        say(confirmError, t.tooManyConfirm.replace('{t}', wait(result.retryAfter)));
      } else {
        say(confirmError, t.confirmServer);
      }
    }, function () {
      say(confirmError, t.confirmUncertain);
    }).then(function () {
      confirming = false;
      busy(confirmButton, '');
      confirmButton.disabled = !understood.checked || Date.now() < blockedUntil;
      if (Date.now() < blockedUntil) {
        window.setTimeout(function () { confirmButton.disabled = !understood.checked || confirming; }, blockedUntil - Date.now());
      }
    });
  });

  var statusLine = $('#estado', flow);
  function checkStatus(deletionId, attempt) {
    if (attempt >= CONTRACT.statusChecks.length) return;
    window.setTimeout(function () {
      api(CONTRACT.status(deletionId)).then(function (result) {
        var status = result.data && result.data.status;
        if (result.status === 200 && status === 'DELETED') {
          say(statusLine, t.statusDone);
        } else if (result.status === 200 && status === 'PENDING') {
          say(statusLine, t.statusWaiting);
          checkStatus(deletionId, attempt + 1);
        } else {
          say(statusLine, t.statusUnknown);
        }
      }, function () {
        say(statusLine, t.statusUnknown);
      });
    }, CONTRACT.statusChecks[attempt]);
  }
})();
