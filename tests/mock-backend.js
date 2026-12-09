'use strict';

// Simulador LOCAL del contrato de eliminación web, solo para probar la interfaz.
// Reproduce el contrato de Fitsense-Real/Backend `generation` (bea8de8): rutas, cuerpos, códigos y formato de error.
// No es el Backend de Kora y no sustituye la prueba contra un Backend aislado real (tests/integracion-real.test.js).

const http = require('http');

const TOKENS = {
  ok: 'tokOk' + 'A'.repeat(38),
  pending: 'tokPend' + 'B'.repeat(36),
  limited: 'tokLimit' + 'C'.repeat(35),
  down: 'tokDown' + 'D'.repeat(36),
  used: 'tokUsed' + 'E'.repeat(36)
};
const DELETION_ID = '3f0b6c2e-8d4a-4f1e-9b7c-2a5d6e8f9a01';

// allowedOrigin: un origen o una lista. Como Spring con CORS configurado: un origen no autorizado recibe 403 sin cabeceras CORS.
// corsDisabled: true reproduce un Backend sin FITSENSE_CORS_ORIGINS (200 sin cabeceras CORS).
function createMockBackend({ allowedOrigin, corsDisabled = false }) {
  const allowed = [].concat(allowedOrigin);
  const log = [];
  const server = http.createServer((req, res) => {
    const origin = req.headers.origin;
    const ok = !corsDisabled && origin && allowed.includes(origin);
    const cors = ok ? {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Accept',
      'Access-Control-Expose-Headers': 'Retry-After',
      Vary: 'Origin'
    } : {};
    if (origin && !corsDisabled && !ok) { res.writeHead(403, { 'Content-Type': 'text/plain' }); res.end('Invalid CORS request'); return; }
    if (req.method === 'OPTIONS') { res.writeHead(corsDisabled ? 200 : 204, cors); res.end(); return; }
    let raw = '';
    req.on('data', chunk => { raw += chunk; });
    req.on('end', () => {
      let body = null;
      try { body = raw ? JSON.parse(raw) : null; } catch (error) { body = { invalidJson: raw }; }
      log.push({ method: req.method, path: req.url, body, referer: req.headers.referer || null, origin: req.headers.origin || null, cookie: req.headers.cookie || null });
      const send = (status, data, extra) => {
        res.writeHead(status, Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, cors, extra || {}));
        res.end(data === undefined ? '' : JSON.stringify(data));
      };
      const error = (status, message, details, extra) => send(status, { timestamp: new Date().toISOString(), status, error: http.STATUS_CODES[status], message, details: details || [] }, extra);
      const deleted = () => ({ status: 'DELETED', deletionId: DELETION_ID, requestedAt: '2026-12-02T16:00:00Z', completedAt: '2026-12-02T16:00:01Z' });

      if (req.method === 'GET' && req.url === '/actuator/health') return send(200, { groups: ['liveness', 'readiness'], status: 'UP' });
      if (req.method === 'POST' && req.url === '/api/v1/account-deletion/requests') {
        const email = body && body.email;
        // Como el Backend real: 400 solo con correo vacío o de más de 254 caracteres; un formato inválido recibe el mismo 202 neutro.
        if (typeof email !== 'string' || !email.trim() || email.length > 254) return error(400, 'El cuerpo de la solicitud no es valido.');
        if (email === 'limite@e2e.local') return error(429, 'Demasiadas solicitudes.', ['DEMASIADAS_SOLICITUDES'], { 'Retry-After': '120' });
        if (email === 'caida@e2e.local') return error(503, 'Servicio no disponible.');
        return send(202, { message: 'Si el correo corresponde a una cuenta, recibiras un enlace para confirmar la eliminacion.' });
      }
      if (req.method === 'POST' && req.url === '/api/v1/account-deletion/confirm') {
        const token = body && body.token;
        if (!body || body.confirm !== true) return error(400, 'Debes confirmar la eliminacion.', ['CONFIRMACION_REQUERIDA']);
        if (token === TOKENS.ok) return send(200, deleted());
        if (token === TOKENS.pending) return send(202, { status: 'PENDING', deletionId: DELETION_ID, requestedAt: '2026-12-02T16:00:00Z', completedAt: null });
        if (token === TOKENS.limited) return error(429, 'Demasiados intentos.', [], { 'Retry-After': '60' });
        if (token === TOKENS.down) return error(503, 'No se pudo registrar la eliminacion.', ['ELIMINACION_NO_REGISTRADA']);
        return error(400, 'El enlace de eliminacion no es valido o ha caducado.');
      }
      if (req.method === 'GET' && req.url === '/api/v1/account-deletion/requests/' + DELETION_ID) return send(200, deleted());
      if (req.method === 'GET' && req.url.startsWith('/api/v1/account-deletion/requests/')) return error(404, 'No hay ninguna eliminacion con esa referencia.');
      error(404, 'No encontrado.');
    });
  });
  return { server, log };
}

module.exports = { createMockBackend, TOKENS, DELETION_ID };
