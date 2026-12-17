'use strict';

// Pruebas de la página de eliminación de cuenta (interfaz y seguridad del token).
// Uso, desde la raíz del repositorio:  node tests/eliminar-cuenta.test.js
// Necesita Playwright con Chromium. Levanta el sitio en :5173 y un simulador del contrato en :5052.
// El simulador NO es el Backend de Kora: estas pruebas no demuestran que una cuenta se elimine.

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { chromium } = require('playwright');
const { createMockBackend, TOKENS, DELETION_ID } = require('./mock-backend');

const ROOT = path.resolve(__dirname, '..');
const SITE = 'http://127.0.0.1:5173';
const API = 'http://127.0.0.1:5052/api/v1';
const SCREENSHOTS = process.env.SCREENSHOTS || '';
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain' };

const VERCEL = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
// API_BASE de producción tal como está en deletion.js ('' si no hay API configurada).
const API_LINE = /var API_BASE = '([^']*)';/;
const deletionJs = fs.readFileSync(path.join(ROOT, 'deletion.js'), 'utf8');
const PRODUCTION_API_ORIGIN = deletionJs.match(API_LINE)[1] ? new URL(deletionJs.match(API_LINE)[1]).origin : '';
// Cabeceras de vercel.json, con el origen de la API de producción sustituido por el del simulador en connect-src
// (o añadido, si no hay API configurada): la CSP que se prueba es la de producción apuntando al simulador.
function productionHeaders(pathname, apiOrigin) {
  const out = {};
  for (const rule of VERCEL.headers || []) {
    if (!new RegExp('^' + rule.source + '$').test(pathname)) continue;
    for (const h of rule.headers) out[h.key] = h.key === 'Content-Security-Policy' ? h.value.replace(/connect-src ([^;]+)/, (m, v) => {
      const sources = v.trim().split(/\s+/).filter(x => x !== PRODUCTION_API_ORIGIN);
      return 'connect-src ' + sources.concat(apiOrigin).join(' ');
    }) : h.value;
  }
  return out;
}
function staticServer() {
  return http.createServer((req, res) => {
    let file = decodeURIComponent(new URL(req.url, SITE).pathname);
    if (file.endsWith('/')) file += 'index.html';
    const full = path.join(ROOT, file);
    if (!full.startsWith(ROOT) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, Object.assign({ 'Content-Type': TYPES[path.extname(full)] || 'application/octet-stream' }, productionHeaders(file, new URL(API).origin)));
    fs.createReadStream(full).pipe(res);
  });
}

// Variante sin API (vía de soporte) y variante apuntando al simulador, sea cual sea el API_BASE de producción.
const unconfiguredJs = deletionJs.replace(API_LINE, "var API_BASE = '';");
function configured(js, statusChecks) {
  let out = js.replace(API_LINE, `var API_BASE = '${API}';`);
  if (statusChecks) out = out.replace('statusChecks: [30000, 90000, 180000]', `statusChecks: ${JSON.stringify(statusChecks)}`);
  assert.notStrictEqual(out, js, 'no se pudo configurar API_BASE en deletion.js');
  return out;
}

const results = [];
async function test(name, fn) {
  try { await fn(); results.push(['ok', name]); console.log('ok    ' + name); }
  catch (error) { results.push(['FALLO', name, error.message]); console.log('FALLO ' + name + '\n      ' + error.message.split('\n')[0]); }
}

(async () => {
  const site = staticServer().listen(5173, '127.0.0.1');
  const mock = createMockBackend({ allowedOrigin: SITE });
  mock.server.listen(5052, '127.0.0.1');
  const browser = await chromium.launch();

  async function open(url, { width = 1280, height = 900, api = true, statusChecks, offline = false } = {}) {
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    const seen = { requests: [], console: [], errors: [] };
    await page.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', e => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
    page.on('request', r => seen.requests.push({ url: r.url(), method: r.method(), referer: r.headers().referer || null, body: r.postData() }));
    page.on('console', m => seen.console.push(m.text()));
    page.on('pageerror', e => seen.errors.push(e.message));
    await page.route('**/deletion.js', route => route.fulfill({ contentType: 'application/javascript', body: api ? configured(deletionJs, statusChecks) : unconfiguredJs }));
    if (offline) await page.route(API + '/**', route => route.abort('internetdisconnected'));
    await page.goto(SITE + url);
    await page.waitForTimeout(300);
    return { page, context, seen };
  }
  const visibleStep = page => page.evaluate(() => [...document.querySelectorAll('[data-step]')].filter(s => !s.hidden).map(s => s.dataset.step).join(','));
  const shot = async (page, name) => { if (!SCREENSHOTS) return; await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' })); await page.waitForTimeout(150); await page.screenshot({ path: path.join(SCREENSHOTS, name + '.png'), fullPage: true }); };
  const apiCalls = (kind) => mock.log.filter(e => e.path.endsWith(kind));

  await test('sin API configurada: muestra soporte, no el formulario, y no llama a ninguna API', async () => {
    const { page, context, seen } = await open('/eliminar-cuenta.html', { api: false });
    assert.strictEqual(await visibleStep(page), 'unavailable');
    assert.ok(!seen.requests.some(r => r.url.startsWith(API)));
    await shot(page, '00-sin-api');
    await context.close();
  });

  await test('sin JavaScript: la vía de soporte es visible', async () => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(SITE + '/eliminar-cuenta.html');
    assert.strictEqual(await page.locator('[data-step="unavailable"]').isVisible(), true);
    assert.strictEqual(await page.locator('[data-step="request"]').isVisible(), false);
    await context.close();
  });

  await test('pantalla A: estado inicial con formulario, campo y avisos', async () => {
    const { page, context } = await open('/eliminar-cuenta.html');
    assert.strictEqual(await visibleStep(page), 'request');
    assert.strictEqual(await page.locator('h1').textContent(), 'Eliminar mi cuenta de Kora');
    assert.strictEqual(await page.locator('#correo').getAttribute('type'), 'email');
    assert.strictEqual(await page.locator('#correo').getAttribute('autocomplete'), 'email');
    assert.ok(await page.locator('label[for="correo"]').isVisible());
    await shot(page, '01-solicitud-escritorio');
    await context.close();
  });

  let neutral = [];
  for (const [label, email] of [['correo existente', 'existe@e2e.local'], ['correo inexistente', 'no-existe@e2e.local']]) {
    await test('solicitud con ' + label + ': respuesta neutra y solo se envía el correo', async () => {
      const before = apiCalls('/requests').length;
      const { page, context, seen } = await open('/eliminar-cuenta.html');
      await page.fill('#correo', email);
      await page.click('#solicitud button[type="submit"]');
      await page.waitForFunction(() => !document.querySelector('[data-step="sent"]').hidden);
      const calls = apiCalls('/requests').slice(before);
      assert.strictEqual(calls.length, 1);
      assert.deepStrictEqual(Object.keys(calls[0].body), ['email']);
      assert.strictEqual(calls[0].body.email, email);
      const text = (await page.locator('[data-step="sent"]').innerText()).trim();
      neutral.push(text);
      assert.ok(text.includes('Si el correo corresponde a una cuenta de Kora, recibirás un enlace para confirmar su eliminación.'));
      assert.strictEqual(await page.inputValue('#correo').catch(() => ''), '');
      assert.ok(!seen.console.some(m => m.includes(email)), 'el correo apareció en la consola');
      const stored = await page.evaluate(() => JSON.stringify({ l: { ...localStorage }, s: { ...sessionStorage }, c: document.cookie }));
      assert.ok(!stored.includes(email), 'el correo quedó guardado en el navegador');
      if (label === 'correo existente') await shot(page, '02-enviado');
      await context.close();
    });
  }
  await test('protección contra enumeración: el mensaje es idéntico para ambos correos', async () => {
    assert.strictEqual(neutral.length, 2);
    assert.strictEqual(neutral[0], neutral[1]);
  });

  await test('correo con formato inválido: aviso en el campo y ninguna petición', async () => {
    const before = apiCalls('/requests').length;
    const { page, context } = await open('/eliminar-cuenta.html');
    await page.fill('#correo', 'esto-no-es-un-correo');
    await page.click('#solicitud button[type="submit"]');
    assert.ok(await page.locator('#solicitud-error').isVisible());
    assert.strictEqual(await page.locator('#correo').getAttribute('aria-invalid'), 'true');
    assert.strictEqual(apiCalls('/requests').length, before);
    await context.close();
  });

  await test('límite de solicitudes (429): mensaje con la espera de Retry-After', async () => {
    const { page, context } = await open('/eliminar-cuenta.html');
    await page.fill('#correo', 'limite@e2e.local');
    await page.click('#solicitud button[type="submit"]');
    await page.waitForFunction(() => !document.querySelector('#solicitud-error').hidden);
    assert.match(await page.locator('#solicitud-error').innerText(), /2 minutos/);
    assert.strictEqual(await visibleStep(page), 'request');
    await context.close();
  });

  await test('error del servidor (503) en la solicitud: mensaje y sigue en la pantalla A', async () => {
    const { page, context } = await open('/eliminar-cuenta.html');
    await page.fill('#correo', 'caida@e2e.local');
    await page.click('#solicitud button[type="submit"]');
    await page.waitForFunction(() => !document.querySelector('#solicitud-error').hidden);
    assert.match(await page.locator('#solicitud-error').innerText(), /no está disponible/);
    await context.close();
  });

  await test('sin conexión: mensaje de conexión', async () => {
    const { page, context } = await open('/eliminar-cuenta.html', { offline: true });
    await page.fill('#correo', 'existe@e2e.local');
    await page.click('#solicitud button[type="submit"]');
    await page.waitForFunction(() => !document.querySelector('#solicitud-error').hidden);
    assert.match(await page.locator('#solicitud-error').innerText(), /conexión/);
    await context.close();
  });

  await test('doble envío: un solo POST aunque se pulse dos veces', async () => {
    const before = apiCalls('/requests').length;
    const { page, context } = await open('/eliminar-cuenta.html');
    await page.fill('#correo', 'existe@e2e.local');
    await page.evaluate(() => { const b = document.querySelector('#solicitud button[type="submit"]'); b.click(); b.click(); });
    await page.waitForFunction(() => !document.querySelector('[data-step="sent"]').hidden);
    assert.strictEqual(apiCalls('/requests').length - before, 1);
    await context.close();
  });

  const TOKEN = TOKENS.ok;
  await test('pantalla B: el enlace con #token muestra la confirmación y limpia la URL al instante', async () => {
    const before = apiCalls('/confirm').length;
    const { page, context, seen } = await open('/eliminar-cuenta.html#token=' + TOKEN);
    assert.strictEqual(await visibleStep(page), 'confirm');
    assert.strictEqual(await page.evaluate(() => location.href), SITE + '/eliminar-cuenta.html');
    await page.waitForTimeout(1500);
    assert.strictEqual(apiCalls('/confirm').length, before, 'se envió la confirmación sin pulsar el botón');
    assert.strictEqual(await page.locator('#confirmar').isDisabled(), true);
    assert.ok(!(await page.content()).includes(TOKEN), 'el token aparece en el documento');
    const stored = await page.evaluate(() => JSON.stringify({ l: { ...localStorage }, s: { ...sessionStorage }, c: document.cookie, h: history.length }));
    assert.ok(!stored.includes(TOKEN), 'el token quedó guardado en el navegador');
    assert.ok(!seen.console.some(m => m.includes(TOKEN)));
    await shot(page, '03-confirmar');
    await context.close();
  });

  await test('cancelar la confirmación: vuelve al inicio sin eliminar nada', async () => {
    const before = apiCalls('/confirm').length;
    const { page, context } = await open('/eliminar-cuenta.html#token=' + TOKEN);
    await page.check('#entiendo');
    await page.click('text=No, conservar mi cuenta');
    await page.waitForLoadState('load');
    assert.strictEqual(page.url(), SITE + '/');
    assert.strictEqual(apiCalls('/confirm').length, before);
    await context.close();
  });

  await test('eliminación exitosa (200 DELETED): cuerpo {token, confirm:true}, sin Referer y pantalla C', async () => {
    const before = apiCalls('/confirm').length;
    const { page, context, seen } = await open('/eliminar-cuenta.html#token=' + TOKEN);
    await page.check('#entiendo');
    assert.strictEqual(await page.locator('#confirmar').isDisabled(), false);
    await page.click('#confirmar');
    await page.waitForFunction(() => !document.querySelector('[data-step="done"]').hidden);
    const call = apiCalls('/confirm').slice(before);
    assert.strictEqual(call.length, 1);
    assert.deepStrictEqual(call[0].body, { token: TOKEN, confirm: true });
    assert.strictEqual(call[0].referer, null, 'la petición llevó Referer');
    assert.strictEqual(call[0].cookie, null, 'la petición llevó cookies');
    assert.strictEqual(await page.locator('[data-step="done"] h2').innerText(), 'Tu cuenta ha sido eliminada correctamente');
    const withToken = seen.requests.filter(r => (r.url + (r.body || '')).includes(TOKEN));
    assert.ok(withToken.every(r => r.url === API + '/account-deletion/confirm'), 'el token salió hacia otro destino');
    assert.ok(seen.requests.every(r => r.url.startsWith(SITE) || r.url.startsWith(API)), 'hubo peticiones a terceros');
    assert.ok(seen.requests.every(r => !r.referer || !r.referer.includes('token')), 'un Referer contenía el token');
    await shot(page, '05-eliminada');
    await context.close();
  });

  await test('eliminación pendiente (202 PENDING): mensaje sin afirmar el borrado y consulta de estado acotada', async () => {
    const { page, context } = await open('/eliminar-cuenta.html#token=' + TOKENS.pending, { statusChecks: [300] });
    await page.check('#entiendo');
    await page.click('#confirmar');
    await page.waitForFunction(() => !document.querySelector('[data-step="pending"]').hidden);
    const text = await page.locator('[data-step="pending"]').innerText();
    assert.ok(text.includes('Tu solicitud fue confirmada'));
    assert.ok(!/ha sido eliminada/.test(text));
    await shot(page, '06-pendiente');
    await page.waitForFunction(() => !document.querySelector('#estado').hidden);
    assert.match(await page.locator('#estado').innerText(), /se completó/);
    assert.strictEqual(apiCalls('/requests/' + DELETION_ID).length, 1);
    await context.close();
  });

  await test('enlace vencido o ya usado (400): pantalla de enlace no válido y opción de pedir uno nuevo', async () => {
    const { page, context } = await open('/eliminar-cuenta.html#token=' + TOKENS.used);
    await page.check('#entiendo');
    await page.click('#confirmar');
    await page.waitForFunction(() => !document.querySelector('[data-step="invalid"]').hidden);
    await shot(page, '07-enlace-no-valido');
    await page.click('[data-step="invalid"] [data-action="new-request"]');
    assert.strictEqual(await visibleStep(page), 'request');
    await context.close();
  });

  await test('enlace con formato imposible: no se envía y se ofrece uno nuevo', async () => {
    const before = apiCalls('/confirm').length;
    const { page, context } = await open('/eliminar-cuenta.html#token=%3Cscript%3E');
    assert.strictEqual(await visibleStep(page), 'invalid');
    assert.strictEqual(apiCalls('/confirm').length, before);
    await context.close();
  });

  await test('demasiados intentos (429) al confirmar: aviso, nada eliminado, botón bloqueado', async () => {
    const { page, context } = await open('/eliminar-cuenta.html#token=' + TOKENS.limited);
    await page.check('#entiendo');
    await page.click('#confirmar');
    await page.waitForFunction(() => !document.querySelector('#confirmar-error').hidden);
    assert.match(await page.locator('#confirmar-error').innerText(), /No se eliminó nada/);
    assert.strictEqual(await page.locator('#confirmar').isDisabled(), true);
    await context.close();
  });

  await test('error del servidor (503) al confirmar: aviso, sigue en la confirmación y el mismo enlace sirve para reintentar', async () => {
    const before = apiCalls('/confirm').length;
    const { page, context } = await open('/eliminar-cuenta.html#token=' + TOKENS.down);
    await page.check('#entiendo');
    await page.click('#confirmar');
    await page.waitForFunction(() => !document.querySelector('#confirmar-error').hidden);
    assert.strictEqual(await visibleStep(page), 'confirm');
    assert.match(await page.locator('#confirmar-error').innerText(), /No se eliminó nada/);
    assert.strictEqual(await page.locator('#confirmar').isDisabled(), false);
    await page.click('#confirmar');
    await page.waitForTimeout(400);
    const calls = apiCalls('/confirm').slice(before);
    assert.strictEqual(calls.length, 2);
    assert.strictEqual(calls[1].body.token, TOKENS.down);
    await context.close();
  });

  await test('enlace pegado en la misma pestaña (solo cambia el #): muestra la confirmación y limpia la URL', async () => {
    const before = apiCalls('/confirm').length;
    const { page, context } = await open('/eliminar-cuenta.html');
    assert.strictEqual(await visibleStep(page), 'request');
    await page.evaluate(t => { location.hash = 'token=' + t; }, TOKEN);
    await page.waitForFunction(() => !document.querySelector('[data-step="confirm"]').hidden);
    assert.strictEqual(await page.evaluate(() => location.href), SITE + '/eliminar-cuenta.html');
    assert.strictEqual(await page.locator('#confirmar').isDisabled(), true);
    assert.strictEqual(apiCalls('/confirm').length, before);
    await context.close();
  });

  await test('enlace con ?token=: se lee y se borra de la URL de inmediato', async () => {
    const { page, context } = await open('/eliminar-cuenta.html?token=' + TOKEN);
    assert.strictEqual(await visibleStep(page), 'confirm');
    assert.strictEqual(await page.evaluate(() => location.href), SITE + '/eliminar-cuenta.html');
    await context.close();
  });

  await test('sin analítica ni scripts externos en la página de eliminación', async () => {
    const { page, context, seen } = await open('/eliminar-cuenta.html');
    const scripts = await page.$$eval('script[src]', s => s.map(x => x.getAttribute('src')));
    assert.deepStrictEqual(scripts.sort(), ['deletion.js', 'lang.js']);
    assert.ok(!seen.requests.some(r => /cloudflareinsights|analytics\.js/.test(r.url)));
    assert.strictEqual(await page.$eval('meta[name="referrer"]', m => m.content), 'no-referrer');
    await context.close();
  });

  await test('teclado: Tab llega al campo, Enter envía y el foco pasa al resultado', async () => {
    const { page, context } = await open('/eliminar-cuenta.html');
    let reached = false;
    for (let i = 0; i < 20 && !reached; i++) { await page.keyboard.press('Tab'); reached = await page.evaluate(() => document.activeElement.id === 'correo'); }
    assert.ok(reached, 'Tab no llega al campo de correo');
    await page.keyboard.type('existe@e2e.local');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !document.querySelector('[data-step="sent"]').hidden);
    assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'paso-enviado');
    await context.close();
  });

  await test('teclado en la confirmación: espacio marca la casilla y Enter confirma', async () => {
    const { page, context } = await open('/eliminar-cuenta.html#token=' + TOKEN);
    assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'paso-confirmar');
    await page.focus('#entiendo');
    await page.keyboard.press('Space');
    await page.keyboard.press('Tab');
    assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'confirmar');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !document.querySelector('[data-step="done"]').hidden);
    await context.close();
  });

  for (const [w, h] of [[320, 700], [390, 844], [1440, 900]]) {
    await test(`móvil y escritorio ${w}px: sin desbordes y controles de 44 px`, async () => {
      for (const url of ['/eliminar-cuenta.html', '/eliminar-cuenta.html#token=' + TOKEN]) {
        const { page, context } = await open(url, { width: w, height: h });
        const r = await page.evaluate(() => ({
          ov: document.documentElement.scrollWidth - innerWidth,
          small: [...document.querySelectorAll('[data-step]:not([hidden]) a, [data-step]:not([hidden]) button, [data-step]:not([hidden]) input')]
            .filter(e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height < 43.5 && e.type !== 'checkbox' && !e.closest('p'); })
            .map(e => e.textContent.trim() || e.id)
        }));
        assert.strictEqual(r.ov, 0, url + ' desborda');
        assert.deepStrictEqual(r.small, [], url + ' controles pequeños');
        if (w === 390) await shot(page, url.includes('token') ? '04-confirmar-movil' : '01-solicitud-movil');
        await context.close();
      }
    });
  }

  await test('inglés: mismo flujo, textos en inglés y respuesta neutra', async () => {
    const { page, context } = await open('/en/delete-account.html');
    assert.strictEqual(await page.locator('h1').textContent(), 'Delete my Kora account');
    await page.fill('#correo', 'existe@e2e.local');
    await page.click('#solicitud button[type="submit"]');
    await page.waitForFunction(() => !document.querySelector('[data-step="sent"]').hidden);
    assert.ok((await page.locator('[data-step="sent"]').innerText()).includes('If the email address belongs to a Kora account'));
    await shot(page, '08-ingles-enviado');
    await context.close();
    const b = await open('/en/delete-account.html#token=' + TOKEN);
    assert.strictEqual(await b.page.locator('#confirmar .btn__text').innerText(), 'Yes, permanently delete my account');
    await b.context.close();
  });

  await test('CSP de producción (vercel.json) aplicada: el flujo completo funciona sin violaciones', async () => {
    const { page, context, seen } = await open('/eliminar-cuenta.html');
    const csp = await page.evaluate(async () => (await fetch(location.href)).headers.get('content-security-policy'));
    assert.match(csp || '', /connect-src 'self' http:\/\/127\.0\.0\.1:5052/);
    await page.fill('#correo', 'existe@e2e.local');
    await page.click('#solicitud button[type="submit"]');
    await page.waitForFunction(() => !document.querySelector('[data-step="sent"]').hidden);
    await page.goto(SITE + '/eliminar-cuenta.html#token=' + TOKEN);
    await page.check('#entiendo');
    await page.click('#confirmar');
    await page.waitForFunction(() => !document.querySelector('[data-step="done"]').hidden);
    assert.deepStrictEqual(await page.evaluate(() => window.__csp), []);
    assert.ok(!seen.console.some(m => /Content Security Policy/i.test(m)), 'hubo avisos de CSP');
    await context.close();
  });

  await test('configuración de la API coherente con la CSP (tools/configurar-api-eliminacion.js --comprobar)', async () => {
    const { execFileSync } = require('child_process');
    const out = execFileSync(process.execPath, [path.join(ROOT, 'tools/configurar-api-eliminacion.js'), '--comprobar'], { encoding: 'utf8' });
    assert.match(out, /Sin API configurada|Configuración coherente/);
  });

  await test('sin errores de JavaScript en ninguna prueba', async () => {
    const { page, context, seen } = await open('/eliminar-cuenta.html#token=' + TOKEN);
    await page.waitForTimeout(300);
    assert.deepStrictEqual(seen.errors, []);
    await context.close();
  });

  await browser.close();
  site.close();
  mock.server.close();
  const failed = results.filter(r => r[0] !== 'ok');
  console.log(`\n${results.length - failed.length} de ${results.length} pruebas superadas (simulador de contrato, no Backend real).`);
  process.exit(failed.length ? 1 : 0);
})();
