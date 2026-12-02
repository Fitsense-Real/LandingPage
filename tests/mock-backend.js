'use strict';

// Simulador LOCAL del contrato de eliminación web, solo para probar la interfaz.
// No es el Backend de Kora y no sustituye la prueba contra un Backend aislado real.

const http = require('http');

function createMockBackend({ allowedOrigin }) {
  const log = [];
  const server = http.createServer((req, res) => {
    const cors = {
      'Access-Control-Allow-Origin': allowedOrigin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Accept',
      'Access-Control-Expose-Headers': 'Retry-After',
      Vary: 'Origin'
    };
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }
    let raw = '';
    req.on('data', chunk => { raw += chunk; });
    req.on('end', () => {
      let body = null;
      try { body = raw ? JSON.parse(raw) : null; } catch (error) { body = { invalidJson: raw }; }
      log.push({ method: req.method, path: req.url, body, referer: req.headers.referer || null, origin: req.headers.origin || null, cookie: req.headers.cookie || null });
      const send = (status, data, extra) => {
        res.writeHead(status, Object.assign({ 'Content-Type': 'application/json' }, cors, extra || {}));
        res.end(data === undefined ? '' : JSON.stringify(data));
      };

      if (req.method === 'POST' && req.url === '/api/v1/account-deletion/requests') {
        const email = body && body.email;
        if (typeof email !== 'string' || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return send(400, { code: 'CORREO_INVALIDO' });
        if (email === 'limite@e2e.local') return send(429, { code: 'DEMASIADAS_SOLICITUDES' }, { 'Retry-After': '120' });
        if (email === 'caida@e2e.local') return send(503, { code: 'NO_DISPONIBLE' });
        return send(202, { message: 'Si el correo corresponde a una cuenta, recibira un enlace.' });
      }
      if (req.method === 'POST' && req.url === '/api/v1/account-deletion/confirm') {
        const token = body && body.token;
        if (!body || body.confirm !== true) return send(400, { code: 'CONFIRMACION_REQUERIDA' });
        if (token === 'tok-ok-aaaaaaaaaaaaaaaaaaaa') return send(200, { status: 'DELETED' });
        if (token === 'tok-pend-aaaaaaaaaaaaaaaaaa') return send(202, { status: 'PENDING', reference: 'ref-sintetica-1' });
        if (token === 'tok-limit-aaaaaaaaaaaaaaaaa') return send(429, { code: 'DEMASIADOS_INTENTOS' }, { 'Retry-After': '60' });
        if (token === 'tok-down-aaaaaaaaaaaaaaaaaa') return send(503, { code: 'ELIMINACION_NO_REGISTRADA' });
        return send(400, { code: 'TOKEN_INVALIDO' });
      }
      if (req.method === 'GET' && req.url === '/api/v1/account-deletion/requests/ref-sintetica-1') {
        return send(200, { status: 'COMPLETED' });
      }
      send(404, { code: 'NO_ENCONTRADO' });
    });
  });
  return { server, log };
}

module.exports = { createMockBackend };
