'use strict';

// Configura la URL pública de la API para la eliminación de cuenta web, en los dos lugares que deben coincidir:
//   - API_BASE en deletion.js
//   - connect-src de la Content-Security-Policy de las páginas de eliminación en vercel.json
//
// Uso:
//   node tools/configurar-api-eliminacion.js https://<host-de-la-api>     (solo el origen; añade /api/v1)
//   node tools/configurar-api-eliminacion.js --quitar                       (vuelve a la vía de soporte)
//   node tools/configurar-api-eliminacion.js --comprobar                    (verifica que ambos coinciden)
//
// No acepta http, localhost, IP, rutas, credenciales ni parámetros. No contiene ni escribe secretos.

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const JS = path.join(ROOT, 'deletion.js');
const VERCEL = path.join(ROOT, 'vercel.json');
const PAGES = '/(eliminar-cuenta\\.html|en/delete-account\\.html)';
const API_LINE = /var API_BASE = '([^']*)';/;

function fail(message) { console.error('Error: ' + message); process.exit(1); }

function readState() {
  const js = fs.readFileSync(JS, 'utf8');
  const match = js.match(API_LINE);
  if (!match) fail('no se encontró API_BASE en deletion.js');
  const vercel = JSON.parse(fs.readFileSync(VERCEL, 'utf8'));
  const entry = (vercel.headers || []).find(h => h.source === PAGES);
  if (!entry) fail('vercel.json no tiene cabeceras para las páginas de eliminación');
  const csp = entry.headers.find(h => h.key === 'Content-Security-Policy');
  if (!csp) fail('vercel.json no tiene Content-Security-Policy para las páginas de eliminación');
  const connect = (csp.value.match(/connect-src ([^;]+)/) || [])[1];
  if (!connect) fail('la CSP no tiene connect-src');
  return { js, apiBase: match[1], vercel, csp, connect: connect.trim().split(/\s+/) };
}

function validOrigin(raw) {
  let url;
  try { url = new URL(raw); } catch (e) { fail('URL no válida: ' + raw); }
  if (url.protocol !== 'https:') fail('la API debe usar https');
  if (url.username || url.password || url.search || url.hash) fail('la URL no puede llevar credenciales, parámetros ni fragmento');
  if (url.pathname !== '/' && url.pathname !== '/api/v1' && url.pathname !== '/api/v1/') fail('indica solo el origen (https://host) o https://host/api/v1');
  if (/^(localhost|127\.|0\.0\.0\.0|\[)/.test(url.hostname) || /^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)) fail('no se admite localhost ni direcciones IP');
  if (!url.hostname.includes('.')) fail('el host debe ser un nombre de dominio completo');
  return url.origin;
}

function write(state, apiBase, connect) {
  fs.writeFileSync(JS, state.js.replace(API_LINE, `var API_BASE = '${apiBase}';`));
  state.csp.value = state.csp.value.replace(/connect-src [^;]+/, 'connect-src ' + connect.join(' '));
  fs.writeFileSync(VERCEL, JSON.stringify(state.vercel, null, 2) + '\n');
}

function check(state) {
  if (!state.apiBase) {
    if (state.connect.join(' ') !== "'self'") fail("sin API configurada, connect-src debe ser solo 'self'");
    console.log("Sin API configurada: la página muestra solo la vía de soporte. connect-src 'self'.");
    return;
  }
  const origin = validOrigin(state.apiBase);
  if (state.apiBase !== origin + '/api/v1') fail('API_BASE debe ser <origen>/api/v1');
  const expected = ["'self'", origin];
  if (state.connect.join(' ') !== expected.join(' ')) fail('connect-src debe ser exactamente: ' + expected.join(' '));
  console.log('Configuración coherente: API_BASE=' + state.apiBase + ' · connect-src ' + expected.join(' '));
}

const arg = process.argv[2];
const state = readState();
if (!arg) fail('indica la URL de la API, --quitar o --comprobar');
if (arg === '--comprobar') { check(state); process.exit(0); }
if (arg === '--quitar') { write(state, '', ["'self'"]); check(readState()); process.exit(0); }
const origin = validOrigin(arg);
write(state, origin + '/api/v1', ["'self'", origin]);
check(readState());
console.log('Recuerda: el Backend debe tener FITSENSE_CORS_ORIGINS=https://koralabs.fit,https://www.koralabs.fit');
