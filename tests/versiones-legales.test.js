'use strict';

// Control de versiones de los documentos legales (tools/versiones-legales.js).
// Uso, desde la raíz del repositorio:  node tests/versiones-legales.test.js
// Comprueba el repositorio tal como está y simula, en una copia temporal, el ciclo completo:
// editar sin firmar, firmar un borrador, aprobar, intentar cambiar un texto aprobado y abrir una versión nueva.
// La aprobación simulada usa una referencia ficticia en la copia temporal; nunca toca el repositorio.

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const TOOL = path.join(ROOT, 'tools', 'versiones-legales.js');
const DOCS = ['terminos.html', 'en/terms.html', 'privacidad.html', 'en/privacy.html', 'consentimiento.html', 'en/consent.html'];

function run(root, ...args) {
  const r = spawnSync(process.execPath, [TOOL, ...args], { env: { ...process.env, KORA_RAIZ: root }, encoding: 'utf8' });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}
function sandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kora-versiones-'));
  for (const f of [...DOCS, 'tools/versiones-legales.json']) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
  }
  return dir;
}
const edit = (dir, f, a, b) => { const p = path.join(dir, f); const s = fs.readFileSync(p, 'utf8'); assert.ok(s.includes(a), `${f}: no contiene «${a.slice(0, 40)}»`); fs.writeFileSync(p, s.replace(a, b)); };
const clearPending = (dir, f) => { const p = path.join(dir, f); fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace(/<span class="legal__pendiente" data-pendiente="[^"]+">([^<]*)<\/span>/g, '$1')); };

const results = [];
function test(name, fn) {
  try { fn(); results.push('ok'); console.log('ok    ' + name); }
  catch (e) { results.push('FALLO'); console.log('FALLO ' + name + '\n      ' + e.message.split('\n')[0]); }
}

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'versiones-legales.json'), 'utf8'));

test('repositorio: páginas, huellas y versiones coherentes (--comprobar)', () => {
  const r = run(ROOT, '--comprobar'); assert.strictEqual(r.code, 0, r.out);
});
test('repositorio: no es publicable mientras haya borradores o decisiones pendientes (--publicable)', () => {
  const r = run(ROOT, '--publicable'); assert.strictEqual(r.code, 1, r.out); assert.match(r.out, /BORRADOR/); assert.match(r.out, /data-pendiente/);
});
test('repositorio: el Backend no recibe ninguna versión sin aprobación (--backend)', () => {
  const r = run(ROOT, '--backend'); assert.strictEqual(r.code, 0, r.out); assert.doesNotMatch(r.out, /status=PUBLISHED/);
});
test('versiones de producción: T-n, P-n, C-n; ninguna de STG, QA ni de prueba', () => {
  for (const d of manifest.documentos) for (const v of d.versiones) {
    assert.match(v.version, /^[TPC]-\d+$/, v.version);
    assert.doesNotMatch(JSON.stringify(v), /STG|QA|SINTETIC|PRUEBA|TEST/i, v.version);
  }
});
test('español e inglés muestran la misma versión', () => {
  for (const d of manifest.documentos) {
    const v = d.versiones[d.versiones.length - 1].version;
    for (const f of [d.es, d.en]) assert.ok(fs.readFileSync(path.join(ROOT, f), 'utf8').includes(`data-version="${v}"`), `${f} no muestra ${v}`);
  }
});
test('ningún documento aprobado sin referencia real: hoy no hay ninguno aprobado', () => {
  for (const d of manifest.documentos) for (const v of d.versiones) {
    if (v.estado === 'APROBADO') assert.ok(v.referenciaAprobacion && v.vigenteDesde, v.version);
    else assert.strictEqual(v.referenciaAprobacion, null, `${v.version}: un borrador no tiene referencia de aprobación`);
  }
});

const dir = sandbox();
try {
  test('simulación: cambiar un texto sin firmar se detecta', () => {
    edit(dir, 'terminos.html', 'El uso de Kora es gratuito.', 'El uso de Kora es gratuito por ahora.');
    const r = run(dir, '--comprobar'); assert.strictEqual(r.code, 1); assert.match(r.out, /terminos\.html: el texto cambió sin actualizar la versión T-1/);
  });
  test('simulación: un borrador editado se vuelve a firmar con --huella', () => {
    assert.strictEqual(run(dir, '--huella', 'TERMS_OF_SERVICE').code, 0);
    assert.strictEqual(run(dir, '--comprobar').code, 0);
  });
  test('simulación: no se aprueba con decisiones pendientes, sin referencia o sin fecha', () => {
    assert.match(run(dir, '--aprobar', 'TERMS_OF_SERVICE', '--referencia', 'X', '--vigente', '2027-01-15').out, /decisión pendiente/);
    clearPending(dir, 'terminos.html'); clearPending(dir, 'en/terms.html');
    assert.strictEqual(run(dir, '--huella', 'TERMS_OF_SERVICE').code, 0);
    assert.match(run(dir, '--aprobar', 'TERMS_OF_SERVICE', '--vigente', '2027-01-15').out, /Falta --referencia/);
    assert.match(run(dir, '--aprobar', 'TERMS_OF_SERVICE', '--referencia', 'X').out, /Falta --vigente/);
  });
  test('simulación: aprobar muestra la fecha de vigencia y crea copias fijas sin indexar', () => {
    const r = run(dir, '--aprobar', 'TERMS_OF_SERVICE', '--referencia', 'SIMULACION-NO-ES-UNA-APROBACION', '--vigente', '2027-01-15');
    assert.strictEqual(r.code, 0, r.out);
    assert.ok(fs.readFileSync(path.join(dir, 'terminos.html'), 'utf8').includes('Versión T-1 · Vigente desde el 15 de enero de 2027'));
    assert.ok(fs.readFileSync(path.join(dir, 'en/terms.html'), 'utf8').includes('Version T-1 · Effective from January 15, 2027'));
    const copy = fs.readFileSync(path.join(dir, 'terminos-T-1.html'), 'utf8');
    assert.ok(copy.includes('<meta name="robots" content="noindex">') && copy.includes('href="https://koralabs.fit/terminos-T-1.html"'));
    assert.ok(fs.existsSync(path.join(dir, 'en/terms-T-1.html')));
    assert.strictEqual(run(dir, '--comprobar').code, 0);
  });
  test('simulación: el Backend recibe la versión aprobada con su URL fija, y solo esa', () => {
    const out = run(dir, '--backend').out;
    assert.match(out, /items\[0\]\.type=TERMS_OF_SERVICE/);
    assert.match(out, /items\[0\]\.version=T-1/);
    assert.match(out, /items\[0\]\.url=https:\/\/koralabs\.fit\/terminos-T-1\.html/);
    assert.match(out, /items\[0\]\.status=PUBLISHED/);
    assert.match(out, /items\[0\]\.effective-from=2027-01-15/);
    assert.doesNotMatch(out, /type=(PRIVACY_POLICY|STUDY_PARTICIPATION)/);
  });
  test('simulación: un texto aprobado no se puede cambiar ni volver a firmar', () => {
    edit(dir, 'terminos.html', 'El uso de Kora es gratuito por ahora.', 'El uso de Kora es gratuito.');
    assert.match(run(dir, '--comprobar').out, /abre una versión nueva con --nueva-version/);
    assert.match(run(dir, '--huella', 'TERMS_OF_SERVICE').out, /APROBADO y no se puede volver a firmar/);
  });
  test('simulación: --nueva-version abre T-2 en borrador y la copia fija de T-1 sigue intacta', () => {
    const r = run(dir, '--nueva-version', 'TERMS_OF_SERVICE'); assert.strictEqual(r.code, 0, r.out);
    assert.ok(fs.readFileSync(path.join(dir, 'terminos.html'), 'utf8').includes('data-version="T-2"'));
    assert.strictEqual(run(dir, '--comprobar').code, 0);
    assert.match(run(dir, '--backend').out, /version=T-1/);
    edit(dir, 'terminos-T-1.html', 'El uso de Kora es gratuito por ahora.', 'Texto alterado.');
    assert.match(run(dir, '--comprobar').out, /terminos-T-1\.html: la copia fija de una versión aprobada cambió/);
  });
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}

const failed = results.filter(r => r !== 'ok').length;
console.log(`\n${results.length - failed} de ${results.length} comprobaciones superadas.`);
process.exit(failed ? 1 : 0);
