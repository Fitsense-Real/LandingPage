'use strict';

// Traslado al repositorio de Vercel (tools/traslado-vercel.js), en repositorios git temporales y sin red.
// Uso, desde la raíz del repositorio:  node tests/traslado-vercel.test.js
// El «destino» es un repositorio local cuyo origin dice FitSense-2-0/landingpage, pero nunca se contacta ni se hace
// push. Comprueba que el traslado real exige documentos aprobados, que nunca quita ni cambia una copia fija ya
// publicada (lo que dejaría sin texto una versión aceptada) y que no falla si el destino no tiene en/index.html.
// Las aprobaciones de la copia temporal son ficticias y no tocan este repositorio.

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const env = { ...process.env }; delete env.KORA_RAIZ;
const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=Prueba', '-c', 'user.email=prueba@example.invalid', '-c', 'commit.gpgsign=false', ...a], { cwd, encoding: 'utf8', env });
const node = (cwd, ...a) => { const r = spawnSync(process.execPath, a, { cwd, encoding: 'utf8', env }); return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }; };
const tmp = name => fs.mkdtempSync(path.join(os.tmpdir(), `kora-${name}-`));
const dirs = [];

// Copia de esta rama (archivos versionados, con su contenido actual) como repositorio nuevo.
function source() {
  const dir = tmp('origen'); dirs.push(dir);
  for (const f of git(ROOT, 'ls-files').split('\n').filter(Boolean)) {
    if (!fs.existsSync(path.join(ROOT, f))) continue;
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
  }
  git(dir, 'init', '-q'); git(dir, 'add', '-A'); git(dir, 'commit', '-qm', 'origen');
  return dir;
}
// Repositorio que simula el clon de Vercel: algunos archivos del sitio y origin = FitSense-2-0/landingpage.
function target(files = {}) {
  const dir = tmp('destino'); dirs.push(dir);
  const base = { 'index.html': '<!doctype html><title>Kora</title>\n', 'README.md': 'Vercel\n', 'kora.css': 'body{}\n', 'en/index.html': fs.readFileSync(path.join(ROOT, 'en/index.html'), 'utf8'), ...files };
  for (const [f, data] of Object.entries(base)) {
    if (data === null) continue;
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), data);
  }
  git(dir, 'init', '-q'); git(dir, 'remote', 'add', 'origin', 'https://github.com/FitSense-2-0/landingpage');
  git(dir, 'add', '-A'); git(dir, 'commit', '-qm', 'destino');
  return dir;
}
// Aprobación ficticia de los tres documentos en la copia: verificaciones, marcas, firma y aprobación.
function approveAll(dir) {
  const tool = path.join(dir, 'tools', 'versiones-legales.js');
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'tools', 'versiones-legales.json'), 'utf8'));
  for (const d of m.documentos) {
    const v = d.versiones[d.versiones.length - 1];
    for (const p of v.pendientes) assert.strictEqual(node(dir, tool, '--verificar', d.tipo, p.id, '--clase', p.exige[0], '--referencia', 'SIMULACION').code, 0);
    for (const f of [d.es, d.en]) {
      const p = path.join(dir, f);
      fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace(/<span class="legal__pendiente" data-pendiente="[^"]+">([^<]*)<\/span>/g, '$1'));
    }
    assert.strictEqual(node(dir, tool, '--huella', d.tipo).code, 0);
    const r = node(dir, tool, '--aprobar', d.tipo, '--referencia', 'SIMULACION-NO-ES-UNA-APROBACION', '--vigente', '2027-01-15');
    assert.strictEqual(r.code, 0, r.out);
  }
  git(dir, 'add', '-A'); git(dir, 'commit', '-qm', 'aprobación ficticia');
}
const transfer = (src, dst, ...a) => node(src, path.join(src, 'tools', 'traslado-vercel.js'), dst, ...a);

const results = [];
function test(name, fn) {
  try { fn(); results.push('ok'); console.log('ok    ' + name); }
  catch (e) { results.push('FALLO'); console.log('FALLO ' + name + '\n      ' + e.message.split('\n')[0]); }
}

try {
  const draft = source();
  test('rechaza un destino que no es FitSense-2-0/landingpage', () => {
    const dst = target(); git(dst, 'remote', 'set-url', 'origin', 'https://github.com/otra/cosa');
    const r = transfer(draft, dst, '--simular'); assert.strictEqual(r.code, 1); assert.match(r.out, /El destino no es FitSense-2-0\/landingpage/);
  });
  test('con borradores, el traslado real se niega y el destino no cambia', () => {
    const dst = target();
    const r = transfer(draft, dst); assert.strictEqual(r.code, 1); assert.match(r.out, /no están aprobados/);
    assert.strictEqual(git(dst, 'status', '--porcelain').trim(), '');
  });
  test('la simulación copia el sitio, conserva lo propio del destino y no copia tests/ ni tools/', () => {
    const dst = target();
    const r = transfer(draft, dst, '--simular'); assert.strictEqual(r.code, 0, r.out); assert.match(r.out, /SIMULACIÓN/);
    assert.ok(fs.existsSync(path.join(dst, 'eliminar-cuenta.html')));
    assert.strictEqual(fs.readFileSync(path.join(dst, 'README.md'), 'utf8'), 'Vercel\n');
    assert.ok(fs.existsSync(path.join(dst, 'kora.css')));
    assert.ok(!fs.existsSync(path.join(dst, 'tests')) && !fs.existsSync(path.join(dst, 'tools')));
  });
  test('no falla si el destino no tiene en/index.html', () => {
    const dst = target({ 'en/index.html': null });
    const r = transfer(draft, dst, '--simular'); assert.strictEqual(r.code, 0, r.out);
    assert.ok(fs.existsSync(path.join(dst, 'en/index.html')));
  });
  test('se niega si el destino publica una copia fija que esta rama no tiene (reversión que la perdería)', () => {
    const dst = target({ 'terminos-T-1.html': '<!doctype html><title>T-1 aceptada</title>\n' });
    for (const mode of [['--simular'], []]) {
      const r = transfer(draft, dst, ...mode); assert.strictEqual(r.code, 1, r.out);
      if (mode.length) assert.match(r.out, /copias fijas de versiones legales que esta rama no tiene o tiene distintas:\n  terminos-T-1\.html/);
    }
    assert.strictEqual(git(dst, 'status', '--porcelain').trim(), '');
  });

  const approved = source(); approveAll(approved);
  let published;
  test('con todo aprobado, el traslado real copia las copias fijas y comprueba el destino', () => {
    published = target();
    const r = transfer(approved, published); assert.strictEqual(r.code, 0, r.out);
    assert.match(r.out, /Publicable: T-1 APROBADO · P-1 APROBADO · C-1 APROBADO/);
    assert.match(r.out, /Destino seguro: contiene las 6 copias fijas aprobadas, intactas/);
    for (const f of ['terminos-T-1.html', 'en/terms-T-1.html', 'privacidad-P-1.html', 'en/privacy-P-1.html', 'consentimiento-C-1.html', 'en/consent-C-1.html']) {
      assert.ok(fs.readFileSync(path.join(published, f)).equals(fs.readFileSync(path.join(approved, f))), f);
    }
    git(published, 'add', '-A'); git(published, 'commit', '-qm', 'publicación simulada');
  });
  test('se niega si la rama perdió o alteró una copia fija ya publicada', () => {
    fs.rmSync(path.join(approved, 'en/privacy-P-1.html'));
    fs.appendFileSync(path.join(approved, 'consentimiento-C-1.html'), '<!-- cambio -->\n');
    git(approved, 'add', '-A'); git(approved, 'commit', '-qm', 'pierde copias');
    const r = transfer(approved, published, '--simular'); assert.strictEqual(r.code, 1);
    assert.match(r.out, /en\/privacy-P-1\.html/); assert.match(r.out, /consentimiento-C-1\.html/);
    assert.strictEqual(git(published, 'status', '--porcelain').trim(), '');
  });
} finally {
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
}

const failed = results.filter(r => r !== 'ok').length;
console.log(`\n${results.length - failed} de ${results.length} comprobaciones superadas.`);
process.exit(failed ? 1 : 0);
