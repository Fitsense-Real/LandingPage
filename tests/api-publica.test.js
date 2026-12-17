'use strict';

// Comprobación NO destructiva de la API pública de eliminación de cuenta (producción).
// No crea cuentas, no envía correos a direcciones reales y no elimina nada:
//   - correos inventados en el dominio reservado .invalid (nunca se entregan);
//   - tokens y referencias inventados.
// Cuenta contra el límite por IP del Backend (unas 10 peticiones POST).
//
// Uso, desde la raíz de la Landing (necesita curl, Node 18+ y Playwright con Chromium):
//   node tests/api-publica.test.js
// Variables opcionales:
//   KORA_PUBLIC_API=https://api.koralabs.fit   (origen de la API; por defecto, el de deletion.js)
//   SCREENSHOTS=<carpeta>                      (capturas del navegador)

const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const API_LINE = /var API_BASE = '([^']*)';/;
const deletionJs = fs.readFileSync(path.join(ROOT, 'deletion.js'), 'utf8');
const CONFIGURED = deletionJs.match(API_LINE)[1];
const API_ORIGIN = (process.env.KORA_PUBLIC_API || (CONFIGURED ? new URL(CONFIGURED).origin : '')).replace(/\/+$/, '');
if (!API_ORIGIN) { console.error('deletion.js no tiene API_BASE y no se indicó KORA_PUBLIC_API.'); process.exit(2); }
const API = API_ORIGIN + '/api/v1';
const SCREENSHOTS = process.env.SCREENSHOTS || '';
const ALLOWED = ['https://koralabs.fit', 'https://www.koralabs.fit'];
const NOT_ALLOWED = ['https://evil.example', 'http://koralabs.fit', 'https://koralabs.fit.evil.example'];
const stamp = Date.now();
const FAKE_TOKEN = 'A'.repeat(43);
const FAKE_ID = '00000000-0000-0000-0000-000000000000';

function curl(args) {
  const out = execFileSync('curl', ['-sS', '-i', '-m', '30', ...args], { encoding: 'utf8' });
  const blocks = out.split(/\r?\n\r?\n/);
  let i = 0;
  while (i < blocks.length - 1 && /^HTTP\/\S+ (1\d\d|200 Connection established)/i.test(blocks[i])) i++;
  const head = blocks[i].split(/\r?\n/);
  const status = parseInt(head[0].split(' ')[1], 10);
  const headers = {};
  for (const line of head.slice(1)) { const k = line.indexOf(':'); if (k > 0) headers[line.slice(0, k).trim().toLowerCase()] = line.slice(k + 1).trim(); }
  const body = blocks.slice(i + 1).join('\n\n');
  let json = null; try { json = body ? JSON.parse(body) : null; } catch (e) { json = null; }
  return { status, headers, body, json };
}
const preflight = (pathName, origin) => curl(['-X', 'OPTIONS', API + pathName, '-H', 'Origin: ' + origin, '-H', 'Access-Control-Request-Method: POST', '-H', 'Access-Control-Request-Headers: content-type']);
const post = (pathName, origin, body) => curl(['-X', 'POST', API + pathName, '-H', 'Origin: ' + origin, '-H', 'Content-Type: application/json', '--data', JSON.stringify(body)]);
const get = (pathName, origin) => curl([API + pathName, '-H', 'Origin: ' + origin]);
const cors = r => ({ status: r.status, allowOrigin: r.headers['access-control-allow-origin'] || null, allowMethods: r.headers['access-control-allow-methods'] || null, allowHeaders: r.headers['access-control-allow-headers'] || null, allowCredentials: r.headers['access-control-allow-credentials'] || null, vary: r.headers.vary || null });

const results = [];
async function test(name, fn) {
  try { const info = await fn(); results.push(['ok', name]); console.log('ok    ' + name + (info ? '\n      ' + info : '')); }
  catch (e) { results.push(['FALLO', name]); console.log('FALLO ' + name + '\n      ' + e.message.split('\n')[0]); }
}

(async () => {
  console.log('API: ' + API + ' · ' + new Date().toISOString() + '\n');

  // ---------------------------------------------------------------- 1. Estado
  await test('health: HTTP 200 y estado UP', async () => {
    const r = curl([API_ORIGIN + '/actuator/health']);
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.json && r.json.status, 'UP');
    return JSON.stringify(r.json);
  });

  // ---------------------------------------------------------------- 2. CORS
  for (const p of ['/account-deletion/requests', '/account-deletion/confirm']) {
    for (const origin of ALLOWED) {
      await test(`preflight ${p} desde ${origin}: autoriza POST y Content-Type para ese origen exacto`, async () => {
        const c = cors(preflight(p, origin));
        assert.ok(c.status >= 200 && c.status < 300, 'HTTP ' + c.status);
        assert.strictEqual(c.allowOrigin, origin, 'Access-Control-Allow-Origin = ' + c.allowOrigin);
        assert.match(c.allowMethods || '', /\bPOST\b/i, 'Allow-Methods = ' + c.allowMethods);
        assert.match(c.allowHeaders || '', /content-type/i, 'Allow-Headers = ' + c.allowHeaders);
        assert.notStrictEqual((c.allowCredentials || '').toLowerCase(), 'true', 'no debe permitir credenciales');
        return JSON.stringify(c);
      });
    }
    for (const origin of NOT_ALLOWED) {
      await test(`preflight ${p} desde ${origin}: NO lo autoriza`, async () => {
        const c = cors(preflight(p, origin));
        assert.ok(c.allowOrigin !== origin && c.allowOrigin !== '*', 'Access-Control-Allow-Origin = ' + c.allowOrigin);
        return JSON.stringify(c);
      });
    }
  }
  await test('respuesta real (no preflight) desde https://koralabs.fit trae Access-Control-Allow-Origin', async () => {
    const r = post('/account-deletion/requests', ALLOWED[0], { email: `no-existe-${stamp}@kora-prueba.invalid` });
    assert.strictEqual(r.headers['access-control-allow-origin'], ALLOWED[0], 'Allow-Origin = ' + r.headers['access-control-allow-origin']);
    return 'HTTP ' + r.status;
  });

  // ---------------------------------------------------------------- 3. Endpoints (no destructivo)
  let neutral = null;
  await test('solicitud con correo inexistente (.invalid): 202 neutro y no-store', async () => {
    const r = post('/account-deletion/requests', ALLOWED[0], { email: `no-existe-a-${stamp}@kora-prueba.invalid` });
    assert.strictEqual(r.status, 202);
    assert.match(r.headers['cache-control'] || '', /no-store/);
    neutral = r.body;
    return r.body;
  });
  await test('protección contra enumeración: otro correo inexistente da la misma respuesta exacta', async () => {
    const r = post('/account-deletion/requests', ALLOWED[0], { email: `no-existe-b-${stamp}@kora-prueba.invalid` });
    assert.strictEqual(r.status, 202);
    assert.strictEqual(r.body, neutral);
  });
  await test('correo con formato inválido: el Backend responde el mismo 202 neutro (no revela nada; la página ya lo valida antes)', async () => {
    const r = post('/account-deletion/requests', ALLOWED[0], { email: 'esto-no-es-un-correo' });
    assert.strictEqual(r.status, 202);
    assert.strictEqual(r.body, neutral);
  });
  await test('validación de correo: vacío → 400', async () => {
    const r = post('/account-deletion/requests', ALLOWED[0], { email: '' });
    assert.strictEqual(r.status, 400);
    return r.json ? r.json.message : r.status;
  });
  await test('confirmación con token inventado → 400 «enlace no válido»', async () => {
    const r = post('/account-deletion/confirm', ALLOWED[0], { token: FAKE_TOKEN, confirm: true });
    assert.strictEqual(r.status, 400);
    return r.json ? r.json.message : '';
  });
  await test('confirmación sin confirm:true → 400 CONFIRMACION_REQUERIDA', async () => {
    const r = post('/account-deletion/confirm', ALLOWED[0], { token: FAKE_TOKEN });
    assert.strictEqual(r.status, 400);
    assert.ok(JSON.stringify(r.json || {}).includes('CONFIRMACION_REQUERIDA'), r.body);
  });
  await test('estado de una referencia inventada → 404, sin datos personales', async () => {
    const r = get('/account-deletion/requests/' + FAKE_ID, ALLOWED[0]);
    assert.strictEqual(r.status, 404);
    return r.json ? r.json.message : '';
  });

  // ---------------------------------------------------------------- 4. Navegador
  // La página se sirve desde los archivos de la rama bajo los orígenes reales (interceptados en el navegador),
  // con las cabeceras de vercel.json SIN cambios: CSP de producción. Las llamadas van a la API real.
  const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
  function headersFor(pathname) {
    const out = {};
    for (const rule of vercel.headers || []) if (new RegExp('^' + rule.source + '$').test(pathname)) for (const h of rule.headers) out[h.key] = h.value;
    if (process.env.KORA_PUBLIC_API && out['Content-Security-Policy'] && CONFIGURED) {
      out['Content-Security-Policy'] = out['Content-Security-Policy'].replace(new URL(CONFIGURED).origin, API_ORIGIN);
    }
    return out;
  }
  // Solo para validar este script contra el simulador local (KORA_PUBLIC_API=http://127.0.0.1:…): Chromium bloquea por defecto
  // que una página pública llame a la red local y el contenido mixto. Contra la API real (https, pública) no se toca nada.
  const localCheck = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(API_ORIGIN);
  const browser = await chromium.launch({ args: localCheck ? ['--allow-running-insecure-content', '--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessRespectPreflightResults,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] : [] });
  async function open(origin, hash) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    const log = { console: [], csp: [], requests: [] };
    await page.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', e => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
    page.on('console', m => log.console.push(m.text()));
    page.on('request', r => log.requests.push(r.url()));
    await page.route(origin + '/**', route => {
      const u = new URL(route.request().url());
      let file = decodeURIComponent(u.pathname); if (file.endsWith('/')) file += 'index.html';
      const full = path.join(ROOT, file);
      if (!full.startsWith(ROOT) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) return route.fulfill({ status: 404, body: '' });
      let body = fs.readFileSync(full);
      if (process.env.KORA_PUBLIC_API && file === '/deletion.js') body = Buffer.from(body.toString().replace(API_LINE, `var API_BASE = '${API}';`));
      route.fulfill({ status: 200, headers: Object.assign({ 'Content-Type': TYPES[path.extname(full)] || 'application/octet-stream' }, headersFor(file)), body });
    });
    await page.goto(origin + '/eliminar-cuenta.html' + (hash || ''));
    await page.waitForTimeout(400);
    return { page, context, log };
  }
  const step = page => page.evaluate(() => [...document.querySelectorAll('[data-step]')].filter(s => !s.hidden).map(s => s.dataset.step).join(','));
  const corsErrors = log => log.console.filter(m => /CORS|Access-Control-Allow-Origin/i.test(m));
  const shot = async (page, name) => { if (SCREENSHOTS) await page.screenshot({ path: path.join(SCREENSHOTS, 'api-publica-' + name + '.png'), fullPage: true }); };

  for (const origin of ALLOWED) {
    await test(`navegador desde ${origin}: solicitud real con correo .invalid → «Revisa tu correo», sin errores CORS ni CSP`, async () => {
      const { page, context, log } = await open(origin);
      assert.strictEqual(await step(page), 'request');
      await page.fill('#correo', `no-existe-nav-${stamp}@kora-prueba.invalid`);
      await page.click('#solicitud button[type="submit"]');
      await page.waitForFunction(() => !document.querySelector('[data-step="sent"]').hidden || !document.querySelector('#solicitud-error').hidden, null, { timeout: 30000 });
      const err = await page.evaluate(() => document.querySelector('#solicitud-error').hidden ? '' : document.querySelector('#solicitud-error').textContent);
      await shot(page, 'enviado-' + new URL(origin).hostname);
      assert.strictEqual(err, '', 'la página mostró: ' + err + ' · consola: ' + corsErrors(log).join(' | '));
      assert.deepStrictEqual(corsErrors(log), []);
      assert.deepStrictEqual(await page.evaluate(() => window.__csp), []);
      await context.close();
    });
  }
  await test('navegador desde https://koralabs.fit: enlace con token inventado → «Este enlace ya no es válido», sin errores CORS ni CSP', async () => {
    const { page, context, log } = await open(ALLOWED[0], '#token=' + FAKE_TOKEN);
    assert.strictEqual(await page.evaluate(() => location.hash), '', 'el token siguió en la URL');
    assert.strictEqual(await step(page), 'confirm');
    await page.waitForTimeout(1000);
    assert.ok(!log.requests.some(u => u.includes('/account-deletion/confirm')), 'se confirmó sin pulsar el botón');
    await page.check('#entiendo');
    await page.click('#confirmar');
    await page.waitForFunction(() => !document.querySelector('[data-step="invalid"]').hidden || !document.querySelector('#confirmar-error').hidden, null, { timeout: 30000 });
    await shot(page, 'enlace-no-valido');
    assert.strictEqual(await step(page), 'invalid');
    assert.deepStrictEqual(corsErrors(log), []);
    assert.deepStrictEqual(await page.evaluate(() => window.__csp), []);
    await context.close();
  });
  await test('navegador desde https://evil.example: la API no lo autoriza y el navegador bloquea la respuesta (error CORS, no CSP)', async () => {
    const { page, context, log } = await open('https://evil.example');
    await page.fill('#correo', `no-existe-evil-${stamp}@kora-prueba.invalid`);
    await page.click('#solicitud button[type="submit"]');
    await page.waitForFunction(() => !document.querySelector('#solicitud-error').hidden || !document.querySelector('[data-step="sent"]').hidden, null, { timeout: 30000 });
    assert.strictEqual(await step(page), 'request', 'un origen no autorizado no debería obtener respuesta');
    assert.deepStrictEqual(await page.evaluate(() => window.__csp), [], 'no es un bloqueo de CSP');
    return 'consola: ' + (corsErrors(log)[0] || '(sin mensaje CORS explícito)').slice(0, 160);
  });
  await test('CSP de producción: bloquea conexiones a cualquier otro destino (diferencia CSP de CORS)', async () => {
    const { page, context } = await open(ALLOWED[0]);
    await page.evaluate(() => fetch('https://example.com/').catch(() => null));
    await page.waitForTimeout(500);
    const v = await page.evaluate(() => window.__csp);
    assert.ok(v.some(x => x.startsWith('connect-src')), 'la CSP no bloqueó https://example.com: ' + JSON.stringify(v));
    await context.close();
    return JSON.stringify(v);
  });

  await browser.close();
  const failed = results.filter(r => r[0] !== 'ok');
  console.log(`\n${results.length - failed.length} de ${results.length} comprobaciones superadas contra ${API_ORIGIN} (no destructivas).`);
  process.exit(failed.length ? 1 : 0);
})();
