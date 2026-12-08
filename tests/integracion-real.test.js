'use strict';

// Prueba de integración REAL de la eliminación web: Backend de Kora aislado + PostgreSQL desechable + Mailpit.
// No usa Neon ni cuentas reales: solo cuentas sintéticas @e2e.local creadas aquí.
//
// Preparación (según Fitsense-Real/Backend `generation` bea8de8):
//   docker run -d --rm -p 127.0.0.1:55432:5432 -e POSTGRES_DB=kora -e POSTGRES_USER=fitsense -e POSTGRES_PASSWORD=solo-prueba postgres:16-alpine
//   docker run -d --rm -p 127.0.0.1:1025:1025 -p 127.0.0.1:8025:8025 axllent/mailpit
//   En la raíz del Backend: ./mvnw -q -DskipTests package y luego, con estas variables:
//     SPRING_PROFILES_ACTIVE=local-dev SERVER_PORT=8089
//     LOCAL_DB_URL=jdbc:postgresql://127.0.0.1:55432/kora LOCAL_DB_USER=fitsense LOCAL_DB_PASSWORD=solo-prueba
//     FITSENSE_MAIL_TRANSPORT=smtp SPRING_MAIL_HOST=127.0.0.1 SPRING_MAIL_PORT=1025 FITSENSE_MAIL_FROM=no-reply@koralabs.fit
//     FITSENSE_ACCOUNT_DELETION_WEB_LINK_TEMPLATE=http://localhost:5173/eliminar-cuenta.html#token={token}
//     FITSENSE_CORS_ORIGINS=http://localhost:5173
//     (opcional, para probar el enlace vencido) FITSENSE_ACCOUNT_DELETION_WEB_TTL_MINUTES=5  (el Backend admite de 5 a 120)
//   java -jar target/fitsense-backend-*.jar
//
// Uso, desde la raíz de la Landing:
//   KORA_API=http://127.0.0.1:8089/api/v1 MAILPIT=http://127.0.0.1:8025 node tests/integracion-real.test.js
//   Variables opcionales: PROBAR_CADUCIDAD=1 con TTL_MINUTOS=<el TTL del Backend, por defecto 5>, PROBAR_LIMITE=1, SCREENSHOTS=<carpeta>

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const API = (process.env.KORA_API || '').replace(/\/+$/, '');
const MAILPIT = (process.env.MAILPIT || '').replace(/\/+$/, '');
const SITE = 'http://localhost:5173';
const SCREENSHOTS = process.env.SCREENSHOTS || '';
if (!API || !MAILPIT) { console.error('Define KORA_API y MAILPIT (ver la cabecera del archivo).'); process.exit(2); }
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(API + '/')) { console.error('KORA_API debe ser un Backend local aislado.'); process.exit(2); }

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const VERCEL = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
function productionHeaders(pathname, apiOrigin) {
  const out = {};
  for (const rule of VERCEL.headers || []) {
    if (!new RegExp('^' + rule.source + '$').test(pathname)) continue;
    for (const h of rule.headers) out[h.key] = h.key === 'Content-Security-Policy' ? h.value.replace(/connect-src ([^;]+)/, (m, v) => 'connect-src ' + v.trim().split(/\s+/).filter(x => x !== PRODUCTION_API_ORIGIN).concat(apiOrigin).join(' ')) : h.value;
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
const API_LINE = /var API_BASE = '([^']*)';/;
const originalJs = fs.readFileSync(path.join(ROOT, 'deletion.js'), 'utf8');
const PRODUCTION_API_ORIGIN = originalJs.match(API_LINE)[1] ? new URL(originalJs.match(API_LINE)[1]).origin : '';
// La página del arnés apunta SIEMPRE al Backend aislado, sea cual sea el API_BASE de producción.
const deletionJs = originalJs.replace(API_LINE, `var API_BASE = '${API}';`);
if (deletionJs.match(API_LINE)[1] !== API) { console.error('No se pudo apuntar deletion.js al Backend aislado.'); process.exit(2); }

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function json(method, url, body) {
  const res = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
  return { status: res.status, data };
}
const stamp = Date.now();
const password = 'Prueba-' + stamp + '-solo-local';
async function register(email) {
  const r = await json('POST', API + '/auth/register', { email, password, firstName: 'Sintetica', timezone: 'America/Lima', acceptsStudyParticipation: true });
  assert.ok(r.status === 200 || r.status === 201, 'registro ' + email + ' → ' + r.status);
}
const login = email => json('POST', API + '/auth/login', { email, password }).then(r => r.status);

async function mailsTo(address) {
  const r = await json('GET', MAILPIT + '/api/v1/messages?limit=200');
  return (r.data.messages || []).filter(m => (m.To || []).some(t => (t.Address || '').toLowerCase() === address.toLowerCase()));
}
async function linkFor(address, known = 0, timeout = 20000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const list = await mailsTo(address);
    if (list.length > known) {
      const msg = await json('GET', MAILPIT + '/api/v1/message/' + list[0].ID);
      const text = (msg.data.Text || '') + ' ' + (msg.data.HTML || '');
      const match = text.match(/https?:\/\/[^\s"'<>]+#token=[A-Za-z0-9_-]+/);
      assert.ok(match, 'el correo no contiene un enlace con #token=');
      return { link: match[0], count: list.length, subject: list[0].Subject };
    }
    await sleep(500);
  }
  throw new Error('no llegó ningún correo a ' + address);
}

const results = [];
async function test(name, fn) {
  try { await fn(); results.push(['ok', name]); console.log('ok    ' + name); }
  catch (e) { results.push(['FALLO', name, e.message]); console.log('FALLO ' + name + '\n      ' + e.message.split('\n')[0]); }
}

(async () => {
  const productionHits = [];
  const site = staticServer().listen(5173, 'localhost');
  const browser = await chromium.launch();
  async function open(url, viewport = { width: 1280, height: 900 }) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    const seen = { requests: [], console: [] };
    page.on('request', r => seen.requests.push({ url: r.url(), referer: r.headers().referer || null, body: r.postData() || '' }));
    page.on('console', m => seen.console.push(m.text()));
    await page.route('**/deletion.js', route => route.fulfill({ contentType: 'application/javascript', body: deletionJs }));
    if (PRODUCTION_API_ORIGIN) await page.route(PRODUCTION_API_ORIGIN + '/**', route => { productionHits.push(route.request().url()); route.abort(); });
    await page.goto(url);
    await page.waitForTimeout(300);
    return { page, context, seen };
  }
  const shot = async (page, name) => { if (!SCREENSHOTS) return; await page.evaluate(() => scrollTo(0, 0)); await page.screenshot({ path: path.join(SCREENSHOTS, 'real-' + name + '.png'), fullPage: true }); };
  async function requestFromPage(email) {
    const { page, context } = await open(SITE + '/eliminar-cuenta.html');
    await page.fill('#correo', email);
    await page.click('#solicitud button[type="submit"]');
    await page.waitForFunction(() => !document.querySelector('[data-step="sent"]').hidden || !document.querySelector('#solicitud-error').hidden);
    const text = (await page.locator('[data-step="sent"]').innerText()).trim();
    return { page, context, text };
  }

  const ana = `ana-${stamp}@e2e.local`;
  const beto = `beto-${stamp}@e2e.local`;
  const nadie = `nadie-${stamp}@e2e.local`;
  let anaLink = null;
  let neutralA = '';

  await test('preparación: cuentas sintéticas registradas y con acceso', async () => {
    await register(ana); await register(beto);
    assert.strictEqual(await login(ana), 200);
    assert.strictEqual(await login(beto), 200);
  });

  await test('1 y 3. correo existente: respuesta neutra y llega el correo con el enlace a esta página', async () => {
    const { page, context, text } = await requestFromPage(ana);
    neutralA = text;
    assert.ok(text.includes('Si el correo corresponde a una cuenta de Kora'));
    await shot(page, '01-enviado');
    await context.close();
    const mail = await linkFor(ana);
    anaLink = mail.link;
    console.log('      EVIDENCIA correo: asunto «' + mail.subject + '» · enlace ' + anaLink.split('#token=')[0] + '#token=' + anaLink.split('#token=')[1].slice(0, 4) + '… (' + anaLink.split('#token=')[1].length + ' caracteres)');
    assert.ok(anaLink.startsWith(SITE + '/eliminar-cuenta.html#token='), 'enlace inesperado: ' + anaLink.split('#')[0]);
  });

  await test('2 y 12. correo inexistente: misma respuesta y no se envía ningún correo', async () => {
    const { context, text } = await requestFromPage(nadie);
    await context.close();
    assert.strictEqual(text, neutralA);
    await sleep(4000);
    assert.strictEqual((await mailsTo(nadie)).length, 0);
  });

  await test('7. cancelar la confirmación: la cuenta sigue activa', async () => {
    const { context } = await requestFromPage(beto);
    await context.close();
    const mail = await linkFor(beto);
    const b = await open(mail.link);
    assert.strictEqual(await b.page.evaluate(() => location.href), SITE + '/eliminar-cuenta.html');
    await b.page.click('text=No, conservar mi cuenta');
    await b.page.waitForLoadState('load');
    await b.context.close();
    assert.strictEqual(await login(beto), 200);
  });

  let deletionSeen = null;
  let confirmEvidence = null;
  await test('4, 8, 9 y 13. enlace válido: confirmación explícita, eliminación real y sin fuga del token', async () => {
    const token = anaLink.split('#token=')[1];
    const { page, context, seen } = await open(anaLink);
    page.on('response', async r => {
      if (r.url() !== API + '/account-deletion/confirm' || r.request().method() !== 'POST') return;
      let body = null; try { body = await r.json(); } catch (e) { body = null; }
      confirmEvidence = { http: r.status(), body, cacheControl: r.headers()['cache-control'] || null };
    });
    assert.strictEqual(await page.evaluate(() => location.href), SITE + '/eliminar-cuenta.html');
    await page.waitForTimeout(1500);
    assert.strictEqual(await login(ana), 200, 'la cuenta cambió sin pulsar el botón');
    await shot(page, '02-confirmar');
    await page.check('#entiendo');
    await page.click('#confirmar');
    await page.waitForFunction(() => !document.querySelector('[data-step="done"]').hidden || !document.querySelector('[data-step="pending"]').hidden, null, { timeout: 30000 });
    deletionSeen = await page.evaluate(() => document.querySelector('[data-step="done"]').hidden ? 'PENDING' : 'DELETED');
    await shot(page, '03-' + deletionSeen.toLowerCase());
    const leaks = seen.requests.filter(r => (r.url + r.body).includes(token) && r.url !== API + '/account-deletion/confirm');
    assert.deepStrictEqual(leaks.map(r => r.url), [], 'el token salió hacia otro destino');
    assert.ok(seen.requests.every(r => r.url.startsWith(SITE) || r.url.startsWith(API)), 'peticiones a terceros');
    assert.ok(seen.requests.every(r => !r.referer || !r.referer.includes(token)), 'el token apareció en un Referer');
    assert.ok(!seen.console.some(m => m.includes(token)), 'el token apareció en la consola');
    const stored = await page.evaluate(() => JSON.stringify({ l: { ...localStorage }, s: { ...sessionStorage }, c: document.cookie }));
    assert.ok(!stored.includes(token), 'el token quedó guardado');
    await context.close();
    assert.strictEqual(await login(ana), 401, 'la cuenta todavía puede iniciar sesión');
  });

  await test('8 y 9. consulta de estado: el Backend informa DELETED sin datos personales', async () => {
    assert.ok(confirmEvidence, 'no se capturó la respuesta de /confirm');
    console.log('      EVIDENCIA /confirm: HTTP ' + confirmEvidence.http + ' ' + JSON.stringify(confirmEvidence.body) + ' · Cache-Control: ' + confirmEvidence.cacheControl);
    assert.ok([200, 202].includes(confirmEvidence.http), 'respuesta inesperada de /confirm');
    const deletionId = confirmEvidence.body && confirmEvidence.body.deletionId;
    assert.ok(deletionId, '/confirm no devolvió deletionId');
    const end = Date.now() + 10 * 60000;
    let last = null;
    while (Date.now() < end) {
      last = await json('GET', API + '/account-deletion/requests/' + encodeURIComponent(deletionId));
      if (last.status === 200 && last.data && last.data.status === 'DELETED') break;
      await sleep(15000);
    }
    console.log('      EVIDENCIA estado: HTTP ' + last.status + ' ' + JSON.stringify(last.data));
    assert.strictEqual(last.status, 200);
    assert.strictEqual(last.data.status, 'DELETED');
    const text = JSON.stringify(last.data).toLowerCase();
    assert.ok(!text.includes(ana.toLowerCase()) && !text.includes('sintetica'), 'el estado expone datos personales');
    assert.strictEqual(await login(ana), 401);
    console.log("      COMPROBAR en la base desechable: SELECT count(*) FROM users WHERE email = '" + ana + "';  (esperado: 0)");
    console.log("      y: SELECT deletion_id, origin, status, user_id, rows_deleted FROM account_deletions WHERE deletion_id = '" + deletionId + "';  (esperado: WEB, COMPLETADA, user_id NULL)");
  });

  await test('6. enlace reutilizado: pantalla de enlace no válido', async () => {
    const { page, context } = await open(anaLink);
    await page.check('#entiendo');
    await page.click('#confirmar');
    await page.waitForFunction(() => !document.querySelector('[data-step="invalid"]').hidden);
    await shot(page, '04-reutilizado');
    await context.close();
  });

  if (process.env.PROBAR_CADUCIDAD === '1') {
    await test('5. enlace vencido (espera el TTL del Backend): pantalla de enlace no válido y la cuenta sigue', async () => {
      const carla = `carla-${stamp}@e2e.local`;
      await register(carla);
      const { context } = await requestFromPage(carla);
      await context.close();
      const mail = await linkFor(carla);
      await sleep((Number(process.env.TTL_MINUTOS || 5) * 60 + 10) * 1000);
      const b = await open(mail.link);
      await b.page.check('#entiendo');
      await b.page.click('#confirmar');
      await b.page.waitForFunction(() => !document.querySelector('[data-step="invalid"]').hidden);
      await b.context.close();
      assert.strictEqual(await login(carla), 200);
    });
  }

  if (process.env.PROBAR_LIMITE === '1') {
    await test('11. límite de solicitudes por IP: la página muestra 429 con la espera', async () => {
      let limited = false;
      for (let i = 0; i < 25 && !limited; i++) {
        const r = await json('POST', API + '/account-deletion/requests', { email: `limite-${i}-${stamp}@e2e.local` });
        limited = r.status === 429;
      }
      assert.ok(limited, 'no se alcanzó el límite');
      const { page, context } = await open(SITE + '/eliminar-cuenta.html');
      await page.fill('#correo', `otra-${stamp}@e2e.local`);
      await page.click('#solicitud button[type="submit"]');
      await page.waitForFunction(() => !document.querySelector('#solicitud-error').hidden);
      assert.match(await page.locator('#solicitud-error').innerText(), /Espera/);
      await context.close();
    });
  }

  await test('ninguna petición salió hacia la API de producción', async () => {
    assert.deepStrictEqual(productionHits, []);
  });

  await browser.close();
  site.close();
  const failed = results.filter(r => r[0] !== 'ok');
  console.log(`\n${results.length - failed.length} de ${results.length} pruebas superadas contra el Backend real aislado (${API}).`);
  process.exit(failed.length ? 1 : 0);
})();
